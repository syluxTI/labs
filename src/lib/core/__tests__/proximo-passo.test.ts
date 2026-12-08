import { describe, expect, it } from "vitest";
import {
  computeProximoPasso,
  questConsoleTarget,
  type ProximoPassoInput,
} from "../proximo-passo";
import type { PhaseQuest } from "@/hooks/core/usePhaseQuests";

const BASE: Omit<ProximoPassoInput, "fase"> = {
  cycle: {},
  artifacts: [],
  quests: {},
  toolsBase: "/core/empresas/c1/engagements/e1",
  portalBase: "/core/engagements/e1",
};

const quest = (id: string, done: boolean, displayOnly = false): PhaseQuest =>
  ({ id, label: id, route: `/${id}`, criterion: { type: "lideres" }, done, displayOnly }) as PhaseQuest;

describe("computeProximoPasso — imersão", () => {
  it("aponta a primeira quest pendente que bloqueia, com view do painel", () => {
    const passo = computeProximoPasso({
      ...BASE,
      fase: "imersao",
      quests: {
        imersao: [
          quest("termo", true),
          quest("entrevista", false),
          quest("lideres", false),
        ],
      },
    });
    expect(passo?.id).toBe("imersao_entrevista");
    expect(passo?.target).toEqual({ fase: "imersao", view: "interview" });
    expect(passo?.bloqueia).toBe(true);
  });

  it("pula quests displayOnly e cai no portal quando não há superfície (termo)", () => {
    const passo = computeProximoPasso({
      ...BASE,
      fase: "imersao",
      quests: {
        imersao: [quest("entrevista_lideres", false, true), quest("termo", false)],
      },
    });
    expect(passo?.id).toBe("imersao_termo");
    expect(passo?.target).toBeUndefined();
    expect(passo?.href).toBe("/core/engagements/e1/termo");
  });

  it("tudo feito → null", () => {
    expect(
      computeProximoPasso({
        ...BASE,
        fase: "imersao",
        quests: { imersao: [quest("termo", true), quest("entrevista", true)] },
      }),
    ).toBeNull();
  });
});

describe("computeProximoPasso — diagnóstico", () => {
  it("sem relatório → gerar; com relatório → validar o estrutural", () => {
    expect(computeProximoPasso({ ...BASE, fase: "diagnostico" })?.id).toBe(
      "diag_gerar_relatorio",
    );
    const passo = computeProximoPasso({
      ...BASE,
      fase: "diagnostico",
      artifacts: [
        { artifact_type: "diagnostico_estrutural_report", status: "approved" },
        { artifact_type: "diagnostico_estrutural", status: "approved" },
      ],
    });
    expect(passo?.id).toBe("diag_validar_estrutural");
    expect(passo?.target).toEqual({ fase: "diagnostico", tab: "estrutural" });
  });
});

describe("computeProximoPasso — priorização", () => {
  const comReport = [
    { artifact_type: "mapa_decisao_report", status: "approved" },
  ];

  it("cadeia: gerar relatório → finalizar matriz → assinar mapa → publicar (lembrete)", () => {
    expect(computeProximoPasso({ ...BASE, fase: "priorizacao" })?.id).toBe(
      "prio_gerar_relatorio",
    );

    const matrizPendente = computeProximoPasso({
      ...BASE,
      fase: "priorizacao",
      artifacts: [...comReport, { artifact_type: "matriz_priorizacao", status: "draft" }],
    });
    expect(matrizPendente?.id).toBe("prio_finalizar_matriz");
    expect(matrizPendente?.target?.subTab).toBe("matriz");

    const mapaPendente = computeProximoPasso({
      ...BASE,
      fase: "priorizacao",
      artifacts: [
        ...comReport,
        { artifact_type: "matriz_priorizacao", status: "signed" },
        { artifact_type: "mapa_decisao", status: "approved" },
      ],
    });
    expect(mapaPendente?.id).toBe("prio_assinar_mapa");
    expect(mapaPendente?.target?.subTab).toBe("decisao");
    expect(mapaPendente?.bloqueia).toBe(true);

    const publicar = computeProximoPasso({
      ...BASE,
      fase: "priorizacao",
      artifacts: [
        ...comReport,
        { artifact_type: "matriz_priorizacao", status: "signed" },
        { artifact_type: "mapa_decisao", status: "signed" },
      ],
    });
    expect(publicar?.id).toBe("prio_publicar");
    expect(publicar?.bloqueia).toBe(false);

    expect(
      computeProximoPasso({
        ...BASE,
        fase: "priorizacao",
        cycle: { priorizacao_published_at: "2026-09-08" },
        artifacts: [
          ...comReport,
          { artifact_type: "matriz_priorizacao", status: "signed" },
          { artifact_type: "mapa_decisao", status: "signed" },
        ],
      }),
    ).toBeNull();
  });
});

describe("computeProximoPasso — arquitetura", () => {
  const cycle = { pilar_principal: "operacao" };

  it("cadeia: gerar OKR → gerar Plano → aprovar Plano, sempre no pilar principal", () => {
    const okr = computeProximoPasso({ ...BASE, fase: "arquitetura", cycle });
    expect(okr?.id).toBe("arq_gerar_okr");
    expect(okr?.target).toEqual({
      fase: "arquitetura",
      tab: "editor",
      pilar: "operacao",
      subTab: "okr",
    });

    const plano = computeProximoPasso({
      ...BASE,
      fase: "arquitetura",
      cycle,
      artifacts: [
        { artifact_type: "okr_report", pilar: "operacao", status: "approved" },
      ],
    });
    expect(plano?.id).toBe("arq_gerar_plano");

    const aprovar = computeProximoPasso({
      ...BASE,
      fase: "arquitetura",
      cycle,
      artifacts: [
        { artifact_type: "okr_report", pilar: "operacao", status: "approved" },
        {
          artifact_type: "plano_16_semanas_report",
          pilar: "operacao",
          status: "approved",
        },
        { artifact_type: "plano_16_semanas", pilar: "operacao", status: "approved" },
      ],
    });
    expect(aprovar?.id).toBe("arq_aprovar_plano");
    expect(aprovar?.target?.subTab).toBe("plano");
  });

  it("relatório de OUTRO pilar não satisfaz o principal", () => {
    const passo = computeProximoPasso({
      ...BASE,
      fase: "arquitetura",
      cycle,
      artifacts: [
        { artifact_type: "okr_report", pilar: "receita", status: "approved" },
      ],
    });
    expect(passo?.id).toBe("arq_gerar_okr");
  });

  it("plano assinado em qualquer pilar fecha o gate → sobra o lembrete de publicar", () => {
    const passo = computeProximoPasso({
      ...BASE,
      fase: "arquitetura",
      cycle,
      artifacts: [
        { artifact_type: "okr_report", pilar: "operacao", status: "approved" },
        {
          artifact_type: "plano_16_semanas_report",
          pilar: "operacao",
          status: "approved",
        },
        { artifact_type: "plano_16_semanas", pilar: "receita", status: "signed" },
      ],
    });
    expect(passo?.id).toBe("arq_publicar");
    expect(passo?.bloqueia).toBe(false);
  });
});

describe("computeProximoPasso — execução (com o Controle) e consolidação", () => {
  it("ata em rascunho vem primeiro, como lembrete com href de ferramenta", () => {
    const passo = computeProximoPasso({
      ...BASE,
      fase: "execucao_guiada",
      artifacts: [{ id: "a1", artifact_type: "ata_quinzenal", status: "draft" }],
    });
    expect(passo?.id).toBe("exec_revisar_ata");
    expect(passo?.href).toBe("/core/empresas/c1/engagements/e1/atas/a1");
    expect(passo?.bloqueia).toBe(false);
  });

  it("Relatório de Evolução mensal vira lembrete (não bloqueia) na aba Controle", () => {
    const gerar = computeProximoPasso({ ...BASE, fase: "execucao_guiada" });
    expect(gerar?.id).toBe("exec_gerar_relatorio_evolucao");
    expect(gerar?.target).toEqual({ fase: "execucao_guiada", tab: "controle" });
    expect(gerar?.bloqueia).toBe(false);

    const aprovar = computeProximoPasso({
      ...BASE,
      fase: "execucao_guiada",
      artifacts: [{ artifact_type: "relatorio_evolucao_report", status: "approved" }],
    });
    expect(aprovar?.id).toBe("exec_aprovar_relatorio_evolucao");
    expect(aprovar?.bloqueia).toBe(false);
  });

  it("o gate da Execução é a conclusão do consultor, não o relatório aprovado", () => {
    const relatorioAssinado = [
      { artifact_type: "relatorio_evolucao_report", status: "signed" },
    ];
    const concluir = computeProximoPasso({
      ...BASE,
      fase: "execucao_guiada",
      artifacts: relatorioAssinado,
    });
    expect(concluir?.id).toBe("exec_concluir");
    expect(concluir?.bloqueia).toBe(true);
    expect(concluir?.target).toEqual({ fase: "execucao_guiada", tab: "controle" });

    expect(
      computeProximoPasso({
        ...BASE,
        fase: "execucao_guiada",
        cycle: { execucao_concluida_at: "2026-10-09T12:00:00Z" },
        artifacts: relatorioAssinado,
      }),
    ).toBeNull();
  });

  it("checkpoint antigo assinado não conta mais", () => {
    expect(
      computeProximoPasso({
        ...BASE,
        fase: "execucao_guiada",
        artifacts: [{ artifact_type: "checkpoint_mes3", status: "signed" }],
      })?.id,
    ).toBe("exec_gerar_relatorio_evolucao");
  });

  it("consolidação: gerar → aprovar → null", () => {
    expect(computeProximoPasso({ ...BASE, fase: "consolidacao" })?.id).toBe(
      "consolidacao_gerar_relatorio",
    );
    expect(
      computeProximoPasso({
        ...BASE,
        fase: "consolidacao",
        artifacts: [{ artifact_type: "relatorio_final_report", status: "approved" }],
      })?.id,
    ).toBe("consolidacao_aprovar_relatorio");
    expect(
      computeProximoPasso({
        ...BASE,
        fase: "consolidacao",
        artifacts: [{ artifact_type: "relatorio_final_report", status: "signed" }],
      }),
    ).toBeNull();
  });
});

describe("questConsoleTarget", () => {
  it("mapeia quests com superfície no console e devolve null para as demais", () => {
    expect(questConsoleTarget("imersao", "entrevista")).toEqual({
      fase: "imersao",
      view: "interview",
    });
    expect(questConsoleTarget("imersao", "termo")).toBeNull();
    expect(questConsoleTarget("diagnostico", "diagnostico_estrutural")).toEqual({
      fase: "diagnostico",
      tab: "estrutural",
    });
    expect(questConsoleTarget("priorizacao", "mapa_decisao")?.subTab).toBe(
      "decisao",
    );
    expect(questConsoleTarget("arquitetura", "plano_16_semanas")?.subTab).toBe(
      "plano",
    );
    expect(questConsoleTarget("execucao_guiada", "execucao_concluida")).toEqual({
      fase: "execucao_guiada",
      tab: "controle",
    });
    expect(questConsoleTarget("execucao_guiada", "quest_desconhecida")).toBeNull();
  });
});
