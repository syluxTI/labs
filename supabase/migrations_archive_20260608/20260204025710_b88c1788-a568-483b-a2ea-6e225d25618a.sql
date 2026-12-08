-- Tabela de consultores
CREATE TABLE public.consultants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  bio TEXT,
  specialties TEXT[],
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Disponibilidade semanal do consultor (horários fixos que repetem)
CREATE TABLE public.consultant_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID REFERENCES public.consultants(id) ON DELETE CASCADE NOT NULL,
  day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6), -- 0=domingo, 6=sábado
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT valid_time_range CHECK (end_time > start_time)
);

-- Slots específicos de disponibilidade (para datas específicas)
CREATE TABLE public.consultant_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID REFERENCES public.consultants(id) ON DELETE CASCADE NOT NULL,
  slot_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_available BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT valid_slot_time CHECK (end_time > start_time)
);

-- Bloqueios de indisponibilidade (férias, feriados, etc)
CREATE TABLE public.consultant_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID REFERENCES public.consultants(id) ON DELETE CASCADE NOT NULL,
  start_datetime TIMESTAMPTZ NOT NULL,
  end_datetime TIMESTAMPTZ NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT valid_block_range CHECK (end_datetime > start_datetime)
);

-- Sessões agendadas
CREATE TABLE public.consulting_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant_id UUID REFERENCES public.consultants(id) ON DELETE SET NULL NOT NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  scheduled_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  session_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show')),
  session_type TEXT DEFAULT 'devolutiva' CHECK (session_type IN ('devolutiva', 'followup', 'strategic', 'other')),
  notes TEXT,
  meeting_url TEXT,
  ai_insights JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Índices para performance
CREATE INDEX idx_consultant_availability_consultant ON public.consultant_availability(consultant_id);
CREATE INDEX idx_consultant_slots_consultant_date ON public.consultant_slots(consultant_id, slot_date);
CREATE INDEX idx_consultant_blocks_consultant ON public.consultant_blocks(consultant_id);
CREATE INDEX idx_consulting_sessions_consultant ON public.consulting_sessions(consultant_id);
CREATE INDEX idx_consulting_sessions_company ON public.consulting_sessions(company_id);
CREATE INDEX idx_consulting_sessions_date ON public.consulting_sessions(session_date);

-- RLS
ALTER TABLE public.consultants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultant_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultant_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultant_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consulting_sessions ENABLE ROW LEVEL SECURITY;

-- Policies para consultants
CREATE POLICY "Anyone can view active consultants" ON public.consultants
  FOR SELECT USING (is_active = true);

CREATE POLICY "Staff can manage consultants" ON public.consultants
  FOR ALL USING (is_internal_staff(auth.uid()));

-- Policies para availability
CREATE POLICY "Anyone can view active availability" ON public.consultant_availability
  FOR SELECT USING (is_active = true);

CREATE POLICY "Staff can manage availability" ON public.consultant_availability
  FOR ALL USING (is_internal_staff(auth.uid()));

-- Policies para slots
CREATE POLICY "Anyone can view available slots" ON public.consultant_slots
  FOR SELECT USING (is_available = true);

CREATE POLICY "Staff can manage slots" ON public.consultant_slots
  FOR ALL USING (is_internal_staff(auth.uid()));

-- Policies para blocks
CREATE POLICY "Staff can manage blocks" ON public.consultant_blocks
  FOR ALL USING (is_internal_staff(auth.uid()));

-- Policies para sessions
CREATE POLICY "Clients can view own company sessions" ON public.consulting_sessions
  FOR SELECT USING (
    company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
  );

CREATE POLICY "Clients can insert sessions for own company" ON public.consulting_sessions
  FOR INSERT WITH CHECK (
    company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
  );

CREATE POLICY "Staff can manage all sessions" ON public.consulting_sessions
  FOR ALL USING (is_internal_staff(auth.uid()));

-- Triggers para updated_at
CREATE TRIGGER update_consultants_updated_at
  BEFORE UPDATE ON public.consultants
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_consulting_sessions_updated_at
  BEFORE UPDATE ON public.consulting_sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();