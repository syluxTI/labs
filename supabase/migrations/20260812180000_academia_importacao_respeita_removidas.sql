-- Correção: `aplicar_importacao_diagnostico` importava as perguntas que o admin
-- tinha marcado como removidas na prévia.
--
-- Causa: a prévia marca `removida: true` / `removido: true` em vez de dar
-- splice — é o que permite desfazer e o que faz o diff contra a proposta da IA
-- fazer sentido. A projeção que joga essas marcações fora existia só no
-- frontend, e a RPC lê `coalesce(rascunho, resultado)` da PRÓPRIA LINHA (de
-- propósito: assim é impossível aplicar algo diferente do que está persistido).
-- Ou seja: o filtro do frontend nunca estava no caminho do aplicar.
--
-- A projeção passa a morar aqui, que é o único lugar por onde o dado
-- efetivamente passa. Duas implementações da mesma regra em camadas diferentes
-- foi exatamente o que produziu o bug.
SET check_function_bodies = false;

CREATE OR REPLACE FUNCTION academia.aplicar_importacao_diagnostico(p_import_id uuid)
 RETURNS TABLE (bloco uuid, titulo text, perguntas integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_job      record;
  v_bruto    jsonb;
  v_payload  jsonb;
  v_base     integer;
  v_bloco_id uuid;
  v_ids      uuid[] := '{}';
  v_slug     text;
  v_sufixo   integer;
  b          record;
  v_tipos    text[] := ARRAY[
    'escala','texto','numero','moeda','percentual','escolha_unica','escolha_multipla',
    'sim_nao','sim_nao_explicar','lista','funnel','jornada','ferramentas_area','mapeamento_areas'
  ];
  v_invalido text;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode aplicar importações';
  END IF;

  SELECT * INTO v_job FROM academia.diagnostico_importacoes i
   WHERE i.id = p_import_id FOR UPDATE;
  IF v_job IS NULL THEN
    RAISE EXCEPTION 'Importação não encontrada';
  END IF;
  IF v_job.status <> 'pronto' THEN
    RAISE EXCEPTION 'Esta importação não está pronta para aplicar (status: %)', v_job.status;
  END IF;

  v_bruto := COALESCE(v_job.rascunho, v_job.resultado);
  IF v_bruto IS NULL OR jsonb_typeof(v_bruto -> 'blocos') <> 'array' THEN
    RAISE EXCEPTION 'A prévia está vazia — nada a importar';
  END IF;

  -- Projeção: joga fora o que foi marcado como removido e, junto, os blocos que
  -- ficaram sem nenhuma pergunta.
  --
  -- Bloco vazio SOME em silêncio em vez de levantar exceção: ele fica vazio
  -- justamente quando o admin removeu todas as perguntas dele de propósito, e
  -- travar a importação inteira por causa disso seria hostil. Bloco vazio que
  -- veio assim da IA é barrado antes, na edge function.
  SELECT jsonb_build_object('blocos', COALESCE(jsonb_agg(t.bloco ORDER BY t.ord), '[]'::jsonb))
    INTO v_payload
    FROM (
      SELECT jsonb_set(bl.elem, '{perguntas}', qs.arr) AS bloco, bl.ord
        FROM jsonb_array_elements(v_bruto -> 'blocos') WITH ORDINALITY AS bl(elem, ord)
        CROSS JOIN LATERAL (
          SELECT COALESCE(jsonb_agg(q.elem ORDER BY q.ord), '[]'::jsonb) AS arr
            FROM jsonb_array_elements(
                   CASE WHEN jsonb_typeof(bl.elem -> 'perguntas') = 'array'
                        THEN bl.elem -> 'perguntas' ELSE '[]'::jsonb END
                 ) WITH ORDINALITY AS q(elem, ord)
           WHERE COALESCE(q.elem ->> 'removida', 'false') <> 'true'
        ) qs
       WHERE COALESCE(bl.elem ->> 'removido', 'false') <> 'true'
         AND jsonb_array_length(qs.arr) > 0
    ) t;

  IF jsonb_array_length(v_payload -> 'blocos') = 0 THEN
    RAISE EXCEPTION 'Nenhuma pergunta sobrou para importar';
  END IF;

  SELECT q ->> 'input_type' INTO v_invalido
    FROM jsonb_array_elements(v_payload -> 'blocos') AS bl,
         jsonb_array_elements(bl -> 'perguntas') AS q
   WHERE NOT (q ->> 'input_type' = ANY(v_tipos))
   LIMIT 1;
  IF v_invalido IS NOT NULL THEN
    RAISE EXCEPTION 'Tipo de resposta desconhecido: %', v_invalido;
  END IF;

  -- Serializa contra o select-then-insert de useSaveBloco: sem isto, um admin
  -- criando um bloco enquanto outro aplica a importação faz um dos dois tomar
  -- 23505 na unique global de order_index.
  LOCK TABLE academia.diagnostico_blocos IN SHARE ROW EXCLUSIVE MODE;
  SELECT COALESCE(max(m.order_index), -1) INTO v_base FROM academia.diagnostico_blocos m;

  FOR b IN
    SELECT elem, ord FROM jsonb_array_elements(v_payload -> 'blocos')
      WITH ORDINALITY AS t(elem, ord)
  LOOP
    v_slug := COALESCE(NULLIF(b.elem ->> 'slug', ''), 'bloco');
    v_sufixo := 1;
    WHILE EXISTS (SELECT 1 FROM academia.diagnostico_blocos s WHERE s.slug = v_slug) LOOP
      v_sufixo := v_sufixo + 1;
      v_slug := COALESCE(NULLIF(b.elem ->> 'slug', ''), 'bloco') || '-' || v_sufixo;
    END LOOP;

    -- is_published = false SEMPRE: academia.concluir_diagnostico conta
    -- perguntas obrigatórias de blocos PUBLICADOS, então publicar um bloco novo
    -- com um aluno no meio da sessão travaria a conclusão dele em perguntas que
    -- ele nunca viu.
    INSERT INTO academia.diagnostico_blocos (title, slug, description, order_index, is_published)
    VALUES (
      b.elem ->> 'title',
      v_slug,
      NULLIF(b.elem ->> 'description', ''),
      v_base + b.ord,
      false
    )
    RETURNING id INTO v_bloco_id;

    v_ids := v_ids || v_bloco_id;

    INSERT INTO academia.diagnostico_perguntas
      (bloco_id, text, description, input_type, config, order_index, is_required, weight)
    SELECT v_bloco_id,
           q.elem ->> 'text',
           NULLIF(q.elem ->> 'description', ''),
           q.elem ->> 'input_type',
           COALESCE(q.elem -> 'config', '{}'::jsonb),
           (q.ord - 1)::integer,
           COALESCE((q.elem ->> 'is_required')::boolean, true),
           1.0
      FROM jsonb_array_elements(b.elem -> 'perguntas') WITH ORDINALITY AS q(elem, ord);
  END LOOP;

  UPDATE academia.diagnostico_importacoes
     SET status = 'aplicado', applied_at = now(), applied_by = auth.uid(),
         applied_bloco_ids = v_ids
   WHERE id = p_import_id;

  RETURN QUERY
  SELECT bl.id, bl.title,
         (SELECT count(*)::integer FROM academia.diagnostico_perguntas q WHERE q.bloco_id = bl.id)
    FROM academia.diagnostico_blocos bl
   WHERE bl.id = ANY(v_ids)
   ORDER BY bl.order_index;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.aplicar_importacao_diagnostico(uuid)
  TO authenticated, service_role;
