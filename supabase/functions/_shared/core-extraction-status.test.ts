import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  CORE_EXTRACTION_STALE_MS,
  extractableStatusFilter,
  isExtractionRunning,
  staleCutoffIso,
} from "./core-extraction-status.ts";

const NOW = new Date("2026-08-06T12:00:00Z").getTime();
const agoIso = (ms: number) => new Date(NOW - ms).toISOString();

Deno.test("isExtractionRunning: corrida recente conta como viva", () => {
  assertEquals(isExtractionRunning("processing", agoIso(30_000), NOW), true);
});

Deno.test("isExtractionRunning: corrida além do limite não é viva", () => {
  assertEquals(
    isExtractionRunning("processing", agoIso(CORE_EXTRACTION_STALE_MS + 1), NOW),
    false,
  );
});

Deno.test("isExtractionRunning: sem started_at nunca bloqueia o retry", () => {
  // São as linhas anteriores à coluna. Tratá-las como vivas era o deadlock.
  assertEquals(isExtractionRunning("processing", null, NOW), false);
});

Deno.test("isExtractionRunning: só processing conta", () => {
  for (const s of ["pending", "ready", "failed", null]) {
    assertEquals(isExtractionRunning(s, agoIso(1_000), NOW), false);
  }
});

Deno.test("staleCutoffIso volta o limite no passado", () => {
  assertEquals(
    staleCutoffIso(NOW),
    new Date(NOW - CORE_EXTRACTION_STALE_MS).toISOString(),
  );
});

Deno.test("extractableStatusFilter cobre os quatro casos elegíveis", () => {
  const f = extractableStatusFilter(NOW);
  assertStringIncludes(f, "extraction_status.is.null");
  assertStringIncludes(f, "extraction_status.in.(pending,failed)");
  assertStringIncludes(
    f,
    "and(extraction_status.eq.processing,extraction_started_at.is.null)",
  );
  assertStringIncludes(f, `extraction_started_at.lt."${staleCutoffIso(NOW)}"`);
});

Deno.test("extractableStatusFilter: nada de vírgula solta dentro do timestamp", () => {
  // O PostgREST separa as cláusulas do `or()` por vírgula; um valor com
  // vírgula não escapada quebraria o parse e o filtro viraria outra coisa.
  const f = extractableStatusFilter(NOW);
  assert(!staleCutoffIso(NOW).includes(","));
  assertEquals(f.split("),").length <= f.split(",").length, true);
});
