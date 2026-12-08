-- =============================================
-- VANGUARD DATABASE ARCHITECTURE
-- Entidade Central: COMPANIES (Empresas/Clientes)
-- =============================================

-- 1. ENUM DE ROLES (RBAC)
CREATE TYPE public.app_role AS ENUM (
  'admin',
  'director',
  'manager',
  'consultant',
  'cs',
  'commercial',
  'marketing',
  'financial',
  'client'
);

-- 2. ENUM DE STATUS DA JORNADA
CREATE TYPE public.journey_status AS ENUM (
  'lead',
  'qualified',
  'proposal',
  'negotiation',
  'closed_won',
  'onboarding',
  'active',
  'churn_risk',
  'churned',
  'renewed'
);

-- 3. ENUM DE STATUS DO DIAGNÓSTICO
CREATE TYPE public.diagnostic_status AS ENUM (
  'not_started',
  'in_progress',
  'completed',
  'reviewed'
);

-- 4. TABELA PROFILES (usuários internos e clientes)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  company_id UUID, -- será referenciado depois
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 5. TABELA USER_ROLES (sistema RBAC)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (user_id, role)
);

-- 6. FUNÇÃO SECURITY DEFINER PARA VERIFICAR ROLES
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- 7. FUNÇÃO PARA VERIFICAR SE É STAFF INTERNO
CREATE OR REPLACE FUNCTION public.is_internal_staff(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'director', 'manager', 'consultant', 'cs', 'commercial', 'marketing', 'financial')
  )
$$;

-- 8. TABELA COMPANIES (ENTIDADE CENTRAL)
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  trading_name TEXT,
  cnpj TEXT UNIQUE,
  segment TEXT,
  size TEXT, -- micro, small, medium, large
  website TEXT,
  logo_url TEXT,
  journey_status journey_status DEFAULT 'lead' NOT NULL,
  source TEXT, -- origem do lead
  notes TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Adicionar FK em profiles
ALTER TABLE public.profiles 
  ADD CONSTRAINT fk_profiles_company 
  FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE SET NULL;

-- 9. TABELA COMPANY_CONTACTS (contatos da empresa)
CREATE TABLE public.company_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  role TEXT, -- cargo na empresa
  is_primary BOOLEAN DEFAULT false,
  is_decision_maker BOOLEAN DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 10. TABELA COMPANY_ASSIGNMENTS (atribuição de equipe)
CREATE TABLE public.company_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL, -- papel do usuário nesta empresa
  is_primary BOOLEAN DEFAULT false,
  assigned_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (company_id, user_id, role)
);

-- =============================================
-- ENGINE DE DIAGNÓSTICO DINÂMICO
-- =============================================

-- 11. TABELA DIAGNOSTICS (tipos de diagnóstico)
CREATE TABLE public.diagnostics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  version TEXT DEFAULT '1.0',
  is_active BOOLEAN DEFAULT true,
  config JSONB DEFAULT '{}', -- configurações extras
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 12. TABELA BLOCKS (pilares/blocos do diagnóstico)
CREATE TABLE public.blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  diagnostic_id UUID REFERENCES public.diagnostics(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  order_index INTEGER DEFAULT 0,
  weight DECIMAL(3,2) DEFAULT 1.0, -- peso no cálculo
  config JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (diagnostic_id, slug)
);

-- 13. TABELA QUESTIONS (perguntas dinâmicas)
CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id UUID REFERENCES public.blocks(id) ON DELETE CASCADE NOT NULL,
  text TEXT NOT NULL,
  description TEXT,
  input_type TEXT NOT NULL, -- likert, currency, percentage, text, select, multi_select, funnel, area_mapping, number, list
  order_index INTEGER DEFAULT 0,
  is_required BOOLEAN DEFAULT true,
  weight DECIMAL(3,2) DEFAULT 1.0,
  config JSONB DEFAULT '{}', -- opções, validações, etc
  requires_evidence BOOLEAN DEFAULT false,
  evidence_description TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 14. TABELA DIAGNOSTIC_SESSIONS (sessões de resposta)
CREATE TABLE public.diagnostic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE NOT NULL,
  diagnostic_id UUID REFERENCES public.diagnostics(id) ON DELETE RESTRICT NOT NULL,
  respondent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status diagnostic_status DEFAULT 'not_started' NOT NULL,
  current_block_id UUID REFERENCES public.blocks(id) ON DELETE SET NULL,
  current_question_index INTEGER DEFAULT 0,
  overall_score DECIMAL(3,2),
  maturity_level TEXT, -- survival, intuition, structuring, scale
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 15. TABELA DIAGNOSTIC_ANSWERS (respostas)
CREATE TABLE public.diagnostic_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES public.diagnostic_sessions(id) ON DELETE CASCADE NOT NULL,
  question_id UUID REFERENCES public.questions(id) ON DELETE RESTRICT NOT NULL,
  value JSONB NOT NULL, -- valor da resposta (flexível)
  raw_score DECIMAL(3,2), -- nota bruta (1-5 para Likert)
  adjusted_score DECIMAL(3,2), -- nota ajustada após validação
  evidence_url TEXT,
  evidence_verified BOOLEAN DEFAULT false,
  notes TEXT,
  answered_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (session_id, question_id)
);

-- 16. TABELA BLOCK_SCORES (scores por bloco)
CREATE TABLE public.block_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES public.diagnostic_sessions(id) ON DELETE CASCADE NOT NULL,
  block_id UUID REFERENCES public.blocks(id) ON DELETE RESTRICT NOT NULL,
  raw_score DECIMAL(3,2),
  weighted_score DECIMAL(3,2),
  maturity_level TEXT,
  calculated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (session_id, block_id)
);

-- =============================================
-- ROW LEVEL SECURITY POLICIES
-- =============================================

-- Habilitar RLS em todas as tabelas
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnostics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnostic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnostic_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.block_scores ENABLE ROW LEVEL SECURITY;

-- PROFILES: usuários veem seu próprio perfil, staff vê todos
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Staff can view all profiles" ON public.profiles
  FOR SELECT USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Staff can update any profile" ON public.profiles
  FOR UPDATE USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Staff can insert profiles" ON public.profiles
  FOR INSERT WITH CHECK (public.is_internal_staff(auth.uid()) OR auth.uid() = id);

-- USER_ROLES: apenas admins gerenciam roles
CREATE POLICY "Admins can manage roles" ON public.user_roles
  FOR ALL USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view own roles" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id);

-- COMPANIES: staff vê todas, clientes veem apenas sua empresa
CREATE POLICY "Staff can view all companies" ON public.companies
  FOR SELECT USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Clients can view own company" ON public.companies
  FOR SELECT USING (
    id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Staff can manage companies" ON public.companies
  FOR ALL USING (public.is_internal_staff(auth.uid()));

-- COMPANY_CONTACTS: staff vê todos, clientes veem da sua empresa
CREATE POLICY "Staff can manage contacts" ON public.company_contacts
  FOR ALL USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Clients can view own company contacts" ON public.company_contacts
  FOR SELECT USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- COMPANY_ASSIGNMENTS: staff gerencia
CREATE POLICY "Staff can manage assignments" ON public.company_assignments
  FOR ALL USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Users can view own assignments" ON public.company_assignments
  FOR SELECT USING (user_id = auth.uid());

-- DIAGNOSTICS, BLOCKS, QUESTIONS: público para leitura, staff gerencia
CREATE POLICY "Anyone can view active diagnostics" ON public.diagnostics
  FOR SELECT USING (is_active = true);

CREATE POLICY "Staff can manage diagnostics" ON public.diagnostics
  FOR ALL USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Anyone can view active blocks" ON public.blocks
  FOR SELECT USING (is_active = true);

CREATE POLICY "Staff can manage blocks" ON public.blocks
  FOR ALL USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Anyone can view active questions" ON public.questions
  FOR SELECT USING (is_active = true);

CREATE POLICY "Staff can manage questions" ON public.questions
  FOR ALL USING (public.is_internal_staff(auth.uid()));

-- DIAGNOSTIC_SESSIONS: staff vê todas, clientes veem da sua empresa
CREATE POLICY "Staff can manage sessions" ON public.diagnostic_sessions
  FOR ALL USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Clients can view own company sessions" ON public.diagnostic_sessions
  FOR SELECT USING (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Respondents can update own sessions" ON public.diagnostic_sessions
  FOR UPDATE USING (respondent_id = auth.uid());

CREATE POLICY "Clients can insert sessions for own company" ON public.diagnostic_sessions
  FOR INSERT WITH CHECK (
    company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- DIAGNOSTIC_ANSWERS: staff vê todas, respondentes gerenciam suas respostas
CREATE POLICY "Staff can manage answers" ON public.diagnostic_answers
  FOR ALL USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Respondents can manage own answers" ON public.diagnostic_answers
  FOR ALL USING (
    session_id IN (
      SELECT id FROM public.diagnostic_sessions WHERE respondent_id = auth.uid()
    )
  );

CREATE POLICY "Clients can view own company answers" ON public.diagnostic_answers
  FOR SELECT USING (
    session_id IN (
      SELECT ds.id FROM public.diagnostic_sessions ds
      JOIN public.profiles p ON ds.company_id = p.company_id
      WHERE p.id = auth.uid()
    )
  );

-- BLOCK_SCORES: mesma lógica das answers
CREATE POLICY "Staff can manage block scores" ON public.block_scores
  FOR ALL USING (public.is_internal_staff(auth.uid()));

CREATE POLICY "Clients can view own company scores" ON public.block_scores
  FOR SELECT USING (
    session_id IN (
      SELECT ds.id FROM public.diagnostic_sessions ds
      JOIN public.profiles p ON ds.company_id = p.company_id
      WHERE p.id = auth.uid()
    )
  );

-- =============================================
-- TRIGGERS PARA UPDATED_AT
-- =============================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_companies_updated_at BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_company_contacts_updated_at BEFORE UPDATE ON public.company_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_diagnostics_updated_at BEFORE UPDATE ON public.diagnostics
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_blocks_updated_at BEFORE UPDATE ON public.blocks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_questions_updated_at BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_diagnostic_sessions_updated_at BEFORE UPDATE ON public.diagnostic_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================
-- TRIGGER PARA CRIAR PROFILE AUTOMATICAMENTE
-- =============================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', '')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();