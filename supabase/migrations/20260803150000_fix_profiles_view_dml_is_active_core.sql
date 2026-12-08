-- Fix: cadastro de usuário NOVO quebrado em prod desde a Fase 3 (TI-390).
--
-- A 20260803150000 corrige a 20260730160000: ao trocar a view auto-updatable
-- public.profiles por uma view com trigger INSTEAD OF (profiles_view_dml), o
-- INSERT passou a repassar NEW.is_active_core cru. Colunas omitidas num INSERT
-- via trigger chegam como NULL EXPLÍCITO — que ignora o DEFAULT true da tabela
-- base — e shared.profiles.is_active_core é NOT NULL → 23502.
--
-- Cadeia do bug: GoTrue cria auth.users → handle_new_user() insere só
-- (id, email, full_name) em public.profiles → trigger viola o NOT NULL →
-- GoTrue devolve "Database error creating new user" → bootstrapAccount
-- retorna auth_failed → register-company 400 → /cadastro morto. Afetava todo
-- fluxo de usuário novo (register-company, maestro-enroll, invites).
--
-- O trigger já protegia is_active e google_calendar_connected com COALESCE;
-- is_active_core era a única outra coluna NOT NULL-com-default sem guarda.

CREATE OR REPLACE FUNCTION public.profiles_view_dml()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.profiles (
      id, email, full_name, avatar_url, phone, is_active, bio, specialties,
      google_calendar_id, google_refresh_token, google_calendar_connected,
      is_active_core, last_client_seen_at, instagram_personal,
      linkedin_personal, tiktok_personal, accepted_terms_at
    ) VALUES (
      COALESCE(NEW.id, gen_random_uuid()), NEW.email, NEW.full_name,
      NEW.avatar_url, NEW.phone, COALESCE(NEW.is_active, true), NEW.bio,
      NEW.specialties, NEW.google_calendar_id, NEW.google_refresh_token,
      COALESCE(NEW.google_calendar_connected, false),
      COALESCE(NEW.is_active_core, true),
      NEW.last_client_seen_at, NEW.instagram_personal, NEW.linkedin_personal,
      NEW.tiktok_personal, NEW.accepted_terms_at
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.profiles SET
      email                     = NEW.email,
      full_name                 = NEW.full_name,
      avatar_url                = NEW.avatar_url,
      phone                     = NEW.phone,
      is_active                 = NEW.is_active,
      bio                       = NEW.bio,
      specialties               = NEW.specialties,
      google_calendar_id        = NEW.google_calendar_id,
      google_refresh_token      = NEW.google_refresh_token,
      google_calendar_connected = NEW.google_calendar_connected,
      is_active_core            = NEW.is_active_core,
      last_client_seen_at       = NEW.last_client_seen_at,
      instagram_personal        = NEW.instagram_personal,
      linkedin_personal         = NEW.linkedin_personal,
      tiktok_personal           = NEW.tiktok_personal,
      accepted_terms_at         = NEW.accepted_terms_at
    WHERE id = OLD.id;
    RETURN NEW;
  ELSE
    DELETE FROM shared.profiles WHERE id = OLD.id;
    RETURN OLD;
  END IF;
END;
$$;
