import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { toast } from "sonner";

// A devolutiva só tem conteúdo de fato quando ai_insights contém o relatório
// (`{ report: ... }`) — mesmo critério do painel (CarteiraClientePanel.aiInsights).
function hasDevolutivaContent(devolutiva: { ai_insights?: unknown } | null | undefined): boolean {
  const ai = devolutiva?.ai_insights as any;
  return !!ai && typeof ai === 'object' && 'report' in ai;
}

// Status da devolutiva como a carteira deve enxergá-lo:
// - publicado            → 'approved' (já enviado ao cliente)
// - draft/pending + conteúdo gerado → 'draft' (de fato aguardando aprovação)
// - draft/pending SEM conteúdo      → null (apenas agendada / estado órfão; NÃO é pendente de aprovação)
// Sem esse gate, uma devolutiva só agendada (ou marcada 'draft' sem relatório)
// aparece indevidamente no filtro "Devolutiva — Pendente Aprovação".
function deriveDevolutivaStatus(
  devolutiva: { ai_report_status?: string | null; reports_published_at?: string | null; ai_insights?: unknown } | null | undefined,
): string | null {
  if (!devolutiva) return null;
  if (devolutiva.reports_published_at) return 'approved';
  const status = devolutiva.ai_report_status || null;
  if (status === 'approved') return 'approved';
  if (status === 'draft' || status === 'pending') {
    return hasDevolutivaContent(devolutiva) ? 'draft' : null;
  }
  // 'generating' / 'failed' / outros: repassa como veio (a UI trata cada um).
  return status;
}

export interface SessionSummary {
  session_date: string;
  start_time: string;
  end_time: string;
  session_type: string | null;
}

export interface CompanyContact {
  company_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  address: string | null;
  instagram_handle: string | null;
  birth_date: string | null;
  marital_status: string | null;
  children: boolean | null;
  profile_photo_url: string | null;
}

export interface ConsultorCompany {
  id: string;
  company_id: string;
  role: string;
  is_primary: boolean;
  company: {
    id: string;
    name: string;
    trading_name: string | null;
    journey_status: string;
    health_score: number | null;
    segment: string | null;
    logo_url: string | null;
    cnpj: string | null;
    number_employees: string | null;
    website: string | null;
    notes: string | null;
    instagram_handle: string | null;
    years_in_business: number | null;
    business_units: number | null;
    has_partners: boolean | null;
    services_description: string | null;
    current_monthly_revenue: number | null;
    projected_annual_revenue: number | null;
    main_pain_points: string | null;
    vanguard_expectations: string | null;
    average_ticket: number | null;
    updated_at: string;
  };
  nextSession: SessionSummary | null;
  lastSession: SessionSummary | null;
  totalSessions: number;
  devolutivaStatus: string | null;
  reportsPublishedAt: string | null;
  npsScore?: number | null;
  satisfactionScore?: number | null;
}

export interface ConsultorSession {
  id: string;
  company_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  session_type: string;
  status: string;
  meeting_url: string | null;
  notes: string | null;
  company: {
    name: string;
    trading_name: string | null;
  };
}

export interface ConsultorTask {
  id: string;
  company_id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  company: {
    name: string;
  };
}

/** Colunas da empresa na carteira do consultor (embed das reuniões e busca direta). */
const COMPANY_COLUMNS = `
  id, name, trading_name, logo_url, segment, journey_status, health_score,
  cnpj, number_employees, website, notes,
  services_description, current_monthly_revenue, average_ticket,
  years_in_business, instagram_handle,
  has_partners, business_units,
  projected_annual_revenue, updated_at
`;

export function useConsultorData() {
  const { user, profile, isCS } = useAuthContext();
  const queryClient = useQueryClient();

  // Carteira de clientes: empresas com reuniões do consultor + carteira declarada
  const { data: consultantCompanies = [], isLoading: loadingConsultantCompanies } = useQuery({
    queryKey: ['consultor-companies', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const [{ data, error }, { data: carteira }] = await Promise.all([
        supabase
          .from('consulting_sessions')
          .select(`
            id, session_date, start_time, end_time, status, session_type, ai_report_status, reports_published_at, ai_insights,
            company:companies(${COMPANY_COLUMNS})
          `)
          .eq('consultant_id', user.id),
        // Carteira declarada (Equipe Responsável › Consultor): empresa herdada
        // de quem saiu ou ainda sem reunião também aparece na lista.
        supabase
          .from('company_team_members')
          .select('company_id')
          .eq('user_id', user.id)
          .eq('role', 'consultant'),
      ]);

      if (error) throw error;

      const rows = (data || []).filter(d => d.company);
      const today = new Date().toISOString().split('T')[0];

      const byCompany = new Map<string, { company: any; sessions: typeof rows }>();
      for (const row of rows) {
        const cid = (row.company as any).id as string;
        if (!byCompany.has(cid)) {
          byCompany.set(cid, { company: row.company, sessions: [] });
        }
        byCompany.get(cid)!.sessions.push(row);
      }

      const semReuniao = [...new Set((carteira ?? []).map(t => t.company_id))].filter(id => !byCompany.has(id));
      if (semReuniao.length > 0) {
        const { data: extras } = await supabase
          .from('companies')
          .select(COMPANY_COLUMNS)
          .in('id', semReuniao);
        for (const company of (extras ?? []) as any[]) {
          byCompany.set(company.id, { company, sessions: [] });
        }
      }

      // Dores/expectativas do typeform vivem em vanguard.company_data
      // (BRL-295) — busca em lote e mescla no shape de ConsultorCompany.
      if (byCompany.size > 0) {
        const { data: vps } = await supabase
          .schema('vanguard')
          .from('company_data' as never)
          .select('company_id, main_pain_points, vanguard_expectations')
          .in('company_id', Array.from(byCompany.keys()));
        for (const vp of (vps ?? []) as Array<{
          company_id: string;
          main_pain_points: string | null;
          vanguard_expectations: string | null;
        }>) {
          const entry = byCompany.get(vp.company_id);
          if (entry) {
            entry.company.main_pain_points = vp.main_pain_points;
            entry.company.vanguard_expectations = vp.vanguard_expectations;
          }
        }
      }

      return Array.from(byCompany.entries()).map(([cid, { company, sessions }]) => {
        const future = sessions
          .filter(s => s.session_date >= today && s.status === 'scheduled')
          .sort((a, b) => a.session_date.localeCompare(b.session_date) || a.start_time.localeCompare(b.start_time));

        const past = sessions
          .filter(s => s.session_date < today || s.status === 'completed')
          .sort((a, b) => b.session_date.localeCompare(a.session_date) || b.start_time.localeCompare(a.start_time));

        const toSummary = (s: typeof rows[0]): SessionSummary => ({
          session_date: s.session_date,
          start_time: s.start_time,
          end_time: s.end_time,
          session_type: s.session_type,
        });

        // Pega a devolutiva mais recente (mesma lógica do painel), não a
        // primeira arbitrária da query — uma empresa pode ter múltiplas sessões
        // de devolutiva e o painel sempre usa a mais nova por session_date.
        const devolutiva = sessions
          .filter(s => s.session_type === 'devolutiva')
          .sort((a, b) => (b.session_date || '').localeCompare(a.session_date || ''))[0];
        const devolutivaStatus = deriveDevolutivaStatus(devolutiva);

        return {
          id: cid,
          company_id: cid,
          role: 'consultant',
          is_primary: false,
          company,
          nextSession: future[0] ? toSummary(future[0]) : null,
          lastSession: past[0] ? toSummary(past[0]) : null,
          // Total conta apenas sessões "vivas" — uma reunião cancelada/remarcada
          // (status cancelled/no_show) não deve inflar a contagem nem dar a falsa
          // impressão de que aconteceram mais reuniões do que de fato existem.
          totalSessions: sessions.filter(s => s.status !== 'cancelled' && s.status !== 'no_show').length,
          devolutivaStatus,
          reportsPublishedAt: (devolutiva as any)?.reports_published_at || null,
        } as ConsultorCompany;
      });
    },
    enabled: !!user?.id && !isCS,
  });

  // CS carteira — companies assigned via company_team_members
  const { data: csCompanies = [], isLoading: loadingCSCompanies } = useQuery({
    queryKey: ['cs-companies', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      // 1. Get company assignments for this CS
      const { data: assignments, error: assignErr } = await supabase
        .from('company_team_members')
        .select(`
          company_id,
          companies(
            id, name, trading_name, logo_url, segment, journey_status, health_score,
            cnpj, number_employees, website, notes,
            services_description, current_monthly_revenue, average_ticket,
            years_in_business, instagram_handle,
            has_partners, business_units,
            projected_annual_revenue, updated_at
          )
        `)
        .eq('user_id', user.id)
        .eq('role', 'cs');
      if (assignErr) throw assignErr;

      const companyIds = (assignments || []).map(a => a.company_id);
      if (companyIds.length === 0) return [];

      // 2. Fetch sessions for these companies to populate next/last session
      const { data: sessionRows } = await supabase
        .from('consulting_sessions')
        .select('id, company_id, session_date, start_time, end_time, status, session_type, ai_report_status, reports_published_at, ai_insights')
        .in('company_id', companyIds);

      const sessionsByCompany = new Map<string, typeof sessionRows>();
      for (const s of sessionRows || []) {
        const list = sessionsByCompany.get(s.company_id) || [];
        list.push(s);
        sessionsByCompany.set(s.company_id, list);
      }

      // Dores/expectativas do typeform vivem em vanguard.company_data
      // (BRL-295) — mesma mescla feita no caminho do consultor acima.
      const { data: vps } = await supabase
        .schema('vanguard')
        .from('company_data' as never)
        .select('company_id, main_pain_points, vanguard_expectations')
        .in('company_id', companyIds);
      const vpByCompany = new Map<string, {
        main_pain_points: string | null;
        vanguard_expectations: string | null;
      }>();
      for (const vp of (vps ?? []) as any[]) vpByCompany.set(vp.company_id, vp);

      // 3. Batch fetch NPS surveys for these companies
      const { data: npsRows } = await supabase
        .schema('vanguard')
        .from('nps_surveys' as any)
        .select('company_id, program_indication, consultoria, created_at')
        .in('company_id', companyIds)
        .order('created_at', { ascending: false });

      // Ordenado desc: a primeira linha de cada empresa é a survey mais recente.
      const npsByCompany = new Map<string, { program_indication: number; consultoria: number | null }>();
      for (const n of (npsRows || []) as any[]) {
        if (!npsByCompany.has(n.company_id)) npsByCompany.set(n.company_id, n);
      }

      const today = new Date().toISOString().split('T')[0];

      return (assignments || [])
        .filter(a => a.companies)
        .map(a => {
          const company = a.companies as any;
          const cid = company.id as string;
          const vp = vpByCompany.get(cid);
          company.main_pain_points = vp?.main_pain_points ?? null;
          company.vanguard_expectations = vp?.vanguard_expectations ?? null;
          const sessions = sessionsByCompany.get(cid) || [];

          const future = sessions
            .filter(s => s.session_date >= today && s.status === 'scheduled')
            .sort((x, y) => x.session_date.localeCompare(y.session_date) || x.start_time.localeCompare(y.start_time));

          const past = sessions
            .filter(s => s.session_date < today || s.status === 'completed')
            .sort((x, y) => y.session_date.localeCompare(x.session_date) || y.start_time.localeCompare(x.start_time));

          const toSummary = (s: any): SessionSummary => ({
            session_date: s.session_date,
            start_time: s.start_time,
            end_time: s.end_time,
            session_type: s.session_type,
          });

          // Devolutiva mais recente (mesma lógica do painel), não a primeira
          // arbitrária da query — pode haver múltiplas sessões de devolutiva.
          const devolutiva = sessions
            .filter(s => s.session_type === 'devolutiva')
            .sort((a, b) => (b.session_date || '').localeCompare(a.session_date || ''))[0];
          const devolutivaStatus = deriveDevolutivaStatus(devolutiva);

          const nps = npsByCompany.get(cid);

          return {
            id: cid,
            company_id: cid,
            role: 'cs',
            is_primary: true,
            company,
            nextSession: future[0] ? toSummary(future[0]) : null,
            lastSession: past[0] ? toSummary(past[0]) : null,
            totalSessions: sessions.length,
            devolutivaStatus,
            reportsPublishedAt: (devolutiva as any)?.reports_published_at || null,
            npsScore: nps?.program_indication ?? null,
            satisfactionScore: nps?.consultoria ?? null,
          } as ConsultorCompany;
        });
    },
    enabled: !!user?.id && isCS,
  });

  const companies = isCS ? csCompanies : consultantCompanies;
  const loadingCompanies = isCS ? loadingCSCompanies : loadingConsultantCompanies;

  // Contatos principais das empresas da carteira
  const companyIds = companies.map(c => c.company_id);
  const { data: contactsMap = new Map<string, CompanyContact>() } = useQuery({
    queryKey: ['consultor-company-contacts', companyIds],
    queryFn: async () => {
      if (companyIds.length === 0) return new Map<string, CompanyContact>();

      const { data, error } = await supabase
        .from('company_contacts')
        .select('company_id, name, email, phone, role, address, instagram_handle, birth_date, marital_status, children, profile_photo_url')
        .in('company_id', companyIds)
        .or('is_primary.eq.true,is_decision_maker.eq.true');

      if (error) throw error;

      const map = new Map<string, CompanyContact>();
      for (const contact of data || []) {
        if (!map.has(contact.company_id)) {
          map.set(contact.company_id, contact as unknown as CompanyContact);
        }
      }
      return map;
    },
    enabled: companyIds.length > 0,
  });

  // Sessões do consultor
  const { data: sessions = [], isLoading: loadingSessions } = useQuery({
    queryKey: ['consultor-sessions', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const { data, error } = await supabase
        .from('consulting_sessions')
        .select(`
          id,
          company_id,
          session_date,
          start_time,
          end_time,
          session_type,
          status,
          meeting_url,
          notes,
          company:companies(name, trading_name)
        `)
        .eq('consultant_id', user.id)
        .order('session_date', { ascending: true });

      if (error) throw error;
      return (data || []).filter(d => d.company) as ConsultorSession[];
    },
    enabled: !!user?.id,
  });

  // Tarefas atribuídas ao consultor
  const { data: tasks = [], isLoading: loadingTasks } = useQuery({
    queryKey: ['consultor-tasks', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const { data, error } = await supabase
        .from('company_tasks')
        .select(`
          id,
          company_id,
          title,
          description,
          status,
          priority,
          due_date,
          company:companies(name)
        `)
        .eq('assigned_to', user.id)
        .order('due_date', { ascending: true, nullsFirst: false });

      if (error) throw error;
      return (data || []).filter(d => d.company) as ConsultorTask[];
    },
    enabled: !!user?.id,
  });

  // Métricas (derived from loaded data — no separate fetch needed)
  const metrics = useMemo(() => {
    const totalCompanies = companies.length;
    const activeCompanies = companies.filter(c =>
      c.company.journey_status !== 'cycle_completed' && c.company.journey_status !== 'client_pending_approval' && c.company.journey_status !== 'client_reproved_cs'
    ).length;

    const completedSessions = sessions.filter(s => s.status === 'completed').length;
    const upcomingSessions = sessions.filter(s =>
      s.status === 'scheduled' && new Date(s.session_date) >= new Date()
    ).length;

    const pendingTasks = tasks.filter(t => t.status === 'pending').length;
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;

    const avgHealthScore = companies.length > 0
      ? companies.reduce((acc, c) => acc + (c.company.health_score || 0), 0) / companies.length
      : 0;

    return {
      totalCompanies,
      activeCompanies,
      completedSessions,
      upcomingSessions,
      pendingTasks,
      inProgressTasks,
      avgHealthScore: Math.round(avgHealthScore),
    };
  }, [companies, sessions, tasks]);

  const updateTaskStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from('company_tasks')
        .update({
          status,
          completed_at: status === 'completed' ? new Date().toISOString() : null
        })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consultor-tasks'] });
      toast.success('Tarefa atualizada');
    },
    onError: () => toast.error('Erro ao atualizar tarefa'),
  });

  return {
    companies,
    contactsMap,
    sessions,
    tasks,
    metrics,
    isLoading: loadingCompanies || loadingSessions || loadingTasks,
    updateTaskStatus,
  };
}
