/**
 * View presentacional da aba "Respostas" organizada por setor (pilar).
 *
 * Usado em 2 lugares:
 *   - `CoreClienteRespostasTab` (gaveta da Carteira do consultor)
 *   - `RespostasReunioesTab` em `CoreEmpresaDetalhe` (aba Empresas)
 *
 * Recebe os dados já fetched — não usa hook próprio — pra que o caller
 * use o hook que combinar com seu escopo (engagement vs company).
 */
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, MessageSquareText } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
  groupBlocksByPilar,
  countAnsweredByPilar,
  PILAR_TABS,
  type PilarTab,
  type BlockEntry,
  type MeetingForRespostas,
} from "@/lib/core-respostas";
import {
  LEADER_CARGO_LABELS,
  type LeaderCargo,
} from "@/lib/core-methodology";

const KIND_LABELS: Record<string, string> = {
  entrevista_dono: "Entrevista do dono",
  entrevista_lider: "Entrevista de líder",
};

interface LeaderContactLite {
  id: string;
  full_name: string;
  cargo: string | null;
}

interface ProfileLite {
  name: string | null;
}

export interface RespostasByPilarViewProps {
  meetings: MeetingForRespostas[];
  leaderContacts: LeaderContactLite[];
  /** Map de user_id → profile com `name`. */
  profiles: Map<string, ProfileLite>;
}

export function RespostasByPilarView({
  meetings,
  leaderContacts,
  profiles,
}: RespostasByPilarViewProps) {
  const cargoMap = new Map<string, LeaderCargo | null>();
  for (const lc of leaderContacts) {
    cargoMap.set(lc.id, normalizeCargo(lc.cargo));
  }
  const byPilar = groupBlocksByPilar(meetings, cargoMap);
  const counts = countAnsweredByPilar(byPilar);

  const totalReady = meetings.filter(
    (m) =>
      m.extraction_status === "ready" &&
      (m.kind === "entrevista_dono" || m.kind === "entrevista_lider"),
  ).length;

  if (totalReady === 0) {
    return (
      <CoreEmptyState
        icon={MessageSquareText}
        title="Nenhuma resposta extraída ainda."
      >
        As respostas aparecem aqui após a reunião ser transcrita e processada.
      </CoreEmptyState>
    );
  }

  return (
    <Tabs defaultValue="gestao" className="w-full">
      <TabsList className="flex flex-wrap h-auto justify-start">
        {PILAR_TABS.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id} className="text-xs">
            {tab.label}
            <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5 py-0">
              {counts[tab.id]}
            </Badge>
          </TabsTrigger>
        ))}
      </TabsList>

      {PILAR_TABS.map((tab) => (
        <TabsContent key={tab.id} value={tab.id} className="mt-3 space-y-3">
          {byPilar[tab.id].length === 0 ? (
            <EmptyTab tab={tab.id} />
          ) : (
            byPilar[tab.id].map((entry, idx) => (
              <BlockSectionCard
                key={`${entry.meeting.id}:${entry.block.id}:${idx}`}
                entry={entry}
                participantName={resolveParticipantName(
                  entry,
                  profiles,
                  leaderContacts,
                )}
              />
            ))
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function EmptyTab({ tab }: { tab: PilarTab }) {
  return (
    <div className="rounded-xl border border-dashed border-border px-6 py-8 text-center">
      <p className="text-sm text-muted-foreground">
        Nenhuma resposta extraída para esse setor ainda.
      </p>
      {tab !== "geral" && (
        <p className="text-xs text-muted-foreground mt-1">
          Aguardando entrevista do líder correspondente ou trechos da
          entrevista do dono que toquem esse setor.
        </p>
      )}
    </div>
  );
}

function BlockSectionCard({
  entry,
  participantName,
}: {
  entry: BlockEntry;
  participantName: string | null;
}) {
  const { meeting, block, answers, notes, inconsistencies, cargo } = entry;
  const kindLabel = KIND_LABELS[meeting.kind] ?? meeting.kind;
  const sessionDate = parseISO(meeting.session_date);

  return (
    <Card className="rounded-xl shadow-none hover:border-border hover:shadow-none">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <CardTitle className="text-sm leading-tight">
              {block.number}. {block.title}
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              {kindLabel}
              {participantName ? ` · ${participantName}` : ""} ·{" "}
              {format(sessionDate, "dd 'de' MMM 'de' yyyy", { locale: ptBR })}
              {cargo
                ? ` · ${LEADER_CARGO_LABELS[cargo] ?? cargo}`
                : ""}
            </CardDescription>
          </div>
          {block.pilar ? (
            <Badge variant="outline" className="text-[10px] shrink-0">
              {LEADER_CARGO_LABELS[
                block.pilar as keyof typeof LEADER_CARGO_LABELS
              ] ?? block.pilar}
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {block.questions.map((q) => {
          const answer = answers[q.id];
          const hasAnswer =
            typeof answer === "string" && answer.trim().length > 0;
          return (
            <div key={q.id} className="space-y-1">
              <p
                className={cn(
                  "text-sm font-medium",
                  !hasAnswer && "text-muted-foreground",
                )}
              >
                {q.text}
              </p>
              {hasAnswer ? (
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {answer}
                </p>
              ) : (
                <p className="text-xs italic text-muted-foreground/70">
                  Não abordado
                </p>
              )}
            </div>
          );
        })}
        {notes ? (
          <p className="border-t border-border pt-2 text-xs italic text-muted-foreground">
            Notas: {notes}
          </p>
        ) : null}
        {inconsistencies && inconsistencies.length > 0 ? (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
            <ul className="text-xs text-muted-foreground space-y-0.5">
              {inconsistencies.map((inc, i) => (
                <li key={i}>{inc}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function normalizeCargo(raw: string | null): LeaderCargo | null {
  const valid = ["receita", "operacao", "financeiro", "pessoas", "gestao"];
  if (raw && valid.includes(raw)) return raw as LeaderCargo;
  return null;
}

function resolveParticipantName(
  entry: BlockEntry,
  profiles: Map<string, ProfileLite>,
  leaderContacts: LeaderContactLite[],
): string | null {
  const m = entry.meeting;
  if (m.kind === "entrevista_lider" && m.leader_contact_id) {
    const lc = leaderContacts.find((c) => c.id === m.leader_contact_id);
    return lc?.full_name ?? null;
  }
  if (m.participant_user_id) {
    return profiles.get(m.participant_user_id)?.name ?? null;
  }
  return null;
}
