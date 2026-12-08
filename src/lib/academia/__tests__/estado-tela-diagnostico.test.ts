import { describe, expect, it } from "vitest";
import { estadoDoRelatorio, estadoTelaDiagnostico } from "@/lib/academia/estado-tela-diagnostico";

const base = {
  carregando: false,
  matricula: { etapa: "diagnostico" },
  blocosPublicados: 5,
  sessao: { status: "em_andamento" },
  iniciando: false,
};

describe("estadoTelaDiagnostico", () => {
  it("com sessão em andamento, responde", () => {
    expect(estadoTelaDiagnostico(base)).toBe("respondendo");
  });

  it("com sessão concluída, mostra o resultado", () => {
    expect(estadoTelaDiagnostico({ ...base, sessao: { status: "concluido" } })).toBe("concluido");
  });

  /**
   * A REGRESSÃO. Quem é do time abre a tela para conferir e não tem matrícula;
   * o guard antigo (`matricula && etapa === 'boas_vindas'`) passava batido e o
   * questionário aparecia. Cada resposta ia para uma RPC que respondia
   * "Nenhum diagnóstico em andamento" — e o aluno só descobria ao concluir,
   * com tudo perdido.
   */
  it("sem matrícula NÃO responde, mesmo com tudo o mais no lugar", () => {
    expect(estadoTelaDiagnostico({ ...base, matricula: null })).toBe("sem_matricula");
    expect(estadoTelaDiagnostico({ ...base, matricula: undefined })).toBe("sem_matricula");
  });

  it("sem matrícula vence até uma sessão que viesse por engano", () => {
    expect(
      estadoTelaDiagnostico({ ...base, matricula: null, sessao: { status: "em_andamento" } }),
    ).toBe("sem_matricula");
  });

  it("nas boas-vindas, manda voltar", () => {
    expect(estadoTelaDiagnostico({ ...base, matricula: { etapa: "boas_vindas" }, sessao: null })).toBe(
      "aguardando_boas_vindas",
    );
  });

  it("sem bloco publicado, não há o que responder", () => {
    expect(estadoTelaDiagnostico({ ...base, blocosPublicados: 0, sessao: null })).toBe(
      "sem_conteudo",
    );
  });

  // O caso que fechou o buraco: tudo certo, mas a sessão ainda não existe.
  // Antes isso caía no questionário; agora espera.
  it("sem sessão ainda, espera em vez de deixar responder", () => {
    expect(estadoTelaDiagnostico({ ...base, sessao: null })).toBe("abrindo_sessao");
    expect(estadoTelaDiagnostico({ ...base, sessao: undefined, iniciando: true })).toBe(
      "abrindo_sessao",
    );
  });

  it("carregando vence tudo", () => {
    expect(
      estadoTelaDiagnostico({ ...base, carregando: true, matricula: null, blocosPublicados: 0 }),
    ).toBe("carregando");
  });
});

describe("estadoDoRelatorio", () => {
  it("enquanto carrega, não decide nada", () => {
    expect(estadoDoRelatorio({ carregando: true, relatorio: null })).toBe("carregando");
    // Mesmo já tendo o dado em mãos: o `carregando` do react-query manda,
    // porque é ele que diz se a resposta é confiável.
    expect(estadoDoRelatorio({ carregando: true, relatorio: { titulo: "x" } })).toBe("carregando");
  });

  // A regressão que isto tranca: sem o guard de carregamento, quem JÁ tem o
  // relatório vê "estamos preparando" piscar antes do cartão de download.
  it("com relatório aprovado, está pronto", () => {
    expect(estadoDoRelatorio({ carregando: false, relatorio: { titulo: "x" } })).toBe("pronto");
  });

  it("sem relatório aprovado, está sendo preparado", () => {
    expect(estadoDoRelatorio({ carregando: false, relatorio: null })).toBe("preparando");
    expect(estadoDoRelatorio({ carregando: false, relatorio: undefined })).toBe("preparando");
  });
});
