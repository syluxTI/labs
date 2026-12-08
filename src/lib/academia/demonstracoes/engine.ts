export interface GrupoDoBalanco {
  k: string;
  c: string;
  l: string;
  s: "A" | "P";
  it: [string, string][];
}

export interface ItemPersonalizado {
  conta: string;
  grupo: string;
  nome: string;
}

export interface EstadoDoQuestionario {
  id: { setor: string; responsavel: string; ano0: string; ano1: string };
  v: Record<string, string>[];
  o: Record<string, string>;
  txt: Record<string, string>;
  itens: ItemPersonalizado[];
  ocultas: Record<string, string[]>;
}

export const BPG: GrupoDoBalanco[] = [
  {
    k: "AC",
    c: "1.1",
    l: "Ativo Circulante",
    s: "A",
    it: [
      ["caixa", "Caixa e equivalentes de caixa"],
      ["aplic", "Aplicações financeiras"],
      ["clientes", "Clientes (contas a receber)"],
      ["estoques", "Estoques"],
      ["outAC", "Outros ativos circulantes"],
    ],
  },
  {
    k: "ANC",
    c: "1.2",
    l: "Ativo Não Circulante",
    s: "A",
    it: [
      ["rlp", "Realizável a longo prazo"],
      ["invest", "Investimentos"],
      ["imob", "Imobilizado"],
      ["intang", "Intangível"],
    ],
  },
  {
    k: "PC",
    c: "2.1",
    l: "Passivo Circulante",
    s: "P",
    it: [
      ["fornec", "Fornecedores"],
      ["empCP", "Empréstimos e financiamentos (CP)"],
      ["obrig", "Obrigações trabalhistas e tributárias"],
      ["outPC", "Outros passivos circulantes"],
    ],
  },
  {
    k: "PNC",
    c: "2.2",
    l: "Passivo Não Circulante",
    s: "P",
    it: [
      ["empLP", "Empréstimos e financiamentos (LP)"],
      ["outPNC", "Outros passivos não circulantes"],
    ],
  },
  {
    k: "PL",
    c: "2.3",
    l: "Patrimônio Líquido",
    s: "P",
    it: [
      ["capital", "Capital social"],
      ["reservas", "Reservas e lucros acumulados"],
    ],
  },
];

export const DREIN: [string, string, string][] = [
  ["rb", "3.1.01", "Receita operacional bruta"],
  ["ded", "3.2.01", "(−) Deduções da receita"],
  ["cmv", "4.1.01", "(−) CMV / CSP"],
  ["dv", "5.1.01", "(−) Despesas com vendas"],
  ["da", "5.1.02", "(−) Despesas administrativas"],
  ["outras", "5.1.03", "(−) Outras despesas operacionais"],
  ["depr", "5.1.04", "(−) Depreciação e amortização"],
  ["recfin", "3.3.01", "(+) Receitas financeiras"],
  ["despfin", "5.2.01", "(−) Despesas financeiras"],
  ["ir", "5.3.01", "(−) IR e CSLL"],
];

export const BPK = BPG.flatMap((G) => G.it.map((i) => i[0]));
export const DREK = DREIN.map((x) => x[0]);
export const ALLK = [...BPK, ...DREK];

export const GRUPOS_DE_ITEM = [...BPG.map((G) => G.k), "dre", "orc"];

export const MAX_ITENS_PERSONALIZADOS = 200;

const RE_CONTA_PERSONALIZADA = /^custom_[A-Za-z]+_\d{1,6}$/;

export const ehContaPersonalizada = (conta: string) =>
  RE_CONTA_PERSONALIZADA.test(conta);

export function proximaContaPersonalizada(
  itens: ItemPersonalizado[],
  grupo: string,
): string {
  const usados = itens
    .map((i) => Number(i.conta.match(/_(\d{1,6})$/)?.[1] ?? 0))
    .filter((n) => Number.isFinite(n));
  const proximo = (usados.length ? Math.max(...usados) : 0) + 1;
  return `custom_${grupo}_${proximo}`;
}

export const fin = Number.isFinite;
export const nf = (v: number, d = 0) =>
  fin(v) ? v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";
export const M = (v: number) => (fin(v) ? (v < 0 ? "−" : "") + nf(Math.abs(v), 0) : "—");
export const X = (v: number) => (fin(v) ? nf(v, 2) : "—");
export const div = (a: number, b: number) => (b && fin(a) && fin(b) ? a / b : NaN);
export const g = (a: number, b: number) => (a && fin(a) && fin(b) ? (b - a) / Math.abs(a) : NaN);

export function parseNum(t: unknown): number {
  let x = String(t == null ? "" : t).trim();
  if (!x) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(x)) {
    neg = true;
    x = x.slice(1, -1);
  }
  x = x
    .replace(/[−–]/g, "-")
    .replace(/R\$|%|dias|dia|×|\s/gi, "")
    .replace(/[xd]$/i, "");
  if (!x) return NaN;
  if (x.includes(",")) x = x.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, "");
  const v = Number(x);
  return fin(v) ? (neg ? -v : v) : NaN;
}

export const num = (t: unknown) => {
  const v = parseNum(t);
  return fin(v) ? v : 0;
};

export function calc(d: Record<string, number>): any {
  const r: any = {};
  ALLK.forEach((k) => (r[k] = d[k] || 0));
  BPG.forEach((G) => (r[G.k] = G.it.reduce((s, i) => s + r[i[0]], 0)));
  r.AT = r.AC + r.ANC;
  r.PT = r.PC + r.PNC + r.PL;
  r.terc = r.PC + r.PNC;
  r.perm = r.invest + r.imob + r.intang;
  r.RL = r.rb - r.ded;
  r.LB = r.RL - r.cmv;
  r.desp = r.dv + r.da + r.outras;
  r.EBITDA = r.LB - r.desp;
  r.EBIT = r.EBITDA - r.depr;
  r.RF = r.recfin - r.despfin;
  r.LAIR = r.EBIT + r.RF;
  r.LL = r.LAIR - r.ir;
  r.disp = r.caixa + r.aplic;
  r.divB = r.empCP + r.empLP;
  r.DL = r.divB - r.disp;
  r.tx = r.LAIR > 0 ? Math.min(Math.max(r.ir / r.LAIR, 0), 1) : 0;
  r.NOPAT = r.EBIT * (1 - r.tx);
  r.IC = r.PL + r.DL;
  r.ACO = r.clientes + r.estoques + r.outAC;
  r.PCO = r.fornec + r.obrig + r.outPC;
  r.NCG = r.ACO - r.PCO;
  r.T = r.disp - r.empCP;
  r.CDG = r.PL + r.PNC - r.ANC;
  r.PMR = div(r.clientes, r.rb) * 360;
  r.PME = div(r.estoques, r.cmv) * 360;
  r.PMP = div(r.fornec, r.cmv) * 360;
  r.CO = r.PMR + r.PME;
  r.CF = r.CO - r.PMP;
  r.has = ALLK.some((k) => r[k] !== 0);
  return r;
}

export function fleuIdx(r: any): number {
  const c = r.CDG >= 0,
    n = r.NCG >= 0,
    t = r.T >= 0;
  if (c && !n && t) return 1;
  if (c && n && t) return 2;
  if (c && n && !t) return 3;
  if (!c && n && !t) return 4;
  if (!c && !n && !t) return 5;
  if (!c && !n && t) return 6;
  return NaN;
}

export const ROM = [
  "",
  "Tipo I · Excelente",
  "Tipo II · Sólida",
  "Tipo III · Insatisfatória",
  "Tipo IV · Péssima",
  "Tipo V · Muito ruim",
  "Tipo VI · Alto risco",
];
export const FD = ["", "Favorável", "Desfavorável"];
export const OPTS: Record<string, string[]> = { sel: ROM, fd: FD };

export interface Indicador {
  id: string;
  n: string;
  f: string;
  t: "x" | "p" | "d";
  hb: 0 | 1;
  th: [number, number];
  fn: (r: any) => number;
}

export const IND: Record<string, Indicador[]> = {
  liq: [
    { id: "lc", n: "Liquidez corrente", f: "AC ÷ PC", t: "x", hb: 1, th: [1.5, 1], fn: (r) => div(r.AC, r.PC) },
    { id: "ls", n: "Liquidez seca", f: "(AC − Estoques) ÷ PC", t: "x", hb: 1, th: [1, 0.7], fn: (r) => div(r.AC - r.estoques, r.PC) },
    { id: "li", n: "Liquidez imediata", f: "(Caixa + Aplicações) ÷ PC", t: "x", hb: 1, th: [0.3, 0.15], fn: (r) => div(r.disp, r.PC) },
    { id: "lg", n: "Liquidez geral", f: "(AC + RLP) ÷ (PC + PNC)", t: "x", hb: 1, th: [1, 0.8], fn: (r) => div(r.AC + r.rlp, r.terc) },
  ],
  end: [
    { id: "eg", n: "Endividamento geral", f: "(PC + PNC) ÷ AT", t: "p", hb: 0, th: [0.5, 0.7], fn: (r) => div(r.terc, r.AT) },
    { id: "pct", n: "Participação de capital de terceiros", f: "(PC + PNC) ÷ PL", t: "x", hb: 0, th: [1, 1.5], fn: (r) => div(r.terc, r.PL) },
    { id: "ce", n: "Composição do endividamento", f: "PC ÷ (PC + PNC)", t: "p", hb: 0, th: [0.5, 0.7], fn: (r) => div(r.PC, r.terc) },
    { id: "ipl", n: "Imobilização do PL", f: "(Invest. + Imob. + Intang.) ÷ PL", t: "p", hb: 0, th: [1, 1.3], fn: (r) => div(r.perm, r.PL) },
    { id: "irnc", n: "Imobilização dos recursos não correntes", f: "Ativo permanente ÷ (PL + PNC)", t: "p", hb: 0, th: [0.8, 1], fn: (r) => div(r.perm, r.PL + r.PNC) },
    { id: "dle", n: "Dívida líquida ÷ EBITDA", f: "(Empréstimos CP + LP − Caixa − Aplic.) ÷ EBITDA", t: "x", hb: 0, th: [1.5, 3], fn: (r) => (r.EBITDA > 0 ? r.DL / r.EBITDA : NaN) },
    { id: "cj", n: "Cobertura de juros", f: "EBIT ÷ Despesas financeiras", t: "x", hb: 1, th: [3, 1.5], fn: (r) => div(r.EBIT, r.despfin) },
  ],
  rent: [
    { id: "mb", n: "Margem bruta", f: "Lucro bruto ÷ RL", t: "p", hb: 1, th: [0.35, 0.25], fn: (r) => div(r.LB, r.RL) },
    { id: "me", n: "Margem EBITDA", f: "EBITDA ÷ RL", t: "p", hb: 1, th: [0.15, 0.08], fn: (r) => div(r.EBITDA, r.RL) },
    { id: "mo", n: "Margem operacional", f: "EBIT ÷ RL", t: "p", hb: 1, th: [0.1, 0.05], fn: (r) => div(r.EBIT, r.RL) },
    { id: "ml", n: "Margem líquida", f: "Lucro líquido ÷ RL", t: "p", hb: 1, th: [0.08, 0.03], fn: (r) => div(r.LL, r.RL) },
    { id: "ga", n: "Giro do ativo", f: "RL ÷ AT", t: "x", hb: 1, th: [1, 0.6], fn: (r) => div(r.RL, r.AT) },
    { id: "roa", n: "ROA · retorno sobre o ativo", f: "Lucro líquido ÷ AT", t: "p", hb: 1, th: [0.07, 0.03], fn: (r) => div(r.LL, r.AT) },
    { id: "roe", n: "ROE · retorno sobre o PL", f: "Lucro líquido ÷ PL", t: "p", hb: 1, th: [0.15, 0.08], fn: (r) => div(r.LL, r.PL) },
    { id: "roic", n: "ROIC · retorno sobre o capital investido", f: "EBIT × (1 − t) ÷ (PL + DL)", t: "p", hb: 1, th: [0.12, 0.08], fn: (r) => div(r.NOPAT, r.IC) },
  ],
  cic: [
    { id: "pmr", n: "Prazo médio de recebimento (PMR)", f: "Clientes ÷ Receita bruta × 360", t: "d", hb: 0, th: [30, 45], fn: (r) => r.PMR },
    { id: "pme", n: "Prazo médio de estocagem (PME)", f: "Estoques ÷ CMV × 360", t: "d", hb: 0, th: [45, 75], fn: (r) => r.PME },
    { id: "pmp", n: "Prazo médio de pagamento (PMP)", f: "Fornecedores ÷ CMV × 360", t: "d", hb: 1, th: [30, 20], fn: (r) => r.PMP },
    { id: "co", n: "Ciclo operacional", f: "PME + PMR", t: "d", hb: 0, th: [75, 105], fn: (r) => r.CO },
    { id: "cf", n: "Ciclo financeiro", f: "PME + PMR − PMP", t: "d", hb: 0, th: [30, 60], fn: (r) => r.CF },
  ],
};

export const ALL: Record<string, Indicador> = {};
Object.values(IND)
  .flat()
  .forEach((i) => (ALL[i.id] = i));

export const FMT: Record<string, (v: number) => string> = {
  x: (v) => X(v),
  p: (v) => (fin(v) ? nf(v * 100, 1) + "%" : "—"),
  d: (v) => (fin(v) ? nf(v, 0) + " dias" : "—"),
};

export function refTxt(i: Indicador) {
  const f = FMT[i.t];
  return i.hb
    ? `Bom ≥ ${f(i.th[0])} · Atenção ≥ ${f(i.th[1])}`
    : `Bom ≤ ${f(i.th[0])} · Atenção ≤ ${f(i.th[1])}`;
}

export type Situacao = "good" | "warn" | "bad" | "na";

export function status(i: Indicador, v: number): Situacao {
  if (!fin(v)) return "na";
  if (i.id === "dle" && v < 0) return "good";
  if (i.hb) return v >= i.th[0] ? "good" : v >= i.th[1] ? "warn" : "bad";
  return v <= i.th[0] ? "good" : v <= i.th[1] ? "warn" : "bad";
}

export const SL: Record<Situacao, string> = {
  good: "Bom",
  warn: "Atenção",
  bad: "Crítico",
  na: "Sem dados",
};

export function dfcVals(R: any[]): any {
  const a = R[0],
    b = R[1],
    d = (k: string) => b[k] - a[k];

  const o: any = {
    ll: b.LL,
    depr: b.depr,
    cli: -d("clientes"),
    est: -d("estoques"),
    outAC: -d("outAC"),
    rlp: -d("rlp"),
    forn: d("fornec"),
    obrig: d("obrig"),
    outPC: d("outPC"),
    outPNC: d("outPNC"),
    capex: -(d("imob") + d("intang") + b.depr),
    invest: -d("invest"),
    empCP: d("empCP"),
    empLP: d("empLP"),
    capital: d("capital"),
    distrib: d("reservas") - b.LL,
  };

  o.recCli = b.rb - d("clientes");
  o.pagForn = -(b.cmv + d("estoques")) + d("fornec");
  o.pagDesp = -b.desp - d("outAC") + d("outPC");
  o.pagTrib = -b.ded + d("obrig");
  o.opLP = -d("rlp") + d("outPNC");
  o.CGO = o.recCli + o.pagForn + o.pagDesp + o.pagTrib + o.opLP;

  o.jurosRec = b.recfin;
  o.jurosPag = -b.despfin;
  o.irPago = -b.ir;
  o.FCO = o.CGO + o.jurosRec + o.jurosPag + o.irPago;

  o.conc =
    o.ll +
    o.depr +
    o.cli +
    o.est +
    o.outAC +
    o.rlp +
    o.forn +
    o.obrig +
    o.outPC +
    o.outPNC;

  o.FCI = o.capex + o.invest;
  o.FCF = o.empCP + o.empLP + o.capital + o.distrib;
  o.VAR = o.FCO + o.FCI + o.FCF;
  o.cxI = a.disp;
  o.cxF = b.disp;
  for (const k of Object.keys(o)) if (o[k] === 0) o[k] = 0;
  return o;
}

export const DR: [string, string?, string?][] = [
  ["rb"],
  ["ded"],
  ["RL", "Receita operacional líquida", "grp"],
  ["cmv"],
  ["LB", "Lucro bruto", "grp"],
  ["dv"],
  ["da"],
  ["outras"],
  ["EBITDA", "EBITDA", "grp"],
  ["depr"],
  ["EBIT", "Resultado operacional (EBIT)", "grp"],
  ["recfin"],
  ["despfin"],
  ["LAIR", "Lucro antes do IR e CSLL", "grp"],
  ["ir"],
  ["LL", "Lucro líquido do exercício", "tot"],
];

export const DF: [string, string, string?][] = [
  ["h", "Atividades operacionais"],
  ["recCli", "Recebimentos de clientes"],
  ["pagForn", "(−) Pagamentos a fornecedores"],
  ["pagDesp", "(−) Pagamentos de despesas operacionais e a empregados"],
  ["pagTrib", "(−) Impostos sobre vendas e obrigações trabalhistas e tributárias pagos"],
  ["opLP", "Outros ativos e passivos operacionais de longo prazo"],
  ["CGO", "Caixa gerado pelas operações", "grp"],
  ["jurosRec", "Juros recebidos"],
  ["jurosPag", "(−) Juros pagos"],
  ["irPago", "(−) IR e CSLL pagos"],
  ["FCO", "Caixa líquido das atividades operacionais", "grp"],
  ["h", "Atividades de investimento"],
  ["capex", "Aquisições de imobilizado e intangível"],
  ["invest", "(Aumento) redução de investimentos"],
  ["FCI", "Caixa líquido das atividades de investimento", "grp"],
  ["h", "Atividades de financiamento"],
  ["empCP", "Captação (amortização) de empréstimos de curto prazo"],
  ["empLP", "Captação (amortização) de empréstimos de longo prazo"],
  ["capital", "Aumento (redução) de capital social"],
  ["distrib", "Distribuição de lucros e outras variações do PL"],
  ["FCF", "Caixa líquido das atividades de financiamento", "grp"],
  ["VAR", "Variação líquida do caixa", "tot"],
  ["cxI", "Caixa e aplicações no início", "item"],
  ["cxF", "Caixa e aplicações no fim", "item"],
];

export const CONC: [string, string, string?][] = [
  ["ll", "Lucro líquido do exercício"],
  ["depr", "(+) Depreciação e amortização"],
  ["cli", "(Aumento) redução de clientes"],
  ["est", "(Aumento) redução de estoques"],
  ["outAC", "(Aumento) redução de outros ativos circulantes"],
  ["rlp", "(Aumento) redução do realizável a longo prazo"],
  ["forn", "Aumento (redução) de fornecedores"],
  ["obrig", "Aumento (redução) de obrigações trabalhistas e tributárias"],
  ["outPC", "Aumento (redução) de outros passivos circulantes"],
  ["outPNC", "Aumento (redução) de outros passivos não circulantes"],
  ["conc", "Caixa líquido das atividades operacionais", "tot"],
];

export const EXPK = ["ded", "cmv", "dv", "da", "outras", "depr", "despfin", "ir"];

export const TX: Record<string, string> = {
  bp: "Balanço Patrimonial",
  dre: "Resultado (DRE)",
  liq: "Liquidez",
  end: "Endividamento",
  rent: "Rentabilidade",
  cic: "Prazos e ciclos",
  cg: "Capital de giro",
  dfc: "Fluxo de caixa",
  orc: "Orçamento",
  diag: "Pontos fortes e desafios",
  rec: "Prioridades e planos",
};

export const TXQ: Record<string, string> = {
  bp: "O que explica as principais mudanças no ativo e nas fontes de financiamento (dívidas e capital próprio) entre os dois exercícios?",
  dre: "O que explica a evolução da receita, dos custos e das margens entre os dois exercícios?",
  liq: "Como a empresa administra o caixa e os pagamentos de curto prazo? Houve aperto de caixa no período?",
  end: "Como a empresa se financia hoje? Há dívidas relevantes a vencer ou planos de captação?",
  rent: "Como a empresa avalia a rentabilidade do negócio? O resultado atende às expectativas dos sócios?",
  cic: "Quais prazos a empresa pratica com clientes, estoques e fornecedores? Houve mudança na política comercial?",
  cg: "A operação tem precisado de mais capital de giro? Como essa necessidade é financiada?",
  dfc: "Quais foram as principais entradas e saídas de caixa do exercício (investimentos, empréstimos, distribuição de lucros)?",
  orc: "Quais desvios em relação ao orçamento mais pesaram no resultado, e por que ocorreram?",
  diag: "Na visão da empresa, quais são hoje os principais pontos fortes e os principais desafios financeiros?",
  rec: "Quais são as prioridades e os planos da empresa para o próximo exercício?",
};

export const TXK = Object.keys(TX);
export const IDK = ["setor", "responsavel", "ano0", "ano1"];

export const blankState = (): EstadoDoQuestionario => ({
  id: { setor: "", responsavel: "", ano0: "", ano1: "" },
  v: [{}, {}],
  o: {},
  txt: {},
  itens: [],
  ocultas: {},
});

export const years = (S: EstadoDoQuestionario): [string, string] => [
  ((S.id && S.id.ano0) || "").trim() || "20X1",
  ((S.id && S.id.ano1) || "").trim() || "20X2",
];

export const yr = (t: string, A0: string, A1: string) =>
  String(t).replace(/\{A0\}/g, A0).replace(/\{A1\}/g, A1);

export function sanitizeState(raw: any): EstadoDoQuestionario {
  const b = blankState();
  if (!raw || typeof raw !== "object") return b;
  const str = (v: unknown, max: number) => String(v).slice(0, max);
  const has = (v: unknown) => v != null && String(v).trim() !== "";
  if (raw.id && typeof raw.id === "object") {
    IDK.forEach((k) => {
      if (has(raw.id[k])) (b.id as any)[k] = str(raw.id[k], 200);
    });
  }
  if (Array.isArray(raw.itens)) {
    const vistos = new Set<string>();
    raw.itens.forEach((item: any) => {
      if (!item || typeof item !== "object") return;
      const conta = String(item.conta ?? "");
      const grupo = String(item.grupo ?? "");
      if (!ehContaPersonalizada(conta) || vistos.has(conta)) return;
      if (!GRUPOS_DE_ITEM.includes(grupo)) return;
      if (b.itens.length >= MAX_ITENS_PERSONALIZADOS) return;
      vistos.add(conta);
      b.itens.push({ conta, grupo, nome: str(item.nome ?? "", 200) });
    });
  }
  if (raw.ocultas && typeof raw.ocultas === "object") {
    GRUPOS_DE_ITEM.forEach((grupo) => {
      const lista = (raw.ocultas as any)[grupo];
      if (!Array.isArray(lista)) return;
      const contas = [...new Set(lista.map((k: unknown) => String(k)))].filter((k) =>
        ALLK.includes(k),
      );
      if (contas.length) b.ocultas[grupo] = contas;
    });
  }

  const personalizadas = b.itens.map((i) => i.conta);
  const chavesDeSaldo = [...ALLK, ...personalizadas];
  const chavesDeOrcado = [...DREK, ...personalizadas];

  if (Array.isArray(raw.v)) {
    [0, 1].forEach((y) => {
      const s = raw.v[y];
      if (s && typeof s === "object") {
        chavesDeSaldo.forEach((k) => {
          if (has(s[k])) b.v[y][k] = str(s[k], 40);
        });
      }
    });
  }
  if (raw.o && typeof raw.o === "object") {
    chavesDeOrcado.forEach((k) => {
      if (has(raw.o[k])) b.o[k] = str(raw.o[k], 40);
    });
  }
  if (raw.txt && typeof raw.txt === "object") {
    TXK.forEach((k) => {
      if (has(raw.txt[k])) b.txt[k] = str(raw.txt[k], 20000);
    });
  }
  return b;
}

export interface ValorCalculado {
  t: string;
  sec: string;
  lab: string;
  f: (R: any[], O: any) => number;
  abs: boolean;
  anos: number[];
}

function anosDe(id: string): number[] {
  if (/^orc-.*-o$/.test(id)) return [];
  if (/^orc-/.test(id)) return [1];
  if (/^dfc-/.test(id) || /^conc-/.test(id) || /-ah$/.test(id)) return [0, 1];
  return [/0$/.test(id) ? 0 : 1];
}

export function makeA(Q: Record<string, ValorCalculado>) {
  return function A(id: string, t: string, sec: string, lab: string, f: any, abs?: any) {
    Q[id] = { t, sec, lab, f, abs: !!abs, anos: anosDe(id) };
    return { calc: id };
  };
}

const Y0 = "{A0}";
const Y1 = "{A1}";
const H = (t: string, sub?: string, cls?: string) => ({ t, sub, cls });
const FX = { t: "100%", cls: "fx" };

function tBase() {
  const head = [H("Código"), H("Conta", null, "l"), H(Y0, "R$ mil"), H(Y1, "R$ mil")];
  const bin = (k: string, y: number, l: string) => ({ bin: [k, y], lab: l });
  const bp: any[] = [];
  BPG.forEach((G) => {
    if (G.k === "AC") bp.push({ cls: "head", cells: [{ t: "1 · Ativo", span: 4 }] });
    if (G.k === "PC") bp.push({ cls: "head", cells: [{ t: "2 · Passivo e Patrimônio Líquido", span: 4 }] });
    bp.push({ cls: "grp", cells: [{ t: G.c, cls: "code" }, { t: G.l, cls: "l", span: 3 }] });
    G.it.forEach(([k, l], i) =>
      bp.push({
        cells: [
          { t: `${G.c}.${String(i + 1).padStart(2, "0")}`, cls: "code" },
          { t: l, cls: "l" },
          bin(k, 0, l),
          bin(k, 1, l),
        ],
      }),
    );
  });
  const dre = DREIN.map(([k, c, l]) => ({
    cells: [{ t: c, cls: "code" }, { t: l, cls: "l" }, bin(k, 0, l), bin(k, 1, l)],
  }));
  return {
    baseBp: { style: { minWidth: 520 }, head, rows: bp },
    baseDre: { style: { minWidth: 520 }, head, rows: dre },
  };
}

function tBP(A: any) {
  const head = [H("Conta"), H(Y0, "R$ mil"), H("AV %", Y0), H(Y1, "R$ mil"), H("AV %", Y1), H("AH %", `${Y0} → ${Y1}`)];
  const rows: any[] = [];
  (["A", "P"] as const).forEach((side) => {
    const T = side === "A" ? "AT" : "PT";
    rows.push({
      cls: "head",
      cells: [{ t: side === "A" ? "Ativo" : "Passivo e Patrimônio Líquido", span: 6 }],
    });
    BPG.filter((G) => G.s === side).forEach((G) => {
      const k = G.k,
        l = G.l;
      rows.push({
        cls: "grp",
        cells: [
          { t: l },
          A(`bp-${k}-v0`, "m", "bp", `${l} · {A0} (R$ mil)`, (R: any) => R[0][k]),
          A(`bp-${k}-av0`, "p", "bp", `AV ${l} · {A0}`, (R: any) => div(R[0][k], R[0][T]) * 100),
          A(`bp-${k}-v1`, "m", "bp", `${l} · {A1} (R$ mil)`, (R: any) => R[1][k]),
          A(`bp-${k}-av1`, "p", "bp", `AV ${l} · {A1}`, (R: any) => div(R[1][k], R[1][T]) * 100),
          A(`bp-${k}-ah`, "p", "bp", `AH ${l}`, (R: any) => g(R[0][k], R[1][k]) * 100),
        ],
      });
      G.it.forEach(([ik, il]) =>
        rows.push({
          cls: "item",
          cells: [
            { t: il },
            { val: [ik, 0] },
            A(`bp-${ik}-av0`, "p", "bp", `AV ${il} · {A0}`, (R: any) => div(R[0][ik], R[0][T]) * 100),
            { val: [ik, 1] },
            A(`bp-${ik}-av1`, "p", "bp", `AV ${il} · {A1}`, (R: any) => div(R[1][ik], R[1][T]) * 100),
            A(`bp-${ik}-ah`, "p", "bp", `AH ${il}`, (R: any) => g(R[0][ik], R[1][ik]) * 100),
          ],
        }),
      );
    });
    const tl = side === "A" ? "Ativo total" : "Passivo + PL total";
    rows.push({
      cls: "tot",
      cells: [
        { t: tl },
        A(`bp-${T}-v0`, "m", "bp", `${tl} · {A0} (R$ mil)`, (R: any) => R[0][T]),
        FX,
        A(`bp-${T}-v1`, "m", "bp", `${tl} · {A1} (R$ mil)`, (R: any) => R[1][T]),
        FX,
        A(`bp-${T}-ah`, "p", "bp", `AH ${tl}`, (R: any) => g(R[0][T], R[1][T]) * 100),
      ],
    });
  });
  return { cls: "ex", head, rows };
}

function tDRE(A: any) {
  const head = [H("Demonstração do Resultado"), H(Y0, "R$ mil"), H("AV %", Y0), H(Y1, "R$ mil"), H("AV %", Y1), H("AH %", `${Y0} → ${Y1}`)];
  const rows = DR.map(([k, lab, cls]) => {
    if (!lab) {
      const l = DREIN.find((x) => x[0] === k)[2];
      const av = (y: number) =>
        k === "rb"
          ? A(`dre-${k}-av${y}`, "p", "dre", `AV ${l} · {A${y}}`, (R: any) => div(R[y].rb, R[y].RL) * 100)
          : A(`dre-${k}-av${y}`, "p", "dre", `AV ${l} · {A${y}}`, (R: any) => div(R[y][k], R[y].RL) * 100, 1);
      return {
        cls: "item",
        cells: [
          { t: l },
          { val: [k, 0] },
          av(0),
          { val: [k, 1] },
          av(1),
          A(`dre-${k}-ah`, "p", "dre", `AH ${l}`, (R: any) => g(Math.abs(R[0][k]), Math.abs(R[1][k])) * 100),
        ],
      };
    }
    const av = (y: number) =>
      k === "RL" ? FX : A(`dre-${k}-av${y}`, "p", "dre", `AV ${lab} · {A${y}}`, (R: any) => div(R[y][k], R[y].RL) * 100);
    return {
      cls,
      cells: [
        { t: lab },
        A(`dre-${k}-v0`, "m", "dre", `${lab} · {A0} (R$ mil)`, (R: any) => R[0][k]),
        av(0),
        A(`dre-${k}-v1`, "m", "dre", `${lab} · {A1} (R$ mil)`, (R: any) => R[1][k]),
        av(1),
        A(`dre-${k}-ah`, "p", "dre", `AH ${lab}`, (R: any) => g(R[0][k], R[1][k]) * 100),
      ],
    };
  });
  return { cls: "ex", head, rows };
}

function tInd(A: any, sec: string) {
  const head = [H("Indicador"), H(Y0), H(Y1), H("Situação", Y1)];
  const rows = IND[sec].map((i) => {
    const k = i.t === "p" ? 100 : 1;
    return {
      cells: [
        { ind: i.id },
        A(`ind-${i.id}-0`, i.t, sec, `${i.n} · {A0}`, (R: any) => i.fn(R[0]) * k),
        A(`ind-${i.id}-1`, i.t, sec, `${i.n} · {A1}`, (R: any) => i.fn(R[1]) * k),
        { st: i.id },
      ],
    };
  });
  return { cls: "ex", head, rows };
}

function tCG(A: any) {
  const linhas: [string, string, string, string][] = [
    ["ACO", "Ativo circulante operacional (ACO)", "Clientes + estoques + outros AC", "item"],
    ["PCO", "Passivo circulante operacional (PCO)", "Fornecedores + obrigações + outros PC", "item"],
    ["NCG", "Necessidade de capital de giro (NCG)", "ACO − PCO", "grp"],
    ["T", "Saldo de tesouraria (T)", "Caixa + aplicações − empréstimos CP", "grp"],
    ["CDG", "Capital de giro (CDG)", "PL + PNC − ANC", "tot"],
  ];
  const rows: any[] = linhas.map(([k, l, f, c]) => ({
    cls: c,
    cells: [
      { t: l, f },
      A(`cg-${k}-0`, "m", "cg", `${l} · {A0}`, (R: any) => R[0][k]),
      A(`cg-${k}-1`, "m", "cg", `${l} · {A1}`, (R: any) => R[1][k]),
    ],
  }));
  rows.push({
    cells: [
      { t: "Situação financeira (Fleuriet)", f: "Pelos sinais de CDG, NCG e T" },
      A("cg-tipo-0", "sel", "cg", "Tipo Fleuriet · {A0}", (R: any) => fleuIdx(R[0])),
      A("cg-tipo-1", "sel", "cg", "Tipo Fleuriet · {A1}", (R: any) => fleuIdx(R[1])),
    ],
  });
  return { cls: "ex", style: { minWidth: 620 }, head: [H("Conta"), H(Y0, "R$ mil"), H(Y1, "R$ mil")], rows };
}

function tDFC(A: any) {
  const rows = DF.map(([k, l, c]) =>
    k === "h"
      ? { cls: "head", cells: [{ t: l, span: 2 }] }
      : { cls: c || "item", cells: [{ t: l }, A(`dfc-${k}`, "m", "dfc", `DFC · ${l}`, (R: any) => dfcVals(R)[k])] },
  );
  return { cls: "ex", style: { minWidth: 620 }, head: [H(`Fluxo de caixa · ${Y1}`), H("Valor", "R$ mil")], rows };
}

function tConc(A: any) {
  const rows = CONC.map(([k, l, c]) => ({
    cls: c || "item",
    cells: [{ t: l }, A(`conc-${k}`, "m", "dfc", `Conciliação · ${l}`, (R: any) => dfcVals(R)[k])],
  }));
  return {
    cls: "ex",
    style: { minWidth: 620 },
    head: [H(`Conciliação do lucro líquido · ${Y1}`), H("Valor", "R$ mil")],
    rows,
  };
}

function tOrc(A: any) {
  const head = [H(`Conta · ${Y1}`), H("Orçado", "R$ mil"), H("Realizado", "R$ mil"), H("Variação", "R$ mil"), H("Variação", "%"), H("Avaliação")];
  const rows = DR.map(([k, lab, cls]) => {
    const isExp = EXPK.includes(k);
    const ok = (R: any, O: any) => O.has && R[1].has;
    const vf = (R: any, O: any) => (ok(R, O) ? R[1][k] - O[k] : NaN);
    const pf = (R: any, O: any) => (ok(R, O) ? g(O[k], R[1][k]) * 100 : NaN);
    const ev = (R: any, O: any) => (ok(R, O) ? (isExp ? (R[1][k] <= O[k] ? 1 : 2) : R[1][k] >= O[k] ? 1 : 2) : NaN);
    const l = lab || DREIN.find((x) => x[0] === k)[2];
    const tail = [
      A(`orc-${k}-var`, "m", "orc", `Orçamento · variação ${l} (R$ mil)`, vf),
      A(`orc-${k}-pct`, "p", "orc", `Orçamento · variação ${l} (%)`, pf),
      A(`orc-${k}-av`, "fd", "orc", `Orçamento · avaliação ${l}`, ev),
    ];
    if (!lab) return { cls: "item", cells: [{ t: l }, { orc: k, lab: l }, { val: [k, 1] }, ...tail] };
    return {
      cls,
      cells: [
        { t: l },
        A(`orc-${k}-o`, "m", "orc", `Orçamento · ${l} orçado (R$ mil)`, (R: any, O: any) => (O.has ? O[k] : NaN)),
        A(`orc-${k}-r`, "m", "orc", `Orçamento · ${l} realizado (R$ mil)`, (R: any) => R[1][k]),
        ...tail,
      ],
    };
  });
  return { cls: "ex", style: { minWidth: 920 }, head, rows };
}

let ESTR: { tabelas: Record<string, any>; Q: Record<string, ValorCalculado> } | null = null;

export function estrutura() {
  if (!ESTR) {
    const Q: Record<string, ValorCalculado> = {};
    const A = makeA(Q);
    const tabelas = {
      ...tBase(),
      bp: tBP(A),
      dre: tDRE(A),
      liq: tInd(A, "liq"),
      end: tInd(A, "end"),
      rent: tInd(A, "rent"),
      cic: tInd(A, "cic"),
      cg: tCG(A),
      dfc: tDFC(A),
      conc: tConc(A),
      orc: tOrc(A),
    };
    ESTR = { tabelas, Q };
  }
  return ESTR;
}

export const questions = () => estrutura().Q;

export function computeRO(S: EstadoDoQuestionario) {
  const d = [0, 1].map((y) => {
    const o: Record<string, number> = {};
    ALLK.forEach((k) => (o[k] = num((S.v[y] || {})[k])));
    return o;
  });
  const R = d.map(calc);
  const od: Record<string, number> = {};
  ALLK.forEach((k) => (od[k] = DREK.includes(k) ? num(S.o[k]) : 0));
  return { R, O: calc(od) };
}

export function fmtValor(q: ValorCalculado, e: number) {
  if (!fin(e)) return "—";
  if (OPTS[q.t]) return OPTS[q.t][e] || "—";
  if (q.t === "m") return M(e);
  if (q.t === "p") return nf(q.abs ? Math.abs(e) : e, 1) + "%";
  if (q.t === "x") return nf(e, 2) + "×";
  return nf(e, 0) + " dias";
}

const HEALTH = ["lc", "ls", "li", "eg", "pct", "ce", "dle", "cj", "me", "ml", "roe", "roic", "cf"];

export interface Saude {
  score: number;
  level: Situacao;
  label: string;
  counts: { good: number; warn: number; bad: number };
}

export function health(R: any[]): Saude | null {
  const r = R[1];
  if (!r || !r.has) return null;
  const sts = HEALTH.map((id) => status(ALL[id], ALL[id].fn(r))).filter((s) => s !== "na");
  if (!sts.length) return null;
  const pts: Record<string, number> = { good: 100, warn: 55, bad: 15 };
  const score = Math.round(sts.reduce((s, x) => s + pts[x], 0) / sts.length);
  const level: Situacao = score >= 75 ? "good" : score >= 50 ? "warn" : "bad";
  const c = (k: string) => sts.filter((s) => s === k).length;
  return {
    score,
    level,
    label: { good: "Saudável", warn: "Atenção", bad: "Crítica" }[level],
    counts: { good: c("good"), warn: c("warn"), bad: c("bad") },
  };
}

export function progresso(S: EstadoDoQuestionario) {
  const cheio = (v: unknown) => String(v ?? "").trim() !== "";
  const conta = (obj: Record<string, string>, keys: string[]) => keys.filter((k) => cheio(obj[k])).length;
  const blocos = [
    { k: "bp0", l: "Balanço · {A0}", n: conta(S.v[0], BPK), tot: BPK.length },
    { k: "bp1", l: "Balanço · {A1}", n: conta(S.v[1], BPK), tot: BPK.length },
    { k: "dre0", l: "DRE · {A0}", n: conta(S.v[0], DREK), tot: DREK.length },
    { k: "dre1", l: "DRE · {A1}", n: conta(S.v[1], DREK), tot: DREK.length },
    { k: "orc", l: "Orçamento · {A1}", n: conta(S.o, DREK), tot: DREK.length },
    { k: "txt", l: "Perguntas", n: TXK.filter((k) => cheio(S.txt[k])).length, tot: TXK.length },
  ];
  const n = blocos.reduce((a, b) => a + b.n, 0),
    tot = blocos.reduce((a, b) => a + b.tot, 0);
  return { blocos, n, tot, pct: (n / tot) * 100 };
}

export function calcula(S: EstadoDoQuestionario, Q = questions()) {
  const { R, O } = computeRO(S);
  const valores: Record<string, number> = {};
  Object.keys(Q).forEach((id) => {
    const q = Q[id];
    const e = q.anos.every((y) => R[y].has) ? q.f(R, O) : NaN;
    valores[id] = fin(e) ? e : NaN;
  });
  return { R, O, valores, health: health(R), progresso: progresso(S) };
}

export type Calculo = ReturnType<typeof calcula>;

export const DESTAQUES: [string, string, string][] = [
  ["rl", "Receita líquida", "m"],
  ["ll", "Lucro líquido", "m"],
  ["ml", "Margem líquida", "p"],
  ["roe", "ROE", "p"],
  ["lc", "Liquidez corrente", "x"],
  ["eg", "Endividamento geral", "p"],
  ["dle", "Dívida líquida ÷ EBITDA", "x"],
  ["cf", "Ciclo financeiro", "d"],
];

export function destaque(id: string, r: any) {
  if (!r || !r.has) return NaN;
  if (id === "rl") return r.RL;
  if (id === "ll") return r.LL;
  const v = ALL[id].fn(r);
  return fin(v) ? v : NaN;
}

export const fmtTipo = (t: string, v: number) =>
  !fin(v) ? "—" : t === "m" ? "R$ " + M(v) + " mil" : t === "p" ? nf(v * 100, 1) + "%" : t === "x" ? nf(v, 2) + "×" : nf(v, 0) + " dias";

export function statusDestaque(id: string, r0: any, r1: any): Situacao {
  const v1 = destaque(id, r1);
  if (!fin(v1)) return "na";
  if (id === "rl" || id === "ll") {
    const v0 = destaque(id, r0);
    return !fin(v0) ? (v1 >= 0 ? "good" : "bad") : v1 > v0 ? "good" : v1 === v0 ? "warn" : "bad";
  }
  return status(ALL[id], v1);
}

export function buildText(S: EstadoDoQuestionario, opt: { empresa?: string } = {}) {
  const [A0, A1] = years(S),
    { R, O } = computeRO(S),
    L: string[] = [];
  const val = (r: any, k: string) => (r.has ? M(r[k]) : "—");
  const lan = (y: number, k: string) => {
    const t = String(S.v[y][k] ?? "").trim();
    return t ? M(parseNum(t)) : "—";
  };
  L.push("QUESTIONÁRIO DE DEMONSTRAÇÕES FINANCEIRAS");
  L.push(`Empresa: ${opt.empresa || "—"} | Segmento: ${S.id.setor || "—"} | Responsável: ${S.id.responsavel || "—"}`);
  L.push(`Exercícios: ${A0} e ${A1} | Valores em R$ mil`);
  L.push("", `== BALANÇO PATRIMONIAL (${A0} | ${A1}) ==`);
  BPG.forEach((G) => {
    if (G.k === "PC") L.push(`Ativo total: ${val(R[0], "AT")} | ${val(R[1], "AT")}`);
    L.push(`${G.l}: ${val(R[0], G.k)} | ${val(R[1], G.k)}`);
    G.it.forEach(([k, l]) => L.push(`  ${l}: ${lan(0, k)} | ${lan(1, k)}`));
  });
  L.push(`Passivo + PL total: ${val(R[0], "PT")} | ${val(R[1], "PT")}`);
  L.push("", `== DEMONSTRAÇÃO DO RESULTADO (${A0} | ${A1}) ==`);
  DR.forEach(([k, lab]) =>
    L.push(lab ? `${lab}: ${val(R[0], k)} | ${val(R[1], k)}` : `  ${DREIN.find((x) => x[0] === k)[2]}: ${lan(0, k)} | ${lan(1, k)}`),
  );
  if (O.has) {
    L.push("", `== ORÇAMENTO × REALIZADO ${A1} ==`);
    DR.forEach(([k, lab]) =>
      L.push(`${lab || DREIN.find((x) => x[0] === k)[2]}: orçado ${M(O[k])} | realizado ${val(R[1], k)}`),
    );
  }
  L.push("", `== INDICADORES (${A0} | ${A1}) ==`);
  Object.values(IND)
    .flat()
    .forEach((i) => {
      const f = FMT[i.t],
        v0 = R[0].has ? i.fn(R[0]) : NaN,
        v1 = R[1].has ? i.fn(R[1]) : NaN;
      L.push(`${i.n}: ${f(v0)} | ${f(v1)}${fin(v1) ? ` (${SL[status(i, v1)]})` : ""}`);
    });
  L.push("", `== CAPITAL DE GIRO (${A0} | ${A1}) ==`);
  (
    [
      ["NCG", "Necessidade de capital de giro"],
      ["T", "Saldo de tesouraria"],
      ["CDG", "Capital de giro"],
    ] as [string, string][]
  ).forEach(([k, l]) => L.push(`${l}: ${val(R[0], k)} | ${val(R[1], k)}`));
  L.push(
    `Situação (Fleuriet): ${R[0].has ? ROM[fleuIdx(R[0])] || "—" : "—"} | ${R[1].has ? ROM[fleuIdx(R[1])] || "—" : "—"}`,
  );
  if (R[0].has && R[1].has) {
    const d = dfcVals(R);
    L.push("", `== FLUXO DE CAIXA ${A1} (MÉTODO DIRETO) ==`);
    DF.forEach(([k, l]) => {
      if (k === "h") L.push("", l);
      else L.push(`${l}: ${M(d[k])}`);
    });
    L.push("", "-- Conciliação do lucro líquido com o caixa operacional --");
    CONC.forEach(([k, l]) => L.push(`${l}: ${M(d[k])}`));
  }
  L.push("", "== PERGUNTAS ==");
  TXK.forEach((k) => L.push("", `${TX[k]}: ${TXQ[k]}`, (S.txt[k] || "").trim() || "—"));
  return L.join("\n");
}
