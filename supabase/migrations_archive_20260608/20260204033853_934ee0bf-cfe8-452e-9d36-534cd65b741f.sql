-- =====================================================
-- VISÃO 360° DO CLIENTE - Estrutura de Dados
-- =====================================================

-- 1. Tabela: Membros da equipe vinculados à empresa (Consultor, CS, etc)
CREATE TABLE public.company_team_members (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('consultant', 'cs', 'commercial', 'support')),
  is_primary BOOLEAN DEFAULT false,
  assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(company_id, user_id, role)
);

-- 2. Tabela: Tarefas internas sobre o cliente
CREATE TABLE public.company_tasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date DATE,
  assigned_to UUID,
  created_by UUID NOT NULL,
  completed_at TIMESTAMP WITH TIME ZONE,
  completed_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 3. Tabela: Eventos da timeline/jornada do cliente
CREATE TABLE public.company_timeline_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'journey_status_change', 'diagnostic_started', 'diagnostic_completed',
    'session_scheduled', 'session_completed', 'note_added', 'task_created',
    'task_completed', 'document_uploaded', 'message_sent', 'message_received',
    'onboarding_completed', 'churn_registered', 'renewal', 'upsell', 'custom'
  )),
  title TEXT NOT NULL,
  description TEXT,
  metadata JSONB DEFAULT '{}',
  actor_id UUID,
  actor_type TEXT DEFAULT 'staff' CHECK (actor_type IN ('staff', 'client', 'system')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 4. Tabela: Notas internas sobre o cliente
CREATE TABLE public.company_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  note_type TEXT DEFAULT 'general' CHECK (note_type IN ('general', 'meeting', 'call', 'important', 'followup')),
  is_pinned BOOLEAN DEFAULT false,
  created_by UUID NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 5. Adicionar coluna health_score na companies
ALTER TABLE public.companies 
ADD COLUMN IF NOT EXISTS health_score INTEGER DEFAULT NULL,
ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS diagnostic_completed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS devolutiva_completed_at TIMESTAMP WITH TIME ZONE;

-- =====================================================
-- ÍNDICES PARA PERFORMANCE
-- =====================================================
CREATE INDEX idx_company_team_members_company ON public.company_team_members(company_id);
CREATE INDEX idx_company_team_members_user ON public.company_team_members(user_id);
CREATE INDEX idx_company_tasks_company ON public.company_tasks(company_id);
CREATE INDEX idx_company_tasks_status ON public.company_tasks(status);
CREATE INDEX idx_company_tasks_assigned ON public.company_tasks(assigned_to);
CREATE INDEX idx_company_timeline_company ON public.company_timeline_events(company_id);
CREATE INDEX idx_company_timeline_type ON public.company_timeline_events(event_type);
CREATE INDEX idx_company_timeline_created ON public.company_timeline_events(created_at DESC);
CREATE INDEX idx_company_notes_company ON public.company_notes(company_id);

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================

-- company_team_members
ALTER TABLE public.company_team_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage team members"
ON public.company_team_members FOR ALL
USING (is_internal_staff(auth.uid()));

CREATE POLICY "Team members can view own assignments"
ON public.company_team_members FOR SELECT
USING (user_id = auth.uid());

-- company_tasks
ALTER TABLE public.company_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage tasks"
ON public.company_tasks FOR ALL
USING (is_internal_staff(auth.uid()));

-- company_timeline_events
ALTER TABLE public.company_timeline_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage timeline"
ON public.company_timeline_events FOR ALL
USING (is_internal_staff(auth.uid()));

CREATE POLICY "Clients can view own company timeline"
ON public.company_timeline_events FOR SELECT
USING (company_id IN (
  SELECT company_id FROM profiles WHERE id = auth.uid()
));

-- company_notes
ALTER TABLE public.company_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage notes"
ON public.company_notes FOR ALL
USING (is_internal_staff(auth.uid()));

-- =====================================================
-- TRIGGERS PARA UPDATED_AT
-- =====================================================
CREATE TRIGGER update_company_team_members_updated_at
BEFORE UPDATE ON public.company_team_members
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_tasks_updated_at
BEFORE UPDATE ON public.company_tasks
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_notes_updated_at
BEFORE UPDATE ON public.company_notes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();