-- Academia — LUIS HENRIQUE DA SILVA GOMES (luis@brleducacao.com.br) entra na
-- TRILHA sem passar pela devolutiva.
--
-- Pedido da equipe (2026-09-21): ele está preso na etapa da devolutiva e deve
-- ser liberado para a trilha SEM a reunião.
--
-- É uma migration de DADOS: ao mergear na `main` roda em PRODUÇÃO.
--
-- POR QUE PRECISA DE MIGRATION
--
-- O portão da trilha é o carimbo `matriculas.trilha_aberta_em`
-- (20260901230000): `minha_jornada()` monta as abas a partir DELE. Só três
-- coisas o escrevem — `abrir_trilha_se_puder()`, que exige relatório aprovado E
-- devolutiva realizada; `staff_destravar_trilha()`, que exige `is_staff()` e um
-- `auth.uid()` que migration não tem; e SQL direto, que é este arquivo.
--
-- O painel admin NÃO resolve: `admin_set_etapa` mexe na etapa guardada, e
-- mudá-la para 'trilha' não abre a aba nenhuma — o carimbo continuaria NULL.
-- `staff_destravar_trilha()` é o escape hatch certo, mas não tem botão em
-- lugar nenhum da interface (nenhuma chamada em `src/`).
--
-- O QUE FAZ:
--   1. `trilha_aberta_em` — o mesmo carimbo que `staff_destravar_trilha()`
--      escreve. Abre as abas Trilha e Suporte e faz `etapa_efetiva` valer
--      'trilha'. Monotônico: nada no sistema o devolve a NULL.
--   2. `etapa` → 'trilha', para a etapa guardada (a que o painel admin mostra)
--      não seguir dizendo 'devolutiva'. Só com o carimbo `etapa_efetiva` já
--      diria 'trilha'; isto é para as duas não se contradizerem na tela.
--
-- O QUE NÃO FAZ, de propósito:
--   • NÃO cria reunião de devolutiva. É a diferença desta para 20260915190000,
--     que fabricava uma reunião `completed` em ontem para satisfazer
--     `devolutiva_realizada()`. Aqui a conversa não aconteceu e o banco segue
--     dizendo isso: `devolutiva_realizada()` continua false, e
--     `minha_jornada().devolutiva_ok` também. Nada disso trava a trilha — quem
--     manda é o carimbo.
--   • NÃO toca no relatório do diagnóstico. Desde 20260915120000 o relatório
--     aparece para o aluno quando a equipe clica em "Liberar para o aluno",
--     sem depender da devolutiva.
--   • Não impede a devolutiva depois: o agendamento não olha a etapa.
--
-- AULAS: não existe liberação por aluno. Com a trilha aberta vale a regra do
-- curso — a primeira aula abre, e as seguintes conforme ele conclui as
-- anteriores e passa nas provas (`is_aula_unlocked`, `modulo_liberado`).
--
-- ATENÇÃO — ORDEM: 20260921180000 APAGA os dados dele na Academia (pedido
-- oposto a este, do dia anterior) e está na árvore. Roda ANTES desta e apaga a
-- matrícula; esta então não encontra matrícula, avisa e não faz nada — o
-- resultado final é o dele zerado, e não liberado.
--
-- E 20260922130000 (reset a aluno iniciante, pedido de 2026-09-22) roda DEPOIS
-- desta e apaga de novo a matrícula que esta acabou de liberar. Enquanto as
-- três estiverem na árvore, o estado final dele é ALUNO INICIANTE.
--
-- Renomeada de 20260921190000 para 20260921195000: aquele timestamp já era de
-- 20260921190000_academia_liberar_trilha_cliente_testador.sql, e
-- `schema_migrations` tem `version` como chave primária — as duas juntas
-- quebravam o deploy com "duplicate key value".
--
-- Chaveado pelo user_id, e não pelo nome: há três "Luis Henrique" em
-- `profiles`. No banco local o usuário não existe e o bloco não faz nada.

DO $$
DECLARE
  v_user      constant uuid := '18c92d17-895f-42dd-9985-e77eb8b20b8d';
  v_matricula uuid;
  v_etapa     text;
  v_carimbo   timestamptz;
BEGIN
  SELECT m.id, m.etapa::text, m.trilha_aberta_em
    INTO v_matricula, v_etapa, v_carimbo
    FROM academia.matriculas m
   WHERE m.user_id = v_user
   ORDER BY (m.status = 'ativa') DESC, m.created_at DESC
   LIMIT 1;

  IF v_matricula IS NULL THEN
    RAISE NOTICE 'Trilha sem devolutiva: usuário % sem matrícula neste banco — nada a fazer.', v_user;
    RETURN;
  END IF;

  IF v_carimbo IS NOT NULL THEN
    RAISE NOTICE 'Trilha sem devolutiva: matrícula % já tinha a trilha aberta desde % — o carimbo é preservado.',
      v_matricula, v_carimbo;
  END IF;

  UPDATE academia.matriculas
     SET trilha_aberta_em = COALESCE(trilha_aberta_em, now()),
         etapa            = CASE
                              WHEN etapa IN ('boas_vindas', 'diagnostico', 'devolutiva')
                                THEN 'trilha'::academia.etapa
                              ELSE etapa
                            END
   WHERE id = v_matricula;

  PERFORM academia.log_evento(
    v_matricula, 'trilha_destravada_pela_equipe', 'matriculas', v_matricula,
    jsonb_build_object('motivo', 'liberado para a trilha sem devolutiva (pedido da equipe, 2026-09-21)',
                       'etapa_anterior', v_etapa)
  );

  RAISE NOTICE 'Trilha sem devolutiva: matrícula % liberada (etapa anterior: %).', v_matricula, v_etapa;
END $$;
