import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { conflitoDe, hora } from "./conflitos.ts";

// Transferência em lote: a reunião só fica com quem tem se o destino já tiver
// algo SOBREPOSTO no horário.

const reuniao = { data: "2026-10-22", inicio: "14:00:00", fim: "15:00:00" };
const c = (inicio: string, fim: string, data = "2026-10-22") => ({ data, inicio, fim, descricao: `${inicio}-${fim}` });

Deno.test("conflitoDe: sobreposição parcial ou total conflita", () => {
  assertEquals(conflitoDe(reuniao, [c("14:30:00", "15:30:00")])?.descricao, "14:30:00-15:30:00");
  assertEquals(conflitoDe(reuniao, [c("13:00:00", "17:00:00")])?.descricao, "13:00:00-17:00:00");
  assertEquals(conflitoDe(reuniao, [c("14:00:00", "15:00:00")])?.descricao, "14:00:00-15:00:00");
});

Deno.test("conflitoDe: encostar não conflita (termina 14h × começa 14h)", () => {
  assertEquals(conflitoDe(reuniao, [c("13:00:00", "14:00:00"), c("15:00:00", "16:00:00")]), null);
});

Deno.test("conflitoDe: outro dia não conflita", () => {
  assertEquals(conflitoDe(reuniao, [c("14:00:00", "15:00:00", "2026-10-23")]), null);
});

Deno.test("conflitoDe: aceita HH:MM e HH:MM:SS misturados", () => {
  assertEquals(conflitoDe({ ...reuniao, inicio: "14:00", fim: "15:00" }, [c("14:59:00", "16:00:00")])?.descricao, "14:59:00-16:00:00");
  assertEquals(conflitoDe(reuniao, [c("15:00", "16:00")]), null);
});

Deno.test("hora: corta os segundos", () => {
  assertEquals(hora("09:30:00"), "09:30");
});
