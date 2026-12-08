import { describe, it, expect } from "vitest";
import {
  buildPestel,
  fmtDataCompleta,
  isEmptyConsolidacao,
  mediaPilarChecklist,
  resolveConsolidacaoView,
  type ChecklistContentInput,
  type ResolveConsolidacaoInput,
} from "@/lib/core/consolidacao-view";
import { CONSOLIDACAO_MOCK } from "@/data/core/consolidacao-mock";
import type { MatrizDecisaoRow } from "@/hooks/core/useMatrizDecisao";
import type {
  PestelCompletoReport,
  RelatorioFinalReport,
} from "@/types/core/ai-reports";

// ── Fixtures ──────────────────────────────────────────────────────────

const NOW = new Date("2026-09-01T12:00:00.000Z");

const matriz = (): MatrizDecisaoRow =>
  ({
    cycle_id: "c1",
    pilar_scores: { operacao: 2.2, gestao: 2.2, pessoas: 2.2, receita: 2.4 },
    indice_core: 2.2,
    indice_classificacao: "instavel",
    financeiro_score: 2.4,
    filtro_financeiro_by_pilar: { gestao: true, pessoas: true, operacao: true, receita: true },
    impacto_by_pilar: {
      operacao: { total: 17, components: {} },
      gestao: { total: 15, components: {} },
      pessoas: null,
      receita: null,
    },
    viabilidade: null,
    sustentacao: null,
    travado: false,
    corte: "2pilares-4krs",
    pilar_principal: "operacao",
    pilar_secundario: "gestao",
    desempate_por_efeito_dominio: false,
    warnings: [],
    computed_at: "2026-07-20T10:00:00.000Z",
    computed_by_model: "m",
  }) as MatrizDecisaoRow;

/** Checklist com a mesma nota em todas as afirmações (com evidência). */
const checklist = (nota: 1 | 2 | 3 | 4 | 5): ChecklistContentInput => {
  const answers: ChecklistContentInput["answers"] = {};
  for (const p of ["gestao", "pessoas", "operacao", "receita"]) {
    for (let i = 1; i <= 5; i++) answers[`${p}-${i}`] = { score: nota, hasEvidence: true };
  }
  return { answers };
};

const relatorioFinal = (over: Partial<RelatorioFinalReport> = {}): RelatorioFinalReport => ({
  capa: { empresa: "Palomares", data: "22/10/2026", consultor: "Marina", subtitulo: "Relatório Final" },
  sumario_executivo: "Sumário.\n\nSegundo parágrafo.",
  jornada_do_ciclo: "Jornada.",
  estado_inicial: { resumo: "i", scores_por_pilar: [], principais_gargalos: ["Revisão no dono"] },
  estado_final: { resumo: "f", scores_por_pilar: [], conquistas: ["Fluxo documentado", "Retrabalho 40% → 9%"] },
  comparativo_por_pilar: [
    { pilar: "operacao", score_inicial: 2.2, score_final: 3.5, delta: 1.3, comentario: "Melhorou." },
    { pilar: "pessoas", score_inicial: 2.2, score_final: 2.5, delta: 0.3, comentario: "Clareza de função sem atacar Pessoas." },
    { pilar: "receita", score_inicial: 2.4, score_final: 2.7, delta: 0.3, comentario: "Entrega consistente retém." },
  ],
  resultados_dos_kr: [],
  aprendizados: [],
  recomendacoes_proximo_ciclo: ["Retrabalho ≤ 10% por 4 semanas"],
  conclusao: "O Ciclo 1 construiu o chão.",
  ...over,
});

const pestelReport = (): PestelCompletoReport => ({
  capa: { empresa: "Palomares", data: "22/10/2026", consultor: null, subtitulo: "PESTEL" },
  introducao: "Intro.",
  dimensoes: [
    {
      id: "economico",
      label: "Econômica",
      panorama: "Selic alta.",
      fatores_relevantes: ["Custo de pessoal acima da inflação"],
      riscos: ["Inadimplência"],
      oportunidades: ["Recuperação de crédito"],
      impacto_no_negocio: "alto",
      titulo: "Pressão sobre custos",
      tipo_impacto: "ameaca",
      horizonte: "imediato",
      controle: "medio",
      relevancia: 5,
      fator_critico: "Margem comprimida",
    },
    {
      id: "politico",
      label: "Política",
      panorama: "Reformas.",
      fatores_relevantes: ["Reforma tributária"],
      riscos: ["Volatilidade"],
      oportunidades: ["Demanda preventiva"],
      impacto_no_negocio: "medio",
    },
  ],
  sintese_estrategica: "Síntese.",
  recomendacoes_pela_leitura_externa: ["Precificar por custo real"],
  fontes: ["CNJ 2024"],
});

const baseInput = (over: Partial<ResolveConsolidacaoInput> = {}): ResolveConsolidacaoInput => ({
  cycle: {
    cycle_number: 1,
    pilar_principal: "operacao",
    pilar_secundario: "gestao",
    started_at: "2026-07-01T00:00:00.000Z",
    expected_end_at: "2026-10-21T00:00:00.000Z",
    completed_at: null,
    status: "active",
  },
  empresa: "Palomares Advogados",
  donoNome: "Caroline Palomares",
  consultorNome: "Marina Silva",
  matriz: matriz(),
  checklistInicial: checklist(2),
  checklistFinal: null,
  kpis: [
    { pilar: "operacao", name: "Taxa de retrabalho", baseline: "40%", target: "10%", unit: "%" },
    { pilar: "operacao", name: "Prazo de entrega" },
    { pilar: "gestao", name: "Reuniões com ata", target: "4" },
  ],
  measurements: [
    { pilar: "operacao", kpi_name: "Taxa de retrabalho", value: 40, target_value: 10, unit: "%", measured_at: "2026-07-10T00:00:00.000Z" },
    { pilar: "operacao", kpi_name: "Taxa de retrabalho", value: 24, target_value: 10, unit: "%", measured_at: "2026-08-20T00:00:00.000Z" },
    { pilar: "operacao", kpi_name: "Prazo de entrega", value: 62, target_value: 90, unit: "%", measured_at: "2026-07-10T00:00:00.000Z" },
    { pilar: "operacao", kpi_name: "Prazo de entrega", value: 74, target_value: 90, unit: "%", measured_at: "2026-08-20T00:00:00.000Z" },
  ],
  planStatuses: ["done", "done", "in_progress", "pending", "cancelled"],
  atas: { assinadas: 2, previstas: 4 },
  relatorioFinal: null,
  relatorioFinalMeta: null,
  pestel: null,
  pestelMeta: null,
  direcionamento: null,
  allowMock: false,
  mock: CONSOLIDACAO_MOCK,
  now: NOW,
  ...over,
});

// ── Helpers ───────────────────────────────────────────────────────────

describe("helpers", () => {
  it("mediaPilarChecklist usa a média ajustada por evidência", () => {
    expect(mediaPilarChecklist("operacao", checklist(3))).toBe(3);
    expect(mediaPilarChecklist("operacao", null)).toBeNull();
    expect(mediaPilarChecklist("operacao", { answers: {} })).toBeNull();
  });

  it("fmtDataCompleta", () => {
    expect(fmtDataCompleta("2026-10-22T12:00:00.000Z")).toBe("22 out 2026");
    expect(fmtDataCompleta(null)).toBeNull();
  });
});

// ── Evolução ──────────────────────────────────────────────────────────

describe("resolveConsolidacaoView — Evolução", () => {
  it("cards de indicadores só para KPIs com medição, com progresso real", () => {
    const vm = resolveConsolidacaoView(baseInput());
    expect(vm.source).toBe("real");
    expect(vm.evolucao.indicadores.map((k) => k.nome)).toEqual(["Taxa de retrabalho", "Prazo de entrega"]);
    const [retrabalho, prazo] = vm.evolucao.indicadores;
    expect(retrabalho.antes).toBe("40%");
    expect(retrabalho.atual).toBe("24%");
    expect(retrabalho.meta).toBe("10%");
    expect(retrabalho.progressoPct).toBe(53);
    expect(retrabalho.atingiu).toBe(false);
    // Sem baseline/meta na ficha → primeira medição e target_value.
    expect(prazo.antes).toBe("62%");
    expect(prazo.meta).toBe("90%");
    expect(prazo.progressoPct).toBe(43);
  });

  it("antes vs agora: Índice CORE, KPIs com delta, plano, KPIs ativos e atas", () => {
    const vm = resolveConsolidacaoView(baseInput());
    const linhas = vm.evolucao.antesDepois.linhas;
    expect(linhas[0]).toMatchObject({
      label: "Índice CORE",
      antes: "2.20 — Instável",
      depois: "Em revisão na reaplicação do checklist",
      delta: null,
    });
    expect(linhas.find((l) => l.label === "Taxa de retrabalho")).toMatchObject({
      antes: "40%",
      depois: "24%",
      delta: "↓ 16pp",
      deltaTone: "green",
      depoisTone: "orange",
    });
    expect(linhas.find((l) => l.label === "Prazo de entrega")).toMatchObject({ delta: "↑ 12pp", deltaTone: "green" });
    // KPI definido sem medição ainda aparece, honesto.
    expect(linhas.find((l) => l.label === "Reuniões com ata")).toMatchObject({ depois: "Sem medição" });
    // Canceladas saem do denominador.
    expect(linhas.find((l) => l.label === "Ações do plano executadas")).toMatchObject({ antes: "0 / 4", depois: "2 / 4" });
    expect(linhas.find((l) => l.label === "KPIs ativos (com medição)")).toMatchObject({ depois: "2 / 3" });
    expect(linhas.find((l) => l.label === "Reuniões quinzenais com ata")).toMatchObject({ depois: "2 / 4" });
    expect(vm.evolucao.antesDepois.depoisTitulo).toBe("Atual — Semana 9");
    expect(vm.evolucao.antesDepois.depoisChip.label).toBe("Em andamento");
    expect(vm.evolucao.semanaLabel).toBe("Semana 9 de 16");
  });

  it("banner de metas lista meta por KPI + plano + atas", () => {
    const vm = resolveConsolidacaoView(baseInput());
    expect(vm.evolucao.metas).toBe(
      "Metas ao fim das 16 semanas: Taxa de retrabalho 10% · Prazo de entrega 90% · Reuniões com ata 4 · 4/4 ações do plano · 4/4 reuniões com ata",
    );
  });

  it("score por pilar: principal e secundário primeiro, financeiro como validador, final só com reaplicação", () => {
    const vm = resolveConsolidacaoView(baseInput());
    expect(vm.evolucao.pilares.map((p) => p.tag)).toEqual(["Pilar 1", "Pilar 2", "Efeito", "Efeito", "Validador"]);
    expect(vm.evolucao.pilares[0]).toMatchObject({ pilar: "operacao", inicio: 2.2, final: null });
    expect(vm.evolucao.pilares[4]).toMatchObject({ pilar: "financeiro", inicio: 2.4 });
    expect(vm.evolucao.pilaresLegenda.final).toBe("Reaplicação pendente");

    const comFinal = resolveConsolidacaoView(baseInput({ checklistFinal: checklist(4) }));
    expect(comFinal.evolucao.pilares[0].final).toBe(4);
    expect(comFinal.evolucao.antesDepois.linhas[0]).toMatchObject({
      depois: "4.00 — Escalável",
      delta: "↑ 1.80",
      deltaTone: "green",
    });
    expect(comFinal.evolucao.antesDepois.depoisTitulo).toBe("Depois — Semana 16");
    expect(comFinal.header.statusLabel).toBe("Em consolidação");
  });

  it("sem matriz, o início vem do checklist inicial", () => {
    const vm = resolveConsolidacaoView(baseInput({ matriz: null }));
    expect(vm.evolucao.pilares[0].inicio).toBe(2);
    expect(vm.evolucao.antesDepois.linhas[0].antes).toBe("2.00 — Instável");
    expect(vm.evolucao.pilares.some((p) => p.pilar === "financeiro")).toBe(false);
  });

  it("impacto cruzado vem do relatório final — só pilares fora do ciclo", () => {
    const vm = resolveConsolidacaoView(baseInput({ relatorioFinal: relatorioFinal() }));
    expect(vm.evolucao.impactoCruzado.titulo).toBe("O que a melhora em Operação e Gestão gera nos outros pilares");
    expect(vm.evolucao.impactoCruzado.colunas.map((c) => c.pilar)).toEqual(["pessoas", "receita"]);
    expect(vm.evolucao.impactoCruzado.colunas[0].texto).toBe("Clareza de função sem atacar Pessoas.");
    expect(resolveConsolidacaoView(baseInput()).evolucao.impactoCruzado.colunas).toEqual([]);
  });

  it("direcionamento: cards a partir do artefato do consultor", () => {
    const vm = resolveConsolidacaoView(
      baseInput({
        direcionamento: {
          proximoCiclo: "performance_eficiencia",
          novosPilares: [
            { id: "1", pilar: "pessoas", rationale: "Estrutura cresceu." },
            { id: "2", pilar: "receita", rationale: "Previsibilidade." },
          ],
          hipoteses: "Funil qualificado eleva conversão.",
          riscos: "Perder o ritual quinzenal.",
        },
      }),
    );
    const [leitura, candidatos, criterio] = vm.evolucao.direcionamento.cards;
    expect(vm.evolucao.direcionamento.titulo).toBe("Direcionamento — Ciclo 2");
    expect(leitura.texto).toBe("Funil qualificado eleva conversão.");
    expect(candidatos.titulo).toBe("Pessoas + Receita");
    expect(candidatos.texto).toBe("Próximo ciclo: Performance e Eficiência.");
    expect(candidatos.itens).toEqual(["Pessoas — Estrutura cresceu.", "Receita — Previsibilidade."]);
    expect(criterio.texto).toBe("Risco: Perder o ritual quinzenal.");
    expect(criterio.itens[0]).toBe("Taxa de retrabalho 10%");
  });

  it("direcionamento vazio não inventa candidatos", () => {
    const vm = resolveConsolidacaoView(baseInput());
    expect(vm.evolucao.direcionamento.cards[1].titulo).toBe("A definir no Direcionamento");
    expect(vm.evolucao.direcionamento.cards[1].itens).toEqual([]);
  });
});

// ── PESTEL ────────────────────────────────────────────────────────────

describe("buildPestel", () => {
  it("ordena P-E-S-T-E-L, lê os metadados e deriva o que falta", () => {
    const pestel = buildPestel(pestelReport(), { generated_at: "2026-10-22T00:00:00.000Z" })!;
    expect(pestel.dimensoes.map((d) => d.id)).toEqual(["politico", "economico"]);
    const [politico, economico] = pestel.dimensoes;
    expect(economico).toMatchObject({
      letra: "E",
      titulo: "Pressão sobre custos",
      tipo: { label: "Ameaça", tone: "red" },
      horizonte: { label: "Imediato", tone: "red" },
      controle: { label: "Médio", tone: "orange" },
      relevancia: { label: "Crítica", nivel: 5 },
      fatorCritico: "Margem comprimida",
    });
    // Dimensão antiga (sem metadados): tipo derivado de riscos+oportunidades,
    // relevância do impacto, título do primeiro fator, sem horizonte/controle.
    expect(politico).toMatchObject({
      titulo: "Reforma tributária",
      tipo: { label: "Ameaça e oportunidade" },
      relevancia: { label: "Média", nivel: 3 },
      horizonte: { label: "—" },
      controle: { label: "—" },
      fatorCritico: "Volatilidade",
    });
    expect(pestel.fontes).toEqual(["CNJ 2024"]);
    expect(pestel.recomendacoes).toEqual(["Precificar por custo real"]);
    expect(pestel.geradoEm).toBe("2026-10-22T00:00:00.000Z");
  });

  it("sem relatório, a aba é nula", () => {
    expect(buildPestel(null, null)).toBeNull();
  });
});

// ── Parecer ───────────────────────────────────────────────────────────

describe("resolveConsolidacaoView — Parecer", () => {
  it("sem relatório final não há parecer", () => {
    expect(resolveConsolidacaoView(baseInput()).parecer).toBeNull();
  });

  it("hero, status dos KPIs, resolvido/pendente e assinatura", () => {
    const vm = resolveConsolidacaoView(
      baseInput({
        cycle: { ...baseInput().cycle, status: "completed", completed_at: "2026-10-22T12:00:00.000Z" },
        checklistFinal: checklist(3),
        relatorioFinal: relatorioFinal(),
        relatorioFinalMeta: { generated_at: "2026-10-22T13:00:00.000Z" },
        direcionamento: {
          proximoCiclo: "performance_eficiencia",
          novosPilares: [{ id: "1", pilar: "pessoas", rationale: "Estrutura cresceu." }],
          riscos: "Regressão em 60 dias.",
          data_inicio_estimada: "2026-11-15",
        },
      }),
    );
    const p = vm.parecer!;
    expect(vm.header.statusLabel).toBe("Ciclo encerrado");
    expect(p.hero.titulo).toBe("Parecer Executivo — Conclusão do Ciclo 1");
    expect(p.hero.cliente).toBe("Palomares Advogados · Caroline Palomares");
    expect(p.hero.meta.map((m) => m.valor)).toEqual([
      "01 jul – 22 out 2026",
      "16 semanas",
      "Operação · Gestão",
      "2.20 — Instável",
      "3.00 — Estruturando",
      "Avançar para Ciclo 2 · Performance e Eficiência",
    ]);
    expect(p.status.map((s) => s.label)).toEqual(["Taxa de retrabalho", "Prazo de entrega"]);
    expect(p.status[0]).toMatchObject({ valor: "24%", meta: "Meta 10%", atingiu: false });
    expect(p.resolvido).toEqual(["Fluxo documentado", "Retrabalho 40% → 9%"]);
    // Sem `pendencias` no relatório, as recomendações fazem o papel.
    expect(p.pendente).toEqual(["Retrabalho ≤ 10% por 4 semanas"]);
    // Sem `leitura_do_consultor`, sumário + jornada em parágrafos.
    expect(p.leitura).toEqual(["Sumário.", "Segundo parágrafo.", "Jornada."]);
    expect(p.leituraMeta).toBe("Gerado em 22 out 2026");
    expect(p.recomendacao).toEqual({
      pilaresCandidatos: { titulo: "Pessoas (principal)", texto: "Estrutura cresceu." },
      criteriosEntrada: ["Retrabalho ≤ 10% por 4 semanas"],
      foraDoEscopo: [],
    });
    expect(p.alerta).toBe("Regressão em 60 dias.");
    expect(p.assinatura).toEqual({
      posicionamento: "O Ciclo 1 construiu o chão.",
      consultor: "Marina Silva",
      pilares: "Operação · Gestão",
      cliente: "Palomares Advogados",
      responsavelCliente: "Caroline Palomares",
      dataEncerramento: "22 out 2026",
      proximaEtapa: "Diagnóstico Ciclo 2 · nov 2026",
      encerrado: true,
    });
  });

  it("relatório novo (com as seções do parecer) vence os fallbacks", () => {
    const vm = resolveConsolidacaoView(
      baseInput({
        relatorioFinal: relatorioFinal({
          pendencias: ["LGPD"],
          leitura_do_consultor: ["Leitura 1", "Leitura 2"],
          recomendacao_proximo_ciclo: {
            pilares_candidatos: { titulo: "Pessoas + Financeiro", texto: "t" },
            criterios_entrada: ["c1"],
            fora_do_escopo: ["f1"],
          },
          condicao_de_risco: "Regressão.",
          posicionamento_final: "Tem sistema.",
        }),
      }),
    );
    const p = vm.parecer!;
    expect(p.pendente).toEqual(["LGPD"]);
    expect(p.leitura).toEqual(["Leitura 1", "Leitura 2"]);
    expect(p.recomendacao?.foraDoEscopo).toEqual(["f1"]);
    expect(p.alerta).toBe("Regressão.");
    expect(p.assinatura.posicionamento).toBe("Tem sistema.");
    expect(p.assinatura.dataEncerramento).toBe("Em andamento");
    expect(p.hero.meta[4].valor).toBe("Reaplicação pendente");
    expect(p.hero.meta[5].valor).toBe("A definir no Direcionamento");
    // Critérios de entrada do relatório também alimentam o card de avanço.
    expect(vm.evolucao.direcionamento.cards[2].itens).toEqual(["c1"]);
  });
});

// ── Vazio e demo ──────────────────────────────────────────────────────

describe("resolveConsolidacaoView — vazio e demo", () => {
  const vazio = (): Partial<ResolveConsolidacaoInput> => ({
    matriz: null,
    checklistInicial: null,
    kpis: [],
    measurements: [],
    planStatuses: [],
    atas: { assinadas: 0, previstas: 0 },
  });

  it("sem nada medido/pontuado/escrito, retorna o mock quando permitido", () => {
    const vm = resolveConsolidacaoView(baseInput({ ...vazio(), allowMock: true }));
    expect(vm).toBe(CONSOLIDACAO_MOCK);
  });

  it("cliente nunca vê o mock", () => {
    const vm = resolveConsolidacaoView(baseInput({ ...vazio(), allowMock: false }));
    expect(vm.source).toBe("real");
    expect(isEmptyConsolidacao(vm)).toBe(true);
  });

  it("só o PESTEL já basta pra não ser vazio", () => {
    const vm = resolveConsolidacaoView(baseInput({ ...vazio(), allowMock: true, pestel: pestelReport() }));
    expect(vm.source).toBe("real");
    expect(vm.pestel?.dimensoes).toHaveLength(2);
  });
});
