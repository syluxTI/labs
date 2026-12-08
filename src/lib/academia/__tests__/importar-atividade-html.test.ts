import { describe, expect, it } from "vitest";
import { importarAtividadeHtml } from "@/lib/academia/importar-atividade-html";

/**
 * As questões abaixo são COPIADAS dos arquivos que o professor entregou
 * (`~/Downloads/AVALIAÇÕES FINANÇAS`), não inventadas. É a mesma disciplina do
 * teste do player do Panda: formato suposto foi exatamente como aquele bug
 * nasceu.
 */
const HTML = `
<div class="av-root">
  <div class="av-header">
    <div class="av-eyebrow">Academia do Gestor · Avaliação</div>
    <h1>Avaliação — Módulo 2: Precificação Estratégica</h1>
    <p>Avaliação de fixação sobre os 5 elementos do preço.</p>
  </div>
  <div id="av-questions"></div>
</div>
<script>
(function(){
const QUESTIONS = [
  {"id":"m2q1","num":1,"type":"mc","prompt":"Quais são os 5 elementos do preço?",
   "options":["Só o custo","Gasto fixo, custo direto, imposto, comissão e margem","Preço da concorrência","Chute"],
   "correctIndex":1,"explanation":"São cinco e todos entram na conta."},
  {"id":"m2q6","num":6,"type":"numeric",
   "prompt":"Os gastos fixos somam R$ 18.000,00 e a quantidade estimada é 3.000 unidades. Qual é o Rateio Unitário?",
   "context":"Fórmula: Rateio Unitário = Custos Fixos ÷ Quantidade.",
   "unitPrefix":"R$","answerFormat":"brl","correct":6.0,"tolerance":0.1,
   "calcSteps":[{"d":"Rateio Unitário","v":"R$ 18.000,00 ÷ 3.000 = <b>R$ 6,00</b>"}]},
  {"id":"m2q9","num":9,"type":"numeric","prompt":"Qual a margem em %?",
   "unitSuffix":"%","answerFormat":"pct","correct":30}
];
})();
</script>`;

describe("importarAtividadeHtml", () => {
  it("tira o título e a descrição do cabeçalho", () => {
    const a = importarAtividadeHtml(HTML);
    expect(a.title).toBe("Avaliação — Módulo 2: Precificação Estratégica");
    expect(a.description).toBe("Avaliação de fixação sobre os 5 elementos do preço.");
    expect(a.questoes).toHaveLength(3);
  });

  it("múltipla escolha vira radio, com o gabarito virando id de opção", () => {
    const [q] = importarAtividadeHtml(HTML).questoes;
    expect(q.input_type).toBe("radio");
    expect(q.config.options).toEqual([
      { id: "a", label: "Só o custo" },
      { id: "b", label: "Gasto fixo, custo direto, imposto, comissão e margem" },
      { id: "c", label: "Preço da concorrência" },
      { id: "d", label: "Chute" },
    ]);
    // correctIndex 1 → a segunda opção, que é o id "b".
    expect(q.config.answer).toBe("b");
    expect(q.config.explanation).toBe("São cinco e todos entram na conta.");
  });

  it("cálculo vira numero, com tolerância, unidade e passo a passo", () => {
    const q = importarAtividadeHtml(HTML).questoes[1];
    expect(q.input_type).toBe("numero");
    expect(q.config).toMatchObject({
      answer: 6,
      tolerance: 0.1,
      prefix: "R$",
      suffix: null,
      format: "brl",
    });
    expect(q.config.calcSteps).toEqual([
      { descricao: "Rateio Unitário", valor: "R$ 18.000,00 ÷ 3.000 = <b>R$ 6,00</b>" },
    ]);
    // A fórmula vira o texto de apoio da questão.
    expect(q.description).toBe("Fórmula: Rateio Unitário = Custos Fixos ÷ Quantidade.");
  });

  it("sem tolerância declarada, exige o valor exato — não invento margem", () => {
    const q = importarAtividadeHtml(HTML).questoes[2];
    expect(q.config).toMatchObject({ answer: 30, tolerance: 0, suffix: "%", format: "percent" });
    expect(q.config.calcSteps).toBeNull();
  });

  it("mantém a ordem declarada no arquivo, e não a posição no array", () => {
    expect(importarAtividadeHtml(HTML).questoes.map((q) => q.order_index)).toEqual([1, 6, 9]);
  });

  it("recusa arquivo sem o bloco de questões", () => {
    expect(() => importarAtividadeHtml("<h1>Nada aqui</h1>")).toThrow(/QUESTIONS/);
  });

  it("recusa gabarito que aponta para opção inexistente", () => {
    const ruim = HTML.replace('"correctIndex":1', '"correctIndex":9');
    expect(() => importarAtividadeHtml(ruim)).toThrow(/correctIndex/);
  });

  it("recusa cálculo sem resposta", () => {
    const ruim = HTML.replace('"correct":6.0,', "");
    expect(() => importarAtividadeHtml(ruim)).toThrow(/sem resposta numérica/);
  });

  it("recusa tipo desconhecido em vez de importar pela metade", () => {
    const ruim = HTML.replace('"type":"mc"', '"type":"drag"');
    expect(() => importarAtividadeHtml(ruim)).toThrow(/não é suportado/);
  });
});
