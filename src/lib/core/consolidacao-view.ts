/**
 * View-model da tela de Consolidação (Fase 6) — cliente e console.
 *
 * A tela reproduz `docs/core/consolidacao.html`, em três abas:
 *
 *   1. Evolução — indicadores antes → agora, antes vs depois do ciclo, score
 *      por pilar (início vs reaplicação do checklist), o que a melhora do
 *      pilar gera nos outros e o direcionamento do próximo ciclo;
 *   2. PESTEL — as 6 dimensões do macroambiente com ameaças, oportunidades e
 *      o mapa impacto × controle × horizonte (`pestel_completo_report`).
 *      Segue montada em `vm.pestel` para ciclos antigos, mas a UI não a
 *      exibe mais — os textos da tela não a anunciam;
 *   3. Parecer Executivo — o fecho formal do ciclo (`relatorio_final_report`):
 *      resultado dos indicadores, resolvido/pendente, leitura do consultor,
 *      recomendação para o Ciclo N+1, condição de risco e encerramento.
 *
 * Fontes: `core.kpi_measurements` + fichas de KPI (números), `matriz_decisao`
 * e os dois checklists de maturidade (scores), `plan_action_progress` e as
 * atas (execução e ritual), o artefato `direcionamento` (decisão do
 * consultor) e os dois relatórios da IA (prosa). Número nenhum é inventado:
 * sem reaplicação do checklist o "depois" diz "em revisão"; sem relatório a
 * aba avisa que ele ainda não foi gerado. O mock (só staff / `?demo=1`) é
 * tudo-ou-nada, como na Priorização.
 *
 * Módulo puro — as regras de mapeamento testam rápido aqui.
 */

import {
  CICLO_LABELS,
  PILAR_LABELS,
  PILARES,
  PLANO_EXECUCAO_WEEKS,
  averageMaturity,
  type CicloMaturidade,
  type MaturityScore,
  type Pilar,
} from "@/lib/core-methodology";
import { classifyIndiceCore } from "@/lib/core-matriz";
import { CHECKLIST_MATURIDADE } from "@/data/core/checklist-maturidade";
import type { MatrizDecisaoRow } from "@/hooks/core/useMatrizDecisao";
import type {
  PestelCompletoReport,
  PestelControle,
  PestelHorizonte,
  PestelTipoImpacto,
  RelatorioFinalReport,
} from "@/types/core/ai-reports";
import {
  INDICE_CHIP,
  toParagrafos,
  type Tone,
  type ViewSource,
} from "@/lib/core/priorizacao-view";
import {
  atingiuMeta,
  fmtDiaMes,
  fmtValor,
  normalizeNome,
  parseNumero,
  progressoPct,
  semanaDoCiclo,
  type KpiMeasurementInput,
} from "@/lib/core/arquitetura-view";

// ───────────────────────────── Inputs ─────────────────────────────

export interface ConsolidacaoCycleInput {
  cycle_number: number;
  pilar_principal: string | null;
  pilar_secundario: string | null;
  started_at: string | null;
  expected_end_at: string | null;
  /** `engagements.completed_at` — o encerramento formal. */
  completed_at: string | null;
  /** `engagements.status`. */
  status: string;
}

export interface ChecklistAnswerInput {
  score: number | null;
  hasEvidence: boolean;
}

/** Conteúdo de `checklist_maturidade` / `checklist_maturidade_final`. */
export interface ChecklistContentInput {
  answers?: Record<string, ChecklistAnswerInput>;
}

/** Uma linha da ficha de KPIs de um pilar (artefato `kpis`). */
export interface KpiDefInput {
  pilar: Pilar;
  name: string;
  baseline?: string;
  target?: string;
  unit?: string;
}

/** Conteúdo do artefato `direcionamento`. */
export interface DirecionamentoContentInput {
  proximoCiclo?: CicloMaturidade | null;
  novosPilares?: Array<{ id: string; pilar: Pilar; rationale: string }>;
  hipoteses?: string;
  riscos?: string;
  data_inicio_estimada?: string;
}

export interface ResolveConsolidacaoInput {
  cycle: ConsolidacaoCycleInput;
  empresa: string;
  donoNome: string | null;
  consultorNome: string | null;
  matriz: MatrizDecisaoRow | null;
  checklistInicial: ChecklistContentInput | null;
  checklistFinal: ChecklistContentInput | null;
  kpis: KpiDefInput[];
  measurements: KpiMeasurementInput[];
  /** Status de cada ação do plano (`plan_action_progress.status`). */
  planStatuses: string[];
  /** Atas quinzenais assinadas × reuniões quinzenais previstas. */
  atas: { assinadas: number; previstas: number };
  relatorioFinal: RelatorioFinalReport | null;
  relatorioFinalMeta: { generated_at: string } | null;
  pestel: PestelCompletoReport | null;
  pestelMeta: { generated_at: string } | null;
  direcionamento: DirecionamentoContentInput | null;
  allowMock: boolean;
  mock: ConsolidacaoViewModel;
  now?: Date;
}

// ───────────────────────────── View-model ─────────────────────────────

export interface KpiEvolucaoVM {
  nome: string;
  pilar: Pilar;
  pilarLabel: string;
  antes: string | null;
  atual: string | null;
  meta: string | null;
  /** 0-100 de baseline → meta; `null` sem os três números. */
  progressoPct: number | null;
  atingiu: boolean | null;
  tone: Tone;
}

export interface AntesDepoisLinhaVM {
  label: string;
  antes: string;
  antesTone: Tone;
  depois: string;
  depoisTone: Tone;
  /** Ex.: "↓ 16pp", "↑ 2". `null` sem os dois números. */
  delta: string | null;
  deltaTone: Tone;
}

export interface PilarEvolucaoVM {
  pilar: Pilar | "financeiro";
  label: string;
  papel: string;
  papelTone: Tone;
  tag: string;
  inicio: number | null;
  final: number | null;
}

export interface ImpactoCruzadoVM {
  pilar: Pilar;
  label: string;
  tone: Tone;
  /** Manchete do card. O relatório só traz o comentário, então fica `null`
   * (o rótulo "Pilar — efeito indireto" já identifica o card). */
  titulo: string | null;
  texto: string;
}

export interface DirecionamentoCardVM {
  label: string;
  tone: Tone;
  titulo: string;
  texto: string | null;
  itens: string[];
}

export interface EvolucaoVM {
  hero: { titulo: string; texto: string };
  /** Ex.: "Semana 9 de 16". `null` sem data de início. */
  semanaLabel: string | null;
  indicadores: KpiEvolucaoVM[];
  antesDepois: {
    antesTitulo: string;
    depoisTitulo: string;
    depoisChip: { label: string; tone: Tone };
    linhas: AntesDepoisLinhaVM[];
  };
  /** Banner "Metas ao fim das 16 semanas: …". */
  metas: string | null;
  pilares: PilarEvolucaoVM[];
  pilaresLegenda: { inicio: string; final: string };
  impactoCruzado: { titulo: string; colunas: ImpactoCruzadoVM[] };
  direcionamento: { titulo: string; cards: DirecionamentoCardVM[] };
}

export interface PestelDimVM {
  id: string;
  letra: string;
  label: string;
  tone: Tone;
  titulo: string;
  panorama: string;
  tipo: { label: string; tone: Tone };
  horizonte: { label: string; tone: Tone };
  controle: { label: string; tone: Tone };
  relevancia: { label: string; tone: Tone; nivel: number };
  ameacas: string[];
  oportunidades: string[];
  fatores: string[];
  fatorCritico: string | null;
}

export interface PestelVM {
  introducao: string | null;
  dimensoes: PestelDimVM[];
  sintese: { titulo: string; texto: string | null };
  recomendacoes: string[];
  fontes: string[];
  geradoEm: string | null;
}

export interface ParecerStatusVM {
  label: string;
  valor: string;
  meta: string | null;
  atingiu: boolean | null;
  tone: Tone;
}

export interface ParecerVM {
  hero: {
    titulo: string;
    cliente: string;
    meta: Array<{ label: string; valor: string; tone: Tone }>;
  };
  status: ParecerStatusVM[];
  resolvido: string[];
  pendente: string[];
  leitura: string[];
  leituraMeta: string | null;
  recomendacao: {
    pilaresCandidatos: { titulo: string; texto: string } | null;
    criteriosEntrada: string[];
    foraDoEscopo: string[];
  } | null;
  alerta: string | null;
  assinatura: {
    posicionamento: string | null;
    consultor: string;
    pilares: string;
    cliente: string;
    responsavelCliente: string;
    dataEncerramento: string;
    proximaEtapa: string;
    encerrado: boolean;
  };
}

export interface ConsolidacaoViewModel {
  source: ViewSource;
  header: {
    faseLabel: string;
    subtitulo: string;
    statusLabel: string;
    statusTone: Tone;
    chips: string[];
  };
  evolucao: EvolucaoVM;
  pestel: PestelVM | null;
  parecer: ParecerVM | null;
}

// ───────────────────────────── Helpers ─────────────────────────────

const MESES = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

/** "22 out 2025". */
export function fmtDataCompleta(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getDate()).padStart(2, "0")} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

/** "nov 2025". */
function fmtMesAno(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

/** Média ajustada por evidência de um pilar no checklist (0 = sem resposta). */
export function mediaPilarChecklist(
  pilar: Pilar,
  content: ChecklistContentInput | null,
): number | null {
  if (!content?.answers) return null;
  const section = CHECKLIST_MATURIDADE.find((s) => s.pilar === pilar);
  const ids = section?.affirmations.map((a) => a.id) ?? [];
  const valid = ids
    .map((id) => content.answers?.[id])
    .filter((a): a is ChecklistAnswerInput => !!a && a.score !== null)
    .map((a) => ({ pilar, score: a.score as MaturityScore, hasEvidence: a.hasEvidence }));
  return valid.length > 0 ? averageMaturity(valid) : null;
}

function mediaChecklist(content: ChecklistContentInput | null): number | null {
  const valores = PILARES.map((p) => mediaPilarChecklist(p, content)).filter(
    (v): v is number => v !== null && v > 0,
  );
  if (valores.length === 0) return null;
  return valores.reduce((a, b) => a + b, 0) / valores.length;
}

function indiceLabel(valor: number): string {
  return `${valor.toFixed(2)} — ${INDICE_CHIP[classifyIndiceCore(valor)].label}`;
}

function asPilar(value: string | null | undefined): Pilar | null {
  return value && value in PILAR_LABELS ? (value as Pilar) : null;
}

function serieDe(measurements: KpiMeasurementInput[], pilar: Pilar, nome: string) {
  const alvo = normalizeNome(nome);
  return measurements
    .filter((m) => m.pilar === pilar && normalizeNome(m.kpi_name) === alvo)
    .slice()
    .sort((a, b) => a.measured_at.localeCompare(b.measured_at));
}

/** "↓ 16pp" / "↑ 12pp" / "↓ 10 dias". */
function fmtDelta(antes: number, depois: number, unit: string | null): string | null {
  const d = depois - antes;
  if (d === 0) return null;
  const seta = d > 0 ? "↑" : "↓";
  const abs = Math.abs(d);
  const n = Number.isInteger(abs) ? String(abs) : abs.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  if (unit === "%") return `${seta} ${n}pp`;
  return `${seta} ${n}${unit ? ` ${unit}` : ""}`;
}

// ───────────────────────────── KPIs ─────────────────────────────

interface KpiEvolucaoInterno extends KpiEvolucaoVM {
  antesNum: number | null;
  atualNum: number | null;
  metaNum: number | null;
  unit: string | null;
}

function buildKpis(
  kpis: KpiDefInput[],
  measurements: KpiMeasurementInput[],
  pilaresDoCiclo: Pilar[],
): KpiEvolucaoInterno[] {
  const out: KpiEvolucaoInterno[] = [];
  for (const k of kpis) {
    if (!k.name?.trim() || !pilaresDoCiclo.includes(k.pilar)) continue;
    const serie = serieDe(measurements, k.pilar, k.name);
    const primeira = serie[0] ?? null;
    const ultima = serie.at(-1) ?? null;
    const unit = k.unit || ultima?.unit || primeira?.unit || null;
    const antesNum = parseNumero(k.baseline) ?? primeira?.value ?? null;
    const atualNum = ultima?.value ?? null;
    const metaNum = parseNumero(k.target) ?? ultima?.target_value ?? primeira?.target_value ?? null;
    const ok = atingiuMeta(antesNum, metaNum, atualNum);
    const pct = progressoPct(antesNum, metaNum, atualNum);
    out.push({
      nome: k.name,
      pilar: k.pilar,
      pilarLabel: PILAR_LABELS[k.pilar],
      antes: k.baseline?.trim() || (antesNum !== null ? fmtValor(antesNum, unit) : null),
      atual: atualNum !== null ? fmtValor(atualNum, unit) : null,
      meta: k.target?.trim() || (metaNum !== null ? fmtValor(metaNum, unit) : null),
      progressoPct: pct,
      atingiu: ok,
      tone: atualNum === null ? "neutral" : ok ? "green" : pct !== null && pct >= 50 ? "yellow" : "orange",
      antesNum,
      atualNum,
      metaNum,
      unit,
    });
  }
  // O mesmo KPI em dois pilares (ex.: "Taxa de retrabalho" em Operação e em
  // Gestão) ganha o pilar no nome — senão a tela mostra duas linhas iguais.
  const repetidos = new Map<string, number>();
  for (const k of out) repetidos.set(normalizeNome(k.nome), (repetidos.get(normalizeNome(k.nome)) ?? 0) + 1);
  for (const k of out) {
    if ((repetidos.get(normalizeNome(k.nome)) ?? 0) > 1) k.nome = `${k.nome} · ${k.pilarLabel}`;
  }
  // Quem tem medição primeiro — é o que a tela quer mostrar.
  return out.sort((a, b) => Number(b.atualNum !== null) - Number(a.atualNum !== null));
}

// ───────────────────────────── Evolução ─────────────────────────────

function buildEvolucao(
  input: ResolveConsolidacaoInput,
  pilaresDoCiclo: Pilar[],
  kpis: KpiEvolucaoInterno[],
  indiceInicial: number | null,
  indiceFinal: number | null,
  now: Date,
): EvolucaoVM {
  const { cycle, matriz, checklistInicial, checklistFinal, planStatuses, atas, relatorioFinal, direcionamento } = input;
  const semana = semanaDoCiclo(cycle.started_at, now);
  const fim = !!checklistFinal || cycle.status === "completed";
  const proximo = cycle.cycle_number + 1;

  // ── Antes vs Agora ──
  const linhas: AntesDepoisLinhaVM[] = [];
  linhas.push({
    label: "Índice CORE",
    antes: indiceInicial !== null ? indiceLabel(indiceInicial) : "—",
    antesTone: "red",
    depois: indiceFinal !== null ? indiceLabel(indiceFinal) : "Em revisão na reaplicação do checklist",
    depoisTone: indiceFinal !== null ? "green" : "neutral",
    delta:
      indiceInicial !== null && indiceFinal !== null
        ? `${indiceFinal >= indiceInicial ? "↑" : "↓"} ${Math.abs(indiceFinal - indiceInicial).toFixed(2)}`
        : null,
    deltaTone: indiceInicial !== null && indiceFinal !== null && indiceFinal >= indiceInicial ? "green" : "red",
  });
  // KPI definido e nunca medido também entra — "Sem medição" é informação.
  for (const k of kpis) {
    const delta = k.antesNum !== null && k.atualNum !== null ? fmtDelta(k.antesNum, k.atualNum, k.unit) : null;
    // Melhorou = andou na direção da meta; sem meta, qualquer mudança é neutra.
    let deltaTone: Tone = "neutral";
    if (delta && k.metaNum !== null && k.antesNum !== null && k.atualNum !== null) {
      const paraBaixo = k.metaNum < k.antesNum;
      deltaTone = (paraBaixo ? k.atualNum < k.antesNum : k.atualNum > k.antesNum) ? "green" : "red";
    }
    linhas.push({
      label: k.nome,
      antes: k.antes ?? "—",
      antesTone: "red",
      depois: k.atual ?? "Sem medição",
      depoisTone: k.atualNum === null ? "neutral" : k.atingiu ? "green" : "orange",
      delta,
      deltaTone,
    });
  }
  const total = planStatuses.filter((s) => s !== "cancelled").length;
  const done = planStatuses.filter((s) => s === "done").length;
  if (total > 0) {
    linhas.push({
      label: "Ações do plano executadas",
      antes: `0 / ${total}`,
      antesTone: "red",
      depois: `${done} / ${total}`,
      depoisTone: done === total ? "green" : "orange",
      delta: done > 0 ? `↑ ${done}` : null,
      deltaTone: "green",
    });
  }
  if (kpis.length > 0) {
    const ativos = kpis.filter((k) => k.atualNum !== null).length;
    linhas.push({
      label: "KPIs ativos (com medição)",
      antes: "0",
      antesTone: "red",
      depois: `${ativos} / ${kpis.length}`,
      depoisTone: ativos === kpis.length ? "green" : "orange",
      delta: ativos > 0 ? `↑ ${ativos}` : null,
      deltaTone: "green",
    });
  }
  if (atas.previstas > 0) {
    linhas.push({
      label: "Reuniões quinzenais com ata",
      antes: `0 / ${atas.previstas}`,
      antesTone: "red",
      depois: `${atas.assinadas} / ${atas.previstas}`,
      depoisTone: atas.assinadas === atas.previstas ? "green" : "orange",
      delta: atas.assinadas > 0 ? `↑ ${atas.assinadas}` : null,
      deltaTone: "green",
    });
  }

  // ── Metas do ciclo (banner) ──
  const metasKpi = kpis.filter((k) => k.meta).map((k) => `${k.nome} ${k.meta}`);
  if (total > 0) metasKpi.push(`${total}/${total} ações do plano`);
  if (atas.previstas > 0) metasKpi.push(`${atas.previstas}/${atas.previstas} reuniões com ata`);

  // ── Score por pilar ──
  const principal = asPilar(cycle.pilar_principal);
  const secundario = asPilar(cycle.pilar_secundario);
  const ordem: Pilar[] = [
    ...([principal, secundario].filter((p): p is Pilar => !!p)),
    ...PILARES.filter((p) => p !== principal && p !== secundario),
  ];
  const pilares: PilarEvolucaoVM[] = ordem.map((p) => {
    const papel =
      p === principal ? "Pilar principal" : p === secundario ? "Pilar secundário" : "Efeito indireto";
    return {
      pilar: p,
      label: PILAR_LABELS[p],
      papel,
      papelTone: p === principal || p === secundario ? "neutral" : "yellow",
      tag: p === principal ? "Pilar 1" : p === secundario ? "Pilar 2" : "Efeito",
      inicio: matriz?.pilar_scores?.[p] ?? mediaPilarChecklist(p, checklistInicial),
      final: mediaPilarChecklist(p, checklistFinal),
    };
  });
  if (matriz?.financeiro_score != null) {
    pilares.push({
      pilar: "financeiro",
      label: "Financeiro",
      papel: "Validador transversal",
      papelTone: "yellow",
      tag: "Validador",
      inicio: matriz.financeiro_score,
      final: null,
    });
  }

  // ── Impacto cruzado: a prosa da IA sobre os pilares fora do ciclo ──
  const CRUZADO_TONES: Tone[] = ["green", "yellow", "blue"];
  const colunas: ImpactoCruzadoVM[] = (relatorioFinal?.comparativo_por_pilar ?? [])
    .filter((c) => !pilaresDoCiclo.includes(c.pilar) && c.comentario?.trim())
    .map((c, i) => ({
      pilar: c.pilar,
      label: PILAR_LABELS[c.pilar],
      tone: CRUZADO_TONES[i % CRUZADO_TONES.length],
      titulo: null,
      texto: c.comentario,
    }));

  // ── Direcionamento ──
  const novos = direcionamento?.novosPilares ?? [];
  const criterios =
    relatorioFinal?.recomendacao_proximo_ciclo?.criterios_entrada?.length
      ? relatorioFinal.recomendacao_proximo_ciclo.criterios_entrada
      : metasKpi;
  const cards: DirecionamentoCardVM[] = [
    {
      label: "Nova leitura — base para decisão",
      tone: "blue",
      titulo: checklistFinal
        ? "Diagnóstico revisado na reaplicação do checklist"
        : "Diagnóstico revisado ao fim do ciclo",
      texto:
        direcionamento?.hipoteses?.trim() ||
        `O CS realiza novo diagnóstico ao fim das ${PLANO_EXECUCAO_WEEKS} semanas com base em dado — não em percepção do dono. O score atualizado define a prioridade real para o Ciclo ${proximo}. A leitura do Ciclo ${cycle.cycle_number} não vale mais: o negócio mudou.`,
      itens: [],
    },
    {
      label: `Candidatos ao Ciclo ${proximo}`,
      tone: "yellow",
      titulo:
        novos.length > 0
          ? novos.map((n) => PILAR_LABELS[n.pilar]).join(" + ")
          : "A definir no Direcionamento",
      texto:
        novos.length > 0
          ? direcionamento?.proximoCiclo
            ? `Próximo ciclo: ${CICLO_LABELS[direcionamento.proximoCiclo]}.`
            : null
          : "O consultor define os 1–2 pilares do próximo ciclo a partir do score revisado.",
      itens: novos.map((n) => `${PILAR_LABELS[n.pilar]} — ${n.rationale}`),
    },
    {
      label: "Critério de avanço — sem concessão",
      tone: "red",
      titulo: "O que precisa estar feito antes de avançar",
      texto:
        direcionamento?.riscos?.trim()
          ? `Risco: ${direcionamento.riscos.trim()}`
          : `Se não atingido: corrige antes de avançar. Ciclo ${proximo} sobre base instável repete o problema.`,
      itens: criterios,
    },
  ];

  return {
    hero: {
      titulo: `Evolução do Ciclo ${cycle.cycle_number} — Antes, ${fim ? "Depois" : "Agora"} e Metas`,
      texto: `Comparativo entre o estado do negócio no início do ciclo (semana 0)${
        fim ? " e ao fim das 16 semanas" : semana ? ` e o estado atual (semana ${semana})` : " e o estado atual"
      }, com as metas definidas na Arquitetura. Os números saem das medições de KPI registradas ao longo do ciclo${
        checklistFinal ? " e da reaplicação do Checklist de Maturidade" : ""
      }.`,
    },
    semanaLabel: semana ? `Semana ${Math.min(semana, PLANO_EXECUCAO_WEEKS)} de ${PLANO_EXECUCAO_WEEKS}` : null,
    indicadores: kpis.filter((k) => k.atualNum !== null).map(stripInterno),
    antesDepois: {
      antesTitulo: "Antes — Semana 0",
      depoisTitulo: fim ? `Depois — Semana ${PLANO_EXECUCAO_WEEKS}` : semana ? `Atual — Semana ${semana}` : "Atual",
      depoisChip: fim ? { label: "Fim do ciclo", tone: "green" } : { label: "Em andamento", tone: "orange" },
      linhas,
    },
    metas: metasKpi.length > 0 ? `Metas ao fim das ${PLANO_EXECUCAO_WEEKS} semanas: ${metasKpi.join(" · ")}` : null,
    pilares,
    pilaresLegenda: {
      inicio: "Início (sem 0)",
      final: checklistFinal ? `Reaplicação (sem ${PLANO_EXECUCAO_WEEKS})` : "Reaplicação pendente",
    },
    impactoCruzado: {
      titulo:
        pilaresDoCiclo.length > 0
          ? `O que a melhora em ${pilaresDoCiclo.map((p) => PILAR_LABELS[p]).join(" e ")} gera nos outros pilares`
          : "O que a melhora gera nos outros pilares",
      colunas,
    },
    direcionamento: { titulo: `Direcionamento — Ciclo ${proximo}`, cards },
  };
}

function stripInterno(k: KpiEvolucaoInterno): KpiEvolucaoVM {
  const { antesNum: _a, atualNum: _b, metaNum: _c, unit: _u, ...vm } = k;
  return vm;
}

// ───────────────────────────── PESTEL ─────────────────────────────

const PESTEL_ORDEM: Array<{ id: PestelCompletoReport["dimensoes"][number]["id"]; letra: string; label: string; tone: Tone }> = [
  { id: "politico", letra: "P", label: "Política", tone: "blue" },
  { id: "economico", letra: "E", label: "Econômica", tone: "green" },
  { id: "social", letra: "S", label: "Social", tone: "amber" },
  { id: "tecnologico", letra: "T", label: "Tecnológica", tone: "yellow" },
  { id: "ambiental", letra: "E", label: "Ecológica", tone: "green" },
  { id: "legal", letra: "L", label: "Legislação", tone: "orange" },
];

const TIPO_CHIP: Record<PestelTipoImpacto, { label: string; tone: Tone }> = {
  ameaca: { label: "Ameaça", tone: "red" },
  oportunidade: { label: "Oportunidade", tone: "green" },
  duplo: { label: "Ameaça e oportunidade", tone: "amber" },
};
const HORIZONTE_CHIP: Record<PestelHorizonte, { label: string; tone: Tone }> = {
  imediato: { label: "Imediato", tone: "red" },
  medio_prazo: { label: "Médio prazo", tone: "neutral" },
  estrutural: { label: "Estrutural", tone: "neutral" },
};
const CONTROLE_CHIP: Record<PestelControle, { label: string; tone: Tone }> = {
  baixo: { label: "Baixo", tone: "red" },
  medio: { label: "Médio", tone: "orange" },
  alto: { label: "Alto", tone: "green" },
};
const RELEVANCIA_CHIP: Record<number, { label: string; tone: Tone }> = {
  5: { label: "Crítica", tone: "red" },
  4: { label: "Alta", tone: "orange" },
  3: { label: "Média", tone: "amber" },
  2: { label: "Média-baixa", tone: "neutral" },
  1: { label: "Baixa", tone: "neutral" },
};
const IMPACTO_PARA_RELEVANCIA: Record<"baixo" | "medio" | "alto", number> = {
  baixo: 2,
  medio: 3,
  alto: 4,
};

export function buildPestel(
  report: PestelCompletoReport | null,
  meta: { generated_at: string } | null,
): PestelVM | null {
  if (!report) return null;
  const dimensoes: PestelDimVM[] = [];
  for (const d of PESTEL_ORDEM) {
    const dim = report.dimensoes.find((x) => x.id === d.id);
    if (!dim) continue;
    const tipo: PestelTipoImpacto =
      dim.tipo_impacto ??
      (dim.riscos.length > 0 && dim.oportunidades.length > 0
        ? "duplo"
        : dim.riscos.length > 0
          ? "ameaca"
          : "oportunidade");
    const nivel = dim.relevancia ?? IMPACTO_PARA_RELEVANCIA[dim.impacto_no_negocio] ?? 3;
    dimensoes.push({
      id: dim.id,
      letra: d.letra,
      label: dim.label || d.label,
      tone: d.tone,
      titulo: dim.titulo?.trim() || dim.fatores_relevantes[0] || dim.label || d.label,
      panorama: dim.panorama,
      tipo: TIPO_CHIP[tipo],
      horizonte: dim.horizonte ? HORIZONTE_CHIP[dim.horizonte] : { label: "—", tone: "neutral" },
      controle: dim.controle ? CONTROLE_CHIP[dim.controle] : { label: "—", tone: "neutral" },
      relevancia: { ...(RELEVANCIA_CHIP[nivel] ?? RELEVANCIA_CHIP[3]), nivel },
      ameacas: dim.riscos,
      oportunidades: dim.oportunidades,
      fatores: dim.fatores_relevantes,
      fatorCritico: dim.fator_critico?.trim() || dim.riscos[0] || dim.oportunidades[0] || null,
    });
  }
  return {
    introducao: report.introducao?.trim() || null,
    dimensoes,
    sintese: {
      titulo: "Síntese PESTEL",
      texto: report.sintese_estrategica?.trim() || null,
    },
    recomendacoes: report.recomendacoes_pela_leitura_externa ?? [],
    fontes: report.fontes ?? [],
    geradoEm: meta?.generated_at ?? null,
  };
}

// ───────────────────────────── Parecer ─────────────────────────────

function buildParecer(
  input: ResolveConsolidacaoInput,
  pilaresDoCiclo: Pilar[],
  kpis: KpiEvolucaoInterno[],
  indiceInicial: number | null,
  indiceFinal: number | null,
): ParecerVM | null {
  const { cycle, relatorioFinal: r, relatorioFinalMeta, direcionamento, empresa, donoNome, consultorNome } = input;
  if (!r) return null;
  const proximo = cycle.cycle_number + 1;
  const pilaresLabel = pilaresDoCiclo.map((p) => PILAR_LABELS[p]).join(" · ") || "—";
  const encerrado = cycle.status === "completed";
  const fimIso = cycle.completed_at ?? cycle.expected_end_at;
  const inicio = fmtDiaMes(cycle.started_at);
  const fim = fmtDataCompleta(fimIso);
  const semanas =
    cycle.started_at && fimIso
      ? Math.max(1, Math.round((new Date(fimIso).getTime() - new Date(cycle.started_at).getTime()) / (7 * 86_400_000)))
      : PLANO_EXECUCAO_WEEKS;
  const novos = direcionamento?.novosPilares ?? [];
  const recomendacaoLabel = direcionamento?.proximoCiclo
    ? `Avançar para Ciclo ${proximo} · ${CICLO_LABELS[direcionamento.proximoCiclo]}`
    : novos.length > 0
      ? `Avançar para Ciclo ${proximo}`
      : "A definir no Direcionamento";

  const status: ParecerStatusVM[] = kpis
    .filter((k) => k.meta && k.atualNum !== null)
    .slice(0, 5)
    .map((k) => ({
      label: k.nome,
      valor: k.atual ?? "—",
      meta: k.meta ? `Meta ${k.meta}${k.atingiu ? " ✓" : ""}` : null,
      atingiu: k.atingiu,
      tone: k.atingiu ? "green" : k.tone,
    }));

  const leitura = r.leitura_do_consultor?.length
    ? r.leitura_do_consultor
    : [...toParagrafos(r.sumario_executivo), ...toParagrafos(r.jornada_do_ciclo)];

  const recomendacao = r.recomendacao_proximo_ciclo
    ? {
        pilaresCandidatos: r.recomendacao_proximo_ciclo.pilares_candidatos,
        criteriosEntrada: r.recomendacao_proximo_ciclo.criterios_entrada,
        foraDoEscopo: r.recomendacao_proximo_ciclo.fora_do_escopo,
      }
    : novos.length > 0 || r.recomendacoes_proximo_ciclo.length > 0
      ? {
          pilaresCandidatos:
            novos.length > 0
              ? {
                  titulo: novos
                    .map((n, i) => `${PILAR_LABELS[n.pilar]}${i === 0 ? " (principal)" : " (secundário)"}`)
                    .join(" + "),
                  texto: novos.map((n) => n.rationale).filter(Boolean).join(" "),
                }
              : null,
          criteriosEntrada: r.recomendacoes_proximo_ciclo,
          foraDoEscopo: [],
        }
      : null;

  return {
    hero: {
      titulo: `Parecer Executivo — Conclusão do Ciclo ${cycle.cycle_number}`,
      cliente: `${empresa}${donoNome ? ` · ${donoNome}` : ""}`,
      meta: [
        { label: "Período", valor: inicio && fim ? `${inicio} – ${fim}` : inicio ? `Desde ${inicio}` : "—", tone: "neutral" },
        { label: "Duração", valor: `${semanas} semanas`, tone: "neutral" },
        { label: "Pilares", valor: pilaresLabel, tone: "neutral" },
        { label: "Índice CORE inicial", valor: indiceInicial !== null ? indiceLabel(indiceInicial) : "—", tone: "red" },
        {
          label: "Índice CORE final",
          valor: indiceFinal !== null ? indiceLabel(indiceFinal) : "Reaplicação pendente",
          tone: indiceFinal !== null ? "green" : "neutral",
        },
        { label: "Recomendação", valor: recomendacaoLabel, tone: "yellow" },
      ],
    },
    status,
    resolvido: r.estado_final?.conquistas ?? [],
    pendente: r.pendencias?.length ? r.pendencias : r.recomendacoes_proximo_ciclo,
    leitura,
    leituraMeta: relatorioFinalMeta ? `Gerado em ${fmtDataCompleta(relatorioFinalMeta.generated_at)}` : null,
    recomendacao,
    alerta: r.condicao_de_risco?.trim() || direcionamento?.riscos?.trim() || null,
    assinatura: {
      posicionamento: r.posicionamento_final?.trim() || r.conclusao?.trim() || null,
      consultor: consultorNome ?? r.capa?.consultor ?? "Consultor CORE",
      pilares: pilaresLabel,
      cliente: empresa,
      responsavelCliente: donoNome ?? "—",
      dataEncerramento: cycle.completed_at ? fmtDataCompleta(cycle.completed_at)! : "Em andamento",
      proximaEtapa: direcionamento?.data_inicio_estimada
        ? `Diagnóstico Ciclo ${proximo} · ${fmtMesAno(direcionamento.data_inicio_estimada)}`
        : `Diagnóstico Ciclo ${proximo}`,
      encerrado,
    },
  };
}

// ───────────────────────────── Selector ─────────────────────────────

/** Nada medido, nada pontuado, nada escrito — não há tela pra mostrar. */
export function isEmptyConsolidacao(vm: ConsolidacaoViewModel): boolean {
  return (
    vm.evolucao.indicadores.length === 0 &&
    vm.evolucao.pilares.every((p) => p.inicio === null && p.final === null) &&
    vm.pestel === null &&
    vm.parecer === null
  );
}

export function resolveConsolidacaoView(input: ResolveConsolidacaoInput): ConsolidacaoViewModel {
  const { cycle, matriz, checklistInicial, checklistFinal, allowMock, mock } = input;
  const now = input.now ?? new Date();

  const pilaresDoCiclo = [asPilar(cycle.pilar_principal), asPilar(cycle.pilar_secundario)].filter(
    (p): p is Pilar => !!p,
  );
  const kpis = buildKpis(input.kpis, input.measurements, pilaresDoCiclo);
  const indiceInicial = matriz?.indice_core ?? mediaChecklist(checklistInicial);
  const indiceFinal = mediaChecklist(checklistFinal);

  const encerrado = cycle.status === "completed";
  const status = encerrado
    ? { label: "Ciclo encerrado", tone: "green" as Tone }
    : checklistFinal
      ? { label: "Em consolidação", tone: "yellow" as Tone }
      : { label: "Em andamento", tone: "amber" as Tone };

  const vm: ConsolidacaoViewModel = {
    source: "real",
    header: {
      faseLabel: "Fase 6 — Consolidação",
      subtitulo: encerrado
        ? `Ciclo ${cycle.cycle_number} · Fechamento formal do ciclo`
        : `Ciclo ${cycle.cycle_number} · Evolução e parecer do ciclo`,
      statusLabel: status.label,
      statusTone: status.tone,
      chips: [`Ciclo ${cycle.cycle_number}`, "Fase 6 — Consolidação"],
    },
    evolucao: buildEvolucao(input, pilaresDoCiclo, kpis, indiceInicial, indiceFinal, now),
    pestel: buildPestel(input.pestel, input.pestelMeta),
    parecer: buildParecer(input, pilaresDoCiclo, kpis, indiceInicial, indiceFinal),
  };

  if (allowMock && isEmptyConsolidacao(vm)) return mock;
  return vm;
}
