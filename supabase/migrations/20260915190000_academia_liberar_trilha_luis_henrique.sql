-- Academia — LUIS HENRIQUE DA SILVA GOMES (luis@brleducacao.com.br) passa a
-- constar com a DEVOLUTIVA REALIZADA e com a TRILHA e as AULAS liberadas.
--
-- Liberação pedida pela equipe (2026-09-15), fora do fluxo normal. É uma
-- migration de DADOS: ao mergear na `main` roda em PRODUÇÃO.
--
-- O QUE FAZ, para a matrícula do aluno:
--   1. Matrícula — se não houver (ex.: 20260915180000 acabou de apagá-la), cria
--      como `ensure_matricula()` criaria: a única empresa dele com Academia
--      ativa.
--   2. Devolutiva realizada — `devolutiva_realizada()` exige uma reunião
--      `devolutiva` não cancelada cujo fim já passou (fuso de Brasília).
--        • Se já existe uma: vira `completed`, presença `attended`, e se o
--          horário ainda estiver no futuro a data volta para ontem.
--        • Se não existe: cria uma em ontem 09:00–10:00, `completed`, com o CS
--          da matrícula (ou quem aprovou o relatório, ou alguém do cs_pool)
--          como professor.
--      Sem meeting_code nem evento no Google: nenhum convite é enviado, e o
--      robô de transcrição só registra `not_available`.
--   3. Etapa → `trilha` (Início e Diagnóstico deixam de mandar esperar).
--   4. Trilha aberta — o carimbo monotônico `trilha_aberta_em`, o mesmo que
--      `staff_destravar_trilha()` escreve. Abre as abas Trilha e Suporte.
--
-- AULAS: não existe liberação por aluno. Com a trilha aberta vale a regra do
-- curso — a primeira aula abre, e as seguintes abrem conforme ele conclui as
-- anteriores e passa nas provas (`is_aula_unlocked`, `modulo_liberado`).
--
-- O RELATÓRIO do diagnóstico não é tocado: ele segue dependendo de alguém
-- clicar em "Liberar para o aluno".
--
-- Chaveado pelo user_id: há três "Luis Henrique" em `profiles`. No banco local
-- o usuário não existe e o bloco não faz nada.

DO $$
DECLARE
  v_user        constant uuid := '18c92d17-895f-42dd-9985-e77eb8b20b8d';
  v_hoje_brt    timestamp := now() AT TIME ZONE 'America/Sao_Paulo';
  v_matricula   uuid;
  v_company     uuid;
  v_qtd         int;
  v_reuniao     uuid;
  v_consultor   uuid;
  v_empresa     text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_user) THEN
    RAISE NOTICE 'Liberação Academia: usuário % não existe neste banco — nada a fazer.', v_user;
    RETURN;
  END IF;

  -- 1. Matrícula ---------------------------------------------------------------
  SELECT m.id, m.company_id INTO v_matricula, v_company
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
      RAISE NOTICE 'Liberação Academia: usuário % tem % empresa(s) com Academia ativa — matrícula não criada, nada liberado.',
        v_user, v_qtd;
      RETURN;
    END IF;

    INSERT INTO academia.matriculas (user_id, company_id)
    VALUES (v_user, v_company)
    ON CONFLICT (company_id, user_id) DO UPDATE SET status = 'ativa'
    RETURNING id INTO v_matricula;

    PERFORM academia.log_evento(v_matricula, 'matricula_criada', 'matriculas', v_matricula,
                                jsonb_build_object('motivo', 'liberação pela equipe'));
  END IF;

  -- 2. Devolutiva realizada ------------------------------------------------------
  SELECT r.id INTO v_reuniao
    FROM academia.meetings r
   WHERE r.matricula_id = v_matricula
     AND r.kind = 'devolutiva'
     AND r.status <> 'cancelled'
   ORDER BY r.session_date DESC, r.start_time DESC
   LIMIT 1;

  IF v_reuniao IS NOT NULL THEN
    UPDATE academia.meetings r
       SET status               = 'completed',
           attendance_answer    = 'attended',
           attendance_marked_by = COALESCE(r.attendance_marked_by, r.consultant_user_id),
           attendance_marked_at = COALESCE(r.attendance_marked_at, now()),
           session_date         = CASE
                                    WHEN (r.session_date + r.end_time) >= v_hoje_brt
                                      THEN v_hoje_brt::date - 1
                                    ELSE r.session_date
                                  END
     WHERE r.id = v_reuniao;
  ELSE
    SELECT COALESCE(
             (SELECT m.cs_user_id FROM academia.matriculas m WHERE m.id = v_matricula),
             (SELECT s.relatorio_approved_by FROM academia.diagnostico_sessoes s
               WHERE s.matricula_id = v_matricula AND s.relatorio_approved_by IS NOT NULL
               ORDER BY s.relatorio_approved_at DESC LIMIT 1),
             (SELECT p.user_id FROM academia.cs_pool p WHERE p.user_id <> v_user LIMIT 1)
           )
      INTO v_consultor;

    IF v_consultor IS NULL THEN
      RAISE NOTICE 'Liberação Academia: nenhum professor/CS para registrar a devolutiva — reunião não criada (a trilha abre mesmo assim).';
    ELSE
      SELECT c.name INTO v_empresa FROM shared.companies c WHERE c.id = v_company;

      INSERT INTO academia.meetings (
        matricula_id, user_id, company_id, kind, title, consultant_user_id,
        session_date, start_time, end_time, status, scheduled_by, notes,
        attendance_answer, attendance_marked_by, attendance_marked_at
      ) VALUES (
        v_matricula, v_user, v_company, 'devolutiva',
        'Devolutiva do diagnóstico — ' || COALESCE(v_empresa, 'Academia do Gestor'),
        v_consultor,
        v_hoje_brt::date - 1, '09:00', '10:00', 'completed', v_consultor,
        'Registrada como realizada pela equipe (migration 20260915190000).',
        'attended', v_consultor, now()
      )
      RETURNING id INTO v_reuniao;
    END IF;
  END IF;

  -- 3. Etapa ---------------------------------------------------------------------
  UPDATE academia.matriculas
     SET etapa = 'trilha'
   WHERE id = v_matricula
     AND etapa IN ('boas_vindas', 'diagnostico', 'devolutiva');

  -- 4. Trilha aberta -------------------------------------------------------------
  UPDATE academia.matriculas
     SET trilha_aberta_em = COALESCE(trilha_aberta_em, now())
   WHERE id = v_matricula;

  PERFORM academia.log_evento(
    v_matricula, 'trilha_destravada_pela_equipe', 'matriculas', v_matricula,
    jsonb_build_object('motivo', 'devolutiva registrada e trilha liberada pela equipe',
                       'meeting_id', v_reuniao)
  );

  RAISE NOTICE 'Liberação Academia: matrícula %, devolutiva %, trilha aberta.', v_matricula, v_reuniao;
END $$;
