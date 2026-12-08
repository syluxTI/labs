import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import * as XLSX from "https://esm.sh/xlsx@0.18.5";
import { findHeaderRow, parseWorkbook } from "./blast-sheet.ts";

function wbFrom(sheets: Record<string, unknown[][]>): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  for (const [name, grid] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(grid), name);
  }
  return wb;
}

// Formato real da lista de presença do Salus (docs/lista_presenca_cruzada_1):
// título mesclado na linha 1, linha 2 em branco, cabeçalho só na linha 3.
// Antes da detecção de cabeçalho isso importava ZERO contatos em silêncio.
Deno.test("parseWorkbook: cabeçalho depois de título e linha em branco", () => {
  const wb = wbFrom({
    "Lista Cruzada": [
      ["Lista de Presença Cruzada — Listas 24, 25 e 26", "", "", ""],
      ["", "", "", ""],
      ["Participante", "CPF/CNPJ", "Telefone", "E-mail"],
      ["Adriana Gama Neri", "256868107", "5561991123224", "a@x.com"],
      ["Bruno Silva", "111", "(61) 99123-4567", "b@x.com"],
    ],
  });
  const r = parseWorkbook(wb);
  assertEquals(r.headerRow, 2);
  assertEquals(r.sheet, "Lista Cruzada");
  assertEquals(r.rows, [
    { nome: "Adriana Gama Neri", phone: "5561991123224" },
    { nome: "Bruno Silva", phone: "5561991234567" },
  ]);
  assertEquals(r.skippedInvalid, 0);
});

// A aba de dados nem sempre é a primeira: varrer só a primeira devolveria zero.
Deno.test("parseWorkbook: encontra a aba de dados mesmo se não for a primeira", () => {
  const wb = wbFrom({
    Resumo: [["Total de registros", 595], ["Excluídos", 382]],
    Contatos: [["nome", "telefone"], ["Ana", "61999999999"]],
  });
  const r = parseWorkbook(wb);
  assertEquals(r.sheet, "Contatos");
  assertEquals(r.rows, [{ nome: "Ana", phone: "5561999999999" }]);
});

Deno.test("findHeaderRow: aceita sinônimos e ignora acento/caixa", () => {
  assertEquals(findHeaderRow([["NOME", "Telefone"]]), { index: 0, nameCol: 0, phoneCol: 1 });
  assertEquals(findHeaderRow([["Participante", "Celular"]]), { index: 0, nameCol: 0, phoneCol: 1 });
  assertEquals(findHeaderRow([["e-mail", "WhatsApp", "Contato"]]), { index: 0, nameCol: 2, phoneCol: 1 });
});

// Sem coluna de telefone não há campanha possível — melhor devolver vazio
// explícito (headerRow null) do que adivinhar uma coluna.
Deno.test("parseWorkbook: sem coluna de telefone devolve vazio explícito", () => {
  const r = parseWorkbook(wbFrom({ S: [["nome", "email"], ["Ana", "a@x.com"]] }));
  assertEquals(r.headerRow, null);
  assertEquals(r.sheet, null);
  assertEquals(r.rows.length, 0);
});

// Telefone impossível de normalizar conta como skippedInvalid; célula vazia não
// conta (linha em branco no fim da planilha não é erro de dado).
Deno.test("parseWorkbook: separa telefone inválido de célula vazia", () => {
  const r = parseWorkbook(wbFrom({
    S: [["nome", "telefone"], ["Ana", "123"], ["Vazio", ""], ["Bia", "61999999999"]],
  }));
  assertEquals(r.rows, [{ nome: "Bia", phone: "5561999999999" }]);
  assertEquals(r.skippedInvalid, 1);
});

Deno.test("parseWorkbook: linha sem nome ainda é importada", () => {
  const r = parseWorkbook(wbFrom({ S: [["nome", "telefone"], ["", "61999999999"]] }));
  assertEquals(r.rows, [{ nome: null, phone: "5561999999999" }]);
});
