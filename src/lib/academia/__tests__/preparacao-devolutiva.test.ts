import { describe, expect, it } from "vitest";
import {
  AREA_LABELS,
  nomeDaArea,
  PASSO_FINAL,
  preparacaoPara,
  PREPARACAO_POR_AREA,
} from "@/lib/academia/preparacao-devolutiva";

/**
 * A CLASSIFICAÇÃO DA ÁREA NÃO MORA MAIS AQUI.
 *
 * `areaDoTitulo` e `areaMaisFraca` viviam neste arquivo e tinham testes de
 * palavra-chave ("Processo de apuração de custo e margem" → financeiro). Os dois
 * viraram `academia.area_do_titulo` e `academia.area_da_dor` quando a MESMA área
 * passou a escolher o professor da devolutiva — duas implementações significariam
 * a tela prometendo uma área e a reunião indo para o especialista de outra.
 *
 * Os casos de palavra-chave foram junto: `supabase/tests/academia_area_da_dor.sql`.
 * O que sobra testado aqui é o que de fato é da tela — a lista de tarefas e a
 * defesa contra uma área que o servidor conhece e esta tela não.
 */

describe("preparacaoPara", () => {
  it("traz os itens da área escolhida e fecha com o passo comum", () => {
    const p = preparacaoPara({ area: "marketing", bloco_titulo: "Marketing", nota: 1.8 });
    expect(p.area).toBe("marketing");
    expect(p.titulo).toBe("Marketing");
    expect(p.itens[0]).toContain("últimos 10 clientes");
    expect(p.itens.at(-1)).toBe(PASSO_FINAL);
  });

  // O NOME QUE A TELA ANUNCIA É O DA ÁREA, não o título do bloco. O título é
  // texto livre de quem cadastrou a pergunta; a área é o que escolhe o consultor
  // e o que o agendamento repete ("Consultor de Financeiro"). Se este teste
  // voltar a esperar o título do bloco, a tela volta a dizer uma palavra e o
  // agendamento outra.
  it("nomeia a ÁREA, e guarda o título do bloco como procedência", () => {
    const p = preparacaoPara({
      area: "financeiro",
      bloco_titulo: "[demo] Gestão de Caixa e Precificação",
      nota: 1.4,
    });
    expect(p.titulo).toBe("Financeiro");
    expect(p.bloco).toBe("[demo] Gestão de Caixa e Precificação");
  });

  it("sem escolha, cai na lista geral", () => {
    const p = preparacaoPara(null);
    expect(p.area).toBe("geral");
    expect(p.titulo).toBeNull();
    expect(p.bloco).toBeNull();
    expect(p.itens).toEqual([...PREPARACAO_POR_AREA.geral, PASSO_FINAL]);
  });

  // Enquanto a RPC não responde, `useMinhaAreaDaDor` devolve `undefined` — e a
  // tela renderiza. Tratar isso como "sem área" é o comportamento certo; quebrar
  // seria um crash no caminho mais comum.
  it("undefined (query ainda carregando) também cai na lista geral", () => {
    expect(preparacaoPara(undefined).area).toBe("geral");
  });

  // Nomear a área só faz sentido quando ela foi RECONHECIDA. Num bloco chamado
  // "Bloco 1", anunciar "sua maior dor é Bloco 1" e entregar a lista genérica
  // seria dizer uma coisa e fazer outra.
  it("área não reconhecida não é nomeada, mesmo tendo título", () => {
    const p = preparacaoPara({ area: "geral", bloco_titulo: "Bloco 1", nota: 1.2 });
    expect(p.titulo).toBeNull();
    expect(p.bloco).toBeNull();
    expect(p.itens).toEqual([...PREPARACAO_POR_AREA.geral, PASSO_FINAL]);
  });

  // O vocabulário de áreas mora no banco. Uma área nova cadastrada lá antes de
  // esta tela ganhar a lista dela não pode virar `undefined.map` na cara do
  // aluno — cai na lista geral, que serve para qualquer negócio.
  it("área que o servidor conhece e a tela não cai na geral, sem quebrar", () => {
    const p = preparacaoPara({ area: "juridico", bloco_titulo: "Compliance", nota: 1.1 });
    expect(p.area).toBe("geral");
    expect(p.titulo).toBeNull();
    expect(p.bloco).toBeNull();
    expect(p.itens).toEqual([...PREPARACAO_POR_AREA.geral, PASSO_FINAL]);
  });

  it("toda área tem itens, e o passo final nunca se repete dentro deles", () => {
    for (const area of Object.keys(PREPARACAO_POR_AREA) as (keyof typeof PREPARACAO_POR_AREA)[]) {
      const itens = PREPARACAO_POR_AREA[area];
      expect(itens.length).toBeGreaterThanOrEqual(3);
      expect(itens).not.toContain(PASSO_FINAL);
      for (const item of itens) expect(item.trim().length).toBeGreaterThan(20);
    }
  });
});

describe("nomeDaArea", () => {
  it("dá o nome de exibição de cada área", () => {
    expect(nomeDaArea("financeiro")).toBe("Financeiro");
    // O rótulo é o da ESPECIALIDADE que atende a área, não o nome do bucket:
    // o aluno lê "Consultor de Comercial", e o consultor tem o chip
    // "Comercial". Ver o cabeçalho de AREA_LABELS.
    expect(nomeDaArea("vendas")).toBe("Comercial");
    expect(nomeDaArea("pessoas")).toBe("Gestão de Pessoas");
    expect(nomeDaArea("processos")).toBe("Planejamento Estratégico");
  });

  // `geral` não é uma área: é "não identificamos". Nomear seria inventar.
  it("geral, desconhecida e vazia não têm nome", () => {
    expect(nomeDaArea("geral")).toBeNull();
    expect(nomeDaArea("juridico")).toBeNull();
    expect(nomeDaArea(null)).toBeNull();
    expect(nomeDaArea(undefined)).toBeNull();
  });

  // O painel do pool e a tela do aluno usam este mapa para falar das MESMAS
  // áreas que o banco distribui. Uma área sem rótulo apareceria como slug cru.
  it("toda área com lista de preparação tem rótulo", () => {
    for (const area of Object.keys(PREPARACAO_POR_AREA)) {
      if (area === "geral") continue;
      expect(AREA_LABELS[area as keyof typeof AREA_LABELS]).toBeTruthy();
    }
  });
});
