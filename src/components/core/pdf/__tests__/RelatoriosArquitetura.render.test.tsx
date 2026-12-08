/**
 * Renderiza de verdade os PDFs de OKR, Plano de 16 Semanas, Mapa de Decisão e
 * Relatório de Evolução (identidade CORE escura, `core-doc-base`). Estilo
 * inválido só quebra em runtime — o mesmo motivo do
 * DiagnosticoEstruturalPdf.render.test.
 */
import { describe, expect, it } from "vitest";
import { pdf } from "@react-pdf/renderer";
import { OKRPdf } from "@/components/core/pdf/OKRPdf";
import { Plano16SemanasPdf } from "@/components/core/pdf/Plano16SemanasPdf";
import { MapaDecisaoPdf } from "@/components/core/pdf/MapaDecisaoPdf";
import { RelatorioEvolucaoPdf } from "@/components/core/pdf/RelatorioEvolucaoPdf";
import {
  mapaDecisaoExemplo,
  okrExemplo,
  planoExemplo,
  relatorioEvolucaoExemplo,
} from "./fixtures/relatorios-arquitetura";

async function render(element: React.ReactElement): Promise<Uint8Array> {
  const out = await pdf(element).toBuffer();
  if (out instanceof Uint8Array) return out;
  const chunks: Uint8Array[] = [];
  await new Promise<void>((resolve, reject) => {
    const stream = out as unknown as {
      on: (ev: string, cb: (arg?: unknown) => void) => void;
    };
    stream.on("data", (c) => chunks.push(c as Uint8Array));
    stream.on("end", () => resolve());
    stream.on("error", (e) => reject(e));
  });
  const merged = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    merged.set(c, at);
    at += c.length;
  }
  return merged;
}

const head = (bytes: Uint8Array) => String.fromCharCode(...bytes.subarray(0, 5));

describe("PDFs da Priorização e Arquitetura (identidade CORE)", () => {
  it.each([
    ["OKR", <OKRPdf report={okrExemplo} empresa="Empresa Exemplo" />],
    ["Plano de 16 Semanas", <Plano16SemanasPdf report={planoExemplo} empresa="Empresa Exemplo" />],
    ["Mapa de Decisão", <MapaDecisaoPdf report={mapaDecisaoExemplo} empresa="Empresa Exemplo" />],
    ["Relatório de Evolução", <RelatorioEvolucaoPdf report={relatorioEvolucaoExemplo} empresa="Empresa Exemplo" />],
  ])("%s renderiza", async (_nome, doc) => {
    const bytes = await render(doc);
    expect(head(bytes)).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1500);
  });
});
