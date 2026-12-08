/**
 * View-model da tela de Arquitetura (Fase 4) — cliente e console.
 *
 * A tela reproduz `docs/core/arquitetura-palomares(4).html`: hero com os
 * pilares do ciclo, os 3 entregáveis (Blueprint · OKRs + KPIs · RACI), o
 * fluxo estrutural do Blueprint em camadas, os OKRs com progresso por KR, a
 * tabela de KPIs e a matriz RACI. Tudo aqui é derivado de dado real:
 *
 *   1. artefatos por pilar da Fase 4 — rascunhos do consultor (`blueprint`,
 *      `okr`, `kpis`, `matriz_raci`, `plano_16_semanas`) e relatórios da IA
 *      (`blueprint_report`, `okr_report`);
 *   2. `core.kpi_measurements` — de onde saem baseline/atual e o progresso de
 *      cada KR;
 *   3. `core.matriz_decisao` — o impacto por pilar ("Score 17 · Crítico");
 *   4. participantes do engagement — as colunas da RACI;
 *   5. um fallback de demonstração, só para staff / `?demo=1`.
 *
 * Regra que vale para tudo: número nenhum é inventado. Quando não há
 * medição, o KR mostra "sem medição" em vez de uma barra chutada; quando o
 * relatório da IA não trouxe o fluxo em camadas, o Blueprint cai nos
 * processos críticos; quando não há nada, a tela cai no estado vazio (e é
 * rotulada como tal).
 *
 * Módulo puro de propósito: as regras de mapeamento são a parte que vale
 * testar, e testam rápido aqui.
 */

import {
  PILAR_LABELS,
  PLANO_EXECUCAO_WEEKS,
  type Pilar,
} from "@/lib/core-methodology";
import type { MatrizDecisaoRow } from "@/hooks/core/useMatrizDecisao";
import type { BlueprintReport, OKRReport } from "@/types/core/ai-reports";
import {
  impactoChip,
  type Tone,
  type ViewSource,
} from "@/lib/core/priorizacao-view";

// ───────────────────────────── Inputs ─────────────────────────────

export interface ArquiteturaCycleInput {
  cycle_number: number;
  pilar_principal: string | null;
  pilar_secundario: string | null;
  started_at: string | null;
  arquitetura_published_at: string | null;
}

/** O que a tela precisa saber de um artefato além do conteúdo. */
export interface ArtifactMetaInput {
  status: string;
  signed_at: string | null;
  updated_at: string | null;
}

/** `blueprint` — rascunho do consultor (todos os campos são texto livre). */
export interface BlueprintDraftContent {
  proposito?: string;
  conexao_com_outros_pilares?: string;
  estrutura_funcional?: string;
  processos_criticos?: string;
  indicadores_gerenciais?: string;
  estado_atual?: string;
  estado_alvo?: string;
}

/** `okr` — rascunho do consultor. */
export interface OkrDraftContent {
  objetivo?: string;
  krs?: Array<{
    id: string;
    text: string;
    baseline?: string;
    target?: string;
    deadline?: string;
    /** Nome do KPI que mede o KR (opcional, ver `OKRReport.key_results[].kpi`). */
    kpi?: string | null;
  }>;
}

/** `kpis` — ficha de KPIs do pilar. `baseline`/`target`/`unit` são aditivos. */
export interface KpiDraftContent {
  kpis?: Array<{
    id: string;
    name: string;
    definition?: string;
    formula?: string;
    frequency?: string;
    source?: string;
    owner?: string;
    baseline?: string;
    target?: string;
    unit?: string;
  }>;
}

export type RaciValor = "R" | "A" | "C" | "I" | "";

/** `matriz_raci` — linhas com `assignments` por id de participante. */
export interface RaciDraftContent {
  rows?: Array<{
    id: string;
    activity: string;
    assignments: Record<string, string>;
  }>;
}

export interface ArquiteturaPilarInput {
  pilar: Pilar;
  blueprint: { meta: ArtifactMetaInput; content: BlueprintDraftContent } | null;
  blueprintReport: BlueprintReport | null;
  okr: { meta: ArtifactMetaInput; content: OkrDraftContent } | null;
  okrReport: OKRReport | null;
  kpis: { meta: ArtifactMetaInput; content: KpiDraftContent } | null;
  raci: { meta: ArtifactMetaInput; content: RaciDraftContent } | null;
  plano: { meta: ArtifactMetaInput } | null;
}

export interface KpiMeasurementInput {
  pilar: string;
  kpi_name: string;
  value: number;
  target_value: number | null;
  unit: string | null;
  measured_at: string;
}

/** Uma coluna possível da RACI — participante ativo do engagement. */
export interface RaciPessoaInput {
  /** `engagement_participants.id` — é a chave usada em `assignments`. */
  id: string;
  user_id: string;
  nome: string;
  /** Rótulo secundário (ex.: "Operação"). */
  cargo: string | null;
}

export interface ResolveArquiteturaInput {
  cycle: ArquiteturaCycleInput;
  empresa: string;
  donoNome: string | null;
  donoUserId: string | null;
  matriz: MatrizDecisaoRow | null;
  pilares: ArquiteturaPilarInput[];
  measurements: KpiMeasurementInput[];
  participants: RaciPessoaInput[];
  /** Injetável para os testes; default `new Date()`. */
  now?: Date;
}

// ───────────────────────────── View-model ─────────────────────────────

export interface PilarHeroVM {
  pilar: Pilar;
  label: string;
  role: "principal" | "secundario";
  tone: Tone;
  /** Ex.: "Score 17 · Crítico". `null` sem matriz. */
  impactoLabel: string | null;
}

export interface EntregavelVM {
  key: "blueprint" | "okr" | "raci";
  titulo: string;
  descricao: string;
  fatos: string[];
  statusLabel: string;
  statusTone: Tone;
  /** Linha discreta do rodapé (ex.: "02 jul · Caroline + equipe"). */
  meta: string | null;
}

export interface BlueprintNoVM {
  titulo: string;
  /** Ex.: "R: Adv. Jr. · A: Líder Op.". `null` sem responsável. */
  quem: string | null;
  itens: string[];
}

export interface BlueprintCamadaVM {
  nome: string;
  tone: Tone;
  nos: BlueprintNoVM[];
}

export interface GimCardVM {
  key: "gargalo" | "intervencao" | "meta";
  label: string;
  tone: Tone;
  titulo: string;
  texto: string;
}

export interface BlueprintVM {
  pilar: Pilar;
  label: string;
  role: "principal" | "secundario";
  statusLabel: string;
  statusTone: Tone;
  /** Ex.: "3 camadas · 9 nós · 7 etapas sequenciais". */
  resumo: string;
  camadas: BlueprintCamadaVM[];
  etapas: string[];
  gim: GimCardVM[];
  /** De onde saiu o desenho — o console mostra pra saber o que falta gerar. */
  origem: "report" | "rascunho";
}

export interface KrVM {
  numero: number;
  texto: string;
  /** Ex.: "Meta: ≤ 10% · Prazo: sem 12". */
  alvoLabel: string;
  /** Ex.: "Atual: 24%", "Sem medição". */
  atualLabel: string;
  /** 0-100 quando baseline, alvo e medição são numéricos; senão `null`. */
  progressoPct: number | null;
  tone: Tone;
}

export interface OkrVM {
  pilar: Pilar;
  label: string;
  role: "principal" | "secundario";
  /** Ex.: "OKR 1 — Operação · Pilar principal". */
  meta: string;
  objetivo: string;
  progressoPct: number | null;
  progressoTone: Tone;
  krs: KrVM[];
  origem: "report" | "rascunho";
}

export interface KpiRowVM {
  nome: string;
  pilar: Pilar;
  pilarLabel: string;
  pilarTone: Tone;
  formula: string | null;
  meta: string | null;
  baseline: string | null;
  atual: string | null;
  atualTone: Tone;
  frequencia: string | null;
  responsavel: string | null;
}

export interface KpiTableVM {
  rows: KpiRowVM[];
  /** Ex.: "7 indicadores · 12 medições registradas". */
  resumo: string;
  chipLabel: string | null;
  chipTone: Tone;
}

export interface RaciColunaVM {
  key: string;
  label: string;
  sub: string | null;
  isDono: boolean;
}

export interface RaciLinhaVM {
  atividade: string;
  pilar: Pilar;
  pilarLabel: string;
  celulas: Record<string, RaciValor>;
  /** Exatamente um A — a regra do editor. */
  valida: boolean;
}

export interface RaciVM {
  colunas: RaciColunaVM[];
  linhas: RaciLinhaVM[];
  /** Ex.: "Caroline como A em 5/12 atividades". `null` se o dono não está na matriz. */
  alerta: string | null;
  alertaTone: Tone;
  regras: string;
}

export interface DecisaoColunaVM {
  label: string;
  tone: Tone;
  texto: string;
  destaque: string;
}

export interface ArquiteturaViewModel {
  source: ViewSource;
  header: {
    faseLabel: string;
    subtitulo: string;
    statusLabel: string;
    statusTone: Tone;
    /** Chips de contexto — "Ciclo 1 · Semana 9", "Fase 4 — Arquitetura". */
    chips: string[];
  };
  hero: {
    eyebrow: string;
    titulo: string;
    /** Nome da empresa (o header do Blueprint repete). */
    empresa: string;
    texto: string;
    pilares: PilarHeroVM[];
    /** Ex.: "Validado com Caroline em 02 jul · 3 entregáveis · 16 semanas". */
    nota: string | null;
  };
  entregaveis: EntregavelVM[];
  blueprints: BlueprintVM[];
  okrs: OkrVM[];
  kpis: KpiTableVM;
  raci: RaciVM | null;
  decisao: { titulo: string; colunas: DecisaoColunaVM[] };
}

// ───────────────────────────── Helpers ─────────────────────────────

const MESES = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

/** "02 jul" — sem depender do locale do engine (testes determinísticos). */
export function fmtDiaMes(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getDate()).padStart(2, "0")} ${MESES[d.getMonth()]}`;
}

/** Semana do ciclo (1-based) a partir do início. `null` sem data. */
export function semanaDoCiclo(
  startedAt: string | null | undefined,
  now: Date,
): number | null {
  if (!startedAt) return null;
  const start = new Date(startedAt);
  if (Number.isNaN(start.getTime())) return null;
  const dias = Math.floor((now.getTime() - start.getTime()) / 86_400_000);
  if (dias < 0) return 1;
  return Math.floor(dias / 7) + 1;
}

/** Primeiro número de um texto ("~40%" → 40, "2 / 3" → 2, "≤ 10%" → 10). */
export function parseNumero(s: string | number | null | undefined): number | null {
  if (typeof s === "number") return Number.isFinite(s) ? s : null;
  if (!s) return null;
  const m = s.replace(",", ".").match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

/** Progresso 0-100 de baseline → alvo, na direção que o alvo pede. */
export function progressoPct(
  baseline: string | number | null | undefined,
  alvo: string | number | null | undefined,
  atual: string | number | null | undefined,
): number | null {
  const b = parseNumero(baseline);
  const t = parseNumero(alvo);
  const a = parseNumero(atual);
  if (b === null || t === null || a === null || t === b) return null;
  const pct = ((a - b) / (t - b)) * 100;
  return Math.round(Math.min(100, Math.max(0, pct)));
}

/** Meta atingida? Direção vem de baseline → meta; sem baseline, "maior é melhor". */
export function atingiuMeta(
  baseline: number | null,
  meta: number | null,
  atual: number | null,
): boolean | null {
  if (meta === null || atual === null) return null;
  if (baseline !== null && meta < baseline) return atual <= meta;
  return atual >= meta;
}

export function fmtValor(value: number, unit: string | null | undefined): string {
  const n = Number.isInteger(value)
    ? String(value)
    : value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  if (!unit) return n;
  if (unit === "%") return `${n}%`;
  return `${n} ${unit}`;
}

/** Comparação de nomes sem acento/caixa — "Taxa de Retrabalho" == "taxa de retrabalho". */
export function normalizeNome(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function progressoTone(pct: number | null): Tone {
  if (pct === null) return "neutral";
  if (pct >= 100) return "green";
  if (pct >= 50) return "yellow";
  return "orange";
}

const STATUS_CHIP: Record<string, { label: string; tone: Tone }> = {
  signed: { label: "Validado", tone: "green" },
  approved: { label: "Aprovado", tone: "green" },
  review: { label: "Em revisão", tone: "amber" },
  draft: { label: "Rascunho", tone: "neutral" },
};

function statusChip(status: string | null | undefined): { label: string; tone: Tone } {
  if (!status) return { label: "Não iniciado", tone: "neutral" };
  return STATUS_CHIP[status] ?? { label: status, tone: "neutral" };
}

/**
 * Status agregado de um artefato por pilar: o pior estado manda — se um
 * pilar está em rascunho o entregável não está validado.
 */
function statusAgregado(metas: Array<ArtifactMetaInput | null>): { label: string; tone: Tone } {
  const presentes = metas.filter((m): m is ArtifactMetaInput => !!m);
  if (presentes.length === 0 || presentes.length < metas.length) {
    return presentes.length === 0
      ? { label: "Não iniciado", tone: "neutral" }
      : { label: "Em construção", tone: "amber" };
  }
  const ordem = ["draft", "review", "approved", "signed"];
  const pior = presentes
    .map((m) => m.status)
    .sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b))[0];
  return statusChip(pior);
}

function asPilar(value: string | null | undefined): Pilar | null {
  return value && value in PILAR_LABELS ? (value as Pilar) : null;
}

function toLinhas(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\n+|;\s+/)
    .map((l) => l.trim().replace(/^[-•*\d.)]+\s*/, ""))
    .filter((l) => l.length > 0);
}

/** Camadas do fluxo ganham a mesma paleta do modelo: azul → amarelo → verde. */
const CAMADA_TONES: Tone[] = ["blue", "yellow", "green", "orange", "neutral"];

function ultimaMedicao(
  measurements: KpiMeasurementInput[],
  pilar: Pilar,
  kpiNome: string,
): { primeira: KpiMeasurementInput; ultima: KpiMeasurementInput } | null {
  const alvo = normalizeNome(kpiNome);
  const serie = measurements
    .filter((m) => m.pilar === pilar && normalizeNome(m.kpi_name) === alvo)
    .slice()
    .sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  if (serie.length === 0) return null;
  return { primeira: serie[0], ultima: serie[serie.length - 1] };
}

/**
 * KPI que mede um KR: o vínculo explícito (`kpi`) vence; sem ele, um KPI
 * cujo nome aparece no texto do KR. Nada encontrado → `null` (sem barra).
 */
export function kpiDoKr(
  kr: { kpi?: string | null; texto: string },
  kpiNomes: string[],
): string | null {
  if (kr.kpi) {
    const alvo = normalizeNome(kr.kpi);
    const exato = kpiNomes.find((n) => normalizeNome(n) === alvo);
    if (exato) return exato;
  }
  const texto = normalizeNome(kr.texto);
  return (
    kpiNomes.find((n) => {
      const nn = normalizeNome(n);
      return nn.length >= 4 && texto.includes(nn);
    }) ?? null
  );
}

// ───────────────────────────── Blueprint ─────────────────────────────

function buildBlueprint(
  p: ArquiteturaPilarInput,
  role: "principal" | "secundario",
): BlueprintVM | null {
  const report = p.blueprintReport;
  const draft = p.blueprint?.content ?? null;
  const status = statusChip(p.blueprint?.meta.status);

  if (report?.fluxo_estrutural && report.fluxo_estrutural.camadas.length > 0) {
    const f = report.fluxo_estrutural;
    const camadas: BlueprintCamadaVM[] = f.camadas.map((c, i) => ({
      nome: c.nome,
      tone: CAMADA_TONES[i % CAMADA_TONES.length],
      nos: c.nos.map((n) => ({
        titulo: n.titulo,
        quem: n.responsavel
          ? `R: ${n.responsavel}${n.aprovador ? ` · A: ${n.aprovador}` : ""}`
          : null,
        itens: n.itens,
      })),
    }));
    const nos = camadas.reduce((acc, c) => acc + c.nos.length, 0);
    return {
      pilar: p.pilar,
      label: PILAR_LABELS[p.pilar],
      role,
      statusLabel: status.label,
      statusTone: status.tone,
      resumo: `${camadas.length} camadas · ${nos} nós · ${f.etapas.length} etapas sequenciais`,
      camadas,
      etapas: f.etapas,
      gim: [
        { key: "gargalo", label: "Gargalo original", tone: "red", ...f.gargalo_original },
        { key: "intervencao", label: "Intervenção CORE", tone: "yellow", ...f.intervencao_core },
        { key: "meta", label: `Meta — semana ${PLANO_EXECUCAO_WEEKS}`, tone: "green", ...f.meta_fim_ciclo },
      ],
      origem: "report",
    };
  }

  if (report) {
    // Relatório antigo, sem o fluxo em camadas: os processos críticos viram
    // uma camada única, cada processo um nó com seu dono.
    const nos: BlueprintNoVM[] = report.processos_criticos.map((pc) => ({
      titulo: pc.nome,
      quem: pc.dono ? `R: ${pc.dono}` : null,
      itens: pc.descricao ? [pc.descricao] : [],
    }));
    const gim: GimCardVM[] = [];
    if (report.estado_atual) {
      gim.push({ key: "gargalo", label: "Estado atual", tone: "red", titulo: "Como a área funciona hoje", texto: report.estado_atual });
    }
    if (report.diretrizes_execucao[0]) {
      gim.push({ key: "intervencao", label: "Diretriz de execução", tone: "yellow", titulo: "Como o CORE intervém", texto: report.diretrizes_execucao[0] });
    }
    if (report.estado_alvo_fim_ciclo) {
      gim.push({ key: "meta", label: `Meta — semana ${PLANO_EXECUCAO_WEEKS}`, tone: "green", titulo: "Estado alvo ao fim do ciclo", texto: report.estado_alvo_fim_ciclo });
    }
    return {
      pilar: p.pilar,
      label: PILAR_LABELS[p.pilar],
      role,
      statusLabel: status.label,
      statusTone: status.tone,
      resumo: `${nos.length} processos críticos`,
      camadas: nos.length > 0 ? [{ nome: "Processos críticos", tone: "yellow", nos }] : [],
      etapas: nos.map((n) => n.titulo),
      gim,
      origem: "report",
    };
  }

  if (draft && (draft.processos_criticos || draft.estado_atual || draft.estado_alvo)) {
    const linhas = toLinhas(draft.processos_criticos);
    const nos: BlueprintNoVM[] = linhas.map((l) => ({ titulo: l, quem: null, itens: [] }));
    const gim: GimCardVM[] = [];
    if (draft.estado_atual) {
      gim.push({ key: "gargalo", label: "Estado atual", tone: "red", titulo: "Como a área funciona hoje", texto: draft.estado_atual });
    }
    if (draft.estado_alvo) {
      gim.push({ key: "meta", label: `Meta — semana ${PLANO_EXECUCAO_WEEKS}`, tone: "green", titulo: "Estado alvo ao fim do ciclo", texto: draft.estado_alvo });
    }
    return {
      pilar: p.pilar,
      label: PILAR_LABELS[p.pilar],
      role,
      statusLabel: status.label,
      statusTone: status.tone,
      resumo: nos.length > 0 ? `${nos.length} processos críticos · rascunho` : "Rascunho do consultor",
      camadas: nos.length > 0 ? [{ nome: "Processos críticos", tone: "yellow", nos }] : [],
      etapas: linhas,
      gim,
      origem: "rascunho",
    };
  }

  return null;
}

// ───────────────────────────── OKR ─────────────────────────────

function buildOkr(
  p: ArquiteturaPilarInput,
  role: "principal" | "secundario",
  indice: number,
  measurements: KpiMeasurementInput[],
): OkrVM | null {
  const kpiNomes = (p.kpis?.content.kpis ?? []).map((k) => k.name).filter(Boolean);

  type KrBruto = {
    texto: string;
    baseline: string | null;
    alvo: string | null;
    prazo: string | null;
    kpi: string | null;
  };
  let objetivo: string | null = null;
  let brutos: KrBruto[] = [];
  let origem: OkrVM["origem"] = "report";

  if (p.okrReport?.objetivo?.declaracao) {
    objetivo = p.okrReport.objetivo.declaracao;
    brutos = p.okrReport.key_results.map((kr) => ({
      texto: kr.declaracao,
      baseline: kr.baseline || null,
      alvo: kr.alvo || null,
      prazo: kr.prazo || null,
      kpi: kr.kpi ?? null,
    }));
  } else if (p.okr?.content.objetivo) {
    origem = "rascunho";
    objetivo = p.okr.content.objetivo;
    brutos = (p.okr.content.krs ?? [])
      .filter((kr) => kr.text?.trim())
      .map((kr) => ({
        texto: kr.text,
        baseline: kr.baseline || null,
        alvo: kr.target || null,
        prazo: kr.deadline || null,
        kpi: kr.kpi ?? null,
      }));
  }
  if (!objetivo) return null;

  const krs: KrVM[] = brutos.map((kr, i) => {
    const kpi = kpiDoKr(kr, kpiNomes);
    const serie = kpi ? ultimaMedicao(measurements, p.pilar, kpi) : null;
    const atualNum = serie?.ultima.value ?? null;
    const baseline = kr.baseline ?? (serie ? fmtValor(serie.primeira.value, serie.primeira.unit) : null);
    const pct = progressoPct(baseline, kr.alvo, atualNum);
    const atualLabel = serie
      ? `Atual: ${fmtValor(serie.ultima.value, serie.ultima.unit)}`
      : "Sem medição";
    return {
      numero: i + 1,
      texto: kr.texto,
      alvoLabel: [kr.alvo ? `Meta: ${kr.alvo}` : null, kr.prazo ? `Prazo: ${kr.prazo}` : null]
        .filter(Boolean)
        .join(" · ") || "Meta a definir",
      atualLabel,
      progressoPct: pct,
      tone: progressoTone(pct),
    };
  });

  const medidos = krs.map((k) => k.progressoPct).filter((v): v is number => v !== null);
  const progresso =
    medidos.length > 0
      ? Math.round(medidos.reduce((a, b) => a + b, 0) / medidos.length)
      : null;

  return {
    pilar: p.pilar,
    label: PILAR_LABELS[p.pilar],
    role,
    meta: `OKR ${indice} — ${PILAR_LABELS[p.pilar]} · Pilar ${role === "principal" ? "principal" : "secundário"}`,
    objetivo,
    progressoPct: progresso,
    progressoTone: progressoTone(progresso),
    krs,
    origem,
  };
}

// ───────────────────────────── KPIs ─────────────────────────────

function buildKpis(
  pilares: ArquiteturaPilarInput[],
  roles: Map<Pilar, "principal" | "secundario">,
  tones: Map<Pilar, Tone>,
  measurements: KpiMeasurementInput[],
): KpiTableVM {
  const rows: KpiRowVM[] = [];
  for (const p of pilares) {
    for (const k of p.kpis?.content.kpis ?? []) {
      if (!k.name?.trim()) continue;
      const serie = ultimaMedicao(measurements, p.pilar, k.name);
      const unit = k.unit || serie?.ultima.unit || null;
      const baselineNum = parseNumero(k.baseline) ?? serie?.primeira.value ?? null;
      const metaNum =
        parseNumero(k.target) ?? serie?.ultima.target_value ?? serie?.primeira.target_value ?? null;
      const atualNum = serie?.ultima.value ?? null;
      const ok = atingiuMeta(baselineNum, metaNum, atualNum);
      rows.push({
        nome: k.name,
        pilar: p.pilar,
        pilarLabel: PILAR_LABELS[p.pilar],
        pilarTone: tones.get(p.pilar) ?? (roles.get(p.pilar) === "principal" ? "yellow" : "orange"),
        formula: k.formula?.trim() || null,
        meta: k.target?.trim() || (metaNum !== null ? fmtValor(metaNum, unit) : null),
        baseline: k.baseline?.trim() || (baselineNum !== null ? fmtValor(baselineNum, unit) : null),
        atual: atualNum !== null ? fmtValor(atualNum, unit) : null,
        atualTone: atualNum === null ? "neutral" : ok === null ? "yellow" : ok ? "green" : "orange",
        frequencia: k.frequency ? FREQ_LABEL[k.frequency] ?? k.frequency : null,
        responsavel: k.owner?.trim() || null,
      });
    }
  }
  // O mesmo KPI em dois pilares ganha o pilar no nome, pra tabela não ter
  // duas linhas com o mesmo rótulo.
  const repetidos = new Map<string, number>();
  for (const r of rows) repetidos.set(normalizeNome(r.nome), (repetidos.get(normalizeNome(r.nome)) ?? 0) + 1);
  for (const r of rows) {
    if ((repetidos.get(normalizeNome(r.nome)) ?? 0) > 1) r.nome = `${r.nome} · ${r.pilarLabel}`;
  }
  const medicoes = measurements.length;
  const primeira = measurements
    .map((m) => m.measured_at)
    .sort()[0];
  return {
    rows,
    resumo:
      rows.length === 0
        ? "Nenhum KPI definido ainda"
        : `${rows.length} indicador${rows.length === 1 ? "" : "es"} · ${
            medicoes === 0
              ? "sem medições registradas"
              : `${medicoes} medi${medicoes === 1 ? "ção" : "ções"} registrada${medicoes === 1 ? "" : "s"}`
          }`,
    chipLabel:
      medicoes > 0 && primeira
        ? `Ativos desde ${fmtDiaMes(primeira)}`
        : rows.length > 0
          ? "Aguardando medições"
          : null,
    chipTone: medicoes > 0 ? "yellow" : "neutral",
  };
}

const FREQ_LABEL: Record<string, string> = {
  diaria: "Diária",
  semanal: "Semanal",
  quinzenal: "Quinzenal",
  mensal: "Mensal",
};

// ───────────────────────────── RACI ─────────────────────────────

const RACI_REGRAS =
  "Regras inegociáveis: toda atividade tem exatamente 1 A. Dono como A em todas as linhas é sinal de centralização — corrija antes de avançar. A transferência de aprovação só ocorre quando o processo está documentado e o responsável treinado no critério.";

function buildRaci(
  pilares: ArquiteturaPilarInput[],
  participants: RaciPessoaInput[],
  donoUserId: string | null,
  donoNome: string | null,
): RaciVM | null {
  const linhas: RaciLinhaVM[] = [];
  const usados = new Set<string>();
  for (const p of pilares) {
    for (const row of p.raci?.content.rows ?? []) {
      if (!row.activity?.trim()) continue;
      const celulas: Record<string, RaciValor> = {};
      let contaA = 0;
      for (const [pid, v] of Object.entries(row.assignments ?? {})) {
        const valor = (["R", "A", "C", "I"].includes(v) ? v : "") as RaciValor;
        celulas[pid] = valor;
        if (valor) usados.add(pid);
        if (valor === "A") contaA += 1;
      }
      linhas.push({
        atividade: row.activity,
        pilar: p.pilar,
        pilarLabel: PILAR_LABELS[p.pilar],
        celulas,
        valida: contaA === 1,
      });
    }
  }
  if (linhas.length === 0) return null;

  // Colunas: participantes ativos; quem aparece na matriz mas já saiu do
  // engagement entra como coluna "—" pra não sumir com a atribuição.
  const colunas: RaciColunaVM[] = participants.map((pp) => ({
    key: pp.id,
    label: pp.nome.split(" ")[0] || "—",
    sub: pp.cargo,
    isDono: !!donoUserId && pp.user_id === donoUserId,
  }));
  for (const pid of usados) {
    if (!colunas.some((c) => c.key === pid)) {
      colunas.push({ key: pid, label: "—", sub: "fora do engagement", isDono: false });
    }
  }

  const donoCol = colunas.find((c) => c.isDono);
  let alerta: string | null = null;
  let alertaTone: Tone = "neutral";
  if (donoCol) {
    const aprovacoes = linhas.filter((l) => l.celulas[donoCol.key] === "A").length;
    const nome = donoNome?.split(" ")[0] ?? "Dono";
    alerta = `${nome} como A em ${aprovacoes}/${linhas.length} atividades`;
    alertaTone = aprovacoes > linhas.length / 2 ? "orange" : "green";
  }

  return { colunas, linhas, alerta, alertaTone, regras: RACI_REGRAS };
}

// ───────────────────────────── Entregáveis ─────────────────────────────

function buildEntregaveis(
  pilares: ArquiteturaPilarInput[],
  blueprints: BlueprintVM[],
  okrs: OkrVM[],
  kpis: KpiTableVM,
  raci: RaciVM | null,
  measurements: KpiMeasurementInput[],
  donoNome: string | null,
): EntregavelVM[] {
  const dois = pilares.length > 1;
  const prefixo = (p: Pilar) => (dois ? `${PILAR_LABELS[p]}: ` : "");

  // Blueprint
  const bpFatos: string[] = [];
  for (const b of blueprints) {
    const nos = b.camadas.reduce((acc, c) => acc + c.nos.length, 0);
    if (b.origem === "report" && b.camadas.length > 1) {
      bpFatos.push(
        `${prefixo(b.pilar)}${nos} nós mapeados em ${b.camadas.length} camadas: ${b.camadas.map((c) => c.nome).join(", ")}`,
      );
    } else if (nos > 0) {
      bpFatos.push(`${prefixo(b.pilar)}${nos} processos críticos mapeados${b.origem === "rascunho" ? " (rascunho)" : " com dono definido"}`);
    }
    const gargalo = b.gim.find((g) => g.key === "gargalo");
    const intervencao = b.gim.find((g) => g.key === "intervencao");
    if (gargalo && b.origem === "report" && b.camadas.length > 1) {
      bpFatos.push(
        `${prefixo(b.pilar)}Gargalo central: ${gargalo.titulo}${intervencao ? ` — ${intervencao.titulo}` : ""}`,
      );
    }
    if (b.etapas.length > 0 && b.camadas.length > 1) {
      bpFatos.push(`${prefixo(b.pilar)}Fluxo resumido em ${b.etapas.length} etapas sequenciais com critério de passagem`);
    }
  }
  if (blueprints.some((b) => b.origem === "report" && b.camadas.length > 1)) {
    bpFatos.splice(1, 0, "Cada nó com responsável fixo (R), aprovador (A) e critério documentado");
  }
  const bpStatus = statusAgregado(pilares.map((p) => p.blueprint?.meta ?? null));
  const bpAssinado = pilares
    .map((p) => p.blueprint?.meta.signed_at ?? null)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);

  // OKR + KPIs
  const nKrs = okrs.reduce((acc, o) => acc + o.krs.length, 0);
  const okrFatos: string[] = okrs.map(
    (o, i) => `OKR ${i + 1} (${o.label}): ${o.objetivo} — ${o.krs.length} KR${o.krs.length === 1 ? "" : "s"} com meta definida`,
  );
  if (kpis.rows.length > 0) {
    okrFatos.push(
      `${kpis.rows.length} KPI${kpis.rows.length === 1 ? "" : "s"} com fórmula, frequência de revisão e responsável definidos`,
    );
  }
  if (measurements.length > 0) {
    const ultima = measurements.map((m) => m.measured_at).sort().at(-1);
    okrFatos.push(`${measurements.length} medi${measurements.length === 1 ? "ção" : "ções"} registrada${measurements.length === 1 ? "" : "s"} · última em ${fmtDiaMes(ultima)}`);
  }
  const okrStatus =
    measurements.length > 0
      ? { label: "Ativo", tone: "green" as Tone }
      : statusAgregado(pilares.map((p) => p.okr?.meta ?? null));
  const primeiraMed = measurements.map((m) => m.measured_at).sort()[0];

  // RACI
  const raciFatos: string[] = [];
  if (raci) {
    const validas = raci.linhas.filter((l) => l.valida).length;
    raciFatos.push(`${validas} de ${raci.linhas.length} atividades com exatamente 1 aprovador definido`);
    if (raci.alerta) raciFatos.push(raci.alerta);
    raciFatos.push(
      `${raci.colunas.length} pap${raci.colunas.length === 1 ? "el" : "éis"} na matriz: ${raci.colunas.map((c) => c.label).join(", ")}`,
    );
    raciFatos.push("Transferência de aprovação só quando o processo está documentado e o responsável treinado no critério");
  }
  const raciStatus = statusAgregado(pilares.map((p) => p.raci?.meta ?? null));

  return [
    {
      key: "okr",
      titulo: "OKRs + KPIs",
      descricao:
        okrs.length > 0
          ? `${okrs.length} objetivo${okrs.length === 1 ? "" : "s"} estrutura${okrs.length === 1 ? "l" : "is"} — um por pilar — com ${nKrs} resultado${nKrs === 1 ? "" : "s"}-chave mensurá${nKrs === 1 ? "vel" : "veis"} e ${kpis.rows.length} KPI${kpis.rows.length === 1 ? "" : "s"} com fórmula, meta, frequência de revisão e responsável por cada indicador.`
          : "Objetivos estruturais — um por pilar — com resultados-chave mensuráveis e KPIs com fórmula, meta, frequência de revisão e responsável.",
      fatos: okrFatos.slice(0, 4),
      statusLabel: okrStatus.label,
      statusTone: okrStatus.tone,
      meta: primeiraMed ? `Desde ${fmtDiaMes(primeiraMed)} · Revisão quinzenal` : "Revisão quinzenal",
    },
    {
      key: "raci",
      titulo: "Matriz RACI",
      descricao: raci
        ? `${raci.linhas.length} atividade${raci.linhas.length === 1 ? "" : "s"} crítica${raci.linhas.length === 1 ? "" : "s"} mapeada${raci.linhas.length === 1 ? "" : "s"} com responsável, aprovador, consultados e informados definidos para cada uma.`
        : "Atividades críticas mapeadas com responsável, aprovador, consultados e informados definidos para cada uma.",
      fatos: raciFatos.slice(0, 4),
      statusLabel: raciStatus.label,
      statusTone: raciStatus.tone,
      meta: raci?.alerta ?? null,
    },
  ];
}

// ───────────────────────────── Decisão ─────────────────────────────

function buildDecisao(okrs: OkrVM[]): ArquiteturaViewModel["decisao"] {
  const krComMeta = okrs.flatMap((o) => o.krs).find((k) => k.alvoLabel.startsWith("Meta:"));
  return {
    titulo: "Por que OKR e RACI — e não outros instrumentos",
    colunas: [
      {
        label: "OKR define o que vai ser medido",
        tone: "yellow",
        texto:
          "KPIs sem objetivo perdem ancoragem — viram planilha que ninguém usa. Os OKRs garantem que cada indicador existe porque ataca uma perda real identificada no diagnóstico.",
        destaque: krComMeta
          ? `${krComMeta.texto} (${krComMeta.alvoLabel}). A ligação com o diagnóstico é direta e auditável.`
          : "Cada KR nasce de uma perda medida no diagnóstico. A ligação é direta e auditável.",
      },
      {
        label: "RACI elimina a ambiguidade",
        tone: "red",
        texto:
          "Centralização não acontece porque o dono quer controlar — acontece porque ninguém sabe quem decide o quê. O RACI torna explícito quem aprova cada atividade, removendo a necessidade de escalar ao dono por padrão.",
        destaque:
          "",
      },
    ],
  };
}

// ───────────────────────────── Selector ─────────────────────────────

/** Nada desenhado, nada medido, nada atribuído — não há tela pra mostrar. */
export function isEmptyArquitetura(vm: ArquiteturaViewModel): boolean {
  return (
    vm.okrs.length === 0 &&
    vm.kpis.rows.length === 0 &&
    vm.raci === null
  );
}

export function resolveArquiteturaView(input: ResolveArquiteturaInput): ArquiteturaViewModel {
  const { cycle, empresa, donoNome, donoUserId, matriz, measurements, participants } = input;
  const now = input.now ?? new Date();

  const principal = asPilar(cycle.pilar_principal);
  const secundario = asPilar(cycle.pilar_secundario);
  const roles = new Map<Pilar, "principal" | "secundario">();
  if (principal) roles.set(principal, "principal");
  if (secundario) roles.set(secundario, "secundario");

  // Só os pilares do ciclo entram — na ordem principal → secundário.
  const pilares = [principal, secundario]
    .filter((p): p is Pilar => !!p)
    .map((p) => input.pilares.find((x) => x.pilar === p) ?? emptyPilar(p));

  const tones = new Map<Pilar, Tone>();
  for (const p of pilares) {
    const total = matriz?.impacto_by_pilar?.[p.pilar]?.total ?? null;
    tones.set(
      p.pilar,
      total !== null ? impactoChip(total).tone : roles.get(p.pilar) === "principal" ? "yellow" : "orange",
    );
  }

  const blueprints = pilares
    .map((p) => buildBlueprint(p, roles.get(p.pilar)!))
    .filter((b): b is BlueprintVM => !!b);
  const okrs = pilares
    .map((p, i) => buildOkr(p, roles.get(p.pilar)!, i + 1, measurements))
    .filter((o): o is OkrVM => !!o);
  const kpis = buildKpis(pilares, roles, tones, measurements);
  const raci = buildRaci(pilares, participants, donoUserId, donoNome);

  const vm: ArquiteturaViewModel = {
    source: "real",
    header: buildHeader(cycle, pilares, now),
    hero: buildHero(cycle, empresa, donoNome, pilares, roles, tones, matriz),
    entregaveis: buildEntregaveis(pilares, blueprints, okrs, kpis, raci, measurements, donoNome),
    blueprints,
    okrs,
    kpis,
    raci,
    decisao: buildDecisao(okrs),
  };

  return vm;
}

function emptyPilar(pilar: Pilar): ArquiteturaPilarInput {
  return {
    pilar,
    blueprint: null,
    blueprintReport: null,
    okr: null,
    okrReport: null,
    kpis: null,
    raci: null,
    plano: null,
  };
}

function buildHeader(
  cycle: ArquiteturaCycleInput,
  pilares: ArquiteturaPilarInput[],
  now: Date,
): ArquiteturaViewModel["header"] {
  const semana = semanaDoCiclo(cycle.started_at, now);
  const publicada = !!cycle.arquitetura_published_at;
  const tudoAssinado =
    pilares.length > 0 &&
    pilares.every(
      (p) =>
        p.blueprint?.meta.status === "signed" &&
        p.okr?.meta.status === "signed" &&
        p.kpis?.meta.status === "signed" &&
        p.raci?.meta.status === "signed",
    );
  const status = publicada
    ? tudoAssinado
      ? { label: "Concluída", tone: "green" as Tone }
      : { label: "Publicada", tone: "green" as Tone }
    : { label: "Em construção", tone: "amber" as Tone };
  return {
    faseLabel: "Fase 4 — Arquitetura",
    subtitulo: publicada
      ? `Ciclo ${cycle.cycle_number} · OKRs, KPIs e RACI validados com o dono`
      : `Ciclo ${cycle.cycle_number} · Em desenho pela equipe BRL`,
    statusLabel: status.label,
    statusTone: status.tone,
    chips: [
      `Ciclo ${cycle.cycle_number}${semana ? ` · Semana ${semana}` : ""}`,
      "Fase 4 — Arquitetura",
    ],
  };
}

function buildHero(
  cycle: ArquiteturaCycleInput,
  empresa: string,
  donoNome: string | null,
  pilares: ArquiteturaPilarInput[],
  roles: Map<Pilar, "principal" | "secundario">,
  tones: Map<Pilar, Tone>,
  matriz: MatrizDecisaoRow | null,
): ArquiteturaViewModel["hero"] {
  const chips: PilarHeroVM[] = pilares.map((p) => {
    const total = matriz?.impacto_by_pilar?.[p.pilar]?.total ?? null;
    return {
      pilar: p.pilar,
      label: PILAR_LABELS[p.pilar],
      role: roles.get(p.pilar)!,
      tone: tones.get(p.pilar)!,
      impactoLabel: total !== null ? `Score ${total} · ${impactoChip(total).label}` : null,
    };
  });
  const validadoEm =
    pilares
      .map((p) => p.blueprint?.meta.signed_at ?? null)
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? cycle.arquitetura_published_at;
  const partes = [
    validadoEm
      ? `Validado${donoNome ? ` com ${donoNome.split(" ")[0]}` : ""} em ${fmtDiaMes(validadoEm)}`
      : null,
    "3 entregáveis",
    `${PLANO_EXECUCAO_WEEKS} semanas de execução`,
  ].filter(Boolean);
  return {
    eyebrow: `Arquitetura do Ciclo ${cycle.cycle_number}`,
    titulo: `Sistema de Entrega e Gestão — ${empresa}`,
    empresa,
    texto:
      "Estrutura construída a partir do Diagnóstico Estrutural CORE. OKRs, KPIs e RACI definem como a área vai funcionar, o que vai ser medido e quem responde por quê — para que a operação deixe de depender do dono e passe a funcionar por sistema.",
    pilares: chips,
    nota: partes.join(" · "),
  };
}
