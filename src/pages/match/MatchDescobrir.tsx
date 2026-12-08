import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Compass, Handshake, Search } from "lucide-react";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { getMatchDisplayName } from "@/components/match/display-name";
import { MatchLogo } from "@/components/match/branding/MatchLogo";
import { SkeletonCards } from "@/components/shared/Skeletons";
import { DeckCard } from "@/match-app/components/SwipeDeck";
import { SponsoredBanner } from "@/match-app/components/SponsoredBanner";
import { CompanyAvatar, EmptyState, IconButton, PrimaryButton } from "@/match-app/components/ui";
import { useDiscover } from "@/match-app/hooks/useDiscover";
import { useGiveMatch } from "@/match-app/hooks/useMatchActions";
import { useMatchNav } from "@/match-app/lib/nav";

/**
 * Descobrir — a página inicial do Match web: os cartões do app em grade, cada
 * um com Ver perfil / Dar Match. Pular é só do app (/m) — então aqui aparecem
 * todas as empresas a quem você ainda não deu match, inclusive as puladas no
 * app. A ordem é a do deck do app: destaques, quem já deu match em você, mesma
 * região, mais recentes.
 */
export default function MatchDescobrir() {
  const navigate = useNavigate();
  const { paths } = useMatchNav();
  const { deck, featured, isLoading } = useDiscover({ ignorePasses: true });
  const { data: myProfile } = useMyMatchProfile();
  const { give } = useGiveMatch();
  // Some na hora quem recebeu o match (antes de o servidor confirmar).
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");

  const visible = deck.filter((e) => !gone.has(e.profile.company_id));

  function darMatch(companyId: string) {
    const entry = deck.find((e) => e.profile.company_id === companyId);
    if (!entry) return;
    const p = entry.profile;
    setGone((prev) => new Set(prev).add(companyId));
    give({
      companyId,
      name: getMatchDisplayName(p),
      avatar: p.featured_image_url ?? p.company?.logo_url ?? null,
    }).catch(() =>
      // Falhou (o aviso de erro vem do envio): o cartão volta.
      setGone((prev) => {
        const next = new Set(prev);
        next.delete(companyId);
        return next;
      }),
    );
  }

  function buscar(e: React.FormEvent) {
    e.preventDefault();
    const termo = busca.trim();
    navigate(termo ? `${paths.buscar}?q=${encodeURIComponent(termo)}` : paths.buscar);
  }

  return (
    <div className="mx-auto w-full max-w-[1180px] pb-12 md:px-6 md:pt-8 lg:px-10">
      {/* Celular: cabeçalho do app (logo + busca) */}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-white px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))] md:hidden">
        <MatchLogo variant="light" size={30} />
        <IconButton label="Buscar empresas" onClick={() => navigate(paths.buscar)}>
          <Search className="h-6 w-6" />
        </IconButton>
      </header>

      {/* Computador: título + busca */}
      <header className="hidden flex-col gap-4 md:flex xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight text-[var(--match-grey-shadow)]">Descobrir</h1>
          <p className="mt-1 text-[15px] text-[var(--match-grey-medium)]">
            Dê Match em quem combina com você. Se for recíproco, vocês já podem conversar.
          </p>
        </div>
        <form role="search" onSubmit={buscar} className="w-full xl:max-w-[380px]">
          <label className="flex h-11 items-center gap-2 rounded-full border border-[var(--match-border)] bg-white px-4 focus-within:border-[var(--match-navy)] focus-within:ring-2 focus-within:ring-[var(--match-navy)]/15">
            <Search className="h-[18px] w-[18px] shrink-0 text-[var(--match-grey-medium)]" />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar empresa, produto ou serviço"
              aria-label="Buscar empresas, produtos e serviços"
              className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--match-grey-shadow)] outline-none placeholder:text-[#a0a4ab] [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
        </form>
      </header>

      <div className="px-4 md:px-0">
        {myProfile && !myProfile.is_published ? (
          <Link
            to={paths.editarSecao("publicacao")}
            className="mt-4 block rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900 md:mt-6"
          >
            <strong>Seu perfil está em rascunho.</strong> Publique para aparecer para as outras empresas →
          </Link>
        ) : null}

        <SponsoredBanner className="mt-4 md:mt-8" />

        {featured.length > 0 ? (
          <section aria-label="Em destaque" className="mt-6 md:mt-8">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">Em destaque</h2>
            <div className="no-scrollbar flex gap-4 overflow-x-auto pb-1 md:gap-5">
              {featured.map((p) => {
                const name = getMatchDisplayName(p);
                return (
                  <button
                    key={p.company_id}
                    type="button"
                    onClick={() => navigate(paths.empresa(p.company_id))}
                    className="flex w-[76px] shrink-0 flex-col items-center gap-1.5 md:w-[84px]"
                  >
                    <CompanyAvatar src={p.featured_image_url ?? p.company?.logo_url} name={name} size={68} ring />
                    <span className="w-full truncate text-center text-xs text-[var(--match-grey-shadow)]">{name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        <section aria-label="Empresas para descobrir" className="mt-6 md:mt-8">
          {isLoading ? (
            <SkeletonCards columns={3} className="[&>*]:h-[520px]" label="Carregando empresas" />
          ) : visible.length === 0 ? (
            <div className="rounded-[26px] border border-[var(--match-border)] bg-white">
              <EmptyState
                icon={<Compass className="h-7 w-7" />}
                title="Você já deu match em todas as empresas"
                action={
                  <div className="w-72">
                    <PrimaryButton onClick={() => navigate(paths.matches)}>Ver meus matches</PrimaryButton>
                  </div>
                }
              >
                Novas empresas entram na comunidade o tempo todo.
              </EmptyState>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence initial={false}>
                {visible.map((entry) => {
                  const name = getMatchDisplayName(entry.profile);
                  const companyId = entry.profile.company_id;
                  return (
                    <motion.article
                      key={companyId}
                      layout
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.18 } }}
                      className="flex flex-col"
                      aria-label={name}
                      data-company={companyId}
                    >
                      <button
                        type="button"
                        onClick={() => navigate(paths.empresa(companyId))}
                        className="h-[460px] w-full rounded-[26px] text-left transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--match-navy)]/40"
                        aria-label={`Ver o perfil de ${name}`}
                      >
                        <DeckCard entry={entry} />
                      </button>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <PrimaryButton variant="outline" className="h-11 text-sm" onClick={() => navigate(paths.empresa(companyId))}>
                          Ver perfil
                        </PrimaryButton>
                        <PrimaryButton className="h-11 text-sm" onClick={() => darMatch(companyId)}>
                          <Handshake className="h-4 w-4" />
                          Dar Match
                        </PrimaryButton>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
