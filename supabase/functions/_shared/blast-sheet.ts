// Leitura da planilha de contatos do whatsapp-blast.
//
// Vive fora de whatsapp-blast/index.ts (que chama Deno.serve no topo) para
// poder ser testada — é a etapa onde um erro silencioso custa mais caro: um
// cabeçalho não reconhecido não quebra nada, apenas importa ZERO contatos, e a
// função responde "ok" como se a campanha tivesse sido carregada.

import * as XLSX from "https://esm.sh/xlsx@0.18.5";
import { normalizeBrPhone } from "./whatsapp.ts";

export interface ParsedRow {
  nome: string | null;
  phone: string;
}

export interface ParseResult {
  rows: ParsedRow[];
  /** Linhas com algo no campo telefone que não virou um número BR válido. */
  skippedInvalid: number;
  /** Índice (0-based) da linha de cabeçalho encontrada; null = não encontrada. */
  headerRow: number | null;
  sheet: string | null;
}

/** Minúsculas, sem acento e sem espaços nas pontas — para casar cabeçalhos. */
function norm(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

// Sinônimos aceitos de cabeçalho. As planilhas vêm de origens diferentes
// (exportação de evento, CRM, lista manual), então o nome da coluna varia:
// "Participante" numa lista de presença, "nome" num export de CRM.
const NAME_KEYS = ["nome", "name", "participante", "contato", "cliente", "aluno"];
const PHONE_KEYS = ["telefone", "phone", "celular", "whatsapp", "fone", "tel"];

export interface HeaderMatch {
  index: number;
  nameCol: number | null;
  phoneCol: number;
}

/**
 * Acha a linha de cabeçalho de verdade.
 *
 * Planilhas exportadas costumam abrir com um título mesclado e uma linha em
 * branco antes do cabeçalho — foi o caso da lista de presença do Salus, cuja
 * linha 1 é "Lista de Presença Cruzada — ...". Assumir que o cabeçalho é a
 * primeira linha faz o parser ler o título como cabeçalho e importar nada.
 *
 * Por isso varremos as primeiras linhas atrás da primeira que tenha uma coluna
 * de telefone reconhecível; a de nome é opcional (dá para disparar sem nome).
 */
export function findHeaderRow(rows: unknown[][], scanLimit = 20): HeaderMatch | null {
  const limit = Math.min(rows.length, scanLimit);
  for (let i = 0; i < limit; i++) {
    const cells = (rows[i] ?? []).map(norm);
    const phoneCol = cells.findIndex((c) => PHONE_KEYS.includes(c));
    if (phoneCol === -1) continue;
    const nameCol = cells.findIndex((c) => NAME_KEYS.includes(c));
    return { index: i, nameCol: nameCol === -1 ? null : nameCol, phoneCol };
  }
  return null;
}

/**
 * Extrai (nome, telefone) da primeira aba que tiver um cabeçalho reconhecível.
 *
 * Varrer todas as abas importa porque a aba de dados nem sempre é a primeira —
 * e uma aba "Resumo" no início faria a leitura devolver zero contatos.
 */
export function parseWorkbook(wb: XLSX.WorkBook): ParseResult {
  for (const sheetName of wb.SheetNames) {
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], {
      header: 1,
      defval: "",
      blankrows: true,
    });
    const header = findHeaderRow(grid);
    if (!header) continue;

    const rows: ParsedRow[] = [];
    let skippedInvalid = 0;
    for (const raw of grid.slice(header.index + 1)) {
      const tel = String(raw?.[header.phoneCol] ?? "").trim();
      const nome = header.nameCol === null
        ? ""
        : String(raw?.[header.nameCol] ?? "").trim();
      const phone = normalizeBrPhone(tel);
      if (!phone) {
        if (tel) skippedInvalid++;
        continue;
      }
      rows.push({ nome: nome || null, phone });
    }
    return { rows, skippedInvalid, headerRow: header.index, sheet: sheetName };
  }
  return { rows: [], skippedInvalid: 0, headerRow: null, sheet: null };
}

export function parseSheet(buf: ArrayBuffer): ParseResult {
  return parseWorkbook(XLSX.read(new Uint8Array(buf), { type: "array" }));
}
