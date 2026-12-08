import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';

// Types
export interface Consultant {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  bio: string | null;
  specialties: string[] | null;
  is_active: boolean;
}

export type RecordingStatus = 'pending' | 'processing' | 'ready' | 'failed' | 'not_available';
export type TranscriptStatus = 'pending' | 'processing' | 'ready' | 'failed' | 'not_available';

export interface ConsultingSession {
  id: string;
  consultant_id: string;
  company_id: string;
  scheduled_by: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
  status: 'scheduled' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  session_type: 'devolutiva' | 'followup' | 'strategic' | 'other';
  notes: string | null;
  meeting_url: string | null;
  meeting_code: string | null;
  kr_number: number | null;
  recording_status: RecordingStatus | null;
  recording_url: string | null;
  transcript_status: TranscriptStatus | null;
  transcript_text: string | null;
  ai_insights?: any;
  ata?: any | null;
  ata_generated_at?: string | null;
  ata_status?: string | null;
  consultant?: Consultant;
}

export interface TimeSlot {
  time: string;
  endTime: string;
  available: boolean;
}

export interface AvailableDate {
  date: Date;
  slots: TimeSlot[];
}

// Hook para buscar consultores ativos
export function useConsultants() {
  return useQuery({
    queryKey: ['consultants'],
    queryFn: async (): Promise<Consultant[]> => {
      // Get consultant user_ids from shared.user_roles_v2. RLS:
      // "user_roles_v2: authenticated read consultant rows" covers this for
      // client-facing pickers (clients aren't staff).
      const { data: roles, error: rolesError } = await supabase
        .schema('shared')
        .from('user_roles_v2')
        .select('user_id')
        .eq('role', 'consultant');

      if (rolesError) throw rolesError;

      const userIds = (roles || []).map(r => r.user_id);
      if (userIds.length === 0) return [];

      const [profilesRes, staffRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, email, phone, avatar_url, is_active')
          .in('id', userIds)
          .eq('is_active', true)
          .order('full_name'),
        supabase
          .from('staff_profiles')
          .select('id, bio, specialties')
          .in('id', userIds),
      ]);

      if (profilesRes.error) throw profilesRes.error;

      const staffMap = new Map((staffRes.data || []).map(s => [s.id, s]));
      return (profilesRes.data || []).map(p => ({
        ...p,
        bio: staffMap.get(p.id)?.bio || null,
        specialties: staffMap.get(p.id)?.specialties || null,
      })) as Consultant[];
    },
  });
}

export function useCompanySessions() {
  const { company } = useAuthContext();

  return useQuery({
    queryKey: ['company-sessions', company?.id],
    queryFn: async (): Promise<(ConsultingSession & { consultant: Consultant })[]> => {
      if (!company?.id) return [];

      const { data, error } = await supabase
        .from('consulting_sessions')
        .select(`
          *,
          consultant:profiles!consulting_sessions_consultant_id_fkey(id, full_name, email, phone, avatar_url, is_active)
        `)
        .eq('company_id', company.id)
        .order('session_date', { ascending: true });

      if (error) throw error;

      const sessions = (data as any) || [];

      // Fetch staff data (bio, specialties) for all consultants
      const consultantIds = [...new Set(sessions.map((s: any) => s.consultant?.id).filter(Boolean))] as string[];
      if (consultantIds.length > 0) {
        const { data: staffData } = await supabase
          .from('staff_profiles')
          .select('id, bio, specialties')
          .in('id', consultantIds);

        const staffMap = new Map((staffData || []).map((s: any) => [s.id, s]));
        for (const session of sessions) {
          if (session.consultant) {
            const staff = staffMap.get(session.consultant.id);
            session.consultant.bio = staff?.bio || null;
            session.consultant.specialties = staff?.specialties || null;
          }
        }
      }

      return sessions;
    },
    enabled: !!company?.id,
  });
}

// Helper to enrich a session's consultant with staff_profiles data
async function enrichSessionWithStaffData(session: any) {
  if (!session?.consultant?.id) return session;
  const { data: staffData } = await supabase
    .from('staff_profiles')
    .select('bio, specialties')
    .eq('id', session.consultant.id)
    .single();
  if (staffData) {
    session.consultant.bio = staffData.bio || null;
    session.consultant.specialties = staffData.specialties || null;
  }
  return session;
}

// Hook para verificar status da devolutiva pendente
export function useDevolutivaStatus() {
  const { company } = useAuthContext();

  return useQuery({
    queryKey: ['devolutiva-status', company?.id],
    queryFn: async (): Promise<{
      hasScheduled: boolean;
      session: (ConsultingSession & { consultant: Consultant }) | null;
      status: 'not_scheduled' | 'scheduled' | 'completed';
    }> => {
      if (!company?.id) {
        return { hasScheduled: false, session: null, status: 'not_scheduled' };
      }

      // First check for completed sessions
      const { data: completedSession, error: completedError } = await supabase
        .from('consulting_sessions')
        .select(`
          *,
          consultant:profiles!consulting_sessions_consultant_id_fkey(id, full_name, email, phone, avatar_url, is_active)
        `)
        .eq('company_id', company.id)
        .eq('session_type', 'devolutiva')
        .eq('status', 'completed')
        .order('session_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (completedError) throw completedError;

      if (completedSession) {
        await enrichSessionWithStaffData(completedSession);
        return { hasScheduled: true, session: completedSession as ConsultingSession & { consultant: Consultant }, status: 'completed' };
      }

      // Then check for active sessions (scheduled/confirmed)
      const { data: activeSession, error: activeError } = await supabase
        .from('consulting_sessions')
        .select(`
          *,
          consultant:profiles!consulting_sessions_consultant_id_fkey(id, full_name, email, phone, avatar_url, is_active)
        `)
        .eq('company_id', company.id)
        .eq('session_type', 'devolutiva')
        .in('status', ['scheduled', 'confirmed'])
        .order('session_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (activeError) throw activeError;

      if (activeSession) {
        await enrichSessionWithStaffData(activeSession);
        return { hasScheduled: true, session: activeSession as ConsultingSession & { consultant: Consultant }, status: 'scheduled' };
      }

      return { hasScheduled: false, session: null, status: 'not_scheduled' };
    },
    enabled: !!company?.id,
  });
}
