import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ClienteEquipe } from "@/components/admin/cliente360/ClienteEquipe";
import type { CompanyTeamMember } from "@/hooks/useCompanyDetails";

// O modal de troca puxa supabase + a página AdminCarteiras; aqui só interessa
// se os gatilhos de edição aparecem, então ele é stubado.
vi.mock("@/components/admin/cliente360/AtribuirEquipeModal", () => ({
  AtribuirEquipeModal: () => null,
}));

function makeTeam(): CompanyTeamMember[] {
  return [
    {
      id: "tm-1",
      user_id: "user-cs",
      role: "cs",
      is_primary: true,
      profile: { full_name: "Ana CS", email: "ana@brl.com", avatar_url: null },
    } as CompanyTeamMember,
  ];
}

describe("ClienteEquipe", () => {
  it("readOnly esconde os gatilhos de troca", () => {
    render(<ClienteEquipe team={makeTeam()} companyId="company-1" companyName="Empresa" readOnly />);

    expect(screen.queryByRole("button", { name: /atribuir/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /alterar responsável/i })).toBeNull();
  });

  it("sem readOnly expõe Atribuir no slot vazio e Alterar no slot preenchido (admin e CS)", () => {
    render(<ClienteEquipe team={makeTeam()} companyId="company-1" companyName="Empresa" />);

    // Consultor não tem membro → botão de vincular do zero.
    expect(screen.getByRole("button", { name: /atribuir/i })).toBeInTheDocument();
    // CS já tem membro → botão de trocar responsável.
    expect(screen.getByRole("button", { name: /alterar responsável/i })).toBeInTheDocument();
  });

  it("editableRoles=consultant (visão do consultor): vincula consultor, mas não mexe no CS", () => {
    render(
      <ClienteEquipe
        team={makeTeam()}
        companyId="company-1"
        companyName="Empresa"
        editableRoles={["consultant"]}
      />,
    );

    // Slot de Consultor vazio → pode vincular.
    expect(screen.getByRole("button", { name: /atribuir/i })).toBeInTheDocument();
    // CS preenchido, mas fora dos papéis editáveis → sem botão de troca.
    expect(screen.queryByRole("button", { name: /alterar responsável/i })).toBeNull();
  });

  it("editableRoles=consultant troca o consultor já vinculado", () => {
    const team: CompanyTeamMember[] = [
      ...makeTeam(),
      {
        id: "tm-2",
        user_id: "user-consultor",
        role: "consultant",
        is_primary: true,
        profile: { full_name: "Bruno Consultor", email: "bruno@brl.com", avatar_url: null },
      } as CompanyTeamMember,
    ];
    render(
      <ClienteEquipe
        team={team}
        companyId="company-1"
        companyName="Empresa"
        editableRoles={["consultant"]}
      />,
    );

    // Só um "Alterar": o do consultor. O do CS continua escondido.
    expect(screen.getAllByRole("button", { name: /alterar responsável/i })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /atribuir/i })).toBeNull();
  });
});
