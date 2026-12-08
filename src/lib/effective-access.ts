import { supabase } from "@/integrations/supabase/client";

export interface EffectiveAccessRow {
  user_id: string;
  product: string;
  /** started_at do entitlement mais antigo que cobre o par (user, product). */
  granted_at: string;
}

// Acesso efetivo por usuário (TI-390): shared.users_companies (pertença) ⋈
// shared.company_entitlements (entitlement ativo da empresa), com o join no
// cliente — não existe view/tabela por-usuário no banco.
//
// Pensado para telas de STAFF (RLS: "staff manage"/"cs and consultants read
// all" liberam a leitura completa; cliente comum só enxergaria as próprias
// linhas). A pertença é buscada inteira e filtrada em JS quando `userIds` é
// grande — evita URLs quilométricas de `.in(...)` e a necessidade de chunks.
export async function fetchEffectiveAccess(
  opts: { userIds?: string[]; product?: string } = {},
): Promise<EffectiveAccessRow[]> {
  if (opts.userIds && opts.userIds.length === 0) return [];

  let entQuery = supabase
    .schema("shared")
    .from("company_entitlements")
    .select("company_id, product, started_at")
    .in("status", ["active", "trialing"]);
  if (opts.product) entQuery = entQuery.eq("product", opts.product);
  const { data: ents, error: entErr } = await entQuery;
  if (entErr) throw entErr;
  const entRows = (ents ?? []) as Array<{
    company_id: string;
    product: string;
    started_at: string;
  }>;
  if (entRows.length === 0) return [];

  const { data: ucs, error: ucErr } = await supabase
    .schema("shared")
    .from("users_companies")
    .select("user_id, company_id");
  if (ucErr) throw ucErr;

  const wanted = opts.userIds ? new Set(opts.userIds) : null;
  const entsByCompany = new Map<string, Array<{ product: string; started_at: string }>>();
  for (const e of entRows) {
    const list = entsByCompany.get(e.company_id) ?? [];
    list.push({ product: e.product, started_at: e.started_at });
    entsByCompany.set(e.company_id, list);
  }

  const byKey = new Map<string, EffectiveAccessRow>();
  for (const uc of (ucs ?? []) as Array<{ user_id: string; company_id: string }>) {
    if (wanted && !wanted.has(uc.user_id)) continue;
    for (const e of entsByCompany.get(uc.company_id) ?? []) {
      const key = `${uc.user_id}:${e.product}`;
      const cur = byKey.get(key);
      if (!cur || e.started_at < cur.granted_at) {
        byKey.set(key, {
          user_id: uc.user_id,
          product: e.product,
          granted_at: e.started_at,
        });
      }
    }
  }
  return Array.from(byKey.values());
}
