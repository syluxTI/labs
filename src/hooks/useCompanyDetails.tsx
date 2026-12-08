import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Types
export interface CompanyTeamMember {
  id: string;
  company_id: string;
  user_id: string;
  role: 'consultant' | 'cs' | 'commercial' | 'support';
  is_primary: boolean;
  assigned_at: string;
  notes: string | null;
  profile?: {
    full_name: string | null;
    email: string;
    avatar_url: string | null;
  };
}

export interface CompanyTask {
  id: string;
  company_id: string;
  title: string;
  description: string | null;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  due_date: string | null;
  assigned_to: string | null;
  created_by: string;
  completed_at: string | null;
  created_at: string;
  assignee?: {
    full_name: string | null;
    email: string;
  };
}

export interface CompanyTimelineEvent {
  id: string;
  company_id: string;
  event_type: string;
  title: string;
  description: string | null;
  metadata: Record<string, unknown>;
  actor_id: string | null;
  actor_type: 'staff' | 'client' | 'system';
  created_at: string;
  actor?: {
    full_name: string | null;
    email: string;
  };
}

export interface CompanyNote {
  id: string;
  company_id: string;
  content: string;
  note_type: 'general' | 'meeting' | 'call' | 'important' | 'followup';
  is_pinned: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  author?: {
    full_name: string | null;
    email: string;
  };
}

export interface CompanyDetails {
  id: string;
  name: string;
  trading_name: string | null;
  cnpj: string | null;
  website: string | null;
  logo_url: string | null;
  segment: string | null;
  number_employees: string | null;
  journey_status: string;
  health_score: number | null;
  is_active: boolean;
  created_at: string;
  onboarding_completed_at: string | null;
  diagnostic_completed_at: string | null;
  devolutiva_completed_at: string | null;
  notes: string | null;
  // Vivem em vanguard.company_data (BRL-295) — mescladas no queryFn.
  main_pain_points: string | null;
  vanguard_expectations: string | null;
}

// Hook principal
export function useCompanyDetails(companyId: string | undefined) {
  const queryClient = useQueryClient();

  // Buscar detalhes da empresa
  const companyQuery = useQuery({
    queryKey: ['company-details', companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('id', companyId)
        .single();

      if (error) throw error;

      // Dores/expectativas do typeform (BRL-295) e timestamps do funil
      // (BRL-317) vivem em vanguard.company_data — mesclados aqui para os
      // painéis de carteira e o Dashboard exibirem.
      const { data: vp } = await supabase
        .schema('vanguard')
        .from('company_data' as never)
        .select(
          'main_pain_points, vanguard_expectations, onboarding_completed_at, diagnostic_completed_at, devolutiva_completed_at',
        )
        .eq('company_id', companyId)
        .maybeSingle<{
          main_pain_points: string | null;
          vanguard_expectations: string | null;
          onboarding_completed_at: string | null;
          diagnostic_completed_at: string | null;
          devolutiva_completed_at: string | null;
        }>();

      return {
        ...(data as Omit<
          CompanyDetails,
          | 'main_pain_points'
          | 'vanguard_expectations'
          | 'onboarding_completed_at'
          | 'diagnostic_completed_at'
          | 'devolutiva_completed_at'
        >),
        main_pain_points: vp?.main_pain_points ?? null,
        vanguard_expectations: vp?.vanguard_expectations ?? null,
        onboarding_completed_at: vp?.onboarding_completed_at ?? null,
        diagnostic_completed_at: vp?.diagnostic_completed_at ?? null,
        devolutiva_completed_at: vp?.devolutiva_completed_at ?? null,
      } as CompanyDetails;
    },
    enabled: !!companyId,
  });

  // Buscar contatos da empresa
  const contactsQuery = useQuery({
    queryKey: ['company-contacts', companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from('company_contacts')
        .select('*')
        .eq('company_id', companyId)
        .order('is_primary', { ascending: false });

      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  // WhatsApp do usuário cliente vinculado (profiles.phone). Exibido ao lado
  // do email no perfil da empresa, já que é o canal real de contato.
  const clientWhatsappQuery = useQuery({
    queryKey: ['company-client-whatsapp', companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data } = await supabase
        .from('profiles')
        .select('phone')
        .eq('company_id', companyId)
        .not('phone', 'is', null)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      return data?.phone ?? null;
    },
    enabled: !!companyId,
  });

  // Buscar equipe vinculada
  const teamQuery = useQuery({
    queryKey: ['company-team', companyId],
    queryFn: async () => {
      if (!companyId) return [];

      // First get team members
      const { data: teamData, error: teamError } = await supabase
        .from('company_team_members')
        .select('*')
        .eq('company_id', companyId)
        .order('is_primary', { ascending: false });

      if (teamError || !teamData) return [];

      // If no consultant in team members, derive from consulting_sessions
      const hasConsultant = teamData.some(m => m.role === 'consultant');
      let derivedConsultant: typeof teamData[number] | null = null;

      if (!hasConsultant) {
        const { data: session } = await supabase
          .from('consulting_sessions')
          .select('consultant_id')
          .eq('company_id', companyId)
          .not('consultant_id', 'is', null)
          .order('session_date', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (session?.consultant_id) {
          derivedConsultant = {
            id: `derived-consultant-${session.consultant_id}`,
            company_id: companyId,
            user_id: session.consultant_id,
            role: 'consultant',
            is_primary: true,
            assigned_at: new Date().toISOString(),
            notes: null,
          } as typeof teamData[number];
        }
      }

      const allMembers = derivedConsultant ? [derivedConsultant, ...teamData] : teamData;

      // Then fetch profiles for each member
      const userIds = allMembers.map(m => m.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url')
        .in('id', userIds);

      // Combine data
      return allMembers.map(member => ({
        ...member,
        role: member.role as CompanyTeamMember['role'],
        profile: profiles?.find(p => p.id === member.user_id) || undefined,
      })) as CompanyTeamMember[];
    },
    enabled: !!companyId,
  });

  // Buscar tarefas
  const tasksQuery = useQuery({
    queryKey: ['company-tasks', companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from('company_tasks')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as CompanyTask[];
    },
    enabled: !!companyId,
  });

  // Buscar timeline
  const timelineQuery = useQuery({
    queryKey: ['company-timeline', companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from('company_timeline_events')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(50);
      
      if (error) throw error;
      return data as CompanyTimelineEvent[];
    },
    enabled: !!companyId,
  });

  // Buscar notas
  const notesQuery = useQuery({
    queryKey: ['company-notes', companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from('company_notes')
        .select('*')
        .eq('company_id', companyId)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as CompanyNote[];
    },
    enabled: !!companyId,
  });

  // Buscar sessão de diagnóstico
  const diagnosticQuery = useQuery({
    queryKey: ['company-diagnostic-session', companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .select('*, diagnostic:diagnostic_templates(name)')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  // Buscar sessões de consultoria
  const consultingSessionsQuery = useQuery({
    queryKey: ['company-consulting-sessions', companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from('consulting_sessions')
        .select('*, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name, email)')
        .eq('company_id', companyId)
        .order('session_date', { ascending: false });
      
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

  // Mutations
  const addTaskMutation = useMutation({
    mutationFn: async (task: Omit<CompanyTask, 'id' | 'created_at' | 'completed_at'>) => {
      const { data, error } = await supabase
        .from('company_tasks')
        .insert(task)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-tasks', companyId] });
    },
  });

  const updateTaskMutation = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<CompanyTask> & { id: string }) => {
      const { data, error } = await supabase
        .from('company_tasks')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-tasks', companyId] });
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: async (note: Omit<CompanyNote, 'id' | 'created_at' | 'updated_at'>) => {
      const { data, error } = await supabase
        .from('company_notes')
        .insert(note)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-notes', companyId] });
    },
  });

  const addTimelineEventMutation = useMutation({
    mutationFn: async (event: {
      company_id: string;
      event_type: string;
      title: string;
      description?: string;
      metadata?: Record<string, unknown>;
      actor_id?: string;
      actor_type?: 'staff' | 'client' | 'system';
    }) => {
      const insertData = {
        company_id: event.company_id,
        event_type: event.event_type,
        title: event.title,
        description: event.description,
        metadata: event.metadata ? JSON.parse(JSON.stringify(event.metadata)) : {},
        actor_id: event.actor_id,
        actor_type: event.actor_type,
      };
      
      const { data, error } = await supabase
        .from('company_timeline_events')
        .insert([insertData])
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-timeline', companyId] });
    },
  });

  // Registrar churn: marca a empresa como churned e desativa (is_active=false).
  // O gatilho de banco trg_sync_vanguard_access_with_company revoga, em cascata,
  // o acesso ao produto Vanguard de TODOS os usuários da empresa.
  const registerChurnMutation = useMutation({
    mutationFn: async ({ reason, actorId }: { reason?: string; actorId?: string }) => {
      if (!companyId) throw new Error('companyId ausente');

      const previousStatus = companyQuery.data?.journey_status ?? null;

      const { error: updateError } = await supabase
        .from('companies')
        .update({ journey_status: 'churned', is_active: false })
        .eq('id', companyId);
      if (updateError) throw updateError;

      const { error: eventError } = await supabase
        .from('company_timeline_events')
        .insert([{
          company_id: companyId,
          event_type: 'churn_registered',
          title: 'Churn registrado',
          description: reason || null,
          metadata: { previous_status: previousStatus },
          actor_id: actorId ?? null,
          actor_type: 'staff',
        }]);
      if (eventError) throw eventError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-details', companyId] });
      queryClient.invalidateQueries({ queryKey: ['company-timeline', companyId] });
    },
  });

  // Reativar empresa: volta is_active=true (o gatilho restaura o acesso ao Vanguard)
  // e restaura o journey_status anterior ao churn (fallback 'active').
  const reactivateCompanyMutation = useMutation({
    mutationFn: async ({ actorId }: { actorId?: string }) => {
      if (!companyId) throw new Error('companyId ausente');

      // Recupera o status anterior salvo no último evento de churn.
      const { data: lastChurn } = await supabase
        .from('company_timeline_events')
        .select('metadata')
        .eq('company_id', companyId)
        .eq('event_type', 'churn_registered')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const previousStatus =
        (lastChurn?.metadata as { previous_status?: string } | null)?.previous_status || 'active';

      const { error: updateError } = await supabase
        .from('companies')
        .update({ journey_status: previousStatus, is_active: true })
        .eq('id', companyId);
      if (updateError) throw updateError;

      const { error: eventError } = await supabase
        .from('company_timeline_events')
        .insert([{
          company_id: companyId,
          event_type: 'churn_reverted',
          title: 'Acesso reativado',
          description: null,
          metadata: { restored_status: previousStatus },
          actor_id: actorId ?? null,
          actor_type: 'staff',
        }]);
      if (eventError) throw eventError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-details', companyId] });
      queryClient.invalidateQueries({ queryKey: ['company-timeline', companyId] });
    },
  });

  return {
    company: companyQuery.data,
    contacts: contactsQuery.data || [],
    clientWhatsapp: clientWhatsappQuery.data ?? null,
    team: teamQuery.data || [],
    tasks: tasksQuery.data || [],
    timeline: timelineQuery.data || [],
    notes: notesQuery.data || [],
    diagnosticSession: diagnosticQuery.data,
    consultingSessions: consultingSessionsQuery.data || [],
    isLoading: companyQuery.isLoading,
    addTask: addTaskMutation.mutateAsync,
    updateTask: updateTaskMutation.mutateAsync,
    addNote: addNoteMutation.mutateAsync,
    addTimelineEvent: addTimelineEventMutation.mutateAsync,
    registerChurn: registerChurnMutation.mutateAsync,
    isRegisteringChurn: registerChurnMutation.isPending,
    reactivateCompany: reactivateCompanyMutation.mutateAsync,
    isReactivating: reactivateCompanyMutation.isPending,
  };
}
