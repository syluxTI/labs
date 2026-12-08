/**
 * Editor do Relatório de Inteligência (Diagnóstico Estrutural).
 *
 * O consultor revisa e reescreve a PROSA que a IA gerou, na ordem dos slides
 * do deck. O que NÃO aparece aqui é deliberado: Índice CORE, nota por pilar,
 * papel no ciclo, corte e impacto vêm da matriz (`useDiagnosticoDocumento`) e
 * são impressos direto do banco — editá-los faria o documento contradizer o
 * app do qual ele é a memória.
 *
 * Cada campo mostra o orçamento de caracteres do slide. Não é firula: o deck
 * tem layout fixo (720×405pt) e texto acima do teto corta na página. Os
 * limites são os mesmos que a edge function exige (`diagnostico-report-edicao`).
 */
import { useCallback } from "react";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import type { DiagnosticoEstruturalReport } from "@/types/core/ai-reports";
import { LIMITES, type Limite } from "@/lib/core/diagnostico-report-edicao";

interface Props {
  report: DiagnosticoEstruturalReport;
  onChange: (r: DiagnosticoEstruturalReport) => void;
  readOnly?: boolean;
  /** Nº de KRs que a regra de corte do ciclo exige — só informativo aqui. */
  krsEsperados: number;
}

/** Campo de texto com orçamento de caracteres visível. */
function Campo({
  label,
  value,
  onChange,
  limite,
  multiline = false,
  readOnly,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  limite: Limite;
  multiline?: boolean;
  readOnly?: boolean;
  hint?: string;
}) {
  const n = (value ?? "").trim().length;
  const fora = n < limite.min || n > limite.max;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label className="text-xs">{label}</Label>
        <span
          className={cn(
            "text-[11px] tabular-nums",
            fora ? "text-destructive font-medium" : "text-muted-foreground",
          )}
        >
          {n}/{limite.max}
          {n < limite.min ? ` · mín ${limite.min}` : ""}
        </span>
      </div>
      {multiline ? (
        <Textarea
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          readOnly={readOnly}
          rows={Math.min(8, Math.max(3, Math.ceil((value?.length ?? 0) / 90)))}
          className={cn(fora && "border-destructive/60 focus-visible:ring-destructive/30")}
        />
      ) : (
        <Input
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          readOnly={readOnly}
          className={cn(fora && "border-destructive/60 focus-visible:ring-destructive/30")}
        />
      )}
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Secao({
  titulo,
  slide,
  children,
}: {
  titulo: string;
  slide: string;
  children: React.ReactNode;
}) {
  return (
    <CorePanel
      title={titulo}
      action={
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {slide}
        </span>
      }
      bodyClassName="space-y-4"
    >
      {children}
    </CorePanel>
  );
}

export function DiagnosticoReportEditor({
  report,
  onChange,
  readOnly = false,
  krsEsperados,
}: Props) {
  /** Patch imutável: clona, muta o rascunho, devolve. */
  const patch = useCallback(
    (fn: (draft: DiagnosticoEstruturalReport) => void) => {
      const draft = structuredClone(report);
      fn(draft);
      onChange(draft);
    },
    [report, onChange],
  );

  const labelPilar = (p: Pilar | string) => PILAR_LABELS[p as Pilar] ?? p;

  return (
    <div className="space-y-4">
      {/* ── Sumário executivo ── */}
      <Secao titulo="Sumário executivo" slide="Slide 2">
        {(
          [
            ["quem_somos", "Quem somos"],
            ["onde_estamos", "Onde estamos"],
            ["onde_queremos_chegar", "Onde queremos chegar"],
          ] as const
        ).map(([key, nome]) => (
          <div key={key} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {nome}
            </p>
            <Campo
              label="Título"
              value={report.sumario?.[key]?.titulo ?? ""}
              onChange={(v) => patch((d) => { d.sumario[key].titulo = v; })}
              limite={LIMITES.blocoTitulo}
              readOnly={readOnly}
            />
            <Campo
              label="Texto"
              value={report.sumario?.[key]?.texto ?? ""}
              onChange={(v) => patch((d) => { d.sumario[key].texto = v; })}
              limite={LIMITES.sumarioTexto}
              multiline
              readOnly={readOnly}
            />
          </div>
        ))}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Destaques da faixa inferior
          </p>
          <p className="text-[11px] text-muted-foreground">
            O 4º chip (Score CORE) é impresso da matriz e não se edita.
          </p>
          {(report.sumario?.destaques ?? []).map((d, i) => (
            <div key={i} className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/20 p-3 sm:grid-cols-2">
              <Campo
                label={`Rótulo ${i + 1}`}
                value={d.label}
                onChange={(v) => patch((x) => { x.sumario.destaques[i].label = v; })}
                limite={LIMITES.destaqueLabel}
                readOnly={readOnly}
              />
              <Campo
                label={`Valor ${i + 1}`}
                value={d.valor}
                onChange={(v) => patch((x) => { x.sumario.destaques[i].valor = v; })}
                limite={LIMITES.destaqueValor}
                readOnly={readOnly}
              />
            </div>
          ))}
        </div>
      </Secao>

      {/* ── Fluxo do sistema ── */}
      <Secao titulo="Visão estrutural: o fluxo do sistema" slide="Slide 3">
        <p className="text-[11px] text-muted-foreground">
          A ordem dos pilares é a cadeia causal do diagnóstico. Os 4 pilares
          precisam aparecer, cada um uma vez.
        </p>
        {(report.fluxo_sistema?.cadeia ?? []).map((c, i) => (
          <div key={i} className="flex items-end gap-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="w-32 shrink-0">
              <Label className="text-xs">Pilar {i + 1}</Label>
              <p className="text-sm font-medium mt-1.5">{labelPilar(c.pilar)}</p>
            </div>
            <div className="flex-1">
              <Campo
                label="Etiqueta"
                value={c.tag}
                onChange={(v) => patch((x) => { x.fluxo_sistema.cadeia[i].tag = v; })}
                limite={LIMITES.cadeiaTag}
                readOnly={readOnly}
              />
            </div>
          </div>
        ))}
        <Campo
          label="Interdependência sistêmica e efeito cascata"
          value={report.fluxo_sistema?.efeito_cascata ?? ""}
          onChange={(v) => patch((d) => { d.fluxo_sistema.efeito_cascata = v; })}
          limite={LIMITES.efeitoCascata}
          multiline
          readOnly={readOnly}
        />
      </Secao>

      {/* ── Matriz de contradições ── */}
      <Secao titulo="Análise de coerência: matriz de contradições" slide="Slide 4">
        {(report.matriz_contradicoes ?? []).map((m, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {labelPilar(m.pilar)}
            </p>
            <Campo
              label="Percepção interna"
              value={m.percepcao_interna}
              onChange={(v) => patch((x) => { x.matriz_contradicoes[i].percepcao_interna = v; })}
              limite={LIMITES.percepcaoInterna}
              multiline
              readOnly={readOnly}
            />
            <Campo
              label="Realidade operacional"
              value={m.realidade_operacional}
              onChange={(v) => patch((x) => { x.matriz_contradicoes[i].realidade_operacional = v; })}
              limite={LIMITES.realidadeOperacional}
              multiline
              readOnly={readOnly}
            />
            <Campo
              label="Evidência técnica"
              value={m.evidencia_tecnica}
              onChange={(v) => patch((x) => { x.matriz_contradicoes[i].evidencia_tecnica = v; })}
              limite={LIMITES.evidenciaTecnica}
              multiline
              readOnly={readOnly}
            />
            <Campo
              label="Leitura CORE"
              value={m.leitura_core}
              onChange={(v) => patch((x) => { x.matriz_contradicoes[i].leitura_core = v; })}
              limite={LIMITES.leituraCore}
              readOnly={readOnly}
            />
          </div>
        ))}
      </Secao>

      {/* ── Força de atuação por pilar ── */}
      {(report.forca_por_pilar ?? []).map((f, i) => (
        <Secao
          key={f.pilar}
          titulo={`Força de atuação: ${labelPilar(f.pilar)}`}
          slide={`Slide ${5 + i}`}
        >
          <p className="text-[11px] text-muted-foreground">
            O Score CORE deste slide vem da matriz e não se edita.
          </p>
          {(
            [
              ["contradicao", "Contradição"],
              ["sintomas", "Sintomas"],
              ["causa_raiz", "Causa raiz"],
            ] as const
          ).map(([key, nome]) => (
            <div key={key} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {nome}
              </p>
              <Campo
                label="Título"
                value={f[key]?.titulo ?? ""}
                onChange={(v) => patch((x) => { x.forca_por_pilar[i][key].titulo = v; })}
                limite={LIMITES.blocoTitulo}
                readOnly={readOnly}
              />
              <Campo
                label="Texto"
                value={f[key]?.texto ?? ""}
                onChange={(v) => patch((x) => { x.forca_por_pilar[i][key].texto = v; })}
                limite={LIMITES.forcaTexto}
                multiline
                readOnly={readOnly}
              />
            </div>
          ))}
        </Secao>
      ))}

      {/* ── Mapa de perdas ── */}
      <Secao titulo="Mapa de perdas: o vazamento financeiro" slide="Slide 9">
        <div className="space-y-1.5">
          <Label className="text-xs">Potencial mensal (R$)</Label>
          <Input
            type="number"
            value={report.mapa_perdas?.potencial_mensal_brl ?? 0}
            onChange={(e) =>
              patch((d) => {
                d.mapa_perdas.potencial_mensal_brl = Number(e.target.value) || 0;
              })
            }
            readOnly={readOnly}
          />
          <p className="text-[11px] text-muted-foreground">
            O total do vazamento e a barra "Real" são calculados pelo documento
            (potencial menos a soma das perdas) — a soma precisa ficar abaixo do
            potencial.
          </p>
        </div>
        {(report.mapa_perdas?.perdas ?? []).map((x, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Perda {i + 1}
              </p>
              {!readOnly && (report.mapa_perdas?.perdas?.length ?? 0) > 2 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => patch((d) => { d.mapa_perdas.perdas.splice(i, 1); })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
            <Campo
              label="Título"
              value={x.titulo}
              onChange={(v) => patch((d) => { d.mapa_perdas.perdas[i].titulo = v; })}
              limite={LIMITES.perdaTitulo}
              readOnly={readOnly}
            />
            <div className="space-y-1.5">
              <Label className="text-xs">Valor mensal (R$)</Label>
              <Input
                type="number"
                value={x.valor_brl}
                onChange={(e) =>
                  patch((d) => {
                    d.mapa_perdas.perdas[i].valor_brl = Number(e.target.value) || 0;
                  })
                }
                readOnly={readOnly}
              />
            </div>
            <Campo
              label="Descrição"
              value={x.descricao}
              onChange={(v) => patch((d) => { d.mapa_perdas.perdas[i].descricao = v; })}
              limite={LIMITES.perdaDescricao}
              multiline
              readOnly={readOnly}
            />
          </div>
        ))}
        {!readOnly && (report.mapa_perdas?.perdas?.length ?? 0) < 4 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              patch((d) => {
                d.mapa_perdas.perdas.push({ titulo: "", valor_brl: 0, descricao: "" });
              })
            }
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Adicionar perda
          </Button>
        ) : null}
      </Secao>

      {/* ── Árvore de causa raiz ── */}
      <Secao titulo="Árvore de causa raiz" slide="Slide 10">
        <Campo
          label="Sintomas visíveis"
          value={report.arvore_causa_raiz?.sintomas_visiveis ?? ""}
          onChange={(v) => patch((d) => { d.arvore_causa_raiz.sintomas_visiveis = v; })}
          limite={LIMITES.arvoreBloco}
          multiline
          readOnly={readOnly}
        />
        <Campo
          label="Causas imediatas (por quê nível 1)"
          value={report.arvore_causa_raiz?.causas_imediatas ?? ""}
          onChange={(v) => patch((d) => { d.arvore_causa_raiz.causas_imediatas = v; })}
          limite={LIMITES.arvoreBloco}
          multiline
          readOnly={readOnly}
        />
        <Campo
          label="Causas subjacentes (por quê nível 2)"
          value={report.arvore_causa_raiz?.causas_subjacentes ?? ""}
          onChange={(v) => patch((d) => { d.arvore_causa_raiz.causas_subjacentes = v; })}
          limite={LIMITES.arvoreBloco}
          multiline
          readOnly={readOnly}
        />
        <Campo
          label="Causa raiz fundamental (banner amarelo)"
          value={report.arvore_causa_raiz?.causa_raiz_fundamental ?? ""}
          onChange={(v) => patch((d) => { d.arvore_causa_raiz.causa_raiz_fundamental = v; })}
          limite={LIMITES.causaRaizFundamental}
          readOnly={readOnly}
          hint="Frase curta, em caixa alta no documento."
        />
      </Secao>

      {/* ── Prioridade e foco ── */}
      <Secao titulo="Prioridade e foco do ciclo" slide="Slide 11">
        <p className="text-[11px] text-muted-foreground">
          O quadrante e a justificativa de cada pilar (por que entrou ou ficou
          de fora) saem da matriz do ciclo — são o mesmo texto que a tela de
          Score de Maturidade mostra e não se editam aqui. Abaixo, só o que o
          ciclo deliberadamente não fará.
        </p>
        <Campo
          label="Exclusões estratégicas"
          value={report.prioridade_foco?.exclusoes_texto ?? ""}
          onChange={(v) => patch((d) => { d.prioridade_foco.exclusoes_texto = v; })}
          limite={LIMITES.exclusoesTexto}
          multiline
          readOnly={readOnly}
        />
      </Secao>

      {/* ── Sistema em movimento ── */}
      <Secao titulo="O sistema em movimento" slide="Slide 12">
        {(report.sistema_em_movimento?.prioridades ?? []).map((x, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Prioridade {i + 1}
              </p>
              {!readOnly && (report.sistema_em_movimento?.prioridades?.length ?? 0) > 1 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => patch((d) => { d.sistema_em_movimento.prioridades.splice(i, 1); })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
            <Campo
              label="Título"
              value={x.titulo}
              onChange={(v) => patch((d) => { d.sistema_em_movimento.prioridades[i].titulo = v; })}
              limite={LIMITES.prioridadeTitulo}
              readOnly={readOnly}
            />
            <Campo
              label="Métrica"
              value={x.metrica}
              onChange={(v) => patch((d) => { d.sistema_em_movimento.prioridades[i].metrica = v; })}
              limite={LIMITES.prioridadeMetrica}
              readOnly={readOnly}
            />
            <Campo
              label="Nota"
              value={x.nota}
              onChange={(v) => patch((d) => { d.sistema_em_movimento.prioridades[i].nota = v; })}
              limite={LIMITES.prioridadeNota}
              multiline
              readOnly={readOnly}
            />
          </div>
        ))}
        {!readOnly && (report.sistema_em_movimento?.prioridades?.length ?? 0) < 2 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              patch((d) => {
                d.sistema_em_movimento.prioridades.push({ titulo: "", metrica: "", nota: "" });
              })
            }
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Adicionar prioridade
          </Button>
        ) : null}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Sistema alinhado (card amarelo)
          </p>
          {(report.sistema_em_movimento?.resultado ?? []).map((linha, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <Campo
                  label={`Linha ${i + 1}`}
                  value={linha}
                  onChange={(v) => patch((d) => { d.sistema_em_movimento.resultado[i] = v; })}
                  limite={LIMITES.resultadoLinha}
                  readOnly={readOnly}
                />
              </div>
              {!readOnly && (report.sistema_em_movimento?.resultado?.length ?? 0) > 2 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => patch((d) => { d.sistema_em_movimento.resultado.splice(i, 1); })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          ))}
          {!readOnly && (report.sistema_em_movimento?.resultado?.length ?? 0) < 4 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => patch((d) => { d.sistema_em_movimento.resultado.push(""); })}
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Adicionar linha
            </Button>
          ) : null}
        </div>
      </Secao>

      {/* ── OKR: um bloco por objetivo ── */}
      <Secao titulo="OKR do ciclo" slide={`Slides 13+ · ${(report.okr?.objetivos ?? []).length} objetivo(s)`}>
        <p className="text-[11px] text-muted-foreground">
          A regra de corte do ciclo exige {krsEsperados} objetivos, cada um com
          3 a 5 KRs e 2 a 4 KPIs. Cada objetivo vira um slide.
        </p>
        {(report.okr?.objetivos ?? []).map((o, oi) => {
          const krs = o.krs ?? [];
          const kpis = o.kpis ?? [];
          return (
            <div key={oi} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Objetivo {oi + 1} · {labelPilar(o.pilar)}
              </p>
              <Campo
                label="Objetivo (claro, mensurável e direcionado)"
                value={o.objetivo}
                onChange={(v) => patch((d) => { d.okr.objetivos[oi].objetivo = v; })}
                limite={LIMITES.okrObjetivo}
                multiline
                readOnly={readOnly}
              />

              <p className="text-[11px] font-medium text-muted-foreground pt-1">
                Key results ({krs.length}/3 a 5)
              </p>
              {krs.map((k, i) => (
                <div key={i} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-muted-foreground">
                      KR{i + 1}
                    </p>
                    {!readOnly && krs.length > 3 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => patch((d) => { d.okr.objetivos[oi].krs.splice(i, 1); })}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                  <Campo
                    label="Descrição"
                    value={k.descricao}
                    onChange={(v) => patch((d) => { d.okr.objetivos[oi].krs[i].descricao = v; })}
                    limite={LIMITES.krDescricao}
                    multiline
                    readOnly={readOnly}
                  />
                  <Campo
                    label="Meta"
                    value={k.meta}
                    onChange={(v) => patch((d) => { d.okr.objetivos[oi].krs[i].meta = v; })}
                    limite={LIMITES.krMeta}
                    multiline
                    readOnly={readOnly}
                  />
                </div>
              ))}
              {!readOnly && krs.length < 5 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    patch((d) => {
                      d.okr.objetivos[oi].krs.push({ descricao: "", meta: "" });
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" /> Adicionar KR
                </Button>
              ) : null}

              <p className="text-[11px] font-medium text-muted-foreground pt-1">
                KPIs de acompanhamento ({kpis.length}/2 a 4)
              </p>
              {kpis.map((k, i) => (
                <div key={i} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-muted-foreground">
                      KPI {i + 1}
                    </p>
                    {!readOnly && kpis.length > 2 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => patch((d) => { d.okr.objetivos[oi].kpis.splice(i, 1); })}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Campo
                      label="Nome"
                      value={k.nome}
                      onChange={(v) => patch((d) => { d.okr.objetivos[oi].kpis[i].nome = v; })}
                      limite={LIMITES.kpiNome}
                      readOnly={readOnly}
                    />
                    <Campo
                      label="Valor atual"
                      value={k.valor_atual}
                      onChange={(v) => patch((d) => { d.okr.objetivos[oi].kpis[i].valor_atual = v; })}
                      limite={LIMITES.kpiValorAtual}
                      readOnly={readOnly}
                    />
                    <Campo
                      label="Meta"
                      value={k.meta}
                      onChange={(v) => patch((d) => { d.okr.objetivos[oi].kpis[i].meta = v; })}
                      limite={LIMITES.kpiMeta}
                      readOnly={readOnly}
                    />
                  </div>
                </div>
              ))}
              {!readOnly && kpis.length < 4 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    patch((d) => {
                      d.okr.objetivos[oi].kpis.push({ nome: "", valor_atual: "", meta: "" });
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" /> Adicionar KPI
                </Button>
              ) : null}
            </div>
          );
        })}
      </Secao>

      {/* ── Cronograma ── */}
      <Secao titulo="Cronograma de implementação" slide="Slide 14">
        {(report.cronograma ?? []).map((f, i) => (
          <div key={i} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Fase {i + 1}
              </p>
              {!readOnly && (report.cronograma?.length ?? 0) > 4 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => patch((d) => { d.cronograma.splice(i, 1); })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
            <Campo
              label="Nome"
              value={f.nome}
              onChange={(v) => patch((d) => { d.cronograma[i].nome = v; })}
              limite={LIMITES.cronogramaNome}
              readOnly={readOnly}
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Semana inicial (1-16)</Label>
                <Input
                  type="number"
                  min={1}
                  max={16}
                  value={f.semana_inicio}
                  onChange={(e) =>
                    patch((d) => {
                      d.cronograma[i].semana_inicio = Number(e.target.value) || 1;
                    })
                  }
                  readOnly={readOnly}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Semana final (1-16)</Label>
                <Input
                  type="number"
                  min={1}
                  max={16}
                  value={f.semana_fim}
                  onChange={(e) =>
                    patch((d) => {
                      d.cronograma[i].semana_fim = Number(e.target.value) || 1;
                    })
                  }
                  readOnly={readOnly}
                />
              </div>
            </div>
            <Campo
              label="Foco principal"
              value={f.foco}
              onChange={(v) => patch((d) => { d.cronograma[i].foco = v; })}
              limite={LIMITES.cronogramaFoco}
              multiline
              readOnly={readOnly}
            />
          </div>
        ))}
        {!readOnly && (report.cronograma?.length ?? 0) < 6 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              patch((d) => {
                d.cronograma.push({ nome: "", semana_inicio: 1, semana_fim: 4, foco: "" });
              })
            }
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Adicionar fase
          </Button>
        ) : null}
      </Secao>

      {/* ── Fecho ── */}
      <Secao titulo="Fecho" slide="Slide 15">
        <Campo
          label="Frase"
          value={report.fecho?.frase ?? ""}
          onChange={(v) => patch((d) => { d.fecho.frase = v; })}
          limite={LIMITES.fechoFrase}
          multiline
          readOnly={readOnly}
        />
        <Campo
          label="Destaque (trecho pintado de amarelo)"
          value={report.fecho?.destaque ?? ""}
          onChange={(v) => patch((d) => { d.fecho.destaque = v; })}
          limite={LIMITES.fechoDestaque}
          readOnly={readOnly}
          hint="Precisa ser um trecho literal da frase acima."
        />
      </Secao>
    </div>
  );
}
