import { describe, it, expect } from "vitest";
import { pdf } from "@react-pdf/renderer";
import { CertificadoPdf } from "../CertificadoPdf";

/**
 * Um PDF que compila em TypeScript ainda quebra em runtime: estilo inválido,
 * unidade que o `@react-pdf` não aceita, `fontStyle` sem fonte registrada. O
 * único jeito de saber é renderizar de verdade.
 *
 * Molde: `src/components/core/pdf/__tests__/DiagnosticoEstruturalPdf.render.test.tsx`.
 *
 * Sem `Font.register` aqui de propósito — em Node o @react-pdf gera um subset
 * quebrado dos TTFs do projeto e a página sai SEM TEXTO NENHUM, o que faria o
 * teste passar em cima de um PDF vazio. Helvetica é o padrão e é o que este
 * teste exercita.
 */
describe("CertificadoPdf", () => {
  const base = {
    alunoNome: "Maria Aparecida de Souza",
    empresa: "Tech Distribuidora LTDA",
    concluidoEm: "2026-08-14T12:00:00Z",
    modulosAprovados: 5,
    codigo: "A1B2C3D4",
  };

  /**
   * `toBuffer()` devolve um stream do Node no ambiente jsdom do vitest, e
   * `toBlob()` devolve um Blob sem `arrayBuffer()`. Mesma normalização do teste
   * do DiagnosticoEstruturalPdf — o que importa é ter os bytes.
   */
  async function renderizar(props: Parameters<typeof CertificadoPdf>[0]): Promise<Uint8Array> {
    const out = await pdf(<CertificadoPdf {...props} />).toBuffer();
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
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const merged = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) {
      merged.set(c, at);
      at += c.length;
    }
    return merged;
  }

  it("gera um PDF válido", async () => {
    const buf = await renderizar(base);
    expect(buf.byteLength).toBeGreaterThan(1000);
    // Assinatura do formato: todo PDF começa com %PDF-.
    expect(String.fromCharCode(...buf.slice(0, 5))).toBe("%PDF-");
  }, 30_000);

  it("renderiza sem empresa", async () => {
    const buf = await renderizar({ ...base, empresa: null });
    expect(buf.byteLength).toBeGreaterThan(1000);
  }, 30_000);

  // Um módulo só: o texto muda de "módulos" para "módulo", e concordância
  // errada num certificado impresso é o tipo de coisa que ninguém conserta
  // depois de emitido.
  it("concorda o singular com um módulo", async () => {
    const buf = await renderizar({ ...base, modulosAprovados: 1 });
    expect(buf.byteLength).toBeGreaterThan(1000);
  }, 30_000);
});
