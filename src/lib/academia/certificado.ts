import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Escreve o nome de quem concluiu em cima do PDF do certificado.
 *
 * POR QUE `pdf-lib` E NÃO `@react-pdf`
 *
 * O `@react-pdf` (que o resto do repositório usa) DESENHA um PDF do zero — ele
 * não sabe abrir um arquivo existente. Aqui a arte vem pronta da equipe, e o
 * que precisamos é carimbar um nome por cima dela sem tocar no resto. Rasterizar
 * a arte para virar imagem resolveria, mas certificado é feito para ser
 * impresso, e aí a diferença entre vetor e imagem aparece.
 *
 * O nome vem do perfil do usuário na plataforma — não da empresa.
 */

export interface PosicaoNome {
  /** Distância do TOPO, em % da altura da página. */
  topoPct: number;
  /** Centro do texto na horizontal, em % da largura. 50 = meio da folha. */
  xPct: number;
  /** Tamanho da fonte em pontos. */
  tamanho: number;
}

export const POSICAO_PADRAO: PosicaoNome = { topoPct: 52, xPct: 50, tamanho: 28 };

/**
 * Devolve os bytes de um novo PDF com o nome escrito na posição indicada.
 *
 * O texto é centralizado NO PONTO (`xPct`, `topoPct`), não alinhado à esquerda
 * dele: quem marca a posição mira no meio da linha em branco, e é ali que o
 * nome tem que ficar — inclusive quando a arte põe essa linha fora do centro
 * da folha.
 */
export async function carimbarNome(
  pdfOriginal: ArrayBuffer,
  nome: string,
  posicao: PosicaoNome = POSICAO_PADRAO,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfOriginal);
  const pagina = doc.getPages()[0];
  if (!pagina) throw new Error("O PDF do certificado está vazio.");

  // Helvetica cobre o WinAnsi, que inclui os acentos do português. Fonte
  // embutida do formato: não depende de arquivo nem de rede.
  const fonte = await doc.embedFont(StandardFonts.Helvetica);

  const { width, height } = pagina.getSize();
  const texto = nome.trim();

  // Encolhe se não couber: nome longo estourando a margem é o defeito mais
  // provável aqui, e ninguém confere um por um antes de imprimir.
  const margem = width * 0.12;
  const larguraMax = width - margem * 2;
  let tamanho = posicao.tamanho;
  while (tamanho > 8 && fonte.widthOfTextAtSize(texto, tamanho) > larguraMax) {
    tamanho -= 1;
  }

  const larguraTexto = fonte.widthOfTextAtSize(texto, tamanho);
  // O eixo Y do PDF cresce de baixo para cima; `topoPct` é medido do topo,
  // que é como as pessoas descrevem posição olhando a folha.
  const y = height - (posicao.topoPct / 100) * height;
  const centroX = ((posicao.xPct ?? 50) / 100) * width;
  // Prende dentro da folha: o texto centralizado num ponto perto da borda
  // sairia pela margem, e aí some no corte da impressão.
  const x = Math.min(
    Math.max(centroX - larguraTexto / 2, margem / 2),
    width - larguraTexto - margem / 2,
  );

  pagina.drawText(texto, {
    x,
    y,
    size: tamanho,
    font: fonte,
    color: rgb(0.17, 0.17, 0.17),
  });

  return await doc.save();
}

/** Dispara o download no navegador. */
export function baixarBytes(bytes: Uint8Array, nomeArquivo: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo.endsWith(".pdf") ? nomeArquivo : `${nomeArquivo}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
