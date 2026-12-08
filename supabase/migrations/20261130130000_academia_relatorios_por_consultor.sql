CREATE TABLE IF NOT EXISTS academia.relatorio_supervisores (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE academia.relatorio_supervisores IS
  'Quem enxerga a fila de relatórios do diagnóstico INTEIRA, e não só os alunos que atende. Admin já enxerga por academia.is_admin(); esta tabela existe para a coordenação, que precisa da fila toda sem receber poder de admin.';

ALTER TABLE academia.relatorio_supervisores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS academia_relatorio_supervisores_admin ON academia.relatorio_supervisores;
CREATE POLICY academia_relatorio_supervisores_admin ON academia.relatorio_supervisores
  FOR ALL TO authenticated
  USING (academia.is_admin())
  WITH CHECK (academia.is_admin());

GRANT SELECT, INSERT, DELETE ON academia.relatorio_supervisores TO authenticated;

CREATE OR REPLACE FUNCTION academia.ve_todos_relatorios()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT academia.is_staff()
     AND (
       academia.is_admin()
       OR EXISTS (
         SELECT 1 FROM academia.relatorio_supervisores s WHERE s.user_id = auth.uid()
       )
     );
$$;

GRANT EXECUTE ON FUNCTION academia.ve_todos_relatorios() TO authenticated, service_role;

COMMENT ON FUNCTION academia.ve_todos_relatorios IS
  'Visão total da fila de relatórios: admin ou supervisor cadastrado. Exige staff — estar na tabela não transforma cliente em revisor.';

CREATE OR REPLACE FUNCTION academia.pode_ver_relatorio(p_sessao_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT academia.is_staff()
     AND (
       academia.ve_todos_relatorios()
       OR EXISTS (
         SELECT 1
           FROM academia.diagnostico_sessoes s
           JOIN academia.meetings m ON m.matricula_id = s.matricula_id
          WHERE s.id = p_sessao_id
            AND m.consultant_user_id = auth.uid()
            AND m.status <> 'cancelled'
       )
     );
$$;

GRANT EXECUTE ON FUNCTION academia.pode_ver_relatorio(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION academia.pode_ver_relatorio IS
  'O relatório de um aluno é do consultor que segue com ele: quem tem reunião não cancelada naquela matrícula. Reunião cancelada não conta — se o aluno reagenda com outra pessoa, a fila acompanha a troca.';

CREATE OR REPLACE FUNCTION academia.staff_relatorios_para_revisar()
 RETURNS TABLE(
   sessao_id       uuid,
   matricula_id    uuid,
   aluno_nome      text,
   empresa_nome    text,
   concluido_em    timestamptz,
   overall_score   numeric,
   maturity_level  text,
   relatorio       jsonb,
   status          text,
   gerado_em       timestamptz
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT s.id, s.matricula_id,
         COALESCE(p.full_name, p.email, 'Aluno'),
         COALESCE(c.name, 'Empresa'),
         s.completed_at, s.overall_score, s.maturity_level,
         s.relatorio, COALESCE(s.relatorio_status, 'pendente'), s.relatorio_generated_at
    FROM academia.diagnostico_sessoes s
    LEFT JOIN public.profiles p ON p.id = s.user_id
    LEFT JOIN public.companies c ON c.id = s.company_id
   WHERE academia.is_staff()
     AND s.status = 'concluido'
     AND (
       academia.ve_todos_relatorios()
       OR EXISTS (
         SELECT 1 FROM academia.meetings m
          WHERE m.matricula_id = s.matricula_id
            AND m.consultant_user_id = auth.uid()
            AND m.status <> 'cancelled'
       )
     )
   ORDER BY (s.relatorio_status IS DISTINCT FROM 'approved') DESC,
            s.completed_at DESC NULLS LAST;
$$;

COMMENT ON FUNCTION academia.staff_relatorios_para_revisar IS
  'Fila de revisão do consultor: só os alunos com quem ele segue. O que falta aprovar vem primeiro — o resto é histórico. Admin e supervisores (academia.ve_todos_relatorios) recebem a fila inteira.';

CREATE OR REPLACE FUNCTION academia.salvar_relatorio_diagnostico(p_sessao_id uuid, p_relatorio jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.pode_ver_relatorio(p_sessao_id) THEN
    RAISE EXCEPTION 'Apenas a equipe que segue com este aluno pode editar o relatório';
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET relatorio = p_relatorio,
         relatorio_status = 'draft',
         relatorio_approved_at = NULL,
         relatorio_approved_by = NULL
   WHERE id = p_sessao_id;
END;
$$;

CREATE OR REPLACE FUNCTION academia.aprovar_relatorio_diagnostico(
  p_sessao_id uuid,
  p_relatorio jsonb DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
BEGIN
  IF NOT academia.pode_ver_relatorio(p_sessao_id) THEN
    RAISE EXCEPTION 'Apenas a equipe que segue com este aluno pode aprovar o relatório';
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET relatorio = COALESCE(p_relatorio, relatorio),
         relatorio_status = 'approved',
         relatorio_approved_at = now(),
         relatorio_approved_by = auth.uid()
   WHERE id = p_sessao_id
     AND COALESCE(p_relatorio, relatorio) IS NOT NULL
  RETURNING matricula_id INTO v_matricula;

  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sessão sem relatório para aprovar';
  END IF;

  PERFORM academia.log_evento(
    v_matricula, 'relatorio_aprovado', 'diagnostico_sessoes', p_sessao_id, '{}'::jsonb
  );

  PERFORM academia.abrir_trilha_se_puder(v_matricula);
END;
$$;

CREATE OR REPLACE FUNCTION academia.reabrir_relatorio_diagnostico(p_sessao_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.pode_ver_relatorio(p_sessao_id) THEN
    RAISE EXCEPTION 'Apenas a equipe que segue com este aluno pode reabrir o relatório';
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET relatorio_status = 'draft',
         relatorio_approved_at = NULL,
         relatorio_approved_by = NULL
   WHERE id = p_sessao_id;
END;
$$;

DO $$
DECLARE
  v_id uuid;
BEGIN
  SELECT p.id INTO v_id
    FROM public.profiles p
   WHERE lower(p.email) = 'marciabarreira@brleducacao.com.br'
   LIMIT 1;

  IF v_id IS NULL THEN
    RAISE WARNING '[academia-relatorios] marciabarreira@brleducacao.com.br não encontrada em public.profiles: ninguém foi cadastrado como supervisor da fila de relatórios.';
  ELSE
    INSERT INTO academia.relatorio_supervisores (user_id)
    VALUES (v_id)
    ON CONFLICT (user_id) DO NOTHING;

    IF NOT public.is_internal_staff(v_id) THEN
      RAISE WARNING '[academia-relatorios] % está cadastrada como supervisora, mas não é staff interno hoje — academia.ve_todos_relatorios() só vale enquanto o papel de staff existir.', v_id;
    END IF;
  END IF;
END $$;
