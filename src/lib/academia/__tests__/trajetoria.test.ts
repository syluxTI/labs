import { describe, it, expect } from "vitest";
import {
  alunoInativo,
  categoriaEvento,
  eventoConhecido,
  EVENTOS_CONHECIDOS,
  percentualTrilha,
  rotuloEtapa,
  rotuloEvento,
  tempoRelativo,
} from "@/lib/academia/trajetoria";

const AGORA = new Date("2026-08-12T12:00:00Z");

describe("rotuloEvento", () => {
  it("traduz todos os eventos que o banco escreve", () => {
    for (const e of EVENTOS_CONHECIDOS) {
      expect(rotuloEvento(e)).not.toBe(e);
      expect(rotuloEvento(e).length).toBeGreaterThan(0);
    }
  });

  // Um evento novo (de um bloco futuro) não pode sumir da trajetória sem
  // ninguém notar — é o oposto do que a tela existe para fazer.
  it("evento desconhecido aparece legível em vez de sumir", () => {
    expect(rotuloEvento("reuniao_agendada")).toBe("reuniao agendada");
    expect(eventoConhecido("reuniao_agendada")).toBe(false);
  });
});

describe("categoriaEvento", () => {
  it("separa jornada, conteúdo e avaliação", () => {
    expect(categoriaEvento("diagnostico_concluido")).toBe("jornada");
    expect(categoriaEvento("aula_concluida")).toBe("conteudo");
    expect(categoriaEvento("tentativa_submetida")).toBe("avaliacao");
  });

  // A troca de etapa pelo admin é a única forma de a jornada andar para trás,
  // e a primeira coisa a procurar quando o aluno reclama de perder acesso.
  it("marca a ação do admin como alerta", () => {
    expect(categoriaEvento("etapa_alterada_pelo_admin")).toBe("alerta");
  });

  it("desconhecido cai em jornada", () => {
    expect(categoriaEvento("qualquer_coisa")).toBe("jornada");
  });
});

describe("rotuloEtapa", () => {
  it("traduz as etapas da jornada", () => {
    expect(rotuloEtapa("boas_vindas")).toBe("Boas-vindas");
    expect(rotuloEtapa("trilha")).toBe("Trilha");
  });

  it("passa adiante o que não conhece", () => {
    expect(rotuloEtapa("etapa_nova")).toBe("etapa_nova");
  });
});

describe("percentualTrilha", () => {
  it("calcula e arredonda", () => {
    expect(percentualTrilha(1, 2)).toBe(50);
    expect(percentualTrilha(1, 3)).toBe(33);
    expect(percentualTrilha(2, 2)).toBe(100);
  });

  // Antes de existir aula publicada o total é 0, e a divisão renderizaria
  // "NaN%" na tela.
  it("total zero não vira NaN", () => {
    expect(percentualTrilha(0, 0)).toBe(0);
    expect(percentualTrilha(3, 0)).toBe(0);
  });

  // Aula despublicada depois de concluída faz o numerador passar do
  // denominador; 120% seria pior que 100%.
  it("nunca passa de 100", () => {
    expect(percentualTrilha(5, 4)).toBe(100);
  });
});

describe("tempoRelativo", () => {
  const t = (iso: string) => tempoRelativo(iso, AGORA);

  it("cobre a escala de minutos a meses", () => {
    expect(t("2026-08-12T11:59:40Z")).toBe("agora");
    expect(t("2026-08-12T11:30:00Z")).toBe("há 30 min");
    expect(t("2026-08-12T09:00:00Z")).toBe("há 3h");
    expect(t("2026-08-11T12:00:00Z")).toBe("ontem");
    expect(t("2026-08-07T12:00:00Z")).toBe("há 5 dias");
    expect(t("2026-07-01T12:00:00Z")).toBe("há 1 mês");
    expect(t("2026-04-01T12:00:00Z")).toBe("há 4 meses");
  });

  it("aguenta nulo e data inválida", () => {
    expect(tempoRelativo(null, AGORA)).toBe("sem atividade");
    expect(tempoRelativo("não é data", AGORA)).toBe("sem atividade");
  });
});

describe("alunoInativo", () => {
  it("quem nunca fez nada conta como inativo", () => {
    expect(alunoInativo(null, AGORA)).toBe(true);
  });

  it("corta em 14 dias", () => {
    expect(alunoInativo("2026-08-01T12:00:00Z", AGORA)).toBe(false); // 11 dias
    expect(alunoInativo("2026-07-20T12:00:00Z", AGORA)).toBe(true); // 23 dias
  });
});
