import { describe, expect, it } from "vitest";
import {
  firstNameToken,
  getMentionQuery,
  applyMention,
  resolveMentionIds,
  splitMentionParts,
} from "@/lib/chat-mentions";

describe("firstNameToken", () => {
  it("pega o primeiro nome sem acento nem símbolo", () => {
    expect(firstNameToken("João Silva")).toBe("Joao");
    expect(firstNameToken("María José")).toBe("Maria");
    expect(firstNameToken("  Ana  ")).toBe("Ana");
    expect(firstNameToken("")).toBe("");
    expect(firstNameToken(null)).toBe("");
  });
});

describe("getMentionQuery", () => {
  it("detecta a query ativa após @ no fim do texto", () => {
    expect(getMentionQuery("oi @jo", 6)).toEqual({ query: "jo", start: 3 });
    expect(getMentionQuery("@a", 2)).toEqual({ query: "a", start: 0 });
  });

  it("retorna null quando não há menção ativa no cursor", () => {
    expect(getMentionQuery("oi @joao tudo", 13)).toBeNull(); // cursor após espaço
    expect(getMentionQuery("email@dominio", 13)).toBeNull(); // @ não inicia palavra
    expect(getMentionQuery("sem nada", 8)).toBeNull();
  });
});

describe("applyMention", () => {
  it("substitui a query pelo token @PrimeiroNome com espaço", () => {
    const res = applyMention("oi @jo", 6, { id: "u1", name: "João Silva" });
    expect(res.text).toBe("oi @Joao ");
    expect(res.caret).toBe(res.text.length);
  });
});

describe("resolveMentionIds", () => {
  it("mantém só ids cujo token ainda aparece no conteúdo", () => {
    const selected = [
      { id: "u1", name: "João Silva" },
      { id: "u2", name: "Maria Souza" },
    ];
    expect(resolveMentionIds("fala @Joao", selected)).toEqual(["u1"]);
    expect(resolveMentionIds("oi @Joao e @Maria", selected).sort()).toEqual(["u1", "u2"]);
    expect(resolveMentionIds("sem menção", selected)).toEqual([]);
  });
});

describe("splitMentionParts", () => {
  it("separa texto e tokens de menção pra destaque", () => {
    expect(splitMentionParts("oi @Joao tudo bem")).toEqual([
      { text: "oi ", isMention: false },
      { text: "@Joao", isMention: true },
      { text: " tudo bem", isMention: false },
    ]);
    expect(splitMentionParts("sem menção")).toEqual([
      { text: "sem menção", isMention: false },
    ]);
  });
});
