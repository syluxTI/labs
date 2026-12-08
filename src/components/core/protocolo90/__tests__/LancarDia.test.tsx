import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { LancarDia } from "../LancarDia";
import { calcularDia, configVazia, diaVazio, nomesDe, type Config, type DiaLancado } from "@/lib/core/protocolo90/modelo";

const ENG = "eng-1";
const CONFIG: Config = {
  ...configVazia(ENG),
  equipe: ["Sarah", "Ariadna"],
  coordenador: "Tauan",
  gestor: "Patricia",
  meta_dia: 10,
  rituais: [
    { id: "check", hora: "12:45", nome: "Check de meio-dia", detalhe: "Parcial no grupo" },
    { id: "semanal", hora: "18:00", nome: "Reunião semanal", detalhe: "", dia: 5 },
  ],
};

function Harness({ inicial, registrar, onSalvarConfig = () => {} }: { inicial: DiaLancado; registrar?: (d: DiaLancado) => void; onSalvarConfig?: (c: Config) => void }) {
  const [rascunho, setRascunho] = useState(inicial);
  const [configAberta, setConfigAberta] = useState(false);
  return (
    <LancarDia
      config={CONFIG}
      nomes={nomesDe(CONFIG, "iMOV")}
      rascunho={rascunho}
      onMudar={(m) => {
        const novo = { ...rascunho, ...m };
        setRascunho(novo);
        registrar?.(novo);
      }}
      jaLancado={false}
      metricas={calcularDia(rascunho, CONFIG.rituais)}
      configAberta={configAberta}
      onConfigAberta={setConfigAberta}
      salvandoConfig={false}
      onSalvarConfig={onSalvarConfig}
    />
  );
}

describe("LancarDia", () => {
  it("mostra os onze blocos na ordem do Reporte Diário", () => {
    renderWithProviders(<Harness inicial={diaVazio(ENG, "2026-11-16", CONFIG)} />);
    const form = screen.getByRole("form", { name: "Lançar o dia" });
    const titulos = within(form).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos).toEqual([
      "01Dia",
      "02Rituais do dia",
      "03Entrada de leads",
      "04Velocidade",
      "05Temperatura",
      "06Funil",
      "07Agenda e comparecimento",
      "08Por pessoa",
      "09Quentes e mornos pendentes",
      "10Leitura do dia",
      "11Conferência de Patricia",
    ]);
  });

  it("não vem com número nenhum preenchido e o placar pede a entrada de leads", () => {
    renderWithProviders(<Harness inicial={diaVazio(ENG, "2026-11-16", CONFIG)} />);
    expect(screen.getByLabelText("WhatsApp")).toHaveValue(null);
    expect(screen.getByLabelText("Quentes")).toHaveValue(null);
    expect(screen.getByRole("spinbutton", { name: "Meta de agendamentos" })).toHaveValue(10);
    expect(screen.getByRole("combobox", { name: "Responsável" })).toHaveValue("Tauan");
    expect(within(screen.getByRole("list", { name: "Conferência automática" })).getByText("Lance a entrada de leads para começar.")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Pendentes" }).children).toHaveLength(0);
  });

  it("a configuração fica numa sanfona acima do bloco 01, fechada, e salva só o que mudou", () => {
    const onSalvarConfig = vi.fn();
    renderWithProviders(<Harness inicial={diaVazio(ENG, "2026-11-16", CONFIG)} onSalvarConfig={onSalvarConfig} />);
    const gatilho = screen.getByRole("button", { name: /Configurar o protocolo/ });
    expect(gatilho).toHaveAttribute("aria-expanded", "false");
    expect(gatilho).toHaveTextContent("2 na escada · coordena: Tauan · confere: Patricia · meta 10/dia · 2 rituais");
    expect(screen.queryByRole("spinbutton", { name: "Meta de agendamentos por dia" })).toBeNull();
    expect(gatilho.compareDocumentPosition(screen.getByRole("heading", { name: "01 Dia" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(gatilho);
    expect(gatilho).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Salvar configuração" })).toBeDisabled();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Meta de agendamentos por dia" }), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Nome de quem confere"), { target: { value: "Pepper" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar configuração" }));
    expect(onSalvarConfig).toHaveBeenCalledWith({ ...CONFIG, meta_dia: 12, gestor: "Pepper", rituais: CONFIG.rituais.map((r) => ({ id: r.id, nome: r.nome, hora: r.hora, detalhe: r.detalhe, dia: r.dia ?? null })) });
  });

  it("o placar ao vivo recalcula conforme os números entram", () => {
    const registros: DiaLancado[] = [];
    renderWithProviders(<Harness inicial={diaVazio(ENG, "2026-11-16", CONFIG)} registrar={(d) => registros.push(d)} />);
    fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Pessoa assumiu em até 3 min"), { target: { value: "9" } });
    fireEvent.change(screen.getByLabelText("Agendados hoje"), { target: { value: "4" } });
    const placar = screen.getByRole("list", { name: "Indicadores do dia" });
    expect(within(placar).getByText("Leads do dia").nextSibling).toHaveTextContent("10");
    expect(within(placar).getByText("Pessoa assumiu em até 3 min").nextSibling).toHaveTextContent("90%");
    expect(within(placar).getByText("Taxa de agendamento").nextSibling).toHaveTextContent("40%");
    expect(within(placar).getByText("Agendados contra a meta").nextSibling).toHaveTextContent("40%");
    expect(registros[registros.length - 1]).toMatchObject({ in_wpp: 10, sla_ok: 9, f_ag: 4 });
  });

  it("o ritual de sexta aparece apagado em outro dia e os pendentes usam a equipe como dono", () => {
    renderWithProviders(<Harness inicial={diaVazio(ENG, "2026-11-16", CONFIG)} />);
    expect(screen.getByLabelText("Reunião semanal")).toBeDisabled();
    expect(screen.getByLabelText("Check de meio-dia")).toBeEnabled();
    fireEvent.click(screen.getByLabelText("Check de meio-dia"));
    expect(screen.getByLabelText("Check de meio-dia")).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Adicionar lead" }));
    const linha = screen.getByRole("list", { name: "Pendentes" }).children[0] as HTMLElement;
    expect(within(linha).getByRole("combobox", { name: "Dono" })).toHaveValue("Sarah");
    expect(within(linha).getByRole("combobox", { name: "Dono" }).querySelectorAll("option")).toHaveLength(3);
    fireEvent.change(within(linha).getByLabelText("Cliente"), { target: { value: "Ana" } });
    fireEvent.click(within(linha).getByRole("button", { name: "Remover Ana" }));
    expect(screen.getByRole("list", { name: "Pendentes" }).children).toHaveLength(0);
  });

  it("as amostras cronometradas alimentam o tempo médio", () => {
    renderWithProviders(<Harness inicial={diaVazio(ENG, "2026-11-16", CONFIG)} />);
    fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Amostra 1 em segundos"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText("Amostra 2 em segundos"), { target: { value: "200" } });
    const placar = screen.getByRole("list", { name: "Indicadores do dia" });
    expect(within(placar).getByText("Tempo até a pessoa assumir").nextSibling).toHaveTextContent("150s");
    expect(within(screen.getByRole("list", { name: "Conferência automática" })).getByText("Faltam 8 amostras cronometradas do tempo de resposta.")).toBeInTheDocument();
  });

  it("a amostra fica no campo em que foi digitada, mesmo com os anteriores vazios", () => {
    renderWithProviders(<Harness inicial={diaVazio(ENG, "2026-11-16", CONFIG)} />);
    fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Amostra 3 em segundos"), { target: { value: "95" } });
    expect(screen.getByLabelText("Amostra 1 em segundos")).toHaveValue(null);
    expect(screen.getByLabelText("Amostra 3 em segundos")).toHaveValue(95);

    fireEvent.change(screen.getByLabelText("Amostra 5 em segundos"), { target: { value: "205" } });
    expect(screen.getByLabelText("Amostra 3 em segundos")).toHaveValue(95);
    expect(screen.getByLabelText("Amostra 5 em segundos")).toHaveValue(205);
    const placar = screen.getByRole("list", { name: "Indicadores do dia" });
    expect(within(placar).getByText("Tempo até a pessoa assumir").nextSibling).toHaveTextContent("150s");
    expect(within(screen.getByRole("list", { name: "Conferência automática" })).getByText("Faltam 8 amostras cronometradas do tempo de resposta.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Amostra 3 em segundos"), { target: { value: "" } });
    expect(screen.getByLabelText("Amostra 3 em segundos")).toHaveValue(null);
    expect(screen.getByLabelText("Amostra 5 em segundos")).toHaveValue(205);
  });
});
