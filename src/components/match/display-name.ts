import type { BrlMatchProfileWithCompany, BrlMatchProfile } from "./types";

/**
 * Nome usado pra exibir uma empresa dentro do BRL Match. Fallback chain:
 *   profile.display_name → company.trading_name → company.name → "Empresa"
 *
 * Centraliza a lógica pra todos os surfaces (card, profile dialog, Meu Perfil,
 * match contact). Trocar o display_name no editor reflete em todos os lugares
 * sem mexer no nome global da empresa.
 */
export function getMatchDisplayName(
  profile:
    | BrlMatchProfileWithCompany
    | (BrlMatchProfile & {
        company?: { trading_name: string | null; name: string | null } | null;
      })
    | null
    | undefined,
  fallback?: { trading_name?: string | null; name?: string | null } | null,
): string {
  const fromProfile = profile?.display_name?.trim();
  if (fromProfile) return fromProfile;

  const company = profile?.company ?? fallback ?? null;
  return company?.trading_name || company?.name || "Empresa";
}

// pt-BR + sensitivity "base": acento e caixa não mudam a posição ("Ática" cai
// entre "Atacado" e "Ativa", não no fim da lista). numeric pra "Loja 2" < "Loja 10".
const displayNameCollator = new Intl.Collator("pt-BR", {
  sensitivity: "base",
  numeric: true,
});

/**
 * Comparator pra ordenar listas de empresas do Match em ordem alfabética pelo
 * MESMO nome que a UI exibe (getMatchDisplayName) — senão a ordem visível não
 * bate com a ordem real quando o perfil tem display_name próprio.
 */
export function compareByMatchDisplayName(
  a: Parameters<typeof getMatchDisplayName>[0],
  b: Parameters<typeof getMatchDisplayName>[0],
): number {
  return displayNameCollator.compare(
    getMatchDisplayName(a),
    getMatchDisplayName(b),
  );
}
