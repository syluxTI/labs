-- ---------------------------------------------------------------------------
-- Academia: o papel visível deixa de se chamar PROFESSOR e passa a CONSULTOR
--
-- Só o VOCABULÁRIO muda. A coluna continua `consultant_user_id`, o papel do
-- pool continua `'professor'` e as funções continuam com os mesmos nomes — o
-- que muda é o texto que o aluno lê.
--
-- O único texto que o banco produz é o fallback de nome nas atas: quando o
-- perfil de quem conduziu não tem `full_name`, a ata dizia "Professor BRL".
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.minhas_atas()
 RETURNS TABLE(
   meeting_id     uuid,
   kind           text,
   titulo         text,
   session_date   date,
   ata            jsonb,
   aprovada_em    timestamptz,
   consultor_nome text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.id,
         m.kind,
         m.title,
         m.session_date,
         m.ata,
         m.ata_approved_at,
         COALESCE(p.full_name, 'Consultor BRL')
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.ata_status = 'approved'
     AND m.ata IS NOT NULL
   ORDER BY m.session_date DESC, m.start_time DESC;
$$;

CREATE OR REPLACE FUNCTION academia.minha_ata_devolutiva()
 RETURNS TABLE(
   meeting_id uuid, session_date date, ata jsonb, aprovada_em timestamptz,
   consultor_nome text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.id, m.session_date, m.ata, m.ata_approved_at,
         COALESCE(p.full_name, 'Consultor BRL')
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.kind = 'devolutiva'
     AND m.ata_status = 'approved'
     AND m.ata IS NOT NULL
   ORDER BY m.session_date DESC
   LIMIT 1;
$$;

COMMENT ON COLUMN academia.meetings.consultant_user_id IS
  'Quem conduz a devolutiva. Na interface da Academia esse papel se chama '
  'CONSULTOR (até 2026-09 se chamava PROFESSOR). O papel do pool continua '
  'gravado como ''professor'' em academia.cs_pool.papel — renomear o dado '
  'custaria mais do que vale.';
