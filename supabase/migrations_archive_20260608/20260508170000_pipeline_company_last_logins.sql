-- Pipeline indicator: how many days each client company has gone without
-- entering the platform. Reads the most recent auth.users.last_sign_in_at
-- across the company's client-role profiles. SECURITY DEFINER + manual
-- is_internal_staff() guard so non-staff callers get nothing back even
-- though the function reads from auth.users.

CREATE OR REPLACE FUNCTION public.pipeline_company_last_logins(p_company_ids uuid[])
RETURNS TABLE(company_id uuid, last_sign_in_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT p.company_id, MAX(u.last_sign_in_at)::timestamptz
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'client'
    WHERE p.company_id = ANY(p_company_ids)
    GROUP BY p.company_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.pipeline_company_last_logins(uuid[]) TO authenticated;
