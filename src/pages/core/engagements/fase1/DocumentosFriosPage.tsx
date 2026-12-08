import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Brain,
  Check,
  CheckCircle2,
  Circle,
  Download,
  FolderInput,
  Info,
  Loader2,
  MessageSquareText,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { useConsultantSpecialties } from "@/hooks/useConsultantSpecialties";
import { pilaresDeEspecialidades } from "@/lib/consultant-specialties";
import { DOC_FOCUS_PARAMS } from "@/lib/core/doc-focus-link";
import {
  DOC_PILAR_LABELS,
  type DocPilar,
} from "@/lib/core-consultant-attention";
import {
  isEvaluated,
  isNotAvailableMarker,
  tallyDocValidation,
  openOnboardingDocument,
  splitSlotDocuments,
  useApproveDocument,
  useConcludeDocValidation,
  useMoveDocument,
  useScoreDocument,
  type DocumentSubScore,
  useDeleteOnboardingDocument,
  useScoredDocumentIds,
  useMarkSlotNotAvailable,
  useOnboardingDocuments,
  useRejectDocument,
  useReopenDocument,
  useUnmarkSlotNotAvailable,
  useUploadOnboardingDocument,
  type OnboardingDocument,
} from "@/hooks/core/useOnboardingDocuments";
import {
  SUBCRITERIOS_BY_PILAR,
  SUBCRITERIO_LABELS,
  SUBCRITERIO_DESCRICOES,
} from "@/lib/core-methodology";
import { SLOT_PILAR } from "@/lib/core-consultant-attention";
import {
  ACTIVE_SLOTS,
  ONBOARDING_DOCUMENT_SLOTS,
  ONBOARDING_SECTIONS,
  ALL_SLOT_IDS,
  SLOT_LABEL,
  type OnboardingDocumentSlot,
  type OnboardingDocumentSlotId,
  type OnboardingSectionId,
} from "@/data/core/onboarding-documents";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { Chip } from "@/components/core/ui/dense";

const PILAR_BADGE: Record<OnboardingDocumentSlot["pilar"], string> = {
  financeiro: "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30",
  gestao: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
  pessoas: "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30",
  receita: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
  operacao: "bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30",
};

const PILAR_LABEL: Record<OnboardingDocumentSlot["pilar"], string> = {
  financeiro: "Financeiro",
  gestao: "Gestão",
  pessoas: "Pessoas",
  receita: "Receita",
  operacao: "Operação",
};

const INTRO_DOCUMENTOS =
  "Os arquivos que ajudam o time BRL a conhecer os números e a rotina da empresa antes da sua entrevista. Navegue pelas seções e envie cada documento na categoria certa — dá para mandar mais de um arquivo por categoria.";

/** Busca sem acento: "operacao" acha "Operação". Mesma normalização do
 * SegmentCombobox — a lista de categorias é cheia de acento. */
const normalizeText = (s: string): string =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileExtension(name: string): string {
  const i = name.lastIndexOf(".");
  if (i === -1) return "FILE";
  return name.slice(i + 1).toUpperCase().slice(0, 4);
}

/**
 * `embedded` = true when this page is rendered inside the Imersão wizard
 * OR dentro do CoreEmpresaDetalhe (aba "Documentos da Imersão"). Em
 * embedded mode escondemos o back button + title e dropamos o outer
 * width cap.
 * `viewOnly` = true when uploads/deletes should be disabled (regardless of
 * embedded). Falls back to the `?view=1` URL flag when not provided.
 * `engagementId` (prop) = override do useParams. Necessário quando o
 * componente é usado fora de uma rota /core/engagements/:engagementId
 * (ex: CoreEmpresaDetalhe).
 * `staffReview` = true nos embeds em que quem opera é a equipe — habilita a
 * análise do consultor (aprovar/reprovar + nota + "Concluir validação").
 * Hoje são dois: o console de Empresas (`ImersaoPanel`) e a aba Documentos da
 * rota da Imersão, onde o consultor está quando o cliente envia os arquivos.
 * Quem liga a flag é sempre o chamador, e sempre atrás de um gate por staff —
 * nas rotas do portal do cliente ela chega `false`.
 */
export default function DocumentosFriosPage({
  embedded = false,
  viewOnly: viewOnlyProp,
  engagementId: engagementIdProp,
  staffReview = false,
}: {
  embedded?: boolean;
  viewOnly?: boolean;
  engagementId?: string;
  staffReview?: boolean;
} = {}) {
  const params = useParams<{ engagementId: string }>();
  const engagementId = engagementIdProp ?? params.engagementId;
  const [searchParams] = useSearchParams();
  const viewOnly =
    viewOnlyProp !== undefined
      ? viewOnlyProp
      : searchParams.get("view") === "1";
  const { isOwner, isStaff, isLeader } = useCoreRole();
  const canUpload = !viewOnly && (isOwner || isStaff || isLeader);

  // Especialidade do consultor logado → pilares que ele cobre. Alimenta só o
  // aviso "documento de outra área" na revisão; ninguém é bloqueado por isso.
  const { user } = useAuthContext();
  const { data: minhasEspecialidades = [] } = useConsultantSpecialties(
    user?.id,
    { enabled: !!user?.id && staffReview },
  );
  const meusPilares = useMemo(
    () => pilaresDeEspecialidades(minhasEspecialidades),
    [minhasEspecialidades],
  );

  const { data: engagement } = useEngagement(engagementId);
  const { data: cycle } = useActiveCycle(engagementId);
  const { data: documents, isLoading } = useOnboardingDocuments(engagementId);

  const [activeSection, setActiveSection] = useState<OnboardingSectionId>(
    ONBOARDING_SECTIONS[0].id,
  );

  /**
   * "Ir até o documento" a partir da lista do card de validação. A categoria
   * pendente quase nunca está na seção aberta — sem isso o consultor lê o nome
   * e ainda precisa caçar entre 38 cards em 5 seções.
   *
   * Dois estados porque são duas etapas: `scrollToSlot` é o alvo pendente
   * (consumido assim que o card existe no DOM) e `highlightedSlot` é o anel
   * que fica alguns segundos, senão a página só pula e o consultor não sabe
   * onde parou.
   */
  const [scrollToSlot, setScrollToSlot] =
    useState<OnboardingDocumentSlotId | null>(null);
  const [highlightedSlot, setHighlightedSlot] =
    useState<OnboardingDocumentSlotId | null>(null);

  function goToSlot(slotId: OnboardingDocumentSlotId) {
    const section = ONBOARDING_DOCUMENT_SLOTS.find(
      (s) => s.id === slotId,
    )?.section;
    // Trocar de seção e marcar o alvo no mesmo handler: o React agrupa as duas
    // atualizações, então quando o efeito roda o card já está renderizado.
    if (section) setActiveSection(section);
    setScrollToSlot(slotId);
    setHighlightedSlot(slotId);
  }

  useEffect(() => {
    if (!scrollToSlot) return;
    document
      .getElementById(`slot-${scrollToSlot}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    setScrollToSlot(null);
  }, [scrollToSlot]);

  /**
   * Chegada pelo deep-link da fila de pendências (?doc=<slot>). Só na montagem:
   * depois disso o consultor navega sozinho e reagir ao parâmetro de novo o
   * jogaria de volta pro mesmo card a cada troca de seção.
   */
  const focusSlotParam = searchParams.get(DOC_FOCUS_PARAMS.slot);
  useEffect(() => {
    if (!focusSlotParam) return;
    const alvo = ONBOARDING_DOCUMENT_SLOTS.find((s) => s.id === focusSlotParam);
    if (alvo) goToSlot(alvo.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!highlightedSlot) return;
    const t = setTimeout(() => setHighlightedSlot(null), 2600);
    return () => clearTimeout(t);
  }, [highlightedSlot]);

  const documentsBySlot = useMemo(() => {
    const map = new Map<OnboardingDocumentSlotId, OnboardingDocument[]>();
    for (const slot of ONBOARDING_DOCUMENT_SLOTS) map.set(slot.id, []);
    for (const doc of documents ?? []) {
      const list = map.get(doc.slot as OnboardingDocumentSlotId);
      if (list) list.push(doc);
    }
    return map;
  }, [documents]);

  // Qualquer linha resolve o slot: arquivo (mesmo reprovado — reprovar é
  // avaliar, o cliente não reenvia) ou o marker "não possui".
  const requiredFilled = ALL_SLOT_IDS.filter(
    (id) => (documentsBySlot.get(id) ?? []).length > 0,
  ).length;

  // Slots visible in the current section (skip deprecated legacy slots unless
  // there's a prior upload bound to one — then we show it inside its section
  // so the user can still see/delete it).
  const sectionSlots = useMemo(() => {
    return ACTIVE_SLOTS.filter((s) => s.section === activeSection).concat(
      ONBOARDING_DOCUMENT_SLOTS.filter(
        (s) =>
          s.deprecated &&
          s.section === activeSection &&
          (documentsBySlot.get(s.id)?.length ?? 0) > 0,
      ),
    );
  }, [activeSection, documentsBySlot]);

  // Per-section counters for the nav bar badges (required filled / required total).
  const sectionStats = useMemo(() => {
    const stats = new Map<
      OnboardingSectionId,
      { required: number; filled: number; uploads: number }
    >();
    for (const section of ONBOARDING_SECTIONS) {
      stats.set(section.id, { required: 0, filled: 0, uploads: 0 });
    }
    for (const slot of ACTIVE_SLOTS) {
      const s = stats.get(slot.section)!;
      const docs = documentsBySlot.get(slot.id) ?? [];
      // Todo slot precisa ser resolvido (arquivo OU "não possui") pra concluir
      // a Imersão — não só os obrigatórios. Espelha core-confirm-imersao-docs.
      s.required += 1;
      if (docs.length > 0) s.filled += 1;
      // Markers "não possui" não são arquivos — fora do contador de uploads.
      s.uploads += docs.filter((d) => !isNotAvailableMarker(d)).length;
    }
    return stats;
  }, [documentsBySlot]);

  return (
    <div className={cn(embedded ? "space-y-5" : "max-w-5xl space-y-6")}>
      {!embedded ? (
        <CorePageHeader
          fase="imersao"
          back={{
            to: `/core/engagements/${engagementId}/imersao`,
            label: "Imersão",
          }}
          title="Documentos do negócio"
          description={INTRO_DOCUMENTOS}
          actions={
            <Chip tone="neutral" className="text-[11px] tabular-nums">
              {requiredFilled} / {ALL_SLOT_IDS.length} documentos
            </Chip>
          }
        />
      ) : null}

      <div className="space-y-3">
        {embedded ? (
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <p className="text-muted-foreground text-sm max-w-2xl">
              {INTRO_DOCUMENTOS}
            </p>
            <Chip tone="neutral" className="text-[11px] tabular-nums">
              {requiredFilled} / {ALL_SLOT_IDS.length} documentos
            </Chip>
          </div>
        ) : null}

        <div
          className={cn(
            "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs",
            viewOnly
              ? "border-primary/30 bg-primary/[0.06] text-primary"
              : "border-border bg-muted/30 text-muted-foreground",
          )}
        >
          <Info className="h-4 w-4 flex-none mt-0.5" />
          <p>
            {viewOnly ? (
              <>
                <span className="font-semibold">Modo visualização:</span>{" "}
                você está revisando os documentos já enviados. Para alterar,
                volte à Imersão pela etapa correspondente.
              </>
            ) : (
              "Os arquivos ficam restritos ao seu acompanhamento: você (dono ou líder) e o time interno conseguem acessar. Documentos enviados por engano podem ser removidos pelo próprio autor."
            )}
          </p>
        </div>
      </div>

      <SectionNav
        active={activeSection}
        onChange={setActiveSection}
        stats={sectionStats}
      />

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : sectionSlots.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Nenhum documento configurado nesta seção.
        </p>
      ) : (
        <div className="space-y-4">
          {sectionSlots.map((slot) => (
            <SlotCard
              key={slot.id}
              slot={slot}
              documents={documentsBySlot.get(slot.id) ?? []}
              engagementId={engagementId!}
              cycleId={cycle?.id ?? null}
              canUpload={canUpload}
              isStaff={staffReview}
              canDeleteOwn={isOwner && !viewOnly}
              meusPilares={meusPilares}
              highlighted={highlightedSlot === slot.id}
            />
          ))}
        </div>
      )}

      {/* Fechamento da etapa pelo consultor. Só na revisão de staff — o
          cliente tem o "Concluir esta etapa" dele (imersao_docs_confirmed_at). */}
      {staffReview && engagementId ? (
        <ConcluirValidacaoCard
          engagementId={engagementId}
          documents={documents ?? []}
          validatedAt={cycle?.imersao_docs_validated_at ?? null}
          onGoToSlot={goToSlot}
        />
      ) : null}

      {!engagement ? null : (
        <p className="text-xs text-muted-foreground">
          {engagement.company_name ?? "Empresa"} · ciclo{" "}
          {cycle?.cycle_number ?? "—"}
        </p>
      )}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────── */

/**
 * "Concluir validação dos documentos" — o fechamento explícito da etapa pelo
 * consultor, último critério de `core.fase_complete('imersao')`.
 *
 * Antes a fase virava sozinha na aprovação do último arquivo, o que tirava do
 * consultor a chance de revisar o conjunto e transformava qualquer aprovação
 * equivocada num avanço imediato de fase.
 *
 * As duas condições espelham o que `core-conclude-doc-validation` revalida no
 * servidor (aqui é só a visão — o gate de verdade é lá):
 *   1. todo slot com arquivo tem uma versão aprovada;
 *   2. toda aprovação tem ao menos uma nota (§B4 — nota de documento vence a
 *      narrativa, e aprovar sem nota já deixou 43 ciclos calculados sem a
 *      evidência de maior peso; ver migration 20260729120000).
 */
function ConcluirValidacaoCard({
  engagementId,
  documents,
  validatedAt,
  onGoToSlot,
}: {
  engagementId: string;
  documents: OnboardingDocument[];
  validatedAt: string | null;
  /** Abre a seção da categoria e rola até o card dela. */
  onGoToSlot: (slot: OnboardingDocumentSlotId) => void;
}) {
  const conclude = useConcludeDocValidation();

  // Markers "não possuo" (sem arquivo) não entram: não há o que validar nelas.
  const fileDocs = useMemo(
    () => documents.filter((d) => !isNotAvailableMarker(d) && d.file_path),
    [documents],
  );
  const approvedDocs = useMemo(
    () => fileDocs.filter((d) => d.analysis_status === "approved"),
    [fileDocs],
  );
  const { data: scoredIds } = useScoredDocumentIds(
    useMemo(() => approvedDocs.map((d) => d.id), [approvedDocs]),
  );

  // Trava só o que o consultor ainda não decidiu: aprovado e reprovado são os
  // dois desfechos de uma avaliação. Regra única em `tallyDocValidation`.
  const tally = useMemo(() => tallyDocValidation(documents), [documents]);
  const totalSlots = tally.total;
  const approvedSlots = tally.resolved;

  /**
   * Quais categorias travam, pelo nome e com a seção onde achá-las. Antes o
   * card só dizia "faltam N categorias": o consultor via o contador parado e
   * não tinha como descobrir QUAL das 38 era — teria que abrir seção por
   * seção.
   */
  const pendentes = useMemo(
    () =>
      tally.pendingSlots.map((slot) => {
        const section = ONBOARDING_DOCUMENT_SLOTS.find(
          (s) => s.id === slot,
        )?.section;
        const secao = ONBOARDING_SECTIONS.find((s) => s.id === section)?.label;
        const label = SLOT_LABEL[slot as OnboardingDocumentSlotId] ?? slot;
        // Os arquivos que faltam decidir, nominalmente: a categoria diz onde
        // ir, o nome do arquivo diz o que abrir.
        const arquivos = fileDocs
          .filter((d) => d.slot === slot && !isEvaluated(d))
          .map((d) => d.file_name)
          .filter((n): n is string => !!n);
        return {
          slot: slot as OnboardingDocumentSlotId,
          texto: secao ? `${label} (${secao})` : label,
          arquivos,
        };
      }),
    [tally.pendingSlots, fileDocs],
  );

  const unscored = approvedDocs.filter((d) => !(scoredIds?.has(d.id) ?? false));
  // Zero arquivos conta como avaliado: se o cliente resolveu todos os slots com
  // "não possuo", não há o que validar e o consultor precisa poder fechar. Exigir
  // totalSlots > 0 aqui prenderia esse ciclo na Imersão para sempre.
  const allApproved = tally.pendingSlots.length === 0;
  const ready = allApproved && unscored.length === 0;

  if (validatedAt) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3">
        <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-emerald-400" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium text-emerald-300">
            Validação dos documentos concluída
          </p>
          <p className="text-xs text-muted-foreground">
            {format(new Date(validatedAt), "dd MMM yyyy, HH:mm", { locale: ptBR })}
            {" · "}
            Reabrir a avaliação de qualquer documento volta esta etapa para
            pendente.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card px-5 py-4 space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-semibold">Concluir validação dos documentos</p>
        <p className="text-xs text-muted-foreground">
          Fecha a etapa de documentos da Imersão. Enquanto não for concluída, a
          fase não avança para o Diagnóstico — mesmo com tudo aprovado.
        </p>
      </div>

      <ul className="space-y-1 text-xs">
        <li className="flex items-center gap-2">
          {allApproved ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          ) : (
            <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className={allApproved ? "" : "text-muted-foreground"}>
            Todos os documentos avaliados
          </span>
          <span className="tabular-nums text-muted-foreground">
            {approvedSlots}/{totalSlots}
          </span>
        </li>
        <li className="flex items-center gap-2">
          {unscored.length === 0 && approvedDocs.length > 0 ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          ) : (
            <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className={unscored.length === 0 ? "" : "text-muted-foreground"}>
            Todo aprovado com nota
          </span>
          <span className="tabular-nums text-muted-foreground">
            {approvedDocs.length - unscored.length}/{approvedDocs.length}
          </span>
        </li>
      </ul>

      {totalSlots === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhum arquivo enviado — o cliente marcou "não possuo" em todas as
          categorias. Não há nada a validar; concluir apenas confirma isso e
          libera a fase.
        </p>
      ) : !allApproved ? (
        <div className="space-y-1.5 text-xs text-muted-foreground">
          <p>
            {pendentes.length === 1
              ? "Falta 1 categoria"
              : `Faltam ${pendentes.length} categorias`}{" "}
            com documento que você ainda não avaliou. Aprove ou reprove os
            arquivos — reprovar também conta como avaliado, o documento só não
            entra na nota.
          </p>
          <ul className="space-y-1">
            {pendentes.map((p) => (
              <li key={p.slot}>
                <button
                  type="button"
                  onClick={() => onGoToSlot(p.slot)}
                  className="group flex w-full items-start gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-muted"
                >
                  <Circle className="h-3 w-3 mt-1 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-foreground underline-offset-2 group-hover:underline">
                      {p.texto}
                    </span>
                    {p.arquivos.length > 0 ? (
                      <span className="block truncate text-[11px]">
                        {p.arquivos.join(", ")}
                      </span>
                    ) : null}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : unscored.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {unscored.length} documento{unscored.length > 1 ? "s" : ""} aprovado
          {unscored.length > 1 ? "s" : ""} sem nota:{" "}
          {unscored.map((d) => d.file_name).join(", ")}. Reabra a avaliação e
          aprove de novo atribuindo as notas — a nota do documento é a evidência
          de maior peso no cálculo.
        </p>
      ) : null}

      <Button
        size="sm"
        disabled={!ready || conclude.isPending}
        onClick={() => conclude.mutate({ engagementId })}
      >
        {conclude.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
        ) : (
          <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
        )}
        Concluir validação
      </Button>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────── */

interface SectionNavProps {
  active: OnboardingSectionId;
  onChange: (s: OnboardingSectionId) => void;
  stats: Map<
    OnboardingSectionId,
    { required: number; filled: number; uploads: number }
  >;
}

function SectionNav({ active, onChange, stats }: SectionNavProps) {
  return (
    <div
      role="tablist"
      aria-label="Seções de documentos"
      className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-2"
    >
      {ONBOARDING_SECTIONS.map((section) => {
        const s = stats.get(section.id) ?? { required: 0, filled: 0, uploads: 0 };
        const isActive = section.id === active;
        const complete = s.required > 0 && s.filled === s.required;
        return (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(section.id)}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground hover:bg-muted",
            )}
          >
            <span className="font-medium">{section.short}</span>
            {s.required > 0 ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  isActive
                    ? "bg-primary-foreground/15 text-primary-foreground"
                    : complete
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-500/20 text-amber-300",
                )}
                title={`${s.filled} de ${s.required} documentos resolvidos`}
              >
                {s.filled}/{s.required}
              </span>
            ) : s.uploads > 0 ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  isActive
                    ? "bg-primary-foreground/15 text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
                title={`${s.uploads} arquivo(s) enviado(s)`}
              >
                {s.uploads}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────── */

interface SlotCardProps {
  slot: OnboardingDocumentSlot;
  documents: OnboardingDocument[];
  engagementId: string;
  cycleId: string | null;
  canUpload: boolean;
  isStaff: boolean;
  /** Só o dono, e só fora do modo leitura. Ver `canDeleteDoc` abaixo. */
  canDeleteOwn: boolean;
  /** Alvo de um "ir até o documento" recém-clicado — anel temporário. */
  highlighted?: boolean;
  /** Pilares que a especialidade do consultor logado cobre. Vazio = não é
   * consultor especialista (ou não tem especialidade cadastrada) → sem aviso. */
  meusPilares: readonly DocPilar[];
}

function SlotCard({
  slot,
  documents,
  engagementId,
  cycleId,
  canUpload,
  isStaff,
  canDeleteOwn,
  meusPilares,
  highlighted = false,
}: SlotCardProps) {
  // Só avisa quem tem especialidade cadastrada: sem isso não dá pra dizer que
  // está fora da área.
  const foraDaEspecialidade =
    meusPilares.length > 0 && !meusPilares.includes(slot.pilar);
  // Arquivos reais vs o marker "não possui" (BRL-314) — o marker nunca é
  // renderizado como DocumentRow.
  const { files, marker } = splitSlotDocuments(documents);
  // Qualquer arquivo resolve o slot, inclusive o reprovado: reprovar é uma
  // avaliação concluída, não um pedido de reenvio.
  const filled = files.length > 0;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState("");

  const upload = useUploadOnboardingDocument();
  const remove = useDeleteOnboardingDocument();
  const markNotAvailable = useMarkSlotNotAvailable();
  const unmarkNotAvailable = useUnmarkSlotNotAvailable();

  /**
   * Excluir documento é do CLIENTE, e só enquanto ninguém pontuou.
   *
   * • staff nunca: apagar evidência do cliente é risco grande demais pra ficar
   *   a um clique de distância, e o consultor tem o caminho certo — reprovar a
   *   versão, que preserva a linha e o histórico.
   * • pontuado nunca: as notas apontam pro documento sem FK, então apagar
   *   deixaria elas órfãs mandando no cálculo (§B4).
   * • líder não: a RLS de `subcriterio_scores` não dá leitura pra ele, então a
   *   checagem de "já pontuado" voltaria vazia e o gate passaria batido.
   */
  const { data: scoredDocIds } = useScoredDocumentIds(files.map((d) => d.id));
  const canDeleteDoc = (doc: OnboardingDocument) =>
    canDeleteOwn && !(scoredDocIds?.has(doc.id) ?? false);

  // Slot marcado mostra o painel no lugar da dropzone; para enviar um
  // arquivo o cliente desfaz a marcação primeiro.
  const showNotAvailablePanel = !!marker;

  async function handleUpload() {
    if (!pendingFile) return;
    await upload.mutateAsync({
      engagement_id: engagementId,
      cycle_id: cycleId,
      slot: slot.id,
      file: pendingFile,
      notes: notes.trim() || null,
    });
    setPendingFile(null);
    setNotes("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleMarkNotAvailable() {
    await markNotAvailable.mutateAsync({
      engagement_id: engagementId,
      cycle_id: cycleId,
      slot: slot.id,
      notes: reason.trim() || null,
      byStaff: isStaff,
    });
    setConfirmOpen(false);
    setReason("");
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) setPendingFile(file);
  }

  return (
    <Card
      id={`slot-${slot.id}`}
      className={cn(
        "overflow-hidden rounded-xl scroll-mt-4 transition-shadow",
        filled && "border-primary/40",
        !filled && marker && "border-amber-500/40",
        highlighted && "ring-2 ring-primary ring-offset-2 ring-offset-background",
      )}
    >
      <CardContent className="p-0">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {/* LEFT — dropzone, ou o painel "não possui" quando marcado */}
          {showNotAvailablePanel ? (
            <NotAvailablePanel
              marker={marker}
              isStaff={isStaff}
              canAct={canUpload}
              isUndoing={unmarkNotAvailable.isPending}
              onUndo={() => unmarkNotAvailable.mutate(marker)}
            />
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={cn(
                "relative flex flex-col items-center justify-center text-center p-8 lg:p-10 min-h-[280px] transition-colors",
                "lg:border-r border-border",
                dragOver
                  ? "bg-primary/5 ring-2 ring-primary ring-inset"
                  : "bg-muted/20",
                !canUpload && "opacity-50 pointer-events-none",
              )}
            >
              <div className="h-16 w-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
                <Upload className="h-8 w-8" />
              </div>
              <p className="text-base font-medium">
                {pendingFile ? pendingFile.name : "Arraste e solte o arquivo"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {pendingFile ? formatBytes(pendingFile.size) : "ou"}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => setPendingFile(e.target.files?.[0] ?? null)}
              />
              <Button
                type="button"
                size="sm"
                className="mt-4"
                onClick={() => fileInputRef.current?.click()}
                disabled={!canUpload}
              >
                {pendingFile ? "Trocar arquivo" : "Selecionar arquivo"}
              </Button>
              {/* "Não possuo" só faz sentido em slot sem NENHUM arquivo:
                  se já há upload, a declaração contradiria o arquivo. Para
                  marcar, remove-se o(s) arquivo(s) antes.

                  Vale pro cliente E pro staff: no console (embed "Visualização ·
                  Documentos do negócio") o CS registra a ausência junto com o dono
                  na call, sem depender de o cliente entrar pra marcar. */}
              {canUpload && !marker && files.length === 0 && !pendingFile ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="mt-3 text-muted-foreground hover:text-foreground"
                  onClick={() => setConfirmOpen(true)}
                >
                  <Ban className="h-3.5 w-3.5 mr-1.5" />
                  Não possuo este documento
                </Button>
              ) : null}
            </div>
          )}

          {/* RIGHT — all metadata + uploaded files + notes */}
          <div className="p-5 lg:p-6 space-y-4">
            {/* Header block — label / description / examples / badges */}
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-2 min-w-0">
                  {filled ? (
                    <CheckCircle2 className="h-5 w-5 flex-none text-primary mt-0.5" />
                  ) : marker ? (
                    <Ban className="h-5 w-5 flex-none text-amber-500 mt-0.5" />
                  ) : (
                    <Circle className="h-5 w-5 flex-none text-muted-foreground mt-0.5" />
                  )}
                  <h3
                    className={cn(
                      "text-base font-semibold leading-tight",
                      !filled && marker && "line-through text-muted-foreground",
                    )}
                  >
                    {slot.label}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!filled && marker ? (
                    <Badge
                      variant="outline"
                      className="text-[10px] text-amber-500 border-amber-500/40"
                    >
                      <Ban className="h-2.5 w-2.5 mr-1" /> Não possui
                    </Badge>
                  ) : null}
                  <Badge
                    className={PILAR_BADGE[slot.pilar]}
                    variant="secondary"
                  >
                    {PILAR_LABEL[slot.pilar]}
                  </Badge>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {slot.description}
              </p>
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground/70">Exemplos: </span>
                {slot.examples}
              </p>
            </div>

            {/* Notes textarea (only when a file is pending) */}
            {pendingFile ? (
              <div className="space-y-1.5 pt-2 border-t border-border">
                <Label
                  htmlFor={`notes-${slot.id}`}
                  className="text-xs"
                >
                  Observações{" "}
                  <span className="text-muted-foreground">(opcional)</span>
                </Label>
                <Textarea
                  id={`notes-${slot.id}`}
                  placeholder="Ex.: período, fonte dos dados, ressalvas…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="text-sm"
                />
              </div>
            ) : null}

            {/*
              Aviso de especialidade — não bloqueia, só orienta.

              A carteira do consultor já é montada por especialidade
              (BRL-208, `computeConsultantAttention`): o slot tem pilar e o
              consultor cobre pilares via shared.consultant_specialties →
              specialty_pillars. O que faltava era dizer isso na HORA de
              aprovar, que é quando a nota entra — e nota de documento vence
              a narrativa do dono e dos líderes por §B4.

              Qualquer consultor segue podendo aprovar; o objetivo é que ele
              saiba quando está fora da área dele.
            */}
            {isStaff && foraDaEspecialidade ? (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500"
                  aria-hidden
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Documento de{" "}
                  <span className="font-semibold text-amber-500">
                    {DOC_PILAR_LABELS[slot.pilar]}
                  </span>
                  . Sua especialidade cobre{" "}
                  {meusPilares.map((p) => DOC_PILAR_LABELS[p]).join(" e ")} —
                  normalmente quem valida este é o especialista da área.
                </p>
              </div>
            ) : null}

            {/* Uploaded files — split em duas seções: Enviados (aguardando
                triagem do consultor ou rejeitados) e Aprovados (passaram
                pelo consultor: approved/analyzing/analyzed). */}
            {(() => {
              const aprovadosStatus = new Set(["approved", "analyzing", "analyzed"]);
              const aprovados = files.filter((d) =>
                aprovadosStatus.has(d.analysis_status),
              );
              const enviados = files.filter(
                (d) => !aprovadosStatus.has(d.analysis_status),
              );

              return (
                <div className="pt-2 border-t border-border space-y-3">
                  {/* Enviados */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        Enviados
                      </p>
                      <Badge variant="secondary" className="text-[11px]">
                        {enviados.length + (pendingFile ? 1 : 0)}
                      </Badge>
                    </div>
                    {enviados.length === 0 && !pendingFile ? (
                      <p className="text-xs text-muted-foreground italic">
                        Nenhum arquivo enviado ainda.
                      </p>
                    ) : (
                      <ul className="space-y-2 max-h-[260px] overflow-y-auto">
                        {pendingFile ? (
                          <PendingFileRow
                            file={pendingFile}
                            uploading={upload.isPending}
                            canUpload={canUpload}
                            onUpload={handleUpload}
                            onRemove={() => {
                              setPendingFile(null);
                              if (fileInputRef.current)
                                fileInputRef.current.value = "";
                            }}
                          />
                        ) : null}
                        {enviados.map((doc) => (
                          <DocumentRow
                            key={doc.id}
                            doc={doc}
                            canDelete={canDeleteDoc(doc)}
                            onDelete={(d) => remove.mutate(d)}
                            isDeleting={
                              remove.isPending && remove.variables?.id === doc.id
                            }
                            isStaff={isStaff}
                            isLastFileInSlot={files.length === 1}
                          />
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Aprovados */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-400">
                        Aprovados
                      </p>
                      <Badge
                        variant="outline"
                        className="text-[11px] border-emerald-500/40 text-emerald-400"
                      >
                        {aprovados.length}
                      </Badge>
                    </div>
                    {aprovados.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">
                        Nenhum arquivo aprovado pelo consultor ainda.
                      </p>
                    ) : (
                      <ul className="space-y-2 max-h-[260px] overflow-y-auto">
                        {aprovados.map((doc) => (
                          <DocumentRow
                            key={doc.id}
                            doc={doc}
                            canDelete={canDeleteDoc(doc)}
                            onDelete={(d) => remove.mutate(d)}
                            isDeleting={
                              remove.isPending && remove.variables?.id === doc.id
                            }
                            isStaff={isStaff}
                            isLastFileInSlot={files.length === 1}
                          />
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </CardContent>

      {/* Confirmação de "não possuo este documento" (BRL-314) */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Não possui “{slot.label}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isStaff
                ? "Ao confirmar, a categoria fica registrada como não possuída pela empresa e deixa de travar a validação. Dá pra desfazer ou enviar um arquivo depois."
                : "Ao confirmar, o consultor será informado de que a empresa não possui este documento. Você pode desfazer ou enviar um arquivo depois."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor={`na-reason-${slot.id}`} className="text-xs">
                Motivo <span className="text-muted-foreground">(opcional)</span>
              </Label>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {reason.length}/100
              </span>
            </div>
            <Textarea
              id={`na-reason-${slot.id}`}
              placeholder="Ex.: a empresa ainda não elabora este documento, controle é informal…"
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 100))}
              maxLength={100}
              rows={3}
              className="text-sm"
            />
            <p className="text-[11px] text-muted-foreground">
              Visível apenas para o consultor.
            </p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setReason("")}>
              Cancelar
            </AlertDialogCancel>
            <Button
              disabled={markNotAvailable.isPending}
              onClick={handleMarkNotAvailable}
            >
              {markNotAvailable.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Ban className="h-4 w-4 mr-2" />
              )}
              Confirmar que não possui
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/**
 * Painel exibido no lugar da dropzone quando o cliente marcou o slot como
 * "não possui" (BRL-314). Cliente vê "Desfazer"; staff vê a declaração do
 * cliente + "Desfazer marcação". Para enviar um arquivo depois, o cliente
 * desfaz a marcação e a dropzone volta.
 */
function NotAvailablePanel({
  marker,
  isStaff,
  canAct,
  isUndoing,
  onUndo,
}: {
  marker: OnboardingDocument;
  isStaff: boolean;
  canAct: boolean;
  isUndoing: boolean;
  onUndo: () => void;
}) {
  return (
    <div
      className={cn(
        "relative flex flex-col items-center justify-center text-center p-8 lg:p-10 min-h-[280px]",
        "lg:border-r border-border bg-amber-500/5",
      )}
    >
      <div className="h-16 w-16 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mb-4">
        <Ban className="h-8 w-8" />
      </div>
      <p className="text-base font-medium">
        {isStaff
          ? "Cliente informou que não possui este documento"
          : "Você informou que não possui este documento"}
      </p>
      <p className="text-xs text-muted-foreground mt-1">
        {format(new Date(marker.uploaded_at), "dd MMM yyyy, HH:mm", {
          locale: ptBR,
        })}
      </p>
      {/* O motivo é uma nota do cliente PARA o consultor — só o staff vê.
          break-words + whitespace-pre-wrap: texto longo (ou sem espaços)
          quebra dentro do card em vez de estourar a largura. */}
      {isStaff && marker.notes ? (
        <p className="text-xs text-muted-foreground italic mt-3 max-w-xs break-words whitespace-pre-wrap">
          “{marker.notes}”
        </p>
      ) : null}
      {canAct ? (
        <div className="flex items-center gap-2 mt-5 flex-wrap justify-center">
          <Button size="sm" variant="outline" onClick={onUndo} disabled={isUndoing}>
            {isUndoing ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <X className="h-3.5 w-3.5 mr-1.5" />
            )}
            {isStaff ? "Desfazer marcação" : "Desfazer"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function PendingFileRow({
  file,
  uploading,
  canUpload,
  onUpload,
  onRemove,
}: {
  file: File;
  uploading: boolean;
  canUpload: boolean;
  onUpload: () => void;
  onRemove: () => void;
}) {
  const ext = fileExtension(file.name);
  return (
    <li className="rounded-lg bg-primary/5 border border-dashed border-primary/40 p-3 space-y-2.5">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary border border-primary/30 flex items-center justify-center">
          <span className="text-[10px] font-bold tracking-wider">{ext}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{file.name}</p>
          <p className="text-[11px] text-muted-foreground truncate">
            {formatBytes(file.size)} ·{" "}
            <span className="text-primary">
              {uploading ? "Enviando…" : "Pendente"}
            </span>
          </p>
        </div>
        {!uploading ? (
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
            onClick={onRemove}
            title="Remover seleção"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </div>
      <Button
        onClick={onUpload}
        disabled={uploading || !canUpload}
        size="sm"
        className="w-full"
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
        ) : (
          <Upload className="h-4 w-4 mr-2" />
        )}
        Enviar arquivo
      </Button>
    </li>
  );
}

/**
 * Uma versão enviada de um slot. Quem pode excluir vem de `canDelete` — a
 * regra mora no `canDeleteDoc` do SlotCard: só o dono, só enquanto o
 * documento não tiver nota.
 */
function DocumentRow({
  doc,
  canDelete = false,
  onDelete,
  isDeleting = false,
  isStaff,
  isLastFileInSlot = false,
}: {
  doc: OnboardingDocument;
  canDelete?: boolean;
  onDelete?: (d: OnboardingDocument) => void;
  isDeleting?: boolean;
  isStaff: boolean;
  /** Único arquivo da categoria — mover deixa o slot vazio. Só para o aviso. */
  isLastFileInSlot?: boolean;
}) {
  const { toast } = useToast();
  const ext = fileExtension(doc.file_name);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectFeedback, setRejectFeedback] = useState("");
  const [approveMode, setApproveMode] = useState(false);
  const [approveFeedback, setApproveFeedback] = useState("");

  const approve = useApproveDocument();
  const reject = useRejectDocument();
  const score = useScoreDocument();
  const reopen = useReopenDocument();
  const [reopenMode, setReopenMode] = useState(false);
  const move = useMoveDocument();
  const [moveMode, setMoveMode] = useState(false);

  // §A4/§B4 — ao aprovar, o consultor pontua (1-5) os subcritérios que ESTE
  // documento comprova. O pilar vem do slot; `notas` guarda só os pontuados.
  const pilar = SLOT_PILAR[doc.slot as keyof typeof SLOT_PILAR];
  const subcriterios = SUBCRITERIOS_BY_PILAR[pilar] ?? [];
  const [notas, setNotas] = useState<Record<string, number>>({});
  const notaCount = Object.keys(notas).length;
  const toggleNota = (sub: string, n: number) =>
    setNotas((prev) => {
      const next = { ...prev };
      if (next[sub] === n) delete next[sub]; // clicar de novo remove a nota
      else next[sub] = n;
      return next;
    });

  const status = doc.analysis_status;
  const clientFeedback = doc.review_feedback ?? doc.rejected_reason;

  return (
    <li className="rounded-lg bg-card border border-border hover:border-primary/40 transition-colors">
      <div className="flex items-center gap-3 px-3 py-2">
        <div className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
          <span className="text-[10px] font-bold tracking-wider">{ext}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{doc.file_name}</p>
          <p className="text-[11px] text-muted-foreground truncate">
            {formatBytes(doc.size_bytes)} ·{" "}
            {format(new Date(doc.uploaded_at), "dd MMM, HH:mm", { locale: ptBR })}
            {doc.notes ? <> · {doc.notes}</> : null}
          </p>
        </div>

        {/* Status badge — staff-relevant; users see it as informational */}
        <AnalysisStatusBadge status={status} />

        <div className="flex items-center gap-0.5 shrink-0">
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={() =>
              openOnboardingDocument(doc, (msg) =>
                toast({
                  title: "Não foi possível baixar",
                  description: msg,
                  variant: "destructive",
                }),
              )
            }
            title="Baixar"
          >
            <Download className="h-3.5 w-3.5" />
          </Button>
          {canDelete && onDelete ? (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(doc)}
              disabled={isDeleting}
              title="Remover"
            >
              {isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Feedback do consultor — visível ao cliente (staff vê nos controles) */}
      {!isStaff && status === "rejected" ? (
        <div className="border-t border-destructive/30 bg-destructive/10 px-3 py-2.5 space-y-2">
          <p className="text-xs font-semibold text-destructive flex items-center gap-1.5">
            <XCircle className="h-3.5 w-3.5 shrink-0" />
            Documento reprovado pelo consultor
          </p>
          {clientFeedback ? (
            <FeedbackQuote tone="destructive" text={clientFeedback} />
          ) : null}
          <p className="text-[11px] text-muted-foreground">
            Esta categoria já está resolvida — você não precisa reenviar nada. O
            documento só não entra na nota do diagnóstico. Se quiser que ele
            conte, envie uma nova versão aqui para o consultor reavaliar.
          </p>
        </div>
      ) : null}
      {!isStaff &&
      doc.review_feedback &&
      (status === "approved" || status === "analyzing" || status === "analyzed") ? (
        <div className="border-t border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5 space-y-2">
          <p className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            Documento aprovado pelo consultor
          </p>
          <FeedbackQuote tone="emerald" text={doc.review_feedback} />
        </div>
      ) : null}

      {/* Staff analysis controls */}
      {isStaff ? (
        <div className="border-t bg-muted/30 px-3 py-2 space-y-2">
          {rejectMode ? (
            <div className="space-y-2">
              <Textarea
                rows={2}
                placeholder="Feedback pro cliente — explique o que está errado ou faltando. Ele verá esta mensagem e deverá reenviar o documento."
                value={rejectFeedback}
                onChange={(e) => setRejectFeedback(e.target.value)}
                className="text-xs"
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={reject.isPending || rejectFeedback.trim().length < 3}
                  onClick={async () => {
                    await reject.mutateAsync({ doc, feedback: rejectFeedback });
                    setRejectMode(false);
                    setRejectFeedback("");
                  }}
                >
                  {reject.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Confirmar reprovação
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setRejectMode(false);
                    setRejectFeedback("");
                  }}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              {status === "pending" && (
                <>
                  <Button
                    size="sm"
                    onClick={() => setApproveMode(true)}
                    disabled={approve.isPending}
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                    Aprovar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setRejectMode(true)}
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1.5" />
                    Reprovar
                  </Button>
                </>
              )}
              {/* Mover categoria: aparece em QUALQUER status — um arquivo no
                  slot errado está errado esteja pendente, aprovado ou
                  reprovado. */}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMoveMode(true)}
                disabled={move.isPending}
              >
                {move.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                ) : (
                  <FolderInput className="h-3.5 w-3.5 mr-1.5" />
                )}
                Mover
              </Button>

              {/* Avaliação já feita pode ser desfeita — aprovar ou reprovar
                  não é mais um caminho sem volta. Em aprovado, reabrir também
                  apaga as notas do documento (senão elas ficariam órfãs
                  mandando no cálculo por §B4); o aviso está no diálogo. */}
              {status === "approved" || status === "rejected" ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReopenMode(true)}
                  disabled={reopen.isPending}
                >
                  {reopen.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Reabrir avaliação
                </Button>
              ) : null}
              {status === "rejected" && clientFeedback ? (
                <p className="text-xs text-muted-foreground italic">
                  Feedback enviado ao cliente: {clientFeedback}
                </p>
              ) : null}
              {status !== "rejected" && doc.review_feedback ? (
                <p className="text-xs text-muted-foreground italic">
                  Feedback enviado ao cliente: {doc.review_feedback}
                </p>
              ) : null}
              {status === "skipped" && doc.rejected_reason ? (
                <p className="text-xs text-amber-300 italic">
                  Pulado: {doc.rejected_reason}
                </p>
              ) : null}
            </div>
          )}

          {/* Mover para outra categoria */}
          <MoveDocumentDialog
            open={moveMode}
            onOpenChange={setMoveMode}
            doc={doc}
            isLastFileInSlot={isLastFileInSlot}
            isPending={move.isPending}
            onConfirm={async (targetSlot) => {
              await move.mutateAsync({ doc, targetSlot });
              setMoveMode(false);
            }}
          />

          {/* Reabrir avaliação — confirmação, porque em documento aprovado
              isso remove as notas que estavam pesando no cálculo (§B4). */}
          <AlertDialog
            open={reopenMode}
            onOpenChange={(open) => !open && setReopenMode(false)}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Reabrir a avaliação deste documento?
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-2">
                    <p>
                      <span className="font-medium">{doc.file_name}</span> volta
                      para a fila de análise como pendente, e você pode aprovar
                      ou reprovar de novo.
                    </p>
                    {status === "approved" ? (
                      <p>
                        As notas que você deu a este documento serão{" "}
                        <span className="font-medium">removidas</span> e a matriz
                        recalculada sem elas — nota de documento é a evidência de
                        maior peso no cálculo, então ela não pode continuar
                        valendo para um documento que deixou de estar aprovado.
                      </p>
                    ) : (
                      <p>
                        O feedback de reprovação enviado ao cliente deixa de
                        aparecer para ele.
                      </p>
                    )}
                    <p>
                      Se a validação dos documentos já estava concluída, ela
                      volta a ficar pendente até você concluir de novo.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={async () => {
                    await reopen.mutateAsync({ doc });
                    setReopenMode(false);
                  }}
                >
                  Reabrir avaliação
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Aprovação em popup — nota 1-5 por subcritério (§A1/§A4) + feedback */}
          <Dialog
            open={approveMode}
            onOpenChange={(open) => {
              if (!open) {
                setApproveMode(false);
                setApproveFeedback("");
                setNotas({});
              }
            }}
          >
            <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col gap-3 overflow-hidden">
              <DialogHeader className="shrink-0 pr-6">
                <DialogTitle className="text-lg">Aprovar documento</DialogTitle>
                <DialogDescription>
                  {doc.file_name} · pontue os subcritérios que ele comprova (§A1 · 1-5)
                </DialogDescription>
              </DialogHeader>

              {/* Miolo rolável — header/footer ficam fixos; só esta área rola.
                  `min-h-0` é o que habilita o scroll dentro do flex-col. */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                {subcriterios.map((sub) => (
                  <div key={sub} className="space-y-1.5">
                    <div>
                      <span className="text-sm font-medium">
                        {SUBCRITERIO_LABELS[sub]}
                      </span>
                      <p className="text-xs text-muted-foreground leading-snug">
                        {SUBCRITERIO_DESCRICOES[sub]}
                      </p>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Button
                          key={n}
                          type="button"
                          variant={notas[sub] === n ? "default" : "outline"}
                          className="h-9 w-full text-sm tabular-nums"
                          onClick={() => toggleNota(sub, n)}
                        >
                          {n}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}

                <Textarea
                  rows={2}
                  placeholder="Feedback pro cliente (opcional) — ele verá esta mensagem junto da aprovação."
                  value={approveFeedback}
                  onChange={(e) => setApproveFeedback(e.target.value)}
                  className="text-sm"
                />

                {notaCount === 0 && (
                  <p className="text-[11px] text-amber-400">
                    Dê ao menos uma nota (1-5) para poder aprovar.
                  </p>
                )}
              </div>

              <DialogFooter className="shrink-0 gap-2 border-t pt-3">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setApproveMode(false);
                    setApproveFeedback("");
                    setNotas({});
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  disabled={approve.isPending || score.isPending || notaCount === 0}
                  onClick={async () => {
                    const scores: DocumentSubScore[] = Object.entries(notas).map(
                      ([subcriterio, nota]) => ({ subcriterio, nota }),
                    );
                    // Pontua primeiro (persiste + recalcula a matriz); só então
                    // aprova. Se a pontuação falhar, o documento não é aprovado.
                    await score.mutateAsync({ doc, scores });
                    await approve.mutateAsync({ doc, feedback: approveFeedback });
                    setApproveMode(false);
                    setApproveFeedback("");
                    setNotas({});
                  }}
                >
                  {approve.isPending || score.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-1.5" />
                  )}
                  Confirmar aprovação
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      ) : null}
    </li>
  );
}

/**
 * "Mover para outra categoria" — o consultor corrige um arquivo que o cliente
 * enviou no slot errado.
 *
 * Combobox com busca porque são 38 categorias em 5 seções; o filtro ignora
 * acento (mesmo `normalize` do SegmentCombobox) para "operacao" achar
 * "Operação". A categoria atual é excluída da lista.
 *
 * Os dois avisos são o que o consultor precisa saber ANTES de confirmar:
 * perder as notas (quando o documento já foi pontuado) e deixar a categoria de
 * origem vazia (quando é o último arquivo dela).
 */
export function MoveDocumentDialog({
  open,
  onOpenChange,
  doc,
  isLastFileInSlot,
  isPending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: OnboardingDocument;
  isLastFileInSlot: boolean;
  isPending: boolean;
  onConfirm: (targetSlot: string) => Promise<void>;
}) {
  const [target, setTarget] = useState<string | null>(null);

  const currentLabel =
    SLOT_LABEL[doc.slot as OnboardingDocumentSlotId] ?? doc.slot;
  const targetLabel = target
    ? SLOT_LABEL[target as OnboardingDocumentSlotId] ?? target
    : null;
  // Aprovado/reprovado já pode ter nota; pendente nunca tem.
  const mayHaveNotas = doc.analysis_status === "approved";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setTarget(null);
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg">Mover para outra categoria</DialogTitle>
          <DialogDescription className="truncate">{doc.file_name}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">De</Label>
            <p className="text-sm">{currentLabel}</p>
          </div>

          {/* Lista inline, sem Popover, de propósito. Um Popover dentro de um
              Dialog monta num portal IRMÃO do DialogContent, e aí duas coisas
              quebram: ele cai na mesma camada z-50 do overlay `bg-black/80`
              (fundo "sujo"/escurecido) e o react-remove-scroll do Dialog, que
              só libera wheel dentro do DialogContent, engole a rolagem do mouse
              (só o teclado funcionava). Como o Dialog JÁ é modal, o popover não
              acrescentava nada — inline resolve os dois e ainda tira um clique. */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Para</Label>
            <Command
              className="rounded-md border bg-transparent"
              filter={(v, s) => (normalizeText(v).includes(normalizeText(s)) ? 1 : 0)}
            >
              <CommandInput placeholder="Buscar categoria…" />
              <CommandList className="max-h-[220px]">
                <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
                {ONBOARDING_SECTIONS.map((section) => {
                  const slots = ACTIVE_SLOTS.filter(
                    (s) => s.section === section.id && s.id !== doc.slot,
                  );
                  if (slots.length === 0) return null;
                  return (
                    <CommandGroup key={section.id} heading={section.label}>
                      {slots.map((s) => (
                        <CommandItem
                          key={s.id}
                          // cmdk filtra pelo `value`; precisa ser o rótulo.
                          value={s.label}
                          onSelect={() => setTarget(s.id)}
                          className="cursor-pointer"
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4 shrink-0",
                              target === s.id ? "opacity-100" : "opacity-0",
                            )}
                          />
                          <span className="truncate">{s.label}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  );
                })}
              </CommandList>
            </Command>
            {/* Sem o botão-gatilho do combobox, o destino escolhido precisa
                aparecer fora da lista — o check some quando a busca filtra. */}
            <p className="text-xs text-muted-foreground">
              {targetLabel ? (
                <>
                  Destino: <span className="font-medium text-foreground">{targetLabel}</span>
                </>
              ) : (
                "Escolha a categoria correta na lista."
              )}
            </p>
          </div>

          {mayHaveNotas ? (
            <p className="text-xs text-muted-foreground flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-500" />
              <span>
                O documento está aprovado. Mover volta ele para pendente e{" "}
                <span className="font-medium">remove as notas</span> — cada
                categoria pontua subcritérios de um pilar diferente, então elas
                precisam ser dadas de novo no destino.
              </span>
            </p>
          ) : null}

          {isLastFileInSlot ? (
            <p className="text-xs text-muted-foreground flex items-start gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-500" />
              <span>
                É o único arquivo de "{currentLabel}" — a categoria ficará sem
                arquivo. A etapa do cliente continua concluída; se faltar
                documento ali, peça o reenvio.
              </span>
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!target || isPending}
            onClick={() => target && onConfirm(target)}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <FolderInput className="h-4 w-4 mr-1.5" />
            )}
            Mover documento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Bloco de citação do feedback do consultor ao cliente — rotulado
 * explicitamente como "Feedback do consultor" para o texto não parecer
 * solto dentro da faixa de aprovação/reprovação.
 */
function FeedbackQuote({
  tone,
  text,
}: {
  tone: "destructive" | "emerald";
  text: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md border-l-2 bg-background/50 px-3 py-2 space-y-1",
        tone === "destructive"
          ? "border-l-destructive/70"
          : "border-l-emerald-500/70",
      )}
    >
      <p
        className={cn(
          "text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1",
          tone === "destructive"
            ? "text-destructive/90"
            : "text-emerald-400",
        )}
      >
        <MessageSquareText className="h-3 w-3 shrink-0" />
        Feedback do consultor
      </p>
      <p className="text-xs text-foreground/90 italic">“{text}”</p>
    </div>
  );
}

function AnalysisStatusBadge({ status }: { status: OnboardingDocument["analysis_status"] }) {
  switch (status) {
    case "approved":
      return (
        <Chip tone="green">
          <CheckCircle2 className="h-2.5 w-2.5" /> Aprovado
        </Chip>
      );
    case "analyzing":
      return (
        <Chip tone="blue">
          <Loader2 className="h-2.5 w-2.5 animate-spin" /> Analisando
        </Chip>
      );
    case "analyzed":
      return (
        <Chip tone="green">
          <Brain className="h-2.5 w-2.5" /> Concluído
        </Chip>
      );
    case "failed":
      return (
        <Chip tone="red">
          <AlertTriangle className="h-2.5 w-2.5" /> Falhou
        </Chip>
      );
    case "rejected":
      // Reprovar é uma avaliação concluída — o cliente não precisa reenviar
      // (ver o aviso da linha). O rótulo não pede reenvio.
      return <Chip tone="red">Reprovado</Chip>;
    case "skipped":
      return <Chip tone="amber">Pulado</Chip>;
    // Defensivo: o marker "não possui" nunca vira DocumentRow (é filtrado
    // por splitSlotDocuments), mas se aparecer, o badge é coerente.
    case "not_available":
      return (
        <Chip tone="amber">
          <Ban className="h-2.5 w-2.5" /> Não possui
        </Chip>
      );
    case "pending":
    default:
      return <Chip tone="neutral">Pendente</Chip>;
  }
}
