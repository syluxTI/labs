// Shared scope-target plumbing for maestro-activity-* edge functions.
//
// The frontend's useActivitySubmission hook forwards the active company or
// product (whichever the activity's scope demands) under the underscored keys
// `_company_id` / `_product_id`. Edge functions read them out via
// readScopeFromBody and spread the result into the activity_submissions
// insert, so a paid Pro/Business user's submissions get tagged to the right
// company or product. User-scoped activities, single-target paid users, and
// event users all naturally pass nothing — no scope columns are written.
//
// BRL-295: o escopo "business" virou a EMPRESA canônica (shared.companies) e
// a coluna gravada é activity_submissions.company_id. `_business_id` segue
// aceito como fallback para clientes com bundle antigo em cache — nesses, o
// valor já é um company id (ids de business deixaram de existir no front).

export type ScopeFields = {
  company_id?: string;
  product_id?: string;
};

export function readScopeFromBody(body: unknown): ScopeFields {
  if (!body || typeof body !== "object") return {};
  const b = body as Record<string, unknown>;
  const out: ScopeFields = {};
  if (typeof b._company_id === "string" && b._company_id.length > 0) {
    out.company_id = b._company_id;
  } else if (typeof b._business_id === "string" && b._business_id.length > 0) {
    out.company_id = b._business_id;
  }
  if (typeof b._product_id === "string" && b._product_id.length > 0) {
    out.product_id = b._product_id;
  }
  return out;
}
