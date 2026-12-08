// Smoke do fluxo da página pública de onboarding (fase 4 ClickSign):
// desafio do e-mail → estados terminais → intro com dados travados do
// contrato → wizard pergunta-a-pergunta → submit.
// O backend (RPCs/token/desafio real) é coberto pelos testes locais das edge
// functions; aqui o supabase client é mockado e o alvo é o comportamento da
// página.

import type { CSSProperties, ReactNode } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import OnboardingFormPage from "../OnboardingFormPage";
import { type FieldDef, VANGUARD_SECTIONS } from "../onboarding-fields";

const invokeMock = vi.fn();
const uploadToSignedUrlMock = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invokeMock(...args) },
    storage: {
      from: () => ({
        uploadToSignedUrl: (...args: unknown[]) => uploadToSignedUrlMock(...args),
      }),
    },
  },
}));

// AnimatePresence mode="wait" atrasa desmontagens esperando animações que o
// jsdom não roda — passthrough determinístico para os testes.
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  motion: {
    div: (props: Record<string, unknown>) => {
      const { children, className, style } = props as {
        children?: ReactNode;
        className?: string;
        style?: CSSProperties;
      };
      return (
        <div className={className} style={style}>
          {children}
        </div>
      );
    },
  },
}));

const TOKEN = "ab".repeat(32);

const FULL_PREFILL = {
  nome: "teste 2",
  email: "cliente@empresa.com.br",
  whatsapp: "+5561981219018",
  empresa: "TESTE 2",
  cnpj: "66955150000167",
};

// Campos vanguard que viram perguntas quando o prefill do contrato está
// completo (os 5 prefilláveis ficam travados na intro).
const PREFILL_FIELD_IDS = ["nome_completo", "email", "whatsapp", "nome_empresa", "cnpj"];
const VANGUARD_EDITABLE: FieldDef[] = VANGUARD_SECTIONS.flatMap((s) => s.fields).filter(
  (f) => !PREFILL_FIELD_IDS.includes(f.id),
);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/onboarding/${TOKEN}`]}>
      <Routes>
        <Route path="/onboarding/:token" element={<OnboardingFormPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function passChallenge(email = "cliente@empresa.com.br") {
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: /Acessar formulário/ }));
}

function valueFor(field: FieldDef): string {
  // Digitação crua — a máscara do campo transforma no onChange.
  if (field.format === "moeda") return "1000000"; // → "10.000,00"
  if (field.format === "inteiro") return "42";
  if (field.type === "date") return "2000-01-01";
  if (field.type === "number") return "3";
  return "resposta";
}

// Percorrer o wizard inteiro custa caro: são ~24 perguntas e cada escolha
// auto-avança com um setTimeout real de 350ms — ou seja, 8,4s de piso só de
// relógio. Isolado dá ~5s, mas o CI roda `test:coverage`, e a instrumentação
// do v8 multiplica isso: medido, 24s por teste rodando o arquivo sozinho COM
// coverage. 30s não cabia e o CI quebrava sempre; 120s dá folga pra variação
// de runner sem esconder teste pendurado (o resto da suíte usa o default).
const WIZARD_TIMEOUT = 120_000;

// Responde todas as perguntas do vanguard e envia na última.
async function preencherWizard() {
  for (let i = 0; i < VANGUARD_EDITABLE.length; i++) {
    const field = VANGUARD_EDITABLE[i];
    const isLast = i === VANGUARD_EDITABLE.length - 1;
    if (field.type === "select" || field.type === "radio") {
      // Escolha auto-avança (350ms) — sem clicar em Continuar.
      fireEvent.click(await screen.findByRole("button", { name: field.options![0] }));
      continue;
    }
    if (field.type === "dropdown") {
      // <select> nativo também auto-avança ao escolher.
      const select = await screen.findByLabelText(field.label);
      fireEvent.change(select, { target: { value: field.options![0] } });
      continue;
    }
    if (field.type !== "file") {
      const input = await screen.findByLabelText(field.label);
      fireEvent.change(input, { target: { value: valueFor(field) } });
    } else {
      // Upload é obrigatório: anexa um arquivo antes de continuar.
      const input = await screen.findByLabelText(field.label);
      fireEvent.change(input, {
        target: { files: [new File(["x"], "foto.png", { type: "image/png" })] },
      });
    }
    fireEvent.click(
      screen.getByRole("button", { name: isLast ? "Enviar respostas" : /Continuar/ }),
    );
  }
}

describe("OnboardingFormPage", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    uploadToSignedUrlMock.mockReset();
  });

  it("começa no desafio do e-mail, sem nenhum dado exposto", () => {
    renderPage();
    expect(screen.getByText("Confirme seu e-mail")).toBeInTheDocument();
    expect(screen.queryByText("Sua empresa")).not.toBeInTheDocument();
  });

  it("desafio errado mostra erro e permanece bloqueando o form", async () => {
    invokeMock.mockResolvedValue({ data: { status: "challenge_failed", blocked: false }, error: null });
    renderPage();
    passChallenge("intruso@gmail.com");
    expect(await screen.findByText(/E-mail não confere/)).toBeInTheDocument();
    expect(screen.queryByText("Sua empresa")).not.toBeInTheDocument();
  });

  it("link expirado cai na tela terminal", async () => {
    invokeMock.mockResolvedValue({ data: { status: "expired" }, error: null });
    renderPage();
    passChallenge();
    expect(await screen.findByText("Link expirado")).toBeInTheDocument();
  });

  it("desafio ok abre a intro com os dados do contrato travados", async () => {
    invokeMock.mockResolvedValue({
      data: { status: "ok", produto: "vanguard", prefill: FULL_PREFILL, uploads: {} },
      error: null,
    });
    renderPage();
    passChallenge();

    // Intro: título do produto + resumo travado do contrato.
    expect(await screen.findByText("Programa Vanguard I.E")).toBeInTheDocument();
    expect(screen.getByText("Dados do seu contrato")).toBeInTheDocument();
    expect(screen.getByText("teste 2")).toBeInTheDocument();
    expect(screen.getByText("66955150000167")).toBeInTheDocument();

    // Campos do contrato não viram perguntas editáveis…
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));
    // …a primeira pergunta é o primeiro campo NÃO travado do vanguard.
    expect(await screen.findByLabelText("Instagram pessoal")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Nome completo/)).not.toBeInTheDocument();
  });

  it("prefill parcial: campo sem dado do contrato vira pergunta editável", async () => {
    invokeMock.mockResolvedValueOnce({
      data: { status: "ok", produto: "vanguard", prefill: { nome: "teste 2" }, uploads: {} },
      error: null,
    });
    renderPage();
    passChallenge();

    await screen.findByText("Programa Vanguard I.E");
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));
    // nome veio do contrato (travado na intro); e-mail não veio → 1ª pergunta.
    const emailInput = await screen.findByLabelText(/E-mail/);
    expect(emailInput).not.toBeDisabled();
    expect(screen.queryByLabelText(/Nome completo/)).not.toBeInTheDocument();

    // Checagem do cadastro de usuário: e-mail inválido não avança.
    fireEvent.change(emailInput, { target: { value: "sem-arroba" } });
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    expect(await screen.findByText("E-mail inválido.")).toBeInTheDocument();
    expect(screen.getByLabelText(/E-mail/)).toBeInTheDocument();
  });

  it("percorre o wizard inteiro e submete (respostas incluem o prefill)", async () => {
    invokeMock
      .mockResolvedValueOnce({
        data: { status: "ok", produto: "vanguard", prefill: FULL_PREFILL, uploads: {} },
        error: null,
      })
      .mockResolvedValueOnce({ data: { status: "ok", provision: "created" }, error: null });
    renderPage();
    passChallenge();

    await screen.findByText("Programa Vanguard I.E");
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));

    await preencherWizard();

    // provision "created" → tela final anuncia o cadastro na BRL Labs.
    expect(await screen.findByText("Você foi cadastrado na BRL Labs!")).toBeInTheDocument();
    const [name, payload] = invokeMock.mock.calls[1] as [string, { body: Record<string, unknown> }];
    expect(name).toBe("onboarding-form-submit");
    expect(payload.body).toMatchObject({
      token: TOKEN,
      produto: "vanguard",
      respostas: expect.objectContaining({
        nome_completo: "teste 2",
        cnpj: "66955150000167",
        instagram_pessoal: "resposta",
        estado_civil: "Solteiro(a)",
        // Moeda mascarada no input ("10.000,00") vai pro storage como reais
        // inteiros, padrão do cadastro de empresa; inteiro fica só dígitos.
        faturamento_medio_2025: "10000",
        ticket_medio: "10000",
        qtd_colaboradores: "42",
        qtd_filhos: "Não tenho filhos",
        segmento: "Agronegócio",
        tem_socios: "42",
      }),
    });
  }, WIZARD_TIMEOUT);

  // Cliente recorrente (fase 5): conta/empresa já existiam, o contrato só
  // acrescentou produtos — nada de senha temporária na tela final.
  it("provision 'attached' anuncia acesso liberado na conta existente", async () => {
    invokeMock
      .mockResolvedValueOnce({
        data: { status: "ok", produto: "vanguard", prefill: FULL_PREFILL, uploads: {} },
        error: null,
      })
      .mockResolvedValueOnce({ data: { status: "ok", provision: "attached" }, error: null });
    renderPage();
    passChallenge();

    await screen.findByText("Programa Vanguard I.E");
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));
    await preencherWizard();

    expect(await screen.findByText("Acesso liberado na sua conta!")).toBeInTheDocument();
    expect(screen.queryByText("Você foi cadastrado na BRL Labs!")).not.toBeInTheDocument();
    expect(screen.getByText(/senha de sempre/)).toBeInTheDocument();
  }, WIZARD_TIMEOUT);

  it("barra de navegação marca as respondidas e leva de volta à pergunta", async () => {
    invokeMock.mockResolvedValueOnce({
      data: { status: "ok", produto: "vanguard", prefill: FULL_PREFILL, uploads: {} },
      error: null,
    });
    renderPage();
    passChallenge();

    await screen.findByText("Programa Vanguard I.E");
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));

    const total = VANGUARD_EDITABLE.length;
    expect(await screen.findByText(`0 de ${total} respondidas`)).toBeInTheDocument();

    // Responde a 1ª pergunta e avança para a 2ª (upload da foto).
    fireEvent.change(await screen.findByLabelText("Instagram pessoal"), {
      target: { value: "@perfil" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));

    expect(await screen.findByText(`1 de ${total} respondidas`)).toBeInTheDocument();
    // Pergunta ainda não alcançada não é clicável (não vira atalho para pular).
    expect(screen.getByRole("button", { name: "Cite 3 hobbies seus" })).toBeDisabled();

    // Clicar na pergunta já respondida volta para ela, com a resposta intacta.
    fireEvent.click(screen.getByRole("button", { name: "Instagram pessoal" }));
    expect(await screen.findByLabelText("Instagram pessoal")).toHaveValue("@perfil");
  });

  it("pergunta obrigatória vazia bloqueia o avanço no front", async () => {
    invokeMock.mockResolvedValueOnce({
      data: { status: "ok", produto: "vanguard", prefill: {}, uploads: {} },
      error: null,
    });
    renderPage();
    passChallenge();

    await screen.findByText("Programa Vanguard I.E");
    fireEvent.click(screen.getByRole("button", { name: /Começar/ }));

    // Sem prefill, a 1ª pergunta é "Nome completo" (obrigatória).
    await screen.findByLabelText(/Nome completo/);
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));

    expect(await screen.findByText("Este campo é obrigatório.")).toBeInTheDocument();
    // Segue na mesma pergunta; só a chamada do contexto saiu do front.
    expect(screen.getByLabelText(/Nome completo/)).toBeInTheDocument();
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });
});
