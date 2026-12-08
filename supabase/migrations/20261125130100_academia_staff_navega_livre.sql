CREATE OR REPLACE FUNCTION academia.matricula_de_staff(p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM academia.matriculas m
     WHERE m.id = p_matricula_id
       AND public.is_internal_staff(m.user_id)
  );
$$;

COMMENT ON FUNCTION academia.matricula_de_staff(uuid) IS
  'Matrícula cujo dono é da equipe interna (admin, diretor, consultor, CS). A equipe navega a Academia sem a trava sequencial, sem exigência de vídeo assistido e sem prova.';

CREATE OR REPLACE FUNCTION academia.disciplina_liberada(p_disciplina_id uuid, p_matricula_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_anterior uuid; v_ordem int;
BEGIN
  IF academia.matricula_de_staff(p_matricula_id) THEN RETURN true; END IF;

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
  IF academia.matricula_de_staff(p_matricula_id) THEN RETURN true; END IF;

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
  IF academia.matricula_de_staff(p_matricula_id) THEN RETURN true; END IF;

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
  'Bloqueio sequencial obrigatório em três níveis: disciplina → módulo → aula. É o servidor que decide — as RPCs de progresso validam por esta função. Matrícula de alguém da equipe interna nunca está trancada.';

CREATE OR REPLACE FUNCTION academia.mark_aula_complete(p_aula_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_percent integer;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    IF academia.is_staff() THEN RETURN; END IF;
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  IF NOT academia.is_aula_unlocked(p_aula_id, v_matricula) THEN
    RAISE EXCEPTION 'Aula bloqueada: conclua as anteriores primeiro';
  END IF;

  IF NOT academia.matricula_de_staff(v_matricula) THEN
    SELECT p.percent_watched INTO v_percent
      FROM academia.aula_video_progress p
     WHERE p.aula_id = p_aula_id AND p.matricula_id = v_matricula;

    IF COALESCE(v_percent, 0) < 95 THEN
      RAISE EXCEPTION 'Assista a aula até o fim para concluí-la (progresso atual: %/100)', COALESCE(v_percent, 0);
    END IF;
  END IF;

  INSERT INTO academia.aula_completions (aula_id, matricula_id)
  VALUES (p_aula_id, v_matricula)
  ON CONFLICT (aula_id, matricula_id) DO NOTHING;

  PERFORM academia.log_evento(v_matricula, 'aula_concluida', 'aulas', p_aula_id);
END;
$$;

CREATE OR REPLACE FUNCTION academia.upsert_video_progress(
  p_aula_id          uuid,
  p_percent          integer,
  p_position_seconds integer DEFAULT 0
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid; v_clamped integer;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    IF academia.is_staff() THEN RETURN; END IF;
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  IF NOT academia.is_aula_unlocked(p_aula_id, v_matricula) THEN
    RAISE EXCEPTION 'Aula bloqueada: conclua as anteriores primeiro';
  END IF;

  v_clamped := GREATEST(0, LEAST(100, COALESCE(p_percent, 0)));

  INSERT INTO academia.aula_video_progress
    (aula_id, matricula_id, percent_watched, last_position_seconds, reached_50, reached_100)
  VALUES
    (p_aula_id, v_matricula, v_clamped, GREATEST(0, COALESCE(p_position_seconds, 0)),
     v_clamped >= 50, v_clamped >= 95)
  ON CONFLICT (aula_id, matricula_id) DO UPDATE SET
    percent_watched       = GREATEST(academia.aula_video_progress.percent_watched, EXCLUDED.percent_watched),
    last_position_seconds = EXCLUDED.last_position_seconds,
    reached_50            = academia.aula_video_progress.reached_50 OR EXCLUDED.reached_50,
    reached_100           = academia.aula_video_progress.reached_100 OR EXCLUDED.reached_100,
    last_updated_at       = now();
END;
$$;

COMMENT ON FUNCTION academia.mark_aula_complete(uuid) IS
  'Conclui a aula do aluno logado. Exige matrícula ativa, aula liberada e 95% de vídeo assistido. Para a equipe interna (matricula_de_staff) não exige vídeo nem liberação. NÃO exige aprovação nos exercícios da aula (scope ''aula''). As provas de módulo/disciplina/trilha seguem gateando o avanço do aluno.';

CREATE OR REPLACE FUNCTION academia.meu_mapa_liberacao()
 RETURNS TABLE(
   tipo     text,
   id       uuid,
   liberado boolean,
   vencido  boolean,
   motivo   text
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_matricula uuid;
BEGIN
  v_matricula := academia.my_matricula_id();

  IF academia.is_staff() THEN
    RETURN QUERY
      SELECT 'disciplina'::text, d.id, true,
             v_matricula IS NOT NULL AND academia.disciplina_vencida(d.id, v_matricula),
             'Visualização da equipe'::text
        FROM academia.disciplinas d
       WHERE d.is_published AND d.deleted_at IS NULL
      UNION ALL
      SELECT 'modulo'::text, m.id, true,
             v_matricula IS NOT NULL AND academia.modulo_vencido(m.id, v_matricula),
             'Visualização da equipe'::text
        FROM academia.modulos m
       WHERE m.is_published AND m.deleted_at IS NULL
      UNION ALL
      SELECT 'aula'::text, a.id, true,
             v_matricula IS NOT NULL AND EXISTS (
               SELECT 1 FROM academia.aula_completions c
                WHERE c.aula_id = a.id AND c.matricula_id = v_matricula
             ),
             'Visualização da equipe'::text
        FROM academia.aulas a
       WHERE a.is_published AND a.deleted_at IS NULL;
    RETURN;
  END IF;

  IF v_matricula IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH disc AS (
    SELECT d.id, d.title, d.sort_order,
           academia.disciplina_liberada(d.id, v_matricula) AS liberada,
           academia.disciplina_vencida(d.id, v_matricula)  AS vencida
      FROM academia.disciplinas d
     WHERE d.is_published AND d.deleted_at IS NULL
  ),
  mod AS (
    SELECT m.id, m.title, m.sort_order, m.disciplina_id,
           academia.modulo_liberado(m.id, v_matricula) AS liberado,
           academia.modulo_vencido(m.id, v_matricula)  AS vencido
      FROM academia.modulos m
      JOIN disc ON disc.id = m.disciplina_id
     WHERE m.is_published AND m.deleted_at IS NULL
  )
  SELECT 'disciplina'::text, disc.id, disc.liberada, disc.vencida,
         CASE WHEN disc.liberada THEN NULL
              ELSE 'Conclua a disciplina anterior, inclusive a prova dela.'
         END
    FROM disc

  UNION ALL

  SELECT 'modulo'::text, mod.id, mod.liberado, mod.vencido,
         CASE
           WHEN mod.liberado THEN NULL
           WHEN NOT (SELECT disc.liberada FROM disc WHERE disc.id = mod.disciplina_id)
             THEN 'Esta disciplina ainda não abriu.'
           ELSE 'Termine o módulo anterior e seja aprovado na prova dele.'
         END
    FROM mod

  UNION ALL

  SELECT 'aula'::text, a.id,
         academia.is_aula_unlocked(a.id, v_matricula),
         EXISTS (
           SELECT 1 FROM academia.aula_completions c
            WHERE c.aula_id = a.id AND c.matricula_id = v_matricula
         ),
         CASE
           WHEN academia.is_aula_unlocked(a.id, v_matricula) THEN NULL
           WHEN NOT mod.liberado THEN 'Este módulo ainda não abriu.'
           ELSE 'Conclua a aula anterior.'
         END
    FROM academia.aulas a
    JOIN mod ON mod.id = a.modulo_id
   WHERE a.is_published AND a.deleted_at IS NULL;
END;
$$;

COMMENT ON FUNCTION academia.meu_mapa_liberacao IS
  'O que o aluno logado pode abrir, e por que não pode o resto. Fonte única do cadeado: o front desenha, não decide. Para a equipe interna tudo vem liberado, com ou sem matrícula.';
