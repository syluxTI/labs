import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Compass, Handshake, Info, RotateCcw, Search, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { MatchLogo } from "@/components/match/branding/MatchLogo";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { getMatchDisplayName } from "@/components/match/display-name";
import { useDiscover, usePassCompany, useResetPasses, useUndoPass } from "../hooks/useDiscover";
import { useGiveMatch } from "../hooks/useMatchActions";
import { SwipeDeck, type SwipeDeckHandle, type SwipeDirection } from "../components/SwipeDeck";
import { InstallBanner } from "../components/InstallBanner";
import { CompanyAvatar, EmptyState, IconButton, PrimaryButton, Spinner } from "../components/ui";
import { visibleDeck, type DeckEntry } from "../lib/deck";
import { isNetworkError } from "../lib/errors";
import { useMatchNav } from "../lib/nav";

const HINT_KEY = "brl.matchPwa.swipeHintSeen";
/** Quantos pulos da sessão o "Voltar" consegue desfazer. */
const UNDO_LIMIT = 20;

function hintSeen(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return true;
  }
}

export function DiscoverScreen() {
  const { paths } = useMatchNav();
  const navigate = useNavigate();
  const { deck, featured, isLoading } = useDiscover();
  const { data: myProfile } = useMyMatchProfile();
  const pass = usePassCompany();
  const reset = useResetPasses();
  const undoPass = useUndoPass();
  const { give } = useGiveMatch();
  const deckRef = useRef<SwipeDeckHandle>(null);
  // Esconde na hora o cartão que saiu (antes de o servidor confirmar).
  const [gone, setGone] = useState<Set<string>>(new Set());
  // "Voltar": pulos desta sessão (o último no fim) e as empresas já devolvidas
  // ao topo do deck (a última devolvida primeiro). Só desfaz pulo — o Match já
  // avisou a outra empresa; para desistir dele, Matches → Enviados → Cancelar.
  const [passed, setPassed] = useState<DeckEntry[]>([]);
  const [returned, setReturned] = useState<DeckEntry[]>([]);
  // Só o cartão que o toque no Voltar acabou de trazer anima a entrada. Não dá
  // para usar returned[0]: depois de "volta, volta, avança", a 2ª devolvida
  // vira returned[0] e animaria de novo sem ninguém ter tocado no Voltar.
  const [enterId, setEnterId] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(() => !hintSeen());

  const visible = useMemo(() => visibleDeck(deck, returned, gone), [deck, returned, gone]);
  const lastPassed = passed[passed.length - 1];

  function closeHint() {
    try {
      window.localStorage.setItem(HINT_KEY, "1");
    } catch {
      // ok
    }
    setShowHint(false);
  }

  function handleSwipe(entry: DeckEntry, dir: SwipeDirection) {
    const companyId = entry.profile.company_id;
    setGone((prev) => new Set(prev).add(companyId));
    setReturned((prev) => prev.filter((e) => e.profile.company_id !== companyId));
    setEnterId(null);
    if (showHint) closeHint();
    if (dir === "left") {
      setPassed((prev) => [...prev, entry].slice(-UNDO_LIMIT));
      pass.mutate(companyId);
      return;
    }
    const p = entry.profile;
    give({
      companyId,
      name: getMatchDisplayName(p),
      avatar: p.featured_image_url ?? p.company?.logo_url ?? null,
    }).catch(() => {
      // Falhou (rede etc.): o cartão volta para o deck.
      setGone((prev) => {
        const next = new Set(prev);
        next.delete(companyId);
        return next;
      });
    });
  }

  function handleUndo() {
    if (!lastPassed) return;
    const companyId = lastPassed.profile.company_id;
    navigator.vibrate?.(10);
    setPassed((prev) => prev.slice(0, -1));
    setGone((prev) => {
      const next = new Set(prev);
      next.delete(companyId);
      return next;
    });
    setReturned((prev) => [lastPassed, ...prev.filter((e) => e.profile.company_id !== companyId)]);
    setEnterId(companyId);
    undoPass.mutate(companyId, {
      onError: (error) => {
        // Não desfez no servidor: o cartão sai de novo e o "Voltar" continua disponível.
        setReturned((prev) => prev.filter((e) => e.profile.company_id !== companyId));
        setEnterId((id) => (id === companyId ? null : id));
        setGone((prev) => new Set(prev).add(companyId));
        setPassed((prev) => [...prev, lastPassed]);
        toast.error(
          isNetworkError(error)
            ? "Sem conexão. Verifique a internet e tente de novo."
            : "Não foi possível voltar à última empresa agora. Tente de novo em instantes.",
        );
      },
    });
  }

  function handleResetPasses() {
    reset
      .mutateAsync()
      .then(() => {
        setGone(new Set());
        setPassed([]);
        setReturned([]);
      })
      .catch((error) => {
        toast.error(
          isNetworkError(error)
            ? "Sem conexão. Verifique a internet e tente de novo."
            : "Não foi possível trazer as empresas puladas agora. Tente de novo em instantes.",
        );
      });
  }

  const openEntry = (e: DeckEntry) => navigate(paths.empresa(e.profile.company_id));

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center justify-between bg-white px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
        <MatchLogo variant="light" size={30} />
        <IconButton label="Buscar empresas" onClick={() => navigate(paths.buscar)}>
          <Search className="h-6 w-6" />
        </IconButton>
      </header>

      <InstallBanner />

      {myProfile && !myProfile.is_published ? (
        <Link
          to={paths.editarSecao("publicacao")}
          className="mx-4 mt-3 block rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900"
        >
          <strong>Seu perfil está em rascunho.</strong> Publique para aparecer para as outras empresas →
        </Link>
      ) : null}

      {featured.length > 0 ? (
        <div className="shrink-0 bg-white pb-3 pt-2">
          <div className="no-scrollbar flex gap-3 overflow-x-auto px-4">
            {featured.map((p) => {
              const name = getMatchDisplayName(p);
              return (
                <button
                  key={p.company_id}
                  type="button"
                  onClick={() => navigate(paths.empresa(p.company_id))}
                  className="flex w-[68px] shrink-0 flex-col items-center gap-1"
                >
                  <CompanyAvatar src={p.featured_image_url ?? p.company?.logo_url} name={name} size={64} ring />
                  <span className="w-full truncate text-center text-[11px] text-[var(--match-grey-shadow)]">
                    {name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1 px-4 pb-2 pt-3">
        {isLoading ? (
          <Spinner className="h-full items-center" />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Compass className="h-7 w-7" />}
            title="Você já viu todas as empresas por enquanto"
            action={
              <div className="w-64 space-y-2">
                <PrimaryButton onClick={() => navigate(paths.matches)}>Ver meus matches</PrimaryButton>
                {lastPassed ? (
                  <PrimaryButton variant="outline" onClick={handleUndo}>
                    <Undo2 className="h-4 w-4" /> Voltar à última empresa
                  </PrimaryButton>
                ) : null}
                <PrimaryButton variant="outline" loading={reset.isPending} onClick={handleResetPasses}>
                  <RotateCcw className="h-4 w-4" /> Rever empresas puladas
                </PrimaryButton>
              </div>
            }
          >
            Empresas puladas voltam em 30 dias, e novas empresas entram o tempo todo.
          </EmptyState>
        ) : (
          <>
            <SwipeDeck
              ref={deckRef}
              entries={visible}
              onSwipe={handleSwipe}
              onOpen={openEntry}
              enterId={enterId}
            />
            {showHint ? (
              <button
                type="button"
                onClick={closeHint}
                // Fundo sólido: o Tailwind 3 descarta `bg-[var(--x)]/95` (opacidade sobre
                // var() não compila) — o aviso ficava transparente sobre os cartões.
                className="absolute inset-x-4 bottom-4 top-3 z-30 flex flex-col items-center justify-center gap-4 rounded-[26px] bg-[var(--match-navy)] px-8 text-center text-white shadow-xl"
              >
                <p className="text-lg font-bold">Como funciona</p>
                <p className="text-sm">
                  <strong>Arraste para a direita</strong> para dar Match numa empresa.
                  <br />
                  <strong>Arraste para a esquerda</strong> para pular.
                  <br />
                  <strong>Toque</strong> no cartão para ver o perfil completo.
                </p>
                <span className="rounded-full bg-white px-5 py-2 text-sm font-bold text-[var(--match-navy)]">
                  Entendi
                </span>
              </button>
            ) : null}
          </>
        )}
      </div>

      {!isLoading && visible.length > 0 ? (
        <div className="flex shrink-0 items-start justify-center gap-5 pb-3 pt-1">
          <DeckButton label="Voltar" small disabled={!lastPassed} onClick={handleUndo}>
            <Undo2 className="h-5 w-5 text-[#e0a100]" strokeWidth={2.6} />
          </DeckButton>
          <DeckButton label="Pular" onClick={() => deckRef.current?.swipe("left")}>
            <X className="h-7 w-7 text-[#8a8f98]" strokeWidth={2.6} />
          </DeckButton>
          <DeckButton label="Ver perfil" small onClick={() => openEntry(visible[0])}>
            <Info className="h-5 w-5 text-[var(--match-navy)]" />
          </DeckButton>
          <DeckButton label="Dar Match" primary onClick={() => deckRef.current?.swipe("right")}>
            <Handshake className="h-8 w-8 text-white" strokeWidth={2.2} />
          </DeckButton>
        </div>
      ) : null}
    </div>
  );
}

function DeckButton({
  label,
  onClick,
  children,
  primary,
  small,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  primary?: boolean;
  small?: boolean;
  disabled?: boolean;
}) {
  const size = small ? 46 : primary ? 66 : 58;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1 transition-opacity disabled:opacity-40"
      aria-label={label}
    >
      <span
        className="flex items-center justify-center rounded-full shadow-[0_6px_16px_rgba(24,56,112,0.18)] active:scale-95"
        style={{
          width: size,
          height: size,
          marginTop: small ? (66 - size) / 2 : primary ? 0 : (66 - size) / 2,
          background: primary ? "var(--match-navy)" : "white",
        }}
      >
        {children}
      </span>
      <span className="text-[11px] font-semibold text-[var(--match-grey-medium)]">{label}</span>
    </button>
  );
}
