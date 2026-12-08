/**
 * Limites e validação do Relatório de Inteligência para EDIÇÃO manual.
 *
 * Espelha o schema zod da edge function `generate-core-diagnostico`
 * (`buildSchema`). A duplicação é deliberada e necessária: Deno e o browser
 * não compartilham módulo, e sem esses limites no cliente o consultor
 * escreveria texto que ESTOURA O SLIDE — o deck tem layout fixo, cada campo
 * tem altura reservada. Quando o schema da function mudar, mude aqui também.
 *
 * A regra é a mesma do gerador: prosa é editável, número de score não vive
 * aqui (Índice, nota por pilar, corte e impacto vêm da matriz, via
 * `useDiagnosticoDocumento`).
 */
import type { DiagnosticoEstruturalReport } from "@/types/core/ai-reports";
import { PILARES } from "@/lib/core-methodology";
import { CORTE_LABEL } from "@/lib/core/priorizacao-view";

export interface Limite {
  min: number;
  max: number;
}

/** Faixas de caracteres por campo — idênticas às do `buildSchema`. */
export const LIMITES = {
  blocoTitulo: { min: 8, max: 90 },
  sumarioTexto: { min: 120, max: 650 },
  destaqueLabel: { min: 4, max: 30 },
  destaqueValor: { min: 3, max: 40 },
  cadeiaTag: { min: 4, max: 24 },
  efeitoCascata: { min: 250, max: 1100 },
  percepcaoInterna: { min: 15, max: 160 },
  realidadeOperacional: { min: 15, max: 160 },
  evidenciaTecnica: { min: 15, max: 180 },
  leituraCore: { min: 10, max: 90 },
  forcaTexto: { min: 120, max: 900 },
  perdaTitulo: { min: 6, max: 50 },
  perdaDescricao: { min: 30, max: 220 },
  arvoreBloco: { min: 120, max: 600 },
  causaRaizFundamental: { min: 8, max: 45 },
  focoTexto: { min: 150, max: 700 },
  manutencaoTexto: { min: 120, max: 600 },
  exclusoesTexto: { min: 120, max: 600 },
  prioridadeTitulo: { min: 8, max: 50 },
  prioridadeMetrica: { min: 8, max: 80 },
  prioridadeNota: { min: 10, max: 130 },
  resultadoLinha: { min: 5, max: 70 },
  okrObjetivo: { min: 25, max: 140 },
  krDescricao: { min: 25, max: 140 },
  krMeta: { min: 10, max: 110 },
  kpiNome: { min: 6, max: 50 },
  kpiValorAtual: { min: 1, max: 24 },
  kpiMeta: { min: 1, max: 30 },
  cronogramaNome: { min: 6, max: 50 },
  cronogramaFoco: { min: 30, max: 220 },
  fechoFrase: { min: 40, max: 220 },
  fechoDestaque: { min: 3, max: 60 },
} as const satisfies Record<string, Limite>;

export interface Problema {
  /** Rótulo legível da seção onde está o erro — usado pra navegar até ela. */
  secao: string;
  mensagem: string;
}

const conta = (v: string | undefined) => (v ?? "").trim().length;

function checaTexto(
  problemas: Problema[],
  secao: string,
  campo: string,
  valor: string | undefined,
  limite: Limite,
): void {
  const n = conta(valor);
  if (n < limite.min) {
    problemas.push({
      secao,
      mensagem: `${campo}: ${n} caracteres, mínimo ${limite.min}.`,
    });
  } else if (n > limite.max) {
    problemas.push({
      secao,
      mensagem: `${campo}: ${n} caracteres, máximo ${limite.max}. Texto acima do teto estoura o slide.`,
    });
  }
}

/**
 * Valida o relatório inteiro contra as mesmas regras do gerador, incluindo as
 * cruzadas (permutação dos pilares, soma das perdas, semana início ≤ fim,
 * destaque contido na frase). Lista vazia = pode salvar.
 *
 * `objetivosEsperados` vem da regra de corte da matriz — o gerador exige
 * contagem exata e o editor não pode deixar o número derivar.
 */
export function validarRelatorio(
  r: DiagnosticoEstruturalReport,
  objetivosEsperados: number,
): Problema[] {
  const p: Problema[] = [];

  // ── Sumário ──
  const blocos = [
    ["Quem somos", r.sumario?.quem_somos],
    ["Onde estamos", r.sumario?.onde_estamos],
    ["Onde queremos chegar", r.sumario?.onde_queremos_chegar],
  ] as const;
  for (const [nome, bloco] of blocos) {
    checaTexto(p, "Sumário executivo", `${nome} · título`, bloco?.titulo, LIMITES.blocoTitulo);
    checaTexto(p, "Sumário executivo", `${nome} · texto`, bloco?.texto, LIMITES.sumarioTexto);
  }
  const destaques = r.sumario?.destaques ?? [];
  if (destaques.length !== 3) {
    p.push({ secao: "Sumário executivo", mensagem: "Destaques: exatamente 3 são necessários." });
  }
  destaques.forEach((d, i) => {
    checaTexto(p, "Sumário executivo", `Destaque ${i + 1} · rótulo`, d.label, LIMITES.destaqueLabel);
    checaTexto(p, "Sumário executivo", `Destaque ${i + 1} · valor`, d.valor, LIMITES.destaqueValor);
  });

  // ── Fluxo do sistema ──
  const cadeia = r.fluxo_sistema?.cadeia ?? [];
  const pilaresCadeia = cadeia.map((c) => c.pilar);
  if (
    cadeia.length !== 4 ||
    !PILARES.every((x) => pilaresCadeia.includes(x)) ||
    new Set(pilaresCadeia).size !== 4
  ) {
    p.push({
      secao: "Fluxo do sistema",
      mensagem: "A cadeia precisa conter os 4 pilares, cada um uma única vez.",
    });
  }
  cadeia.forEach((c, i) =>
    checaTexto(p, "Fluxo do sistema", `Etiqueta ${i + 1}`, c.tag, LIMITES.cadeiaTag),
  );
  checaTexto(p, "Fluxo do sistema", "Efeito cascata", r.fluxo_sistema?.efeito_cascata, LIMITES.efeitoCascata);

  // ── Matriz de contradições ──
  const mc = r.matriz_contradicoes ?? [];
  if (mc.length !== 4 || new Set(mc.map((m) => m.pilar)).size !== 4) {
    p.push({
      secao: "Matriz de contradições",
      mensagem: "É necessária exatamente uma linha por pilar.",
    });
  }
  mc.forEach((m) => {
    const s = "Matriz de contradições";
    checaTexto(p, s, `${m.pilar} · percepção interna`, m.percepcao_interna, LIMITES.percepcaoInterna);
    checaTexto(p, s, `${m.pilar} · realidade operacional`, m.realidade_operacional, LIMITES.realidadeOperacional);
    checaTexto(p, s, `${m.pilar} · evidência técnica`, m.evidencia_tecnica, LIMITES.evidenciaTecnica);
    checaTexto(p, s, `${m.pilar} · leitura CORE`, m.leitura_core, LIMITES.leituraCore);
  });

  // ── Força de atuação ──
  const fp = r.forca_por_pilar ?? [];
  if (fp.length !== 4 || new Set(fp.map((f) => f.pilar)).size !== 4) {
    p.push({ secao: "Força de atuação", mensagem: "É necessário exatamente um bloco por pilar." });
  }
  fp.forEach((f) => {
    const s = `Força de atuação · ${f.pilar}`;
    for (const [nome, b] of [
      ["Contradição", f.contradicao],
      ["Sintomas", f.sintomas],
      ["Causa raiz", f.causa_raiz],
    ] as const) {
      checaTexto(p, s, `${nome} · título`, b?.titulo, LIMITES.blocoTitulo);
      checaTexto(p, s, `${nome} · texto`, b?.texto, LIMITES.forcaTexto);
    }
  });

  // ── Mapa de perdas ──
  const perdas = r.mapa_perdas?.perdas ?? [];
  const potencial = r.mapa_perdas?.potencial_mensal_brl ?? 0;
  if (!(potencial > 0)) {
    p.push({ secao: "Mapa de perdas", mensagem: "Potencial mensal precisa ser maior que zero." });
  }
  if (perdas.length < 2 || perdas.length > 4) {
    p.push({ secao: "Mapa de perdas", mensagem: "São necessárias de 2 a 4 perdas." });
  }
  perdas.forEach((x, i) => {
    checaTexto(p, "Mapa de perdas", `Perda ${i + 1} · título`, x.titulo, LIMITES.perdaTitulo);
    checaTexto(p, "Mapa de perdas", `Perda ${i + 1} · descrição`, x.descricao, LIMITES.perdaDescricao);
    if (!(x.valor_brl > 0)) {
      p.push({ secao: "Mapa de perdas", mensagem: `Perda ${i + 1}: valor precisa ser maior que zero.` });
    }
  });
  const soma = perdas.reduce((n, x) => n + (x.valor_brl || 0), 0);
  if (potencial > 0 && soma >= potencial) {
    p.push({
      secao: "Mapa de perdas",
      mensagem: `A soma das perdas (${soma.toLocaleString("pt-BR")}) precisa ser menor que o potencial (${potencial.toLocaleString("pt-BR")}).`,
    });
  }

  // ── Árvore de causa raiz ──
  const a = r.arvore_causa_raiz;
  checaTexto(p, "Árvore de causa raiz", "Sintomas visíveis", a?.sintomas_visiveis, LIMITES.arvoreBloco);
  checaTexto(p, "Árvore de causa raiz", "Causas imediatas", a?.causas_imediatas, LIMITES.arvoreBloco);
  checaTexto(p, "Árvore de causa raiz", "Causas subjacentes", a?.causas_subjacentes, LIMITES.arvoreBloco);
  checaTexto(p, "Árvore de causa raiz", "Causa raiz fundamental", a?.causa_raiz_fundamental, LIMITES.causaRaizFundamental);

  // ── Prioridade e foco (só as exclusões; o resto vem da matriz) ──
  checaTexto(p, "Prioridade e foco", "Exclusões", r.prioridade_foco?.exclusoes_texto, LIMITES.exclusoesTexto);

  // ── Sistema em movimento ──
  const prios = r.sistema_em_movimento?.prioridades ?? [];
  if (prios.length < 1 || prios.length > 2) {
    p.push({ secao: "Sistema em movimento", mensagem: "São necessárias 1 ou 2 prioridades." });
  }
  prios.forEach((x, i) => {
    const s = "Sistema em movimento";
    checaTexto(p, s, `Prioridade ${i + 1} · título`, x.titulo, LIMITES.prioridadeTitulo);
    checaTexto(p, s, `Prioridade ${i + 1} · métrica`, x.metrica, LIMITES.prioridadeMetrica);
    checaTexto(p, s, `Prioridade ${i + 1} · nota`, x.nota, LIMITES.prioridadeNota);
  });
  const resultado = r.sistema_em_movimento?.resultado ?? [];
  if (resultado.length < 2 || resultado.length > 4) {
    p.push({ secao: "Sistema em movimento", mensagem: "O resultado precisa de 2 a 4 linhas." });
  }
  resultado.forEach((linha, i) =>
    checaTexto(p, "Sistema em movimento", `Resultado ${i + 1}`, linha, LIMITES.resultadoLinha),
  );

  // ── OKR: um bloco por objetivo, cada um com 3-5 KRs e 2-4 KPIs ──
  const objetivos = r.okr?.objetivos ?? [];
  if (objetivos.length !== objetivosEsperados) {
    p.push({
      secao: "OKR do ciclo",
      mensagem: `A regra de corte do ciclo exige exatamente ${objetivosEsperados} objetivos (hoje há ${objetivos.length}).`,
    });
  }
  objetivos.forEach((o, oi) => {
    const s = `OKR · objetivo ${oi + 1}`;
    checaTexto(p, s, "Objetivo", o.objetivo, LIMITES.okrObjetivo);
    const krs = o.krs ?? [];
    if (krs.length < 3 || krs.length > 5) {
      p.push({ secao: s, mensagem: `São necessários de 3 a 5 KRs (hoje há ${krs.length}).` });
    }
    krs.forEach((k, i) => {
      checaTexto(p, s, `KR${i + 1} · descrição`, k.descricao, LIMITES.krDescricao);
      checaTexto(p, s, `KR${i + 1} · meta`, k.meta, LIMITES.krMeta);
    });
    const kpis = o.kpis ?? [];
    if (kpis.length < 2 || kpis.length > 4) {
      p.push({ secao: s, mensagem: `São necessários de 2 a 4 KPIs (hoje há ${kpis.length}).` });
    }
    kpis.forEach((k, i) => {
      checaTexto(p, s, `KPI ${i + 1} · nome`, k.nome, LIMITES.kpiNome);
      checaTexto(p, s, `KPI ${i + 1} · valor atual`, k.valor_atual, LIMITES.kpiValorAtual);
      checaTexto(p, s, `KPI ${i + 1} · meta`, k.meta, LIMITES.kpiMeta);
    });
  });

  // ── Cronograma ──
  const fases = r.cronograma ?? [];
  if (fases.length < 4 || fases.length > 6) {
    p.push({ secao: "Cronograma", mensagem: "São necessárias de 4 a 6 fases." });
  }
  fases.forEach((f, i) => {
    checaTexto(p, "Cronograma", `Fase ${i + 1} · nome`, f.nome, LIMITES.cronogramaNome);
    checaTexto(p, "Cronograma", `Fase ${i + 1} · foco`, f.foco, LIMITES.cronogramaFoco);
    const ini = f.semana_inicio;
    const fim = f.semana_fim;
    if (!Number.isInteger(ini) || ini < 1 || ini > 16 || !Number.isInteger(fim) || fim < 1 || fim > 16) {
      p.push({ secao: "Cronograma", mensagem: `Fase ${i + 1}: semanas precisam ser inteiros de 1 a 16.` });
    } else if (ini > fim) {
      p.push({ secao: "Cronograma", mensagem: `Fase ${i + 1}: semana inicial maior que a final.` });
    }
  });

  // ── Fecho ──
  checaTexto(p, "Fecho", "Frase", r.fecho?.frase, LIMITES.fechoFrase);
  checaTexto(p, "Fecho", "Destaque", r.fecho?.destaque, LIMITES.fechoDestaque);
  if (r.fecho?.frase && r.fecho?.destaque && !r.fecho.frase.includes(r.fecho.destaque)) {
    p.push({
      secao: "Fecho",
      mensagem: "O destaque precisa ser um trecho literal da frase (é o pedaço pintado de amarelo).",
    });
  }

  return p;
}

/**
 * Quantos OBJETIVOS a regra de corte do ciclo exige.
 *
 * 1 pilar no ciclo → 3 objetivos; 2 pilares → 2 por pilar (4 no total).
 * O `DiagnosticoDocumentoVM` expõe o corte já em rótulo legível
 * ("1 pilar · 3 KRs"), então invertemos o `CORTE_LABEL` pra recuperar a regra.
 * Default 3: exigir MENOS do que a matriz manda geraria um relatório que a
 * edge function recusa.
 */
export function objetivosDoCorte(corteLabel: string | null | undefined): number {
  const OBJETIVOS: Record<string, number> = {
    "1pilar-3krs": 3,
    "2pilares-4krs": 4,
    "2pilares-5krs": 4,
  };
  const chave = (Object.keys(CORTE_LABEL) as Array<keyof typeof CORTE_LABEL>).find(
    (k) => CORTE_LABEL[k] === corteLabel,
  );
  return (chave && OBJETIVOS[chave]) || 3;
}
