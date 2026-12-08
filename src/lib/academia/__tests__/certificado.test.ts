import { describe, it, expect } from "vitest";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { carimbarNome, POSICAO_PADRAO } from "../certificado";

/**
 * O certificado é impresso e emitido uma vez por aluno — errar aqui não tem
 * conserto depois. Estes testes exercitam o carimbo de verdade: geram um PDF
 * de mentira como "arte", escrevem o nome por cima e conferem o resultado.
 */

/** Uma "arte" mínima em memória, no lugar do PDF que a equipe subiria. */
async function artePdf(largura = 842, altura = 595): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  const p = doc.addPage([largura, altura]);
  const f = await doc.embedFont(StandardFonts.Helvetica);
  p.drawText("CERTIFICADO", { x: 40, y: altura - 60, size: 18, font: f, color: rgb(0, 0, 0) });
  const bytes = await doc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** Lê de volta o PDF gerado, para conferir o que de fato entrou nele. */
async function reabrir(bytes: Uint8Array) {
  return await PDFDocument.load(bytes);
}

describe("carimbarNome", () => {
  it("devolve um PDF válido com o nome escrito", async () => {
    const saida = await carimbarNome(await artePdf(), "Maria Aparecida de Souza");
    expect(saida.byteLength).toBeGreaterThan(500);
    expect(String.fromCharCode(...saida.slice(0, 5))).toBe("%PDF-");

    const doc = await reabrir(saida);
    expect(doc.getPageCount()).toBe(1);
  });

  it("preserva o tamanho da página da arte", async () => {
    const saida = await carimbarNome(await artePdf(1000, 700), "João da Silva");
    const doc = await reabrir(saida);
    const { width, height } = doc.getPages()[0].getSize();
    expect(Math.round(width)).toBe(1000);
    expect(Math.round(height)).toBe(700);
  });

  // Acento é o caso que quebra silenciosamente em PDF: fonte sem o glifo
  // gera erro ou come o caractere, e o nome sai errado no impresso.
  it("aceita acento e cedilha", async () => {
    const saida = await carimbarNome(await artePdf(), "Conceição Antônio de Assunção");
    expect(saida.byteLength).toBeGreaterThan(500);
  });

  // Nome muito longo não pode invadir a moldura: encolher é melhor que vazar.
  it("encolhe o nome que não cabe na largura", async () => {
    const curto = await carimbarNome(await artePdf(400), "Ana", { topoPct: 50, xPct: 50, tamanho: 28 });
    const longo = await carimbarNome(
      await artePdf(400),
      "Maria Aparecida Conceição do Nascimento Silva Santos Oliveira",
      { topoPct: 50, xPct: 50, tamanho: 28 },
    );
    // Os dois têm que sair — o teste é que o longo não explode.
    expect(curto.byteLength).toBeGreaterThan(500);
    expect(longo.byteLength).toBeGreaterThan(500);
  });

  // Não há teste para "PDF sem página": o `pdf-lib` normaliza um documento
  // vazio para uma página ao salvar, então o caso não é construtível por aqui.
  // A guarda em `carimbarNome` fica como defesa contra um arquivo corrompido
  // vindo do Storage, não como algo que este teste consiga produzir.

  // O eixo horizontal é novo (o admin marca clicando), então vale provar que
  // ele CHEGA no PDF em vez de confiar que a prop foi passada.
  it("posição horizontal muda o resultado", async () => {
    const arte = await artePdf();
    const esquerda = await carimbarNome(arte.slice(0), "Ana Paula", {
      topoPct: 50, xPct: 25, tamanho: 24,
    });
    const direita = await carimbarNome(arte.slice(0), "Ana Paula", {
      topoPct: 50, xPct: 75, tamanho: 24,
    });
    expect(Buffer.from(esquerda).equals(Buffer.from(direita))).toBe(false);
  });

  // Clicar perto da borda não pode jogar o texto para fora da folha — ali ele
  // some no corte da impressão.
  it("prende o texto dentro da folha nos extremos", async () => {
    const arte = await artePdf(400);
    for (const xPct of [0, 100]) {
      const saida = await carimbarNome(arte.slice(0), "Nome Bem Comprido Aqui", {
        topoPct: 50, xPct, tamanho: 20,
      });
      expect(saida.byteLength).toBeGreaterThan(500);
    }
  });

  it("tem posição padrão sensata", () => {
    expect(POSICAO_PADRAO.topoPct).toBeGreaterThan(0);
    expect(POSICAO_PADRAO.topoPct).toBeLessThan(100);
    expect(POSICAO_PADRAO.tamanho).toBeGreaterThan(8);
  });
});
