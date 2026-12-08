import { useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useLeaderContacts,
  useInviteDefinitiveLeader,
  useUpdateLeader,
  useBlockLeader,
  useUnblockLeader,
  type LeaderContact,
} from "@/hooks/core/useLeaderContacts";
import {
  useParticipants,
  useDonoAssumePilar,
  type ParticipantWithProfile,
} from "@/hooks/core/useParticipants";
import { useCoreMeetings } from "@/hooks/core/useCoreMeetings";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useClassifyLeaderPilar } from "@/hooks/core/useClassifyLeaderPilar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { PasswordStrengthMeter } from "@/components/ui/password-strength";
import { PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/password";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Crown,
  Loader2,
  Mail,
  Pencil,
  Send,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  PILARES,
  PILAR_LABELS,
  PILAR_DESCRICOES,
  type Pilar,
} from "@/lib/core-methodology";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PILAR_DOT_CLASSES: Record<Pilar, string> = {
  gestao: "bg-amber-400",
  pessoas: "bg-sky-400",
  operacao: "bg-violet-400",
  receita: "bg-emerald-400",
};

function isPilar(value: string | undefined): value is Pilar {
  return (
    !!value && (PILARES as readonly string[]).includes(value as Pilar)
  );
}

/**
 * Tela de convite definitivo de líder pra um pilar específico — momento 2
 * do fluxo metodológico (depois da imersão). O dono escolhe entre os
 * candidatos que entrevistou OU cadastra um líder novo (com validação AI
 * de descrição vs pilar do card). Submeter dispara
 * `useInviteDefinitiveLeader` que cria conta + acesso CORE + email de
 * set-password.
 *
 * Rota: /core/engagements/:engagementId/execucao/lider-definitivo/:pilar
 */
export default function ConvidarLiderDefinitivoPage() {
  const { engagementId, pilar: pilarParam } = useParams<{
    engagementId: string;
    pilar: string;
  }>();
  const navigate = useNavigate();
  const { isStaff, isOwner } = useCoreRole();
  const { isCS } = useAuthContext();
  // Confirmar líder é ação de escrita: consultor/admin/director ou o dono.
  // CS é staff porém somente-leitura — não confirma líder.
  const canManage = (isStaff && !isCS) || isOwner;

  // Pilar inválido → volta pra Execução Guiada.
  if (!engagementId || !isPilar(pilarParam)) {
    return (
      <Navigate
        to={`/core/engagements/${engagementId ?? ""}/execucao`}
        replace
      />
    );
  }
  const pilar: Pilar = pilarParam;

  if (!canManage) {
    return (
      <div className="space-y-6">
        <LiderDefinitivoHeader engagementId={engagementId} pilar={pilar} />
        <CoreEmptyState icon={Crown} className="max-w-2xl">
          {isCS
            ? "O CS acompanha em modo somente-leitura. A confirmação do líder definitivo é feita pelo consultor ou pelo dono da empresa."
            : "Apenas o dono da empresa ou o time BRL pode confirmar líderes definitivos."}
        </CoreEmptyState>
      </div>
    );
  }

  return (
    <ConvidarLiderDefinitivoContent
      engagementId={engagementId}
      pilar={pilar}
      onSuccess={() => navigate(`/core/engagements/${engagementId}/execucao`)}
    />
  );
}

/** Cabeçalho da página: a fase, o pilar e a volta para a Execução Guiada. */
function LiderDefinitivoHeader({
  engagementId,
  pilar,
}: {
  engagementId: string;
  pilar: Pilar;
}) {
  return (
    <CorePageHeader
      fase="execucao_guiada"
      back={{
        to: `/core/engagements/${engagementId}/execucao`,
        label: "Execução Guiada",
      }}
      title={`Líder de ${PILAR_LABELS[pilar]}`}
      description={PILAR_DESCRICOES[pilar]}
    >
      <p className="inline-flex items-center gap-2 pt-1 text-xs text-muted-foreground">
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", PILAR_DOT_CLASSES[pilar])}
          aria-hidden
        />
        Escolha quem responde por este pilar: você mesmo, um candidato da
        Imersão ou um líder novo.
      </p>
    </CorePageHeader>
  );
}

function ConvidarLiderDefinitivoContent({
  engagementId,
  pilar,
  onSuccess,
}: {
  engagementId: string;
  pilar: Pilar;
  onSuccess: () => void;
}) {
  const { data: cycle } = useActiveCycle(engagementId);
  const { data: contacts, isLoading: contactsLoading } =
    useLeaderContacts(engagementId);
  const { data: participants } = useParticipants(engagementId);
  const { data: meetings } = useCoreMeetings(cycle?.id, "entrevista_lider");
  const { data: engagement } = useEngagement(engagementId);
  const invite = useInviteDefinitiveLeader();
  const classify = useClassifyLeaderPilar();
  const donoAssume = useDonoAssumePilar();

  // O dono pode assumir o pilar ele mesmo (inclusive todos os pilares) —
  // sem convite nem conta nova: ele já é usuário do engagement.
  const { owner_user_id: ownerUserId, owner_name: ownerName } =
    (engagement ?? {}) as { owner_user_id?: string; owner_name?: string | null };
  const donoJaLidera =
    !!ownerUserId &&
    (participants ?? []).some(
      (p) =>
        p.user_id === ownerUserId &&
        p.active &&
        (p.pilar_responsavel ?? []).includes(pilar),
    );

  const [mode, setMode] = useState<"new" | "reuse" | null>(null);
  const [selectedContact, setSelectedContact] = useState<LeaderContact | null>(
    null,
  );
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [description, setDescription] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Todos os líderes deste pilar (ativos + bloqueados). Bloqueados ficam na
  // lista pra poder ser desbloqueados depois — política do produto é nunca
  // remover, só ativar/desativar.
  const allLeaders = useMemo(
    () =>
      (participants ?? [])
        .filter((p) => (p.pilar_responsavel ?? []).includes(pilar))
        .sort((a, b) => {
          // Ativos primeiro, depois bloqueados (por ordem de adição).
          if (a.active !== b.active) return a.active ? -1 : 1;
          return 0;
        }),
    [participants, pilar],
  );

  // Contatos da imersão classificados pra este pilar — não removidos e
  // não ainda promovidos.
  const reusableContacts = useMemo(() => {
    return (contacts ?? []).filter(
      (c) =>
        !c.removed_at &&
        c.status !== "promoted" &&
        c.cargo === pilar,
    );
  }, [contacts, pilar]);

  // Map contact_id → meeting status (pra rotular cada contato reusável).
  const meetingStatusByContact = useMemo(() => {
    const map = new Map<string, "ready" | "scheduled" | "awaiting">();
    for (const m of meetings ?? []) {
      if (!m.leader_contact_id) continue;
      if (m.extraction_status === "ready") {
        map.set(m.leader_contact_id, "ready");
      } else if (m.status === "scheduled" || m.status === "confirmed") {
        if (map.get(m.leader_contact_id) !== "ready") {
          map.set(m.leader_contact_id, "scheduled");
        }
      }
    }
    return map;
  }, [meetings]);

  function chooseContact(c: LeaderContact) {
    setMode("reuse");
    setSelectedContact(c);
    setFullName(c.full_name);
    setEmail(c.email);
    setPhone(c.phone ?? "");
    setDescription("");
    classify.reset();
    setEmailError(null);
    setFormError(null);
  }

  function startNew() {
    setMode("new");
    setSelectedContact(null);
    setFullName("");
    setEmail("");
    setPhone("");
    setDescription("");
    classify.reset();
    setEmailError(null);
    setFormError(null);
  }

  function validateEmailField(value: string): string | null {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return "Informe o e-mail do líder.";
    if (!EMAIL_RE.test(trimmed)) {
      return "E-mail inválido. Confira se está no formato nome@dominio.com.";
    }
    return null;
  }

  // Botão "Convidar" só habilita quando:
  //  - reuse: nome+email+contato selecionado válido (já passou pela
  //    classify-IA quando o contato foi criado na Imersão)
  //  - new:  nome+email+descrição + classify.state.kind==='valid' +
  //    classify.state.pilar === pilar do card
  const canSubmit = useMemo(() => {
    if (invite.isPending) return false;
    if (!fullName.trim()) return false;
    if (validateEmailField(email)) return false;
    if (mode === "reuse" && selectedContact) return true;
    if (mode === "new") {
      if (!description.trim() || description.trim().length < 10) return false;
      if (classify.state.state !== "valid") return false;
      if (classify.state.pilar !== pilar) return false;
      return true;
    }
    return false;
  }, [
    invite.isPending,
    fullName,
    email,
    mode,
    selectedContact,
    description,
    classify.state,
    pilar,
  ]);

  async function handleConfirm() {
    setConfirmOpen(false);
    setFormError(null);
    const eErr = validateEmailField(email);
    setEmailError(eErr);
    if (eErr) return;

    // Sanity: re-roda a IA se modo 'new' e estado não está valid (ex.: usuário
    // colou descrição e clicou direto sem blur).
    if (mode === "new" && classify.state.state !== "valid") {
      const verdict = await classify.validate(description);
      if (!verdict.valid || verdict.pilar !== pilar) {
        return;
      }
    }

    try {
      const result = await invite.mutateAsync({
        engagement_id: engagementId,
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        pilar,
        phone: phone.trim() || null,
        leader_contact_id: selectedContact?.id ?? null,
      });
      if (result.success) {
        onSuccess();
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Não foi possível enviar.";
      setFormError(message);
    }
  }

  return (
    <div className="space-y-6">
      <LiderDefinitivoHeader engagementId={engagementId} pilar={pilar} />

      {/* Líderes deste pilar (ativos + bloqueados) — ações de editar/bloquear/desbloquear */}
      <LeadersListCard
        engagementId={engagementId}
        pilar={pilar}
        leaders={allLeaders}
      />

      {/* O dono assume o pilar — sem convite, sem conta nova */}
      <CorePanel
        icon={Crown}
        iconClassName="text-amber-400"
        title="O dono assume este pilar"
        description={
          <>
            {ownerName ? `${ownerName} ` : "O dono da empresa "}
            assume a liderança de {PILAR_LABELS[pilar]} — sem convite nem conta
            nova. O dono pode liderar quantos pilares quiser, inclusive todos.
          </>
        }
      >
          {donoJaLidera ? (
            <Chip tone="amber">
              <Crown className="h-3 w-3" />
              O dono já lidera este pilar
            </Chip>
          ) : (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!ownerUserId || donoAssume.isPending}
                >
                  {donoAssume.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  ) : (
                    <Crown className="h-4 w-4 mr-1" />
                  )}
                  Dono assume {PILAR_LABELS[pilar]}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Confirmar o dono como líder de {PILAR_LABELS[pilar]}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {ownerName ?? "O dono"} passa a responder por este pilar na
                    Execução Guiada (tarefas, evidências e reuniões da área). Dá
                    para trocar depois, confirmando outro líder para o pilar.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      if (!ownerUserId) return;
                      donoAssume.mutate(
                        { engagementId, ownerUserId, pilar },
                        { onSuccess },
                      );
                    }}
                  >
                    Confirmar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
      </CorePanel>

      {/* Reaproveitar candidato da Imersão */}
      <CorePanel
        icon={UserCheck}
        title="Reaproveitar da Imersão"
        description="Líderes que você convidou para a entrevista neste pilar. Escolha um para preencher o convite com os dados dele."
      >
          {contactsLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : reusableContacts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
              Nenhum candidato da Imersão para {PILAR_LABELS[pilar]} ainda.
              Cadastre abaixo um líder novo.
            </p>
          ) : (
            <ul className="space-y-2">
              {reusableContacts.map((c) => {
                const status = meetingStatusByContact.get(c.id) ?? "awaiting";
                const isSelected = selectedContact?.id === c.id;
                return (
                  <li
                    key={c.id}
                    className={cn(
                      "rounded-lg border border-border bg-muted/20 px-3 py-2.5 flex items-center justify-between gap-3 flex-wrap",
                      isSelected && "border-primary ring-1 ring-primary/30",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {c.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {c.email}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip
                        tone={
                          status === "ready"
                            ? "green"
                            : status === "scheduled"
                              ? "blue"
                              : "neutral"
                        }
                      >
                        {status === "ready"
                          ? "Entrevistado"
                          : status === "scheduled"
                            ? "Entrevista agendada"
                            : "Aguardando agendamento"}
                      </Chip>
                      <Button
                        size="sm"
                        variant={isSelected ? "default" : "outline"}
                        onClick={() => chooseContact(c)}
                      >
                        {isSelected ? "Selecionado" : "Usar este líder"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
      </CorePanel>

      {/* Cadastrar líder novo */}
      <CorePanel
        icon={Mail}
        title="Cadastrar líder novo"
        description={
          <>
            Preencha os dados de um líder que ainda não está no acompanhamento.
            A descrição é validada por IA para confirmar que ele se encaixa em{" "}
            {PILAR_LABELS[pilar]}.
          </>
        }
      >
          {mode !== "new" ? (
            <Button variant="outline" size="sm" onClick={startNew}>
              Cadastrar novo líder
            </Button>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (canSubmit) setConfirmOpen(true);
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="new-full-name">Nome completo</Label>
                <Input
                  id="new-full-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-email">E-mail</Label>
                <Input
                  id="new-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  onBlur={() => setEmailError(validateEmailField(email))}
                  required
                  aria-invalid={emailError ? "true" : undefined}
                />
                {emailError ? (
                  <p className="text-[11px] text-destructive">{emailError}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-phone">Telefone (opcional)</Label>
                <Input
                  id="new-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(00) 00000-0000"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-description">
                  O que essa pessoa faz na empresa?
                </Label>
                <Textarea
                  id="new-description"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (classify.state.state !== "idle") classify.reset();
                    if (formError) setFormError(null);
                  }}
                  onBlur={(e) => {
                    const value = e.target.value.trim();
                    if (!value) return;
                    void classify.validate(value);
                  }}
                  rows={3}
                  required
                  placeholder={`Ex.: ${descricaoExemploPara(pilar)}`}
                  aria-invalid={
                    classify.state.state === "invalid" ? "true" : undefined
                  }
                />
                <ClassifyFeedback pilarDoCard={pilar} state={classify.state} />
              </div>

              {formError ? (
                <p className="text-sm text-destructive flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4" />
                  {formError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setMode(null)}
                >
                  Voltar
                </Button>
                <AlertDialog
                  open={confirmOpen}
                  onOpenChange={setConfirmOpen}
                >
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      disabled={!canSubmit}
                      onClick={() => setConfirmOpen(true)}
                    >
                      {invite.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <Send className="h-4 w-4 mr-2" />
                      )}
                      Convidar e enviar email
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        Confirmar líder definitivo de {PILAR_LABELS[pilar]}?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {fullName.trim()} ({email.trim()}) vai receber um email
                        pra definir senha e vai ter acesso ao CORE como líder
                        deste pilar. Essa ação cria conta na plataforma.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction onClick={handleConfirm}>
                        Confirmar e enviar
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </form>
          )}
      </CorePanel>

      {/* Submit bar pra modo reuse (form simples) */}
      {mode === "reuse" && selectedContact ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/[0.06] px-5 py-4">
            <div className="min-w-0 text-sm">
              <p className="font-medium">
                Confirmar {selectedContact.full_name} como líder de{" "}
                {PILAR_LABELS[pilar]}?
              </p>
              <p className="text-xs text-muted-foreground">
                Ele já passou pela validação de pilar na Imersão. Ao confirmar,
                vai receber email pra definir senha.
              </p>
            </div>
            <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
              <AlertDialogTrigger asChild>
                <Button disabled={!canSubmit} onClick={() => setConfirmOpen(true)}>
                  {invite.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Send className="h-4 w-4 mr-2" />
                  )}
                  Convidar e enviar email
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Confirmar líder definitivo de {PILAR_LABELS[pilar]}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {selectedContact.full_name} ({selectedContact.email}) vai
                    receber um email pra definir senha e ter acesso ao CORE.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={handleConfirm}>
                    Confirmar e enviar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        </div>
      ) : null}
    </div>
  );
}

function ClassifyFeedback({
  pilarDoCard,
  state,
}: {
  pilarDoCard: Pilar;
  state: ReturnType<typeof useClassifyLeaderPilar>["state"];
}) {
  if (state.state === "idle") {
    return (
      <p className="text-[11px] text-muted-foreground">
        Descreva em uma ou duas frases o que essa pessoa faz. A IA vai
        confirmar se encaixa em {PILAR_LABELS[pilarDoCard]}.
      </p>
    );
  }
  if (state.state === "checking") {
    return (
      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
        <Loader2 className="h-3 w-3 animate-spin" />
        Verificando...
      </p>
    );
  }
  if (state.state === "valid") {
    if (state.pilar === pilarDoCard) {
      return (
        <p className="text-[11px] text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="h-3 w-3" />
          Compatível com {PILAR_LABELS[pilarDoCard]}.
        </p>
      );
    }
    return (
      <p className="text-[11px] text-destructive flex items-center gap-1.5">
        <AlertCircle className="h-3 w-3" />
        Essa descrição parece de {PILAR_LABELS[state.pilar]}, não{" "}
        {PILAR_LABELS[pilarDoCard]}. Detalhe melhor ou volte e escolha o card
        certo.
      </p>
    );
  }
  return (
    <p className="text-[11px] text-destructive flex items-center gap-1.5">
      <AlertCircle className="h-3 w-3" />
      {state.message}
    </p>
  );
}

/**
 * Lista os líderes ativos do pilar com ações de Editar (nome/email/senha) e
 * Bloquear (revoga acesso, mantém conta). Mostrado no topo da página
 * substituindo o card antigo "Você já tem um líder". Vazio quando nenhum
 * líder ainda foi promovido pra este pilar.
 */
function LeadersListCard({
  engagementId,
  pilar,
  leaders,
}: {
  engagementId: string;
  pilar: Pilar;
  leaders: ParticipantWithProfile[];
}) {
  const [editTarget, setEditTarget] = useState<ParticipantWithProfile | null>(
    null,
  );
  const [blockTarget, setBlockTarget] = useState<ParticipantWithProfile | null>(
    null,
  );
  const [unblockTarget, setUnblockTarget] =
    useState<ParticipantWithProfile | null>(null);

  // Reenvio do convite: re-roda useInviteDefinitiveLeader (idempotente —
  // reusa a conta, regera um link novo de set-password apontando pra
  // /core/reset-password e reenvia o email CORE). Útil quando o líder
  // perdeu o email ou clicou num link velho/expirado.
  const resend = useInviteDefinitiveLeader();
  const [resendingId, setResendingId] = useState<string | null>(null);

  async function handleResend(l: ParticipantWithProfile) {
    if (!l.email) return;
    const pilares = (l.pilar_responsavel ?? []).filter(isPilar);
    setResendingId(l.id);
    try {
      await resend.mutateAsync({
        engagement_id: engagementId,
        full_name: l.full_name ?? l.email,
        email: l.email,
        pilar: pilares.length > 0 ? pilares : pilar,
        phone: null,
        leader_contact_id: null,
      });
    } catch {
      // useInviteDefinitiveLeader já mostra um toast de erro.
    } finally {
      setResendingId(null);
    }
  }

  if (leaders.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-border px-5 py-4 text-sm">
        <Crown className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
        <div>
          <p className="font-medium">
            Nenhum líder definitivo de {PILAR_LABELS[pilar]} ainda.
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Cadastre abaixo ou aproveite um candidato da Imersão.
          </p>
        </div>
      </div>
    );
  }

  const activeCount = leaders.filter((l) => l.active).length;
  const blockedCount = leaders.length - activeCount;

  return (
    <>
      <CorePanel
        icon={Crown}
        iconClassName="text-amber-400"
        title={`Líderes de ${PILAR_LABELS[pilar]}`}
        description="Editar atualiza nome, e-mail e senha. Bloquear tira o acesso à plataforma — a conta continua existindo (nunca excluímos) e pode ser desbloqueada depois."
        action={
          blockedCount > 0 ? (
            <Chip tone="neutral">
              {activeCount} ativo{activeCount === 1 ? "" : "s"} ·{" "}
              {blockedCount} bloqueado{blockedCount === 1 ? "" : "s"}
            </Chip>
          ) : undefined
        }
      >
          <ul className="space-y-2">
            {leaders.map((l) => {
              const blocked = !l.active;
              return (
                <li
                  key={l.id}
                  className={cn(
                    "rounded-lg border px-3 py-2.5 flex items-center justify-between gap-3 flex-wrap transition-opacity",
                    blocked
                      ? "bg-muted/30 border-muted opacity-70"
                      : "border-border bg-muted/20",
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p
                        className={cn(
                          "text-sm font-medium truncate",
                          blocked && "line-through text-muted-foreground",
                        )}
                      >
                        {l.full_name ?? "Líder"}
                      </p>
                      {blocked ? <Chip tone="red">Bloqueado</Chip> : null}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {l.email ?? "email não disponível"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!blocked ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleResend(l)}
                        disabled={resend.isPending && resendingId === l.id}
                      >
                        {resend.isPending && resendingId === l.id ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Reenviar convite
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditTarget(l)}
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1.5" />
                      Editar
                    </Button>
                    {blocked ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                        onClick={() => setUnblockTarget(l)}
                      >
                        <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                        Desbloquear
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
                        onClick={() => setBlockTarget(l)}
                      >
                        <Ban className="h-3.5 w-3.5 mr-1.5" />
                        Bloquear
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
      </CorePanel>

      {editTarget ? (
        <EditLeaderDialog
          engagementId={engagementId}
          leader={editTarget}
          open={!!editTarget}
          onOpenChange={(o) => !o && setEditTarget(null)}
        />
      ) : null}

      {blockTarget ? (
        <BlockLeaderDialog
          engagementId={engagementId}
          leader={blockTarget}
          open={!!blockTarget}
          onOpenChange={(o) => !o && setBlockTarget(null)}
        />
      ) : null}

      {unblockTarget ? (
        <UnblockLeaderDialog
          engagementId={engagementId}
          leader={unblockTarget}
          open={!!unblockTarget}
          onOpenChange={(o) => !o && setUnblockTarget(null)}
        />
      ) : null}
    </>
  );
}

/**
 * Modal de edição do líder. Permite trocar nome, email, senha e os pilares
 * pelos quais o líder é responsável (um líder pode acumular pilares).
 * Senha opcional — só envia se o dono digitou + confirmou. Quando o email
 * muda, a edge function reenvia o link de "definir senha" pro endereço
 * novo (o link antigo deixa de funcionar).
 */
function EditLeaderDialog({
  engagementId,
  leader,
  open,
  onOpenChange,
}: {
  engagementId: string;
  leader: ParticipantWithProfile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateLeader();
  const [fullName, setFullName] = useState(leader.full_name ?? "");
  const [email, setEmail] = useState(leader.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const initialPilares = useMemo<Pilar[]>(
    () => ((leader.pilar_responsavel ?? []) as Pilar[]).filter(isPilar),
    [leader.pilar_responsavel],
  );
  const [pilares, setPilares] = useState<Pilar[]>(initialPilares);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setFullName(leader.full_name ?? "");
    setEmail(leader.email ?? "");
    setPassword("");
    setConfirmPassword("");
    setPilares(initialPilares);
    setError(null);
  }

  function togglePilar(p: Pilar) {
    setPilares((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p],
    );
  }

  const emailWillChange =
    email.trim().toLowerCase() !== (leader.email ?? "").toLowerCase();

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const nameTrim = fullName.trim();
    const emailTrim = email.trim().toLowerCase();

    if (!nameTrim) {
      setError("Nome não pode ficar vazio.");
      return;
    }
    if (!emailTrim || !EMAIL_RE.test(emailTrim)) {
      setError("Email inválido.");
      return;
    }
    if (password || confirmPassword) {
      const { valid, errors } = validatePassword(password, {
        email: emailTrim,
        name: nameTrim,
      });
      if (!valid) {
        setError(errors[0]);
        return;
      }
      if (password !== confirmPassword) {
        setError("As senhas não coincidem.");
        return;
      }
    }
    if (pilares.length === 0) {
      setError("Selecione pelo menos um pilar pelo qual o líder é responsável.");
      return;
    }

    const payload: {
      engagement_id: string;
      user_id: string;
      full_name?: string;
      email?: string;
      password?: string;
      pilar_responsavel?: Pilar[] | null;
    } = {
      engagement_id: engagementId,
      user_id: leader.user_id,
    };
    if (nameTrim !== (leader.full_name ?? "")) {
      payload.full_name = nameTrim;
    }
    if (emailTrim !== (leader.email ?? "").toLowerCase()) {
      payload.email = emailTrim;
    }
    if (password) {
      payload.password = password;
    }
    const pilaresChanged =
      pilares.length !== initialPilares.length ||
      pilares.some((p) => !initialPilares.includes(p));
    if (pilaresChanged) {
      payload.pilar_responsavel = pilares;
    }

    if (
      !payload.full_name &&
      !payload.email &&
      !payload.password &&
      payload.pilar_responsavel === undefined
    ) {
      setError("Nada pra atualizar — altere algum campo.");
      return;
    }

    try {
      await update.mutateAsync(payload);
      onOpenChange(false);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar.");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar líder</DialogTitle>
          <DialogDescription>
            Atualiza o cadastro do líder neste acompanhamento. Senha em branco
            mantém a senha atual.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="edit-name">Nome completo</Label>
            <Input
              id="edit-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-email">E-mail</Label>
            <Input
              id="edit-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {emailWillChange ? (
              <p className="text-[11px] text-amber-300 flex items-start gap-1.5">
                <Mail className="h-3 w-3 mt-0.5 shrink-0" />
                Como o email mudou, a gente vai mandar um novo link de "definir
                senha" pro endereço novo. O link antigo deixa de funcionar.
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label>Pilares pelos quais o líder é responsável</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {PILARES.map((p) => {
                const checked = pilares.includes(p);
                return (
                  <label
                    key={p}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2.5 py-1.5 cursor-pointer text-sm transition-colors",
                      checked
                        ? "border-primary bg-primary/5"
                        : "border-input hover:bg-muted/40",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePilar(p)}
                      className="h-3.5 w-3.5"
                    />
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        PILAR_DOT_CLASSES[p],
                      )}
                      aria-hidden
                    />
                    {PILAR_LABELS[p]}
                  </label>
                );
              })}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Um líder pode acumular mais de um pilar (ex.: Financeiro + Gestão).
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-pass">Nova senha (opcional)</Label>
              <Input
                id="edit-pass"
                type="password"
                placeholder={`Mín. ${PASSWORD_MIN_LENGTH} caracteres`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-pass-confirm">Confirmar senha</Label>
              <Input
                id="edit-pass-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          </div>
          <PasswordStrengthMeter
            password={password}
            email={email}
            name={fullName}
          />
          <p className="text-[11px] text-muted-foreground">
            Trocar a senha aqui faz o login antigo do líder parar de funcionar.
            Ele entra com a nova senha que você definir.
          </p>
          {error ? (
            <p className="text-sm text-destructive flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4" />
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Confirmação de bloqueio — revoga o acesso do líder à plataforma. A conta
 * continua existindo (nunca excluímos), só desativa a participation +
 * revoga product_access do CORE.
 */
function BlockLeaderDialog({
  engagementId,
  leader,
  open,
  onOpenChange,
}: {
  engagementId: string;
  leader: ParticipantWithProfile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const block = useBlockLeader();

  async function handleBlock() {
    try {
      await block.mutateAsync({
        engagement_id: engagementId,
        user_id: leader.user_id,
      });
      onOpenChange(false);
    } catch {
      // toast já tratado pelo hook
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Ban className="h-5 w-5 text-destructive" />
            Bloquear {leader.full_name ?? "este líder"}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            O líder vai perder acesso a este acompanhamento do CORE e não vai
            conseguir logar mais. A conta dele continua existindo (pode ser
            reativada depois reconvocando). Esta ação não exclui dados.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={block.isPending}>
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              void handleBlock();
            }}
            disabled={block.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {block.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Ban className="h-4 w-4 mr-2" />
            )}
            Bloquear líder
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Confirmação de desbloqueio — reativa o líder no engagement e devolve
 * `product_access` do CORE (revoked_at = null). Idempotente do lado da
 * edge function (`core-manage-leader` action `unblock`).
 */
function UnblockLeaderDialog({
  engagementId,
  leader,
  open,
  onOpenChange,
}: {
  engagementId: string;
  leader: ParticipantWithProfile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const unblock = useUnblockLeader();

  async function handleUnblock() {
    try {
      await unblock.mutateAsync({
        engagement_id: engagementId,
        user_id: leader.user_id,
      });
      onOpenChange(false);
    } catch {
      // toast já tratado pelo hook
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            Desbloquear {leader.full_name ?? "este líder"}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            O líder vai voltar a ter acesso a este acompanhamento do CORE e à
            plataforma. Se a senha foi esquecida no meio-tempo, use o botão
            “Editar” pra definir uma nova.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={unblock.isPending}>
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              void handleUnblock();
            }}
            disabled={unblock.isPending}
            className="bg-emerald-600 text-white hover:bg-emerald-600/90"
          >
            {unblock.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <ShieldCheck className="h-4 w-4 mr-2" />
            )}
            Desbloquear líder
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function descricaoExemploPara(pilar: Pilar): string {
  switch (pilar) {
    case "gestao":
      return "Acompanha indicadores financeiros e conduz a rotina de reuniões de gestão.";
    case "pessoas":
      return "Cuida da estrutura, contratações e desenvolvimento do time.";
    case "operacao":
      return "Gerencia processos de produção/entrega e padronização operacional.";
    case "receita":
      return "Lidera o comercial: prospecção, conversão e previsibilidade de receita.";
  }
}
