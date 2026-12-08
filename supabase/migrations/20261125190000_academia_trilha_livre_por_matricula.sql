ALTER TABLE academia.matriculas
  ADD COLUMN IF NOT EXISTS trilha_livre boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN academia.matriculas.trilha_livre IS
  'Liberação por matrícula: com true, toda disciplina, módulo e aula publicados ficam abertos para assistir e acessar, sem a trava sequencial. Não dispensa os 95% de vídeo para concluir nem aprova prova. Ligada só por SQL/equipe, para contas de teste e exceções.';

CREATE OR REPLACE FUNCTION academia.matricula_navega_livre(p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (()
    SELECT 1 FROM academia.matriculas m
     WHERE m.id = p_matricula_id
       AND (m.trilha_livre OR public.is_internal_staff(m.user_id))
  );
$$;

COMMENT ON FUNCTION academia.matricula_navega_livre(uuid) IS
  'Matrícula sem trava sequencial: da equipe interna (matricula_de_staff) ou com trilha_livre ligada. É o que disciplina_liberada, modulo_liberado e is_aula_unlocked consultam antes da regra do curso.';

CREATE OR REPLACE FUNCTION academia.disciplina_liberada(p_disciplina_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_anterior uuid; v_ordem int;
BEGIN
  IF academia.matricula_navega_livre(p_matricula_id) THEN RETURN true; END IF;

  SELECT sort_order INTO v_ordem FROM academia.disciplinas WHERE id = p_disciplina_id;
  IF v_ordem IS NULL THEN RETURN false; END IF;

  SELECT d.id INTO v_anterior
    FROM academia.disciplinas d
   WHERE d.is_published AND d.deleted_at IS NULL
     AND (d.sort_order, d.id) < (v_ordem, p_disciplina_id)
   ORDER BY d.sort_order DESC, d.id DESC
   LIMIT 1;

  IF v_anterior IS NULL THEN RETURN true; END IF;
  RETURN academia.disciplina_vencida(v_anterior, p_matricula_id);
END;
$$;

CREATE OR REPLACE FUNCTION academia.modulo_liberado(p_modulo_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_disciplina uuid; v_ordem int; v_anterior uuid;
BEGIN
  IF academia.matricula_navega_livre(p_matricula_id) THEN RETURN true; END IF;

  SELECT disciplina_id, sort_order INTO v_disciplina, v_ordem
    FROM academia.modulos WHERE id = p_modulo_id;
  IF v_disciplina IS NULL THEN RETURN false; END IF;

  IF NOT academia.disciplina_liberada(v_disciplina, p_matricula_id) THEN
    RETURN false;
  END IF;

  SELECT m.id INTO v_anterior
    FROM academia.modulos m
   WHERE m.disciplina_id = v_disciplina AND m.is_published AND m.deleted_at IS NULL
     AND (m.sort_order, m.id) < (v_ordem, p_modulo_id)
   ORDER BY m.sort_order DESC, m.id DESC
   LIMIT 1;

  IF v_anterior IS NULL THEN RETURN true; END IF;
  RETURN academia.modulo_vencido(v_anterior, p_matricula_id);
END;
$$;

CREATE OR REPLACE FUNCTION academia.is_aula_unlocked(p_aula_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_modulo uuid; v_proxima uuid;
BEGIN
  IF academia.matricula_navega_livre(p_matricula_id) THEN RETURN true; END IF;

  IF EXISTS (
    SELECT 1 FROM academia.aula_completions c
     WHERE c.aula_id = p_aula_id AND c.matricula_id = p_matricula_id
  ) THEN
    RETURN true;
  END IF;

  SELECT modulo_id INTO v_modulo FROM academia.aulas WHERE id = p_aula_id;
  IF v_modulo IS NULL THEN RETURN false; END IF;

  IF NOT academia.modulo_liberado(v_modulo, p_matricula_id) THEN
    RETURN false;
  END IF;

  SELECT a.id INTO v_proxima
    FROM academia.aulas a
   WHERE a.modulo_id = v_modulo AND a.is_published AND a.deleted_at IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM academia.aula_completions c
        WHERE c.aula_id = a.id AND c.matricula_id = p_matricula_id
     )
   ORDER BY a.sort_order, a.created_at
   LIMIT 1;

  RETURN v_proxima = p_aula_id;
END;
$$;

COMMENT ON FUNCTION academia.is_aula_unlocked IS
  'Bloqueio sequencial obrigatório em três níveis: disciplina → módulo → aula. É o servidor que decide — as RPCs de progresso validam por esta função. Matrícula da equipe interna ou com trilha_livre nunca está trancada.';

DO $$
DECLARE
  v_email     constant text := 'cacau@brleducacao.com.br';
  v_user      uuid;
  v_matricula uuid;
  v_ja_livre  boolean;
BEGIN
  SELECT u.id INTO v_user
    FROM auth.users u
   WHERE lower(u.email) = v_email
   ORDER BY u.created_at
   LIMIT 1;
  IF v_user IS NULL THEN
    RAISE NOTICE 'Trilha livre CACAU: nenhum usuário com e-mail % neste banco, nada a fazer.', v_email;
    RETURN;
  END IF;

  SELECT m.id, m.trilha_livre INTO v_matricula, v_ja_livre
    FROM academia.matriculas m
   WHERE m.user_id = v_user
   ORDER BY (m.status = 'ativa') DESC, m.created_at DESC
   LIMIT 1;
  IF v_matricula IS NULL THEN
    RAISE NOTICE 'Trilha livre CACAU: usuário % sem matrícula na Academia, nada a fazer.', v_user;
    RETURN;
  END IF;
  IF v_ja_livre THEN
    RAISE NOTICE 'Trilha livre CACAU: matrícula % já estava livre.', v_matricula;
    RETURN;
  END IF;

  UPDATE academia.matriculas
     SET status           = 'ativa',
         trilha_livre     = true,
         trilha_aberta_em = COALESCE(trilha_aberta_em, now()),
         etapa            = CASE
                              WHEN etapa IN ('boas_vindas', 'diagnostico', 'devolutiva')
                                THEN 'trilha'::academia.etapa
                              ELSE etapa
                            END
   WHERE id = v_matricula;

  PERFORM academia.log_evento(
    v_matricula, 'trilha_liberada_pela_equipe', 'matriculas', v_matricula,
    jsonb_build_object('motivo', 'todas as aulas liberadas para assistir e acessar (pedido da equipe, 2026-11-25)',
                       'email', v_email)
  );

  RAISE NOTICE 'Trilha livre CACAU: matrícula % com todas as aulas liberadas.', v_matricula;
END $$;
