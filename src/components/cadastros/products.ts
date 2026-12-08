// Lista canônica de produtos BRL Labs usada na aba Cadastros (tabela de
// liberação, convites e badges). Mantém slugs/labels/cores num só lugar.

export type ProductSlug = "vanguard" | "maestro" | "core" | "match" | "academia";

export const PRODUCTS: { slug: ProductSlug; label: string; accent: string }[] = [
  { slug: "vanguard", label: "Vanguard", accent: "#93000E" },
  { slug: "maestro", label: "Maestro", accent: "#E63534" },
  { slug: "core", label: "Core", accent: "#E6BE29" },
  { slug: "match", label: "Match", accent: "#0EA5E9" },
  { slug: "academia", label: "Academia", accent: "#233f26" },
];

export const PRODUCT_LABELS: Record<ProductSlug, string> = Object.fromEntries(
  PRODUCTS.map((p) => [p.slug, p.label]),
) as Record<ProductSlug, string>;

/** Planos do Maestro que o CS escolhe ao liberar (switch ou convite). */
export type MaestroPlan = "pro" | "business";

export const MAESTRO_PLAN_OPTIONS: {
  code: MaestroPlan;
  name: string;
  description: string;
}[] = [
  { code: "pro", name: "Pro", description: "1 negócio · até 2 produtos" },
  { code: "business", name: "Business", description: "2 negócios · até 4 produtos" },
];
