import { describe, expect, it } from "vitest";
import type { BrlMatchProfileWithCompany } from "@/components/match/types";
import { buildDeck, isPassActive, visibleDeck, type DeckContext, type DeckEntry } from "../deck";

/**
 * DECK DO DESCOBRIR — quem aparece e em que ordem.
 *
 * Fica de fora: a própria empresa, perfis não publicados, quem já recebeu
 * nosso match e quem foi pulado há menos de 30 dias (depois volta).
 * Ordem: novas do nosso setor de interesse → destaques → quem deu match na
 * gente → mesma RA → mais recentes.
 */

const NOW = new Date("2026-10-19T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

function profile(company_id: string, over: Partial<BrlMatchProfileWithCompany> = {}): BrlMatchProfileWithCompany {
  return {
    id: `p-${company_id}`,
    company_id,
    display_name: company_id,
    pitch: null,
    categories: [],
    tags: [],
    industry: null,
    industry_id: null,
    looking_for: null,
    program: null,
    featured_image_url: null,
    banner_image_url: null,
    products: [],
    whatsapp_contact: null,
    email_contact: "x@example.invalid",
    website: null,
    instagram: null,
    google_place_id: null,
    google_place_name: null,
    google_place_address: null,
    google_place_url: null,
    place_ra: null,
    is_published: true,
    unpublished_at: null,
    last_edited_by: null,
    created_at: daysAgo(100),
    updated_at: daysAgo(10),
    ...over,
  };
}

function ctx(over: Partial<DeckContext> = {}): DeckContext {
  return {
    myCompanyId: "eu",
    sentTo: new Set(),
    receivedFrom: new Set(),
    passes: new Map(),
    featured: [],
    myRa: null,
    now: NOW,
    ...over,
  };
}

const ids = (deck: ReturnType<typeof buildDeck>) => deck.map((d) => d.profile.company_id);

describe("isPassActive", () => {
  it("esconde por 30 dias e libera depois", () => {
    expect(isPassActive(daysAgo(1), NOW)).toBe(true);
    expect(isPassActive(daysAgo(29.9), NOW)).toBe(true);
    expect(isPassActive(daysAgo(30), NOW)).toBe(false);
    expect(isPassActive(daysAgo(45), NOW)).toBe(false);
  });

  it("data inválida não esconde ninguém", () => {
    expect(isPassActive("não-é-data", NOW)).toBe(false);
  });
});

describe("buildDeck — quem entra", () => {
  it("tira a própria empresa, rascunhos e quem já recebeu nosso match", () => {
    const deck = buildDeck(
      [profile("eu"), profile("rascunho", { is_published: false }), profile("ja-mandei"), profile("nova")],
      ctx({ sentTo: new Set(["ja-mandei"]) }),
    );
    expect(ids(deck)).toEqual(["nova"]);
  });

  it("pulada há menos de 30 dias some; há mais de 30 volta", () => {
    const deck = buildDeck(
      [profile("pulada-ontem"), profile("pulada-mes-passado")],
      ctx({ passes: new Map([["pulada-ontem", daysAgo(1)], ["pulada-mes-passado", daysAgo(40)]]) }),
    );
    expect(ids(deck)).toEqual(["pulada-mes-passado"]);
  });

  it("quem deu match na gente continua no deck (para responder)", () => {
    const deck = buildDeck([profile("fa")], ctx({ receivedFrom: new Set(["fa"]) }));
    expect(deck[0]).toMatchObject({ likedYou: true });
  });
});

describe("buildDeck — ordem", () => {
  it("empresa nova de um setor do nosso interesse vem antes de tudo, marcada", () => {
    const deck = buildDeck(
      [profile("destaque"), profile("comum"), profile("nova-do-setor", { updated_at: daysAgo(50) })],
      ctx({ featured: ["destaque"], newForYou: new Set(["nova-do-setor"]) }),
    );
    expect(ids(deck)).toEqual(["nova-do-setor", "destaque", "comum"]);
    expect(deck[0].isNewForYou).toBe(true);
    expect(deck[1].isNewForYou).toBe(false);
  });

  it("destaques primeiro, na ordem do admin", () => {
    const deck = buildDeck(
      [profile("comum"), profile("destaque-2"), profile("destaque-1")],
      ctx({ featured: ["destaque-1", "destaque-2"] }),
    );
    expect(ids(deck)).toEqual(["destaque-1", "destaque-2", "comum"]);
    expect(deck[0].isFeatured).toBe(true);
    expect(deck[2].isFeatured).toBe(false);
  });

  it("depois quem já deu match, depois a mesma RA, depois os mais recentes", () => {
    const deck = buildDeck(
      [
        profile("antiga", { updated_at: daysAgo(90) }),
        profile("recente", { updated_at: daysAgo(1) }),
        profile("vizinha", { place_ra: "Taguatinga", updated_at: daysAgo(60) }),
        profile("fa", { updated_at: daysAgo(80) }),
      ],
      ctx({ receivedFrom: new Set(["fa"]), myRa: "Taguatinga" }),
    );
    expect(ids(deck)).toEqual(["fa", "vizinha", "recente", "antiga"]);
  });
});

describe("visibleDeck — o botão Voltar", () => {
  const entry = (id: string): DeckEntry => ({ profile: profile(id), isFeatured: false, likedYou: false, isNewForYou: false });
  const ids = (list: DeckEntry[]) => list.map((e) => e.profile.company_id);

  it("quem saiu do deck some na hora, antes de o servidor confirmar", () => {
    expect(ids(visibleDeck([entry("a"), entry("b"), entry("c")], [], new Set(["a"])))).toEqual(["b", "c"]);
  });

  it("a empresa devolvida vai para o topo; a última devolvida fica por cima", () => {
    const deck = [entry("c"), entry("d")];
    expect(ids(visibleDeck(deck, [entry("b"), entry("a")], new Set()))).toEqual(["b", "a", "c", "d"]);
  });

  it("não duplica quando o servidor já devolveu a empresa ao deck", () => {
    const deck = [entry("a"), entry("c")];
    expect(ids(visibleDeck(deck, [entry("a")], new Set()))).toEqual(["a", "c"]);
  });
});
