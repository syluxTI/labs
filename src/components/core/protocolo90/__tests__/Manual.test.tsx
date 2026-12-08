import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { EtapasDoFunil } from "../manual/EtapasDoFunil";
import { Fluxo90s } from "../manual/Fluxo90s";
import { Papeis } from "../manual/Papeis";
import { Plano7Dias } from "../manual/Plano7Dias";
import { RitualDiario } from "../manual/RitualDiario";
import { Scripts } from "../manual/Scripts";
import { Temperatura } from "../manual/Temperatura";
import { VisaoGeral } from "../manual/VisaoGeral";
import { PLANO_7_DIAS, SCRIPTS, configVazia, nomesDe, type Config } from "@/lib/core/protocolo90/modelo";

const ENG = "eng-1";
const CONFIG: Config = { ...configVazia(ENG), equipe: ["Sarah", "Ariadna", "Mayra", "Paulo"], coordenador: "Tauan", gestor: "Patricia", meta_dia: 14 };
const NOMES = nomesDe(CONFIG, "iMOV");
const GENERICO = nomesDe(configVazia(ENG), null);

describe("Manual do Protocolo 90s", () => {
  it("Visão geral: diagnóstico, seis regras com os nomes da equipe e as metas da semana 1", () => {
    renderWithProviders(<VisaoGeral nomes={NOMES} />);
    expect(screen.getByRole("heading", { name: "Seis regras que valem a partir do Dia 1" })).toBeInTheDocument();
    expect(screen.getByText(/Sarah tem dos 90 s até 3 min para assumir\. Se não der, Ariadna entra aos 3 min e Mayra aos 4\. Nenhum lead passa de 5 min sem Tauan/)).toBeInTheDocument();
    expect(screen.getByText(/Às 18h30 Tauan registra o reporte e Patricia revisa lead a lead/)).toBeInTheDocument();
    const metas = screen.getByRole("table", { name: "Metas da semana 1" });
    expect(within(metas).getAllByRole("row")).toHaveLength(10);
    expect(within(metas).getByText("Leads que chegaram a Tauan")).toBeInTheDocument();
  });

  it("Papéis: escada, painéis por pessoa, agenda da coordenação, matriz e checklist", () => {
    renderWithProviders(<Papeis nomes={NOMES} />);
    const escada = screen.getByRole("table", { name: "Escada de atendimento" });
    expect(within(escada).getAllByRole("row").map((r) => (r as HTMLTableRowElement).cells[0].textContent)).toEqual(["Quem", "IA", "Sarah", "Ariadna", "Mayra", "Paulo", "Tauan"]);
    expect(screen.getByRole("heading", { name: "O que é responsabilidade de Tauan" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Agenda de Tauan" })).toBeInTheDocument();
    const raci = screen.getByRole("table", { name: "Matriz de responsabilidade" });
    expect(within(raci).getAllByRole("row")).toHaveLength(13);
    expect(within(raci).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Atividade", "Patricia", "Tauan", "Sarah", "Ariadna", "Mayra", "Paulo"]);
    expect(screen.getByRole("heading", { name: "Checklist de auditoria da conversa (Patricia)" })).toBeInTheDocument();
  });

  it("Papéis sem equipe cadastrada usa rótulos genéricos e avisa", () => {
    renderWithProviders(<Papeis nomes={GENERICO} />);
    expect(screen.getByText(/Cadastre a equipe em Configurar/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Agenda de Coordenação" })).toBeInTheDocument();
  });

  it("Fluxo 90s: linha do tempo, quatro painéis, etiquetas e instruções da IA com a empresa", () => {
    renderWithProviders(<Fluxo90s nomes={NOMES} />);
    const linha = screen.getByLabelText("Linha do tempo");
    expect(within(linha).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("heading", { name: "Dentro da conversa" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Noite e fim de semana" })).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Etiquetas no WhatsApp" })).getByText("IA · Sarah · Ariadna · Mayra · Paulo · Tauan")).toBeInTheDocument();
    expect(screen.getByText(/Você é a assistente de atendimento da recepção de iMOV/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar instruções" })).toBeInTheDocument();
  });

  it("Temperatura: três cartões e a tabela de mudança", () => {
    renderWithProviders(<Temperatura nomes={NOMES} />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Quente", "Morno", "Frio"]);
    expect(screen.getByText(/Parou de responder por 30 min: Paulo liga/)).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Temperaturas" })).getByText("Pediu horário → Quente. 72 h sem resposta → Frio")).toBeInTheDocument();
  });

  it("Etapas do funil: oito etapas com dono e os motivos de perda", () => {
    renderWithProviders(<EtapasDoFunil nomes={NOMES} />);
    const tabela = screen.getByRole("table", { name: "Etapas do funil" });
    expect(within(tabela).getAllByRole("row")).toHaveLength(9);
    expect(within(tabela).getByText("IA → Sarah")).toBeInTheDocument();
    expect(screen.getByText(/Motivos de perda padronizados:/)).toBeInTheDocument();
  });

  it("Scripts: todos os 21, com filtro por categoria e nomes trocados", () => {
    renderWithProviders(<Scripts nomes={NOMES} />);
    expect(screen.getAllByRole("article")).toHaveLength(SCRIPTS.length);
    expect(screen.getAllByText(/Aqui é Sarah, da recepção de iMOV/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("radio", { name: "Telefone" }));
    expect(screen.getAllByRole("article")).toHaveLength(SCRIPTS.filter((s) => s.c === "tel").length);
    expect(screen.getByText(/Oi, aqui é Paulo, de iMOV/)).toBeInTheDocument();
  });

  it("Plano 7 dias: sete dias com tarefas por dono e o dia pode ser marcado como concluído", () => {
    const onMarcarDia = vi.fn();
    renderWithProviders(<Plano7Dias nomes={NOMES} config={{ ...CONFIG, plano_feito: [1] }} onMarcarDia={onMarcarDia} />);
    expect(screen.getAllByRole("article")).toHaveLength(PLANO_7_DIAS.length);
    expect(screen.getByText("1/7 dias concluídos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dia 1 concluído" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Dia 3 concluído" }));
    expect(onMarcarDia).toHaveBeenCalledWith(3, true);
    expect(screen.getByText(/Tauan lança o dia|Primeiro Reporte do dia às 18h15/)).toBeInTheDocument();
  });

  it("Ritual diário: seis blocos e o modelo do check de meio-dia copiável", () => {
    renderWithProviders(<RitualDiario nomes={NOMES} />);
    expect(screen.getAllByRole("article")).toHaveLength(6);
    expect(screen.getByText(/\*CHECK 12h45 · iMOV\*/)).toBeInTheDocument();
    expect(screen.getByText(/Chegaram a Tauan \(mais de 5 min\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar modelo" })).toBeInTheDocument();
  });
});
