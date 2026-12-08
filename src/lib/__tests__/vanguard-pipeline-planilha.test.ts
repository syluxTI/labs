import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KanbanCompany } from "@/components/shared/CompanyKanbanBoard";

/**
 * Exportação do Pipeline do Vanguard em planilha: uma linha por empresa do
 * quadro, na ordem das colunas, com a mesma regra do quadro (devolutiva
 * publicada já conta como KR 1) e os contatos buscados na hora.
 */

const { tabelas, escrito } = vi.hoisted(() => ({
  tabelas: {} as Record<string, unknown[]>,
  escrito: { livro: null as unknown, arquivo: "" },
}));

vi.mock("@/integrations/supabase/client", () => {
  const consulta = (tabela: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "in", "eq", "or"]) q[m] = () => q;
    q.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: tabelas[tabela] ?? [], error: null }).then(res);
    return q;
  };
  return { supabase: { from: (t: string) => consulta(t) } };
});

vi.mock("xlsx", async (importOriginal) => {
  const real = await importOriginal<typeof import("xlsx")>();
  return {
    ...real,
    writeFile: (livro: unknown, arquivo: string) => {
      escrito.livro = livro;
      escrito.arquivo = arquivo;
    },
  };
});

import {
  baixarPlanilhaDoPipeline,
  montarLinhasDoPipeline,
  resumoPorColuna,
} from "../vanguard-pipeline-planilha";
import * as XLSX from "xlsx";

const empresa = (o: Partial<KanbanCompany> & { id: string; name: string; journey_status: string }): KanbanCompany => ({
  trading_name: null,
  health_score: null,
  segment: null,
  logo_url: null,
  updated_at: "2026-11-01T12:00:00Z",
  ...o,
});

const EMPRESAS: KanbanCompany[] = [
  empresa({ id: "kr2", name: "Be You School", journey_status: "action_plan_kr2_doing", consultant_name: "Thiago Valentin", health_score: 70 }),
  empresa({ id: "onb", name: "Academia Dom Bosco", journey_status: "client_registered", is_active: false, last_sign_in_at: "2026-09-15T12:00:00Z" }),
  // Devolutiva já publicada: o quadro mostra em KR 1 · Executando.
  empresa({ id: "pub", name: "Logística Incorporadora", journey_status: "devolutiva_scheduled", reports_published_at: "2026-10-20T12:00:00Z" }),
  empresa({ id: "dev", name: "Mariana Gontijo Clinic", journey_status: "devolutiva_scheduled", owner_name: "Maranda Esteysse" }),
  // Status fora das colunas: não aparece no quadro, não entra na planilha.
  empresa({ id: "fora", name: "Status antigo", journey_status: "algo_legado" }),
];

const HOJE = new Date("2026-11-11T12:00:00Z");

describe("montarLinhasDoPipeline", () => {
  it("segue a ordem e a regra das colunas do quadro", () => {
    const linhas = montarLinhasDoPipeline(EMPRESAS, new Map(), HOJE);
    expect(linhas.map((l) => [l["Coluna do pipeline"], l.Etapa, l.Empresa])).toEqual([
      ["Onboarding", "Cadastro — Registrado", "Academia Dom Bosco"],
      ["Devolutiva", "Devolutiva — Agendada", "Mariana Gontijo Clinic"],
      ["KR 1", "Execução — KR 1", "Logística Incorporadora"],
      ["KR 2", "Execução — KR 2", "Be You School"],
    ]);
  });

  it("traz o que o card mostra: dono, consultor, health, inativa, dias parado e sem acesso", () => {
    const [onb, dev, , kr2] = montarLinhasDoPipeline(EMPRESAS, new Map(), HOJE);
    expect(onb).toMatchObject({
      "Empresa ativa": "Não",
      "Último acesso do cliente": "15/09/2026",
      "Dias sem acesso": 57,
      "Dias sem mudança": 10,
    });
    expect(dev["Dono / contato principal"]).toBe("Maranda Esteysse");
    expect(kr2).toMatchObject({ Consultor: "Thiago Valentin", "Health score": 70, "Empresa ativa": "Sim" });
  });

  it("resumo conta as empresas por coluna e o total", () => {
    const resumo = resumoPorColuna(montarLinhasDoPipeline(EMPRESAS, new Map(), HOJE));
    expect(resumo.find((r) => r["Coluna do pipeline"] === "KR 1")?.Empresas).toBe(1);
    expect(resumo.find((r) => r["Coluna do pipeline"] === "Concluído")?.Empresas).toBe(0);
    expect(resumo[resumo.length - 1]).toEqual({ "Coluna do pipeline": "Total", Empresas: 4 });
  });
});

describe("baixarPlanilhaDoPipeline", () => {
  beforeEach(() => {
    escrito.livro = null;
    escrito.arquivo = "";
    tabelas.companies = [
      { id: "dev", cnpj: "12345678000190", website: "https://clinic.com.br", number_employees: 12, created_at: "2026-03-02T12:00:00Z" },
    ];
    tabelas.company_contacts = [
      { company_id: "dev", name: "Decisor", last_name: null, role: "Sócio", email: "decisor@x.com", phone: "1", is_primary: false },
      { company_id: "dev", name: "Mariana", last_name: "Gontijo", role: "Dona", email: "mariana@clinic.com.br", phone: "(31) 99999-0000", is_primary: true },
    ];
    tabelas.company_team_members = [{ company_id: "dev", user_id: "cs1", is_primary: true }];
    tabelas.profiles = [{ id: "cs1", full_name: "Juliano Alves", email: "juliano@brl.com.br" }];
  });

  it("baixa o .xlsx com as abas Pipeline e Resumo e os contatos completos", async () => {
    const n = await baixarPlanilhaDoPipeline(EMPRESAS);
    expect(n).toBe(4);
    expect(escrito.arquivo).toMatch(/^pipeline-vanguard-\d{4}-\d{2}-\d{2}\.xlsx$/);

    const livro = escrito.livro as XLSX.WorkBook;
    expect(livro.SheetNames).toEqual(["Pipeline", "Resumo"]);
    const linhas = XLSX.utils.sheet_to_json<Record<string, unknown>>(livro.Sheets.Pipeline);
    expect(linhas).toHaveLength(4);
    expect(linhas.find((l) => l.Empresa === "Mariana Gontijo Clinic")).toMatchObject({
      CNPJ: "12345678000190",
      "Dono / contato principal": "Mariana Gontijo",
      Cargo: "Dona",
      "E-mail": "mariana@clinic.com.br",
      Telefone: "(31) 99999-0000",
      CS: "Juliano Alves",
      Funcionários: 12,
      "Cliente desde": "02/03/2026",
    });
  });
});
