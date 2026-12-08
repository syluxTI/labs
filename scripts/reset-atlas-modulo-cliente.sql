-- ============================================================================
-- Atlas — reseta UM módulo de UM cliente (soft-reset, com arquivo)
-- ============================================================================
-- Alvo atual: valquiria05_vieira@hotmail.com
--             Atlas · Dia 2 (Manual 2 · Maestro) · Módulo 4 — Sistema Comercial
--
-- O módulo 4 embarca 4 atividades do Maestro, e por isso as respostas moram em
-- maestro.activity_submissions (não em atlas.*) — ver DayOutputPanel:
-- "Day 2 activities are Maestro embeds":
--   • vendas-bloco-1-mapa-consciencia   (Consciência Comercial)
--   • vendas-bloco-1-organograma        (Organograma Comercial)
--   • vendas-bloco-6-stack-tecnologia   (Meu Stack de Tecnologia)
--   • vendas-bloco-6-mapa-objecoes      (Mapa de Objeções)
--
-- Faz o mesmo que maestro.admin_reset_submissions (botão "Resetar" do Hub):
-- copia as linhas para maestro.activity_submissions_archive e apaga das vivas.
-- A RPC não serve aqui porque exige auth.uid() de admin, que é NULL no SQL
-- Editor. Aqui reset_by fica NULL e reset_reason carrega o motivo.
--
-- Efeito para a cliente: as 4 atividades voltam a "não feitas" e a contagem de
-- tentativas (trigger maestro.enforce_attempt_limit, que conta as linhas)
-- volta a zero, então ela pode refazer.
--
-- ── O QUE NÃO É TOCADO ──────────────────────────────────────────────────────
--   • Os outros módulos do Dia 2 e os outros dias do Atlas.
--   • Desbloqueio dos módulos (atlas.program_state é global, não por cliente).
--   • Outros usuários: o filtro é sempre user_id = a cliente. Ela não tem sócio
--     no workspace (shared.users_companies), então nenhuma resposta de terceiro
--     continuaria aparecendo.
--   • Documento do Dia 2 (atlas.activity_submissions, activity_key
--     'atlas-dia-output'): ela não tinha gerado nenhum em 2026-10-17.
--
-- ── COMO RODAR ──────────────────────────────────────────────────────────────
--   Dashboard › SQL Editor, UMA SEÇÃO POR VEZ:
--     1. PASSO 1 (prévia, read-only): confira e-mail e as linhas.
--     2. PASSO 2 com v_confirmar := false → simulação: aborta e mostra quantas
--        linhas seriam resetadas, sem gravar nada.
--     3. PASSO 2 com v_confirmar := true  → executa de verdade.
--     4. PASSO 3: confirma que zerou e que o arquivo recebeu as linhas.
--
--   Para outro cliente/módulo: troque o e-mail e a lista de activity_key nas
--   três seções. As chaves de cada módulo estão em src/data/atlas/*.ts
--   (blocos { type: 'activity', activity_key: ... }).
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- PASSO 1 — PRÉVIA (read-only)
-- Esperado em 2026-10-17: 4 linhas, todas 'completed', de 2026-07-25.
-- ════════════════════════════════════════════════════════════════════════════
SELECT u.id AS user_id, u.email, s.id AS submission_id, s.activity_key,
       s.status, s.created_at
FROM auth.users u
LEFT JOIN maestro.activity_submissions s
  ON s.user_id = u.id
 AND s.activity_key IN (
       'vendas-bloco-1-mapa-consciencia',
       'vendas-bloco-1-organograma',
       'vendas-bloco-6-stack-tecnologia',
       'vendas-bloco-6-mapa-objecoes'
     )
WHERE lower(u.email) = lower('valquiria05_vieira@hotmail.com')
ORDER BY s.activity_key, s.created_at;


-- ════════════════════════════════════════════════════════════════════════════
-- PASSO 2 — RESET (arquiva + apaga, tudo numa transação)
-- Com v_confirmar = false ele aborta no final (rollback) e só informa a
-- contagem. Troque para true para gravar.
-- ════════════════════════════════════════════════════════════════════════════
DO $$
DECLARE
  v_email      text    := 'valquiria05_vieira@hotmail.com';
  v_keys       text[]  := ARRAY[
                            'vendas-bloco-1-mapa-consciencia',
                            'vendas-bloco-1-organograma',
                            'vendas-bloco-6-stack-tecnologia',
                            'vendas-bloco-6-mapa-objecoes'
                          ];
  v_motivo     text    := 'Reset manual: Atlas Dia 2 · Módulo 4 (Sistema Comercial)';
  v_confirmar  boolean := false;   -- ← true para gravar de verdade

  v_user       uuid;
  v_arquivadas integer;
  v_apagadas   integer;
BEGIN
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(v_email);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário % não encontrado em auth.users', v_email;
  END IF;

  INSERT INTO maestro.activity_submissions_archive
    (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
     created_at, business_id, product_id, status, reset_by, reset_reason)
  SELECT id, user_id, activity_key, day, bloco_id, input, output, model,
         -- O arquivo ainda não tem company_id (BRL-295); preserva o tag aqui.
         created_at, coalesce(company_id, business_id), product_id, status,
         NULL, v_motivo
  FROM maestro.activity_submissions
  WHERE user_id = v_user
    AND activity_key = ANY (v_keys);
  GET DIAGNOSTICS v_arquivadas = ROW_COUNT;

  DELETE FROM maestro.activity_submissions
  WHERE user_id = v_user
    AND activity_key = ANY (v_keys);
  GET DIAGNOSTICS v_apagadas = ROW_COUNT;

  IF v_arquivadas <> v_apagadas THEN
    RAISE EXCEPTION 'Divergência: % arquivadas vs % apagadas — nada foi gravado',
      v_arquivadas, v_apagadas;
  END IF;

  IF NOT v_confirmar THEN
    RAISE EXCEPTION 'SIMULAÇÃO: % linha(s) de % seriam arquivadas e apagadas. Nada foi gravado. Troque v_confirmar para true.',
      v_apagadas, v_email;
  END IF;

  RAISE NOTICE 'OK: % linha(s) de % (user %) arquivadas e apagadas.',
    v_apagadas, v_email, v_user;
END $$;


-- ════════════════════════════════════════════════════════════════════════════
-- PASSO 3 — CONFERÊNCIA
-- Esperado depois do reset: restantes = 0, arquivadas_hoje = 4.
-- ════════════════════════════════════════════════════════════════════════════
WITH alvo AS (
  SELECT id FROM auth.users
  WHERE lower(email) = lower('valquiria05_vieira@hotmail.com')
),
chaves AS (
  SELECT unnest(ARRAY[
    'vendas-bloco-1-mapa-consciencia',
    'vendas-bloco-1-organograma',
    'vendas-bloco-6-stack-tecnologia',
    'vendas-bloco-6-mapa-objecoes'
  ]) AS k
)
SELECT
  (SELECT count(*) FROM maestro.activity_submissions s
    WHERE s.user_id = (SELECT id FROM alvo)
      AND s.activity_key IN (SELECT k FROM chaves)) AS restantes,
  (SELECT count(*) FROM maestro.activity_submissions_archive a
    WHERE a.user_id = (SELECT id FROM alvo)
      AND a.activity_key IN (SELECT k FROM chaves)
      AND a.reset_at::date = current_date)          AS arquivadas_hoje;


-- ── DESFAZER (se precisar) ──────────────────────────────────────────────────
-- As linhas continuam em maestro.activity_submissions_archive. Para restaurar:
--
-- INSERT INTO maestro.activity_submissions
--   (id, user_id, activity_key, day, bloco_id, input, output, model, created_at,
--    company_id, product_id, status)
-- SELECT submission_id, user_id, activity_key, day, bloco_id, input, output,
--        model, created_at, business_id, product_id, status
-- FROM maestro.activity_submissions_archive
-- WHERE user_id = (SELECT id FROM auth.users
--                  WHERE lower(email) = lower('valquiria05_vieira@hotmail.com'))
--   AND reset_reason = 'Reset manual: Atlas Dia 2 · Módulo 4 (Sistema Comercial)';
--
-- (O trigger de limite de tentativas roda no INSERT; se ela já tiver refeito
--  alguma atividade, o restore daquela chave pode ser barrado.)
