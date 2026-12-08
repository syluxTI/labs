CREATE TEMP TABLE IF NOT EXISTS pool_alvo (
  user_id uuid NOT NULL,
  papel   text NOT NULL,
  nome    text,
  PRIMARY KEY (user_id, papel)
) ON COMMIT DROP;

INSERT INTO pool_alvo (user_id, papel, nome)
SELECT DISTINCT p.id, 'professor', p.full_name
FROM public.profiles p
JOIN public.staff_profiles sp ON sp.id = p.id
JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'consultant'
WHERE coalesce(p.is_active, true)
ON CONFLICT DO NOTHING;

INSERT INTO pool_alvo (user_id, papel, nome)
SELECT p.id, 'cs', p.full_name
FROM public.profiles p
JOIN public.staff_profiles sp ON sp.id = p.id
WHERE lower(p.email) = 'ana.santos@brleducacao.com.br'
   OR (
     translate(lower(coalesce(p.full_name, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') LIKE 'ana beatriz%'
     AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.id AND ur.role = 'cs')
   )
ON CONFLICT DO NOTHING;

DELETE FROM academia.pool_ocultos
WHERE user_id IN (SELECT user_id FROM pool_alvo);

INSERT INTO academia.cs_pool (user_id, papel, active)
SELECT user_id, papel, true
FROM pool_alvo
ON CONFLICT (user_id, papel) DO UPDATE SET active = true;

DO $$
DECLARE
  v_lista   text;
  v_sem_cal text;
  v_ana     integer;
BEGIN
  SELECT string_agg(format('%s (%s)', coalesce(nome, user_id::text), papel), ', ' ORDER BY papel, nome)
    INTO v_lista
    FROM pool_alvo;

  SELECT string_agg(coalesce(a.nome, a.user_id::text), ', ' ORDER BY a.nome)
    INTO v_sem_cal
    FROM pool_alvo a
    JOIN public.staff_profiles sp ON sp.id = a.user_id
   WHERE NOT coalesce(sp.google_calendar_connected, false);

  SELECT count(*) INTO v_ana FROM pool_alvo WHERE papel = 'cs';

  RAISE NOTICE '[pool-academia] ativados: %', coalesce(v_lista, 'ninguém');

  IF v_ana = 0 THEN
    RAISE WARNING '[pool-academia] Ana Beatriz (CS) não encontrada: nenhum perfil de staff com o e-mail ana.santos@brleducacao.com.br nem com nome "Ana Beatriz..." e papel cs.';
  END IF;

  IF v_sem_cal IS NOT NULL THEN
    RAISE WARNING '[pool-academia] SEM GOOGLE CALENDAR: %. Quem não tem agenda conectada fica no pool mas não recebe agendamento até conectar em BRL Hub › Configurações › Perfil.', v_sem_cal;
  END IF;
END $$;
