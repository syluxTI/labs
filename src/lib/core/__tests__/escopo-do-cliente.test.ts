import { describe, expect, it } from "vitest";
import { FASE_ROUTES } from "@/lib/core/journey";
import {
  CLIENTE_EXECUCAO_LABEL,
  CLIENTE_EXECUCAO_SUFIXO,
  CLIENTE_MAPA_LABEL,
  clientePodeAbrir,
} from "@/lib/core/escopo-do-cliente";

const BASE = "/core/engagements/eng-1";

describe("escopo do cliente — as duas portas", () => {
  it("os rótulos das duas portas", () => {
    expect(CLIENTE_MAPA_LABEL).toBe("Mapa do CORE");
    expect(CLIENTE_EXECUCAO_LABEL).toBe("Plano de execução");
  });

  it("a Execução do cliente é o quadro, não a página da fase", () => {
    expect(CLIENTE_EXECUCAO_SUFIXO).toBe("/kanban");
    expect(clientePodeAbrir(`${BASE}/kanban`)).toBe(true);
    expect(clientePodeAbrir(`${BASE}${FASE_ROUTES.execucao_guiada}`)).toBe(
      false,
    );
  });
});

describe("clientePodeAbrir", () => {
  it("abre o Mapa do CORE — a página de entrada do acompanhamento", () => {
    expect(clientePodeAbrir(BASE)).toBe(true);
    expect(clientePodeAbrir(`${BASE}/`)).toBe(true);
  });

  it("abre o Plano de execução (o quadro Kanban)", () => {
    expect(clientePodeAbrir(`${BASE}/kanban`)).toBe(true);
  });

  it("abre o Protocolo 90s para o dono e para o líder", () => {
    expect(clientePodeAbrir(`${BASE}/protocolo-90s`)).toBe(true);
    expect(clientePodeAbrir(`${BASE}/protocolo-90s`, "lider")).toBe(true);
    expect(clientePodeAbrir(`${BASE}/protocolo-90s-interno`)).toBe(false);
  });

  it("abre o Termo de Alinhamento, senão o dono novo fica preso no portão", () => {
    expect(clientePodeAbrir(`${BASE}/termo`)).toBe(true);
  });

  it("recusa a página da fase 5 e as outras ferramentas da Execução", () => {
    for (const rota of [
      "/execucao",
      "/checklists",
      "/guia-implementacao",
      "/controle",
    ]) {
      expect(clientePodeAbrir(`${BASE}${rota}`)).toBe(false);
    }
  });

  it("recusa as fases conduzidas pelo time BRL e a página /mapa", () => {
    for (const rota of [
      "/imersao",
      "/score-maturidade",
      "/priorizacao",
      "/arquitetura",
      "/consolidacao",
      "/mapa",
      "/lideres",
      "/perfil",
      "/diagnostico",
    ]) {
      expect(clientePodeAbrir(`${BASE}${rota}`)).toBe(false);
    }
  });

  it("recusa as telas de operação do staff", () => {
    for (const rota of [
      "/core/engagements",
      "/core/empresas",
      "/core/pipeline",
      "/core/inbox",
      "/core/agenda",
      "/core/carteira",
      "/core/equipe",
    ]) {
      expect(clientePodeAbrir(rota)).toBe(false);
    }
  });

  it("deixa passar /core, que só despacha o dono para o acompanhamento", () => {
    expect(clientePodeAbrir("/core")).toBe(true);
    expect(clientePodeAbrir("/core/")).toBe(true);
  });

  it("compara por segmento: um sufixo liberado não libera o vizinho", () => {
    expect(clientePodeAbrir(`${BASE}/kanban-interno`)).toBe(false);
    expect(clientePodeAbrir(`${BASE}/termo-aditivo`)).toBe(false);
  });
});

describe("clientePodeAbrir — o líder", () => {
  it("abre o Mapa do CORE e o Plano de execução", () => {
    expect(clientePodeAbrir(BASE, "lider")).toBe(true);
    expect(clientePodeAbrir(`${BASE}/kanban`, "lider")).toBe(true);
    expect(clientePodeAbrir("/core", "lider")).toBe(true);
  });

  it("não passa pelo Termo — o portão é só do dono", () => {
    expect(clientePodeAbrir(`${BASE}/termo`, "lider")).toBe(false);
  });

  it("recusa as ferramentas que antes operava", () => {
    for (const rota of [
      "/execucao",
      "/execucao/lider-definitivo/pessoas",
      "/checklists",
      "/guia-implementacao",
      "/controle",
      "/imersao",
      "/meu-pilar",
      "/diagnostico",
      "/documentos",
    ]) {
      expect(clientePodeAbrir(`${BASE}${rota}`, "lider")).toBe(false);
    }
  });

  it("recusa as telas de operação do staff", () => {
    for (const rota of ["/core/engagements", "/core/inbox", "/core/notificacoes"]) {
      expect(clientePodeAbrir(rota, "lider")).toBe(false);
    }
  });
});
