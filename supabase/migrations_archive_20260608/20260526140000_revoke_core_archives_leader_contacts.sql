-- Quando admin revoga acesso CORE de um cliente, também arquiva qualquer
-- leader_contact ativo desse usuário (match por email). Isso libera o pilar
-- correspondente pra ser preenchido por outro líder no fase 1 (Imersão).
--
-- Sintoma anterior: dono cadastrava líder pra pilar X → líder era promovido
-- → admin revogava acesso CORE → pilar X continuava marcado como ocupado
-- no dialog "Adicionar líder" porque o leader_contact mantinha
-- removed_at=NULL.

CREATE OR REPLACE FUNCTION public.revoke_product_access(
  p_user_id uuid,
  p_product public.product_name
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, maestro, core, pg_temp
AS $$
DECLARE
  v_caller_role public.app_role;
  v_user_email  text;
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
    RAISE EXCEPTION 'Only admin, director, or CS can revoke product access';
  END IF;

  -- Soft-revoke product_access (canonical source). The Phase 3 forward
  -- trigger dw_product_access_to_entitlements mirrors this to
  -- user_entitlements.
  UPDATE shared.product_access
     SET revoked_at = now()
   WHERE user_id  = p_user_id
     AND product  = p_product
     AND revoked_at IS NULL;

  -- Defensive: also revoke user_entitlements directly. In the happy path
  -- (post-backfill) this is a no-op because the forward trigger above
  -- already set status='revoked'. It only matters if a future drift recurs.
  UPDATE shared.user_entitlements
     SET status     = 'revoked',
         updated_at = now()
   WHERE user_id = p_user_id
     AND product = p_product
     AND status  = 'active';

  IF p_product = 'maestro' THEN
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');
  END IF;

  IF p_product = 'vanguard' THEN
    UPDATE public.companies c
       SET is_active = false
      FROM public.profiles p
     WHERE p.id         = p_user_id
       AND p.company_id = c.id
       AND c.is_active  = true;
  END IF;

  -- NOVO: pra CORE, arquiva leader_contacts ativos do mesmo email pra liberar
  -- o pilar ocupado. Sem isso, o dialog "Adicionar líder" da Imersão continua
  -- marcando o pilar como ocupado mesmo depois da revogação.
  IF p_product = 'core' THEN
    SELECT email INTO v_user_email
      FROM public.profiles
     WHERE id = p_user_id;

    IF v_user_email IS NOT NULL THEN
      UPDATE core.leader_contacts
         SET removed_at = now(),
             status     = 'archived'
       WHERE LOWER(email) = LOWER(v_user_email)
         AND removed_at IS NULL;
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.revoke_product_access(uuid, public.product_name)
  TO authenticated;

COMMENT ON FUNCTION public.revoke_product_access(uuid, public.product_name) IS
  'Revokes a product entitlement. Staff-only (admin/director/cs). Atualiza shared.product_access (canonical) e shared.user_entitlements (defensivo). Para Maestro, cancela subscription ativa. Para Vanguard, flips companies.is_active. Para CORE, também arquiva leader_contacts do mesmo email pra liberar o pilar ocupado na Imersão.';
