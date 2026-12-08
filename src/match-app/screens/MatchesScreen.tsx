import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Handshake, MessageCircle, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  useCancelMatch,
  useMarkMatchesRead,
  useMyInterests,
  type MatchInterestWithPartner,
} from "@/hooks/match/useMatchInterests";
import { getMatchDisplayName } from "@/components/match/display-name";
import { useAuthContext } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { CompanyAvatar, EmptyState, ScreenHeader, Segmented, Spinner } from "../components/ui";
import { DEAL_LABELS, DealSheet } from "../components/DealSheet";
import { useGiveMatch, useOpenChat } from "../hooks/useMatchActions";
import { formatBRL, timeAgo } from "../lib/format";
import { useMatchNav } from "../lib/nav";

type Tab = "recebidos" | "mutuos" | "enviados";

function partnerOf(i: MatchInterestWithPartner) {
  const p = i.partner.profile;
  const name = getMatchDisplayName(p, i.partner.company);
  return { name, avatar: p?.featured_image_url ?? i.partner.company?.logo_url ?? null };
}

export function MatchesScreen() {
  const { paths } = useMatchNav();
  const navigate = useNavigate();
  const { company } = useAuthContext();
  const [params, setParams] = useSearchParams();
  const { data, isLoading } = useMyInterests();
  const markRead = useMarkMatchesRead();
  const cancel = useCancelMatch();
  const { give, isPending: giving } = useGiveMatch();
  const { openChat } = useOpenChat();
  const [cancelTarget, setCancelTarget] = useState<MatchInterestWithPartner | null>(null);
  const [dealTarget, setDealTarget] = useState<MatchInterestWithPartner | null>(null);

  // Abrir a tela marca os matches recebidos como lidos (zera o contador).
  useEffect(() => {
    markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { received, mutual, sent } = useMemo(() => {
    const all = [...(data?.received ?? []), ...(data?.sent ?? [])];
    // Um par mútuo tem duas linhas (A→B e B→A). Usamos sempre a mais antiga
    // (quem tomou a iniciativa), para os dois lados verem o mesmo negócio.
    const mutualByPartner = new Map<string, MatchInterestWithPartner>();
    for (const i of all.filter((x) => x.status === "mutual")) {
      const key = i.from_company_id === company?.id ? i.to_company_id : i.from_company_id;
      const prev = mutualByPartner.get(key);
      if (!prev || i.created_at < prev.created_at) mutualByPartner.set(key, i);
    }
    return {
      received: (data?.received ?? []).filter((i) => i.status !== "mutual"),
      mutual: [...mutualByPartner.values()].sort((a, b) =>
        (b.mutual_at ?? b.created_at).localeCompare(a.mutual_at ?? a.created_at),
      ),
      sent: (data?.sent ?? []).filter((i) => i.status !== "mutual"),
    };
  }, [data, company?.id]);

  const requested = params.get("aba") as Tab | null;
  const tab: Tab = requested ?? (received.length > 0 ? "recebidos" : "mutuos");
  const setTab = (t: Tab) => setParams({ aba: t }, { replace: true });

  const list = tab === "recebidos" ? received : tab === "mutuos" ? mutual : sent;

  return (
    <div className="min-h-[var(--match-screen-min,100%)] bg-white">
      <ScreenHeader large title="Matches" />
      <div className="px-4 py-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "recebidos", label: "Recebidos", count: received.length },
            { value: "mutuos", label: "Mútuos", count: mutual.length },
            { value: "enviados", label: "Enviados" },
          ]}
        />
      </div>

      {isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-7 w-7" />}
          title={
            tab === "recebidos"
              ? "Nenhum match recebido ainda"
              : tab === "mutuos"
                ? "Nenhum match mútuo ainda"
                : "Você ainda não deu match"
          }
          action={
            <button
              type="button"
              onClick={() => navigate(paths.descobrir)}
              className="rounded-full bg-[var(--match-navy)] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Descobrir empresas
            </button>
          }
        >
          {tab === "mutuos"
            ? "Quando você e outra empresa derem match uma na outra, ela aparece aqui e vocês podem conversar."
            : tab === "recebidos"
              ? "Empresas que derem match em você aparecem aqui."
              : "Arraste para a direita no Descobrir para dar match."}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-[var(--match-border)]">
          {list.map((i) => {
            const { name, avatar } = partnerOf(i);
            const partnerId = i.from_company_id === company?.id ? i.to_company_id : i.from_company_id;
            const product = i.listing_id
              ? i.partner.profile?.products.find((p) => p.id === i.listing_id)?.name
              : null;
            const unread = tab === "recebidos" && !i.read_at;
            return (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                <button type="button" onClick={() => navigate(paths.empresa(partnerId))} className="relative shrink-0">
                  <CompanyAvatar src={avatar} name={name} size={56} />
                  {unread ? <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-[#e5304a] ring-2 ring-white" /> : null}
                </button>
                <button type="button" onClick={() => navigate(paths.empresa(partnerId))} className="min-w-0 flex-1 text-left">
                  <span className={cn("block truncate text-[15px] text-[var(--match-grey-shadow)]", unread ? "font-bold" : "font-semibold")}>
                    {name}
                  </span>
                  <span className="block truncate text-[13px] text-[var(--match-grey-medium)]">
                    {tab === "recebidos"
                      ? `Deu match em você · ${timeAgo(i.created_at)}`
                      : tab === "enviados"
                        ? `Aguardando resposta · ${timeAgo(i.created_at)}`
                        : i.deal_status === "closed"
                          ? `${DEAL_LABELS.closed} · ${formatBRL(i.deal_amount)}`
                          : `Match mútuo · ${timeAgo(i.mutual_at ?? i.created_at)}`}
                    {product ? ` · ${product}` : ""}
                  </span>
                  {tab === "mutuos" ? (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDealTarget(i);
                      }}
                      className="mt-1 inline-block rounded-full bg-[var(--match-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--match-navy)]"
                    >
                      {DEAL_LABELS[i.deal_status]} ▾
                    </span>
                  ) : null}
                </button>
                {tab === "recebidos" ? (
                  <button
                    type="button"
                    disabled={giving}
                    onClick={() => give({ companyId: partnerId, name, avatar }).catch(() => {})}
                    className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--match-navy)] px-3.5 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
                  >
                    <Handshake className="h-4 w-4" /> Match
                  </button>
                ) : tab === "mutuos" ? (
                  <button
                    type="button"
                    onClick={() => openChat(partnerId)}
                    className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--match-navy)] px-3.5 py-2 text-[13px] font-semibold text-white"
                  >
                    <MessageCircle className="h-4 w-4" /> Conversar
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Cancelar match com ${name}`}
                    onClick={() => setCancelTarget(i)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--match-border)] text-[var(--match-grey-medium)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <AlertDialogContent className="match-theme w-[90vw] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar o match?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelTarget ? partnerOf(cancelTarget).name : ""} não verá mais o seu match.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => cancelTarget && cancel.mutate(cancelTarget.to_company_id)}
              className="bg-red-600 hover:bg-red-700"
            >
              Cancelar match
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DealSheet
        interestId={dealTarget?.id ?? null}
        partnerName={dealTarget ? partnerOf(dealTarget).name : ""}
        current={dealTarget?.deal_status ?? "pending"}
        currentAmount={dealTarget?.deal_amount ?? null}
        onClose={() => setDealTarget(null)}
      />
    </div>
  );
}
