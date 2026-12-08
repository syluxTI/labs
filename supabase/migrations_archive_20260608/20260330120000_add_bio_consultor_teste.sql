-- Seed bio for the test consultant. The `profiles.bio` column was later
-- dropped (see 20260317130000_drop_staff_columns_from_profiles.sql), so
-- this UPDATE is wrapped in a guard so a fresh local stack — where the
-- migrations are applied in chronological filename order and `bio` is
-- already gone by the time this runs — doesn't error out.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'bio'
  ) THEN
    UPDATE profiles
    SET bio = 'Consultor de negócios com mais de 10 anos de experiência em gestão empresarial, estratégia comercial e processos de vendas. Especialista em CRM, pipeline de vendas e estruturação de equipes comerciais. Apaixonado por ajudar empresários a transformar seus negócios através de metodologias práticas e orientadas a resultados.'
    WHERE email = 'consultor.teste@vanguard.com.br';
  END IF;
END $$;
