-- ============================================================================
-- Monitorias Semanais: tables for weekly mentoring sessions + presence tracking
-- ============================================================================

-- 1. Monitorias table
CREATE TABLE public.monitorias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tema TEXT NOT NULL,
  descricao TEXT,
  data DATE NOT NULL,
  horario TIME NOT NULL,
  apresentador_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  link TEXT,
  imagem_url TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_monitorias_data ON public.monitorias(data);
CREATE INDEX idx_monitorias_active ON public.monitorias(is_active);

ALTER TABLE public.monitorias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view relevant monitorias"
  ON public.monitorias FOR SELECT TO authenticated
  USING (data >= CURRENT_DATE - INTERVAL '9 days');

CREATE POLICY "Staff can manage monitorias"
  ON public.monitorias FOR ALL
  USING (is_internal_staff(auth.uid()));

CREATE TRIGGER update_monitorias_updated_at
  BEFORE UPDATE ON public.monitorias
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Monitoria presencas (presence confirmations)
CREATE TABLE public.monitoria_presencas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  monitoria_id UUID NOT NULL REFERENCES public.monitorias(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(monitoria_id, user_id)
);

CREATE INDEX idx_monitoria_presencas_monitoria ON public.monitoria_presencas(monitoria_id);
CREATE INDEX idx_monitoria_presencas_user ON public.monitoria_presencas(user_id);

ALTER TABLE public.monitoria_presencas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own presence"
  ON public.monitoria_presencas FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can confirm own presence"
  ON public.monitoria_presencas FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Staff can manage all presences"
  ON public.monitoria_presencas FOR ALL
  USING (is_internal_staff(auth.uid()));

-- 3. Seed: insert the current monitoria
-- apresentador_id is set to the "Consultor Teste" user
INSERT INTO public.monitorias (tema, descricao, data, horario, apresentador_id, link, imagem_url, is_active)
SELECT
  'CRM na Prática: o processo que separa quem vende de quem tenta',
  'Separem papel e caneta, porque hoje é dia de entender, na prática, como organizar melhor o processo comercial, acompanhar os leads com mais estratégia e transformar o CRM em uma ferramenta real de vendas.',
  '2026-04-02',
  '18:00',
  p.id,
  'https://meet.google.com/vfv-xyyu-jpk',
  'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=600&q=80',
  true
FROM public.profiles p
WHERE p.email = 'consultor.teste@vanguard.com.br'
LIMIT 1;
