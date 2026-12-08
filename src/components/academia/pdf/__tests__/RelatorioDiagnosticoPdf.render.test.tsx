import { describe, it, expect } from "vitest";
import { pdf } from "@react-pdf/renderer";
import { RelatorioDiagnosticoPdfDoc } from "../RelatorioDiagnosticoPdf";
import type { RelatorioAcademia } from "@/types/academia-relatorio";

/**
 * Um PDF que compila em TypeScript ainda quebra em runtime: estilo inválido,
 * unidade que o `@react-pdf` não aceita, `flex` onde ele não suporta. O único
 * jeito de saber é renderizar de verdade.
 *
 * Mesmo molde do `CertificadoPdf.render.test.tsx`, inclusive a ausência de
 * `Font.register`: em Node o @react-pdf gera um subset quebrado dos TTFs do
 * projeto e a página sai SEM TEXTO NENHUM — o teste passaria em cima de um PDF
 * vazio.
 */
function relatorio(over: Partial<RelatorioAcademia> = {}): RelatorioAcademia {
  return {
    capa: {
      empresa: "Tech Distribuidora",
      aluno: "Maria Souza",
      data: "20 de agosto de 2026",
      nota_geral: 2.8,
      nivel_geral: "fragil",
    },
    resumo_executivo: {
      titulo: "Onde a empresa está hoje",
      texto: "A operação vende, mas não sabe a que custo. ".repeat(8),
      pontos_chave: ["Financeiro é o maior gap", "Vendas depende do dono", "Processos sem registro"],
    },
    ranking_pilares: {
      titulo: "Ranking dos pilares",
      pilares: [
        { nome: "Financeiro", nota: 1.8, nivel: "critico", leitura: "Sem apuração de margem." },
        { nome: "Processos", nota: 2.4, nivel: "fragil", leitura: "Rotinas na cabeça do dono." },
        { nome: "Marketing", nota: 2.9, nivel: "fragil", leitura: "Presença irregular." },
        { nome: "Vendas", nota: 3.4, nivel: "em_desenvolvimento", leitura: "Funil existe, falta ritmo." },
        { nome: "Gestão de Pessoas", nota: 4.1, nivel: "estruturado", leitura: "Time pequeno e alinhado." },
      ],
      insight: "Começar pelo financeiro sustenta as decisões de preço e de time.",
    },
    pontos_criticos: {
      titulo: "O que trava a empresa hoje",
      pontos: [
        {
          titulo: "Margem desconhecida",
          descricao: "Não há apuração por produto, então o preço é chute informado.",
          recomendacao: "Montar o plano de contas antes de mexer na tabela de preço.",
          pilar: "Financeiro",
        },
        {
          titulo: "Rotina não registrada",
          descricao: "O que funciona está na cabeça de duas pessoas.",
          recomendacao: "Escrever o passo a passo do processo que mais se repete na semana.",
          pilar: "Processos",
        },
      ],
    },
    proximos_passos: {
      titulo: "Próximos passos",
      texto: "A devolutiva vai priorizar o financeiro e definir o plano dos próximos 6 meses.",
      passos: ["Agendar a devolutiva", "Começar a trilha pelo módulo de finanças"],
    },
    ...over,
  };
}

describe("RelatorioDiagnosticoPdf", () => {
  async function renderizar(r: RelatorioAcademia): Promise<Uint8Array> {
    const out = await pdf(<RelatorioDiagnosticoPdfDoc relatorio={r} />).toBuffer();
    if (out instanceof Uint8Array) return out;
    const chunks: Uint8Array[] = [];
    await new Promise<void>((resolve, reject) => {
      const stream = out as unknown as { on: (ev: string, cb: (arg?: unknown) => void) => void };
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
    const buf = await renderizar(relatorio());
    expect(buf.byteLength).toBeGreaterThan(1000);
    expect(String.fromCharCode(...buf.slice(0, 5))).toBe("%PDF-");
  }, 30_000);

  // As quatro faixas pintam cores diferentes; uma faixa sem cor mapeada
  // quebraria só na hora de gerar, na frente do professor.
  it("renderiza as quatro faixas de maturidade", async () => {
    const r = relatorio();
    r.capa.nivel_geral = "critico";
    expect((await renderizar(r)).byteLength).toBeGreaterThan(1000);
    r.capa.nivel_geral = "estruturado";
    expect((await renderizar(r)).byteLength).toBeGreaterThan(1000);
  }, 60_000);

  // O professor pode apagar a leitura de um pilar ao editar. O PDF tem que sair
  // do mesmo jeito — sem espaço fantasma nem erro.
  it("aguenta pilar sem leitura", async () => {
    const r = relatorio();
    r.ranking_pilares.pilares[0].leitura = "";
    expect((await renderizar(r)).byteLength).toBeGreaterThan(1000);
  }, 30_000);

  it("aguenta um único pilar e um único ponto crítico", async () => {
    const r = relatorio();
    r.ranking_pilares.pilares = [r.ranking_pilares.pilares[0]];
    r.pontos_criticos.pontos = [r.pontos_criticos.pontos[0]];
    expect((await renderizar(r)).byteLength).toBeGreaterThan(1000);
  }, 30_000);

  // Texto longo é o caso real de quem edita à mão: o cartão precisa quebrar
  // página sem cortar no meio (`wrap={false}` no ponto crítico).
  it("aguenta texto longo sem quebrar a geração", async () => {
    const r = relatorio();
    r.pontos_criticos.pontos[0].descricao = "Frase longa que se repete. ".repeat(60);
    expect((await renderizar(r)).byteLength).toBeGreaterThan(1000);
  }, 30_000);
});
