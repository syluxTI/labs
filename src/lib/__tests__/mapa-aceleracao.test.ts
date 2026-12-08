import { describe, expect, it } from "vitest";
import {
  TOTAL_PERGUNTAS,
  agruparRespostas,
  filtrarLeads,
  nomeDoPilar,
  normalizarLead,
  resultadoMaisRecente,
  resumirLeads,
  type LeadMapaRow,
  type MiniQuizResultado,
} from "@/lib/mapa-aceleracao";

function row(over: Partial<LeadMapaRow> = {}): LeadMapaRow {
  return {
    id: "lead-1",
    created_at: "2026-09-01T10:00:00Z",
    email: "ana@empresa.com",
    full_name: "Ana",
    telefone: null,
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_content: null,
    mini_quiz_profile: null,
    mini_quiz_progress: null,
    mini_quiz_submissions: [],
    ...over,
  };
}

const resultado = (over: Partial<MiniQuizResultado> = {}): MiniQuizResultado => ({
  id: "sub-1",
  created_at: "2026-09-02T10:00:00Z",
  score_geral: 3.2,
  estagio_geral: "Estruturação",
  gargalo_principal: "Vendas",
  ...over,
});

describe("resultadoMaisRecente", () => {
  it("escolhe o resultado mais novo quando o lead refez o quiz", () => {
    const r = resultadoMaisRecente([
      resultado({ id: "velho", created_at: "2026-09-02T10:00:00Z" }),
      resultado({ id: "novo", created_at: "2026-09-05T10:00:00Z" }),
    ]);
    expect(r?.id).toBe("novo");
  });

  it("sem resultados devolve null", () => {
    expect(resultadoMaisRecente([])).toBeNull();
    expect(resultadoMaisRecente(null)).toBeNull();
  });
});

describe("normalizarLead", () => {
  it("lead com resultado é concluído e traz empresa do perfil (relação 1:1 como objeto)", () => {
    const lead = normalizarLead(
      row({
        mini_quiz_profile: { lead_id: "lead-1", empresa: "Empresa A", segmento: "Varejo" },
        mini_quiz_progress: { phase: "results", updated_at: "2026-09-02T10:00:00Z", completed_at: "2026-09-02T10:00:00Z" },
        mini_quiz_submissions: [resultado()],
      }),
    );
    expect(lead.situacao).toBe("concluido");
    expect(lead.empresa).toBe("Empresa A");
    expect(lead.resultado?.score_geral).toBe(3.2);
    expect(lead.ultimaAtividade).toBe("2026-09-02T10:00:00Z");
  });

  it("lead sem resultado é incompleto e guarda a etapa onde parou (relação 1:1 como array)", () => {
    const lead = normalizarLead(
      row({
        full_name: null,
        mini_quiz_progress: [{ phase: "questions", updated_at: "2026-09-03T08:00:00Z", completed_at: null }],
      }),
    );
    expect(lead.situacao).toBe("incompleto");
    expect(lead.etapa).toBe("questions");
    // Sem nome, cai no e-mail.
    expect(lead.nome).toBe("ana@empresa.com");
    expect(lead.ultimaAtividade).toBe("2026-09-03T08:00:00Z");
  });
});

describe("filtrarLeads e resumirLeads", () => {
  const leads = [
    normalizarLead(
      row({
        id: "a",
        full_name: "Ana",
        mini_quiz_profile: { lead_id: "a", empresa: "Padaria Sol" },
        mini_quiz_submissions: [resultado({ score_geral: 3 })],
      }),
    ),
    normalizarLead(row({ id: "b", full_name: "Bruno", email: "bruno@x.com" })),
    normalizarLead(
      row({ id: "c", full_name: "Carla", email: "carla@x.com", mini_quiz_submissions: [resultado({ score_geral: 4 })] }),
    ),
  ];

  it("busca por nome, e-mail ou empresa, sem diferenciar maiúsculas", () => {
    expect(filtrarLeads(leads, "padaria", "todos").map((l) => l.id)).toEqual(["a"]);
    expect(filtrarLeads(leads, "BRUNO@", "todos").map((l) => l.id)).toEqual(["b"]);
  });

  it("filtra por situação", () => {
    expect(filtrarLeads(leads, "", "concluido").map((l) => l.id)).toEqual(["a", "c"]);
    expect(filtrarLeads(leads, "", "incompleto").map((l) => l.id)).toEqual(["b"]);
  });

  it("resume totais e o score médio só de quem concluiu", () => {
    expect(resumirLeads(leads)).toEqual({ total: 3, concluidos: 2, incompletos: 1, scoreMedio: 3.5 });
    expect(resumirLeads([]).scoreMedio).toBeNull();
  });
});

describe("agruparRespostas", () => {
  it("cobre as 50 perguntas na ordem do quiz e marca as não respondidas", () => {
    const { pilares, foraDoQuiz } = agruparRespostas({ "mq-vend-1": 4, "mq-vend-2": 2 });
    expect(pilares.reduce((n, p) => n + p.perguntas.length, 0)).toBe(TOTAL_PERGUNTAS);
    expect(TOTAL_PERGUNTAS).toBe(50);

    const vendas = pilares[0];
    expect(vendas.pilar).toBe("Vendas");
    expect(vendas.perguntas[0]).toMatchObject({ id: "mq-vend-1", nota: 4 });
    expect(vendas.perguntas[2].nota).toBeNull();
    expect(vendas.respondidas).toBe(2);
    expect(vendas.media).toBe(3);
    expect(pilares[1].media).toBeNull();
    expect(foraDoQuiz).toEqual([]);
  });

  it("não perde respostas de perguntas que saíram do quiz", () => {
    const { foraDoQuiz } = agruparRespostas({ "mq-antiga-9": 5 });
    expect(foraDoQuiz).toEqual([{ id: "mq-antiga-9", nota: 5 }]);
  });

  it("aceita respostas vazias ou inválidas", () => {
    expect(agruparRespostas(null).pilares.every((p) => p.respondidas === 0)).toBe(true);
  });
});

describe("nomeDoPilar", () => {
  it("traduz o id gravado em scores", () => {
    expect(nomeDoPilar("pessoas")).toBe("Gestão de Pessoas");
    expect(nomeDoPilar("desconhecido")).toBe("desconhecido");
  });
});
