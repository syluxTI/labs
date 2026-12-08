// Extração determinística (regex ancorada) dos contratos IRON e VANGUARD.
//
// Módulo puro (sem Deno API) para ser testável fora do edge runtime. Regras:
//   * whitespace normalizado (\s+ → " ") antes de qualquer âncora — torna as
//     regex robustas à diferença de layout entre pdftotext/pdfjs/unpdf;
//   * cada campo = âncora fixa do template → captura → validador. Âncora que
//     não casa ⇒ campo null. NUNCA "primeiro CNPJ que aparecer" — o fecho dos
//     contratos traz o CNPJ da própria BRL, que NÃO é o cliente;
//   * só bloqueiam (needs_review) os campos que a automação consome:
//     produto, razão social, CNPJ válido (≠ BRL), nome e e-mail do
//     representante. Telefone, valores e data são best-effort — os checks de
//     pagamento (aritmética, extenso) ficam informativos em raw.info.

import { toE164BrPhone } from "../_shared/br-phone.ts";

export type Produto = "iron" | "vanguard";

// Detecção do produto pelo TEXTO do contrato — nada vem do template da
// ClickSign (funciona igual para documento gerado de modelo ou PDF avulso).
// Marcadores: a âncora ESTRUTURAL que a extração daquele produto exige
// (IRON é contrato de cessão → "Cessionário"; Vanguard é prestação de
// serviços → "denominada CONTRATANTE") + o nome do programa como reforço.
// Vence quem tiver mais marcadores; empate (incluindo 0×0) ⇒ null ⇒
// needs_review — nunca chuta produto errado.
const IRON_MARKERS = [/CPF Cession[aá]rio/i, /IRON\s+BUSINESS/i];
const VANGUARD_MARKERS = [/denominada\s+CONTRATANTE/i, /VANGUARD/i];

export function detectProduto(t: string): Produto | null {
  const iron = IRON_MARKERS.filter((re) => re.test(t)).length;
  const vanguard = VANGUARD_MARKERS.filter((re) => re.test(t)).length;
  if (iron > vanguard) return "iron";
  if (vanguard > iron) return "vanguard";
  return null;
}

// CNPJ da BRL DESENVOLVIMENTO E TREINAMENTO LTDA — aparece em TODO contrato
// como parte contratada; se a extração devolver esse CNPJ, a âncora casou no
// bloco errado.
const BRL_CNPJ = "42325592000161";

// Minimização de dados (2026-08-13; ampliada 2026-08-17): CPF e endereço do
// representante NÃO são extraídos — o CPF era lido só para o cruzamento com
// os signatários do webhook, removido porque os contratos reais chegam com
// signer.documentation vazio e a checagem só produzia falso needs_review.
export interface ExtractedFields {
  produto: Produto | null;
  razao_social: string | null;
  cnpj: string | null; // 14 dígitos
  representante_nome: string | null;
  representante_email: string | null;
  representante_telefone: string | null; // E.164
  valor_total_centavos: number | null;
  entrada_centavos: number | null;
  parcelas_qtd: number | null;
  parcela_valor_centavos: number | null;
  forma_pagamento_descricao: string | null;
  data_contrato: string | null; // ISO yyyy-mm-dd
  vigencia_meses: number | null; // prazo de validade/acesso do contrato
}

export interface ExtractionResult {
  status: "extracted" | "needs_review";
  fields: ExtractedFields;
  // Auditoria: trechos brutos capturados + flags de validação. Vai para
  // extraction_raw (jsonb) — contém PII, nunca logar.
  raw: {
    snippets: Record<string, string>;
    // Flags BLOQUEANTES: qualquer false ⇒ needs_review.
    flags: Record<string, boolean>;
    // Campos bloqueantes ausentes.
    missing: string[];
    // Diagnóstico best-effort (pagamento/data): NÃO afeta o status.
    info: {
      checks: Record<string, boolean>;
      missing: string[];
    };
  };
}

// ---------------------------------------------------------------------------
// Normalização e parsers

export function onlyDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

/** CPF com dígitos verificadores (rejeita sequências repetidas). */
export function isValidCpf(cpf: string): boolean {
  const d = onlyDigits(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(d[len])) return false;
  }
  return true;
}

/** CNPJ com dígitos verificadores (mais estrito que src/lib/br-cnpj.ts). */
export function isValidCnpj(cnpj: string): boolean {
  const d = onlyDigits(cnpj);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number): number => {
    const weights = len === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * weights[i];
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/**
 * Dinheiro BR preenchido à mão → centavos. Regra: ponto = milhar (removido),
 * vírgula = decimal. Cobre os casos reais: "100000" → 10000000; "50.000" →
 * 5000000; "10000" → 1000000; "5.000,000" → 500000 (vírgula com 3 dígitos é
 * anomalia de digitação — a aritmética total = entrada + parcelas confirma ou
 * derruba a leitura). Mais de uma vírgula ⇒ null.
 */
export function parseMoneyCentavos(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const s = raw.replace(/R\$/gi, "").replace(/[^\d.,]/g, "");
  if (!s || !/\d/.test(s)) return null;
  const noThousands = s.replace(/\./g, "");
  const parts = noThousands.split(",");
  if (parts.length > 2) return null;
  const intPart = parts[0] || "0";
  const decPart = parts[1] ?? "";
  const value = Number.parseFloat(`${intPart}.${decPart || "0"}`);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

// Valor por extenso ("Cem Mil reais") → centavos. Cobertura deliberadamente
// modesta (unidades/dezenas/centenas/mil/milhões): serve de confirmação extra
// do total no IRON; texto que não parseia devolve null e o check é pulado.
const EXTENSO: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6,
  sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
  quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17,
  dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40,
  cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400,
  quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800,
  novecentos: 900,
};

export function parseExtensoCentavos(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const words = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && w !== "e" && w !== "de" && w !== "reais" && w !== "real");
  if (words.length === 0) return null;
  let total = 0;
  let current = 0;
  for (const w of words) {
    if (w === "mil") {
      total += (current || 1) * 1000;
      current = 0;
    } else if (w === "milhao" || w === "milhoes") {
      total += (current || 1) * 1_000_000;
      current = 0;
    } else if (w in EXTENSO) {
      current += EXTENSO[w];
    } else {
      return null; // palavra desconhecida — extenso não confiável, pular check
    }
  }
  return (total + current) * 100;
}

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

/** "12/08/2026" ou "08 de maio de 2026" → "2026-08-12" | null. */
export function parseDateIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  const numeric = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  let day: number, month: number, year: number;
  if (numeric) {
    day = Number(numeric[1]);
    month = Number(numeric[2]);
    year = Number(numeric[3]);
  } else {
    const extenso = s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/^(\d{1,2}) de ([a-z]+) de (\d{4})$/);
    if (!extenso || !(extenso[2] in MONTHS)) return null;
    day = Number(extenso[1]);
    month = MONTHS[extenso[2]];
    year = Number(extenso[3]);
  }
  // Data de calendário real (31/02 etc. viraria erro de insert no Postgres).
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "12" capturado pela âncora de vigência → meses (1–120) | null. */
export function parseMeses(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 120 ? n : null;
}

// ---------------------------------------------------------------------------
// Extração por produto

// Data do fecho: exige ", <data>" logo depois de "Brasília[/DF]" — o endereço
// da BRL também contém "Brasília - DF" mas nunca seguido de data. Usa o ÚLTIMO
// match (o fecho fica no fim do contrato).
const DATE_RE =
  /Bras[ií]lia[\s/,-]*(?:DF)?[\s,]*((?:\d{1,2}\/\d{1,2}\/\d{4})|(?:\d{1,2}\s+de\s+[a-zçã]+\s+de\s+\d{4}))/gi;

function lastDateMatch(t: string): string | null {
  let last: string | null = null;
  for (const m of t.matchAll(DATE_RE)) last = m[1];
  return last;
}

interface Grabbed {
  fields: ExtractedFields;
  snippets: Record<string, string>;
  extensoTotal?: string | null;
}

function emptyFields(produto: Produto | null): ExtractedFields {
  return {
    produto,
    razao_social: null,
    cnpj: null,
    representante_nome: null,
    representante_email: null,
    representante_telefone: null,
    valor_total_centavos: null,
    entrada_centavos: null,
    parcelas_qtd: null,
    parcela_valor_centavos: null,
    forma_pagamento_descricao: null,
    data_contrato: null,
    vigencia_meses: null,
  };
}

function extractIron(t: string): Grabbed {
  const fields = emptyFields("iron");
  const snippets: Record<string, string> = {};
  const grab = (name: string, re: RegExp, group = 1): string | null => {
    const m = t.match(re);
    const value = m?.[group]?.trim() ?? null;
    if (value) snippets[name] = m![0].slice(0, 200);
    return value;
  };

  // Quadro rotulado do CESSIONÁRIO (cada rótulo delimita o anterior).
  fields.razao_social = grab("razao_social", /Nome da Empresa:\s*(.+?)\s*CNPJ Empresa:/i);
  const cnpjRaw = grab("cnpj", /CNPJ Empresa:\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i);
  fields.cnpj = cnpjRaw ? onlyDigits(cnpjRaw) : null;
  fields.representante_nome = grab(
    "representante_nome",
    /Nome do Cession[aá]rio:\s*(.+?)\s*CPF Cession[aá]rio:/i,
  );
  const telRaw = grab("representante_telefone", /Telefone:\s*(.+?)\s*E-?\s?mail:/i);
  fields.representante_telefone = toE164BrPhone(telRaw);
  const emailRaw = grab("representante_email", /E-?\s?mail:\s*(\S+@\S+)/i);
  fields.representante_email = emailRaw?.replace(/[.,;]$/, "") ?? null;

  // Cláusula 4ª: "O preço (investimento total) ... é de R$ 100000 (Cem Mil reais)"
  // Gap com `.` (não `[^()]`): o próprio anchor vem de "(investimento total)",
  // então o gap contém um ")".
  const totalMatch = t.match(/investimento total.{0,120}?R\$\s*([\d.,]+)\s*\(([^)]+)\)/i);
  let extensoTotal: string | null = null;
  if (totalMatch) {
    snippets.valor_total = totalMatch[0].slice(0, 200);
    fields.valor_total_centavos = parseMoneyCentavos(totalMatch[1]);
    extensoTotal = totalMatch[2];
  }

  // "4.2 ... a) 50.000; e b) 10 parcelas de 5.000,000"
  const pagamento = t.match(
    /a\)\s*(?:R\$\s*)?([\d.,]+)\s*[;.,]?\s*e\s*b\)\s*(\d{1,3})\s*(?:\([^)]*\)\s*)?parcelas de\s*(?:R\$\s*)?([\d.,]+)/i,
  );
  if (pagamento) {
    snippets.pagamento = pagamento[0].slice(0, 200);
    fields.entrada_centavos = parseMoneyCentavos(pagamento[1]);
    fields.parcelas_qtd = Number(pagamento[2]);
    fields.parcela_valor_centavos = parseMoneyCentavos(pagamento[3]);
    fields.forma_pagamento_descricao = pagamento[0].trim().slice(0, 300);
  }

  const dateRaw = lastDateMatch(t);
  if (dateRaw) snippets.data_contrato = dateRaw;
  fields.data_contrato = parseDateIso(dateRaw);

  // Parágrafo Sexto: "A validade deste contrato e acesso do CESSIONÁRIO à
  // PLATAFORMA ora contratado, será de 12 meses, a contar da cessão."
  fields.vigencia_meses = parseMeses(grab(
    "vigencia_meses",
    /validade deste contrato[^.]{0,120}?ser[aá] de\s*(\d{1,3})\s*(?:\([^)]+\)\s*)?meses/i,
  ));

  return { fields, snippets, extensoTotal };
}

function extractVanguard(t: string): Grabbed {
  const fields = emptyFields("vanguard");
  const snippets: Record<string, string> = {};

  // Delimita o bloco da CONTRATANTE: o texto antes ("de um lado, BRL ...")
  // contém o CNPJ e endereço da PRÓPRIA BRL — tudo fora do bloco é descartado.
  // Sem snippet do bloco: o trecho conteria CPF e endereço (não coletados).
  const blockMatch = t.match(/de outro lado,\s*(.+?denominada\s+CONTRATANTE)/i);
  const block = blockMatch?.[1] ?? "";

  const grab = (name: string, re: RegExp, group = 1): string | null => {
    const m = block.match(re);
    const value = m?.[group]?.trim() ?? null;
    if (value) snippets[name] = m![0].slice(0, 200);
    return value;
  };

  fields.razao_social = grab("razao_social", /^(.+?),\s*pessoa jur[ií]dica/i);
  const cnpjRaw = grab("cnpj", /CNPJ sob o n[ºo°.]*\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i);
  fields.cnpj = cnpjRaw ? onlyDigits(cnpjRaw) : null;
  // Snippet omitido — o trecho contém o CPF (não coletado).
  const rep = block.match(
    /representada?\s+(?:por\s+)?(.+?),\s*inscrit\w+\s+no\s+CPF/i,
  );
  if (rep) fields.representante_nome = rep[1].trim();
  // "e-mail" pode vir hifenizado pela quebra de linha ("e- mail").
  const emailRaw = grab("representante_email", /e-?\s?mail\s*:?\s*([^\s,;]+@[^\s,;]+)/i);
  fields.representante_email = emailRaw?.replace(/[.,;]$/, "") ?? null;
  fields.representante_telefone = toE164BrPhone(
    grab("representante_telefone", /telefone\s*:?\s*(\(?\d{2}\)?\s*\d{4,5}\s*-?\s*\d{4})/i),
  );
  // Cláusula 5.1 — âncora em "pagará" para não casar com as outras nove
  // ocorrências de "preço global" no contrato.
  const total = t.match(/pagar[aá][^.]{0,80}?pre[cç]o global[^.]{0,80}?de\s+(?:R\$\s*)?([\d.,]+)/i);
  if (total) {
    snippets.valor_total = total[0].slice(0, 200);
    fields.valor_total_centavos = parseMoneyCentavos(total[1]);
  }

  const entrada = t.match(/entrada de\s*(?:R\$\s*)?([\d.,]+)/i);
  if (entrada) {
    snippets.entrada = entrada[0].slice(0, 200);
    fields.entrada_centavos = parseMoneyCentavos(entrada[1]);
  }

  // "b) saldo remanescente de: 40000 em 10x no cartão." — o valor da parcela
  // não é declarado; deriva de saldo/qtd e a divisão tem que fechar exata.
  const saldo = t.match(
    /saldo remanescente de:?\s*(?:R\$\s*)?([\d.,]+)\s*em\s*(\d{1,3})\s*x\b\s*(.{0,60}?)[.;]/i,
  );
  if (saldo) {
    snippets.saldo = saldo[0].slice(0, 200);
    const saldoCentavos = parseMoneyCentavos(saldo[1]);
    const qtd = Number(saldo[2]);
    fields.parcelas_qtd = qtd;
    if (saldoCentavos !== null && qtd > 0 && saldoCentavos % qtd === 0) {
      fields.parcela_valor_centavos = saldoCentavos / qtd;
    }
    fields.forma_pagamento_descricao = saldo[0].trim().slice(0, 300);
  }

  const dateRaw = lastDateMatch(t);
  if (dateRaw) snippets.data_contrato = dateRaw;
  fields.data_contrato = parseDateIso(dateRaw);

  // Cláusula 3.2: "O acesso ao conteúdo do PROGRAMA será disponibilizado pelo
  // prazo de 12 (doze) meses, contados da efetiva liberação do acesso" — fora
  // do bloco da CONTRATANTE, então âncora no texto inteiro.
  const vigencia = t.match(
    /disponibilizado pelo prazo de\s*(\d{1,3})\s*(?:\([^)]+\)\s*)?meses[,\s]+contados/i,
  );
  if (vigencia) {
    snippets.vigencia_meses = vigencia[0].slice(0, 200);
    fields.vigencia_meses = parseMeses(vigencia[1]);
  }

  return { fields, snippets };
}

// ---------------------------------------------------------------------------
// Validação e veredicto

// Campos sem os quais a linha nunca vira `extracted` — exatamente o que a
// fase 4/5 consome (link de onboarding + provisionamento).
const REQUIRED: (keyof ExtractedFields)[] = [
  "produto",
  "razao_social",
  "cnpj",
  "representante_nome",
  "representante_email",
];

// Campos best-effort: ficam null sem derrubar o status; a ausência é
// registrada em raw.info.missing para o time financeiro/CS revisar.
const OPTIONAL: (keyof ExtractedFields)[] = [
  "representante_telefone",
  "valor_total_centavos",
  "entrada_centavos",
  "parcelas_qtd",
  "parcela_valor_centavos",
  "data_contrato",
  "vigencia_meses",
];

// Tolerância da aritmética: R$ 1,00 (arredondamentos de parcela).
const ARITHMETIC_TOLERANCE_CENTAVOS = 100;

export function extractContract(rawText: string): ExtractionResult {
  const t = rawText.replace(/\s+/g, " ").trim();
  const produto = detectProduto(t);

  if (produto === null) {
    return {
      status: "needs_review",
      fields: emptyFields(null),
      raw: {
        snippets: {},
        flags: { produto_conhecido: false },
        missing: ["produto"],
        info: { checks: {}, missing: [] },
      },
    };
  }

  const { fields, snippets, extensoTotal } =
    produto === "iron" ? extractIron(t) : extractVanguard(t);

  const flags: Record<string, boolean> = { produto_conhecido: true };
  const missing = REQUIRED.filter((k) => fields[k] === null || fields[k] === undefined);

  flags.cnpj_valido = fields.cnpj !== null && isValidCnpj(fields.cnpj);
  flags.cnpj_nao_e_da_brl = fields.cnpj !== null && fields.cnpj !== BRL_CNPJ;

  // ── Diagnóstico informativo (não bloqueia) ────────────────────────────────
  const checks: Record<string, boolean> = {};
  const infoMissing = OPTIONAL.filter((k) => fields[k] === null || fields[k] === undefined);

  // Aritmética entrada + parcelas×valor ≈ total: só avaliada quando os quatro
  // valores foram extraídos — pega normalização monetária errada.
  if (
    fields.valor_total_centavos !== null &&
    fields.entrada_centavos !== null &&
    fields.parcelas_qtd !== null &&
    fields.parcela_valor_centavos !== null
  ) {
    checks.aritmetica_fecha = Math.abs(
      fields.entrada_centavos + fields.parcelas_qtd * fields.parcela_valor_centavos -
        fields.valor_total_centavos,
    ) <= ARITHMETIC_TOLERANCE_CENTAVOS;
  }

  // Confirmação extra do IRON: total por extenso (quando parseia).
  if (extensoTotal) {
    const extensoCentavos = parseExtensoCentavos(extensoTotal);
    if (extensoCentavos !== null && fields.valor_total_centavos !== null) {
      checks.extenso_confere = Math.abs(extensoCentavos - fields.valor_total_centavos) <=
        ARITHMETIC_TOLERANCE_CENTAVOS;
    }
  }

  const allFlagsPass = Object.values(flags).every(Boolean);
  const status: ExtractionResult["status"] =
    missing.length === 0 && allFlagsPass ? "extracted" : "needs_review";

  return {
    status,
    fields,
    raw: { snippets, flags, missing, info: { checks, missing: infoMissing } },
  };
}
