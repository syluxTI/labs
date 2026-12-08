import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAiFieldValidation } from "../useAiFieldValidation";

const mockInvoke = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
  },
}));

describe("useAiFieldValidation", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
  });

  it("valor vazio: não chama a IA e retorna inválido com estado idle", async () => {
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    let outcome: { valid: boolean; message?: string };
    await act(async () => {
      outcome = await result.current.validate("   ");
    });
    expect(outcome!.valid).toBe(false);
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(result.current.validation.state).toBe("idle");
  });

  it("IA aprova: estado valid e chamada com o valor trimado", async () => {
    mockInvoke.mockResolvedValue({ data: { valid: true, reason: "" }, error: null });
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    await act(async () => {
      const outcome = await result.current.validate("  Consultoria de TI  ");
      expect(outcome.valid).toBe(true);
    });
    expect(mockInvoke).toHaveBeenCalledWith("fn", { body: { value: "Consultoria de TI" } });
    expect(result.current.validation.state).toBe("valid");
  });

  it("IA rejeita: estado invalid com a mensagem da IA", async () => {
    mockInvoke.mockResolvedValue({
      data: { valid: false, reason: "Descreva melhor seu produto." },
      error: null,
    });
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    await act(async () => {
      const outcome = await result.current.validate("asdf asdf");
      expect(outcome.valid).toBe(false);
      expect(outcome.message).toBe("Descreva melhor seu produto.");
    });
    expect(result.current.validation).toEqual({
      state: "invalid",
      message: "Descreva melhor seu produto.",
    });
  });

  it("fail-open: erro da função edge não bloqueia (valid=true, estado idle)", async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error("boom") });
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    await act(async () => {
      const outcome = await result.current.validate("Hambúrgueres artesanais");
      expect(outcome.valid).toBe(true);
    });
    expect(result.current.validation.state).toBe("idle");
  });

  it("fail-open: exceção de rede não bloqueia (valid=true, estado idle)", async () => {
    mockInvoke.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    await act(async () => {
      const outcome = await result.current.validate("Hambúrgueres artesanais");
      expect(outcome.valid).toBe(true);
    });
    expect(result.current.validation.state).toBe("idle");
  });

  it("ensureValid reaproveita o veredito do mesmo valor sem nova chamada", async () => {
    mockInvoke.mockResolvedValue({ data: { valid: false, reason: "Muito vago." }, error: null });
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    await act(async () => {
      await result.current.validate("vendas");
    });
    await act(async () => {
      const outcome = await result.current.ensureValid("vendas ");
      expect(outcome).toEqual({ valid: false, message: "Muito vago." });
    });
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });

  it("ensureValid valida de novo quando o valor mudou", async () => {
    mockInvoke.mockResolvedValue({ data: { valid: true }, error: null });
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    await act(async () => {
      await result.current.validate("Aulas de yoga online");
    });
    await act(async () => {
      await result.current.ensureValid("Aulas de pilates online");
    });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });

  it("ensureValid aguarda a checagem em andamento do mesmo valor (blur + clique)", async () => {
    let resolveInvoke!: (v: unknown) => void;
    mockInvoke.mockReturnValue(new Promise((r) => { resolveInvoke = r; }));
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    let blurPromise!: Promise<{ valid: boolean; message?: string }>;
    act(() => {
      blurPromise = result.current.validate("Roupas femininas plus size");
    });
    expect(result.current.validation.state).toBe("checking");
    let submitOutcome!: { valid: boolean; message?: string };
    await act(async () => {
      const submitPromise = result.current.ensureValid("Roupas femininas plus size");
      resolveInvoke({ data: { valid: true }, error: null });
      submitOutcome = await submitPromise;
      await blurPromise;
    });
    expect(submitOutcome.valid).toBe(true);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(result.current.validation.state).toBe("valid");
  });

  it("resposta de valor antigo é descartada quando outro valor foi checado depois", async () => {
    let resolveFirst!: (v: unknown) => void;
    mockInvoke
      .mockReturnValueOnce(new Promise((r) => { resolveFirst = r; }))
      .mockResolvedValueOnce({ data: { valid: true }, error: null });
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    let firstPromise!: Promise<{ valid: boolean; message?: string }>;
    act(() => {
      firstPromise = result.current.validate("primeiro valor digitado");
    });
    await act(async () => {
      await result.current.validate("segundo valor digitado");
    });
    await act(async () => {
      resolveFirst({ data: { valid: false, reason: "Ruim." }, error: null });
      await firstPromise;
    });
    // O veredito do primeiro valor não sobrescreve o estado do segundo.
    expect(result.current.validation.state).toBe("valid");
  });

  it("reset volta ao estado idle e força nova checagem no ensureValid", async () => {
    mockInvoke.mockResolvedValue({ data: { valid: true }, error: null });
    const { result } = renderHook(() => useAiFieldValidation("fn"));
    await act(async () => {
      await result.current.validate("Software de gestão financeira");
    });
    act(() => {
      result.current.reset();
    });
    expect(result.current.validation.state).toBe("idle");
    await act(async () => {
      await result.current.ensureValid("Software de gestão financeira");
    });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });
});
