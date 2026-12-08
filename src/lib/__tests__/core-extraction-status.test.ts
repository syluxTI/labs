/**
 * A regra que decide se uma extração de entrevista está viva ou travada.
 *
 * O caso que originou isto: a entrevista do dono da Vitacow ficou
 * `processing` de 20/07 em diante porque o worker morreu no wall-clock antes
 * de gravar `failed`. Com o botão de re-extrair escondido em `processing` e os
 * dois caminhos de retry pulando `processing`, a reunião não tinha saída.
 */
import { describe, it, expect } from "vitest";
import {
  CORE_EXTRACTION_STALE_MS,
  isExtractionRunning,
  isExtractionStale,
} from "@/lib/core-extraction-status";

const NOW = new Date("2026-08-06T12:00:00Z").getTime();
const agoMs = (ms: number) => new Date(NOW - ms).toISOString();

describe("isExtractionStale", () => {
  it("não considera travado nada que não seja processing", () => {
    for (const status of ["pending", "ready", "failed", null, undefined]) {
      expect(isExtractionStale(status, agoMs(CORE_EXTRACTION_STALE_MS * 10), NOW))
        .toBe(false);
    }
  });

  it("processing recente está vivo, não travado", () => {
    expect(isExtractionStale("processing", agoMs(30_000), NOW)).toBe(false);
    expect(isExtractionRunning("processing", agoMs(30_000), NOW)).toBe(true);
  });

  it("processing além do limite é corrida morta", () => {
    const old = agoMs(CORE_EXTRACTION_STALE_MS + 1_000);
    expect(isExtractionStale("processing", old, NOW)).toBe(true);
    expect(isExtractionRunning("processing", old, NOW)).toBe(false);
  });

  it("é o caso Vitacow: processing de duas semanas atrás libera o botão", () => {
    const duasSemanas = agoMs(14 * 24 * 60 * 60 * 1000);
    expect(isExtractionStale("processing", duasSemanas, NOW)).toBe(true);
  });

  it("processing sem started_at conta como travado", () => {
    // Linhas anteriores à coluna `extraction_started_at` — todas de corridas
    // que já acabaram, senão não estariam gravadas há tempo suficiente pra
    // essa migração ter rodado por cima.
    expect(isExtractionStale("processing", null, NOW)).toBe(true);
    expect(isExtractionRunning("processing", null, NOW)).toBe(false);
  });

  it("started_at ilegível é tratado como travado, não como vivo", () => {
    // Errar pro lado de "travado" devolve o controle ao humano; errar pro
    // lado de "vivo" reproduz o deadlock.
    expect(isExtractionStale("processing", "não é data", NOW)).toBe(true);
  });

  it("no exato limite ainda está rodando", () => {
    const noLimite = agoMs(CORE_EXTRACTION_STALE_MS);
    expect(isExtractionStale("processing", noLimite, NOW)).toBe(false);
    expect(isExtractionRunning("processing", noLimite, NOW)).toBe(true);
  });

  it("o limite cobre o pior caso legítimo (wall-clock de 400s)", () => {
    expect(CORE_EXTRACTION_STALE_MS).toBeGreaterThan(400_000);
  });
});
