-- BRL Match: nome customizado da empresa só pra essa vitrine.
--
-- O nome global da empresa (companies.trading_name / companies.name) é usado
-- em vários produtos. Aqui adicionamos um display_name por-perfil pra o
-- cliente poder mostrar um nome diferente APENAS no BRL Match (card + perfil
-- + match contact) sem afetar nada mais. Null = usa o nome global (fallback).

ALTER TABLE public.match_vanguard_profiles
  ADD COLUMN display_name TEXT
  CHECK (display_name IS NULL OR char_length(display_name) <= 80);

COMMENT ON COLUMN public.match_vanguard_profiles.display_name IS
  'Nome customizado que aparece no BRL Match (card da vitrine, profile dialog, Meu Perfil). Quando null, o front faz fallback pra companies.trading_name / companies.name. Limite de 80 chars.';
