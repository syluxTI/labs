import { useState } from "react";
import { Navigate } from "react-router-dom";
import { format, isValid, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, CheckCircle2, Download, FileText, Loader2, RotateCcw, Sparkles, Undo2 } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { Sentry } from "@/lib/sentry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { baixarRelatorioDiagnosticoPdf } from "@/components/academia/pdf/RelatorioDiagnosticoPdf";
import {
  useAprovarRelatorio,
  useGerarRelatorio,
  useReabrirRelatorio,
  useRelatoriosParaRevisar,
  useSalvarRelatorio,
  useVejoTodosRelatorios,
  type RelatorioParaRevisar,
} from "@/hooks/academia/useAcademiaRelatorio";
import { validarRelatorio, type RelatorioAcademia } from "@/types/academia-relatorio";

/**
 * Revisão do relatório do diagnóstico antes de o aluno ver.
 *
 * Mesma tela, em espírito, da revisão de atas: a IA rascunha, ninguém publica
 * sem ler. A diferença é o que se edita — aqui o texto é longo e tem seções, e
 * o professor precisa poder mexer em cada uma sem abrir um editor de JSON.
 *
 * As NOTAS não são editáveis, e isso é deliberado: elas vêm das respostas do
 * aluno. Corrigir a leitura é revisão; corrigir a nota seria falsificar o
 * diagnóstico.
 */
export default function AcademiaAdminRelatorios() {
  const { isStaff } = useAuthContext();
  const { data: itens, isLoading } = useRelatoriosParaRevisar(!!isStaff);
  const { data: vejoTodos } = useVejoTodosRelatorios(!!isStaff);

  if (!isStaff) return <Navigate to="/academia/trilha" replace />;

  const pendentes = (itens ?? []).filter((i) => i.status !== "approved");

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold">Relatórios do diagnóstico</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Rascunhos escritos pela IA a partir das notas do aluno. Ele só vê depois que você
          liberar.{" "}
          {vejoTodos === false && "Aqui estão os alunos com quem você segue. "}
          {pendentes.length > 0 && `${pendentes.length} esperando revisão.`}
        </p>
      </header>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : !itens?.length ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-brl-primary" />
          <h2 className="font-semibold">
            {vejoTodos === false
              ? "Nenhum aluno seu com diagnóstico concluído"
              : "Nenhum diagnóstico concluído ainda"}
          </h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            {vejoTodos === false
              ? "Aparece aqui o aluno com quem você tem reunião marcada, assim que ele terminar de responder o diagnóstico."
              : "Assim que um aluno terminar de responder, ele aparece aqui para você gerar e revisar o relatório."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {itens.map((item) => (
            // UM CARTÃO QUEBRADO NÃO DERRUBA A FILA. Sem esta cerca, qualquer
            // exceção ao desenhar um relatório sobe até o limite da rota e o
            // staff vê "Algo deu errado" no lugar da tela inteira — perdendo
            // acesso também aos relatórios que estão perfeitos.
            <Sentry.ErrorBoundary
              key={item.sessao_id}
              fallback={<CartaoQuebrado item={item} />}
            >
              <CartaoRelatorio item={item} />
            </Sentry.ErrorBoundary>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A data só é escrita quando existe E é legível.
 *
 * `format` de uma data inválida LANÇA (`RangeError: Invalid time value`), e
 * aqui isso custaria a tela inteira por causa de um carimbo torto no banco.
 */
function dataDeConclusao(concluidoEm: string | null): string {
  if (!concluidoEm) return "Sem data de conclusão";
  const d = parseISO(concluidoEm);
  if (!isValid(d)) return "Sem data de conclusão";
  return `Respondeu em ${format(d, "d 'de' MMMM", { locale: ptBR })}`;
}

/**
 * O que sobra quando desenhar o cartão falhou de um jeito não previsto.
 *
 * Mantém a linha na fila — com o nome de quem é — em vez de fazer o aluno
 * desaparecer da lista. Some da tela é pior que aparecer com defeito: ninguém
 * procura o que não sabe que existe.
 */
function CartaoQuebrado({ item }: { item: RelatorioParaRevisar }) {
  return (
    <section className="rounded-xl border border-amber-500/40 bg-card p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
        {item.aluno_nome} · {item.empresa_nome}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Não foi possível exibir este relatório. A equipe técnica já foi avisada — os
        outros da fila continuam disponíveis.
      </p>
    </section>
  );
}

function CartaoRelatorio({ item }: { item: RelatorioParaRevisar }) {
  const gerar = useGerarRelatorio();
  const salvar = useSalvarRelatorio();
  const aprovar = useAprovarRelatorio();
  const reabrir = useReabrirRelatorio();

  const [rascunho, setRascunho] = useState<RelatorioAcademia | null>(item.relatorio);
  const [editando, setEditando] = useState(false);

  const aprovado = item.status === "approved";
  const gerando = item.status === "generating" || gerar.isPending;
  const falhou = item.status === "failed";

  // O FORMATO É CONFERIDO ANTES DE DESENHAR, e não só na hora de salvar.
  //
  // O que está no banco é o que a IA escreveu, e o edge function gravou sem
  // validar — um relatório a que falte uma seção chega aqui como objeto
  // incompleto. Lendo `.ranking_pilares.pilares` de um desses, o render lança,
  // e a exceção derruba a ROTA INTEIRA: a fila some, inclusive os relatórios
  // que estão bem. Era exatamente isso que acontecia.
  //
  // Quem é conferido é o que veio do BANCO, nunca o rascunho em edição: um
  // campo apagado por um instante deixaria o texto temporariamente inválido e
  // o editor sumiria embaixo dos dedos de quem está revisando.
  const checagem = item.relatorio ? validarRelatorio(item.relatorio) : null;
  const formatoQuebrado = !!checagem && !checagem.ok;
  const atual = formatoQuebrado ? null : (rascunho ?? item.relatorio);

  function editar(mudanca: (r: RelatorioAcademia) => void) {
    if (!atual) return;
    // Cópia profunda barata: o objeto é pequeno e vem de JSON, e mutar o que
    // está no cache do React Query faria a tela mentir sobre o que foi salvo.
    const copia = JSON.parse(JSON.stringify(atual)) as RelatorioAcademia;
    mudanca(copia);
    setRascunho(copia);
  }

  function salvarEdicao() {
    if (!atual) return;
    const check = validarRelatorio(atual);
    if (!check.ok) {
      toast.error(`Não dá para salvar: ${check.erro}`);
      return;
    }
    salvar.mutate({ sessaoId: item.sessao_id, relatorio: check.relatorio! });
    setEditando(false);
  }

  return (
    <section
      className={`rounded-xl border bg-card p-5 ${
        aprovado ? "border-border" : "border-brl-primary/40"
      }`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold">
            <FileText className="h-4 w-4 shrink-0 text-brl-primary" />
            {item.aluno_nome} · {item.empresa_nome}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {dataDeConclusao(item.concluido_em)}
            {item.overall_score != null && ` · nota ${Number(item.overall_score).toFixed(1)}`}
          </p>
        </div>
        <Badge variant={aprovado ? "secondary" : "outline"} className="shrink-0 text-[10px]">
          {aprovado ? "liberado" : falhou ? "falhou" : gerando ? "gerando" : item.status}
        </Badge>
      </div>

      {!atual ? (
        <div className="space-y-3">
          {formatoQuebrado ? (
            // Nomeia o campo em vez de dizer só "deu erro": o professor não
            // conserta o JSON, mas saber que o texto saiu incompleto é o que
            // separa "clica em gerar de novo" de "abre um chamado".
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <span>
                O relatório salvo está incompleto ({checagem.erro}). Gere de novo para
                reescrevê-lo.
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {falhou
                ? "A geração falhou. Tente de novo — se persistir, é a chave da IA ou o serviço fora."
                : "O aluno terminou o diagnóstico, mas o relatório ainda não foi escrito."}
            </p>
          )}
          <Button size="sm" disabled={gerando} onClick={() => gerar.mutate(item.sessao_id)}>
            {gerando ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-1.5 h-4 w-4" />
            )}
            {formatoQuebrado ? "Gerar de novo" : "Rascunhar agora"}
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
            {/* Notas em cima, e sem campo de edição: elas são a resposta do
                aluno. O que se revisa é a leitura delas. */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Notas (não editáveis)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {atual.ranking_pilares.pilares.map((p) => (
                  <span
                    key={p.nome}
                    className="rounded-full border border-border bg-card px-2.5 py-1 text-xs"
                  >
                    {p.nome} <span className="font-semibold">{p.nota.toFixed(1)}</span>
                  </span>
                ))}
              </div>
            </div>

            {editando ? (
              <div className="space-y-4">
                <CampoTexto
                  rotulo="Resumo executivo"
                  linhas={6}
                  valor={atual.resumo_executivo.texto}
                  onChange={(v) => editar((r) => void (r.resumo_executivo.texto = v))}
                />
                {atual.resumo_executivo.pontos_chave.map((ponto, i) => (
                  <CampoLinha
                    key={i}
                    rotulo={`Ponto-chave ${i + 1}`}
                    valor={ponto}
                    onChange={(v) => editar((r) => void (r.resumo_executivo.pontos_chave[i] = v))}
                  />
                ))}
                <CampoLinha
                  rotulo="Insight do ranking"
                  valor={atual.ranking_pilares.insight}
                  onChange={(v) => editar((r) => void (r.ranking_pilares.insight = v))}
                />
                {atual.ranking_pilares.pilares.map((p, i) => (
                  <CampoLinha
                    key={p.nome}
                    rotulo={`Leitura — ${p.nome}`}
                    valor={p.leitura}
                    onChange={(v) => editar((r) => void (r.ranking_pilares.pilares[i].leitura = v))}
                  />
                ))}
                {atual.pontos_criticos.pontos.map((ponto, i) => (
                  <div key={i} className="space-y-2 rounded-lg border border-border p-3">
                    <CampoLinha
                      rotulo={`Ponto crítico ${i + 1} — título`}
                      valor={ponto.titulo}
                      onChange={(v) => editar((r) => void (r.pontos_criticos.pontos[i].titulo = v))}
                    />
                    <CampoTexto
                      rotulo="Descrição"
                      linhas={3}
                      valor={ponto.descricao}
                      onChange={(v) => editar((r) => void (r.pontos_criticos.pontos[i].descricao = v))}
                    />
                    <CampoTexto
                      rotulo="Por onde começar"
                      linhas={3}
                      valor={ponto.recomendacao}
                      onChange={(v) =>
                        editar((r) => void (r.pontos_criticos.pontos[i].recomendacao = v))
                      }
                    />
                  </div>
                ))}
                <CampoTexto
                  rotulo="Próximos passos"
                  linhas={3}
                  valor={atual.proximos_passos.texto}
                  onChange={(v) => editar((r) => void (r.proximos_passos.texto = v))}
                />
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <p className="font-medium">{atual.resumo_executivo.titulo}</p>
                <p className="text-muted-foreground">{atual.resumo_executivo.texto}</p>
                <ul className="list-inside list-disc text-muted-foreground">
                  {atual.resumo_executivo.pontos_chave.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
                <p className="pt-2 font-medium">{atual.pontos_criticos.titulo}</p>
                {atual.pontos_criticos.pontos.map((p, i) => (
                  <div key={i} className="rounded-md border border-border bg-card p-3">
                    <p className="font-medium">{p.titulo}</p>
                    <p className="mt-1 text-muted-foreground">{p.descricao}</p>
                    <p className="mt-1 text-brl-primary">{p.recomendacao}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {editando ? (
              <>
                <Button size="sm" disabled={salvar.isPending} onClick={salvarEdicao}>
                  Salvar alterações
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setRascunho(item.relatorio);
                    setEditando(false);
                  }}
                >
                  Cancelar
                </Button>
              </>
            ) : (
              <>
                {!aprovado && (
                  <Button
                    size="sm"
                    disabled={aprovar.isPending}
                    onClick={() =>
                      aprovar.mutate({ sessaoId: item.sessao_id, relatorio: atual ?? undefined })
                    }
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    Liberar para o aluno
                  </Button>
                )}
                {aprovado && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={reabrir.isPending}
                    onClick={() => reabrir.mutate(item.sessao_id)}
                  >
                    <Undo2 className="mr-1.5 h-4 w-4" />
                    Reabrir
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setEditando(true)}>
                  Editar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={gerando}
                  onClick={() => {
                    // Regerar joga fora o que foi editado. Perguntar é barato;
                    // recuperar um texto revisado à mão não é.
                    if (
                      item.relatorio &&
                      !window.confirm("Gerar de novo substitui o texto atual, incluindo suas edições. Continuar?")
                    ) {
                      return;
                    }
                    gerar.mutate(item.sessao_id);
                  }}
                >
                  <RotateCcw className="mr-1.5 h-4 w-4" />
                  Gerar de novo
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => atual && baixarRelatorioDiagnosticoPdf(atual)}
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  Ver o PDF
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function CampoLinha({
  rotulo,
  valor,
  onChange,
}: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="text-xs text-muted-foreground">{rotulo}</label>
      <Input value={valor} onChange={(e) => onChange(e.target.value)} className="text-sm" />
    </div>
  );
}

function CampoTexto({
  rotulo,
  valor,
  linhas,
  onChange,
}: {
  rotulo: string;
  valor: string;
  linhas: number;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1">
      <label className="text-xs text-muted-foreground">{rotulo}</label>
      <Textarea
        rows={linhas}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        className="resize-none text-sm"
      />
    </div>
  );
}
