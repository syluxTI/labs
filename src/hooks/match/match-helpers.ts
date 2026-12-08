import { matchClient } from "@/integrations/supabase/match-client";
import { supabase } from "@/integrations/supabase/client";
import type {
  MatchTag,
  MatchIndustry,
  BrlMatchInterest,
  BrlMatchProduct,
  BrlMatchProductImage,
  BrlMatchProfile,
  BrlMatchProfileWithCompany,
  MatchProductFormData,
  MatchProductImageFormData,
} from "@/components/match/types";

export const PROFILES_KEY = ["match-profiles"] as const;
export const MY_PROFILE_KEY = ["match-my-profile"] as const;
export const PROFILE_BY_COMPANY_KEY = ["match-profile-by-company"] as const;
export const INTERESTS_KEY = ["match-interests"] as const;
export const UNREAD_KEY = ["match-unread"] as const;
export const COMPANIES_WITHOUT_PROFILE_KEY = ["match-companies-without-profile"] as const;
export const TAGS_CATALOG_KEY = ["match-tags-catalog"] as const;
export const INDUSTRIES_CATALOG_KEY = ["match-industries-catalog"] as const;

/**
 * Ids por lote num `.in()`. Cada UUID ocupa ~39 caracteres na URL (com a
 * vírgula codificada) e o gateway responde 414 acima de ~8 KB — com ~200
 * produtos publicados a busca de imagens já passava disso.
 */
export const IN_CHUNK_SIZE = 100;

/**
 * `.in()` em lotes de IN_CHUNK_SIZE ids, em paralelo, concatenando as linhas
 * na ordem dos lotes. Quem agrupa por esse mesmo id mantém a ordem do
 * `.order()` dentro de cada grupo (todas as linhas de um id caem no mesmo lote).
 */
export async function selectInChunks<R>(
  ids: string[],
  query: (chunk: string[]) => PromiseLike<{ data: R[] | null; error: unknown }>,
): Promise<R[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += IN_CHUNK_SIZE) chunks.push(ids.slice(i, i + IN_CHUNK_SIZE));
  const results = await Promise.all(chunks.map((chunk) => query(chunk)));
  const rows: R[] = [];
  for (const { data, error } of results) {
    if (error) throw error;
    rows.push(...(data ?? []));
  }
  return rows;
}

/** Campos de "cartão" de uma empresa no Match (nome, logo, contatos públicos). */
export interface MatchCompanyCard {
  id: string;
  name: string | null;
  trading_name: string | null;
  logo_url: string | null;
  segment: string | null;
  website: string | null;
  instagram_handle: string | null;
}

/**
 * Nome e logo das empresas do Match. Não leia `companies` direto para mostrar
 * OUTRA empresa: o RLS de shared.companies só deixa o cliente ver as próprias,
 * o join volta vazio e a tela cai no fallback "Empresa" (staff não percebe,
 * porque lê tudo). A RPC `match.company_cards` devolve só estes campos, das
 * empresas que o usuário já enxerga no Match.
 *
 * Se a RPC falhar (ex.: front publicado antes da migration chegar ao banco),
 * cai na leitura direta: fica como era antes, sem quebrar a tela.
 */
export async function fetchMatchCompanyCards(ids: string[]): Promise<MatchCompanyCard[]> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return [];

  const { data, error } = await (matchClient as any).rpc("company_cards", {
    p_company_ids: unique,
  });
  if (!error) return (data ?? []) as MatchCompanyCard[];

  return selectInChunks<MatchCompanyCard>(unique, (chunk) =>
    supabase
      .from("companies")
      .select("id, name, trading_name, logo_url, segment, website, instagram_handle")
      .in("id", chunk) as any,
  );
}

/**
 * Pra cada profile da lista, busca tags + industry + products em batch e anexa
 * em memória. Mantém uma única passada de queries pra evitar N+1.
 */
export async function attachRelationsToProfiles<T extends BrlMatchProfile>(
  profiles: T[],
): Promise<T[]> {
  if (profiles.length === 0) return profiles;

  const profileIds = profiles.map((p) => p.id);
  const linkRows = await selectInChunks<{ profile_id: string; tag_id: string }>(
    profileIds,
    (chunk) =>
      (matchClient as any).from("profile_tags").select("profile_id, tag_id").in("profile_id", chunk),
  );
  const tagIds = Array.from(new Set(linkRows.map((l) => l.tag_id)));

  let tagsById = new Map<string, MatchTag>();
  if (tagIds.length > 0) {
    const { data: tags, error: tagsErr } = await (matchClient as any)
      .from("tags")
      .select("id, name, name_normalized")
      .in("id", tagIds);
    if (tagsErr) throw tagsErr;
    tagsById = new Map((tags ?? []).map((t: MatchTag) => [t.id, t]));
  }

  const tagsByProfile = new Map<string, MatchTag[]>();
  for (const link of linkRows) {
    const tag = tagsById.get(link.tag_id);
    if (!tag) continue;
    const arr = tagsByProfile.get(link.profile_id) ?? [];
    arr.push(tag);
    tagsByProfile.set(link.profile_id, arr);
  }

  // Carrega as indústrias de uma vez (FK direta em match.profiles.industry_id)
  const industryIds = Array.from(
    new Set(
      profiles
        .map((p) => p.industry_id)
        .filter((id): id is string => !!id),
    ),
  );
  let industriesById = new Map<string, MatchIndustry>();
  if (industryIds.length > 0) {
    const { data: industries, error: indErr } = await (matchClient as any)
      .from("industries")
      .select("id, name, name_normalized")
      .in("id", industryIds);
    if (indErr) throw indErr;
    industriesById = new Map(
      (industries ?? []).map((i: MatchIndustry) => [i.id, i]),
    );
  }

  // Produtos — N:1 com profile, ordenados por sort_order ASC.
  type RawProduct = Omit<BrlMatchProduct, "images">;
  const rawProducts = await selectInChunks<RawProduct>(profileIds, (chunk) =>
    (matchClient as any)
      .from("profile_products")
      .select("id, profile_id, name, description, category, status, price, external_url, sort_order")
      .in("profile_id", chunk)
      .order("sort_order", { ascending: true }),
  );
  const productIds = rawProducts.map((p) => p.id);

  // Imagens — N:1 com produto, batch query por todos os product_ids.
  const imagesByProduct = new Map<string, BrlMatchProductImage[]>();
  if (productIds.length > 0) {
    const images = await selectInChunks<BrlMatchProductImage>(productIds, (chunk) =>
      (matchClient as any)
        .from("product_images")
        .select("id, product_id, url, sort_order")
        .in("product_id", chunk)
        .order("sort_order", { ascending: true }),
    );

    for (const img of images) {
      const arr = imagesByProduct.get(img.product_id) ?? [];
      arr.push(img);
      imagesByProduct.set(img.product_id, arr);
    }
  }

  const productsByProfile = new Map<string, BrlMatchProduct[]>();
  for (const p of rawProducts) {
    const arr = productsByProfile.get(p.profile_id) ?? [];
    arr.push({ ...p, images: imagesByProduct.get(p.id) ?? [] });
    productsByProfile.set(p.profile_id, arr);
  }

  return profiles.map((p) => ({
    ...p,
    tags: (tagsByProfile.get(p.id) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
    industry: p.industry_id ? industriesById.get(p.industry_id) ?? null : null,
    products: productsByProfile.get(p.id) ?? [],
  }));
}

/**
 * Partner = a empresa do outro lado de um interest.
 * Carrega o profile completo (pra alimentar o CompanyProfileDialog) +
 * mantém os campos planos `whatsapp`/`email` que o resto do código já usava.
 */
export interface MatchPartnerInfo {
  company: { id: string; name: string | null; trading_name: string | null; logo_url: string | null; segment: string | null; website: string | null; instagram_handle: string | null } | null;
  /** Convenience aliases (apontam pra profile.whatsapp_contact / .email_contact). */
  whatsapp: string | null;
  email: string | null;
  profile: BrlMatchProfileWithCompany | null;
}

export interface MatchInterestWithPartner extends BrlMatchInterest {
  partner: MatchPartnerInfo;
}

export async function loadPartners(
  partnerIds: string[],
): Promise<Map<string, MatchPartnerInfo>> {
  if (partnerIds.length === 0) return new Map();

  const [profilesRes, companies] = await Promise.all([
    (matchClient as any)
      .from("profiles")
      .select("*")
      .in("company_id", partnerIds),
    // Sem lançar: um nome que falta não pode derrubar a lista de matches.
    fetchMatchCompanyCards(partnerIds).catch(() => [] as MatchCompanyCard[]),
  ]);

  const rawProfiles = (profilesRes.data ?? []) as BrlMatchProfile[];
  const profilesWithTags = await attachRelationsToProfiles(rawProfiles);

  const profileByCompany = new Map<string, BrlMatchProfile>(
    profilesWithTags.map((p) => [p.company_id, p]),
  );
  const companyById = new Map<string, MatchCompanyCard>(
    companies.map((c) => [c.id, c]),
  );

  const out = new Map<string, MatchPartnerInfo>();
  for (const id of partnerIds) {
    const company = companyById.get(id);
    const profile = profileByCompany.get(id);
    const companyShape = company
      ? {
          id: company.id,
          name: company.name ?? null,
          trading_name: company.trading_name ?? null,
          logo_url: company.logo_url ?? null,
          segment: company.segment ?? null,
          website: company.website ?? null,
          instagram_handle: company.instagram_handle ?? null,
        }
      : null;
    out.set(id, {
      company: companyShape,
      whatsapp: profile?.whatsapp_contact ?? null,
      email: profile?.email_contact ?? null,
      profile: profile ? { ...profile, company: companyShape } : null,
    });
  }
  return out;
}

/**
 * Sincroniza imagens de UM produto via delete-all-then-insert. Nº de imagens
 * pequeno (≤8); delete + insert é mais simples que diff e a UI re-hidrata os
 * ids retornados nos casos em que o user fica vendo o produto após save.
 */
export async function syncProductImages(
  productId: string,
  images: MatchProductImageFormData[],
): Promise<void> {
  const { error: delErr } = await (matchClient as any)
    .from("product_images")
    .delete()
    .eq("product_id", productId);
  if (delErr) throw delErr;

  const rows = images
    .map((img, i) => ({
      product_id: productId,
      url: img.url.trim(),
      sort_order: i,
    }))
    .filter((r) => r.url.length > 0);

  if (rows.length === 0) return;

  const { error: insErr } = await (matchClient as any)
    .from("product_images")
    .insert(rows);
  if (insErr) throw insErr;
}

/**
 * Sincroniza a lista de produtos do perfil com o que está no form. Diff-based:
 *   - produtos com `id` no form e match no banco → UPDATE
 *   - produtos sem `id` (novos) → INSERT
 *   - produtos no banco que não estão no form → DELETE
 *
 * Diff em vez de delete-all-then-insert pra preservar ids de produtos salvos
 * individualmente (via useUpsertMatchProduct) — senão o bulk save regeneraria
 * os ids e o estado local "Salvo" ficaria estranho.
 */
export async function syncProfileProducts(
  profileId: string,
  products: MatchProductFormData[],
): Promise<void> {
  // 1) Lê ids atuais no banco pra calcular o que deletar.
  const { data: current, error: readErr } = await (matchClient as any)
    .from("profile_products")
    .select("id")
    .eq("profile_id", profileId);
  if (readErr) throw readErr;
  const currentIds = new Set<string>(
    (current ?? []).map((r: { id: string }) => r.id),
  );

  // 2) Normaliza o form: filtra vazios, separa pra update e pra insert.
  const formProducts = products
    .map((p, i) => ({
      id: p.id,
      name: p.name.trim(),
      description: p.description?.trim() || null,
      category: p.category?.trim() || null,
      status: p.status ?? "active",
      price: p.price ?? null,
      external_url: p.external_url?.trim() || null,
      sort_order: i,
      images: p.images,
    }))
    .filter((p) => p.name.length > 0);

  const toUpdate = formProducts.filter((p) => p.id && currentIds.has(p.id));
  const toInsert = formProducts.filter((p) => !p.id);
  const keptIds = new Set(toUpdate.map((p) => p.id as string));
  const toDelete = [...currentIds].filter((id) => !keptIds.has(id));

  // 3) Delete (cascade tira as imagens) → update → insert.
  if (toDelete.length > 0) {
    const { error } = await (matchClient as any)
      .from("profile_products")
      .delete()
      .in("id", toDelete);
    if (error) throw error;
  }

  for (const u of toUpdate) {
    const { id, images, ...patch } = u;
    const { error } = await (matchClient as any)
      .from("profile_products")
      .update(patch)
      .eq("id", id);
    if (error) throw error;
    await syncProductImages(id as string, images);
  }

  if (toInsert.length > 0) {
    // Insert um por um pra capturar o id retornado e sync as imagens.
    for (const ins of toInsert) {
      const { id: _id, images, ...rest } = ins;
      const { data, error } = await (matchClient as any)
        .from("profile_products")
        .insert({ ...rest, profile_id: profileId })
        .select("id")
        .single();
      if (error) throw error;
      const newId = (data as { id: string }).id;
      await syncProductImages(newId, images);
    }
  }
}
