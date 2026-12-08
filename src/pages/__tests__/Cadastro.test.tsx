import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { renderWithProviders } from '@/test/utils';
import Cadastro from '@/pages/Cadastro';
import Login from '@/pages/Login';

// Página pública — sem sessão por padrão; o caso "já autenticado" muda o mock.
const mockAuth = {
  isAuthenticated: false,
  loading: false,
  signInWithEmail: vi.fn(),
};

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockAuth,
}));

const invoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));

vi.mock('@/lib/sentry', () => ({
  captureError: vi.fn(),
}));

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText(/Nome Completo/), { target: { value: 'Maria Souza' } });
  fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: 'maria@teste.com' } });
  fireEvent.change(screen.getByLabelText(/Contato/), { target: { value: '11999998888' } });
  fireEvent.change(screen.getByLabelText(/^Senha \*/), { target: { value: 'Trilha9Vento' } });
  fireEvent.change(screen.getByLabelText(/Confirmar Senha/), { target: { value: 'Trilha9Vento' } });
  fireEvent.click(screen.getByLabelText(/Li e aceito/));
}

describe('Cadastro (/cadastro — BRL-310, só a conta do usuário)', () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    mockAuth.isAuthenticated = false;
    localStorage.clear();
  });

  it('renderiza só campos de perfil — sem empresa/CNPJ (empresa nasce em /selecionar-empresa)', () => {
    renderWithProviders(<Cadastro />);
    expect(screen.getByLabelText(/Nome Completo/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Contato/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Nome da Empresa/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/CNPJ/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Cargo/)).not.toBeInTheDocument();
    // Redes pessoais saíram do cadastro.
    expect(screen.queryByText(/Suas redes sociais/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Instagram pessoal/)).not.toBeInTheDocument();
  });

  it('não envia sem os obrigatórios e sem o aceite de termos', async () => {
    renderWithProviders(<Cadastro />);
    fireEvent.click(screen.getByRole('button', { name: /Criar conta/ }));
    await waitFor(() => {
      expect(screen.getByText(/Mínimo 2 caracteres/)).toBeInTheDocument();
    });
    expect(screen.getByText(/aceitar a Política de Privacidade/)).toBeInTheDocument();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('envia payload SEM bloco company — só contact com aceite', async () => {
    renderWithProviders(<Cadastro />);
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: /Criar conta/ }));

    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    const [fn, opts] = invoke.mock.calls[0] as [string, { body: any }];
    expect(fn).toBe('register-company');
    expect(opts.body.company).toBeUndefined();
    expect(opts.body.contact).toMatchObject({
      full_name: 'Maria Souza',
      email: 'maria@teste.com',
      phone: '11999998888',
      password: 'Trilha9Vento',
      accepted_terms: true,
    });
    // Redes pessoais saíram do formulário: nem vão no payload.
    expect(opts.body.contact.instagram_personal).toBeUndefined();
  });

  it('exibe o erro devolvido pelo backend sem navegar', async () => {
    invoke.mockResolvedValue({ data: { error: 'Este e-mail já possui cadastro.' }, error: null });
    renderWithProviders(<Cadastro />);
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: /Criar conta/ }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: /Criar conta/ })).toBeInTheDocument();
  });

  it('redireciona autenticados para /produtos', () => {
    mockAuth.isAuthenticated = true;
    renderWithProviders(
      <Routes>
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/produtos" element={<div>PRODUTOS</div>} />
      </Routes>,
      { initialEntries: ['/cadastro'] },
    );
    expect(screen.getByText('PRODUTOS')).toBeInTheDocument();
  });
});

describe('Login → /cadastro (links antigos)', () => {
  beforeEach(() => {
    mockAuth.isAuthenticated = false;
  });

  it('redireciona /login?ref=ABC para /cadastro preservando o código', () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/cadastro" element={<Cadastro />} />
      </Routes>,
      { initialEntries: ['/login?ref=ABC123'] },
    );
    expect(screen.getByText(/Cadastro via indicação BRL Match/)).toBeInTheDocument();
    expect(screen.getByText('ABC123')).toBeInTheDocument();
  });

  it('redireciona /login?signup=1 para /cadastro', () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/cadastro" element={<Cadastro />} />
      </Routes>,
      { initialEntries: ['/login?signup=1'] },
    );
    expect(screen.getByText(/Crie sua conta/)).toBeInTheDocument();
  });
});
