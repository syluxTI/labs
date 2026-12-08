-- Academia do Gestor — importar o questionário do diagnóstico a partir de um PDF.
--
-- O admin sobe o PDF, uma edge function extrai blocos + perguntas com o Claude,
-- e o resultado vira uma PRÉVIA editável. Só depois de revisada a prévia é
-- aplicada em academia.diagnostico_blocos / diagnostico_perguntas.
--
-- A extração é assíncrona (EdgeRuntime.waitUntil + status nesta linha) porque
-- transcrever ~80 perguntas leva minutos: segurar a conexão do browser faria o
-- Deno matar o worker, o que chega no navegador como "CORS error".
SET check_function_bodies = false;

-- ===========================================================================
-- 1. A linha do job
-- ===========================================================================

CREATE TABLE IF NOT EXISTS academia.diagnostico_importacoes (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_bucket  text NOT NULL DEFAULT 'academia-materiais',
  storage_path    text NOT NULL,
  file_name       text NOT NULL,
  file_size_bytes bigint,
  -- text + CHECK em vez de enum PG: é o padrão da casa (diagnostico_sessoes.status)
  -- e acrescentar um estado depois é DROP/ADD CONSTRAINT, não ALTER TYPE.
  status          text NOT NULL DEFAULT 'pendente'
                  CHECK (status IN ('pendente','processando','pronto','falhou','aplicado','descartado')),
  error_message   text,
  -- Duas colunas jsonb de propósito: `resultado` é a proposta CRUA da IA e
  -- nunca é reescrita; `rascunho` é o que o admin editou. Com uma só, o
  -- primeiro autosave da prévia apagaria a única evidência de como o modelo se
  -- saiu — que é justamente o que se precisa para calibrar o prompt quando um
  -- PDF vier mal extraído.
  resultado       jsonb,
  rascunho        jsonb,
  model           text,
  usage           jsonb,
  -- O que a aplicação criou. Habilita um "desfazer importação" depois; é
  -- impossível reconstituir essa lista mais tarde.
  applied_bloco_ids uuid[],
  started_at      timestamptz,
  finished_at     timestamptz,
  applied_at      timestamptz,
  created_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  applied_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Um job em voo por vez (a Academia tem UM diagnóstico). Duas abas, dois
-- admins ou um duplo clique batem em 23505 no BANCO, não numa checagem de
-- aplicação que dá para perder. Mesmo espírito de uq_academia_diag_sessao_ativa.
CREATE UNIQUE INDEX IF NOT EXISTS uq_academia_diag_import_em_voo
  ON academia.diagnostico_importacoes ((true))
  WHERE status IN ('pendente','processando');

CREATE INDEX IF NOT EXISTS idx_academia_diag_import_recentes
  ON academia.diagnostico_importacoes (created_at DESC);

DROP TRIGGER IF EXISTS trg_academia_diag_import_touch ON academia.diagnostico_importacoes;
CREATE TRIGGER trg_academia_diag_import_touch BEFORE UPDATE ON academia.diagnostico_importacoes
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();

COMMENT ON TABLE academia.diagnostico_importacoes IS
  'Job de importação do questionário do diagnóstico a partir de um PDF. É também a trilha de auditoria da importação (created_by/applied_by/applied_bloco_ids/usage) — academia.log_evento não serve aqui, porque resolve o usuário a partir de matricula_id e retorna em silêncio quando ela é nula, como acontece com toda ação de admin.';

-- ===========================================================================
-- 2. RLS — só admin, em tudo
-- ===========================================================================

ALTER TABLE academia.diagnostico_importacoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS academia_diag_import_admin ON academia.diagnostico_importacoes;
CREATE POLICY academia_diag_import_admin ON academia.diagnostico_importacoes
  FOR ALL TO authenticated
  USING (academia.is_admin()) WITH CHECK (academia.is_admin());

GRANT ALL ON TABLE academia.diagnostico_importacoes TO anon, authenticated, service_role;

-- ===========================================================================
-- 3. Aplicar a importação
-- ===========================================================================

-- Precisa ser RPC, e não INSERT do cliente, por quatro motivos que se somam:
--
-- 1. uq_academia_diag_bloco_ordem é um ÍNDICE ÚNICO GLOBAL em
--    diagnostico_blocos(order_index) — e índice único no Postgres nunca pode
--    ser DEFERRABLE (só constraints podem). Do cliente, aplicar N blocos seria
--    SELECT max(order_index) seguido de N inserts: corrida clássica. Ela já
--    existe hoje em useSaveBloco; o LOCK TABLE abaixo serializa os dois caminhos.
-- 2. Atomicidade: o supabase-js não tem transação, e um commit parcial deixa
--    blocos órfãos que o ON DELETE RESTRICT das respostas dificulta limpar.
-- 3. slug é UNIQUE e a IA não emite slug — a deduplicação contra o que já
--    existe precisa acontecer na mesma transação do insert.
-- 4. Uma única checagem de autorização cobre criar blocos, criar perguntas e
--    marcar o job como aplicado.
--
-- O payload NÃO vem por parâmetro: a função lê coalesce(rascunho, resultado) da
-- própria linha, então é impossível aplicar algo diferente do que está
-- persistido — e a chamada é um uuid em vez de reenviar 80 perguntas.
CREATE OR REPLACE FUNCTION academia.aplicar_importacao_diagnostico(p_import_id uuid)
 RETURNS TABLE (bloco uuid, titulo text, perguntas integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_job      record;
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

  -- FOR UPDATE: duplo clique no "Confirmar" serializa, e o segundo cai no
  -- check de status abaixo em vez de duplicar os blocos.
  SELECT * INTO v_job FROM academia.diagnostico_importacoes i
   WHERE i.id = p_import_id FOR UPDATE;
  IF v_job IS NULL THEN
    RAISE EXCEPTION 'Importação não encontrada';
  END IF;
  IF v_job.status <> 'pronto' THEN
    RAISE EXCEPTION 'Esta importação não está pronta para aplicar (status: %)', v_job.status;
  END IF;

  v_payload := COALESCE(v_job.rascunho, v_job.resultado);
  IF v_payload IS NULL OR jsonb_typeof(v_payload -> 'blocos') <> 'array'
     OR jsonb_array_length(v_payload -> 'blocos') = 0 THEN
    RAISE EXCEPTION 'A prévia está vazia — nada a importar';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_payload -> 'blocos') AS bl
     WHERE jsonb_typeof(bl -> 'perguntas') <> 'array'
        OR jsonb_array_length(bl -> 'perguntas') = 0
  ) THEN
    RAISE EXCEPTION 'Há bloco sem nenhuma pergunta. Remova o bloco ou acrescente perguntas.';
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
    -- Dedup do slug contra o que já existe (inclusive os criados neste laço).
    v_slug := COALESCE(NULLIF(b.elem ->> 'slug', ''), 'bloco');
    v_sufixo := 1;
    WHILE EXISTS (SELECT 1 FROM academia.diagnostico_blocos s WHERE s.slug = v_slug) LOOP
      v_sufixo := v_sufixo + 1;
      v_slug := COALESCE(NULLIF(b.elem ->> 'slug', ''), 'bloco') || '-' || v_sufixo;
    END LOOP;

    -- is_published = false SEMPRE. Além de "revisar antes de expor", há um
    -- efeito não-óbvio: academia.concluir_diagnostico conta perguntas
    -- obrigatórias de blocos PUBLICADOS. Publicar um bloco novo com um aluno
    -- no meio da sessão trava a conclusão dele em perguntas que nunca viu.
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
