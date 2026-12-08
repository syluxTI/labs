import { describe, it, expect } from "vitest";
import {
  atingiuMeta,
  fmtDiaMes,
  isEmptyArquitetura,
  kpiDoKr,
  parseNumero,
  progressoPct,
  resolveArquiteturaView,
  semanaDoCiclo,
  type ArquiteturaPilarInput,
  type ResolveArquiteturaInput,
} from "@/lib/core/arquitetura-view";
import type { MatrizDecisaoRow } from "@/hooks/core/useMatrizDecisao";
import type { BlueprintReport, OKRReport } from "@/types/core/ai-reports";

// ── Fixtures ──────────────────────────────────────────────────────────

const NOW = new Date("2026-09-01T12:00:00.000Z");

const meta = (status = "draft", signed_at: string | null = null) => ({
  status,
  signed_at,
  updated_at: "2026-08-01T00:00:00.000Z",
});

const matriz = (): MatrizDecisaoRow =>
  ({
    cycle_id: "c1",
    pilar_scores: { operacao: 2.2, gestao: 2.2 },
    indice_core: 2.2,
    indice_classificacao: "instavel",
    financeiro_score: 2.4,
    filtro_financeiro_by_pilar: { gestao: true, pessoas: true, operacao: true, receita: true },
    impacto_by_pilar: {
      operacao: { total: 17, components: {} },
      gestao: { total: 15, components: {} },
      pessoas: { total: 11, components: {} },
      receita: { total: 9, components: {} },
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

const blueprintReport = (over: Partial<BlueprintReport> = {}): BlueprintReport => ({
  capa: { empresa: "Palomares", data: "02/07/2026", consultor: null, subtitulo: "Blueprint" },
  pilar: "operacao",
  proposito_no_negocio: "p",
  conexao_outros_pilares: "c",
  estrutura_funcional: { papeis: [], atividades_criticas: [] },
  processos_criticos: [
    { nome: "Triagem", descricao: "Triar em 4h", dono: "Adv. Jr." },
    { nome: "Execução", descricao: "Executar por POP", dono: "Adv. Resp." },
  ],
  indicadores_gerenciais: [],
  estado_atual: "Revisão centralizada no dono.",
  estado_alvo_fim_ciclo: "Dono fora do fluxo diário.",
  gap_analysis: [],
  diretrizes_execucao: ["Critério documentado antes de delegar."],
  ...over,
});

const fluxo: NonNullable<BlueprintReport["fluxo_estrutural"]> = {
  camadas: [
    {
      nome: "Entrada do sistema",
      nos: [
        { titulo: "Triagem de Demanda", responsavel: "Adv. Jr.", aprovador: "Líder Op.", itens: ["Canal único", "4h úteis"] },
        { titulo: "Abertura", responsavel: "Adv. Jr.", aprovador: "Adv. Resp.", itens: ["Ficha padrão"] },
      ],
    },
    {
      nome: "Execução e controle",
      nos: [{ titulo: "Revisão", responsavel: "Adv. Sênior", aprovador: null, itens: ["Checklist"] }],
    },
  ],
  etapas: ["Triagem", "Abertura", "Revisão"],
  gargalo_original: { titulo: "Revisão 100% no dono", texto: "g" },
  intervencao_core: { titulo: "Sênior assume revisão", texto: "i" },
  meta_fim_ciclo: { titulo: "Dono fora do fluxo", texto: "m" },
};

const okrReport = (): OKRReport => ({
  capa: { empresa: "Palomares", data: "02/07/2026", consultor: null, subtitulo: "OKR" },
  pilar: "operacao",
  contexto: "ctx",
  objetivo: { declaracao: "Entregar com padrão sem depender do dono", por_que_importa: "x" },
  key_results: [
    {
      numero: 1,
      declaracao: "Reduzir a taxa de retrabalho de 40% para 10%",
      baseline: "40%",
      alvo: "≤ 10%",
      prazo: "sem 12",
      como_medir: "casos reabertos",
      risco_principal: "r",
      kpi: "Taxa de retrabalho",
    },
    {
      numero: 2,
      declaracao: "Adv. Sênior assumindo revisão de forma autônoma",
      baseline: "",
      alvo: "concluído sem 10",
      prazo: "sem 10",
      como_medir: "observação",
      risco_principal: "r",
      kpi: null,
    },
  ],
  dependencias: [],
  sugestoes_checkpoint: [],
});

const pilarOperacao = (over: Partial<ArquiteturaPilarInput> = {}): ArquiteturaPilarInput => ({
  pilar: "operacao",
  blueprint: { meta: meta("signed", "2026-07-02T10:00:00.000Z"), content: { estado_atual: "x" } },
  blueprintReport: blueprintReport({ fluxo_estrutural: fluxo }),
  okr: { meta: meta("signed"), content: {} },
  okrReport: okrReport(),
  kpis: {
    meta: meta("signed"),
    content: {
      kpis: [
        { id: "k1", name: "Taxa de retrabalho", formula: "reabertos ÷ total", frequency: "semanal", owner: "Líder Op.", baseline: "40%", target: "10%", unit: "%" },
        { id: "k2", name: "Prazo de entrega", formula: "no prazo ÷ total", frequency: "semanal", owner: "Líder Op." },
      ],
    },
  },
  raci: {
    meta: meta("draft"),
    content: {
      rows: [
        { id: "r1", activity: "Triagem de demanda", assignments: { p1: "R", p2: "A", pdono: "I" } },
        { id: "r2", activity: "Entrega formal", assignments: { p1: "R", pdono: "A" } },
        { id: "r3", activity: "Decisão excepcional", assignments: { p2: "C", pdono: "A" } },
      ],
    },
  },
  plano: { meta: meta("signed") },
  ...over,
});

const baseInput = (over: Partial<ResolveArquiteturaInput> = {}): ResolveArquiteturaInput => ({
  cycle: {
    cycle_number: 1,
    pilar_principal: "operacao",
    pilar_secundario: "gestao",
    started_at: "2026-07-01T00:00:00.000Z",
    arquitetura_published_at: "2026-07-02T10:00:00.000Z",
  },
  empresa: "Palomares Advogados",
  donoNome: "Caroline Palomares",
  donoUserId: "u-dono",
  matriz: matriz(),
  pilares: [pilarOperacao()],
  measurements: [
    { pilar: "operacao", kpi_name: "Taxa de retrabalho", value: 40, target_value: 10, unit: "%", measured_at: "2026-07-10T00:00:00.000Z" },
    { pilar: "operacao", kpi_name: "Taxa de retrabalho", value: 24, target_value: 10, unit: "%", measured_at: "2026-08-20T00:00:00.000Z" },
    { pilar: "operacao", kpi_name: "Prazo de entrega", value: 74, target_value: 90, unit: "%", measured_at: "2026-08-20T00:00:00.000Z" },
  ],
  participants: [
    { id: "p1", user_id: "u1", nome: "Ana Paula Ribeiro", cargo: "Operação" },
    { id: "p2", user_id: "u2", nome: "Bruno Tavares", cargo: "Gestão" },
    { id: "pdono", user_id: "u-dono", nome: "Caroline Palomares", cargo: null },
  ],
  now: NOW,
  ...over,
});

// ── Helpers ───────────────────────────────────────────────────────────

describe("helpers", () => {
  it("parseNumero pega o primeiro número do texto", () => {
    expect(parseNumero("~40%")).toBe(40);
    expect(parseNumero("2 / 3")).toBe(2);
    expect(parseNumero("≤ 10%")).toBe(10);
    expect(parseNumero("17,8%")).toBe(17.8);
    expect(parseNumero("sem dado")).toBeNull();
    expect(parseNumero(null)).toBeNull();
  });

  it("progressoPct respeita a direção do alvo", () => {
    expect(progressoPct("40%", "10%", 24)).toBe(53);
    expect(progressoPct("62%", "90%", 74)).toBe(43);
    expect(progressoPct("0", "3", 3)).toBe(100);
    expect(progressoPct("0", "3", 5)).toBe(100);
    expect(progressoPct("10", "10", 10)).toBeNull();
    expect(progressoPct(null, "10", 5)).toBeNull();
  });

  it("atingiuMeta entende 'menor é melhor' pela baseline", () => {
    expect(atingiuMeta(40, 10, 9)).toBe(true);
    expect(atingiuMeta(40, 10, 24)).toBe(false);
    expect(atingiuMeta(62, 90, 91)).toBe(true);
    expect(atingiuMeta(null, 90, 74)).toBe(false);
    expect(atingiuMeta(null, null, 74)).toBeNull();
  });

  it("kpiDoKr prefere o vínculo explícito e cai no nome dentro do texto", () => {
    const nomes = ["Taxa de retrabalho", "Prazo de entrega"];
    expect(kpiDoKr({ kpi: "taxa de RETRABALHO", texto: "x" }, nomes)).toBe("Taxa de retrabalho");
    expect(kpiDoKr({ kpi: null, texto: "90% das entregas no prazo de entrega" }, nomes)).toBe("Prazo de entrega");
    expect(kpiDoKr({ kpi: "inexistente", texto: "nada a ver" }, nomes)).toBeNull();
  });

  it("semanaDoCiclo e fmtDiaMes são determinísticos", () => {
    expect(semanaDoCiclo("2026-07-01T00:00:00.000Z", NOW)).toBe(9);
    expect(semanaDoCiclo(null, NOW)).toBeNull();
    expect(fmtDiaMes("2026-07-02T10:00:00.000Z")).toBe("02 jul");
    expect(fmtDiaMes(null)).toBeNull();
  });
});

// ── Resolver ──────────────────────────────────────────────────────────

describe("resolveArquiteturaView — dados reais", () => {
  it("monta header, hero e pilares a partir do ciclo e da matriz", () => {
    const vm = resolveArquiteturaView(baseInput());
    expect(vm.source).toBe("real");
    expect(vm.header.chips).toEqual(["Ciclo 1 · Semana 9", "Fase 4 — Arquitetura"]);
    expect(vm.header.statusLabel).toBe("Publicada");
    expect(vm.hero.titulo).toBe("Sistema de Entrega e Gestão — Palomares Advogados");
    expect(vm.hero.pilares.map((p) => p.impactoLabel)).toEqual([
      "Score 17 · Crítico",
      "Score 15 · Alto",
    ]);
    expect(vm.hero.pilares[0].tone).toBe("red");
    expect(vm.hero.nota).toBe(
      "Validado com Caroline em 02 jul · 3 entregáveis · 16 semanas de execução",
    );
  });

  it("desenha o Blueprint em camadas quando o relatório traz o fluxo", () => {
    const vm = resolveArquiteturaView(baseInput());
    expect(vm.blueprints).toHaveLength(1);
    const bp = vm.blueprints[0];
    expect(bp.origem).toBe("report");
    expect(bp.resumo).toBe("2 camadas · 3 nós · 3 etapas sequenciais");
    expect(bp.camadas.map((c) => c.tone)).toEqual(["blue", "yellow"]);
    expect(bp.camadas[0].nos[0].quem).toBe("R: Adv. Jr. · A: Líder Op.");
    expect(bp.camadas[1].nos[0].quem).toBe("R: Adv. Sênior");
    expect(bp.gim.map((g) => g.key)).toEqual(["gargalo", "intervencao", "meta"]);
    expect(bp.gim[2].label).toBe("Meta — semana 16");
  });

  it("cai nos processos críticos quando o relatório não tem fluxo", () => {
    const vm = resolveArquiteturaView(
      baseInput({ pilares: [pilarOperacao({ blueprintReport: blueprintReport() })] }),
    );
    const bp = vm.blueprints[0];
    expect(bp.camadas).toHaveLength(1);
    expect(bp.camadas[0].nos.map((n) => n.titulo)).toEqual(["Triagem", "Execução"]);
    expect(bp.camadas[0].nos[0].quem).toBe("R: Adv. Jr.");
    expect(bp.etapas).toEqual(["Triagem", "Execução"]);
    expect(bp.gim.map((g) => g.key)).toEqual(["gargalo", "intervencao", "meta"]);
  });

  it("cai no rascunho do consultor quando não há relatório", () => {
    const vm = resolveArquiteturaView(
      baseInput({
        pilares: [
          pilarOperacao({
            blueprintReport: null,
            blueprint: {
              meta: meta("draft"),
              content: {
                processos_criticos: "Triagem\nExecução; Entrega",
                estado_atual: "Tudo no dono.",
                estado_alvo: "Sistema.",
              },
            },
          }),
        ],
      }),
    );
    const bp = vm.blueprints[0];
    expect(bp.origem).toBe("rascunho");
    expect(bp.etapas).toEqual(["Triagem", "Execução", "Entrega"]);
    expect(bp.gim.map((g) => g.key)).toEqual(["gargalo", "meta"]);
    expect(bp.statusLabel).toBe("Rascunho");
  });

  it("liga cada KR ao KPI e calcula o progresso pela última medição", () => {
    const vm = resolveArquiteturaView(baseInput());
    expect(vm.okrs).toHaveLength(1);
    const okr = vm.okrs[0];
    expect(okr.meta).toBe("OKR 1 — Operação · Pilar principal");
    expect(okr.krs[0].atualLabel).toBe("Atual: 24%");
    expect(okr.krs[0].progressoPct).toBe(53);
    expect(okr.krs[0].alvoLabel).toBe("Meta: ≤ 10% · Prazo: sem 12");
    // KR sem KPI: honesto, sem barra chutada.
    expect(okr.krs[1].atualLabel).toBe("Sem medição");
    expect(okr.krs[1].progressoPct).toBeNull();
    expect(okr.krs[1].tone).toBe("neutral");
    // Progresso do objetivo = média dos KRs medidos.
    expect(okr.progressoPct).toBe(53);
  });

  it("usa o rascunho do OKR quando o relatório não existe", () => {
    const vm = resolveArquiteturaView(
      baseInput({
        pilares: [
          pilarOperacao({
            okrReport: null,
            okr: {
              meta: meta("draft"),
              content: {
                objetivo: "Objetivo do rascunho",
                krs: [{ id: "a", text: "Reduzir taxa de retrabalho", baseline: "40%", target: "8%", deadline: "" }],
              },
            },
          }),
        ],
      }),
    );
    expect(vm.okrs[0].origem).toBe("rascunho");
    expect(vm.okrs[0].objetivo).toBe("Objetivo do rascunho");
    expect(vm.okrs[0].krs[0].progressoPct).toBe(50);
    expect(vm.okrs[0].krs[0].alvoLabel).toBe("Meta: 8%");
  });

  it("monta a tabela de KPIs com baseline/atual da ficha e das medições", () => {
    const vm = resolveArquiteturaView(baseInput());
    expect(vm.kpis.rows).toHaveLength(2);
    const [retrabalho, prazo] = vm.kpis.rows;
    expect(retrabalho.baseline).toBe("40%");
    expect(retrabalho.meta).toBe("10%");
    expect(retrabalho.atual).toBe("24%");
    expect(retrabalho.atualTone).toBe("orange");
    expect(retrabalho.frequencia).toBe("Semanal");
    expect(retrabalho.pilarTone).toBe("red");
    // Sem baseline/meta na ficha → vem da medição.
    expect(prazo.baseline).toBe("74%");
    expect(prazo.meta).toBe("90%");
    expect(prazo.atual).toBe("74%");
    expect(vm.kpis.resumo).toBe("2 indicadores · 3 medições registradas");
    expect(vm.kpis.chipLabel).toBe("Ativos desde 10 jul");
  });

  it("monta a RACI com colunas dos participantes e o alerta do dono", () => {
    const vm = resolveArquiteturaView(baseInput());
    expect(vm.raci).not.toBeNull();
    const raci = vm.raci!;
    expect(raci.colunas.map((c) => c.label)).toEqual(["Ana", "Bruno", "Caroline"]);
    expect(raci.colunas[2].isDono).toBe(true);
    expect(raci.linhas).toHaveLength(3);
    expect(raci.linhas[0].celulas).toEqual({ p1: "R", p2: "A", pdono: "I" });
    expect(raci.linhas.every((l) => l.valida)).toBe(true);
    expect(raci.alerta).toBe("Caroline como A em 2/3 atividades");
    expect(raci.alertaTone).toBe("orange");
  });

  it("sem o dono na matriz, não inventa o alerta", () => {
    const vm = resolveArquiteturaView(
      baseInput({
        donoUserId: "outro",
        participants: [{ id: "p1", user_id: "u1", nome: "Ana Paula", cargo: null }],
      }),
    );
    expect(vm.raci!.alerta).toBeNull();
    // Quem está na matriz mas saiu do engagement vira coluna "—".
    expect(vm.raci!.colunas.map((c) => c.label)).toEqual(["Ana", "—", "—"]);
  });

  it("os entregáveis (OKR+KPIs e RACI — Blueprint saiu do produto) resumem o que existe", () => {
    const vm = resolveArquiteturaView(
      baseInput({ cycle: { ...baseInput().cycle, pilar_secundario: null } }),
    );
    expect(vm.entregaveis).toHaveLength(2);
    const [okr, raci] = vm.entregaveis;
    expect(okr.statusLabel).toBe("Ativo");
    expect(okr.descricao).toContain("1 objetivo estrutural");
    expect(okr.descricao).toContain("2 resultados-chave");
    expect(okr.fatos[0]).toContain("OKR 1 (Operação)");
    expect(raci.statusLabel).toBe("Rascunho");
    expect(raci.fatos[0]).toBe("3 de 3 atividades com exatamente 1 aprovador definido");
  });

  it("a coluna do OKR na decisão cita um KR real do ciclo", () => {
    const vm = resolveArquiteturaView(baseInput());
    const okrCol = vm.decisao.colunas.find((c) => c.label.startsWith("OKR"));
    expect(okrCol).toBeDefined();
    expect(okrCol!.destaque).toContain("Reduzir a taxa de retrabalho");
  });

  it("status do header: concluída só com tudo assinado", () => {
    const tudoAssinado = pilarOperacao({ raci: { meta: meta("signed"), content: { rows: [] } } });
    const umPilar = { ...baseInput().cycle, pilar_secundario: null };
    const vm = resolveArquiteturaView(baseInput({ cycle: umPilar, pilares: [tudoAssinado] }));
    expect(vm.header.statusLabel).toBe("Concluída");
    // Segundo pilar do ciclo sem artefatos: publicada, mas não concluída.
    const doisPilares = resolveArquiteturaView(baseInput({ pilares: [tudoAssinado] }));
    expect(doisPilares.header.statusLabel).toBe("Publicada");
    // Segundo pilar sem RACI: o entregável agrega para "Em construção".
    expect(doisPilares.entregaveis[1].statusLabel).toBe("Em construção");
    const naoPublicada = resolveArquiteturaView(
      baseInput({ cycle: { ...baseInput().cycle, arquitetura_published_at: null } }),
    );
    expect(naoPublicada.header.statusLabel).toBe("Em construção");
  });
});

describe("resolveArquiteturaView — vazio", () => {
  it("sem nada desenhado, a tela é real e vazia (prévia de exemplo removida do produto)", () => {
    const vm = resolveArquiteturaView(baseInput({ pilares: [], measurements: [] }));
    expect(vm.source).toBe("real");
    expect(isEmptyArquitetura(vm)).toBe(true);
  });

  it("um pilar sem artefatos não derruba o outro", () => {
    const vm = resolveArquiteturaView(baseInput({ pilares: [pilarOperacao()] }));
    // Gestão está no ciclo mas sem nada — aparece no hero, não nos blocos.
    expect(vm.hero.pilares).toHaveLength(2);
    expect(vm.blueprints).toHaveLength(1);
    expect(vm.okrs).toHaveLength(1);
  });
});
