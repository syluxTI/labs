import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Flame,
  Info,
  Search,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  alunoInativo,
  categoriaEvento,
  percentualTrilha,
  rotuloEtapa,
  rotuloEvento,
  tempoRelativo,
} from "@/lib/academia/trajetoria";
import {
  useAlunos,
  useDiagnosticoDoAluno,
  useTentativasDoAluno,
  useTrajetoria,
  type AlunoResumo,
} from "@/hooks/academia/useAcademiaAcompanhamento";
import { useDiagnosticoBlocos } from "@/hooks/academia/useAcademiaDiagnostico";
import { AgendaDoAluno } from "@/components/academia/admin/AgendaDoAluno";

/**
 * Acompanhamento do aluno pelo CS.
 *
 * O produto grava a trajetória desde o Bloco 1 (`academia.atividade_log` e as
 * tabelas de progresso) — esta é a primeira tela que LÊ isso. Só leitura: quem
 * corrige prova ou mexe em etapa é o admin, nas telas de conteúdo e jornada.
 */
export default function AcademiaAdminAlunos() {
  const { isStaff } = useAuthContext();
  const { data: alunos, isLoading } = useAlunos();
  const [busca, setBusca] = useState("");
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);

  // Um instante só para todo o render: chamar `new Date()` dentro do map faria
  // linhas da mesma tabela comparar contra momentos diferentes.
  const agora = new Date();

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = alunos ?? [];
    if (!termo) return lista;
    return lista.filter(
      (a) =>
        (a.nome ?? "").toLowerCase().includes(termo) ||
        (a.email ?? "").toLowerCase().includes(termo) ||
        (a.empresa ?? "").toLowerCase().includes(termo),
    );
  }, [alunos, busca]);

  useEffect(() => {
    if (!filtrados.length) {
      setSelecionadoId(null);
      return;
    }
    if (!selecionadoId || !filtrados.some((a) => a.matricula_id === selecionadoId)) {
      setSelecionadoId(filtrados[0].matricula_id);
    }
  }, [filtrados, selecionadoId]);

  if (!isStaff) return <Navigate to="/academia/trilha" replace />;

  const selecionado = filtrados.find((a) => a.matricula_id === selecionadoId) ?? null;
  const inativos = (alunos ?? []).filter((a) => alunoInativo(a.ultima_atividade, agora)).length;

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold">Alunos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Onde cada aluno está na jornada, o que já fez e há quanto tempo não aparece.
        </p>
        {/* O CS enxerga todo mundo porque a Academia ainda não tem carteira.
            Dizer isso na tela evita a leitura errada de "estes são os meus". */}
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Esta lista mostra <strong>todos</strong> os alunos da Academia — ainda não há
            divisão de carteira por CS. Somente leitura.
          </span>
        </p>
      </header>

      {isLoading ? (
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : !alunos?.length ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Nenhum aluno matriculado ainda.
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
          <section className="min-w-0">
            <div className="mb-3 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-8 pl-8 text-sm"
                  placeholder="Nome, e-mail ou empresa…"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
              </div>
              {inativos > 0 && (
                <Badge variant="outline" className="shrink-0 gap-1 text-xs">
                  <TriangleAlert className="h-3 w-3" />
                  {inativos} parado(s)
                </Badge>
              )}
            </div>

            <ul className="space-y-2">
              {filtrados.map((a) => (
                <li key={a.matricula_id}>
                  <LinhaAluno
                    aluno={a}
                    agora={agora}
                    selecionado={a.matricula_id === selecionadoId}
                    onSelecionar={() => setSelecionadoId(a.matricula_id)}
                  />
                </li>
              ))}
              {filtrados.length === 0 && (
                <li className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Ninguém com esse termo.
                </li>
              )}
            </ul>
          </section>

          <section className="min-w-0">
            {selecionado ? (
              <DetalheAluno aluno={selecionado} agora={agora} />
            ) : (
              <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Escolha um aluno.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function LinhaAluno({
  aluno,
  agora,
  selecionado,
  onSelecionar,
}: {
  aluno: AlunoResumo;
  agora: Date;
  selecionado: boolean;
  onSelecionar: () => void;
}) {
  const pct = percentualTrilha(aluno.aulas_concluidas, aluno.total_aulas);
  const parado = alunoInativo(aluno.ultima_atividade, agora);

  return (
    <button
      type="button"
      onClick={onSelecionar}
      className={cn(
        "w-full rounded-lg border bg-card p-3 text-left transition-colors",
        selecionado ? "border-brl-primary bg-brl-primary/5" : "border-border hover:bg-muted/40",
      )}
    >
      <div className="flex items-start gap-2">
        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{aluno.nome ?? aluno.email ?? "—"}</p>
          <p className="truncate text-xs text-muted-foreground">{aluno.empresa ?? "sem empresa"}</p>
        </div>
        {parado && (
          <TriangleAlert
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
            aria-label="Sem atividade recente"
          />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" className="text-[10px]">
          {rotuloEtapa(aluno.etapa)}
        </Badge>
        {/* Só aparece com sequência viva. Um chip "0 dias" em toda linha de
            quem nunca entrou vira ruído na lista inteira — quem não acessa já
            é sinalizado pelo triângulo de inativo. */}
        {aluno.streak_atual > 0 && (
          <Badge variant="secondary" className="gap-1 text-[10px]">
            <Flame className="h-3 w-3" aria-hidden />
            {aluno.streak_atual}
          </Badge>
        )}
        <span className="text-[11px] text-muted-foreground">
          trilha {pct}% · {tempoRelativo(aluno.ultima_atividade, agora)}
        </span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-brl-primary" style={{ width: `${pct}%` }} />
      </div>
    </button>
  );
}

function DetalheAluno({ aluno, agora }: { aluno: AlunoResumo; agora: Date }) {
  const { data: eventos, isLoading: carregandoEventos } = useTrajetoria(aluno.matricula_id);
  const { data: tentativas } = useTentativasDoAluno(aluno.matricula_id);
  const { data: diagnostico } = useDiagnosticoDoAluno(aluno.matricula_id);
  const { data: blocos } = useDiagnosticoBlocos();

  const nomeDoBloco = (id: string) => blocos?.find((b) => b.id === id)?.title ?? "Bloco";
  const pct = percentualTrilha(aluno.aulas_concluidas, aluno.total_aulas);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{aluno.nome ?? aluno.email ?? "—"}</h2>
            <p className="text-sm text-muted-foreground">
              {aluno.empresa ?? "sem empresa"} · {aluno.email ?? "sem e-mail"}
            </p>
          </div>
          <Badge variant="secondary">{rotuloEtapa(aluno.etapa)}</Badge>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <Indicador
            icone={<BookOpen className="h-4 w-4" />}
            titulo="Trilha"
            valor={`${pct}%`}
            detalhe={`${aluno.aulas_concluidas} de ${aluno.total_aulas} aula(s)`}
          />
          <Indicador
            icone={<ClipboardList className="h-4 w-4" />}
            titulo="Diagnóstico"
            valor={
              diagnostico?.score != null ? diagnostico.score.toFixed(1) : aluno.diagnostico_score != null
                ? Number(aluno.diagnostico_score).toFixed(1)
                : "—"
            }
            detalhe={diagnostico?.score != null ? "nota geral (1 a 5)" : "ainda não concluiu"}
          />
          <Indicador
            icone={<AlertTriangle className="h-4 w-4" />}
            titulo="Última atividade"
            valor={tempoRelativo(aluno.ultima_atividade, agora)}
            detalhe={alunoInativo(aluno.ultima_atividade, agora) ? "parado há mais de 14 dias" : "em dia"}
          />
          {/* Acessos e sequência são coisas diferentes e ficam separados de
              propósito: 30 dias de acesso em três meses é um aluno presente;
              30 dias SEGUIDOS é outro animal. */}
          <Indicador
            icone={<CalendarCheck className="h-4 w-4" />}
            titulo="Acessos"
            valor={String(aluno.dias_acesso ?? 0)}
            detalhe={
              aluno.ultimo_acesso
                ? `último em ${new Date(`${aluno.ultimo_acesso}T12:00:00`).toLocaleDateString("pt-BR")}`
                : "nunca entrou"
            }
          />
          <Indicador
            icone={<Flame className="h-4 w-4" />}
            titulo="Sequência"
            valor={aluno.streak_atual > 0 ? `${aluno.streak_atual} dia(s)` : "—"}
            detalhe={
              aluno.streak_recorde > 0 ? `recorde de ${aluno.streak_recorde} dia(s)` : "sem sequência ainda"
            }
          />
        </div>
      </div>

      {!!diagnostico?.blocos.length && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">Diagnóstico por área</h3>
          <p className="text-xs text-muted-foreground">
            Nota mais baixa é a área que a devolutiva deve priorizar.
          </p>
          <ul className="mt-3 space-y-2">
            {[...diagnostico.blocos]
              .sort((a, b) => (a.raw_score ?? 99) - (b.raw_score ?? 99))
              .map((b) => (
                <li key={b.bloco_id} className="flex items-center gap-3">
                  <span className="w-40 shrink-0 truncate text-sm">{nomeDoBloco(b.bloco_id)}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-brl-primary"
                      style={{ width: `${((b.raw_score ?? 0) / 5) * 100}%` }}
                    />
                  </span>
                  <span className="w-10 shrink-0 text-right text-sm tabular-nums">
                    {b.raw_score != null ? Number(b.raw_score).toFixed(1) : "—"}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}

      <AgendaDoAluno matriculaId={aluno.matricula_id} />

      {!!tentativas?.length && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">Provas e atividades</h3>
          <ul className="mt-3 space-y-2">
            {tentativas.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
              >
                <span className="flex-1 truncate text-muted-foreground">
                  {new Date(t.started_at).toLocaleDateString("pt-BR")}
                </span>
                <span className="tabular-nums">
                  {t.score != null && t.max_score != null
                    ? `${Number(t.score).toFixed(0)}/${Number(t.max_score).toFixed(0)}`
                    : "—"}
                </span>
                <Badge
                  variant={t.passed ? "secondary" : t.status === "corrigida" ? "destructive" : "outline"}
                  className="text-[10px]"
                >
                  {t.passed ? "Aprovado" : t.status === "corrigida" ? "Reprovado" : t.status}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold">Linha do tempo</h3>
        {carregandoEventos ? (
          <Skeleton className="mt-3 h-24 w-full" />
        ) : !eventos?.length ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Nenhuma atividade registrada ainda.
          </p>
        ) : (
          <ol className="mt-3 space-y-2">
            {eventos.map((e) => {
              const cat = categoriaEvento(e.event_type);
              return (
                <li key={e.id} className="flex items-start gap-3 text-sm">
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      cat === "alerta"
                        ? "bg-amber-500"
                        : cat === "avaliacao"
                          ? "bg-blue-500"
                          : cat === "conteudo"
                            ? "bg-emerald-500"
                            : "bg-muted-foreground",
                    )}
                  />
                  <span className="flex-1">{rotuloEvento(e.event_type)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {new Date(e.occurred_at).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

function Indicador({
  icone,
  titulo,
  valor,
  detalhe,
}: {
  icone: React.ReactNode;
  titulo: string;
  valor: string;
  detalhe: string;
}) {
  return (
    <div className="rounded-lg border border-border px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icone}
        {titulo}
      </p>
      <p className="mt-1 text-lg font-semibold">{valor}</p>
      <p className="text-xs text-muted-foreground">{detalhe}</p>
    </div>
  );
}
