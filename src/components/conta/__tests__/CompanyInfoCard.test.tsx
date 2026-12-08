import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CompanyInfoCard, type CompanySettingsData } from "@/components/conta/CompanyInfoCard";

function makeCompanyData(overrides: Partial<CompanySettingsData> = {}): CompanySettingsData {
  return {
    id: "company-1",
    name: "Empresa Teste LTDA",
    trading_name: "Empresa Teste",
    cnpj: "12.345.678/0001-90",
    segment: "Tecnologia",
    number_employees: "11-50",
    website: "https://teste.com.br",
    instagram_handle: "@teste",
    current_monthly_revenue: 50000,
    projected_annual_revenue: 700000,
    average_ticket: 1200,
    services_description: "Serviços de teste",
    ...overrides,
  };
}

describe("CompanyInfoCard", () => {
  it("dono edita os campos e o save envia os valores normalizados", () => {
    const onSave = vi.fn();
    render(<CompanyInfoCard company={makeCompanyData()} isOwner onSave={onSave} />);

    const nameInput = screen.getByLabelText("Razão Social");
    expect(nameInput).toBeEnabled();
    fireEvent.change(nameInput, { target: { value: "Nova Razão LTDA" } });
    fireEvent.change(screen.getByLabelText("Site"), { target: { value: "  " } });
    fireEvent.change(screen.getByLabelText("Faturamento Mensal"), { target: { value: "60000.5" } });

    fireEvent.click(screen.getByRole("button", { name: /salvar empresa/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Nova Razão LTDA",
        website: null,
        current_monthly_revenue: 60000.5,
        trading_name: "Empresa Teste",
      }),
    );
  });

  it("faturamento vazio persiste como null, não zero", () => {
    const onSave = vi.fn();
    render(<CompanyInfoCard company={makeCompanyData()} isOwner onSave={onSave} />);

    fireEvent.change(screen.getByLabelText("Faturamento Mensal"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /salvar empresa/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ current_monthly_revenue: null }),
    );
  });

  it("CNPJ fica desabilitado mesmo para o dono", () => {
    render(<CompanyInfoCard company={makeCompanyData()} isOwner onSave={vi.fn()} />);
    expect(screen.getByDisplayValue("12.345.678/0001-90")).toBeDisabled();
  });

  it("sócio vê tudo read-only e sem botão de salvar", () => {
    render(<CompanyInfoCard company={makeCompanyData()} isOwner={false} onSave={vi.fn()} />);

    expect(screen.getByLabelText("Razão Social")).toBeDisabled();
    expect(screen.getByLabelText("Site")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /salvar empresa/i })).not.toBeInTheDocument();
    expect(
      screen.getByText("Somente o dono da empresa pode alterar estes dados"),
    ).toBeInTheDocument();
    // valores monetários aparecem formatados, como na tela antiga
    expect(screen.getByDisplayValue("R$ 50.000")).toBeInTheDocument();
  });

  it("botão de salvar fica desabilitado enquanto salva", () => {
    render(<CompanyInfoCard company={makeCompanyData()} isOwner onSave={vi.fn()} saving />);
    expect(screen.getByRole("button", { name: /salvar empresa/i })).toBeDisabled();
  });
});
