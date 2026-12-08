import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/utils';
import EditarDadosPage from '@/pages/atlas/EditarDadosPage';
import type { AtlasBusinessProfile } from '@/hooks/atlas/useAtlasProfile';

// Mesmas máscaras e prefixos do formulário de inscrição, agora na página de
// edição — que ainda precisa HIDRATAR valores já salvos (número -> máscara,
// URL/handle -> parte editável sem o prefixo).

const profile: AtlasBusinessProfile = {
  user_id: 'u1',
  email: 'dono@teste.com',
  full_name: 'Dono Teste',
  phone: '+5561999990001',
  company_id: 'c1',
  company_name: 'Clinica Teste',
  segment: 'Saúde',
  main_product: 'Consultas e exames',
  years_in_business: 7,
  number_employees: 12,
  current_monthly_revenue: 'R$ 100 mil – R$ 250 mil',
  projected_annual_revenue: 2400000,
  average_ticket: 350,
  has_partners: false,
  main_pain_points: 'Agenda desorganizada',
  atlas_expectations: 'Organizar a operação',
  website: 'https://clinicateste.com.br',
  instagram_enterprise: 'https://www.instagram.com/clinicateste/',
  instagram_personal: 'https://www.instagram.com/dono.teste/',
  linkedin_personal: 'https://linkedin.com/in/dono-teste',
  linkedin_company: 'https://linkedin.com/company/clinicateste',
};

vi.mock('@/hooks/atlas/useAtlasProfile', () => ({
  useAtlasProfile: () => ({ data: profile, isLoading: false, error: null }),
}));

vi.mock('@/hooks/atlas/useMustCompleteAtlasSetup', () => ({
  useMustCompleteAtlasSetup: () => ({ mustCompleteSetup: false, isLoading: false }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuthContext: () => ({ user: { id: 'u1' }, isAuthenticated: true, isLoading: false }),
}));

const invoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));

async function renderPage() {
  renderWithProviders(<EditarDadosPage />, { initialEntries: ['/atlas/editar-dados'] });
  await waitFor(() => expect(screen.getByLabelText(/Nome completo/i)).toBeInTheDocument());
}

describe('EditarDadosPage — entrada dos campos', () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('hidrata valores salvos já no formato dos campos', async () => {
    await renderPage();

    // Moeda: número salvo vira máscara.
    expect((screen.getByLabelText(/Receita anual projetada/i) as HTMLInputElement).value)
      .toBe('2.400.000,00');
    expect((screen.getByLabelText(/Ticket médio/i) as HTMLInputElement).value).toBe('350,00');

    // Prefixos: o campo mostra só a parte editável.
    expect((screen.getByLabelText(/^Site$/i) as HTMLInputElement).value).toBe('clinicateste.com.br');
    // O banco guarda a URL normalizada; o campo com prefixo "@" mostra só o
    // nome do perfil.
    expect((screen.getByLabelText(/Instagram da empresa/i) as HTMLInputElement).value)
      .toBe('clinicateste');
    expect((screen.getByLabelText(/Instagram pessoal/i) as HTMLInputElement).value)
      .toBe('dono.teste');
    expect((screen.getByLabelText(/LinkedIn pessoal/i) as HTMLInputElement).value)
      .toBe('linkedin.com/in/dono-teste');
  });

  it('anos de mercado e nº de colaboradores aceitam apenas dígitos', async () => {
    await renderPage();

    const anos = screen.getByLabelText(/Anos de mercado/i) as HTMLInputElement;
    fireEvent.change(anos, { target: { value: 'abc,d.E12' } });
    expect(anos.value).toBe('12');

    const colaboradores = screen.getByLabelText(/colaboradores/i) as HTMLInputElement;
    fireEvent.change(colaboradores, { target: { value: '3a,b.5E' } });
    expect(colaboradores.value).toBe('35');
  });

  it('receita projetada e ticket médio aplicam a máscara BRL', async () => {
    await renderPage();

    const receita = screen.getByLabelText(/Receita anual projetada/i) as HTMLInputElement;
    fireEvent.change(receita, { target: { value: '2000000' } });
    expect(receita.value).toBe('20.000,00');
  });

  it('prefixos ocupam largura no fluxo e não entram no valor', async () => {
    await renderPage();

    const arrobas = screen.getAllByText('@');
    expect(arrobas.length).toBeGreaterThanOrEqual(2);
    for (const span of arrobas) {
      expect(span.className).not.toMatch(/absolute/);
    }
    expect(screen.getAllByText('https://').length).toBeGreaterThanOrEqual(3);

    const site = screen.getByLabelText(/^Site$/i) as HTMLInputElement;
    fireEvent.change(site, { target: { value: 'https://outra.com.br' } });
    expect(site.value).toBe('outra.com.br');

    const ig = screen.getByLabelText(/Instagram pessoal/i) as HTMLInputElement;
    fireEvent.change(ig, { target: { value: '@@perfil' } });
    expect(ig.value).toBe('perfil');

    // Colar a URL completa também reduz ao handle.
    fireEvent.change(ig, { target: { value: 'https://www.instagram.com/outro.perfil/?hl=pt' } });
    expect(ig.value).toBe('outro.perfil');
  });

  // Mesma regra do formulário de inscrição no evento: a projeção anual precisa
  // ser >= 12x o ponto médio da faixa de faturamento. O fixture usa
  // "R$ 100 mil – R$ 250 mil" (ponto médio 175.000) -> mínimo de R$ 2.100.000.
  it('exige receita projetada >= 12x o faturamento mensal e bloqueia o save', async () => {
    await renderPage();

    const receita = screen.getByLabelText(/Receita anual projetada/i) as HTMLInputElement;
    // "1.000.000,00" — abaixo do mínimo de 2.100.000.
    fireEvent.change(receita, { target: { value: '100000000' } });
    expect(receita.value).toBe('1.000.000,00');

    expect(await screen.findByText(/pelo menos 12x o faturamento mensal/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^salvar/i }));
    await waitFor(() => {
      expect(invoke.mock.calls.some(([fn]) => fn === 'atlas-save-profile')).toBe(false);
    });
  });

  it('aceita receita projetada no limite de 12x', async () => {
    await renderPage();

    const receita = screen.getByLabelText(/Receita anual projetada/i) as HTMLInputElement;
    // Exatamente 12 x 175.000 = 2.100.000 — o limite é inclusivo.
    fireEvent.change(receita, { target: { value: '210000000' } });
    expect(receita.value).toBe('2.100.000,00');

    expect(screen.queryByText(/pelo menos 12x o faturamento mensal/i)).not.toBeInTheDocument();
  });

  it('envia números e URLs completas para a edge function', async () => {
    await renderPage();

    fireEvent.change(screen.getByLabelText(/Ticket médio/i), { target: { value: '90000' } });
    fireEvent.click(screen.getByRole('button', { name: /^salvar/i }));

    // A página pede confirmação antes de gravar.
    const confirm = await screen.findByRole('button', { name: /sim, salvar agora/i });
    fireEvent.click(confirm);

    // O submit também dispara as validações de IA; pegamos a chamada do save.
    await waitFor(() => {
      expect(
        invoke.mock.calls.some(([fn]) => fn === 'atlas-save-profile'),
      ).toBe(true);
    });
    const saveCall = invoke.mock.calls.find(([fn]) => fn === 'atlas-save-profile') as
      [string, { body: Record<string, unknown> }];
    const body = saveCall[1].body;
    // Máscara "900,00" volta a número; URL recomposta com o prefixo.
    expect(body.average_ticket).toBe(900);
    expect(body.projected_annual_revenue).toBe(2400000);
    expect(body.website).toBe('https://clinicateste.com.br');
    expect(body.linkedin_personal).toBe('https://linkedin.com/in/dono-teste');
  });
});
