import { describe, it, expect } from "vitest";
import {
  isDocumentoVazio,
  resolveDiagnosticoDocumento,
  type ResolveDiagnosticoDocumentoInput,
} from "@/lib/core/diagnostico-documento";
import type {
  MatrizDecisaoRow,
  SubcriterioScoreRow,
} from "@/hooks/core/useMatrizDecisao";
import type { MatrizJustificativa } from "@/lib/core/matriz-justificativa";

// ── Fixtures ──────────────────────────────────────────────────────────

const matriz = (over: Partial<MatrizDecisaoRow> = {}): MatrizDecisaoRow =>
  ({
    cycle_id: "c1",
    pilar_scores: { operacao: 2.4, pessoas: 2.2, gestao: 2.3, receita: null, financeiro: 2.2 },
    indice_core: 2.3,
    indice_classificacao: "instavel",
    financeiro_score: 2.2,
    filtro_financeiro_by_pilar: {
      operacao: true,
      pessoas: true,
      gestao: true,
      receita: false,
    },
    impacto_by_pilar: {
      operacao: {
        total: 15,
        components: {
          impacto_receita: 3,
          impacto_entrega: 5,
          dependencia_dono: 3,
          efeito_dominio: 4,
        },
      },
      pessoas: {
        total: 16,
        components: {
          impacto_receita: 4,
          impacto_entrega: 4,
          dependencia_dono: 4,
          efeito_dominio: 4,
        },
      },
      gestao: { total: 14, components: {} },
      receita: null,
    },
    viabilidade: {
      total: 18,
      classification: "viavel",
      components: { clareza: 4, acesso: 4, decisao: 3, execucao: 3, aderencia: 4 },
    },
    sustentacao: {
      total: 46,
      classification: "funcional",
      centralizacao: 19,
      responsabilidade: 15,
      capacidade_crescimento: 12,
    },
    travado: false,
    corte: "1pilar-3krs",
    pilar_principal: "pessoas",
    pilar_secundario: null,
    desempate_por_efeito_dominio: false,
    warnings: ["Receita pausado: Índice CORE = média de Operação + Pessoas + Gestão (÷3)"],
    computed_at: "2026-07-20T10:00:00.000Z",
    computed_by_model: "claude-sonnet-4-6",
    ...over,
  }) as MatrizDecisaoRow;

let seq = 0;
const score = (
  over: Partial<SubcriterioScoreRow> = {},
): SubcriterioScoreRow =>
  ({
    id: `s${++seq}`,
    cycle_id: "c1",
    pilar: "operacao",
    subcriterio: "padronizacao",
    respondent_kind: "dono",
    respondent_id: null,
    nota: 3,
    rationale: null,
    confidence: "high",
    scored_at: "2026-07-20T10:00:00.000Z",
    scored_by_model: null,
    ...over,
  }) as SubcriterioScoreRow;

const resolve = (over: Partial<ResolveDiagnosticoDocumentoInput> = {}) =>
  resolveDiagnosticoDocumento({
    matriz: null,
    scores: [],
    coerencia: [],
    validacao: [],
    justificativa: null,
    ...over,
  });

// ── §A1-A3 ────────────────────────────────────────────────────────────

describe("resolveDiagnosticoDocumento — cálculo", () => {
  it("lê o Índice CORE e preserva os warnings gravados", () => {
    const vm = resolve({ matriz: matriz() });
    expect(vm.indice).toMatchObject({
      valor: 2.3,
      // Rótulo, não o enum gravado: tela e PDF têm que dizer a mesma palavra.
      // O banco guarda "instavel"; os dois mostram "Instável".
      classificacao: "Instável",
      financeiroScore: 2.2,
    });
    // O aviso do divisor sai do banco, não de texto montado aqui.
    expect(vm.indice?.warnings[0]).toContain("Receita pausado");
  });

  it("mapeia viabilidade e sustentação com os componentes", () => {
    const vm = resolve({ matriz: matriz() });
    expect(vm.viabilidade?.score).toMatchObject({
      total: 18,
      min: 5,
      max: 25,
      label: "Viável",
    });
    expect(vm.viabilidade?.componentes.map((c) => [c.label, c.value])).toEqual([
      ["Clareza", 4],
      ["Acesso", 4],
      ["Decisão", 3],
      ["Execução", 3],
      ["Aderência", 4],
    ]);
    expect(vm.sustentacao?.score.total).toBe(46);
    expect(vm.sustentacao?.blocos.map((b) => b.value)).toEqual([19, 15, 12]);
    expect(vm.sustentacao?.travado).toBe(false);
  });

  it("aceita numeric vindo como string do Postgres", () => {
    // `indice_core` sai como "2.30" numa consulta crua; se o resolver exigisse
    // typeof number, a seção do Índice sumiria do PDF sem erro.
    const vm = resolve({
      matriz: matriz({
        indice_core: "2.30" as unknown as number,
        financeiro_score: "2.20" as unknown as number,
      }),
    });
    expect(vm.indice?.valor).toBe(2.3);
    expect(vm.indice?.financeiroScore).toBe(2.2);
  });

  it("aguenta linha antiga sem components na viabilidade", () => {
    const vm = resolve({
      matriz: matriz({
        viabilidade: { total: 18, classification: "viavel" },
      } as Partial<MatrizDecisaoRow>),
    });
    expect(vm.viabilidade?.score.total).toBe(18);
    expect(vm.viabilidade?.componentes).toEqual([]);
  });

  it("marca a trava quando sustentação <= 25", () => {
    const vm = resolve({
      matriz: matriz({
        sustentacao: {
          total: 22,
          classification: "critica",
          centralizacao: 8,
          responsabilidade: 7,
          capacidade_crescimento: 7,
        },
      } as Partial<MatrizDecisaoRow>),
    });
    expect(vm.sustentacao?.travado).toBe(true);
  });

  it("resolve o papel de cada pilar a partir da decisão", () => {
    const vm = resolve({ matriz: matriz() });
    const papeis = Object.fromEntries(vm.impactos.map((i) => [i.pilar, i.papel]));
    expect(papeis.pessoas).toBe("principal");
    expect(papeis.operacao).toBe("excluido");
    expect(papeis.gestao).toBe("excluido");
    // Receita tem impacto null e não tem justificativa → nem entra.
    expect(papeis.receita).toBeUndefined();
  });

  it("traduz o corte para rótulo legível", () => {
    const vm = resolve({ matriz: matriz() });
    expect(vm.decisao).toMatchObject({
      principal: "Pessoas",
      secundario: null,
      corte: "1 pilar · 3 KRs",
    });
  });
});

// ── §A1 por subcritério + §B4 ─────────────────────────────────────────

describe("resolveDiagnosticoDocumento — evidência por subcritério", () => {
  it("conta os respondentes e reaplica a regra de confiança", () => {
    const vm = resolve({
      matriz: matriz(),
      scores: [
        score({ nota: 2, respondent_kind: "dono" }),
        score({ nota: 4, respondent_kind: "leader" }),
      ],
    });
    const sub = vm.pilarScores
      .find((p) => p.pilar === "operacao")
      ?.subcriterios.find((s) => s.subcriterio === "padronizacao");
    expect(sub?.respondentes).toEqual({ dono: 1, leader: 1, document: 0 });
    expect(sub?.nota).toBe(3); // média dono+líder, peso igual (§B4)
    expect(sub?.dadoMandou).toBe(false);
  });

  it("marca §B4 quando o documento sobrescreve dono e líder", () => {
    const vm = resolve({
      matriz: matriz(),
      scores: [
        score({ nota: 5, respondent_kind: "dono" }),
        score({ nota: 2, respondent_kind: "document" }),
      ],
    });
    const sub = vm.pilarScores
      .find((p) => p.pilar === "operacao")
      ?.subcriterios.find((s) => s.subcriterio === "padronizacao");
    expect(sub?.dadoMandou).toBe(true);
    expect(sub?.nota).toBe(2); // o dado manda: a nota do dono é ignorada
  });

  it("lista os overrides ordenados pela maior divergência", () => {
    const vm = resolve({
      matriz: matriz(),
      scores: [
        // padronizacao: dono 5 vs doc 2 → delta 3
        score({ subcriterio: "padronizacao", nota: 5, respondent_kind: "dono" }),
        score({ subcriterio: "padronizacao", nota: 2, respondent_kind: "document" }),
        // eficiencia: dono 3 vs doc 4 → delta 1
        score({ subcriterio: "eficiencia", nota: 3, respondent_kind: "dono" }),
        score({ subcriterio: "eficiencia", nota: 4, respondent_kind: "document" }),
      ],
    });
    const ov = vm.contradicoes?.overrides ?? [];
    expect(ov).toHaveLength(2);
    expect(ov[0].delta).toBe(3);
    expect(ov[0].notaDocumento).toBe(2);
    expect(ov[0].notaNarrativa).toBe(5);
    expect(ov[1].delta).toBe(1);
  });

  it("não inventa override quando só existe uma das pontas", () => {
    const vm = resolve({
      matriz: matriz(),
      scores: [score({ nota: 3, respondent_kind: "document" })],
    });
    expect(vm.contradicoes?.overrides).toEqual([]);
  });

  it("não deixa nota fora do mapa canônico cair calada", () => {
    // O seed local traz `gestao/rituais_de_gestao`, que não existe no mapa da
    // metodologia. Ela não entra no cálculo — mas some do documento seria pior:
    // a cobertura passaria a mentir. Tem que sair contada.
    const vm = resolve({
      matriz: matriz(),
      scores: [
        score({ pilar: "gestao", subcriterio: "rituais_de_gestao" as never }),
        score({ pilar: "gestao", subcriterio: "rituais_de_gestao" as never }),
        score({ pilar: "gestao", subcriterio: "kpis", nota: 3 }),
      ],
    });
    expect(vm.contradicoes?.foraDoMapa).toEqual([
      { pilar: "gestao", subcriterio: "rituais_de_gestao", notas: 2 },
    ]);
    // A canônica entra normalmente.
    const gestao = vm.pilarScores.find((p) => p.pilar === "gestao");
    expect(gestao?.subcriterios.map((s) => s.subcriterio)).toEqual(["kpis"]);
    // E a cobertura conta só a que entrou.
    expect(vm.contradicoes?.confianca?.total).toBe(1);
  });

  it("foraDoMapa fica vazio quando tudo é canônico", () => {
    const vm = resolve({
      matriz: matriz(),
      scores: [score({ pilar: "operacao", subcriterio: "padronizacao" })],
    });
    expect(vm.contradicoes?.foraDoMapa).toEqual([]);
  });

  it("tabula a cobertura de confiança e lista os baixos com motivo", () => {
    const vm = resolve({
      matriz: matriz(),
      // Financeiro sem documento → §B5 força confiança baixa.
      scores: [score({ pilar: "financeiro", subcriterio: "margem", nota: 3 })],
    });
    expect(vm.contradicoes?.confianca).toMatchObject({ low: 1, total: 1 });
    expect(vm.contradicoes?.confianca?.baixos[0].reason).toBeTruthy();
  });
});

// ── Contradições ──────────────────────────────────────────────────────

describe("resolveDiagnosticoDocumento — contradições", () => {
  it("passa as linhas de coerência e validação sem alterar", () => {
    const vm = resolve({
      matriz: matriz(),
      coerencia: [
        {
          area: "Operação",
          dono_disse: "Processo roda",
          dados_mostram: "Sem POP escrito",
          coerencia: "divergente",
          risco: "Entrega depende de memória",
        },
      ],
      validacao: [
        {
          area: "Operação",
          dono: "Time autônomo",
          lider: "Depende do dono",
          dados: "Retrabalho 40%",
          realidade: "Dono no fluxo",
          classificacao: "problema_real",
        },
      ],
    });
    expect(vm.contradicoes?.coerencia[0].coerencia).toBe("divergente");
    expect(vm.contradicoes?.validacao[0].classificacao).toBe("problema_real");
    // Por área, sem nome de líder: o campo é a fala, não a pessoa.
    expect(vm.contradicoes?.validacao[0].area).toBe("Operação");
  });

  it("carrega a síntese da justificativa quando existe", () => {
    const just: MatrizJustificativa = {
      geradoEm: "2026-07-28T12:00:00.000Z",
      modelo: "claude-sonnet-4-6",
      matrizComputedAt: "2026-07-20T10:00:00.000Z",
      porPilar: {
        pessoas: {
          pilar: "pessoas",
          papel: "principal",
          titulo: "Por que Pessoas é o pilar principal",
          texto: "Maior impacto (16/20).",
          candidatoProximoCiclo: false,
        },
      },
      sintese: {
        dadosRevelam: "a",
        coreVaiAtacar: "b",
        mudaComoConsequencia: "c",
      },
    };
    const vm = resolve({ matriz: matriz(), justificativa: just });
    expect(vm.sintese?.dadosRevelam).toBe("a");
    const pessoas = vm.impactos.find((i) => i.pilar === "pessoas");
    expect(pessoas?.justificativa?.texto).toBe("Maior impacto (16/20).");
    expect(vm.meta.justificativaGeradaEm).toBe("2026-07-28T12:00:00.000Z");
  });
});

// ── Vazio ─────────────────────────────────────────────────────────────

describe("isDocumentoVazio", () => {
  it("é vazio sem matriz, sem nota e sem contradição", () => {
    expect(isDocumentoVazio(resolve())).toBe(true);
  });

  it("deixa de ser vazio com a matriz calculada", () => {
    expect(isDocumentoVazio(resolve({ matriz: matriz() }))).toBe(false);
  });

  it("seções sem dado viram null em vez de objeto vazio", () => {
    const vm = resolve();
    expect(vm.indice).toBeNull();
    expect(vm.filtroFinanceiro).toBeNull();
    expect(vm.viabilidade).toBeNull();
    expect(vm.sustentacao).toBeNull();
    expect(vm.decisao).toBeNull();
    expect(vm.contradicoes).toBeNull();
    expect(vm.impactos).toEqual([]);
  });
});
