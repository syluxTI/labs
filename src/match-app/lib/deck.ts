import type { BrlMatchProfileWithCompany } from "@/components/match/types";
import { PASS_HIDE_DAYS } from "../config";

// Montagem do deck do Descobrir — lógica pura (sem React/Supabase), testável.
//
// Entram os perfis publicados, exceto: a própria empresa, quem já recebeu um
// match nosso e quem foi pulado há menos de PASS_HIDE_DAYS dias.
// Ordem (sem IA, explicável):
//   1. empresas novas de um setor do nosso interesse (fomos avisados delas);
//   2. empresas em destaque (na ordem do admin);
//   3. quem já deu match na gente e está esperando resposta;
//   4. mesma região administrativa (RA) da nossa empresa;
//   5. perfis atualizados mais recentemente.

export interface DeckContext {
  myCompanyId: string | null;
  /** Empresas para as quais já enviamos match (qualquer status). */
  sentTo: ReadonlySet<string>;
  /** Empresas que nos enviaram match. */
  receivedFrom: ReadonlySet<string>;
  /** Pulos: company_id → data do pulo (ISO). */
  passes: ReadonlyMap<string, string>;
  /** company_ids em destaque, na ordem de exibição. */
  featured: readonly string[];
  /** RA da nossa empresa (para priorizar vizinhos). */
  myRa: string | null;
  /** Empresas novas de um setor do nosso interesse (avisos recentes). */
  newForYou?: ReadonlySet<string>;
  now?: Date;
}

export interface DeckEntry {
  profile: BrlMatchProfileWithCompany;
  isFeatured: boolean;
  likedYou: boolean;
  /** Empresa nova de um setor do nosso interesse. */
  isNewForYou: boolean;
}

export function isPassActive(passedAt: string, now: Date = new Date(), days = PASS_HIDE_DAYS): boolean {
  const t = new Date(passedAt).getTime();
  if (Number.isNaN(t)) return false;
  return now.getTime() - t < days * 24 * 60 * 60 * 1000;
}

export function buildDeck(
  profiles: readonly BrlMatchProfileWithCompany[],
  ctx: DeckContext,
): DeckEntry[] {
  const now = ctx.now ?? new Date();
  const featuredRank = new Map(ctx.featured.map((id, i) => [id, i]));

  const eligible = profiles.filter((p) => {
    if (!p.is_published) return false;
    if (ctx.myCompanyId && p.company_id === ctx.myCompanyId) return false;
    if (ctx.sentTo.has(p.company_id)) return false;
    const passedAt = ctx.passes.get(p.company_id);
    if (passedAt && isPassActive(passedAt, now)) return false;
    return true;
  });

  const key = (p: BrlMatchProfileWithCompany) => {
    const rank = featuredRank.get(p.company_id);
    return [
      ctx.newForYou?.has(p.company_id) ? 0 : 1,
      rank ?? Number.POSITIVE_INFINITY,
      ctx.receivedFrom.has(p.company_id) ? 0 : 1,
      ctx.myRa && p.place_ra === ctx.myRa ? 0 : 1,
      -new Date(p.updated_at || p.created_at || 0).getTime(),
    ];
  };

  return eligible
    .map((profile) => ({ profile, k: key(profile) }))
    .sort((a, b) => {
      for (let i = 0; i < a.k.length; i++) {
        if (a.k[i] !== b.k[i]) return a.k[i] < b.k[i] ? -1 : 1;
      }
      return a.profile.company_id.localeCompare(b.profile.company_id);
    })
    .map(({ profile }) => ({
      profile,
      isFeatured: featuredRank.has(profile.company_id),
      likedYou: ctx.receivedFrom.has(profile.company_id),
      isNewForYou: ctx.newForYou?.has(profile.company_id) ?? false,
    }));
}

/**
 * Deck mostrado na tela. As empresas trazidas de volta pelo "Voltar" vêm
 * primeiro (a última devolvida no topo), sem depender do servidor; quem acabou
 * de sair do deck (`gone`) some na hora, antes de o servidor confirmar.
 */
export function visibleDeck(
  deck: readonly DeckEntry[],
  returned: readonly DeckEntry[],
  gone: ReadonlySet<string>,
): DeckEntry[] {
  const returnedIds = new Set(returned.map((e) => e.profile.company_id));
  return [
    ...returned,
    ...deck.filter((e) => !returnedIds.has(e.profile.company_id) && !gone.has(e.profile.company_id)),
  ];
}
