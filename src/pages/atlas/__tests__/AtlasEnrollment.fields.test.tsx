import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { renderWithProviders } from '@/test/utils';
import AtlasEnrollment from '@/pages/atlas/AtlasEnrollment';

// Comportamento de entrada dos campos do formulário de /atlas/acesso/<slug>:
// máscaras e prefixos, no mesmo padrão do cadastro de empresa (BRL-310).

const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    auth: { signInWithPassword: vi.fn(), verifyOtp: vi.fn() },
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => ({ user: null, isAuthenticated: false, isLoading: false }),
}));

async function renderPastGate() {
  // O gate do código de acesso valida via atlas-enroll com dry_run.
  invoke.mockResolvedValue({
    data: { valid: true, event: { slug: 'evento-teste', name: 'Evento Teste' } },
    error: null,
  });

  renderWithProviders(
    <Routes>
      <Route path="/atlas/acesso/:eventSlug" element={<AtlasEnrollment />} />
    </Routes>,
    { initialEntries: ['/atlas/acesso/evento-teste'] },
  );

  const codeInput = await screen.findByLabelText(/código/i);
  fireEvent.change(codeInput, { target: { value: 'CODIGO123' } });
  fireEvent.click(screen.getByRole('button', { name: /continuar/i }));

  // O formulário só monta depois do gate.
  await waitFor(() => expect(screen.getByLabelText(/Nome completo/i)).toBeInTheDocument());
}

describe('AtlasEnrollment — entrada dos campos', () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it('anos de mercado e nº de colaboradores aceitam apenas dígitos', async () => {
    await renderPastGate();

    const anos = screen.getByLabelText(/Anos de mercado/i) as HTMLInputElement;
    fireEvent.change(anos, { target: { value: 'abc,d.E12' } });
    expect(anos.value).toBe('12');

    const colaboradores = screen.getByLabelText(/colaboradores/i) as HTMLInputElement;
    fireEvent.change(colaboradores, { target: { value: '3a,b.5E' } });
    expect(colaboradores.value).toBe('35');
  });

  it('receita projetada e ticket médio aplicam a máscara BRL', async () => {
    await renderPastGate();

    const receita = screen.getByLabelText(/Receita anual projetada/i) as HTMLInputElement;
    fireEvent.change(receita, { target: { value: '2000000' } });
    expect(receita.value).toBe('20.000,00');

    const ticket = screen.getByLabelText(/Ticket médio/i) as HTMLInputElement;
    fireEvent.change(ticket, { target: { value: '35000' } });
    expect(ticket.value).toBe('350,00');
  });

  it('site e LinkedIn mostram o prefixo https:// e não o guardam no valor', async () => {
    await renderPastGate();

    expect(screen.getAllByText('https://').length).toBeGreaterThanOrEqual(3);

    const site = screen.getByLabelText(/^Site$/i) as HTMLInputElement;
    // Colar com o esquema não duplica o prefixo.
    fireEvent.change(site, { target: { value: 'https://minhaempresa.com.br' } });
    expect(site.value).toBe('minhaempresa.com.br');

    const linkedinEmpresa = screen.getByLabelText(/LinkedIn da empresa/i) as HTMLInputElement;
    fireEvent.change(linkedinEmpresa, { target: { value: 'https://linkedin.com/company/x' } });
    expect(linkedinEmpresa.value).toBe('linkedin.com/company/x');

    const linkedinPessoal = screen.getByLabelText(/LinkedIn pessoal/i) as HTMLInputElement;
    fireEvent.change(linkedinPessoal, { target: { value: 'http://linkedin.com/in/y' } });
    expect(linkedinPessoal.value).toBe('linkedin.com/in/y');
  });

  it('Instagram mostra o prefixo @ e não o guarda no valor', async () => {
    await renderPastGate();

    const prefixes = screen.getAllByText('@');
    expect(prefixes.length).toBeGreaterThanOrEqual(2);

    // O prefixo precisa ocupar largura no fluxo. Quando era absolute + padding
    // calculado em `ch`, o "@" (mais largo que o "0") cobria o texto digitado.
    for (const span of prefixes) {
      expect(span.className).not.toMatch(/absolute/);
      expect(span.className).toMatch(/shrink-0/);
    }

    const igEmpresa = screen.getByLabelText(/Instagram da empresa/i) as HTMLInputElement;
    fireEvent.change(igEmpresa, { target: { value: '@minhaempresa' } });
    expect(igEmpresa.value).toBe('minhaempresa');

    const igPessoal = screen.getByLabelText(/Instagram pessoal/i) as HTMLInputElement;
    fireEvent.change(igPessoal, { target: { value: '@@meu_perfil' } });
    expect(igPessoal.value).toBe('meu_perfil');
  });

  it('CNPJ aplica a máscara do cadastro de empresa', async () => {
    await renderPastGate();

    const cnpj = screen.getByLabelText(/CNPJ/i) as HTMLInputElement;
    fireEvent.change(cnpj, { target: { value: '11222333000181' } });
    expect(cnpj.value).toBe('11.222.333/0001-81');
  });
});
