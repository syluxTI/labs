import type { Insight360Report } from "@/types/devolutiva";

// Relatórios antigos (ou gerações truncadas salvas antes da validação na edge
// function) podem chegar sem seções ou sem os arrays internos — o que quebrava
// o render com "X.map is undefined". Aqui garantimos a forma estrutural
// (objetos e arrays presentes); campos folha (strings/números) ausentes
// renderizam vazios sem quebrar.

function asObject(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

function asArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? (value.filter((item) => item != null) as T[]) : [];
}

export function normalizeInsight360Report(input: unknown): Insight360Report {
  const r = asObject(input);
  const resumo = asObject(r.resumo_executivo);
  const priorizacao = asObject(r.priorizacao_matematica);
  const rankingUrgencia = asObject(r.ranking_urgencia);
  const visao = asObject(r.visao_360);
  const analiseGap = asObject(r.analise_gap);
  const pontosCriticos = asObject(r.pontos_criticos);
  const contradicoes = asObject(r.contradicoes);
  const diagnostico = asObject(r.diagnostico_completo);
  const objetivos = asObject(r.objetivos_anuais);
  const cronograma = asObject(r.cronograma);
  const conclusao = asObject(r.conclusao);

  return {
    capa: asObject(r.capa),
    perfil_empresa: asObject(r.perfil_empresa),
    resumo_executivo: { ...resumo, pontos_chave: asArray(resumo.pontos_chave) },
    priorizacao_matematica: { ...priorizacao, tabela: asArray(priorizacao.tabela) },
    ranking_urgencia: { ...rankingUrgencia, ranking: asArray(rankingUrgencia.ranking) },
    visao_360: { ...visao, maior_gap: asObject(visao.maior_gap), radar: asArray(visao.radar) },
    analise_gap: { ...analiseGap, tabela: asArray(analiseGap.tabela) },
    pontos_criticos: { ...pontosCriticos, pontos: asArray(pontosCriticos.pontos) },
    contradicoes: {
      ...contradicoes,
      internas: asArray(contradicoes.internas),
      cruzadas: asArray(contradicoes.cruzadas),
      percepcao_inflada: asArray(contradicoes.percepcao_inflada),
    },
    diagnostico_completo: { ...diagnostico, tabela: asArray(diagnostico.tabela) },
    objetivos_anuais: {
      ...objetivos,
      key_results: asArray(objetivos.key_results),
      kpis: asArray(objetivos.kpis),
    },
    cronograma: { ...cronograma, fases: asArray(cronograma.fases) },
    conclusao: { ...conclusao, diretrizes: asArray(conclusao.diretrizes) },
  } as Insight360Report;
}
