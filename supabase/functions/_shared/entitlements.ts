/**
 * Helpers do modelo de entitlements por empresa (Fases 2–3 TI-390):
 *   pertença  = shared.users_companies (usuário pertence à empresa)
 *   acesso    = shared.company_entitlements (empresa tem o produto)
 * Substituem os antigos writes em shared.product_access (arquivada em
 * quarantine) e em shared.profiles.company_id (coluna removida).
 */
// deno-lint-ignore-file no-explicit-any

export async function ensureMembership(
  admin: any,
  companyId: string,
  userId: string,
): Promise<string | null> {
  const { error } = await admin
    .schema("shared")
    .from("users_companies")
    .upsert(
      { company_id: companyId, user_id: userId },
      { onConflict: "company_id,user_id", ignoreDuplicates: true },
    );
  return error ? String(error.message ?? error) : null;
}

/**
 * @param expiresAt ISO de expiração do acesso. Omitir preserva o expires_at que
 *   já estiver na linha — o upsert só escreve as colunas informadas, então
 *   quem não passa nada (a maioria dos callers) segue com o comportamento
 *   antigo. Passar `null` explicitamente é o que zera o prazo.
 */
export async function grantEntitlement(
  admin: any,
  companyId: string,
  product: string,
  planId: string,
  expiresAt?: string | null,
): Promise<string | null> {
  const { error } = await admin
    .schema("shared")
    .from("company_entitlements")
    .upsert(
      {
        company_id: companyId,
        product,
        plan_id: planId,
        status: "active",
        ...(expiresAt !== undefined ? { expires_at: expiresAt } : {}),
      },
      { onConflict: "company_id,product" },
    );
  return error ? String(error.message ?? error) : null;
}

export async function userCompanyIds(
  admin: any,
  userId: string,
): Promise<string[]> {
  const { data } = await admin
    .schema("shared")
    .from("users_companies")
    .select("company_id")
    .eq("user_id", userId);
  return ((data ?? []) as Array<{ company_id: string }>).map((r) => r.company_id);
}

/**
 * Garante que o usuário tem ao menos uma empresa (invariante do modelo por
 * empresa: sem empresa não há gate). Retorna as empresas do usuário, criando
 * uma (nome de fallback + pertença) quando não existe nenhuma.
 */
export async function ensureUserCompanies(
  admin: any,
  userId: string,
  fallbackName: string,
  source: string,
): Promise<{ companyIds: string[]; error?: string }> {
  const existing = await userCompanyIds(admin, userId);
  if (existing.length > 0) return { companyIds: existing };

  const { data: company, error } = await admin
    .schema("shared")
    .from("companies")
    .insert({
      name: fallbackName,
      source,
      journey_status: "client_registered",
      is_active: false,
    })
    .select("id")
    .single();
  if (error || !company) {
    return { companyIds: [], error: String(error?.message ?? "company insert failed") };
  }
  const memberErr = await ensureMembership(admin, company.id, userId);
  if (memberErr) return { companyIds: [], error: memberErr };
  return { companyIds: [company.id] };
}

/**
 * Concede um produto ao usuário no modelo por empresa: entitlement em TODAS
 * as empresas dele (criando uma empresa de fallback se não houver nenhuma).
 * Equivalente moderno do antigo upsert em product_access.
 */
export async function grantUserProduct(
  admin: any,
  userId: string,
  product: string,
  planId: string,
  fallbackCompanyName: string,
  expiresAt?: string | null,
): Promise<string | null> {
  const { companyIds, error } = await ensureUserCompanies(
    admin,
    userId,
    fallbackCompanyName,
    product,
  );
  if (error) return error;
  for (const companyId of companyIds) {
    const err = await grantEntitlement(admin, companyId, product, planId, expiresAt);
    if (err) return err;
  }
  return null;
}
