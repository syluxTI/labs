import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { renderWithProviders } from '@/test/utils';
import SelectCompany from '@/pages/SelectCompany';
import {
  hasConfirmedCompanyThisSession,
  clearCompanyConfirmation,
  markCompanyConfirmed,
} from '@/lib/activeCompany';

const USER_ID = '00000000-0000-0000-0000-000000000001';

const mockOwnProducts: string[] = [];

const mockAuth = {
  isAuthenticated: true,
  isLoading: false,
  role: 'client' as string | null,
  user: { id: USER_ID } as { id: string } | null,
  profile: { full_name: 'Maria Souza' } as { full_name: string } | null,
  hasProduct: (slug: string) => mockOwnProducts.includes(slug),
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => mockAuth,
}));

const mockProductsByCompany: Record<string, string[]> = {};

vi.mock('@/hooks/useProductsByCompany', () => ({
  useProductsByCompany: () => ({
    productsByCompany: mockProductsByCompany,
    isLoading: false,
  }),
}));

vi.mock('@/hooks/maestro/useMaestroRole', () => ({
  useMaestroRole: () => ({ hasMaestroAccess: false, isLoading: false }),
}));

vi.mock('@/hooks/useProductVisibility', () => ({
  useProductVisibility: () => ({ data: undefined }),
}));

const mockCompanies: Array<{
  id: string;
  name: string;
  trading_name: string | null;
  cnpj: string | null;
  logo_url: string | null;
  journey_status: string | null;
}> = [];
const select = vi.fn();

vi.mock('@/hooks/useActiveCompany', () => ({
  useActiveCompany: () => ({
    companies: mockCompanies,
    activeCompanyId: mockCompanies[0]?.id ?? null,
    activeCompany: mockCompanies[0] ?? null,
    needsSelection: false,
    isLoading: false,
    select,
  }),
}));

vi.mock('@/hooks/useImpersonation', () => ({
  useImpersonation: () => ({ isImpersonating: false, exit: vi.fn() }),
}));

function company(id: string, name: string) {
  return { id, name, trading_name: null, cnpj: null, logo_url: null, journey_status: null };
}

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/selecionar-empresa" element={<SelectCompany />} />
      <Route path="/produtos" element={<div>page-produtos</div>} />
      <Route path="/hub" element={<div>page-hub</div>} />
      <Route path="/login" element={<div>page-login</div>} />
    </Routes>,
    { initialEntries: ['/selecionar-empresa'] },
  );
}

describe('SelectCompany (BRL-296)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCompanies.length = 0;
    mockOwnProducts.length = 0;
    for (const key of Object.keys(mockProductsByCompany)) delete mockProductsByCompany[key];
    mockAuth.isAuthenticated = true;
    mockAuth.role = 'client';
    clearCompanyConfirmation(USER_ID);
  });

  it('lista as empresas e exige o clique mesmo com uma única empresa', () => {
    mockCompanies.push(company('c1', 'Gaby Marketing'));
    renderPage();
    expect(screen.getByText('Gaby Marketing')).toBeInTheDocument();
    // Não navegou sozinho — a confirmação exige o clique do usuário.
    expect(screen.queryByText('page-produtos')).not.toBeInTheDocument();
    expect(hasConfirmedCompanyThisSession(USER_ID)).toBe(false);
  });

  it('ao escolher, persiste a empresa ativa, marca a sessão e vai pra /produtos', () => {
    mockCompanies.push(company('c1', 'Tech Distribuidora'), company('c2', 'Gaby Marketing'));
    renderPage();
    fireEvent.click(screen.getByText('Gaby Marketing'));
    expect(select).toHaveBeenCalledWith('c2');
    expect(hasConfirmedCompanyThisSession(USER_ID)).toBe(true);
    expect(screen.getByText('page-produtos')).toBeInTheDocument();
  });

  it('mostra os produtos de cada empresa com o nome de exibição do grid', () => {
    mockCompanies.push(company('c1', 'Tech Distribuidora'), company('c2', 'Gaby Marketing'));
    mockProductsByCompany.c1 = ['vanguard', 'core'];
    mockProductsByCompany.c2 = ['salus'];
    renderPage();
    expect(screen.getByText('Vanguard')).toBeInTheDocument();
    expect(screen.getByText('Core')).toBeInTheDocument();
    // salus é exibido como "Pulso", igual aos cards de /produtos.
    expect(screen.getByText('Pulso')).toBeInTheDocument();
    expect(screen.queryByText('MaestroIA')).not.toBeInTheDocument();
  });

  it('sem empresas e sem produtos, oferece criar (completa ou marca) em vez de repassar (BRL-310)', () => {
    renderPage();
    // Não navegou sozinho — mostra o estado vazio com as duas ações.
    expect(screen.queryByText('page-produtos')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Adicionar empresa/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Não tem empresa\?/ })).toBeInTheDocument();
  });

  it('sem empresas mas COM produto próprio (usuário de evento), repassa direto pra /produtos', () => {
    mockOwnProducts.push('maestro');
    renderPage();
    expect(screen.getByText('page-produtos')).toBeInTheDocument();
  });

  it('com empresas, o botão "Adicionar empresa" (vindo de /conta) está disponível', () => {
    mockCompanies.push(company('c1', 'Tech Distribuidora'));
    renderPage();
    expect(screen.getByRole('button', { name: /Adicionar empresa/ })).toBeInTheDocument();
    // "Não tem empresa?" é só para quem não tem nenhuma.
    expect(screen.queryByRole('button', { name: /Não tem empresa\?/ })).not.toBeInTheDocument();
  });

  it('staff nunca vê a seleção — vai pro Hub', () => {
    mockAuth.role = 'admin';
    renderPage();
    expect(screen.getByText('page-hub')).toBeInTheDocument();
  });

  it('não autenticado volta pro login', () => {
    mockAuth.isAuthenticated = false;
    renderPage();
    expect(screen.getByText('page-login')).toBeInTheDocument();
  });
});

describe('helpers de confirmação de sessão', () => {
  it('marca, lê e limpa por usuário', () => {
    clearCompanyConfirmation(USER_ID);
    expect(hasConfirmedCompanyThisSession(USER_ID)).toBe(false);
    markCompanyConfirmed(USER_ID);
    expect(hasConfirmedCompanyThisSession(USER_ID)).toBe(true);
    expect(hasConfirmedCompanyThisSession('outro-user')).toBe(false);
    clearCompanyConfirmation(USER_ID);
    expect(hasConfirmedCompanyThisSession(USER_ID)).toBe(false);
  });

  it('sem userId, nunca está confirmado', () => {
    expect(hasConfirmedCompanyThisSession(null)).toBe(false);
    expect(hasConfirmedCompanyThisSession(undefined)).toBe(false);
  });
});
