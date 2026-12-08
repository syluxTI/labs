import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { ClientProvider, useClient } from "../ClientContext";
import { ReactNode } from "react";

function wrapper({ children }: { children: ReactNode }) {
  return <ClientProvider>{children}</ClientProvider>;
}

describe("ClientContext", () => {
  // ─── useClient outside provider ───────────────────────────────

  it("throws when used outside ClientProvider", () => {
    expect(() => {
      renderHook(() => useClient());
    }).toThrow("useClient must be used within a ClientProvider");
  });

  // ─── Initial state ────────────────────────────────────────────

  it("provides initial entrada state", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    expect(result.current.state.clientName).toBe("João Silva");
    expect(result.current.state.onboardingStatus).toBe("pending");
    expect(result.current.state.scheduledDate).toBeNull();
    expect(result.current.state.currentStep).toBe(1);
    expect(result.current.state.simulationMode).toBe("entrada");
    expect(result.current.state.diagnosticoEmAndamento).toBeNull();
  });

  it("starts with zero diagnostico progress for all pilars", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    const progress = result.current.state.diagnosticoProgress;
    expect(progress.compliance).toBe(0);
    expect(progress.pessoas).toBe(0);
    expect(progress.financeiro).toBe(0);
    expect(progress.vendas).toBe(0);
    expect(progress.processos).toBe(0);
    expect(progress.marketing).toBe(0);
  });

  // ─── setOnboardingStatus ──────────────────────────────────────

  it("sets onboarding to completed with step 2 when diagnostics are not all 100%", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.setOnboardingStatus("completed");
    });

    expect(result.current.state.onboardingStatus).toBe("completed");
    expect(result.current.state.currentStep).toBe(2);
  });

  it("sets onboarding to completed with step 3 when all diagnostics are 100%", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    // First set all diagnostics to 100%
    act(() => {
      result.current.updateDiagnosticoProgress("compliance", 100);
      result.current.updateDiagnosticoProgress("pessoas", 100);
      result.current.updateDiagnosticoProgress("financeiro", 100);
      result.current.updateDiagnosticoProgress("vendas", 100);
      result.current.updateDiagnosticoProgress("processos", 100);
      result.current.updateDiagnosticoProgress("marketing", 100);
    });

    act(() => {
      result.current.setOnboardingStatus("completed");
    });

    expect(result.current.state.onboardingStatus).toBe("completed");
    expect(result.current.state.currentStep).toBe(3);
  });

  it("sets onboarding to non-completed status with step 1", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.setOnboardingStatus("awaiting");
    });

    expect(result.current.state.onboardingStatus).toBe("awaiting");
    expect(result.current.state.currentStep).toBe(1);
  });

  // ─── setScheduledDate ─────────────────────────────────────────

  it("sets scheduled date and changes status to scheduled", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.setScheduledDate("10/03/2026");
    });

    expect(result.current.state.scheduledDate).toBe("10/03/2026");
    expect(result.current.state.onboardingStatus).toBe("scheduled");
  });

  // ─── updateDiagnosticoProgress ────────────────────────────────

  it("updates diagnostico progress for a single pilar", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.updateDiagnosticoProgress("pessoas", 50);
    });

    expect(result.current.state.diagnosticoProgress.pessoas).toBe(50);
  });

  it("sets currentStep to 3 when last pilar hits 100%", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.updateDiagnosticoProgress("compliance", 100);
      result.current.updateDiagnosticoProgress("pessoas", 100);
      result.current.updateDiagnosticoProgress("financeiro", 100);
      result.current.updateDiagnosticoProgress("vendas", 100);
      result.current.updateDiagnosticoProgress("processos", 100);
    });

    // Not all complete yet
    expect(result.current.state.currentStep).toBe(1);

    act(() => {
      result.current.updateDiagnosticoProgress("marketing", 100);
    });

    expect(result.current.state.currentStep).toBe(3);
  });

  // ─── saveDiagnosticoPosition ──────────────────────────────────

  it("saves diagnostico position with current date", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.saveDiagnosticoPosition("pessoas", 2, 3, { "p-1": "answer" });
    });

    const em = result.current.state.diagnosticoEmAndamento;
    expect(em).not.toBeNull();
    expect(em!.pilarId).toBe("pessoas");
    expect(em!.blocoIndex).toBe(2);
    expect(em!.perguntaIndex).toBe(3);
    expect(em!.respostas).toEqual({ "p-1": "answer" });
    expect(em!.ultimaAtualizacao).toBeTruthy();
  });

  // ─── clearDiagnosticoEmAndamento ──────────────────────────────

  it("clears diagnostico em andamento", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.saveDiagnosticoPosition("pessoas", 0, 0, {});
    });
    expect(result.current.state.diagnosticoEmAndamento).not.toBeNull();

    act(() => {
      result.current.clearDiagnosticoEmAndamento();
    });
    expect(result.current.state.diagnosticoEmAndamento).toBeNull();
  });

  // ─── simulateOnboardingComplete ───────────────────────────────

  it("simulates onboarding complete with step 2", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.simulateOnboardingComplete();
    });

    expect(result.current.state.onboardingStatus).toBe("completed");
    expect(result.current.state.currentStep).toBe(2);
  });

  // ─── setSimulationMode ────────────────────────────────────────

  it("switches to dia_a_dia mode with all progress at 100%", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.setSimulationMode("dia_a_dia");
    });

    expect(result.current.state.simulationMode).toBe("dia_a_dia");
    expect(result.current.state.onboardingStatus).toBe("completed");
    expect(result.current.state.currentStep).toBe(5);
    expect(
      Object.values(result.current.state.diagnosticoProgress).every((p) => p === 100)
    ).toBe(true);
  });

  it("switches back to entrada mode resetting state", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.setSimulationMode("dia_a_dia");
    });
    act(() => {
      result.current.setSimulationMode("entrada");
    });

    expect(result.current.state.simulationMode).toBe("entrada");
    expect(result.current.state.onboardingStatus).toBe("pending");
    expect(result.current.state.currentStep).toBe(1);
  });

  // ─── resetState ───────────────────────────────────────────────

  it("resets to initial entrada state", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    // Make some changes
    act(() => {
      result.current.setSimulationMode("dia_a_dia");
    });
    act(() => {
      result.current.resetState();
    });

    expect(result.current.state.simulationMode).toBe("entrada");
    expect(result.current.state.onboardingStatus).toBe("pending");
    expect(result.current.state.currentStep).toBe(1);
  });

  // ─── toggleAcao ───────────────────────────────────────────────

  it("toggles an acao from false to true and sets dataConclusao", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.toggleAcao("obj-1", "ac-1-1");
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    const acao = obj.acoes.find((a) => a.id === "ac-1-1")!;
    expect(acao.concluida).toBe(true);
    expect(acao.dataConclusao).toBeTruthy();
  });

  it("toggles an acao from true to false and clears dataConclusao", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    // Toggle on
    act(() => {
      result.current.toggleAcao("obj-1", "ac-1-1");
    });
    // Toggle off
    act(() => {
      result.current.toggleAcao("obj-1", "ac-1-1");
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    const acao = obj.acoes.find((a) => a.id === "ac-1-1")!;
    expect(acao.concluida).toBe(false);
    expect(acao.dataConclusao).toBeNull();
  });

  it("updates objetivo status to em_andamento when some acoes are done", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.toggleAcao("obj-1", "ac-1-1");
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    expect(obj.status).toBe("em_andamento");
  });

  it("updates objetivo status to concluido when all acoes are done", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    const obj1 = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    const acaoIds = obj1.acoes.map((a) => a.id);

    act(() => {
      for (const acaoId of acaoIds) {
        result.current.toggleAcao("obj-1", acaoId);
      }
    });

    const updated = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    expect(updated.status).toBe("concluido");
  });

  it("updates objetivo status to nao_iniciado when all acoes are unchecked", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    // Toggle on then off
    act(() => {
      result.current.toggleAcao("obj-1", "ac-1-1");
    });
    act(() => {
      result.current.toggleAcao("obj-1", "ac-1-1");
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    expect(obj.status).toBe("nao_iniciado");
  });

  // ─── updateKeyResultValue ─────────────────────────────────────

  it("updates key result value and appends to history", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.updateKeyResultValue("obj-1", "kr-1-1", 5);
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    const kr = obj.keyResults.find((k) => k.id === "kr-1-1")!;
    expect(kr.valorAtual).toBe(5);
    expect(kr.historico).toHaveLength(1);
    expect(kr.historico[0].valor).toBe(5);
    expect(kr.historico[0].data).toBeTruthy();
  });

  it("appends multiple history entries", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.updateKeyResultValue("obj-1", "kr-1-1", 3);
    });
    act(() => {
      result.current.updateKeyResultValue("obj-1", "kr-1-1", 6);
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    const kr = obj.keyResults.find((k) => k.id === "kr-1-1")!;
    expect(kr.valorAtual).toBe(6);
    expect(kr.historico).toHaveLength(2);
  });

  // ─── addNota ──────────────────────────────────────────────────

  it("adds a nota to an objetivo", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.addNota("obj-1", "Reunião produtiva");
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    expect(obj.notas).toHaveLength(1);
    expect(obj.notas[0].texto).toBe("Reunião produtiva");
    expect(obj.notas[0].data).toBeTruthy();
  });

  it("appends multiple notas", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.addNota("obj-1", "Nota 1");
    });
    act(() => {
      result.current.addNota("obj-1", "Nota 2");
    });

    const obj = result.current.state.planejamento.objetivos.find((o) => o.id === "obj-1")!;
    expect(obj.notas).toHaveLength(2);
  });

  // ─── updateIndicadores ────────────────────────────────────────

  it("adds new indicadores for a new month", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.updateIndicadores("Jan 2026", { faturamento: 200000, nps: 50, clientes: 80 });
    });

    const indicadores = result.current.state.planejamento.indicadoresMensais;
    const jan = indicadores.find((i) => i.mes === "Jan 2026");
    expect(jan).toBeDefined();
    expect(jan!.faturamento).toBe(200000);
    expect(jan!.nps).toBe(50);
    expect(jan!.clientes).toBe(80);
  });

  it("provides defaults for missing indicador fields", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.updateIndicadores("Mar 2026", { faturamento: 300000 });
    });

    const indicadores = result.current.state.planejamento.indicadoresMensais;
    const mar = indicadores.find((i) => i.mes === "Mar 2026");
    expect(mar).toBeDefined();
    expect(mar!.faturamento).toBe(300000);
    expect(mar!.nps).toBe(0);
    expect(mar!.clientes).toBe(0);
  });

  it("updates existing month indicadores", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    // Add first
    act(() => {
      result.current.updateIndicadores("Jan 2026", { faturamento: 200000, nps: 50, clientes: 80 });
    });
    // Update
    act(() => {
      result.current.updateIndicadores("Jan 2026", { faturamento: 250000 });
    });

    const indicadores = result.current.state.planejamento.indicadoresMensais;
    const jan = indicadores.find((i) => i.mes === "Jan 2026");
    expect(jan!.faturamento).toBe(250000);
    // Should preserve other fields from the original
    expect(jan!.nps).toBe(50);
  });

  // ─── Dia a Dia mode state ─────────────────────────────────────

  it("dia_a_dia mode has pre-populated indicadores and objectives with progress", () => {
    const { result } = renderHook(() => useClient(), { wrapper });

    act(() => {
      result.current.setSimulationMode("dia_a_dia");
    });

    const plan = result.current.state.planejamento;
    expect(plan.indicadoresMensais.length).toBeGreaterThan(0);

    // obj-1 should be concluido
    const obj1 = plan.objetivos.find((o) => o.id === "obj-1")!;
    expect(obj1.status).toBe("concluido");
    expect(obj1.acoes.every((a) => a.concluida)).toBe(true);
    expect(obj1.notas.length).toBeGreaterThan(0);

    // obj-2 should be em_andamento
    const obj2 = plan.objetivos.find((o) => o.id === "obj-2")!;
    expect(obj2.status).toBe("em_andamento");
  });
});
