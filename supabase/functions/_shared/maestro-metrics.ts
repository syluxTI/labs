// Maestro › Métricas: o que é comum às duas edge functions (oauth e sync).
//
// - Catálogo das plataformas (escopos, nomes).
// - Descoberta de contas/propriedades depois do OAuth.
// - Renovação de token.
// - Leitura dos relatórios de cada plataforma, normalizados para o formato
//   `MetricSnapshot` de src/lib/maestro/metricas.ts (espelhado aqui).

export type Provider = "meta" | "google_ads" | "ga4";

export const META_GRAPH = "v26.0";
const GOOGLE_ADS_VERSION = "v18";

export const PROVIDERS: Record<Provider, { label: string; accountNoun: string; googleScope?: string }> = {
  meta: { label: "Meta Business", accountNoun: "conta de anúncios" },
  google_ads: {
    label: "Google Ads",
    accountNoun: "conta do Google Ads",
    googleScope: "https://www.googleapis.com/auth/adwords https://www.googleapis.com/auth/userinfo.email",
  },
  ga4: {
    label: "Google Analytics (GA4)",
    accountNoun: "propriedade do GA4",
    googleScope: "https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/userinfo.email",
  },
};

export function isProvider(v: unknown): v is Provider {
  return v === "meta" || v === "google_ads" || v === "ga4";
}

export interface AccountOption {
  id: string;
  name: string;
  currency?: string;
  extra?: string;
}

// ─── Formato do snapshot (igual ao do front) ────────────────────────────

export interface MetricTotals {
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  leads: number | null;
  purchases: number | null;
  revenue: number | null;
  sessions: number | null;
  users: number | null;
  engagementRate: number | null;
  reach: number | null;
  linkClicks?: number | null;
  landingPageViews?: number | null;
  conversations?: number | null;
}
export interface CampaignMetrics {
  id: string;
  name: string;
  objective: string | null;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  purchases: number;
  revenue: number | null;
}
export interface PlatformMetrics {
  platform: string;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  purchases: number;
}
export interface DailyPoint {
  date: string;
  spend: number | null;
  clicks: number | null;
  leads: number | null;
  sessions: number | null;
}
export interface MetricSnapshot {
  provider: Provider;
  accountId: string;
  accountName: string;
  currency: string;
  period: { start: string; end: string; days: number };
  totals: MetricTotals;
  previous: MetricTotals | null;
  daily: DailyPoint[];
  breakdown: { kind: "campanhas" | "canais"; items: Array<{ label: string; value: number }> };
  campaigns?: CampaignMetrics[];
  platforms?: PlatformMetrics[];
  fetchedAt: string;
}

const EMPTY: MetricTotals = {
  spend: null, impressions: null, clicks: null, leads: null, purchases: null,
  revenue: null, sessions: null, users: null, engagementRate: null, reach: null,
};

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** [início, fim] de hoje-`days` até ontem, e o período anterior de mesmo tamanho. */
export function periods(days: number): { cur: [string, string]; prev: [string, string] } {
  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const prevEnd = new Date(start);
  prevEnd.setUTCDate(prevEnd.getUTCDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setUTCDate(prevStart.getUTCDate() - (days - 1));
  return { cur: [ymd(start), ymd(end)], prev: [ymd(prevStart), ymd(prevEnd)] };
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

// ─── Descoberta de contas ───────────────────────────────────────────────

export async function discoverAccounts(provider: Provider, accessToken: string): Promise<AccountOption[]> {
  if (provider === "meta") {
    const r = await fetch(
      `https://graph.facebook.com/${META_GRAPH}/me/adaccounts?` +
        new URLSearchParams({
          fields: "id,name,account_status,currency,business{name}",
          limit: "100",
          access_token: accessToken,
        }),
    );
    if (!r.ok) throw new Error(`meta adaccounts: ${await r.text()}`);
    const j = (await r.json()) as { data?: Array<{ id: string; name: string; currency?: string; business?: { name?: string } }> };
    return (j.data ?? []).map((a) => ({ id: a.id, name: a.name, currency: a.currency, extra: a.business?.name }));
  }
  if (provider === "ga4") {
    const r = await fetch("https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!r.ok) throw new Error(`ga4 accountSummaries: ${await r.text()}`);
    const j = (await r.json()) as {
      accountSummaries?: Array<{ displayName?: string; propertySummaries?: Array<{ property: string; displayName: string }> }>;
    };
    const out: AccountOption[] = [];
    for (const acc of j.accountSummaries ?? []) {
      for (const p of acc.propertySummaries ?? []) {
        out.push({ id: p.property.replace("properties/", ""), name: p.displayName, extra: acc.displayName });
      }
    }
    return out;
  }
  // google_ads
  const devToken = Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN");
  if (!devToken) throw new Error("GOOGLE_ADS_DEVELOPER_TOKEN não configurado");
  const r = await fetch(`https://googleads.googleapis.com/${GOOGLE_ADS_VERSION}/customers:listAccessibleCustomers`, {
    headers: { Authorization: `Bearer ${accessToken}`, "developer-token": devToken },
  });
  if (!r.ok) throw new Error(`google ads listAccessibleCustomers: ${await r.text()}`);
  const j = (await r.json()) as { resourceNames?: string[] };
  const ids = (j.resourceNames ?? []).map((n) => n.replace("customers/", ""));
  // Nome e moeda de cada conta (uma consulta por conta; normalmente são poucas).
  const out: AccountOption[] = [];
  for (const id of ids.slice(0, 25)) {
    try {
      const rows = await gaqlSearch(accessToken, devToken, id, null,
        "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager FROM customer LIMIT 1");
      const c = rows[0]?.customer as { descriptiveName?: string; currencyCode?: string; manager?: boolean } | undefined;
      if (c?.manager) continue; // MCC não tem métricas próprias
      out.push({ id, name: c?.descriptiveName ?? `Conta ${id}`, currency: c?.currencyCode });
    } catch {
      out.push({ id, name: `Conta ${id}` });
    }
  }
  return out;
}

// ─── Tokens ─────────────────────────────────────────────────────────────

export async function refreshGoogleToken(refreshToken: string): Promise<{ access_token: string; expires_at: string }> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: Deno.env.get("METRICS_GOOGLE_CLIENT_ID")!,
      client_secret: Deno.env.get("METRICS_GOOGLE_CLIENT_SECRET")!,
      grant_type: "refresh_token",
    }),
  });
  if (!r.ok) throw new Error(`google refresh: ${await r.text()}`);
  const j = (await r.json()) as { access_token: string; expires_in?: number };
  return { access_token: j.access_token, expires_at: new Date(Date.now() + (j.expires_in ?? 3600) * 1000).toISOString() };
}

export const META_REFRESH_WINDOW_MS = 10 * 24 * 3600 * 1000;

export async function refreshMetaToken(currentToken: string): Promise<{ access_token: string; expires_at: string }> {
  const appId = Deno.env.get("META_APP_ID");
  const secret = Deno.env.get("META_APP_SECRET");
  if (!appId || !secret) throw new Error("META_APP_ID/META_APP_SECRET não configurados");
  const r = await fetch(
    `https://graph.facebook.com/${META_GRAPH}/oauth/access_token?` +
      new URLSearchParams({
        grant_type: "fb_exchange_token",
        client_id: appId,
        client_secret: secret,
        fb_exchange_token: currentToken,
      }),
  );
  if (!r.ok) throw new Error(`meta refresh: ${await r.text()}`);
  const j = (await r.json()) as { access_token: string; expires_in?: number };
  const ttl = j.expires_in && j.expires_in > 0 ? j.expires_in * 1000 : 60 * 24 * 3600 * 1000;
  return { access_token: j.access_token, expires_at: new Date(Date.now() + ttl).toISOString() };
}

// ─── Leitura: Meta ──────────────────────────────────────────────────────

const META_LEAD_ACTIONS = new Set([
  "lead",
  "onsite_conversion.lead_grouped",
  "offsite_conversion.fb_pixel_lead",
  "onsite_conversion.messaging_conversation_started_7d",
  "onsite_conversion.messaging_first_reply",
  "contact",
  "offsite_conversion.fb_pixel_contact",
]);
const META_PURCHASE_ACTIONS = new Set(["purchase", "offsite_conversion.fb_pixel_purchase", "onsite_conversion.purchase"]);
const META_CONVERSATION_ACTIONS = new Set([
  "onsite_conversion.messaging_conversation_started_7d",
  "onsite_conversion.messaging_first_reply",
]);
const META_LPV_ACTIONS = new Set(["landing_page_view", "omni_landing_page_view"]);

const META_OBJECTIVE_LABELS: Record<string, string> = {
  OUTCOME_LEADS: "Leads",
  OUTCOME_SALES: "Vendas",
  OUTCOME_TRAFFIC: "Trafego",
  OUTCOME_ENGAGEMENT: "Engajamento",
  OUTCOME_AWARENESS: "Reconhecimento",
  OUTCOME_APP_PROMOTION: "App",
  LEAD_GENERATION: "Leads",
  CONVERSIONS: "Conversoes",
  LINK_CLICKS: "Trafego",
  MESSAGES: "Mensagens",
  REACH: "Alcance",
  BRAND_AWARENESS: "Reconhecimento",
  POST_ENGAGEMENT: "Engajamento",
  VIDEO_VIEWS: "Video",
};

const META_PLATFORM_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  audience_network: "Audience Network",
  messenger: "Messenger",
  threads: "Threads",
  whatsapp: "WhatsApp",
};

type MetaInsight = {
  date_start?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  inline_link_clicks?: string;
  reach?: string;
  campaign_id?: string;
  campaign_name?: string;
  objective?: string;
  publisher_platform?: string;
  actions?: Array<{ action_type: string; value: string }>;
  action_values?: Array<{ action_type: string; value: string }>;
};

function metaTotals(rows: MetaInsight[]): MetricTotals {
  if (rows.length === 0) return { ...EMPTY };
  let spend = 0, impressions = 0, clicks = 0, leads = 0, purchases = 0, revenue = 0, reach = 0;
  let linkClicks = 0, landingPageViews = 0, conversations = 0;
  for (const r of rows) {
    spend += num(r.spend) ?? 0;
    impressions += num(r.impressions) ?? 0;
    clicks += num(r.clicks) ?? 0;
    linkClicks += num(r.inline_link_clicks) ?? 0;
    reach += num(r.reach) ?? 0;
    for (const a of r.actions ?? []) {
      if (META_LEAD_ACTIONS.has(a.action_type)) leads += num(a.value) ?? 0;
      if (META_PURCHASE_ACTIONS.has(a.action_type)) purchases += num(a.value) ?? 0;
      if (META_CONVERSATION_ACTIONS.has(a.action_type)) conversations += num(a.value) ?? 0;
      if (META_LPV_ACTIONS.has(a.action_type)) landingPageViews += num(a.value) ?? 0;
    }
    for (const a of r.action_values ?? []) {
      if (META_PURCHASE_ACTIONS.has(a.action_type)) revenue += num(a.value) ?? 0;
    }
  }
  return {
    spend, impressions, clicks, leads, purchases,
    revenue: revenue || null, sessions: null, users: null, engagementRate: null, reach: reach || null,
    linkClicks: linkClicks || null,
    landingPageViews: landingPageViews || null,
    conversations: conversations || null,
  };
}

async function metaInsights(accessToken: string, accountId: string, range: [string, string], extra: Record<string, string>): Promise<MetaInsight[]> {
  const params = new URLSearchParams({
    fields: "spend,impressions,clicks,inline_link_clicks,reach,actions,action_values,date_start,campaign_id,campaign_name,objective",
    time_range: JSON.stringify({ since: range[0], until: range[1] }),
    limit: "500",
    access_token: accessToken,
    ...extra,
  });
  const r = await fetch(`https://graph.facebook.com/${META_GRAPH}/${accountId}/insights?${params}`);
  if (!r.ok) throw new Error(`meta insights: ${await r.text()}`);
  const j = (await r.json()) as { data?: MetaInsight[] };
  return j.data ?? [];
}

export function metaCampaigns(rows: MetaInsight[]): CampaignMetrics[] {
  return rows
    .map((r) => {
      const t = metaTotals([r]);
      return {
        id: r.campaign_id ?? r.campaign_name ?? "",
        name: r.campaign_name ?? "Campanha",
        objective: r.objective ? META_OBJECTIVE_LABELS[r.objective] ?? r.objective : null,
        spend: t.spend ?? 0,
        impressions: t.impressions ?? 0,
        clicks: t.clicks ?? 0,
        leads: t.leads ?? 0,
        purchases: t.purchases ?? 0,
        revenue: t.revenue,
      };
    })
    .filter((c) => c.spend > 0 || c.leads > 0 || c.purchases > 0)
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 12);
}

export function metaPlatforms(rows: MetaInsight[]): PlatformMetrics[] {
  const acc = new Map<string, PlatformMetrics>();
  for (const r of rows) {
    const key = r.publisher_platform ?? "outros";
    const t = metaTotals([r]);
    const cur = acc.get(key) ?? { platform: META_PLATFORM_LABELS[key] ?? key, spend: 0, impressions: 0, clicks: 0, leads: 0, purchases: 0 };
    cur.spend += t.spend ?? 0;
    cur.impressions += t.impressions ?? 0;
    cur.clicks += t.clicks ?? 0;
    cur.leads += t.leads ?? 0;
    cur.purchases += t.purchases ?? 0;
    acc.set(key, cur);
  }
  return [...acc.values()].filter((p) => p.spend > 0).sort((a, b) => b.spend - a.spend);
}

async function readMeta(accessToken: string, account: AccountOption, days: number): Promise<MetricSnapshot> {
  const { cur, prev } = periods(days);
  const [daily, previous, byCampaign, byPlatform] = await Promise.all([
    metaInsights(accessToken, account.id, cur, { time_increment: "1" }),
    metaInsights(accessToken, account.id, prev, {}),
    metaInsights(accessToken, account.id, cur, { level: "campaign" }),
    metaInsights(accessToken, account.id, cur, { breakdowns: "publisher_platform" }).catch(() => [] as MetaInsight[]),
  ]);
  const totals = metaTotals(daily);
  const campaigns = metaCampaigns(byCampaign);
  return {
    provider: "meta",
    accountId: account.id,
    accountName: account.name,
    currency: account.currency ?? "BRL",
    period: { start: cur[0], end: cur[1], days },
    totals,
    previous: metaTotals(previous),
    daily: daily
      .map((r) => {
        const t = metaTotals([r]);
        return { date: r.date_start ?? "", spend: t.spend, clicks: t.clicks, leads: t.leads, sessions: null };
      })
      .sort((a, b) => a.date.localeCompare(b.date)),
    breakdown: {
      kind: "campanhas",
      items: campaigns.slice(0, 8).map((c) => ({ label: c.name, value: c.spend })),
    },
    campaigns,
    platforms: metaPlatforms(byPlatform),
    fetchedAt: new Date().toISOString(),
  };
}

// ─── Leitura: Google Ads ────────────────────────────────────────────────

async function gaqlSearch(
  accessToken: string,
  devToken: string,
  customerId: string,
  loginCustomerId: string | null,
  query: string,
): Promise<Array<Record<string, unknown>>> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "developer-token": devToken,
    "Content-Type": "application/json",
  };
  if (loginCustomerId) headers["login-customer-id"] = loginCustomerId;
  const r = await fetch(`https://googleads.googleapis.com/${GOOGLE_ADS_VERSION}/customers/${customerId}/googleAds:search`, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, pageSize: 10000 }),
  });
  if (!r.ok) throw new Error(`google ads search: ${await r.text()}`);
  const j = (await r.json()) as { results?: Array<Record<string, unknown>> };
  return j.results ?? [];
}

type AdsRow = { segments?: { date?: string }; campaign?: { name?: string }; metrics?: Record<string, unknown> };

function adsTotals(rows: AdsRow[]): MetricTotals {
  if (rows.length === 0) return { ...EMPTY };
  let spend = 0, impressions = 0, clicks = 0, leads = 0, revenue = 0;
  for (const r of rows) {
    const m = r.metrics ?? {};
    spend += (num(m.costMicros) ?? 0) / 1_000_000;
    impressions += num(m.impressions) ?? 0;
    clicks += num(m.clicks) ?? 0;
    leads += num(m.conversions) ?? 0;
    revenue += num(m.conversionsValue) ?? 0;
  }
  return { spend, impressions, clicks, leads, purchases: null, revenue: revenue || null, sessions: null, users: null, engagementRate: null, reach: null };
}

async function readGoogleAds(accessToken: string, account: AccountOption, days: number): Promise<MetricSnapshot> {
  const devToken = Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN");
  if (!devToken) throw new Error("GOOGLE_ADS_DEVELOPER_TOKEN não configurado");
  const { cur, prev } = periods(days);
  const fields = "metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value";
  const [daily, previous, byCampaign] = await Promise.all([
    gaqlSearch(accessToken, devToken, account.id, null,
      `SELECT segments.date, ${fields} FROM customer WHERE segments.date BETWEEN '${cur[0]}' AND '${cur[1]}' ORDER BY segments.date`),
    gaqlSearch(accessToken, devToken, account.id, null,
      `SELECT ${fields} FROM customer WHERE segments.date BETWEEN '${prev[0]}' AND '${prev[1]}'`),
    gaqlSearch(accessToken, devToken, account.id, null,
      `SELECT campaign.name, metrics.cost_micros FROM campaign WHERE segments.date BETWEEN '${cur[0]}' AND '${cur[1]}' AND metrics.cost_micros > 0 ORDER BY metrics.cost_micros DESC LIMIT 8`),
  ]) as [AdsRow[], AdsRow[], AdsRow[]];
  return {
    provider: "google_ads",
    accountId: account.id,
    accountName: account.name,
    currency: account.currency ?? "BRL",
    period: { start: cur[0], end: cur[1], days },
    totals: adsTotals(daily),
    previous: adsTotals(previous),
    daily: daily.map((r) => {
      const t = adsTotals([r]);
      return { date: r.segments?.date ?? "", spend: t.spend, clicks: t.clicks, leads: t.leads, sessions: null };
    }),
    breakdown: {
      kind: "campanhas",
      items: byCampaign.map((r) => ({ label: r.campaign?.name ?? "Campanha", value: (num(r.metrics?.costMicros) ?? 0) / 1_000_000 })),
    },
    fetchedAt: new Date().toISOString(),
  };
}

// ─── Leitura: GA4 ───────────────────────────────────────────────────────

type Ga4Report = {
  rows?: Array<{ dimensionValues?: Array<{ value: string }>; metricValues?: Array<{ value: string }> }>;
};

async function ga4Report(accessToken: string, propertyId: string, body: Record<string, unknown>): Promise<Ga4Report> {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`ga4 runReport: ${await r.text()}`);
  return (await r.json()) as Ga4Report;
}

const GA4_METRICS = ["sessions", "totalUsers", "keyEvents", "engagementRate", "purchaseRevenue"].map((name) => ({ name }));

function ga4Totals(rep: Ga4Report): MetricTotals {
  const rows = rep.rows ?? [];
  if (rows.length === 0) return { ...EMPTY };
  let sessions = 0, users = 0, leads = 0, revenue = 0, engW = 0;
  for (const r of rows) {
    const v = (i: number) => num(r.metricValues?.[i]?.value) ?? 0;
    sessions += v(0);
    users += v(1);
    leads += v(2);
    engW += v(3) * v(0);
    revenue += v(4);
  }
  return {
    spend: null, impressions: null, clicks: null, leads, purchases: null,
    revenue: revenue || null, sessions, users, engagementRate: sessions > 0 ? engW / sessions : null, reach: null,
  };
}

async function readGa4(accessToken: string, account: AccountOption, days: number): Promise<MetricSnapshot> {
  const { cur, prev } = periods(days);
  const [daily, previous, byChannel] = await Promise.all([
    ga4Report(accessToken, account.id, {
      dateRanges: [{ startDate: cur[0], endDate: cur[1] }],
      dimensions: [{ name: "date" }],
      metrics: GA4_METRICS,
      orderBys: [{ dimension: { dimensionName: "date" } }],
      limit: 400,
    }),
    ga4Report(accessToken, account.id, { dateRanges: [{ startDate: prev[0], endDate: prev[1] }], metrics: GA4_METRICS }),
    ga4Report(accessToken, account.id, {
      dateRanges: [{ startDate: cur[0], endDate: cur[1] }],
      dimensions: [{ name: "sessionDefaultChannelGroup" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 8,
    }),
  ]);
  return {
    provider: "ga4",
    accountId: account.id,
    accountName: account.name,
    currency: "BRL",
    period: { start: cur[0], end: cur[1], days },
    totals: ga4Totals(daily),
    previous: ga4Totals(previous),
    daily: (daily.rows ?? []).map((r) => {
      const t = ga4Totals({ rows: [r] });
      const d = r.dimensionValues?.[0]?.value ?? "";
      return { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, spend: null, clicks: null, leads: t.leads, sessions: t.sessions };
    }),
    breakdown: {
      kind: "canais",
      items: (byChannel.rows ?? []).map((r) => ({ label: r.dimensionValues?.[0]?.value ?? "Canal", value: num(r.metricValues?.[0]?.value) ?? 0 })),
    },
    fetchedAt: new Date().toISOString(),
  };
}

export function readSnapshot(provider: Provider, accessToken: string, account: AccountOption, days: number): Promise<MetricSnapshot> {
  if (provider === "meta") return readMeta(accessToken, account, days);
  if (provider === "google_ads") return readGoogleAds(accessToken, account, days);
  return readGa4(accessToken, account, days);
}
