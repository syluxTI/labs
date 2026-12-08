import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildMetricsContext, describeSnapshot, EMPTY_METRICS_CONTEXT } from "./maestro-metrics-context.ts";
import type { MetricSnapshot } from "./maestro-metrics.ts";

const NOW = new Date("2026-11-11T12:00:00Z");

function meta(overrides: Partial<MetricSnapshot> = {}): MetricSnapshot {
  return {
    provider: "meta",
    accountId: "act_1",
    accountName: "MY SHOP Ads",
    currency: "BRL",
    period: { start: "2026-10-11", end: "2026-11-09", days: 30 },
    totals: {
      spend: 18000, impressions: 1_200_000, clicks: 24000, leads: 1450, purchases: 120, revenue: 33600,
      sessions: null, users: null, engagementRate: null, reach: 400_000, linkClicks: 20000, landingPageViews: 15000, conversations: 300,
    },
    previous: {
      spend: 15000, impressions: 1_000_000, clicks: 20000, leads: 1300, purchases: 100, revenue: 28000,
      sessions: null, users: null, engagementRate: null, reach: 350_000,
    },
    daily: [],
    breakdown: { kind: "campanhas", items: [{ label: "Promo Natal", value: 12000 }] },
    campaigns: [
      { id: "c1", name: "Promo Natal", objective: "Leads", spend: 12000, impressions: 800_000, clicks: 16000, leads: 1000, purchases: 90, revenue: 25200 },
      { id: "c2", name: "Remarketing", objective: "Vendas", spend: 6000, impressions: 400_000, clicks: 8000, leads: 450, purchases: 30, revenue: 8400 },
    ],
    platforms: [
      { platform: "Instagram", spend: 11000, impressions: 700_000, clicks: 15000, leads: 900, purchases: 80 },
      { platform: "Facebook", spend: 7000, impressions: 500_000, clicks: 9000, leads: 550, purchases: 40 },
    ],
    fetchedAt: "2026-11-10T08:00:00Z",
    ...overrides,
  };
}

Deno.test("describeSnapshot resume trafego, leads, clientes, retorno, campanhas e plataformas da Meta", () => {
  const text = describeSnapshot(meta(), NOW);
  assertStringIncludes(text, 'Meta Business, conta "MY SHOP Ads", 11/10/2026 a 09/11/2026 (30 dias)');
  assertStringIncludes(text, "investimento R$ 18.000");
  assertStringIncludes(text, "cliques no link 20.000");
  assertStringIncludes(text, "leads 1.450 (CPL R$ 12,41)");
  assertStringIncludes(text, "conversas iniciadas 300");
  assertStringIncludes(text, "120 compras (custo por compra R$ 150)");
  assertStringIncludes(text, "ROAS 1.87");
  assertStringIncludes(text, "Periodo anterior de 30 dias: investimento R$ 15.000 (+20%)");
  assertStringIncludes(text, "- Promo Natal [Leads]: R$ 12.000, 1.000 leads (CPL R$ 12), 90 compras, receita R$ 25.200");
  assertStringIncludes(text, "Instagram R$ 11.000 (61%, 900 leads)");
  assertEquals(text.includes("DESATUALIZADO"), false);
});

Deno.test("describeSnapshot marca snapshot antigo e projeta periodos diferentes de 30 dias", () => {
  const text = describeSnapshot(
    meta({ fetchedAt: "2026-08-01T08:00:00Z", period: { start: "2026-07-25", end: "2026-07-31", days: 7 } }),
    NOW,
  );
  assertStringIncludes(text, "DESATUALIZADO: importado ha 102 dias");
  assertStringIncludes(text, "Projecao para 30 dias: investimento R$ 77.143, leads 6.214");
});

Deno.test("describeSnapshot sem compras explica a ausencia de retorno", () => {
  const s = meta();
  s.totals.purchases = 0;
  s.totals.revenue = null;
  const text = describeSnapshot(s, NOW);
  assertStringIncludes(text, "nao registrou compras nem receita");
});

Deno.test("describeSnapshot do GA4 fala de sessoes e canais", () => {
  const text = describeSnapshot(
    {
      provider: "ga4",
      accountId: "123",
      accountName: "Site MY SHOP",
      currency: "BRL",
      period: { start: "2026-10-11", end: "2026-11-09", days: 30 },
      totals: { spend: null, impressions: null, clicks: null, leads: 80, purchases: null, revenue: null, sessions: 9000, users: 7000, engagementRate: 0.55, reach: null },
      previous: null,
      daily: [],
      breakdown: { kind: "canais", items: [{ label: "Organic Search", value: 4000 }, { label: "Paid Social", value: 3000 }] },
      fetchedAt: "2026-11-10T08:00:00Z",
    },
    NOW,
  );
  assertStringIncludes(text, "Google Analytics (GA4)");
  assertStringIncludes(text, "9.000 sessoes, 7.000 usuarios, taxa de engajamento 55%, 80 eventos-chave");
  assertStringIncludes(text, "Canais por sessoes: Organic Search 4.000; Paid Social 3.000");
});

Deno.test("buildMetricsContext ordena do mais recente e devolve vazio sem snapshots", () => {
  assertEquals(buildMetricsContext([], NOW), EMPTY_METRICS_CONTEXT);
  const ctx = buildMetricsContext([meta({ fetchedAt: "2026-11-01T00:00:00Z", accountName: "Antiga" }), meta({ accountName: "Nova" })], NOW);
  assertEquals(ctx.hasData, true);
  assertEquals(ctx.snapshots[0].accountName, "Nova");
  assertStringIncludes(ctx.text, 'conta "Nova"');
  assertStringIncludes(ctx.text, 'conta "Antiga"');
});
