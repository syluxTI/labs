import { describe, expect, it } from "vitest";
// Concessão de programa: o que "comprar o IRON" ou "assinar o contrato
// Vanguard" significa em acesso. Mora em supabase/functions, mas não depende de
// nada do Deno — então roda no vitest, que é o que o CI de fato executa.
import {
  applyProductGrants,
  loadBundleGrants,
  loadOfferGrants,
} from "../../supabase/functions/_shared/product-grants.ts";

// ── Client falso ────────────────────────────────────────────────────────────
// Grava o que foi escrito e responde as leituras a partir da configuração. É o
// suficiente porque o que importa aqui é a SEQUÊNCIA de escritas: quais
// entitlements, quais papéis, e se a coorte do Maestro foi tocada.

interface FakeWrite {
  table: string;
  op: "insert" | "upsert";
  payload: Record<string, unknown>;
}

interface FakeConfig {
  /** bundle_id → linhas de product_bundle_items, já na ordem de sort_order. */
  bundleItems?: Record<string, Array<{ product: string; plan_id: string }>>;
  /** Produtos em que o usuário JÁ tem papel (não deve ser recriado/rebaixado). */
  existingRoles?: string[];
  /** true = usuário está em maestro.event_enrollments (coorte de evento). */
  enrolledInEvent?: boolean;
  /** "schema.table" cuja próxima operação devolve erro. */
  failOn?: string;
}

function makeAdmin(cfg: FakeConfig = {}) {
  const writes: FakeWrite[] = [];

  function build(schema: string, table: string) {
    const key = `${schema}.${table}`;
    const filters: Record<string, unknown> = {};

    const fail = () => cfg.failOn === key;

    const read = () => {
      if (fail()) return Promise.resolve({ data: null, error: { message: "boom" } });

      if (key === "shared.product_bundle_items") {
        const items = cfg.bundleItems?.[String(filters.bundle_id)] ?? [];
        return Promise.resolve({ data: items, error: null });
      }
      if (key === "shared.user_roles_v2") {
        const has = (cfg.existingRoles ?? []).includes(String(filters.product));
        return Promise.resolve({ data: has ? { role: "client" } : null, error: null });
      }
      if (key === "maestro.event_enrollments") {
        return Promise.resolve({
          data: cfg.enrolledInEvent ? { user_id: filters.user_id } : null,
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    };

    const write = (op: "insert" | "upsert", payload: Record<string, unknown>) => {
      if (fail()) return Promise.resolve({ data: null, error: { message: "boom" } });
      writes.push({ table: key, op, payload });
      return Promise.resolve({ data: null, error: null });
    };

    const api = {
      select: () => api,
      limit: () => api,
      order: () => read(),
      maybeSingle: () => read(),
      eq: (col: string, val: unknown) => {
        filters[col] = val;
        return api;
      },
      insert: (payload: Record<string, unknown>) => write("insert", payload),
      upsert: (payload: Record<string, unknown>) => write("upsert", payload),
    };
    return api;
  }

  const admin = {
    schema: (schema: string) => ({ from: (table: string) => build(schema, table) }),
  };
  return { admin, writes };
}

const IRON = {
  iron: [
    { product: "core", plan_id: "core:standard" },
    { product: "match", plan_id: "match:standard" },
    { product: "maestro", plan_id: "maestro:pro" },
  ],
  vanguard: [
    { product: "vanguard", plan_id: "vanguard:standard" },
    { product: "match", plan_id: "match:standard" },
  ],
};

const USER = "11111111-1111-4111-8111-111111111111";
const COMPANY = "22222222-2222-4222-8222-222222222222";

const entitlements = (writes: FakeWrite[]) =>
  writes.filter((w) => w.table === "shared.company_entitlements").map((w) => w.payload);

const roles = (writes: FakeWrite[]) =>
  writes.filter((w) => w.table === "shared.user_roles_v2").map((w) => w.payload);

// ── loadBundleGrants ────────────────────────────────────────────────────────

describe("loadBundleGrants", () => {
  it("devolve os produtos do programa, na ordem cadastrada", async () => {
    const { admin } = makeAdmin({ bundleItems: IRON });

    expect(await loadBundleGrants(admin, "iron")).toEqual([
      { product: "core", planId: "core:standard" },
      { product: "match", planId: "match:standard" },
      { product: "maestro", planId: "maestro:pro" },
    ]);
  });

  it("programa desconhecido devolve lista vazia — nunca um fallback adivinhado", async () => {
    const { admin } = makeAdmin({ bundleItems: IRON });

    expect(await loadBundleGrants(admin, "programa-que-nao-existe")).toEqual([]);
    expect(await loadBundleGrants(admin, "")).toEqual([]);
  });

  it("erro de consulta vira lista vazia, não uma concessão parcial", async () => {
    const { admin } = makeAdmin({ bundleItems: IRON, failOn: "shared.product_bundle_items" });

    expect(await loadBundleGrants(admin, "iron")).toEqual([]);
  });
});

// ── loadOfferGrants ─────────────────────────────────────────────────────────

describe("loadOfferGrants", () => {
  it("oferta de programa resolve o bundle inteiro", async () => {
    const { admin } = makeAdmin({ bundleItems: IRON });

    const grants = await loadOfferGrants(admin, { bundle_id: "vanguard" });
    expect(grants.map((g) => g.product)).toEqual(["vanguard", "match"]);
  });

  it("oferta de produto único vira um item só", async () => {
    const { admin } = makeAdmin();

    expect(await loadOfferGrants(admin, { product: "salus", plan_id: "salus:standard" })).toEqual([
      { product: "salus", planId: "salus:standard" },
    ]);
  });

  it("bundle_id tem precedência — a CHECK do banco impede os dois, aqui não se chuta", async () => {
    const { admin } = makeAdmin({ bundleItems: IRON });

    const grants = await loadOfferGrants(admin, {
      bundle_id: "iron",
      product: "salus",
      plan_id: "salus:standard",
    });
    expect(grants.map((g) => g.product)).toEqual(["core", "match", "maestro"]);
  });

  it("oferta sem produto e sem programa não libera nada", async () => {
    const { admin } = makeAdmin();

    expect(await loadOfferGrants(admin, {})).toEqual([]);
    expect(await loadOfferGrants(admin, { product: "salus", plan_id: null })).toEqual([]);
  });
});

// ── applyProductGrants ──────────────────────────────────────────────────────

describe("applyProductGrants", () => {
  const grantsIron = [
    { product: "core", planId: "core:standard" },
    { product: "match", planId: "match:standard" },
    { product: "maestro", planId: "maestro:pro" },
  ];

  it("escreve entitlement E papel para cada produto do programa", async () => {
    const { admin, writes } = makeAdmin();

    const err = await applyProductGrants(admin, {
      userId: USER,
      companyId: COMPANY,
      grants: grantsIron,
      expiresAt: "2027-08-25T12:00:00.000Z",
    });

    expect(err).toBeNull();
    expect(entitlements(writes)).toEqual([
      { company_id: COMPANY, product: "core", plan_id: "core:standard", status: "active", expires_at: "2027-08-25T12:00:00.000Z" },
      { company_id: COMPANY, product: "match", plan_id: "match:standard", status: "active", expires_at: "2027-08-25T12:00:00.000Z" },
      { company_id: COMPANY, product: "maestro", plan_id: "maestro:pro", status: "active", expires_at: "2027-08-25T12:00:00.000Z" },
    ]);
    expect(roles(writes).map((r) => r.product)).toEqual(["core", "match", "maestro"]);
  });

  it("não recria papel de quem já tem — e nunca rebaixa", async () => {
    const { admin, writes } = makeAdmin({ existingRoles: ["match", "maestro"] });

    await applyProductGrants(admin, { userId: USER, companyId: COMPANY, grants: grantsIron });

    expect(roles(writes).map((r) => r.product)).toEqual(["core"]);
    // O entitlement, esse sim, é reescrito para todos: é o gate de acesso.
    expect(entitlements(writes)).toHaveLength(3);
  });

  it("expiresAt omitido não escreve expires_at — preserva o prazo que já existe", async () => {
    const { admin, writes } = makeAdmin();

    await applyProductGrants(admin, {
      userId: USER,
      companyId: COMPANY,
      grants: [{ product: "match", planId: "match:standard" }],
    });

    expect(entitlements(writes)[0]).not.toHaveProperty("expires_at");
  });

  it("expiresAt null zera o prazo explicitamente", async () => {
    const { admin, writes } = makeAdmin();

    await applyProductGrants(admin, {
      userId: USER,
      companyId: COMPANY,
      grants: [{ product: "match", planId: "match:standard" }],
      expiresAt: null,
    });

    expect(entitlements(writes)[0]).toMatchObject({ expires_at: null });
  });

  it("Maestro pago marca a coorte de assinante", async () => {
    const { admin, writes } = makeAdmin();

    await applyProductGrants(admin, { userId: USER, companyId: COMPANY, grants: grantsIron });

    const cohort = writes.filter((w) => w.table === "maestro.paid_subscriptions");
    expect(cohort).toHaveLength(1);
    expect(cohort[0].payload).toMatchObject({ user_id: USER });
  });

  it("Maestro de evento NÃO marca coorte de pago — as duas são exclusivas", async () => {
    const { admin, writes } = makeAdmin();

    await applyProductGrants(admin, {
      userId: USER,
      companyId: COMPANY,
      grants: [{ product: "maestro", planId: "maestro:event" }],
    });

    expect(writes.filter((w) => w.table === "maestro.paid_subscriptions")).toHaveLength(0);
  });

  it("quem já é participante de evento mantém a coorte — o trigger XOR recusaria", async () => {
    const { admin, writes } = makeAdmin({ enrolledInEvent: true });

    const err = await applyProductGrants(admin, {
      userId: USER,
      companyId: COMPANY,
      grants: grantsIron,
    });

    expect(err).toBeNull();
    expect(writes.filter((w) => w.table === "maestro.paid_subscriptions")).toHaveLength(0);
    // O acesso, esse, foi concedido: é o entitlement que decide, não a coorte.
    expect(entitlements(writes)).toHaveLength(3);
  });

  it("programa sem produtos não escreve nada", async () => {
    const { admin, writes } = makeAdmin();

    expect(
      await applyProductGrants(admin, { userId: USER, companyId: COMPANY, grants: [] }),
    ).toBeNull();
    expect(writes).toHaveLength(0);
  });

  it("falha no meio do programa devolve erro identificando o produto", async () => {
    const { admin } = makeAdmin({ failOn: "shared.company_entitlements" });

    const err = await applyProductGrants(admin, {
      userId: USER,
      companyId: COMPANY,
      grants: grantsIron,
    });

    expect(err).toContain("entitlement core");
  });
});
