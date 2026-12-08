import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CheckCircle2,
  Clock,
  Gauge,
  Mail,
  Phone,
  Search,
  Users,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  useMapaAceleracaoDetalhe,
  useMapaAceleracaoLeads,
} from "@/hooks/useMapaAceleracao";
import {
  ETAPA_LABELS,
  PERFIL_CAMPOS,
  TOTAL_PERGUNTAS,
  agruparRespostas,
  filtrarLeads,
  nomeDoPilar,
  resumirLeads,
  type FiltroSituacao,
  type LeadMapa,
} from "@/lib/mapa-aceleracao";

const fmtData = (iso: string | null | undefined) =>
  iso ? format(new Date(iso), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "—";

const fmtNota = (n: number | null | undefined) =>
  typeof n === "number" ? n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "—";

function SituacaoBadge({ lead }: { lead: Pick<LeadMapa, "situacao" | "etapa"> }) {
  if (lead.situacao === "concluido") {
    return (
      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
        Concluído
      </Badge>
    );
  }
  return (
    <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">
      Incompleto
      {lead.etapa ? ` · ${ETAPA_LABELS[lead.etapa] ?? lead.etapa}` : ""}
    </Badge>
  );
}

/**
 * Mapa de Aceleração de Receita — listagem dos questionários preenchidos na
 * página pública `/mapa-aceleracao-de-receita` (o mini quiz de captação).
 * Clicar numa linha abre o detalhamento: contato, resultado, perfil da
 * empresa e as respostas pergunta a pergunta.
 */
export default function AdminMapaAceleracao() {
  const { data: leads, isLoading, error } = useMapaAceleracaoLeads();
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<FiltroSituacao>("todos");
  const [selecionado, setSelecionado] = useState<LeadMapa | null>(null);

  const resumo = useMemo(() => resumirLeads(leads ?? []), [leads]);
  const filtrados = useMemo(
    () => filtrarLeads(leads ?? [], busca, situacao),
    [leads, busca, situacao],
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <p className="text-base">Não foi possível carregar os questionários.</p>
        <p className="text-sm mt-1">{(error as Error).message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Mapa de Aceleração de Receita</h1>
        <p className="text-sm text-muted-foreground">
          Questionários preenchidos na página pública /mapa-aceleracao-de-receita.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <ResumoCard titulo="Leads" valor={resumo.total} detalhe="Iniciaram o questionário" icon={Users} />
        <ResumoCard
          titulo="Concluídos"
          valor={resumo.concluidos}
          detalhe={
            resumo.total > 0
              ? `${Math.round((resumo.concluidos / resumo.total) * 100)}% dos leads`
              : "Chegaram ao resultado"
          }
          icon={CheckCircle2}
        />
        <ResumoCard
          titulo="Incompletos"
          valor={resumo.incompletos}
          detalhe="Pararam antes do resultado"
          icon={Clock}
        />
        <ResumoCard
          titulo="Score médio"
          valor={fmtNota(resumo.scoreMedio)}
          detalhe="Escala de 1 a 5, de quem concluiu"
          icon={Gauge}
        />
      </div>

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-end sm:justify-between sm:space-y-0">
          <div>
            <CardTitle className="text-base">Questionários</CardTitle>
            <CardDescription>
              {filtrados.length} de {resumo.total} · clique em uma linha para ver o detalhamento
            </CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar nome, empresa, e-mail…"
                className="pl-8 sm:w-64"
              />
            </div>
            <Select value={situacao} onValueChange={(v) => setSituacao(v as FiltroSituacao)}>
              <SelectTrigger className="sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="concluido">Concluídos</SelectItem>
                <SelectItem value="incompleto">Incompletos</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {filtrados.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {resumo.total === 0
                ? "Nenhum questionário preenchido ainda."
                : "Nenhum questionário encontrado com esses filtros."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lead</TableHead>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="text-center">Score</TableHead>
                  <TableHead>Estágio</TableHead>
                  <TableHead>Gargalo principal</TableHead>
                  <TableHead className="text-right">Última atividade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtrados.map((lead) => (
                  <TableRow
                    key={lead.id}
                    className="cursor-pointer"
                    onClick={() => setSelecionado(lead)}
                  >
                    <TableCell>
                      <p className="font-medium">{lead.nome}</p>
                      <p className="text-xs text-muted-foreground">{lead.email}</p>
                    </TableCell>
                    <TableCell>
                      <p>{lead.empresa || "—"}</p>
                      {lead.segmento ? (
                        <p className="text-xs text-muted-foreground">{lead.segmento}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <SituacaoBadge lead={lead} />
                    </TableCell>
                    <TableCell className="text-center font-semibold tabular-nums">
                      {fmtNota(lead.resultado?.score_geral)}
                    </TableCell>
                    <TableCell>{lead.resultado?.estagio_geral || "—"}</TableCell>
                    <TableCell>{lead.resultado?.gargalo_principal || "—"}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground whitespace-nowrap tabular-nums">
                      {fmtData(lead.ultimaAtividade)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Sheet open={!!selecionado} onOpenChange={(open) => !open && setSelecionado(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {selecionado ? <DetalheLead lead={selecionado} /> : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ResumoCard({
  titulo,
  valor,
  detalhe,
  icon: Icon,
}: {
  titulo: string;
  valor: string | number;
  detalhe: string;
  icon: React.ElementType;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{titulo}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold tabular-nums">{valor}</div>
        <p className="text-xs text-muted-foreground mt-1">{detalhe}</p>
      </CardContent>
    </Card>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {titulo}
      </h3>
      {children}
    </section>
  );
}

function Campo({ label, valor }: { label: string; valor: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm break-words">{valor || "—"}</p>
    </div>
  );
}

const NOTA_CORES: Record<number, string> = {
  1: "bg-red-100 text-red-700",
  2: "bg-orange-100 text-orange-700",
  3: "bg-amber-100 text-amber-700",
  4: "bg-lime-100 text-lime-700",
  5: "bg-emerald-100 text-emerald-700",
};

function DetalheLead({ lead }: { lead: LeadMapa }) {
  const { data, isLoading, error } = useMapaAceleracaoDetalhe(lead.id);
  const respostas = useMemo(() => agruparRespostas(data?.respostas), [data?.respostas]);
  const respondidas = respostas.pilares.reduce((n, p) => n + p.respondidas, 0);
  const resultado = data?.resultado ?? lead.resultado;
  const utm = Object.entries(lead.utm).filter(([, v]) => !!v);

  return (
    <div className="space-y-6">
      <SheetHeader className="space-y-2 text-left">
        <SheetTitle>{lead.nome}</SheetTitle>
        {/* SheetDescription é <p>; o Badge é <div> — fica ao lado, não dentro. */}
        <div className="flex flex-wrap items-center gap-2">
          <SheetDescription>{lead.empresa || "Empresa não informada"}</SheetDescription>
          <SituacaoBadge lead={lead} />
        </div>
      </SheetHeader>

      <Secao titulo="Contato">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Campo
            label="E-mail"
            valor={
              <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1 hover:underline">
                <Mail className="h-3.5 w-3.5" /> {lead.email}
              </a>
            }
          />
          <Campo
            label="Telefone"
            valor={
              lead.telefone ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> {lead.telefone}
                </span>
              ) : null
            }
          />
          <Campo label="Cadastrado em" valor={fmtData(lead.cadastradoEm)} />
          <Campo label="Última atividade" valor={fmtData(lead.ultimaAtividade)} />
          {utm.length > 0 ? (
            <Campo
              label="Origem (UTM)"
              valor={utm.map(([k, v]) => `${k}: ${v}`).join(" · ")}
            />
          ) : null}
        </div>
      </Secao>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <p className="text-sm text-destructive">
          Não foi possível carregar o detalhamento: {(error as Error).message}
        </p>
      ) : (
        <>
          <Secao titulo="Resultado">
            {resultado ? (
              <div className="space-y-4 rounded-lg border p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Campo
                    label="Score geral"
                    valor={<span className="text-lg font-semibold">{fmtNota(resultado.score_geral)} / 5</span>}
                  />
                  <Campo label="Estágio" valor={resultado.estagio_geral} />
                  <Campo label="Gargalo principal" valor={resultado.gargalo_principal} />
                </div>
                {data?.resultado?.scores ? (
                  <div className="space-y-2">
                    {Object.entries(data.resultado.scores).map(([pilarId, media]) => (
                      <div key={pilarId} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span>{nomeDoPilar(pilarId)}</span>
                          <span className="font-medium tabular-nums">{fmtNota(media)}</span>
                        </div>
                        <Progress value={(Number(media) / 5) * 100} className="h-1.5" />
                      </div>
                    ))}
                  </div>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  Concluído em {fmtData(resultado.created_at)}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Não chegou ao resultado
                {lead.etapa ? ` — parou em "${ETAPA_LABELS[lead.etapa] ?? lead.etapa}"` : ""}.
              </p>
            )}
          </Secao>

          <Secao titulo="Perfil da empresa">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PERFIL_CAMPOS.map(([campo, label]) => (
                <Campo key={campo} label={label} valor={data?.perfil?.[campo]} />
              ))}
            </div>
          </Secao>

          <Secao titulo={`Respostas (${respondidas} de ${TOTAL_PERGUNTAS})`}>
            <div className="space-y-4">
              {respostas.pilares.map((p) => (
                <div key={p.pilarId} className="rounded-lg border">
                  <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
                    <span className="text-sm font-medium">{p.pilar}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {p.respondidas}/{p.perguntas.length} · média {fmtNota(p.media)}
                    </span>
                  </div>
                  <ul className="divide-y">
                    {p.perguntas.map((q) => (
                      <li key={q.id} className="flex items-start justify-between gap-3 px-3 py-2">
                        <span
                          className={cn(
                            "text-sm",
                            q.nota === null && "text-muted-foreground",
                          )}
                        >
                          {q.texto}
                        </span>
                        <span
                          className={cn(
                            "inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1.5 text-xs font-semibold tabular-nums",
                            q.nota !== null ? NOTA_CORES[q.nota] ?? "bg-muted" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {q.nota ?? "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {respostas.foraDoQuiz.length > 0 ? (
                <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                  Respostas de perguntas que não estão mais no quiz:{" "}
                  {respostas.foraDoQuiz.map((r) => `${r.id} = ${r.nota ?? "—"}`).join(", ")}
                </div>
              ) : null}
            </div>
          </Secao>
        </>
      )}
    </div>
  );
}
