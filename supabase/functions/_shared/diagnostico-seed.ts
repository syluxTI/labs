/**
 * Monta o rascunho do Diagnóstico Estrutural (o artifact-GATE
 * `diagnostico_estrutural`) a partir do deck que a IA já gera
 * (`diagnostico_estrutural_report`) — para o consultor revisar e validar em
 * vez de digitar tudo do zero.
 *
 * Contrato de escrita (o mesmo do `arvore_problema` em core-derive-signals):
 * a IA grava com `status: "approved"` como marca d'água; o editor humano salva
 * em draft/review/signed. Quem semeia só pode escrever quando o artifact não
 * existe ou ainda está `approved` — trabalho humano manda.
 *
 * Os tipos locais ESPELHAM `DiagnosticoContent` de
 * `src/pages/core/engagements/fase2/DiagnosticoEstruturalPage.tsx` (módulo
 * Deno não importa de `src/`); mudanças de shape lá precisam refletir aqui.
 */

export type SeedPilar = "gestao" | "pessoas" | "operacao" | "receita";

export interface SeedLossRow {
  id: string;
  pilar: SeedPilar;
  title: string;
  description: string;
  /** Guardado como string no editor (input livre). */
  monthly_loss_brl: string;
  monthly_loss_hours: string;
  frequency: "pontual" | "recorrente" | "constante";
}

export interface SeedProblemTreeNode {
  id: string;
  pilar: SeedPilar;
  problem: string;
  why1: string;
  why2: string;
  why3: string;
  root_cause: string;
}

interface SeedPestelDimension {
  id: string;
  label: string;
  summary: string;
  impact: "baixo" | "medio" | "alto";
}

export interface DiagnosticoSeedContent {
  pilarAssessment: Partial<Record<SeedPilar, string>>;
  losses: SeedLossRow[];
  problemTree: SeedProblemTreeNode[];
  /** PESTEL desativado na UI (set/2026); o campo fica por compat de shape. */
  pestel: SeedPestelDimension[];
  executiveSummary: string;
  // ── Procedência (o editor descarta estes campos ao salvar) ──
  generated_at: string;
  seeded_from: "diagnostico_estrutural_report";
  model: string;
}

/** Subconjunto do deck (`DiagnosticoEstruturalReport`) que o seed consome. */
export interface DeckReportSubset {
  sumario: {
    quem_somos: { titulo: string; texto: string };
    onde_estamos: { titulo: string; texto: string };
    onde_queremos_chegar: { titulo: string; texto: string };
  };
  matriz_contradicoes: Array<{ pilar: string; leitura_core: string }>;
  forca_por_pilar: Array<{
    pilar: string;
    contradicao: { titulo: string; texto: string };
    sintomas: { titulo: string; texto: string };
    causa_raiz: { titulo: string; texto: string };
  }>;
  mapa_perdas: {
    perdas: Array<{ titulo: string; valor_brl: number; descricao: string }>;
  };
  arvore_causa_raiz: {
    sintomas_visiveis: string;
    causas_imediatas: string;
    causas_subjacentes: string;
    causa_raiz_fundamental: string;
  };
}

/** Nó do artifact `arvore_problema` (escrito por core-derive-signals). */
export interface ArvoreNodeSubset {
  id: string;
  pilar: string;
  sintoma_titulo?: string;
  sintoma: string;
  estrutura: string;
  causa_raiz: string;
}

const PILARES: SeedPilar[] = ["gestao", "pessoas", "operacao", "receita"];

const PESTEL_DEFAULTS: SeedPestelDimension[] = [
  { id: "political", label: "Político", summary: "", impact: "baixo" },
  { id: "economic", label: "Econômico", summary: "", impact: "baixo" },
  { id: "social", label: "Social", summary: "", impact: "baixo" },
  { id: "technological", label: "Tecnológico", summary: "", impact: "baixo" },
  { id: "environmental", label: "Ambiental", summary: "", impact: "baixo" },
  { id: "legal", label: "Legal", summary: "", impact: "baixo" },
];

function coercePilar(p: string | null | undefined, fallback: SeedPilar): SeedPilar {
  return (PILARES as string[]).includes(p ?? "") ? (p as SeedPilar) : fallback;
}

export function buildDiagnosticoSeed(opts: {
  report: DeckReportSubset;
  arvoreNodes: ArvoreNodeSubset[] | null;
  pilarPrincipal: string | null;
  model: string;
  now?: Date;
}): DiagnosticoSeedContent {
  const { report, arvoreNodes, model } = opts;
  const pilarDefault = coercePilar(opts.pilarPrincipal, "receita");

  const s = report.sumario;
  const executiveSummary = [s.quem_somos, s.onde_estamos, s.onde_queremos_chegar]
    .map((b) => `${b.titulo}: ${b.texto}`)
    .join("\n\n");

  const leituraByPilar = new Map(
    report.matriz_contradicoes.map((m) => [m.pilar, m.leitura_core]),
  );
  const pilarAssessment: Partial<Record<SeedPilar, string>> = {};
  for (const f of report.forca_por_pilar) {
    const pilar = coercePilar(f.pilar, pilarDefault);
    const partes = [
      `${f.contradicao.titulo}: ${f.contradicao.texto}`,
      `${f.sintomas.titulo}: ${f.sintomas.texto}`,
      `${f.causa_raiz.titulo}: ${f.causa_raiz.texto}`,
    ];
    const leitura = leituraByPilar.get(f.pilar);
    if (leitura) partes.push(`Leitura CORE: ${leitura}`);
    pilarAssessment[pilar] = partes.join("\n\n");
  }

  // Ids determinísticos: regerar substitui em vez de duplicar, e o teste
  // não depende de randomUUID.
  const losses: SeedLossRow[] = report.mapa_perdas.perdas.map((p, i) => ({
    id: `seed-loss-${i}`,
    pilar: pilarDefault,
    title: p.titulo,
    description: p.descricao,
    monthly_loss_brl: String(p.valor_brl),
    monthly_loss_hours: "",
    frequency: "recorrente",
  }));

  // Árvore: preferir os nós que core-derive-signals já escreveu (têm pilar e
  // separação sintoma/estrutura/causa); sem eles, 1 nó do próprio deck.
  let problemTree: SeedProblemTreeNode[];
  if (arvoreNodes && arvoreNodes.length > 0) {
    problemTree = arvoreNodes.map((n) => ({
      id: `seed-tree-${n.id}`,
      pilar: coercePilar(n.pilar, pilarDefault),
      problem: n.sintoma_titulo ? `${n.sintoma_titulo} · ${n.sintoma}` : n.sintoma,
      why1: n.estrutura,
      why2: report.arvore_causa_raiz.causas_subjacentes,
      why3: "",
      root_cause: n.causa_raiz,
    }));
  } else {
    const a = report.arvore_causa_raiz;
    problemTree = [
      {
        id: "seed-tree-deck",
        pilar: pilarDefault,
        problem: a.sintomas_visiveis,
        why1: a.causas_imediatas,
        why2: a.causas_subjacentes,
        why3: "",
        root_cause: `${a.causa_raiz_fundamental}. ${a.causas_subjacentes}`,
      },
    ];
  }

  return {
    pilarAssessment,
    losses,
    problemTree,
    pestel: PESTEL_DEFAULTS,
    executiveSummary,
    generated_at: (opts.now ?? new Date()).toISOString(),
    seeded_from: "diagnostico_estrutural_report",
    model,
  };
}

/**
 * O artifact atual é um seed da IA (e portanto re-semeável e descartável como
 * fonte de prompt)? Draft/review/signed = autoria humana.
 */
export function isAiSeed(
  artifact: { status?: string | null; content?: unknown } | null | undefined,
): boolean {
  if (!artifact || artifact.status !== "approved") return false;
  const c = artifact.content as { seeded_from?: string } | null | undefined;
  return c?.seeded_from === "diagnostico_estrutural_report";
}
