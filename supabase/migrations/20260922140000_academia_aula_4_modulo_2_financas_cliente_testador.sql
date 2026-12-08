-- Academia — CLIENTETESTADOR@teste.com passa a conseguir ABRIR a 4ª aula do
-- módulo 2 de Finanças.
--
-- Pedido da equipe (2026-09-22). É uma migration de DADOS: ao mergear na `main`
-- a integração do Supabase roda isto em PRODUÇÃO.
--
-- ┌─ POR QUE ISTO NÃO É "DAR PERMISSÃO NUMA AULA" ──────────────────────────┐
-- │ NÃO EXISTE liberação por aula neste produto. Não há tabela de exceção,  │
-- │ flag na matrícula nem RPC de staff que destrave uma aula específica —   │
-- │ procurado em `academia.*`: o que existe é `staff_destravar_trilha()`,   │
-- │ que abre a ABA Trilha, e nada abaixo disso.                             │
-- │                                                                         │
-- │ Quem decide é `academia.is_aula_unlocked()`, e ela é uma CADEIA         │
-- │ sequencial de três níveis (20260822120001/20260822120002):              │
-- │                                                                         │
-- │   disciplina_liberada → a disciplina ANTERIOR está vencida              │
-- │   modulo_liberado     → disciplina liberada E módulo anterior vencido   │
-- │   is_aula_unlocked    → módulo liberado E a aula é a PRIMEIRA ainda não │
-- │                         concluída do módulo                             │
-- │                                                                         │
-- │ e "vencido" = todas as aulas publicadas concluídas + aprovação na prova │
-- │ do nível, quando existe prova publicada.                                │
-- │                                                                         │
-- │ Logo, "liberar a 4ª aula" só tem uma tradução possível no banco: deixar │
-- │ o aluno com o PROGRESSO de quem chegou até ali. É o que esta migration  │
-- │ faz — e é por isso que ela escreve `aula_completions` e `tentativas`,   │
-- │ e não um campo de permissão que não existe.                             │
-- └─────────────────────────────────────────────────────────────────────────┘
--
-- O QUE FAZ:
--   1. Garante a matrícula (mesma regra de 20260921210000: só cria se a pessoa
--      estiver em EXATAMENTE uma empresa com Academia ativa).
--   2. Reafirma `trilha_aberta_em` e `etapa = 'trilha'`. Já foi feito em
--      20260921210000; vai de novo para esta migration valer sozinha — sem a
--      aba Trilha aberta, destravar a aula não apareceria na tela.
--   3. Resolve o ALVO pelo NOME e pela POSIÇÃO (ver o bloco de resolução
--      abaixo), na mesma ordenação que as funções de liberação usam.
--   4. Conclui TODAS as aulas publicadas anteriores ao alvo na ordem canônica
--      do curso (`academia.aulas_ordenadas`), inclusive as 3 primeiras do
--      módulo 2 de Finanças.
--   5. Aprova as PROVAS publicadas de módulo e de disciplina estritamente
--      anteriores ao módulo alvo — sem elas `modulo_vencido`/`disciplina_vencida`
--      continuam false e o passo 4 sozinho não abre nada.
--   6. Confere `is_aula_unlocked()` no fim e grita no log se não abriu.
--
-- O QUE NÃO FAZ, de propósito:
--   • NÃO aprova a prova do PRÓPRIO módulo 2 nem a prova da disciplina
--     Finanças. O aluno para exatamente na aula pedida; o que vem depois dela
--     segue trancado pela regra normal.
--   • NÃO escreve `aula_video_progress`. As aulas anteriores ficam concluídas
--     com 0% de vídeo assistido — é cosmético (o cadeado não olha o vídeo) e é
--     honesto: ninguém assistiu.
--   • NÃO cria `respostas` nem preenche `snapshot` das tentativas forjadas.
--     Uma prova aprovada sem resposta nenhuma é o registro fiel do que
--     aconteceu: a aprovação foi concedida, não conquistada. `snapshot` não é
--     lido em lugar nenhum do front (só é escrito ao ABRIR tentativa), então
--     nulo não quebra tela.
--   • NÃO concede entitlement. Sem acesso ao produto, `has_access()` fecha a
--     Academia antes de qualquer aba — o bloco avisa no log em vez de liberar
--     por conta própria.
--
-- CONTA DE TESTE, e só ela: tudo é chaveado por `clientetestador@teste.com`.
-- Forjar progresso é aceitável aqui porque a conta existe para isso; não é
-- receita para aluno de verdade, que perderia o sentido do próprio histórico.
--
-- ┌─ COMO O ALVO É RESOLVIDO, e por que não por UUID ───────────────────────┐
-- │ O catálogo da Academia é cadastrado pelo painel, em produção — não há   │
-- │ um único id de disciplina/módulo/aula neste repositório. UUID escrito à │
-- │ mão aqui seria chute.                                                   │
-- │                                                                         │
-- │ Então: disciplina cujo título casa com '%finan%' (pega "Finanças",      │
-- │ "Financeiro", "Gestão Financeira"), exigindo casar com UMA só — duas    │
-- │ disciplinas parecidas é ambiguidade, e o certo é ABORTAR e avisar, não  │
-- │ escolher por alguém. Dentro dela, o 2º módulo publicado por             │
-- │ (sort_order, id) — a mesma ordem de `modulo_liberado` —, e dentro do    │
-- │ módulo a 4ª aula publicada por (sort_order, created_at) — a mesma ordem │
-- │ de `is_aula_unlocked`. Ordenar diferente das funções de liberação abre  │
-- │ a aula errada.                                                          │
-- │                                                                         │
-- │ Não achou? O bloco LISTA no log o que existe e não escreve nada. Num    │
-- │ banco local sem catálogo ele simplesmente não faz nada.                 │
-- └─────────────────────────────────────────────────────────────────────────┘
--
-- Re-executável: completions entram com ON CONFLICT DO NOTHING e provas só são
-- forjadas quando `aprovado_em()` ainda é false. Rodar duas vezes não duplica.

DO $$
DECLARE
  v_email     constant text := 'clientetestador@teste.com';
  v_padrao    constant text := '%finan%';
  v_pos_mod   constant int  := 2;  -- "módulo 2"
  v_pos_aula  constant int  := 4;  -- "4ª aula"

  v_user        uuid;
  v_matricula   uuid;
  v_company     uuid;
  v_qtd         int;
  v_disc        uuid;
  v_disc_nome   text;
  v_disc_ordem  int;
  v_mod         uuid;
  v_mod_nome    text;
  v_mod_ordem   int;
  v_aula        uuid;
  v_aula_nome   text;
  v_ordem_alvo  bigint;
  v_concluidas  int := 0;
  v_provas      int := 0;
  v_numero      int;
  v_nota        numeric(5,2);
  v_prova       record;
  v_lista       text;
BEGIN
  -- ─── 1. Usuário ───────────────────────────────────────────────────────────
  SELECT u.id INTO v_user
    FROM auth.users u
   WHERE lower(u.email) = v_email
   ORDER BY u.created_at
   LIMIT 1;

  IF v_user IS NULL THEN
    RAISE NOTICE 'Aula 4 M2 Financas: nenhum usuário com e-mail % neste banco — nada a fazer.', v_email;
    RETURN;
  END IF;

  IF NOT academia.has_access(v_user) THEN
    RAISE NOTICE 'Aula 4 M2 Financas: usuário % NÃO tem acesso à Academia (entitlement/role). Libere no painel; o progresso abaixo já fica gravado.', v_user;
  END IF;

  -- ─── 2. Matrícula ─────────────────────────────────────────────────────────
  SELECT m.id, m.company_id
    INTO v_matricula, v_company
    FROM academia.matriculas m
   WHERE m.user_id = v_user
   ORDER BY (m.status = 'ativa') DESC, m.created_at DESC
   LIMIT 1;

  IF v_matricula IS NULL THEN
    SELECT count(*), (array_agg(uc.company_id))[1] INTO v_qtd, v_company
      FROM shared.users_companies uc
      JOIN shared.company_entitlements ce
        ON ce.company_id = uc.company_id
       AND ce.product = 'academia'::public.product_name
       AND ce.status IN ('active', 'trialing')
     WHERE uc.user_id = v_user;

    IF v_qtd <> 1 THEN
      RAISE NOTICE 'Aula 4 M2 Financas: usuário % está em % empresa(s) com Academia ativa — matrícula não criada, nada liberado.',
        v_user, v_qtd;
      RETURN;
    END IF;

    INSERT INTO academia.matriculas (user_id, company_id)
    VALUES (v_user, v_company)
    ON CONFLICT (company_id, user_id) DO UPDATE SET status = 'ativa'
    RETURNING id INTO v_matricula;

    PERFORM academia.log_evento(v_matricula, 'matricula_criada', 'matriculas', v_matricula,
                                jsonb_build_object('motivo', 'conta de teste liberada até a 4a aula do módulo 2 de Finanças'));
  END IF;

  -- ─── 3. Aba Trilha aberta ─────────────────────────────────────────────────
  -- Monotônico, igual a `staff_destravar_trilha()`: carimbo que já existe é
  -- preservado.
  UPDATE academia.matriculas
     SET status           = 'ativa',
         trilha_aberta_em = COALESCE(trilha_aberta_em, now()),
         etapa            = CASE
                              WHEN etapa IN ('boas_vindas', 'diagnostico', 'devolutiva')
                                THEN 'trilha'::academia.etapa
                              ELSE etapa
                            END
   WHERE id = v_matricula;

  -- ─── 4. Resolve a disciplina ──────────────────────────────────────────────
  SELECT count(*), (array_agg(d.id ORDER BY d.sort_order))[1]
    INTO v_qtd, v_disc
    FROM academia.disciplinas d
   WHERE d.is_published AND d.deleted_at IS NULL
     AND d.title ILIKE v_padrao;

  IF v_qtd <> 1 THEN
    SELECT string_agg(d.title, ' | ' ORDER BY d.sort_order) INTO v_lista
      FROM academia.disciplinas d
     WHERE d.is_published AND d.deleted_at IS NULL;

    RAISE NOTICE 'Aula 4 M2 Financas: % disciplina(s) publicada(s) casam com "%" — nada liberado. Disciplinas existentes: %',
      v_qtd, v_padrao, COALESCE(v_lista, '(nenhuma)');
    RETURN;
  END IF;

  SELECT d.title, d.sort_order INTO v_disc_nome, v_disc_ordem
    FROM academia.disciplinas d WHERE d.id = v_disc;

  -- ─── 5. Resolve o módulo 2 ────────────────────────────────────────────────
  SELECT m.id, m.title, m.sort_order
    INTO v_mod, v_mod_nome, v_mod_ordem
    FROM academia.modulos m
   WHERE m.disciplina_id = v_disc AND m.is_published AND m.deleted_at IS NULL
   ORDER BY m.sort_order, m.id
  OFFSET (v_pos_mod - 1) LIMIT 1;

  IF v_mod IS NULL THEN
    SELECT count(*) INTO v_qtd FROM academia.modulos m
     WHERE m.disciplina_id = v_disc AND m.is_published AND m.deleted_at IS NULL;
    RAISE NOTICE 'Aula 4 M2 Financas: a disciplina "%" tem % módulo(s) publicado(s) — não há um %o. Nada liberado.',
      v_disc_nome, v_qtd, v_pos_mod;
    RETURN;
  END IF;

  -- ─── 6. Resolve a 4ª aula ─────────────────────────────────────────────────
  SELECT a.id, a.title
    INTO v_aula, v_aula_nome
    FROM academia.aulas a
   WHERE a.modulo_id = v_mod AND a.is_published AND a.deleted_at IS NULL
   ORDER BY a.sort_order, a.created_at
  OFFSET (v_pos_aula - 1) LIMIT 1;

  IF v_aula IS NULL THEN
    SELECT count(*) INTO v_qtd FROM academia.aulas a
     WHERE a.modulo_id = v_mod AND a.is_published AND a.deleted_at IS NULL;
    RAISE NOTICE 'Aula 4 M2 Financas: o módulo "%" (%o de "%") tem % aula(s) publicada(s) — não há uma %a. Nada liberado.',
      v_mod_nome, v_pos_mod, v_disc_nome, v_qtd, v_pos_aula;
    RETURN;
  END IF;

  SELECT ao.ordem_global INTO v_ordem_alvo
    FROM academia.aulas_ordenadas ao WHERE ao.aula_id = v_aula;

  RAISE NOTICE 'Aula 4 M2 Financas: alvo = "%" (aula %) do módulo "%" (%o) da disciplina "%"; posição % na ordem do curso.',
    v_aula_nome, v_pos_aula, v_mod_nome, v_pos_mod, v_disc_nome, v_ordem_alvo;

  -- ─── 7. Conclui tudo que vem antes ────────────────────────────────────────
  -- `aulas_ordenadas` é a ordem canônica do curso (disciplina → módulo → aula)
  -- e já filtra publicado/não-apagado nos três níveis, que é exatamente o
  -- universo que `modulo_vencido` conta. O trigger de denormalização preenche
  -- user_id/company_id a partir da matrícula.
  INSERT INTO academia.aula_completions (aula_id, matricula_id)
  SELECT ao.aula_id, v_matricula
    FROM academia.aulas_ordenadas ao
   WHERE ao.ordem_global < v_ordem_alvo
  ON CONFLICT (aula_id, matricula_id) DO NOTHING;

  GET DIAGNOSTICS v_concluidas = ROW_COUNT;

  -- ─── 8. Aprova as provas anteriores ───────────────────────────────────────
  -- Estritamente ANTES do módulo alvo: a prova do próprio módulo 2 e a da
  -- disciplina Finanças ficam de fora, senão o aluno sairia liberado além da
  -- aula pedida.
  FOR v_prova IN
    SELECT av.id, av.title, av.passing_score,
           'módulo "' || m.title || '"' AS onde
      FROM academia.avaliacoes av
      JOIN academia.modulos      m ON m.id = av.modulo_id
      JOIN academia.disciplinas  d ON d.id = m.disciplina_id
     WHERE av.scope = 'modulo' AND av.kind = 'prova' AND av.is_published
       AND m.is_published AND m.deleted_at IS NULL
       AND d.is_published AND d.deleted_at IS NULL
       AND (d.sort_order, m.sort_order) < (v_disc_ordem, v_mod_ordem)
    UNION ALL
    SELECT av.id, av.title, av.passing_score,
           'disciplina "' || d.title || '"'
      FROM academia.avaliacoes av
      JOIN academia.disciplinas d ON d.id = av.disciplina_id
     WHERE av.scope = 'disciplina' AND av.kind = 'prova' AND av.is_published
       AND d.is_published AND d.deleted_at IS NULL
       AND d.sort_order < v_disc_ordem
  LOOP
    CONTINUE WHEN academia.aprovado_em(v_prova.id, v_matricula);

    SELECT COALESCE(max(t.attempt_number), 0) + 1 INTO v_numero
      FROM academia.tentativas t
     WHERE t.avaliacao_id = v_prova.id AND t.matricula_id = v_matricula;

    -- Nota cheia, mas nunca abaixo do corte: `passing_score` é editável no
    -- painel e nada impede alguém pôr 100. Gravar uma nota menor que o corte
    -- deixaria `passed = true` brigando com a nota na tela da equipe.
    v_nota := greatest(100::numeric(5,2), COALESCE(v_prova.passing_score, 0));

    INSERT INTO academia.tentativas
      (avaliacao_id, matricula_id, attempt_number, status,
       started_at, submitted_at, graded_at, score, max_score, passed)
    VALUES
      (v_prova.id, v_matricula, v_numero, 'corrigida',
       now(), now(), now(), v_nota, v_nota, true);

    v_provas := v_provas + 1;

    RAISE NOTICE 'Aula 4 M2 Financas: prova "%" (%) marcada como aprovada (tentativa %, sem respostas — concedida, não realizada).',
      v_prova.title, v_prova.onde, v_numero;
  END LOOP;

  PERFORM academia.log_evento(
    v_matricula, 'progresso_concedido_pela_equipe', 'aulas', v_aula,
    jsonb_build_object(
      'motivo',           'conta de teste liberada para abrir a 4a aula do módulo 2 de Finanças (pedido da equipe, 2026-09-22)',
      'email',            v_email,
      'disciplina',       v_disc_nome,
      'modulo',           v_mod_nome,
      'aula',             v_aula_nome,
      'aulas_concluidas', v_concluidas,
      'provas_aprovadas', v_provas)
  );

  -- ─── 9. Confere ───────────────────────────────────────────────────────────
  -- A cadeia tem três níveis e esta migration mexe em dois deles; conferir pela
  -- própria função é a única forma de o log do deploy dizer a VERDADE sobre o
  -- cadeado, em vez de "rodou sem erro".
  IF academia.is_aula_unlocked(v_aula, v_matricula) THEN
    RAISE NOTICE 'Aula 4 M2 Financas: OK — "%" está liberada. % aula(s) concluída(s) e % prova(s) aprovada(s) para chegar lá.',
      v_aula_nome, v_concluidas, v_provas;
  ELSE
    RAISE WARNING 'Aula 4 M2 Financas: a aula "%" continua TRANCADA depois de % conclusão(ões) e % prova(s). Conferir à mão com academia.meu_mapa_liberacao() — pode haver prova de escopo inesperado ou aula despublicada no meio do caminho.',
      v_aula_nome, v_concluidas, v_provas;
  END IF;
END $$;
