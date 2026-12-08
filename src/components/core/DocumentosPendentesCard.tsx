/**
 * Fila de validação da empresa — o que ainda espera a decisão do consultor.
 *
 * Existe porque a pergunta "já avaliei tudo?" não tinha resposta na tela: os
 * contadores diziam "3 pendentes" sem dizer quais, e o card de conclusão só
 * aparece depois de abrir o console → Imersão → Documentos e rolar até o fim.
 * Quem chega na empresa precisa ver isso de cara.
 *
 * Mostra o estado positivo também, de propósito: "tudo avaliado" é a resposta
 * que dá a certeza, e sem ela a ausência de alerta é ambígua — pode significar
 * que está tudo certo ou que a fila não carregou.
 *
 * Mas fila vazia tem DUAS causas, e por muito tempo o card confundiu as duas:
 * ele afirmava "tudo avaliado" também para a empresa que nunca enviou um
 * arquivo — a maioria delas, na prática. Daí o estado do meio: sem nada para
 * avaliar, mas com documento ainda na mão do cliente, a resposta honesta é
 * "não é com você", não "acabou".
 */
import { Link } from "react-router-dom";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Hourglass,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useDocReviewQueue } from "@/hooks/core/usePendingDocReviews";
import { buildDocFocusHref } from "@/lib/core/doc-focus-link";
import {
  ONBOARDING_DOCUMENT_SLOTS,
  ONBOARDING_SECTIONS,
  SLOT_LABEL,
  type OnboardingDocumentSlotId,
} from "@/data/core/onboarding-documents";

/** Seção humana do slot, pra fila dizer onde o documento está. */
function secaoDoSlot(slot: OnboardingDocumentSlotId): string | null {
  const sectionId = ONBOARDING_DOCUMENT_SLOTS.find((s) => s.id === slot)?.section;
  return ONBOARDING_SECTIONS.find((s) => s.id === sectionId)?.label ?? null;
}

/**
 * Espera vira urgência: um documento parado há dois meses trava um ciclo
 * inteiro, e o número cru não comunica isso sozinho.
 */
function tomDaEspera(dias: number): { classe: string; urgente: boolean } {
  if (dias >= 30)
    return {
      classe: "border-destructive/40 bg-destructive/10 text-destructive",
      urgente: true,
    };
  if (dias >= 7)
    return {
      classe: "border-amber-500/30 bg-amber-500/10 text-amber-300",
      urgente: false,
    };
  return { classe: "border-border bg-muted text-muted-foreground", urgente: false };
}

export function DocumentosPendentesCard({
  companyId,
  engagementIds,
}: {
  companyId: string;
  /** Engagements da empresa — normalmente um, mas a fila soma todos. */
  engagementIds: string[];
}) {
  const { data, isLoading } = useDocReviewQueue(engagementIds);

  if (engagementIds.length === 0) return null;
  if (isLoading) return <Skeleton className="h-24 w-full" />;

  const gap = data?.gap;
  const itens = (data?.pendentes ?? []).map((doc) => {
    const dias = differenceInCalendarDays(new Date(), parseISO(doc.uploaded_at));
    return {
      ...doc,
      dias,
      label: SLOT_LABEL[doc.slot] ?? doc.slot,
      secao: secaoDoSlot(doc.slot),
      tom: tomDaEspera(dias),
    };
  });

  if (itens.length === 0) {
    // Nada para avaliar porque nada chegou: a bola está com o cliente, e dizer
    // "tudo avaliado" aqui é prometer um fim de etapa que não aconteceu.
    if (gap?.aguardandoCliente) {
      return (
        <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
          <Hourglass className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              Nada aguardando sua avaliação.
            </span>{" "}
            {gap.slotsFaltando === gap.slotsEsperados
              ? `O cliente ainda não enviou nenhum dos ${gap.slotsEsperados} documentos da Imersão.`
              : `Faltam ${gap.slotsFaltando} de ${gap.slotsEsperados} documentos com o cliente.`}
          </p>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        <p className="text-sm text-emerald-300">
          Todos os documentos desta empresa já foram avaliados.
        </p>
      </div>
    );
  }

  const temUrgente = itens.some((i) => i.tom.urgente);
  // Um único documento segurando tudo é o caso que mais dói: o cliente
  // entregou, a etapa dele fechou, e o ciclo parou num arquivo que ninguém
  // abriu. Vale dizer isso com todas as letras.
  const gargaloUnico = itens.length === 1;

  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border bg-card",
        temUrgente ? "border-destructive/40" : "border-amber-500/30",
      )}
    >
      <div
        className={cn(
          "flex items-start gap-3 border-b px-4 py-3",
          temUrgente
            ? "border-destructive/30 bg-destructive/[0.07]"
            : "border-amber-500/30 bg-amber-500/[0.07]",
        )}
      >
        <ClipboardCheck
          className={cn(
            "h-4 w-4 shrink-0",
            "mt-0.5",
            temUrgente ? "text-destructive" : "text-amber-300",
          )}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Aguardando sua avaliação</p>
          <p className="text-xs text-muted-foreground">
            {gargaloUnico
              ? "Um documento está segurando a validação da Imersão."
              : `${itens.length} documentos precisam ser aprovados ou reprovados.`}{" "}
            Reprovar também conta como avaliado — o documento só não entra na
            nota.
            {gap?.aguardandoCliente ? (
              // Zerar a fila não fecha a etapa: o consultor precisa saber que
              // ainda depende do cliente antes de cobrar o sign-off.
              <> Outros {gap.slotsFaltando} ainda estão com o cliente.</>
            ) : null}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums",
            temUrgente
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300",
          )}
        >
          {itens.length}
        </span>
      </div>

        <ul className="divide-y divide-border">
          {itens.map((item) => (
            <li key={item.id}>
              <Link
                to={buildDocFocusHref(companyId, item.engagement_id, item.slot)}
                className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/60"
              >
                <FileWarning
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium underline-offset-2 group-hover:underline">
                    {item.label}
                    {item.secao ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {item.secao}
                      </span>
                    ) : null}
                  </p>
                  {item.file_name ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {item.file_name}
                    </p>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums",
                    item.tom.classe,
                  )}
                  title={`Enviado há ${item.dias} dia(s)`}
                >
                  {item.dias === 0 ? "hoje" : `${item.dias}d`}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
    </section>
  );
}
