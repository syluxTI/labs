import type { MetricSnapshot, MetricTotals, Provider } from "./maestro-metrics.ts";
import { PROVIDERS } from "./maestro-metrics.ts";

export const METRICS_STALE_DAYS = 45;

type MetricsDb = { from: (table: string) => any };

export const METRICS_PROMPT_RULE = `METRICAS REAIS DAS PLATAFORMAS (quando presentes no payload):
O payload pode trazer uma secao "Metricas reais das plataformas conectadas" com numeros lidos direto do Meta Business, Google Ads ou Google Analytics da empresa (investimento, trafego, leads, compras, receita atribuida, campanhas). Para esses dados:
- Trate-os como a fonte mais confiavel de volume, custo e retorno. Quando divergirem do que o aluno declarou nas atividades, use o numero real, cite a diferenca com franqueza e explique a provavel causa (organico e indicacao diluidos no declarado, campanha que caiu, lead que nao chega ao CRM).
- Calcule e cite indicadores derivados (CPL, CAC real, retorno por real investido, LTV:CAC real) combinando o real com o que o aluno declarou (conversao lead para venda, ticket medio, LTV).
- Use as campanhas e plataformas listadas para recomendar onde cortar, manter ou escalar investimento. Nomeie a campanha quando o dado permitir.
- Se a secao disser que o dado esta desatualizado, diga isso e recomende sincronizar antes de decidir.
- Se a secao nao existir, nao invente numeros de plataforma: trabalhe so com o declarado.`;

type ConnectionRow = {
  id: string;
  provider: Provider;
  company_id: string | null;
  account_name: string | null;
  status: string;
  last_sync_at: string | null;
};

type SnapshotRow = {
  connection_id: string;
  data: MetricSnapshot;
  fetched_at: string;
};

export interface MetricsContext {
  text: string;
  snapshots: MetricSnapshot[];
  hasData: boolean;
}

export const EMPTY_METRICS_CONTEXT: MetricsContext = {
  text: "(nenhuma plataforma de midia conectada)",
  snapshots: [],
  hasData: false,
};

const brl = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return "sem dado";
  return `R$ ${v.toLocaleString("pt-BR", { maximumFractionDigits: v >= 100 ? 0 : 2 })}`;
};
const int = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return "sem dado";
  return Math.round(v).toLocaleString("pt-BR");
};
const pct = (v: number | null): string => {
  if (v === null || !Number.isFinite(v)) return "sem dado";
  const n = v * 100;
  return `${Math.abs(n) >= 10 ? n.toFixed(0) : n.toFixed(1)}%`;
};
const signed = (v: number | null): string => {
  if (v === null || !Number.isFinite(v)) return "";
  const s = pct(Math.abs(v));
  return v > 0 ? `+${s}` : v < 0 ? `-${s}` : s;
};
const ratio = (a: number | null | undefined, b: number | null | undefined): number | null => {
  if (a === null || a === undefined || b === null || b === undefined || b <= 0) return null;
  return a / b;
};
const delta = (now: number | null | undefined, before: number | null | undefined): number | null => {
  if (now === null || now === undefined || before === null || before === undefined || before === 0) return null;
  return (now - before) / Math.abs(before);
};
const dateBR = (iso: string): string => {
  const d = iso.slice(0, 10);
  return d.length === 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : iso;
};

function derived(t: MetricTotals) {
  return {
    cpl: ratio(t.spend, t.leads),
    cpc: ratio(t.spend, t.clicks),
    ctr: ratio(t.clicks, t.impressions),
    roas: ratio(t.revenue, t.spend),
    cpa: ratio(t.spend, t.purchases),
  };
}

export function daysSince(iso: string, now: Date = new Date()): number {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.floor((now.getTime() - t) / 86_400_000);
}

export function describeSnapshot(s: MetricSnapshot, now: Date = new Date()): string {
  const label = PROVIDERS[s.provider]?.label ?? s.provider;
  const t = s.totals;
  const d = derived(t);
  const days = s.period.days || 30;
  const age = daysSince(s.fetchedAt, now);
  const lines: string[] = [];

  lines.push(
    `### ${label}, conta "${s.accountName}", ${dateBR(s.period.start)} a ${dateBR(s.period.end)} (${days} dias), importado em ${dateBR(s.fetchedAt)}` +
      (age > METRICS_STALE_DAYS ? ` (DESATUALIZADO: importado ha ${age} dias)` : ""),
  );

  if (s.provider === "ga4") {
    lines.push(
      `Trafego: ${int(t.sessions)} sessoes, ${int(t.users)} usuarios, taxa de engajamento ${pct(t.engagementRate)}, ${int(t.leads)} eventos-chave` +
        (t.revenue ? `, receita de compras ${brl(t.revenue)}` : ""),
    );
  } else {
    const parts = [
      `investimento ${brl(t.spend)}`,
      `impressoes ${int(t.impressions)}`,
      `cliques ${int(t.clicks)} (CTR ${pct(d.ctr)}, CPC ${brl(d.cpc)})`,
    ];
    if (t.linkClicks) parts.push(`cliques no link ${int(t.linkClicks)}`);
    if (t.landingPageViews) parts.push(`visitas a pagina ${int(t.landingPageViews)}`);
    if (t.reach) parts.push(`alcance ${int(t.reach)}`);
    lines.push(`Trafego e investimento: ${parts.join("; ")}`);

    const leadParts = [`leads ${int(t.leads)} (CPL ${brl(d.cpl)})`];
    if (t.conversations) leadParts.push(`conversas iniciadas ${int(t.conversations)}`);
    lines.push(`Leads: ${leadParts.join("; ")}`);

    if ((t.purchases ?? 0) > 0 || (t.revenue ?? 0) > 0) {
      lines.push(
        `Clientes e retorno: ${int(t.purchases)} compras (custo por compra ${brl(d.cpa)}), receita atribuida ${brl(t.revenue)}, ROAS ${d.roas === null ? "sem dado" : d.roas.toFixed(2)}`,
      );
    } else {
      lines.push("Clientes e retorno: a plataforma nao registrou compras nem receita no periodo (sem pixel de compra ou funil fecha fora da plataforma)");
    }

    if (days !== 30 && t.spend !== null) {
      lines.push(`Projecao para 30 dias: investimento ${brl((t.spend / days) * 30)}, leads ${int(((t.leads ?? 0) / days) * 30)}`);
    }
  }

  if (s.previous) {
    const p = s.previous;
    const pd = derived(p);
    const prevParts: string[] = [];
    if (s.provider === "ga4") {
      prevParts.push(`sessoes ${int(p.sessions)} (${signed(delta(t.sessions, p.sessions)) || "sem base"})`);
      prevParts.push(`eventos-chave ${int(p.leads)} (${signed(delta(t.leads, p.leads)) || "sem base"})`);
    } else {
      prevParts.push(`investimento ${brl(p.spend)} (${signed(delta(t.spend, p.spend)) || "sem base"})`);
      prevParts.push(`leads ${int(p.leads)} (${signed(delta(t.leads, p.leads)) || "sem base"})`);
      prevParts.push(`CPL ${brl(pd.cpl)} (${signed(delta(d.cpl, pd.cpl)) || "sem base"})`);
      if (p.purchases) prevParts.push(`compras ${int(p.purchases)} (${signed(delta(t.purchases, p.purchases)) || "sem base"})`);
    }
    lines.push(`Periodo anterior de ${days} dias: ${prevParts.join("; ")}`);
  }

  if (s.campaigns && s.campaigns.length > 0) {
    lines.push(`Campanhas (${s.campaigns.length}, por investimento):`);
    for (const c of s.campaigns) {
      const cpl = ratio(c.spend, c.leads);
      const bits = [
        `${brl(c.spend)}`,
        `${int(c.leads)} leads${cpl !== null ? ` (CPL ${brl(cpl)})` : ""}`,
      ];
      if (c.purchases > 0) bits.push(`${int(c.purchases)} compras`);
      if (c.revenue) bits.push(`receita ${brl(c.revenue)}`);
      lines.push(`- ${c.name}${c.objective ? ` [${c.objective}]` : ""}: ${bits.join(", ")}`);
    }
  } else if (s.breakdown.items.length > 0) {
    const kind = s.breakdown.kind === "campanhas" ? "Campanhas por investimento" : "Canais por sessoes";
    lines.push(`${kind}: ${s.breakdown.items.map((i) => `${i.label} ${s.breakdown.kind === "campanhas" ? brl(i.value) : int(i.value)}`).join("; ")}`);
  }

  if (s.platforms && s.platforms.length > 0) {
    const total = s.platforms.reduce((acc, p) => acc + p.spend, 0) || 1;
    lines.push(
      `Plataformas: ${s.platforms
        .map((p) => `${p.platform} ${brl(p.spend)} (${Math.round((p.spend / total) * 100)}%, ${int(p.leads)} leads)`)
        .join("; ")}`,
    );
  }

  return lines.join("\n");
}

export function buildMetricsContext(snapshots: MetricSnapshot[], now: Date = new Date()): MetricsContext {
  if (snapshots.length === 0) return EMPTY_METRICS_CONTEXT;
  const ordered = [...snapshots].sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt));
  return {
    text: ordered.map((s) => describeSnapshot(s, now)).join("\n\n"),
    snapshots: ordered,
    hasData: true,
  };
}

export async function fetchMetricsContext(client: MetricsDb, workspaceIds: string[], companyId: string | null): Promise<MetricsContext> {
  try {
    const { data: conns, error } = await client
      .from("metric_connections")
      .select("id, provider, company_id, account_name, status, last_sync_at")
      .in("user_id", workspaceIds)
      .eq("status", "connected")
      .not("last_sync_at", "is", null);
    if (error || !conns || conns.length === 0) return EMPTY_METRICS_CONTEXT;

    const rows = conns as ConnectionRow[];
    const scoped = companyId ? rows.filter((c) => c.company_id === null || c.company_id === companyId) : rows;
    if (scoped.length === 0) return EMPTY_METRICS_CONTEXT;

    const { data: snaps } = await client
      .from("metric_snapshots")
      .select("connection_id, data, fetched_at")
      .in("connection_id", scoped.map((c) => c.id))
      .order("fetched_at", { ascending: false })
      .limit(scoped.length * 4);

    const latestByProvider = new Map<Provider, MetricSnapshot>();
    const seenConn = new Set<string>();
    for (const row of (snaps ?? []) as SnapshotRow[]) {
      if (seenConn.has(row.connection_id)) continue;
      seenConn.add(row.connection_id);
      const snap = row.data;
      if (!snap || typeof snap !== "object" || !snap.provider) continue;
      if (!latestByProvider.has(snap.provider)) latestByProvider.set(snap.provider, { ...snap, fetchedAt: snap.fetchedAt ?? row.fetched_at });
    }
    return buildMetricsContext([...latestByProvider.values()]);
  } catch {
    return EMPTY_METRICS_CONTEXT;
  }
}
