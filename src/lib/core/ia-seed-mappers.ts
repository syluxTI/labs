/**
 * Mapeadores "relatório da IA → campos do editor" usados pelo botão
 * "Preencher com IA" dos editores-gate (Diagnóstico Estrutural e Mapa de
 * Decisão). Só transformam dados em memória: quem persiste (e assume a
 * autoria) é o consultor ao salvar.
 *
 * ESPELHAM os mappers de seed do backend — mudanças de regra têm que andar
 * juntas:
 *   - supabase/functions/_shared/diagnostico-seed.ts
 *   - supabase/functions/_shared/priorizacao-seed.ts
 * (Duplicado porque módulo Deno não é importável do bundle Vite; os testes
 * de cada lado seguram o contrato.)
 *
 * Defensivos: os relatórios chegam sem validação de schema em alguns
 * geradores — todo acesso tolera campo ausente/malformado.
 */
import type { Pilar } from "@/lib/core-methodology";

const PILARES: Pilar[] = ["gestao", "pessoas", "operacao", "receita"];

function coercePilar(p: unknown, fallback: Pilar): Pilar {
  return typeof p === "string" && (PILARES as string[]).includes(p)
    ? (p as Pilar)
    : fallback;
}

function coercePilarOrNull(p: unknown): Pilar | null {
  return typeof p === "string" && (PILARES as string[]).includes(p)
    ? (p as Pilar)
    : null;
}

function texto(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function lista(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((i): i is string => typeof i === "string" && i.trim() !== "")
    : [];
}

// ── Diagnóstico Estrutural ────────────────────────────────────────────

export interface DiagnosticoPreenchido {
  executiveSummary: string;
  pilarAssessment: Partial<Record<Pilar, string>>;
  losses: Array<{
    id: string;
    pilar: Pilar;
    title: string;
    description: string;
    monthly_loss_brl: string;
    monthly_loss_hours: string;
    frequency: "pontual" | "recorrente" | "constante";
  }>;
  problemTree: Array<{
    id: string;
    pilar: Pilar;
    problem: string;
    why1: string;
    why2: string;
    why3: string;
    root_cause: string;
  }>;
}

export interface ArvoreNodeInput {
  id: string;
  pilar?: unknown;
  sintoma_titulo?: unknown;
  sintoma?: unknown;
  estrutura?: unknown;
  causa_raiz?: unknown;
}

export function mapReportToDiagnostico(
  reportRaw: unknown,
  arvoreNodes: ArvoreNodeInput[] | null,
  pilarPrincipal: string | null,
): DiagnosticoPreenchido {
  const r = (reportRaw ?? {}) as {
    sumario?: Record<string, { titulo?: unknown; texto?: unknown }>;
    matriz_contradicoes?: Array<{ pilar?: unknown; leitura_core?: unknown }>;
    forca_por_pilar?: Array<{
      pilar?: unknown;
      contradicao?: { titulo?: unknown; texto?: unknown };
      sintomas?: { titulo?: unknown; texto?: unknown };
      causa_raiz?: { titulo?: unknown; texto?: unknown };
    }>;
    mapa_perdas?: { perdas?: Array<{ titulo?: unknown; valor_brl?: unknown; descricao?: unknown }> };
    arvore_causa_raiz?: {
      sintomas_visiveis?: unknown;
      causas_imediatas?: unknown;
      causas_subjacentes?: unknown;
      causa_raiz_fundamental?: unknown;
    };
  };
  const pilarDefault = coercePilar(pilarPrincipal, "receita");

  const s = r.sumario ?? {};
  const executiveSummary = ["quem_somos", "onde_estamos", "onde_queremos_chegar"]
    .map((k) => s[k])
    .filter((b) => b && (texto(b.titulo) || texto(b.texto)))
    .map((b) => `${texto(b!.titulo)}: ${texto(b!.texto)}`)
    .join("\n\n");

  const leituraByPilar = new Map(
    (r.matriz_contradicoes ?? []).map((m) => [m.pilar, texto(m.leitura_core)]),
  );
  const pilarAssessment: Partial<Record<Pilar, string>> = {};
  for (const f of r.forca_por_pilar ?? []) {
    const pilar = coercePilar(f.pilar, pilarDefault);
    const partes = [f.contradicao, f.sintomas, f.causa_raiz]
      .filter((b) => b && (texto(b.titulo) || texto(b.texto)))
      .map((b) => `${texto(b!.titulo)}: ${texto(b!.texto)}`);
    const leitura = leituraByPilar.get(f.pilar);
    if (leitura) partes.push(`Leitura CORE: ${leitura}`);
    if (partes.length > 0) pilarAssessment[pilar] = partes.join("\n\n");
  }

  const losses = (r.mapa_perdas?.perdas ?? []).map((p, i) => ({
    id: `seed-loss-${i}`,
    pilar: pilarDefault,
    title: texto(p.titulo),
    description: texto(p.descricao),
    monthly_loss_brl:
      typeof p.valor_brl === "number" ? String(p.valor_brl) : texto(p.valor_brl),
    monthly_loss_hours: "",
    frequency: "recorrente" as const,
  }));

  const a = r.arvore_causa_raiz ?? {};
  let problemTree: DiagnosticoPreenchido["problemTree"];
  if (arvoreNodes && arvoreNodes.length > 0) {
    problemTree = arvoreNodes.map((n) => ({
      id: `seed-tree-${n.id}`,
      pilar: coercePilar(n.pilar, pilarDefault),
      problem: texto(n.sintoma_titulo)
        ? `${texto(n.sintoma_titulo)} · ${texto(n.sintoma)}`
        : texto(n.sintoma),
      why1: texto(n.estrutura),
      why2: texto(a.causas_subjacentes),
      why3: "",
      root_cause: texto(n.causa_raiz),
    }));
  } else if (texto(a.sintomas_visiveis) || texto(a.causa_raiz_fundamental)) {
    problemTree = [
      {
        id: "seed-tree-deck",
        pilar: pilarDefault,
        problem: texto(a.sintomas_visiveis),
        why1: texto(a.causas_imediatas),
        why2: texto(a.causas_subjacentes),
        why3: "",
        root_cause: [texto(a.causa_raiz_fundamental), texto(a.causas_subjacentes)]
          .filter(Boolean)
          .join(". "),
      },
    ];
  } else {
    problemTree = [];
  }

  return { executiveSummary, pilarAssessment, losses, problemTree };
}

// ── Árvore de Problema ────────────────────────────────────────────────

export interface ArvoreNodePreenchido {
  id: string;
  pilar: Pilar;
  sintoma_titulo: string;
  sintoma: string;
  estrutura_titulo: string;
  estrutura: string;
  causa_raiz_titulo: string;
  causa_raiz: string;
}

/**
 * Um nó por pilar a partir do deck do Diagnóstico (`forca_por_pilar`):
 * sintomas → Sintoma; contradição (percepção × realidade) → Estrutura;
 * causa raiz → Causa raiz. O nó do pilar principal é enriquecido com o
 * `arvore_causa_raiz` (causas imediatas/subjacentes e a causa fundamental).
 */
export function mapReportToArvore(
  reportRaw: unknown,
  pilarPrincipal: string | null,
): ArvoreNodePreenchido[] {
  const r = (reportRaw ?? {}) as {
    forca_por_pilar?: Array<{
      pilar?: unknown;
      contradicao?: { titulo?: unknown; texto?: unknown };
      sintomas?: { titulo?: unknown; texto?: unknown };
      causa_raiz?: { titulo?: unknown; texto?: unknown };
    }>;
    arvore_causa_raiz?: {
      causas_imediatas?: unknown;
      causas_subjacentes?: unknown;
      causa_raiz_fundamental?: unknown;
    };
  };
  const principal = coercePilarOrNull(pilarPrincipal);
  const a = r.arvore_causa_raiz ?? {};

  return (r.forca_por_pilar ?? [])
    .map((f) => {
      const pilar = coercePilarOrNull(f.pilar);
      if (!pilar) return null;
      const isPrincipal = pilar === principal;
      const estruturaDoDeck = [texto(a.causas_imediatas), texto(a.causas_subjacentes)]
        .filter(Boolean)
        .join(" ");
      return {
        id: `seed-arvore-${pilar}`,
        pilar,
        sintoma_titulo: texto(f.sintomas?.titulo),
        sintoma: texto(f.sintomas?.texto),
        estrutura_titulo: texto(f.contradicao?.titulo),
        estrutura:
          isPrincipal && estruturaDoDeck
            ? estruturaDoDeck
            : texto(f.contradicao?.texto),
        causa_raiz_titulo:
          isPrincipal && texto(a.causa_raiz_fundamental)
            ? texto(a.causa_raiz_fundamental)
            : texto(f.causa_raiz?.titulo),
        causa_raiz: texto(f.causa_raiz?.texto),
      };
    })
    .filter((n): n is ArvoreNodePreenchido => n !== null);
}

// ── Mapa de Decisão ───────────────────────────────────────────────────

export interface DecisaoPreenchida {
  pilar_principal: Pilar | null;
  pilar_secundario: Pilar | null;
  justificativa: string;
  riscos: string;
  proximos_passos: string;
}

export function mapReportToDecisao(reportRaw: unknown): DecisaoPreenchida {
  const r = (reportRaw ?? {}) as {
    contexto?: unknown;
    decisao?: {
      pilar_principal?: unknown;
      pilar_secundario?: unknown;
      justificativa?: unknown;
      riscos?: unknown;
      proximos_30_dias?: unknown;
    };
  };
  const d = r.decisao ?? {};
  return {
    pilar_principal: coercePilarOrNull(d.pilar_principal),
    pilar_secundario: coercePilarOrNull(d.pilar_secundario),
    justificativa: [texto(r.contexto), texto(d.justificativa)]
      .filter(Boolean)
      .join("\n\n"),
    riscos: lista(d.riscos).map((x) => `- ${x}`).join("\n"),
    proximos_passos: lista(d.proximos_30_dias).map((x) => `- ${x}`).join("\n"),
  };
}

// ── Hipóteses de gargalo (Matriz de Priorização) ──────────────────────

export interface HipotesePreenchida {
  id: string;
  pilar: Pilar;
  titulo: string;
  descricao: string;
  impactoReceita: number;
  impactoEntrega: number;
  dependenciaDono: number;
  efeitoDomino: number;
  clarezaProblema: number;
  acessoDados: number;
  capacidadeExecucao: number;
}

/**
 * Distribui um score agregado em `parts` componentes inteiros dentro de
 * [min, max], somando EXATAMENTE o total (após clamp ao intervalo válido).
 * Determinístico: base uniforme + resto nos primeiros componentes.
 */
function distribuir(total: unknown, parts: number, min: number, max: number): number[] {
  const t = Math.round(
    Math.min(parts * max, Math.max(parts * min, typeof total === "number" ? total : parts * min)),
  );
  const base = Math.floor(t / parts);
  const resto = t - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < resto ? 1 : 0));
}

/**
 * Uma linha de hipótese por item do ranking do Relatório do Mapa de Decisão
 * (`hipoteses_priorizadas`). Os agregados de impacto (4–20) e viabilidade
 * (3–9) que a IA atribuiu são distribuídos nos componentes — a soma bate com
 * o julgamento da IA; a divisão fina é uniforme e fica para o consultor
 * calibrar. Nada é persistido: preenche só o formulário.
 */
export function mapReportToHipoteses(reportRaw: unknown): HipotesePreenchida[] {
  const r = (reportRaw ?? {}) as {
    hipoteses_priorizadas?: Array<{
      pilar?: unknown;
      titulo?: unknown;
      comentario_consultor?: unknown;
      impact_score?: unknown;
      viability_score?: unknown;
    }>;
  };
  return (r.hipoteses_priorizadas ?? [])
    .map((h, i) => {
      const pilar = coercePilarOrNull(h.pilar);
      const titulo = texto(h.titulo);
      if (!pilar || !titulo) return null;
      const [impactoReceita, impactoEntrega, dependenciaDono, efeitoDomino] =
        distribuir(h.impact_score, 4, 1, 5);
      const [clarezaProblema, acessoDados, capacidadeExecucao] = distribuir(
        h.viability_score,
        3,
        1,
        3,
      );
      return {
        id: `seed-hipotese-${i}`,
        pilar,
        titulo,
        descricao: texto(h.comentario_consultor),
        impactoReceita,
        impactoEntrega,
        dependenciaDono,
        efeitoDomino,
        clarezaProblema,
        acessoDados,
        capacidadeExecucao,
      };
    })
    .filter((h): h is HipotesePreenchida => h !== null);
}

/** Extrai o `report` do wrapper `{version, generated_at, model, report}`. */
export function unwrapReport(content: unknown): unknown {
  if (content && typeof content === "object" && "report" in (content as object)) {
    return (content as { report: unknown }).report;
  }
  return content ?? null;
}
