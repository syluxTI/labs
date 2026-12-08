-- Bloqueios manuais de horário do CORE, isolados do Vanguard.
--
-- Antes desta migration, o `BlockTimeDialog` da agenda do CORE escrevia em
-- `public.cs_cronograma_events` (tabela compartilhada com Vanguard), e a
-- function `core.compute_host_availability` também lia
-- `public.consultant_blocked_times` + `cs_cronograma_events`. Resultado:
-- bloquear na agenda do CORE bloqueava também no Vanguard. O user pediu
-- isolamento — bloqueios são por produto.
--
-- Nova tabela `core.consultant_blocked_times` espelha o schema do Vanguard
-- mas vive no schema `core`. A próxima migration atualiza
-- `core.compute_host_availability` pra usar ESTA tabela em vez das tabelas
-- do Vanguard.

CREATE TABLE IF NOT EXISTS core.consultant_blocked_times (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id uuid NOT NULL,
  block_date   date NOT NULL,
  start_time   time without time zone NOT NULL,
  end_time     time without time zone NOT NULL,
  reason       text,
  created_by   uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_core_consultant_blocked_times_consultant_date
  ON core.consultant_blocked_times (consultant_id, block_date);

ALTER TABLE core.consultant_blocked_times ENABLE ROW LEVEL SECURITY;

-- Staff pode ler todos os bloqueios (pra exibir na agenda de outros)
CREATE POLICY "core.consultant_blocked_times: staff read"
  ON core.consultant_blocked_times
  FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()));

-- Staff pode criar bloqueio pra qualquer staff (pra suportar o
-- fluxo "outros consultores" do dialog)
CREATE POLICY "core.consultant_blocked_times: staff insert"
  ON core.consultant_blocked_times
  FOR INSERT TO authenticated
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- Staff pode atualizar/deletar bloqueios próprios; admin pode mexer em qualquer
CREATE POLICY "core.consultant_blocked_times: own update"
  ON core.consultant_blocked_times
  FOR UPDATE TO authenticated
  USING (consultant_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "core.consultant_blocked_times: own delete"
  ON core.consultant_blocked_times
  FOR DELETE TO authenticated
  USING (consultant_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

COMMENT ON TABLE core.consultant_blocked_times IS
  'Bloqueios manuais de horário escopados ao CORE. Não afetam disponibilidade do Vanguard (e vice-versa). Consultados por core.compute_host_availability.';
