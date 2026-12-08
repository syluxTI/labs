// Shared helpers for reconstructing a user's logical profile (empresa,
// publico, produto, ticket_medio, nicho, dores) used by activity edge
// functions to pre-fill context.
//
// Sources, in priority order (BRL-223 Fase 2b):
//   1. `shared.profiles` + `shared.companies` — canonical. A empresa do
//      usuário é a primária (profiles.company_id) ou, para sócios sem
//      empresa própria, a primeira empresa vinculada em users_companies.
//      maestro.business_profiles foi quarentenada.
//   2. A atividade sintética de onboarding do produto
//      ('onboarding-atlas' / 'onboarding-salus'), que guarda a dor — o único
//      campo que a BRL-295 tirou de shared.companies de propósito.
//   3. `maestro.activity_submissions.input` — fallback: scans the WORKSPACE's
//      last 100 submissions (o workspace é compartilhado entre sócios da
//      mesma empresa) for any field still empty, using the synonym map below.
//      Mainly fills `publico`, which has no direct column.
//
// Why both: activities historically only walked submission inputs, so a
// student who filled `main_product` at enrollment but never typed it into
// an activity's input would get a 400 "preencha produto" — even though the
// data was right there in their profile. This helper fixes that gap.

export const PROFILE_KEY_MAPPINGS: Record<string, string[]> = {
  // Company / brand
  empresa: ["empresa", "nome_empresa", "brand_name", "company_name"],
  // Target audience — `para` (from posicionamento input), `segmento` (from
  // ICP input), and the original synonyms.
  publico: [
    "publico",
    "publico_descrito",
    "perfil_atual",
    "para_quem",
    "para",
    "segmento",
    "perfil_ideal",
    "audiencia",
  ],
  // Main product / offer
  produto: [
    "produto",
    "produto_principal",
    "produto_servico",
    "main_product",
    "oferta",
    "o_que_vende",
  ],
  // Average ticket value
  ticket_medio: ["ticket_medio", "average_ticket", "ticket"],
  // Industry / niche
  nicho: ["nicho", "segment", "segmento_atuacao"],
  // Pain points the product solves
  dores: [
    "dores",
    "dor_principal",
    "principal_dor",
    "main_pain_points",
    "problema",
    "problema_resolvido",
  ],
};

// Maps a business_profiles-shaped row column name to the standardized profile
// key. Ainda usado pelos fallbacks atlas/salus e pelo shape compat de
// fetchMaestroBusinessProfile.
const BUSINESS_PROFILE_DIRECT_FIELDS: Record<string, string> = {
  company_name: "empresa",
  main_product: "produto",
  segment: "nicho",
  main_pain_points: "dores",
};

// Resolve a empresa do usuário no shared: a primária (profiles.company_id)
// ou, para sócio sem empresa própria, a primeira vinculada em
// users_companies. Retorna null se não houver nenhuma.
// deno-lint-ignore no-explicit-any
async function fetchSharedCompany(
  // deno-lint-ignore no-explicit-any
  userClient: any,
  userId: string,
  select: string,
): Promise<Record<string, unknown> | null> {
  const { data: prof } = await userClient
    .schema("public")
    .from("profiles")
    .select("company_id")
    .eq("id", userId)
    .maybeSingle();
  let companyId: string | null = (prof?.company_id as string | null) ?? null;
  if (!companyId) {
    const { data: membership } = await userClient
      .schema("shared")
      .from("users_companies")
      .select("company_id")
      .eq("user_id", userId)
      .limit(1)
      .maybeSingle();
    companyId = (membership?.company_id as string | null) ?? null;
  }
  if (!companyId) return null;
  const { data: company } = await userClient
    .schema("public")
    .from("companies")
    .select(select)
    .eq("id", companyId)
    .maybeSingle();
  return (company as Record<string, unknown> | null) ?? null;
}

// Ids do workspace compartilhado (o próprio usuário + sócios de empresas em
// comum). Falha degrada para [userId] — comportamento pré-Fase 2b.
// deno-lint-ignore no-explicit-any
export async function fetchWorkspaceMemberIds(
  // deno-lint-ignore no-explicit-any
  userClient: any,
  userId: string,
): Promise<string[]> {
  try {
    const { data } = await userClient.rpc("get_workspace_member_ids");
    const ids = (data ?? []) as string[];
    return ids.length > 0 ? ids : [userId];
  } catch {
    return [userId];
  }
}

// deno-lint-ignore no-explicit-any
export async function fetchProfileFromHistory(
  userClient: any,
  userId: string,
): Promise<Record<string, string>> {
  const profile: Record<string, string> = {};
  const fieldNames = Object.keys(PROFILE_KEY_MAPPINGS);

  // Step 1 — hydrate from shared.profiles + shared.companies (canonical,
  // BRL-223 Fase 2b), then fall back to the product onboarding activity for
  // the pain points.
  //
  // Why the atlas/salus fallbacks: os dois produtos embutem componentes de
  // atividade do Maestro verbatim, então estas edge functions de schema maestro
  // rodam para usuários deles também. Fase 2c: o cadastro dos dois já vive no
  // shared; só a dor precisa ser buscada na atividade de onboarding do produto.
  const hydrateFromBusinessProfile = (bp: unknown) => {
    if (!bp) return;
    const row = bp as Record<string, unknown>;
    for (const [col, field] of Object.entries(BUSINESS_PROFILE_DIRECT_FIELDS)) {
      if (profile[field]) continue;
      const v = row[col];
      if (typeof v === "string" && v.trim().length > 0) {
        profile[field] = v.trim();
      }
    }
    if (!profile["ticket_medio"]) {
      const ticket = row["average_ticket"];
      if (typeof ticket === "number" && Number.isFinite(ticket) && ticket > 0) {
        profile["ticket_medio"] = String(ticket);
      } else if (typeof ticket === "string" && ticket.trim().length > 0) {
        profile["ticket_medio"] = ticket.trim();
      }
    }
  };

  try {
    // ATENÇÃO: nada de main_pain_points aqui. A BRL-295 removeu a coluna de
    // shared.companies (dor é dado por produto). Pedi-la de volta faz o select
    // inteiro falhar e derruba silenciosamente TODA a hidratação a partir do
    // shared — as dores vêm da atividade de onboarding, logo abaixo.
    const company = await fetchSharedCompany(
      userClient,
      userId,
      "name, services_description, segment, average_ticket",
    );
    if (company) {
      hydrateFromBusinessProfile({
        company_name: company.name,
        main_product: company.services_description,
        segment: company.segment,
        average_ticket: company.average_ticket,
      });
    }
  } catch {
    // shared read failure is non-fatal — fall back to history.
  }

  // Dores do onboarding do Maestro (BRL-295) — schema default do client.
  if (!profile["dores"]) {
    try {
      const onboarding = await fetchLatestInputByKey(userClient, userId, "onboarding-maestro");
      hydrateFromBusinessProfile({ main_pain_points: onboarding?.main_pain_points });
    } catch {
      // non-fatal
    }
  }

  // Atlas fallback. Mesma história do Pulso logo abaixo: o dia "Marketing e
  // Vendas" do Atlas embute componentes de atividade do Maestro verbatim
  // (src/components/atlas/activities/registry.ts), então estas edge functions
  // de schema maestro rodam também para usuários inscritos no Atlas.
  //
  // Fase 2c: os campos de empresa já vêm do shared no passo 1 (atlas-enroll
  // grava shared.profiles + shared.companies), e atlas.business_profiles não é
  // mais lida. O que o shared não tem — decisão da BRL-295 — é a dor, que vive
  // no input da atividade 'onboarding-atlas'.
  if (!profile["dores"]) {
    try {
      const memberIds = await fetchWorkspaceMemberIds(userClient, userId);
      const { data: atlasOnboarding } = await userClient
        .schema("atlas")
        .from("activity_submissions")
        .select("input")
        .in("user_id", memberIds)
        .eq("activity_key", "onboarding-atlas")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      hydrateFromBusinessProfile({
        main_pain_points: (atlasOnboarding?.input as Record<string, unknown> | null)
          ?.main_pain_points,
      });
    } catch {
      // atlas schema may not be reachable in some environments — non-fatal.
    }
  }

  // Salus (Pulso) fallback. O dia "Marketing e Vendas" do Pulso embute
  // componentes de atividade do Maestro verbatim
  // (src/components/salus/activities/registry.ts), então estas edge functions
  // de schema maestro rodam também para usuários inscritos no Pulso. Sem este
  // fallback, o gate de prereq de toda atividade embutida dispara ("complete
  // seu perfil") mesmo com o cadastro preenchido.
  //
  // Fase 2c: os campos de empresa desses usuários já vêm do shared no passo 1
  // (salus-enroll grava shared.profiles + shared.companies). O que o shared
  // não tem — por decisão da BRL-295 — é a dor, que vive no input da atividade
  // 'onboarding-salus'. Como este client tem schema default maestro, a leitura
  // precisa qualificar o schema salus explicitamente. Para um usuário nativo do
  // Maestro não há submissão salus, então isto é no-op.
  if (!profile["dores"]) {
    try {
      const memberIds = await fetchWorkspaceMemberIds(userClient, userId);
      const { data: salusOnboarding } = await userClient
        .schema("salus")
        .from("activity_submissions")
        .select("input")
        .in("user_id", memberIds)
        .eq("activity_key", "onboarding-salus")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      hydrateFromBusinessProfile({
        main_pain_points: (salusOnboarding?.input as Record<string, unknown> | null)
          ?.main_pain_points,
      });
    } catch {
      // salus schema may not be reachable in some environments — non-fatal.
    }
  }

  if (fieldNames.every((f) => profile[f])) return profile;

  // Step 2 — walk the WORKSPACE's activity submissions for any field still
  // empty (sócios compartilham o workspace — BRL-223 Fase 2b).
  const memberIds = await fetchWorkspaceMemberIds(userClient, userId);
  const { data } = await userClient
    .from("activity_submissions")
    .select("input")
    .in("user_id", memberIds)
    // BRL-340: skips têm input={} e não contribuem com nenhum campo — mas
    // ocupariam vaga na janela de 100, empurrando submissões reais para fora.
    .neq("status", "skipped")
    .order("created_at", { ascending: false })
    .limit(100);
  for (const row of (data ?? []) as Array<{ input: Record<string, unknown> | null }>) {
    const input = row.input ?? {};
    for (const field of fieldNames) {
      if (profile[field]) continue;
      for (const key of PROFILE_KEY_MAPPINGS[field]) {
        const v = (input as Record<string, unknown>)[key];
        if (typeof v === "string" && v.trim().length > 0) {
          profile[field] = v.trim();
          break;
        }
        if (typeof v === "number" && Number.isFinite(v) && v > 0) {
          profile[field] = String(v);
          break;
        }
      }
    }
    if (fieldNames.every((f) => profile[f])) break;
  }
  return profile;
}

// Fetch the INPUT of the workspace's most recent submission to a specific
// activity_key. Usado para as respostas da atividade 'onboarding-maestro'
// (maestro_expectations / main_pain_points), que são input do aluno, não
// output de IA.
// deno-lint-ignore no-explicit-any
export async function fetchLatestInputByKey(userClient: any, userId: string, activityKey: string): Promise<Record<string, unknown> | null> {
  const memberIds = await fetchWorkspaceMemberIds(userClient, userId);
  const { data } = await userClient
    .from("activity_submissions")
    .select("input")
    .in("user_id", memberIds)
    .eq("activity_key", activityKey)
    // BRL-340: linhas de skip têm input={} e não são resposta do aluno.
    .neq("status", "skipped")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || typeof data.input !== "object" || data.input === null) return null;
  return data.input as Record<string, unknown>;
}

// Fetch the output of the WORKSPACE's most recent submission to a specific
// activity_key. Used when one activity reads another activity's RESULTS (not
// just its input) — e.g. vendas-bloco-3-script-vendas consumes the ICP
// activity's `perfil_ideal` output. Considera submissões dos sócios da mesma
// empresa (workspace compartilhado — BRL-223 Fase 2b).
// deno-lint-ignore no-explicit-any
export async function fetchLatestOutputByKey(userClient: any, userId: string, activityKey: string): Promise<Record<string, unknown> | null> {
  const memberIds = await fetchWorkspaceMemberIds(userClient, userId);
  const { data } = await userClient
    .from("activity_submissions")
    .select("output")
    .in("user_id", memberIds)
    .eq("activity_key", activityKey)
    // BRL-340: sem este filtro, um ICP marcado como "não possuo esses dados"
    // chegaria em maestro-activity-vendas-script como {skipped:true} e viraria
    // conteúdo do script de vendas. Skip não é resposta — se a fonte foi
    // pulada, o consumidor tem que tratar como ausente.
    .neq("status", "skipped")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || typeof data.output !== "object" || data.output === null) return null;
  return data.output as Record<string, unknown>;
}

// Recompõe o shape de business_profiles a partir de shared.profiles +
// shared.companies + a atividade de onboarding do produto. BRL-223 Fase 2b
// (Maestro) e Fase 2c (Salus/Pulso e Atlas): as tabelas *.business_profiles deixaram
// de ser fonte, mas as CHAVES antigas (company_name, main_product, segment,
// ...) são preservadas para que os consumidores não precisem conhecer o novo
// schema.
//
// `onboardingKey` e `expectationsField` variam por produto — as dores e a
// expectativa são dado DO PRODUTO (BRL-295) e vivem no input da atividade de
// onboarding, nunca em shared.companies. `fetchLatestInputByKey` não qualifica
// o schema, então lê a activity_submissions do schema default do client (o do
// produto que chamou).
// deno-lint-ignore no-explicit-any
async function fetchBusinessProfileShape<T = Record<string, unknown>>(
  // deno-lint-ignore no-explicit-any
  userClient: any,
  userId: string,
  onboardingKey: string,
  expectationsField: string,
): Promise<T | null> {
  const [{ data: person }, company, onboarding] = await Promise.all([
    userClient
      .schema("public")
      .from("profiles")
      .select("full_name, email, phone, instagram_personal, linkedin_personal, tiktok_personal")
      .eq("id", userId)
      .maybeSingle(),
    fetchSharedCompany(
      userClient,
      userId,
      "name, segment, services_description, number_employees, years_in_business, current_monthly_revenue, projected_annual_revenue, average_ticket, has_partners, website, instagram_handle, linkedin_handle, tiktok_handle",
    ),
    fetchLatestInputByKey(userClient, userId, onboardingKey),
  ]);
  if (!person && !company) return null;
  const expectations =
    typeof onboarding?.[expectationsField] === "string"
      ? (onboarding[expectationsField] as string)
      : null;
  const onboardingPains =
    typeof onboarding?.main_pain_points === "string"
      ? onboarding.main_pain_points
      : null;
  const shaped: Record<string, unknown> = {
    user_id: userId,
    full_name: person?.full_name ?? null,
    email: person?.email ?? null,
    phone: person?.phone ?? null,
    instagram_personal: person?.instagram_personal ?? null,
    linkedin_personal: person?.linkedin_personal ?? null,
    tiktok_personal: person?.tiktok_personal ?? null,
    company_name: company?.name ?? null,
    segment: company?.segment ?? null,
    main_product: company?.services_description ?? null,
    number_employees: company?.number_employees ?? null,
    years_in_business: company?.years_in_business ?? null,
    // Agora NUMERIC (ponto médio da faixa) — era um rótulo TEXT.
    current_monthly_revenue: company?.current_monthly_revenue ?? null,
    projected_annual_revenue: company?.projected_annual_revenue ?? null,
    average_ticket: company?.average_ticket ?? null,
    has_partners: company?.has_partners ?? null,
    // Dores e expectativa são POR PRODUTO (BRL-295): vêm só da atividade de
    // onboarding — shared.companies não guarda mais esses campos.
    main_pain_points: onboardingPains,
    [expectationsField]: expectations,
    website: company?.website ?? null,
    instagram_enterprise: company?.instagram_handle ?? null,
    linkedin_company: company?.linkedin_handle ?? null,
    tiktok_enterprise: company?.tiktok_handle ?? null,
  };
  return shaped as T;
}

// Consumidores: maestro-playbook, maestro-activity-audit-10d,
// maestro-planejamento. O parâmetro `select` é ignorado (mantido na assinatura
// por compatibilidade).
// deno-lint-ignore no-explicit-any
export async function fetchMaestroBusinessProfile<T = Record<string, unknown>>(
  userClient: any,
  userId: string,
  _select = "*",
): Promise<T | null> {
  return await fetchBusinessProfileShape<T>(
    userClient,
    userId,
    "onboarding-maestro",
    "maestro_expectations",
  );
}

// Gêmeo do Salus/Pulso (Fase 2c). O client precisa ter `db: { schema: "salus" }`
// para que a atividade de onboarding seja lida de salus.activity_submissions.
// deno-lint-ignore no-explicit-any
export async function fetchSalusBusinessProfile<T = Record<string, unknown>>(
  userClient: any,
  userId: string,
  _select = "*",
): Promise<T | null> {
  return await fetchBusinessProfileShape<T>(
    userClient,
    userId,
    "onboarding-salus",
    "salus_expectations",
  );
}

// Gêmeo do Atlas (Fase 2c). O client precisa ter `db: { schema: "atlas" }`
// para que a atividade de onboarding seja lida de atlas.activity_submissions.
// deno-lint-ignore no-explicit-any
export async function fetchAtlasBusinessProfile<T = Record<string, unknown>>(
  userClient: any,
  userId: string,
  _select = "*",
): Promise<T | null> {
  return await fetchBusinessProfileShape<T>(
    userClient,
    userId,
    "onboarding-atlas",
    "atlas_expectations",
  );
}

// Parse a `ticket_medio` profile value into a positive number. Frontend
// historically stored this as both strings like "R$ 4.800" and raw numbers,
// so we normalize here.
export function parseTicketMedio(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw !== "string") return null;
  const match = raw.match(/\d[\d.,]*/);
  if (!match) return null;
  const normalized = match[0].replace(/\./g, "").replace(",", ".");
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : null;
}
