import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMatchProfiles, useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { compareByMatchDisplayName, getMatchDisplayName } from "@/components/match/display-name";
import type { BrlMatchProfileWithCompany } from "@/components/match/types";
import { CompanyAvatar, EmptyState, ScreenHeader, Spinner } from "../components/ui";
import { useMatchNav, useShowBack } from "../lib/nav";

const normalize = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Busca de empresas por nome, segmento, região, produto ou categoria. */
export function SearchScreen() {
  const { paths } = useMatchNav();
  const showBack = useShowBack();
  const navigate = useNavigate();
  const { company } = useAuthContext();
  const { data: profiles = [], isLoading } = useMatchProfiles();
  const { data: myProfile } = useMyMatchProfile();
  // Termo inicial pela URL (?q=): a busca do Descobrir no computador e links antigos do Match web.
  const [params] = useSearchParams();
  const [q, setQ] = useState(() => params.get("q") ?? "");

  const list = useMemo(() => {
    if (!company?.id) return profiles;
    if (profiles.some((p) => p.company_id === company.id)) return profiles;
    if (!myProfile) return profiles;
    const mine = {
      ...myProfile,
      company: {
        id: company.id,
        name: company.name ?? null,
        trading_name: company.trading_name ?? null,
        logo_url: company.logo_url ?? null,
        segment: company.segment ?? null,
        website: company.website ?? null,
        instagram_handle: company.instagram_handle ?? null,
      },
    } as BrlMatchProfileWithCompany;
    return [...profiles, mine].sort(compareByMatchDisplayName);
  }, [profiles, myProfile, company]);

  const results = useMemo(() => {
    const term = normalize(q.trim());
    if (!term) return list;
    return list.filter((p) =>
      normalize(
        [
          getMatchDisplayName(p),
          p.company?.name,
          p.company?.segment,
          p.industry?.name,
          p.place_ra,
          p.google_place_address,
          p.pitch,
          ...p.tags.map((t) => t.name),
          ...p.products.flatMap((pr) => [pr.name, pr.description, pr.category]),
        ]
          .filter(Boolean)
          .join(" "),
      ).includes(term),
    );
  }, [list, q]);

  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-white">
      <ScreenHeader back={showBack} title="Buscar empresas" large={!showBack} />
      <div className="sticky top-[calc(56px+env(safe-area-inset-top))] z-10 bg-white px-4 pb-3 pt-3">
        <div className="flex items-center gap-2 rounded-xl bg-[var(--match-page-bg)] px-3">
          <Search className="h-5 w-5 shrink-0 text-[var(--match-grey-medium)]" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Empresa, produto, serviço, região…"
            className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none [&::-webkit-search-cancel-button]:hidden"
            type="search"
            enterKeyHint="search"
          />
          {q ? (
            <button type="button" aria-label="Limpar" onClick={() => setQ("")}>
              <X className="h-5 w-5 text-[var(--match-grey-medium)]" />
            </button>
          ) : null}
        </div>
      </div>

      {isLoading ? (
        <Spinner />
      ) : results.length === 0 ? (
        <EmptyState icon={<Search className="h-7 w-7" />} title="Nenhuma empresa encontrada">
          Tente outro nome, produto ou região.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-[var(--match-border)] pb-[env(safe-area-inset-bottom)]">
          {results.map((p) => {
            const name = getMatchDisplayName(p);
            const meta = [p.industry?.name ?? p.company?.segment, p.place_ra].filter(Boolean).join(" · ");
            return (
              <li key={p.company_id}>
                <button
                  type="button"
                  onClick={() => navigate(paths.empresa(p.company_id))}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-black/5"
                >
                  <CompanyAvatar src={p.featured_image_url ?? p.company?.logo_url} name={name} size={52} />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-[var(--match-grey-shadow)]">{name}</span>
                      {p.company_id === company?.id ? (
                        <span className="shrink-0 rounded-full bg-[var(--match-page-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--match-grey-medium)]">
                          Sua empresa
                        </span>
                      ) : null}
                    </span>
                    {meta || p.pitch ? (
                      <span className="block truncate text-[13px] text-[var(--match-grey-medium)]">
                        {meta || p.pitch}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
