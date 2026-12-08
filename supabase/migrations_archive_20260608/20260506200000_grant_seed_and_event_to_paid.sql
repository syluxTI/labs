-- Two related improvements to the Maestro grant flow:
--
-- 1. Seed maestro.business_profiles from existing data so users don't have to
--    re-fill cadastro after being granted Maestro:
--      • Vanguard signup → grant Maestro: copies full_name/email/phone/
--        company_name from public.profiles + public.companies.
--      • Existing event user → upgrade to paid: their business_profile is
--        already filled (from MaestroEnrollment); ON CONFLICT preserves it.
--
-- 2. Allow upgrading an existing event user to a paid plan. The XOR
--    constraint trigger between event_enrollments and paid_subscriptions
--    blocks coexistence — but the trigger is DEFERRABLE INITIALLY DEFERRED,
--    so the same transaction can DELETE the event row and INSERT the paid
--    row, swapping cohorts atomically. The previous event_id is preserved
--    in paid_subscriptions.notes so the conversion is auditable.

CREATE OR REPLACE FUNCTION public.grant_product_access(
  p_user_id   uuid,
  p_product   public.product_name,
  p_plan_code text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, maestro, pg_temp
AS $$
DECLARE
  v_caller_role         public.app_role;
  v_plan_id             uuid;
  v_prior_event_id      uuid;
BEGIN
  SELECT role INTO v_caller_role
    FROM shared.user_roles
   WHERE user_id = auth.uid()
   ORDER BY CASE role
              WHEN 'admin'    THEN 1
              WHEN 'director' THEN 2
              WHEN 'cs'       THEN 3
              ELSE 99
            END
   LIMIT 1;

  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'director', 'cs') THEN
    RAISE EXCEPTION 'Only admin, director, or CS can grant product access';
  END IF;

  IF p_product = 'maestro' THEN
    IF p_plan_code IS NULL OR p_plan_code NOT IN ('pro', 'business') THEN
      RAISE EXCEPTION 'Maestro grants require plan_code in (pro, business); got %', p_plan_code;
    END IF;

    SELECT id INTO v_plan_id FROM maestro.plans WHERE code = p_plan_code AND is_active;
    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Maestro plan % not found or inactive', p_plan_code;
    END IF;

    -- If the user is currently an event attendee, swap them out of that
    -- cohort. The XOR constraint trigger is DEFERRABLE so this DELETE +
    -- INSERT into paid_subscriptions in the same transaction is allowed.
    SELECT event_id INTO v_prior_event_id
      FROM maestro.event_enrollments
     WHERE user_id = p_user_id
     LIMIT 1;

    IF v_prior_event_id IS NOT NULL THEN
      DELETE FROM maestro.event_enrollments WHERE user_id = p_user_id;
    END IF;

    -- Cohort marker. notes captures the prior event_id when applicable so the
    -- upgrade is auditable.
    INSERT INTO maestro.paid_subscriptions (user_id, granted_by, notes)
    VALUES (
      p_user_id,
      auth.uid(),
      CASE
        WHEN v_prior_event_id IS NOT NULL
          THEN 'Upgraded from event_enrollments.event_id=' || v_prior_event_id::text
        ELSE NULL
      END
    )
    ON CONFLICT (user_id) DO NOTHING;

    -- One live subscription per user.
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');

    INSERT INTO maestro.subscriptions (user_id, plan_id, status, granted_by)
    VALUES (p_user_id, v_plan_id, 'active', auth.uid());

    -- Default student role.
    INSERT INTO maestro.user_roles (user_id, role)
    VALUES (p_user_id, 'student')
    ON CONFLICT (user_id) DO NOTHING;

    -- Seed business_profiles from public.profiles + companies, only when no
    -- row exists. Event users already have one (filled during enrollment) —
    -- ON CONFLICT preserves it untouched.
    INSERT INTO maestro.business_profiles (
      user_id, email, full_name, phone, company_name
    )
    SELECT
      p.id,
      p.email,
      COALESCE(p.full_name, p.email),
      p.phone,
      c.name
    FROM public.profiles p
    LEFT JOIN public.companies c ON c.id = p.company_id
    WHERE p.id = p_user_id
    ON CONFLICT (user_id) DO NOTHING;

    -- Seed the paid `maestro.businesses` row so the user isn't trapped on
    -- the /maestro/setup gate (MaestroLayout redirects paid users with zero
    -- businesses there). The name comes from business_profiles.company_name
    -- when present (always set for upgraded event users), otherwise falls
    -- back to public.companies.name (Vanguard signups), then a generic
    -- placeholder so the NOT NULL constraint is always satisfied.
    -- Only inserts when the user has zero businesses today; existing rows
    -- (and the partial-unique-on-primary index) are untouched.
    INSERT INTO maestro.businesses (user_id, name, is_primary)
    SELECT
      p_user_id,
      COALESCE(
        NULLIF(bp.company_name, ''),
        NULLIF(c.name, ''),
        'Meu negócio'
      ),
      true
    FROM (SELECT 1) AS unit
    LEFT JOIN maestro.business_profiles bp ON bp.user_id  = p_user_id
    LEFT JOIN public.profiles p             ON p.id        = p_user_id
    LEFT JOIN public.companies c            ON c.id        = p.company_id
    WHERE NOT EXISTS (
      SELECT 1 FROM maestro.businesses WHERE user_id = p_user_id
    );
  END IF;

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

  UPDATE public.companies c
     SET journey_status = CASE
                            WHEN c.journey_status = 'client_pending_approval'
                              THEN 'client_approved_cs'
                            ELSE c.journey_status
                          END,
         is_active      = CASE
                            WHEN p_product = 'vanguard' THEN true
                            ELSE c.is_active
                          END
    FROM public.profiles p
   WHERE p.id         = p_user_id
     AND p.company_id = c.id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.grant_product_access(uuid, public.product_name, text)
  TO authenticated;

COMMENT ON FUNCTION public.grant_product_access(uuid, public.product_name, text) IS
  'Grants a product entitlement. Staff-only. For Maestro: requires plan_code in (pro, business); converts event users to paid by swapping cohort (preserves business_profiles); seeds business_profile from profiles+companies for new paid users.';

-- Backfill 1: any existing Maestro user (event or paid) without a
-- business_profiles row gets one seeded from profiles + companies. This
-- unblocks anyone who slipped through earlier grants.
INSERT INTO maestro.business_profiles (
  user_id, email, full_name, phone, company_name
)
SELECT
  p.id,
  p.email,
  COALESCE(p.full_name, p.email),
  p.phone,
  c.name
FROM shared.product_access pa
JOIN public.profiles  p ON p.id = pa.user_id
LEFT JOIN public.companies c ON c.id = p.company_id
LEFT JOIN maestro.business_profiles bp ON bp.user_id = pa.user_id
WHERE pa.product    = 'maestro'
  AND pa.revoked_at IS NULL
  AND bp.user_id    IS NULL
ON CONFLICT (user_id) DO NOTHING;

-- Backfill 2: any paid Maestro user without a maestro.businesses row gets a
-- primary one seeded from business_profiles.company_name. Without this,
-- upgraded event users sit on /maestro/setup forever even though their
-- cadastro is already filled.
--
-- Required filter: the tg_enforce_business_limit trigger blocks inserts for
-- users with no live subscription, so we only backfill users that have one.
-- Event-only users are skipped automatically (not in paid_subscriptions);
-- orphaned paid-cohort markers without a live subscription are skipped here
-- and stay flagged for manual cleanup.
INSERT INTO maestro.businesses (user_id, name, is_primary)
SELECT
  ps.user_id,
  COALESCE(
    NULLIF(bp.company_name, ''),
    NULLIF(c.name, ''),
    'Meu negócio'
  ),
  true
FROM maestro.paid_subscriptions ps
LEFT JOIN maestro.business_profiles bp ON bp.user_id = ps.user_id
LEFT JOIN public.profiles            p  ON p.id      = ps.user_id
LEFT JOIN public.companies           c  ON c.id      = p.company_id
WHERE NOT EXISTS (
        SELECT 1 FROM maestro.businesses WHERE user_id = ps.user_id
      )
  AND EXISTS (
        SELECT 1 FROM maestro.subscriptions s
         WHERE s.user_id = ps.user_id
           AND s.status IN ('active', 'past_due')
      );
