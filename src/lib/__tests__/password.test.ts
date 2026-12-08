import { describe, it, expect, vi, afterEach } from "vitest";

import {
  validatePassword,
  getPasswordStrength,
  checkPasswordLeaked,
  generateStrongPassword,
  passwordSchema,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_BYTES,
} from "@/lib/password";

/** Senha que cumpre a política — base para variações nos testes. */
const STRONG = "Trilha9Vento";

describe("validatePassword — regras estruturais", () => {
  it("aceita uma senha que cumpre todos os requisitos", () => {
    const result = validatePassword(STRONG);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("exige o comprimento mínimo", () => {
    const result = validatePassword("Ab1cdef"); // 7 caracteres
    expect(result.valid).toBe(false);
    expect(result.issues.map((i) => i.id)).toContain("length");
  });

  it("aceita exatamente o comprimento mínimo", () => {
    // Sem letras repetidas nem trecho sequencial, senão o teste falharia por
    // outra regra e não provaria nada sobre o limite de comprimento.
    const password = "Ab1xkqmwzv";
    expect(password).toHaveLength(PASSWORD_MIN_LENGTH);
    expect(validatePassword(password).valid).toBe(true);
  });

  it.each([
    ["minúscula", "SENHA12345678", "lowercase"],
    ["maiúscula", "senha12345678", "uppercase"],
    ["dígito", "SenhaSemNumero", "digit"],
  ])("exige %s", (_label, password, expectedIssue) => {
    const result = validatePassword(password);
    expect(result.valid).toBe(false);
    expect(result.issues.map((i) => i.id)).toContain(expectedIssue);
  });

  it("rejeita senha vazia sem quebrar", () => {
    const result = validatePassword("");
    expect(result.valid).toBe(false);
    expect(result.issues.map((i) => i.id)).toEqual(["empty"]);
  });

  it("mede o máximo em bytes, não em caracteres", () => {
    // "á" ocupa 2 bytes em UTF-8, então 40 delas passam de 72 bytes com
    // apenas 40 caracteres — é o bcrypt que trunca, e ele conta bytes.
    const accented = "Aa1" + "á".repeat(40);
    expect(accented.length).toBeLessThan(PASSWORD_MAX_BYTES);
    expect(validatePassword(accented).issues.map((i) => i.id)).toContain("max_length");
  });

  it("rejeita espaço nas pontas", () => {
    expect(validatePassword(` ${STRONG}`).issues.map((i) => i.id)).toContain("whitespace");
    expect(validatePassword(`${STRONG} `).issues.map((i) => i.id)).toContain("whitespace");
  });

  it("aceita espaço no meio (passphrase)", () => {
    const result = validatePassword("Vento Azul 42");
    expect(result.valid).toBe(true);
  });
});

describe("validatePassword — senhas adivinháveis", () => {
  it("rejeita senha comum mesmo cumprindo o formato", () => {
    // Passa em comprimento, maiúscula, minúscula e dígito — e ainda assim
    // é a primeira coisa que um atacante tenta.
    const result = validatePassword("Password123");
    expect(result.valid).toBe(false);
    expect(result.issues.map((i) => i.id)).toContain("common");
  });

  it("enxerga a senha comum através do leetspeak", () => {
    // "M1nh@senha" -> "minhasenha", que está na lista.
    expect(validatePassword("M1nh@senha").issues.map((i) => i.id)).toContain("common");
  });

  it("enxerga a senha comum sob sufixo numérico", () => {
    expect(validatePassword("Corinthians99").issues.map((i) => i.id)).toContain("common");
  });

  it("rejeita repetição longa do mesmo caractere", () => {
    expect(validatePassword("Aaaaaaaaaa1B").issues.map((i) => i.id)).toContain("repeated");
  });

  it.each([
    ["alfabeto", "Xabcdefgh1Y"],
    ["teclado", "Xqwertyui1Y"],
    ["dígitos", "Xa1234567bY"],
    ["invertida", "Xihgfedcb1Y"],
  ])("rejeita sequência óbvia (%s)", (_label, password) => {
    expect(validatePassword(password).issues.map((i) => i.id)).toContain("sequence");
  });

  it("não confunde sequência curta com sequência óbvia", () => {
    expect(validatePassword("Vento123Azul").issues.map((i) => i.id)).not.toContain("sequence");
  });
});

describe("validatePassword — dados pessoais", () => {
  it("rejeita senha que contém o local-part do email", () => {
    const result = validatePassword("Joaosilva2026", { email: "joaosilva@brl.com" });
    expect(result.issues.map((i) => i.id)).toContain("personal");
  });

  it("rejeita senha que contém parte do nome, ignorando acento e caixa", () => {
    const result = validatePassword("Gonçalves7Rio", { name: "Ana Gonçalves" });
    expect(result.issues.map((i) => i.id)).toContain("personal");
  });

  it("rejeita senha que contém o nome da empresa", () => {
    const result = validatePassword("Acmecorp9Zx", { company: "AcmeCorp" });
    expect(result.issues.map((i) => i.id)).toContain("personal");
  });

  it("ignora fragmentos curtos do nome", () => {
    // "Ana" tem 3 caracteres — curto demais pra ser sinal de senha fraca,
    // senão qualquer senha contendo "ana" (banana, manancial) seria barrada.
    const result = validatePassword("Bananada9Xk", { name: "Ana Souza" });
    expect(result.issues.map((i) => i.id)).not.toContain("personal");
  });

  it("aceita senha sem relação com o contexto", () => {
    const result = validatePassword(STRONG, {
      email: "joaosilva@brl.com",
      name: "João Silva",
      company: "AcmeCorp",
    });
    expect(result.valid).toBe(true);
  });
});

describe("getPasswordStrength", () => {
  it("é zero para senha vazia", () => {
    expect(getPasswordStrength("").score).toBe(0);
  });

  it("mantém score baixo enquanto a política não é cumprida", () => {
    expect(getPasswordStrength("abc").score).toBeLessThanOrEqual(1);
    expect(getPasswordStrength("Password123").score).toBeLessThanOrEqual(1);
  });

  it("premia comprimento e variedade", () => {
    const curta = getPasswordStrength(STRONG);
    const longa = getPasswordStrength("Trilha9Vento!Marasco#42");
    expect(longa.score).toBeGreaterThan(curta.score);
    expect(longa.percent).toBeGreaterThan(curta.percent);
  });

  it("nunca passa de 4", () => {
    expect(getPasswordStrength("x".repeat(60) + "A1!").score).toBeLessThanOrEqual(4);
  });
});

describe("passwordSchema", () => {
  it("aceita senha válida", () => {
    expect(passwordSchema().safeParse(STRONG).success).toBe(true);
  });

  it("reporta a primeira violação como mensagem", () => {
    const result = passwordSchema().safeParse("abc");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain(String(PASSWORD_MIN_LENGTH));
    }
  });

  it("permite sobrescrever a mensagem", () => {
    const result = passwordSchema("Senha fora da política").safeParse("abc");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe("Senha fora da política");
    }
  });
});

describe("checkPasswordLeaked", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** SHA-1("Trilha9Vento") = 8CB0F...; calculado no próprio teste pra não fixar o hash. */
  async function sha1(value: string): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }

  it("detecta senha presente na lista de vazamentos", async () => {
    const suffix = (await sha1(STRONG)).slice(5);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => `AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:3\n${suffix}:4821`,
      }),
    );

    const result = await checkPasswordLeaked(STRONG);
    expect(result).toEqual({ leaked: true, count: 4821, unavailable: false });
  });

  it("envia só o prefixo de 5 caracteres do hash", async () => {
    const hash = await sha1(STRONG);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);

    await checkPasswordLeaked(STRONG);

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
    // A senha (nem seu hash completo) jamais pode aparecer na requisição.
    expect(url).not.toContain(STRONG);
    expect(url).not.toContain(hash.slice(5));
  });

  it("ignora as linhas de padding (count 0)", async () => {
    const suffix = (await sha1(STRONG)).slice(5);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: async () => `${suffix}:0` }),
    );

    const result = await checkPasswordLeaked(STRONG);
    expect(result.leaked).toBe(false);
  });

  it("reporta senha ausente da lista", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: async () => "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:9" }),
    );

    expect(await checkPasswordLeaked(STRONG)).toEqual({
      leaked: false,
      count: 0,
      unavailable: false,
    });
  });

  it("falha em aberto quando a API está fora do ar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const result = await checkPasswordLeaked(STRONG);
    // O cadastro NÃO pode travar por indisponibilidade do HIBP.
    expect(result).toEqual({ leaked: false, count: 0, unavailable: true });
  });

  it("falha em aberto em resposta não-200", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429 }));

    const result = await checkPasswordLeaked(STRONG);
    expect(result).toEqual({ leaked: false, count: 0, unavailable: true });
  });

  it("não consulta a rede para senha vazia", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await checkPasswordLeaked("")).toEqual({ leaked: false, count: 0, unavailable: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("generateStrongPassword", () => {
  it("gera senha que passa na própria política", () => {
    // Repetido porque o gerador é aleatório: uma amostra só esconderia um
    // caso raro em que falta uma classe de caractere.
    for (let i = 0; i < 200; i++) {
      const generated = generateStrongPassword();
      expect(validatePassword(generated), generated).toMatchObject({ valid: true });
    }
  });

  it("respeita o comprimento pedido", () => {
    expect(generateStrongPassword(32)).toHaveLength(32);
  });

  it("nunca gera abaixo do mínimo, mesmo se pedirem menos", () => {
    expect(generateStrongPassword(4)).toHaveLength(PASSWORD_MIN_LENGTH);
  });

  it("não repete o mesmo valor", () => {
    const amostras = new Set(Array.from({ length: 50 }, () => generateStrongPassword()));
    expect(amostras.size).toBe(50);
  });

  it("evita caracteres ambíguos (O/0, l/1/I)", () => {
    for (let i = 0; i < 100; i++) {
      expect(generateStrongPassword()).not.toMatch(/[O0lI1]/);
    }
  });
});
