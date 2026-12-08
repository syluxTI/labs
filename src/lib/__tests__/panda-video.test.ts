import { describe, expect, it } from "vitest";
import { pandaEmbedSemRetomada, pandaEmbedUrl } from "../panda-video";

/**
 * O DEFEITO QUE ISTO TRANCA: o player do Panda guarda sozinho onde cada vídeo
 * parou e reabre a aula naquele ponto. Numa aula da Academia com Perguntas por
 * minutagem, voltar a uma aula salva aos 6min fazia a pergunta dos 2:00 abrir
 * antes de o vídeo aparecer — o ponto "já tinha passado" sem o aluno ter
 * assistido nada. `saveProgress=false` é o parâmetro do player que desliga a
 * retomada: a aula sempre começa do zero.
 */
describe("pandaEmbedSemRetomada", () => {
  it("desliga a retomada na URL de embed padrão", () => {
    const url = pandaEmbedSemRetomada(pandaEmbedUrl("abc-123"));
    expect(new URL(url).searchParams.get("saveProgress")).toBe("false");
  });

  it("preserva os parâmetros que já estavam lá", () => {
    const params = new URL(
      pandaEmbedSemRetomada(
        "https://player-vz-abc.tv.pandavideo.com.br/embed/?v=xyz&color=%234874F1",
      ),
    ).searchParams;
    expect(params.get("v")).toBe("xyz");
    expect(params.get("color")).toBe("#4874F1");
    expect(params.get("saveProgress")).toBe("false");
  });

  it("não duplica nem sobrescreve uma escolha explícita do cadastro", () => {
    const url = pandaEmbedSemRetomada(
      "https://player-vz-abc.tv.pandavideo.com.br/embed/?v=xyz&saveProgress=true",
    );
    expect(new URL(url).searchParams.getAll("saveProgress")).toEqual(["true"]);
  });

  // Aula sem vídeo cadastrado, ou com lixo no campo: tocar como está é melhor
  // do que devolver um src quebrado para o iframe.
  it("devolve a entrada intacta quando não é URL", () => {
    expect(pandaEmbedSemRetomada("")).toBe("");
    expect(pandaEmbedSemRetomada("nao-e-url")).toBe("nao-e-url");
  });
});
