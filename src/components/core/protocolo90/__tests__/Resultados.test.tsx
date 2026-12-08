import { describe, expect, it } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { ResultadoDoDia } from "../ResultadoDoDia";
import { Relatorio7Dias } from "../Relatorio7Dias";
import { configVazia, diaVazio, type Config, type DiaLancado } from "@/lib/core/protocolo90/modelo";

const ENG = "eng-1";
const CONFIG: Config = {
  ...configVazia(ENG),
  equipe: ["Sarah", "Ariadna"],
  coordenador: "Tauan",
  gestor: "Patricia",
  meta_dia: 10,
  rituais: [{ id: "check", hora: "12:45", nome: "Check de meio-dia", detalhe: "" }],
};

function dia(data: string, extra: Partial<DiaLancado> = {}): DiaLancado {
  return {
    ...diaVazio(ENG, data, CONFIG),
    in_wpp: 10, in_tel: 2, sla_ok: 11, t_q: 5, t_m: 4, t_f: 3, t_qa: 4, f_qual: 11, f_ofer: 10, f_ag: 10, f_perd: 2,
    perdas: { "Sem resposta": 2 }, amanha_total: 6, amanha_confirmadas: 6, compareceram: 9, faltaram: 1,
    amostras: [90, 100, 110, 120, 80, 70, 60, 95, 85, 75], rituais: { check: true },
    pessoas: { Sarah: { leads: 7, ag: 3 }, Ariadna: { leads: 5, ag: 2 } },
    pendentes: [{ nome: "Ana", temp: "Quente", etapa: "4 Horário ofertado", prox: "ligar", dono: "Sarah", prazo: "Amanhã 9h" }],
    conferido: "ok", aud_qtd: 10, aud_nota: 7,
    ...extra,
  };
}

describe("ResultadoDoDia", () => {
  it("sem números, pede o lançamento", () => {
    renderWithProviders(<ResultadoDoDia config={CONFIG} empresa="iMOV" rascunho={diaVazio(ENG, "2026-11-16", CONFIG)} salvos={[]} />);
    expect(screen.getByText("Sem números para este dia.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Segunda, 16/11/2026 · ainda não salvo");
  });

  it("mostra veredito, dez indicadores, funil, pessoas, perdas, pendentes e conferência do dia em edição", () => {
    renderWithProviders(<ResultadoDoDia config={CONFIG} empresa="iMOV" rascunho={dia("2026-11-16")} salvos={[]} />);
    expect(screen.getByText("Dia verde")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Indicadores do dia")).getByText("Agendados contra a meta")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Funil do dia" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Agendamentos por pessoa" })).getByText("Sarah")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Perdas por motivo" })).getByText("Sem resposta")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pendentes para o fechamento (1)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Conferência de Patricia" })).toBeInTheDocument();
    expect(screen.getByText("Conferido, sem divergência")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar resumo para o WhatsApp" })).toBeInTheDocument();
  });

  it("deixa escolher um dia salvo e voltar para o que está em edição", () => {
    const salvos = [dia("2026-11-12", { f_ag: 2 }), dia("2026-11-13", { f_ag: 9 })];
    renderWithProviders(<ResultadoDoDia config={CONFIG} empresa="iMOV" rascunho={diaVazio(ENG, "2026-11-16", CONFIG)} salvos={salvos} />);
    expect(screen.getByRole("radio", { name: "Em edição" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "13/11" }));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Sexta, 13/11/2026");
    expect(screen.getByText(/12 leads e 9 agendamentos/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Em edição" }));
    expect(screen.getByText("Sem números para este dia.")).toBeInTheDocument();
  });
});

describe("Relatorio7Dias", () => {
  it("sem dias salvos, mostra o vazio e a opção vazia de data final", () => {
    renderWithProviders(<Relatorio7Dias config={CONFIG} empresa="iMOV" salvos={[]} />);
    expect(screen.getByText("Nenhum dia lançado ainda.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Data final" })).toHaveDisplayValue("Nenhum dia lançado");
  });

  it("consolida os últimos 7 dias até a data final, com tabela dia a dia e recomendações", () => {
    const salvos = Array.from({ length: 9 }, (_, i) => dia(`2026-11-${String(2 + i).padStart(2, "0")}`));
    renderWithProviders(<Relatorio7Dias config={CONFIG} empresa="iMOV" salvos={salvos} />);
    expect(screen.getByText("7 de 7 dias lançados")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "04/11/2026 a 10/11/2026" })).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Dia a dia" })).getAllByRole("row")).toHaveLength(8);
    expect(screen.getByRole("heading", { name: "Recomendações para a semana 2" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Leads, agendados e pessoa assumindo em até 3 min por dia" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Data final" }), { target: { value: "2026-11-05" } });
    expect(screen.getByText("4 de 7 dias lançados")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "02/11/2026 a 05/11/2026" })).toBeInTheDocument();
  });
});
