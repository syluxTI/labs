/**
 * Backfill das respostas do Typeform IRON em automations.onboarding_form_*.
 *
 * O onboarding do IRON era feito por Typeform antes da automação ClickSign
 * (fase 4). Este script traduz o export do Typeform para o MESMO formato de
 * storage que o formulário público grava hoje, para que as 147 respostas
 * apareçam na aba Onboarding do Hub (/hub#onboarding) junto com as novas.
 *
 * A tradução reusa as funções reais de src/pages/onboarding/onboarding-fields.ts
 * (normalizeFieldValue etc.) — o jsonb sai byte a byte no formato que a aba do
 * Hub e o provisionamento (fase 5) esperam.
 *
 * LINHAS-ESPELHO: onboarding_form_responses.document_key é PK **e** FK para
 * clicksign_contract_data → clicksign_signed_contracts, e a RPC de leitura
 * (list_onboarding_form_submissions) faz INNER JOIN nas três tabelas. Não há
 * como inserir só a resposta. O script cria a cadeia com
 * document_key = 'typeform-iron-<token da resposta>' e:
 *   - signed_contracts.storage_path aponta para um caminho que NÃO existe no
 *     bucket (não houve PDF de contrato por aqui);
 *   - contract_data.extraction_status = 'extracted' → o cron de extração
 *     (list_pending_contract_extractions: pending|failed) nunca pega a linha;
 *   - links.status = 'submitted' → a fila de envio de e-mail
 *     (list_pending_onboarding_sends: pending_send) nunca pega a linha.
 * Nenhuma outra UI lê as tabelas ClickSign.
 *
 * FIDELIDADE: normaliza quando é inequívoco (máscaras, E.164, opções de
 * select) e preserva o original numa chave `<campo>_original` sempre que a
 * normalização perde informação (RG truncado em 9, faturamento em texto
 * livre). As chaves fora de IRON_SECTIONS caem em "Outras respostas" na aba.
 *
 * Arquivos (foto, logo, cartão CNPJ) NÃO são enviados: só o nome do arquivo e
 * a URL do Typeform ficam registrados, para um upload posterior.
 *
 * Uso:
 *   python3 <scratchpad>/extract.py raw.json      # xlsx -> JSON cru
 *   npx vite-node scripts/backfill-iron-typeform.ts -- raw.json out.sql
 */
import "./node-browser-shim";
import { readFileSync, writeFileSync } from "node:fs";
import {
  IRON_SECTIONS,
  cpfDigits,
  isValidCPF,
  normalizeFieldValue,
  type FieldDef,
} from "../src/pages/onboarding/onboarding-fields";
import { cnpjDigits, isValidCNPJ } from "../src/lib/br-cnpj";
import { brPhoneToE164 } from "../src/lib/br-phone";

const FIELDS = new Map<string, FieldDef>();
for (const section of IRON_SECTIONS) for (const f of section.fields) FIELDS.set(f.id, f);

/** Coluna do export -> campo do formulário. null = tratada à parte. */
const COLUMN_TO_FIELD: Record<number, string | null> = {
  1: "nome_completo",
  2: "whatsapp",
  3: "email",
  4: "nome_cracha",
  5: "instagram",
  6: "sexo",
  7: "rg",
  8: "cpf",
  9: "contato_emergencia",
  10: "endereco",
  11: "endereco_complemento",
  12: "cidade",
  13: "estado",
  14: "cep",
  15: "pais",
  16: "data_nascimento",
  17: "estado_civil",
  18: "nome_conjuge",
  19: "idade_conjuge",
  20: "data_nascimento_conjuge",
  21: null, // 2º "Contato para emergência" (bloco família) -> chave extra
  22: null, // "Possui filhos?" -> derivado em qtd_filhos
  23: "filho1_nome",
  24: "filho1_nascimento",
  25: "filho2_nome",
  26: "filho2_nascimento",
  27: "filho3_nome",
  28: "filho3_nascimento",
  29: "filho4_nome",
  30: "filho4_nascimento",
  31: "hobbies",
  32: null, // foto (upload)
  33: "restricao_alimentar",
  34: "necessidade_especial",
  35: "esportes",
  36: "tamanho_camiseta",
  37: "numero_calcado",
  38: "estilo_musical",
  39: "nome_empresa",
  40: "telefone_empresa",
  41: "funcao_empresa",
  42: "qtd_colaboradores",
  43: "faturamento_ultimo_ano",
  44: "expectativa_faturamento",
  45: null, // logo (upload)
  46: "resumo_empresa",
  47: "empresa_endereco",
  48: "empresa_complemento",
  49: "empresa_cidade",
  50: "empresa_estado",
  51: "empresa_cep",
  52: "empresa_pais",
  53: "cnpj",
  54: "inscricao_estadual",
  55: null, // cartão CNPJ (upload)
  56: null, // "Emissão de NF" -> chave extra
};

const ESTADO_CIVIL_MAP: Record<string, string> = {
  solteiro: "Solteiro(a)",
  "solteiro(a)": "Solteiro(a)",
  casado: "Casado(a)",
  "casado(a)": "Casado(a)",
  "uniao estavel": "União estável",
  divorciado: "Divorciado(a)",
  "divorciado(a)": "Divorciado(a)",
  viuvo: "Viúvo(a)",
  "viuvo(a)": "Viúvo(a)",
};
const COM_CONJUGE = ["Casado(a)", "União estável"];
const QTD_FILHOS = ["Não tenho filhos", "1", "2", "3", "4 ou mais"];
const CAMISETA = ["PP", "P", "M", "G", "GG", "XG", "XXG"];

function deaccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** ISO do Typeform ("1981-10-28T00:00:00.000Z") -> "1981-10-28". */
function toIsoDate(raw: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim());
  return m ? m[1] : raw.trim();
}

/** Valor já escrito como dinheiro, sem texto solto. */
const MONEY_SHAPE =
  /^r?\$?\s*(\d{1,3}(\.\d{3})+(,\d{1,2})?|\d+([.,]\d{1,2})?)\s*$/i;

/** Sufixo que multiplica o número, e nada além dele ("2M", "62 milhões"). */
const MULTIPLIERS: [RegExp, number][] = [
  [/^(bilhao|bilhoes|bilhc?|bi|b)\b[\s.,!]*(de)?[\s.,!]*$/, 1_000_000_000],
  [/^(milhao|milhoes|milh|mlh|mm|mi|m)\b[\s.,!]*(de)?[\s.,!]*$/, 1_000_000],
  [/^(mil|k)\b[\s.,!]*(de)?[\s.,!]*$/, 1_000],
];

/**
 * Número bem formado — BR ("1.100.000", "4.427.787,41") ou US ("1,100,000",
 * "1200.00"). Separador fora do padrão é TYPO ("2.000000", "1.200,000",
 * "18.0000.000,00"): recusa, para não gravar um valor 1000x errado.
 */
function parseNumberToken(token: string): number | null {
  if (/^\d+$/.test(token)) return Number(token);
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(token))
    return Number(token.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(token))
    return Number(token.replace(/,/g, ""));
  if (/^\d+,\d{1,2}$/.test(token)) return Number(token.replace(",", "."));
  if (/^\d+\.\d{1,2}$/.test(token)) return Number(token);
  return null;
}

/**
 * Faturamento em texto livre -> reais inteiros (o formato de storage do campo
 * `moeda`). Devolve null sempre que houver qualquer ambiguidade: mais de um
 * número na frase, separador de milhar torto, ou sobra de texto que não seja
 * um multiplicador. Nunca usa parseBRLInteger direto — ele lê "62 milhões"
 * como 62 e "Começamos há 2 meses" como 2.
 */
function parseMoeda(raw: string): number | null {
  const s = deaccent(raw.trim().toLowerCase()).replace(/reais|r\$/g, " ");
  if (!s.trim()) return null;

  const numbers = s.match(/\d[\d.,]*\d|\d/g) ?? [];
  if (numbers.length !== 1) return null; // 0 = sem número; 2+ = ambíguo

  const base = parseNumberToken(numbers[0]);
  if (base === null || base < 0) return null;

  const rest = s.slice(s.indexOf(numbers[0]) + numbers[0].length).trim();
  if (!rest || /^[\s.,!]*$/.test(rest)) return Math.trunc(base);
  for (const [re, factor] of MULTIPLIERS) {
    if (re.test(rest)) return Math.trunc(base * factor);
  }
  return null; // sobrou texto ("2 meses", "12 anos") — não é dinheiro
}

interface Raw {
  token: string;
  cells: string[];
  attachments: Record<string, { url: string; nome: string; arquivo_local: string | null }>;
}

interface Built {
  token: string;
  respostas: Record<string, string>;
  email: string;
  nome: string;
  empresa: string;
  cnpj: string | null;
  cpf: string | null;
  telefone: string | null;
  endereco: string;
  startedAt: string;
  submittedAt: string;
  notes: string[];
}

function build(raw: Raw): Built {
  const c = raw.cells;
  const out: Record<string, string> = {};
  const notes: string[] = [];

  const put = (id: string, value: string) => {
    const v = (value ?? "").trim();
    if (!v) return;
    const field = FIELDS.get(id);
    out[id] = field ? normalizeFieldValue(field, v) : v;
    if (field && (field.format === "rg" || field.format === "cpf" || field.format === "cnpj" ||
      field.format === "cep") && out[id].replace(/\D/g, "").length < v.replace(/\D/g, "").length) {
      out[`${id}_original`] = v; // normalização truncou dígitos
      notes.push(`${id}: "${v}" truncado para "${out[id]}"`);
    }
  };

  for (const [colStr, id] of Object.entries(COLUMN_TO_FIELD)) {
    if (!id) continue;
    const col = Number(colStr);
    const rawValue = c[col] ?? "";
    if (!rawValue) continue;
    const field = FIELDS.get(id)!;

    if (field.type === "date") {
      put(id, toIsoDate(rawValue));
    } else if (field.format === "moeda") {
      const n = parseMoeda(rawValue);
      if (n === null) {
        out[`${id}_original`] = rawValue; // não vai no campo moeda: viraria "0,62"
        notes.push(`${id}: não interpretado -> "${rawValue}"`);
      } else {
        out[id] = String(n);
        if (!MONEY_SHAPE.test(rawValue)) {
          out[`${id}_original`] = rawValue;
          notes.push(`${id}: "${rawValue}" -> ${n}`);
        }
      }
    } else if (id === "estado_civil") {
      const mapped = ESTADO_CIVIL_MAP[deaccent(rawValue.toLowerCase()).replace(/\s+/g, " ").trim()];
      out[id] = mapped ?? rawValue;
      if (!mapped) notes.push(`estado_civil fora das opções: "${rawValue}"`);
    } else if (id === "tamanho_camiseta") {
      const hit = CAMISETA.find((o) => o.toLowerCase() === rawValue.trim().toLowerCase());
      out[id] = hit ?? rawValue;
      if (!hit) notes.push(`tamanho_camiseta em texto livre: "${rawValue}"`);
    } else {
      put(id, rawValue);
    }
  }

  // Filhos: o Typeform perguntava "Possui filhos?" + até 4 nomes; o formulário
  // atual usa qtd_filhos (que governa o showIf de cada filho).
  const filhos = [23, 25, 27, 29].filter((col) => (c[col] ?? "").trim()).length;
  out.qtd_filhos = QTD_FILHOS[Math.min(filhos, 4)];
  const possuiFilhos = (c[22] ?? "").trim();
  if (possuiFilhos.toLowerCase() === "sim" && filhos === 0) {
    out.possui_filhos_informado = possuiFilhos;
    notes.push('respondeu "Sim" em possui filhos mas não nomeou nenhum');
  }

  // Cônjuge respondido por quem não caiu em Casado(a)/União estável: o showIf
  // esconderia os campos na aba, então vai para "Outras respostas".
  if (!COM_CONJUGE.includes(out.estado_civil ?? "")) {
    for (const id of ["nome_conjuge", "idade_conjuge", "data_nascimento_conjuge"]) {
      if (out[id]) {
        out[`${id}_informado`] = out[id];
        delete out[id];
        notes.push(`${id} preenchido com estado civil "${out.estado_civil ?? "(vazio)"}"`);
      }
    }
  }

  // Perguntas do Typeform sem campo equivalente hoje.
  if (c[21]) out.contato_emergencia_2 = c[21];
  if (c[56]) out.emissao_nf = c[56];

  // Uploads: sem envio para o bucket nesta rodada — ficam o nome do arquivo e
  // a URL do Typeform, que o CS abre logado na conta do Typeform. A aba do Hub
  // renderiza `*_typeform_url` como âncora curta (ExtraValue).
  for (const [kind, att] of Object.entries(raw.attachments)) {
    out[`${kind}_arquivo`] = att.nome;
    out[`${kind}_typeform_url`] = att.url;
    if (!att.arquivo_local) notes.push(`${kind}: arquivo não encontrado no export`);
  }

  out.origem = "Typeform IRON (backfill)";
  out.typeform_response_id = raw.token;

  const cpf = cpfDigits(c[8] ?? "");
  const cnpj = cnpjDigits(c[53] ?? "");
  return {
    token: raw.token,
    respostas: out,
    email: out.email ?? "",
    nome: out.nome_completo ?? "",
    empresa: out.nome_empresa ?? "",
    cnpj: isValidCNPJ(cnpj) ? cnpj : null,
    cpf: isValidCPF(cpf) ? cpf : null,
    telefone: brPhoneToE164(c[2] ?? ""),
    endereco: [c[47], c[48], c[49], c[50], c[51]].filter(Boolean).join(", "),
    startedAt: c[58] ?? "",
    submittedAt: c[60] ?? c[58] ?? "",
    notes,
  };
}

// ─── SQL ────────────────────────────────────────────────────────────────────
const q = (v: string | null): string =>
  v === null || v === "" ? "null" : `'${v.replace(/'/g, "''")}'`;
const ts = (v: string): string => (v ? `'${v} +00'::timestamptz` : "now()");

function toSql(rows: Built[]): string {
  const parts: string[] = [
    "-- Backfill das respostas do Typeform IRON (gerado por scripts/backfill-iron-typeform.ts).",
    "-- Cadeia sintética: signed_contracts -> contract_data -> links -> responses.",
    "-- storage_path aponta para um caminho inexistente: não houve PDF de contrato.",
    "begin;",
    "",
  ];
  for (const r of rows) {
    const key = `typeform-iron-${r.token}`;
    parts.push(
      `-- ${r.nome || "(sem nome)"} — ${r.empresa || "(sem empresa)"}`,
      `insert into automations.clicksign_signed_contracts`,
      `  (document_key, storage_bucket, storage_path, downloaded_at)`,
      `values (${q(key)}, 'contratos-clicksign', ${q(`typeform-iron/${r.token}`)}, ${ts(r.submittedAt)})`,
      `on conflict (document_key) do nothing;`,
      // representante_cpf / endereco existem no ARQUIVO da migração 20260813120000
      // mas não na tabela (nem local, nem prod: a migração foi editada depois de
      // aplicada). CPF e endereço vão no jsonb das respostas, e só lá.
      `insert into automations.clicksign_contract_data`,
      `  (document_key, produto, razao_social, cnpj, representante_nome,`,
      `   representante_email, representante_telefone, extraction_status,`,
      `   extractor_version, extracted_at, extraction_raw, created_at)`,
      `values (${q(key)}, 'iron', ${q(r.empresa)}, ${q(r.cnpj)}, ${q(r.nome)},`,
      `   ${q(r.email)}, ${q(r.telefone)}, 'extracted',`,
      `   'typeform-backfill-v1', ${ts(r.submittedAt)},`,
      `   ${q(JSON.stringify({ origem: "typeform-iron", typeform_response_id: r.token, cpf: r.cpf, endereco: r.endereco }))}::jsonb,`,
      `   ${ts(r.startedAt)})`,
      `on conflict (document_key) do nothing;`,
      `insert into automations.onboarding_form_links`,
      `  (document_key, produto, email_destino, status, submitted_at, created_at)`,
      `values (${q(key)}, 'iron', ${r.email ? q(r.email) : "''"}, 'submitted', ${ts(r.submittedAt)}, ${ts(r.startedAt)})`,
      `on conflict (document_key) do nothing;`,
      `insert into automations.onboarding_form_responses (document_key, respostas, submitted_at)`,
      `values (${q(key)}, ${q(JSON.stringify(r.respostas))}::jsonb, ${ts(r.submittedAt)})`,
      `on conflict (document_key) do nothing;`,
      "",
    );
  }
  parts.push("commit;");
  return parts.join("\n");
}

// ─── main ───────────────────────────────────────────────────────────────────
const [inPath, outPath] = process.argv.slice(2).filter((a) => a !== "--");
const raw = JSON.parse(readFileSync(inPath, "utf8")) as { responses: Raw[] };
const built = raw.responses.map(build);
writeFileSync(outPath, toSql(built));

const report = built.flatMap((b) => b.notes.map((n) => `${b.token}  ${b.nome}: ${n}`));
writeFileSync(outPath.replace(/\.sql$/, "") + "-report.txt", report.join("\n"));
console.log(`${built.length} respostas -> ${outPath}`);
console.log(`${report.length} observações -> ${outPath.replace(/\.sql$/, "")}-report.txt`);
console.log(`sem e-mail: ${built.filter((b) => !b.email).length}`);
console.log(`CNPJ válido: ${built.filter((b) => b.cnpj).length}/${built.length}`);
console.log(`CPF válido: ${built.filter((b) => b.cpf).length}/${built.length}`);
