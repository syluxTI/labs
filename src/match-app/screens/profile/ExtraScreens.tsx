import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BellOff, BellRing, Check, Copy, Gift, Share2, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMyReferralInfo } from "@/hooks/match/useMyReferralInfo";
import { useCreateRecommendation, useMyRecommendations, useRespondRecommendation } from "@/hooks/match/useMatchHome";
import { useMatchProfiles } from "@/hooks/match/useMatchProfiles";
import { getMatchDisplayName } from "@/components/match/display-name";
import { SkeletonRows } from "@/components/shared/Skeletons";
import { cn } from "@/lib/utils";
import { EmptyState, Field, PrimaryButton, ScreenHeader, Segmented, inputClass } from "../../components/ui";
import { useDevicePush, useNotificationPrefs, useSaveNotificationPrefs } from "../../hooks/useNotifications";
import { GuiaDeInstalacao } from "../../components/GuiaDeInstalacao";
import { timeAgo } from "../../lib/format";
import { shareInvite } from "./ProfileScreens";
import { useMatchNav, useShowBack } from "../../lib/nav";

// ── Indicações ──────────────────────────────────────────────────────────────

export function ReferralsScreen() {
  const { paths } = useMatchNav();
  const showBack = useShowBack();
  const referral = useMyReferralInfo();
  const recs = useMyRecommendations();
  const respond = useRespondRecommendation();
  const [tab, setTab] = useState<"recebidas" | "enviadas">("recebidas");
  // ?indicar=<empresa>: vem do botão "Recomendar" do aviso de nova empresa no
  // WhatsApp — abre a nova indicação com a empresa já escolhida.
  const [params, setParams] = useSearchParams();
  const indicar = params.get("indicar");
  const [creating, setCreating] = useState(!!indicar);
  const list = tab === "recebidas" ? recs.data?.received ?? [] : recs.data?.sent ?? [];
  const pending = (recs.data?.received ?? []).filter((r) => r.status === "pending").length;

  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-[var(--match-page-bg)] pb-[max(24px,env(safe-area-inset-bottom))]">
      <ScreenHeader back={showBack ? paths.perfil : undefined} title="Indicações" large={!showBack} />

      <section className="mx-4 mt-4 rounded-2xl bg-[var(--match-navy)] p-5 text-white">
        <Gift className="h-7 w-7" />
        <h2 className="mt-2 text-lg font-bold">Convide empresas para o BRL Match</h2>
        <p className="mt-1 text-sm text-white/80">Quem se cadastrar pelo seu link fica registrado como sua indicação.</p>
        <div className="mt-4 flex gap-6 text-sm">
          <span>
            <strong className="text-lg">{referral.data?.totalSent ?? 0}</strong> convidadas
          </span>
          <span>
            <strong className="text-lg">{referral.data?.joinedCount ?? 0}</strong> entraram
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => shareInvite(referral.data?.shareUrl ?? null)}
            className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-[var(--match-navy)]"
          >
            <Share2 className="h-4 w-4" /> Compartilhar
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!referral.data?.shareUrl) return;
              await navigator.clipboard?.writeText(referral.data.shareUrl);
              toast.success("Link copiado");
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/40 text-sm font-bold"
          >
            <Copy className="h-4 w-4" /> Copiar link
          </button>
        </div>
      </section>

      <section className="mt-6 px-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-[var(--match-grey-shadow)]">Indicar uma empresa para alguém</h2>
        </div>
        <p className="mb-3 text-sm text-[var(--match-grey-medium)]">
          Conhece alguém que precisa do que uma empresa do Match oferece? Indique — a empresa recebe o contato.
        </p>
        <PrimaryButton onClick={() => setCreating(true)}>Nova indicação</PrimaryButton>
      </section>

      <section className="mt-6">
        <div className="px-4">
          <Segmented<"recebidas" | "enviadas">
            value={tab}
            onChange={setTab}
            options={[
              { value: "recebidas", label: "Recebidas", count: pending },
              { value: "enviadas", label: "Enviadas" },
            ]}
          />
        </div>
        {list.length === 0 ? (
          <EmptyState icon={<Gift className="h-7 w-7" />} title={tab === "recebidas" ? "Nenhuma indicação recebida" : "Você ainda não indicou ninguém"} />
        ) : (
          <ul className="mt-3 space-y-2 px-4">
            {list.map((r) => (
              <li key={r.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-[13px] text-[var(--match-grey-medium)]">
                  {tab === "recebidas" ? `${r.from_company_name} indicou você para` : `Você indicou ${r.to_company_name} para`} · {timeAgo(r.created_at)}
                </p>
                <p className="mt-0.5 text-[15px] font-semibold text-[var(--match-grey-shadow)]">{r.target_name}</p>
                {r.target_contact ? <p className="text-sm text-[var(--match-navy)]">{r.target_contact}</p> : null}
                {r.note ? <p className="mt-1 text-sm text-[var(--match-grey-shadow)]">“{r.note}”</p> : null}
                {tab === "recebidas" && r.status === "pending" ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <PrimaryButton className="h-10 text-sm" onClick={() => respond.mutate({ id: r.id, status: "accepted" })}>
                      <Check className="h-4 w-4" /> Aceitar
                    </PrimaryButton>
                    <PrimaryButton variant="outline" className="h-10 text-sm" onClick={() => respond.mutate({ id: r.id, status: "declined" })}>
                      <X className="h-4 w-4" /> Recusar
                    </PrimaryButton>
                  </div>
                ) : (
                  <p
                    className={cn(
                      "mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      r.status === "accepted" ? "bg-emerald-50 text-emerald-700" : r.status === "declined" ? "bg-black/5 text-[var(--match-grey-medium)]" : "bg-amber-50 text-amber-700",
                    )}
                  >
                    {r.status === "accepted" ? "Aceita" : r.status === "declined" ? "Recusada" : "Aguardando resposta"}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <NewRecommendationSheet
        open={creating}
        initialCompanyId={indicar}
        onClose={() => {
          setCreating(false);
          if (indicar) setParams({}, { replace: true });
        }}
      />
    </div>
  );
}

function NewRecommendationSheet({
  open,
  onClose,
  initialCompanyId = null,
}: {
  open: boolean;
  onClose: () => void;
  initialCompanyId?: string | null;
}) {
  const { company } = useAuthContext();
  const { data: profiles = [], isLoading: loadingProfiles } = useMatchProfiles();
  const create = useCreateRecommendation();
  const [query, setQuery] = useState("");
  const [toCompanyId, setToCompanyId] = useState<string | null>(initialCompanyId);
  const [targetName, setTargetName] = useState("");

  useEffect(() => {
    if (open && initialCompanyId) setToCompanyId(initialCompanyId);
  }, [open, initialCompanyId]);
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles
      .filter((p) => p.company_id !== company?.id)
      .filter((p) => !q || getMatchDisplayName(p).toLowerCase().includes(q))
      .slice(0, 30);
  }, [profiles, query, company?.id]);
  const chosen = profiles.find((p) => p.company_id === toCompanyId) ?? null;

  async function submit() {
    if (!toCompanyId || !targetName.trim()) return;
    await create.mutateAsync({ toCompanyId, targetName: targetName.trim(), targetContact: contact.trim() || undefined, note: note.trim() || undefined });
    setToCompanyId(null);
    setTargetName("");
    setContact("");
    setNote("");
    onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent className="match-theme max-h-[92dvh]">
        <div className="space-y-4 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">
          <DrawerTitle className="text-lg font-bold">Nova indicação</DrawerTitle>
          <Field label="Empresa que você indica" required>
            {toCompanyId && !chosen && loadingProfiles ? (
              // Veio com a empresa escolhida (?indicar=): o nome chega com a lista.
              <SkeletonRows rows={1} rowClassName="h-[50px] rounded-xl" label="Carregando a empresa" />
            ) : chosen ? (
              <button type="button" onClick={() => setToCompanyId(null)} className={cn(inputClass, "text-left font-semibold")}>
                {getMatchDisplayName(chosen)} <span className="font-normal text-[var(--match-grey-medium)]">· trocar</span>
              </button>
            ) : (
              <div className="space-y-2">
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar empresa do Match" className={inputClass} />
                <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--match-border)]">
                  {options.map((p) => (
                    <button key={p.company_id} type="button" onClick={() => setToCompanyId(p.company_id)} className="block w-full border-b border-[var(--match-border)] px-4 py-2.5 text-left text-sm last:border-0 active:bg-black/5">
                      {getMatchDisplayName(p)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Field>
          <Field label="Para quem (nome da pessoa ou empresa)" required>
            <input value={targetName} onChange={(e) => setTargetName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Contato dela (opcional)">
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="WhatsApp ou e-mail" className={inputClass} />
          </Field>
          <Field label="Observação (opcional)">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={cn(inputClass, "resize-none")} />
          </Field>
          <PrimaryButton onClick={submit} loading={create.isPending} disabled={!toCompanyId || !targetName.trim()}>
            Enviar indicação
          </PrimaryButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

// ── Notificações ────────────────────────────────────────────────────────────

export function NotificationsScreen() {
  const { paths } = useMatchNav();
  const device = useDevicePush();
  const prefs = useNotificationPrefs();
  const savePrefs = useSaveNotificationPrefs();
  const current = prefs.data ?? { push_matches: true, push_messages: true };

  const deviceCard = (() => {
    switch (device.state.kind) {
      case "checking":
        return null;
      case "unsupported":
        return <Notice icon={<BellOff className="h-6 w-6" />} title="Este navegador não recebe notificações">Instale o app ou use o Chrome/Safari atualizado.</Notice>;
      case "ios-needs-install":
        return (
          <Notice icon={<Smartphone className="h-6 w-6" />} title="No iPhone, instale o app primeiro">
            O iOS só permite notificações para apps instalados. Veja como em <Link to={paths.instalar} className="font-semibold text-[var(--match-navy)]">Instalar o app</Link>.
          </Notice>
        );
      case "denied":
        return (
          <Notice icon={<BellOff className="h-6 w-6" />} title="Notificações bloqueadas">
            Você bloqueou as notificações do BRL Match. Libere nas configurações do navegador (ou do app instalado) e volte aqui.
          </Notice>
        );
      case "off":
        return (
          <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
            <BellRing className="mx-auto h-9 w-9 text-[var(--match-navy)]" />
            <p className="mt-3 text-[15px] font-semibold">Saiba na hora quando alguém der match ou mandar mensagem</p>
            <PrimaryButton className="mt-4" onClick={device.enable} loading={device.busy}>
              Ativar notificações
            </PrimaryButton>
          </div>
        );
      case "on":
        return (
          <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <BellRing className="h-6 w-6 shrink-0 text-emerald-600" />
            <p className="flex-1 text-sm font-semibold">Notificações ativas neste aparelho</p>
            <button type="button" onClick={device.disable} disabled={device.busy} className="text-xs font-semibold text-[var(--match-grey-medium)]">
              Desativar
            </button>
          </div>
        );
    }
  })();

  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-[var(--match-page-bg)] pb-[max(24px,env(safe-area-inset-bottom))]">
      <ScreenHeader back={paths.perfil} title="Notificações" />
      <div className="space-y-5 px-4 pt-4">
        {deviceCard}
        <div className="divide-y divide-[var(--match-border)] overflow-hidden rounded-2xl bg-white shadow-sm">
          <PrefRow
            label="Novos matches"
            hint="Quando uma empresa der match em você ou o match virar mútuo"
            checked={current.push_matches}
            onChange={(v) => savePrefs.mutate({ ...current, push_matches: v })}
          />
          <PrefRow
            label="Mensagens"
            hint="Quando chegar mensagem nas suas conversas"
            checked={current.push_messages}
            onChange={(v) => savePrefs.mutate({ ...current, push_messages: v })}
          />
        </div>
        <p className="px-1 text-xs text-[var(--match-grey-medium)]">
          Os avisos por e-mail e WhatsApp continuam como sempre. Estas opções valem para todos os aparelhos em que você ativou as notificações.
        </p>
      </div>
    </div>
  );
}

function PrefRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{label}</p>
        <p className="text-xs text-[var(--match-grey-medium)]">{hint}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

function Notice({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <span className="shrink-0 text-[var(--match-navy)]">{icon}</span>
      <div>
        <p className="text-[15px] font-semibold">{title}</p>
        <p className="mt-1 text-sm text-[var(--match-grey-medium)]">{children}</p>
      </div>
    </div>
  );
}

// ── Instalar o app ──────────────────────────────────────────────────────────

export function InstallScreen() {
  const { paths } = useMatchNav();
  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-white pb-[max(24px,env(safe-area-inset-bottom))]">
      <ScreenHeader back={paths.perfil} title="Instalar o app" />
      <GuiaDeInstalacao />
    </div>
  );
}
