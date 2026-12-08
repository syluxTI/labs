import { describe, expect, it } from "vitest";
import {
  COLUNAS_DO_CLIENTE,
  colunaDaTarefa,
  estadoDaProva,
  statusDaTarefa,
  tarefasDoCliente,
} from "@/lib/core/tarefas-do-plano";

const prova = (p: Partial<Parameters<typeof estadoDaProva>[0]> = {}) => ({
  evidence_status: null,
  evidence_note: null,
  evidence_url: null,
  evidence_file_paths: null,
  ...p,
});

describe("colunas do quadro", () => {
  it("status fora do quadro cai no Backlog", () => {
    expect(colunaDaTarefa("in_progress")).toBe("in_progress");
    expect(colunaDaTarefa("blocked")).toBe("pending");
    expect(colunaDaTarefa(null)).toBe("pending");
  });

  it("o cliente vê A fazer, Em execução, Concluídas e Recusadas — nunca o Backlog", () => {
    expect(COLUNAS_DO_CLIENTE.map((c) => c.rotulo)).toEqual([
      "A fazer",
      "Em execução",
      "Concluídas",
      "Recusadas",
    ]);
    const linhas = [
      { status: "pending" },
      { status: "in_review" },
      { status: "done" },
      { status: "blocked" },
    ];
    expect(tarefasDoCliente(linhas).map((l) => l.status)).toEqual([
      "in_review",
      "done",
    ]);
  });

  it("os nomes históricos do banco viram o rótulo da tela", () => {
    expect(statusDaTarefa("in_review").rotulo).toBe("A fazer");
    expect(statusDaTarefa("in_progress").rotulo).toBe("Em execução");
    expect(statusDaTarefa("algo-novo").rotulo).toBe("Planejada");
  });
});

describe("estado da prova", () => {
  it("o estado gravado vale", () => {
    expect(estadoDaProva(prova({ evidence_status: "approved" }))).toBe("approved");
  });

  it("prova antiga, sem estado mas com conteúdo, conta como enviada", () => {
    expect(estadoDaProva(prova({ evidence_note: "feito" }))).toBe("submitted");
    expect(estadoDaProva(prova({ evidence_file_paths: ["a.pdf"] }))).toBe("submitted");
  });

  it("sem conteúdo não há prova", () => {
    expect(estadoDaProva(prova({ evidence_file_paths: [] }))).toBeNull();
  });
});
