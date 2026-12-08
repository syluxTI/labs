// Aba Onboarding do Hub (/hub#onboarding): listar → abrir a gaveta → corrigir.
// O gate de verdade é o das RPCs (testado no banco); aqui o supabase é mockado
// e o alvo é o comportamento da tela — sobretudo o round-trip de formato: o
// jsonb guarda E.164 / dígitos / reais inteiros, a tela mostra mascarado e o
// que volta pro banco tem que ser normalizado de novo.
//
// Alunos da Academia (list_onboarding_academia) entram na mesma lista: não têm
// formulário ClickSign, o onboarding deles é convite → cadastro → matrícula.

import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { OnboardingRespostasTab } from "../OnboardingRespostasTab";

const rpcMock = vi.fn();
const createSignedUrlMock = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
    storage: {
      from: () => ({ createSignedUrl: (...args: unknown[]) => createSignedUrlMock(...args) }),
    },
  },
}));

const roleMock = vi.fn(() => "cs");
vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ role: roleMock() }),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const RESPONDIDO = {
  document_key: "doc-1",
  produto: "vanguard",
  email_destino: "fulano@acme.com",
  representante_nome: "Fulano de Tal",
  representante_email: "fulano@acme.com",
  razao_social: "ACME LTDA",
  cnpj: "12345678000195",
  link_status: "submitted",
  sent_at: "2026-08-10T12:00:00Z",
  submitted_at: "2026-08-11T12:00:00Z",
  provision_status: "created",
  provision_error: null,
  provisioned_user_id: "user-1",
  respostas: {
    nome_completo: "Fulano de Tal",
    email: "fulano@acme.com",
    whatsapp: "+5561983859034",
    nome_empresa: "ACME LTDA",
    cnpj: "12345678000195",
    ticket_medio: "20000",
    estado_civil: "Solteiro(a)",
    campo_legado: "valor antigo",
    ticket_medio_original: "cerca de 20 mil",
    foto_typeform_url: `https://api.typeform.com/responses/files/${"a".repeat(64)}/IMG_7673.png`,
  },
  updated_at: null,
  updated_by_name: null,
  data_contrato: "2026-08-09",
  contrato_expira_em: "2099-08-09",
};

const PENDENTE = {
  ...RESPONDIDO,
  document_key: "doc-2",
  produto: "iron",
  representante_nome: "Ciclano",
  email_destino: "ciclano@beta.com",
  razao_social: "BETA ME",
  link_status: "sent",
  submitted_at: null,
  provision_status: null,
  provisioned_user_id: null,
  respostas: null,
  // Sem PDF no bucket → sem vigência extraída (o caso da maioria).
  data_contrato: null,
  contrato_expira_em: null,
};

const SEM_ACADEMIA = {
  user_id: null,
  matricula_id: null,
  invite_id: null,
  company_id: null,
  etapa: null,
  progresso_pct: null,
  convite_enviado_em: null,
  convite_aberto_em: null,
  convite_enviado_por: null,
  produtos_liberados_em: null,
  produtos_erro: null,
  conta_criada_em: null,
  ultimo_login_em: null,
  acesso_liberado_em: null,
  trilha_aberta_em: null,
  concluida_em: null,
  primeiro_acesso_em: null,
  ultimo_acesso_em: null,
  dias_com_acesso: 0,
  cs_nome: null,
  acesso_expira_em: null,
};

const ALUNO = {
  ...SEM_ACADEMIA,
  linha_key: "matricula:m-1",
  user_id: "user-9",
  matricula_id: "m-1",
  invite_id: "inv-1",
  nome: "Beltrana Souza",
  email: "beltrana@gama.com",
  empresa: "Gama Consultoria",
  company_id: "co-9",
  status: "ativa",
  etapa: "devolutiva",
  progresso_pct: 40,
  convite_enviado_em: "2026-11-23T15:00:00Z",
  convite_aberto_em: "2026-11-24T15:00:00Z",
  convite_enviado_por: "Ana CS",
  produtos_liberados_em: "2026-11-25T15:00:00Z",
  conta_criada_em: "2026-11-25T14:00:00Z",
  ultimo_login_em: "2026-11-26T12:00:00Z",
  acesso_liberado_em: "2026-11-25T15:00:00Z",
  primeiro_acesso_em: "2026-11-25",
  ultimo_acesso_em: "2026-11-27",
  dias_com_acesso: 3,
  cs_nome: "Bruno CS",
};

const CONVIDADO = {
  ...SEM_ACADEMIA,
  linha_key: "convite:inv-2",
  invite_id: "inv-2",
  nome: "Joana Prado",
  email: "joana@delta.com",
  empresa: "Delta ME",
  status: "convite_enviado",
  convite_enviado_em: "2026-11-26T10:00:00Z",
  convite_enviado_por: "Ana CS",
};

function mockRpc({
  forms = [RESPONDIDO, PENDENTE] as unknown[],
  academia = [ALUNO, CONVIDADO] as unknown[],
  academiaError = null as { message: string } | null,
} = {}) {
  rpcMock.mockImplementation((fn: string) => {
    if (fn === "list_onboarding_form_submissions") {
      return Promise.resolve({ data: forms, error: null });
    }
    if (fn === "list_onboarding_academia") {
      return Promise.resolve(
        academiaError ? { data: null, error: academiaError } : { data: academia, error: null },
      );
    }
    return Promise.resolve({ data: { status: "ok" }, error: null });
  });
}

beforeEach(() => {
  rpcMock.mockReset();
  createSignedUrlMock.mockReset();
  roleMock.mockReturnValue("cs");
  mockRpc();
  createSignedUrlMock.mockResolvedValue({ data: { signedUrl: "https://signed" }, error: null });
});

async function abrirGaveta(nome: string) {
  renderWithProviders(<OnboardingRespostasTab />);
  const linha = await screen.findByText(nome);
  fireEvent.click(linha);
}

describe("OnboardingRespostasTab", () => {
  it("lista respondidos e pendentes com o status do link", async () => {
    renderWithProviders(<OnboardingRespostasTab />);
    expect(await screen.findByText("Fulano de Tal")).toBeInTheDocument();
    expect(screen.getByText("Ciclano")).toBeInTheDocument();
    expect(screen.getByText("Respondido")).toBeInTheDocument();
    expect(screen.getByText("Aguardando resposta")).toBeInTheDocument();
  });

  // TI-505: validade do contrato (data_contrato + vigência do PDF assinado).
  it("mostra a validade do contrato na lista e — para quem não tem PDF", async () => {
    renderWithProviders(<OnboardingRespostasTab />);
    expect(await screen.findByText("09/08/2099")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("contrato vencido aparece marcado como expirado", async () => {
    mockRpc({ forms: [{ ...RESPONDIDO, contrato_expira_em: "2020-01-31" }], academia: [] });
    renderWithProviders(<OnboardingRespostasTab />);
    expect(await screen.findByText(/31\/01\/2020\s*\(expirado\)/)).toBeInTheDocument();
  });

  it("gaveta traz a validade no cabeçalho", async () => {
    await abrirGaveta("Fulano de Tal");
    // Coluna da tabela + linha do cabeçalho da gaveta.
    expect((await screen.findAllByText(/Contrato válido até/)).length).toBeGreaterThan(1);
    expect(screen.getAllByText("09/08/2099").length).toBeGreaterThan(1);
  });

  it("busca filtra por empresa", async () => {
    renderWithProviders(<OnboardingRespostasTab />);
    await screen.findByText("Fulano de Tal");
    fireEvent.change(screen.getByPlaceholderText(/Buscar por nome/i), {
      target: { value: "beta" },
    });
    expect(screen.queryByText("Fulano de Tal")).not.toBeInTheDocument();
    expect(screen.getByText("Ciclano")).toBeInTheDocument();
  });

  it("gaveta exibe as respostas mascaradas, não o formato do banco", async () => {
    await abrirGaveta("Fulano de Tal");
    expect(await screen.findByText("(61) 98385-9034")).toBeInTheDocument();
    expect(screen.getByText("12.345.678/0001-95")).toBeInTheDocument();
    expect(screen.getByText("20.000,00")).toBeInTheDocument();
    // Chave sem FieldDef não some: cai em "Outras respostas", com o nome
    // legível no lugar da chave crua.
    expect(screen.getByText("Campo legado")).toBeInTheDocument();
    expect(screen.queryByText("campo_legado")).not.toBeInTheDocument();
  });

  it("chave _original de campo conhecido vira o rótulo do campo", async () => {
    await abrirGaveta("Fulano de Tal");
    expect(
      await screen.findByText("Qual é o ticket médio da empresa? — como o cliente respondeu"),
    ).toBeInTheDocument();
    expect(screen.getByText("cerca de 20 mil")).toBeInTheDocument();
  });

  // A URL do Typeform tem ~130 caracteres sem espaço: renderizada crua, empurra
  // a largura da gaveta. Vira âncora curta com o endereço no title.
  it("URL em Outras respostas vira link curto, não texto cru", async () => {
    await abrirGaveta("Fulano de Tal");
    const link = await screen.findByRole("link", { name: /abrir em nova aba/i });
    expect(link).toHaveAttribute("href", RESPONDIDO.respostas.foto_typeform_url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("title", RESPONDIDO.respostas.foto_typeform_url);
    expect(screen.queryByText(RESPONDIDO.respostas.foto_typeform_url)).not.toBeInTheDocument();
  });

  it("quem não respondeu não ganha botão de edição", async () => {
    await abrirGaveta("Ciclano");
    expect(await screen.findByText(/ainda não respondeu/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Editar respostas/i })).not.toBeInTheDocument();
  });

  it("CS edita e o payload volta normalizado, preservando chaves desconhecidas", async () => {
    await abrirGaveta("Fulano de Tal");
    fireEvent.click(await screen.findByRole("button", { name: /Editar respostas/i }));

    const telefone = screen.getByDisplayValue("(61) 98385-9034");
    fireEvent.change(telefone, { target: { value: "61 99999 8888" } });
    expect((telefone as HTMLInputElement).value).toBe("(61) 99999-8888");

    fireEvent.click(screen.getByRole("button", { name: /Salvar alterações/i }));

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("update_onboarding_form_respostas", {
        p_document_key: "doc-1",
        p_respostas: expect.objectContaining({
          whatsapp: "+5561999998888",
          cnpj: "12345678000195",
          ticket_medio: "20000",
          campo_legado: "valor antigo",
          ticket_medio_original: "cerca de 20 mil",
        }),
      });
    });
  });

  // isValidCNPJ do repo só exige os 14 dígitos — o caso inválido é o
  // incompleto, não o "11111111111111".
  it("formato inválido barra o save", async () => {
    await abrirGaveta("Fulano de Tal");
    fireEvent.click(await screen.findByRole("button", { name: /Editar respostas/i }));

    fireEvent.change(screen.getByDisplayValue("12.345.678/0001-95"), {
      target: { value: "12345" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Salvar alterações/i }));

    expect(await screen.findByText(/CNPJ inválido/i)).toBeInTheDocument();
    expect(rpcMock).not.toHaveBeenCalledWith(
      "update_onboarding_form_respostas",
      expect.anything(),
    );
  });

  // Expirar o link é ação de admin: corta o acesso do cliente ao formulário.
  it("admin expira o link pendente após confirmar", async () => {
    roleMock.mockReturnValue("admin");
    await abrirGaveta("Ciclano");

    fireEvent.click(await screen.findByRole("button", { name: /Expirar link de envio/i }));
    expect(await screen.findByText(/Expirar o link de Ciclano\?/i)).toBeInTheDocument();
    expect(rpcMock).not.toHaveBeenCalledWith("expire_onboarding_form_link", expect.anything());

    fireEvent.click(screen.getByRole("button", { name: /^Expirar link$/i }));
    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith("expire_onboarding_form_link", {
        p_document_key: "doc-2",
      });
    });
  });

  it("CS não expira link, e link já respondido não é expirável nem pelo admin", async () => {
    await abrirGaveta("Ciclano");
    expect(await screen.findByText(/ainda não respondeu/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Expirar link de envio/i }),
    ).not.toBeInTheDocument();

    roleMock.mockReturnValue("admin");
    await abrirGaveta("Fulano de Tal");
    expect(await screen.findAllByText("(61) 98385-9034")).not.toHaveLength(0);
    expect(
      screen.queryByRole("button", { name: /Expirar link de envio/i }),
    ).not.toBeInTheDocument();
  });

  it("consultor consulta sem botão de edição, e a conta abre na aba Clientes", async () => {
    roleMock.mockReturnValue("consultant");
    await abrirGaveta("Fulano de Tal");
    expect(await screen.findByText("(61) 98385-9034")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Editar respostas/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Expirar link de envio/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver a conta provisionada/i })).toHaveAttribute(
      "href",
      "/#clientes",
    );
  });

  describe("alunos da Academia", () => {
    it("aparecem na lista com o status do acesso, junto dos formulários", async () => {
      renderWithProviders(<OnboardingRespostasTab />);
      expect(await screen.findByText("Beltrana Souza")).toBeInTheDocument();
      expect(screen.getByText("Joana Prado")).toBeInTheDocument();
      expect(screen.getByText("Fulano de Tal")).toBeInTheDocument();
      expect(screen.getByText("Acesso liberado")).toBeInTheDocument();
      expect(screen.getByText("Convite enviado")).toBeInTheDocument();
      expect(screen.getAllByText("academia")).toHaveLength(2);
    });

    it("lista em ordem do mais recente, misturando as duas fontes", async () => {
      mockRpc({
        forms: [RESPONDIDO, { ...PENDENTE, link_status: "pending_send", sent_at: null }],
      });
      renderWithProviders(<OnboardingRespostasTab />);
      await screen.findByText("Beltrana Souza");
      const nomes = screen
        .getAllByRole("row")
        .slice(1)
        .map((tr) => tr.querySelector(".font-medium")?.textContent);
      // Ciclano não tem data (link nem enviado ainda) e fica no topo, como na
      // RPC; depois convite 26/11, acesso 25/11 e o formulário de agosto.
      expect(nomes).toEqual(["Ciclano", "Joana Prado", "Beltrana Souza", "Fulano de Tal"]);
    });

    it("busca pelo nome acha o aluno e mostra quando o acesso foi liberado", async () => {
      renderWithProviders(<OnboardingRespostasTab />);
      await screen.findByText("Beltrana Souza");
      fireEvent.change(screen.getByPlaceholderText(/Buscar por nome/i), {
        target: { value: "beltrana" },
      });
      expect(screen.getByText("Beltrana Souza")).toBeInTheDocument();
      expect(screen.queryByText("Fulano de Tal")).not.toBeInTheDocument();
      expect(screen.queryByText("Joana Prado")).not.toBeInTheDocument();
      expect(screen.getByText(/25\/11\/2026/)).toBeInTheDocument();
      expect(screen.getByText("acesso liberado")).toBeInTheDocument();
    });

    it("busca por \"academia\" filtra só os alunos", async () => {
      renderWithProviders(<OnboardingRespostasTab />);
      await screen.findByText("Beltrana Souza");
      fireEvent.change(screen.getByPlaceholderText(/Buscar por nome/i), {
        target: { value: "academia" },
      });
      expect(screen.getByText("Beltrana Souza")).toBeInTheDocument();
      expect(screen.getByText("Joana Prado")).toBeInTheDocument();
      expect(screen.queryByText("Fulano de Tal")).not.toBeInTheDocument();
      expect(screen.queryByText("Ciclano")).not.toBeInTheDocument();
    });

    it("gaveta do aluno mostra convite, conta, acesso e trilha, sem edição", async () => {
      await abrirGaveta("Beltrana Souza");
      expect(await screen.findByText("Convite e acesso")).toBeInTheDocument();
      expect(screen.getByText(/por Ana CS/)).toBeInTheDocument();
      expect(screen.getByText("Etapa: Devolutiva")).toBeInTheDocument();
      expect(screen.getByText("3 dias")).toBeInTheDocument();
      expect(screen.getByText("27/11/2026")).toBeInTheDocument();
      expect(screen.getByText("40%")).toBeInTheDocument();
      expect(screen.getByText("Bruno CS")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Editar respostas/i })).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Ver a conta na aba Usuários/i })).toHaveAttribute(
        "href",
        "/#usuarios",
      );
    });

    it("convidado sem cadastro: a gaveta diz que ainda não se cadastrou", async () => {
      await abrirGaveta("Joana Prado");
      expect(await screen.findByText(/ainda não se cadastrou pelo convite/i)).toBeInTheDocument();
      expect(screen.queryByText("Trilha")).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /Ver a conta/i })).not.toBeInTheDocument();
    });

    it("falha ao carregar a Academia não esconde os formulários", async () => {
      mockRpc({ academiaError: { message: "boom" } });
      renderWithProviders(<OnboardingRespostasTab />);
      expect(await screen.findByText("Fulano de Tal")).toBeInTheDocument();
      expect(
        screen.getByText(/Não foi possível carregar os alunos da Academia: boom/),
      ).toBeInTheDocument();
      expect(screen.queryByText("Beltrana Souza")).not.toBeInTheDocument();
    });
  });
});
