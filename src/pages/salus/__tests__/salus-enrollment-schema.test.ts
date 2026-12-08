import { describe, it, expect } from 'vitest';
import { enrollmentSchema } from '@/pages/salus/SalusEnrollment';
import { PASSWORD_MIN_LENGTH } from '@/lib/password';

// Validações do formulário de /pulso/acesso/<slug>, alinhadas com as de
// /cadastro + /selecionar-empresa (BRL-310).

const base = {
  full_name: 'Maria Souza',
  phone: '(11) 99999-8888',
  company_name: 'Clinica Teste',
  cnpj: '',
  segment: '',
  main_product: '',
  years_in_business: '',
  number_employees: '',
  current_monthly_revenue: '',
  projected_annual_revenue: '',
  average_ticket: '',
  has_partners: '',
  website: '',
  instagram_enterprise: '',
  instagram_personal: '',
  linkedin_personal: '',
  linkedin_company: '',
  main_pain_points: 'Agenda desorganizada e sem previsibilidade',
  salus_expectations: '',
  accepted_terms: true as const,
  email: 'maria@teste.com',
  password: 'Trilha9Vento',
  confirm_password: 'Trilha9Vento',
};

const parse = (patch: Partial<typeof base> = {}) =>
  enrollmentSchema.safeParse({ ...base, ...patch });

const errorFor = (result: ReturnType<typeof parse>, field: string) => {
  if (result.success) return undefined;
  return result.error.issues.find((i) => i.path.join('.') === field)?.message;
};

describe('enrollmentSchema — caso base', () => {
  it('aceita o preenchimento mínimo válido', () => {
    expect(parse().success).toBe(true);
  });
});

describe('telefone — conta dígitos, não caracteres da máscara', () => {
  it('aceita fixo com DDD (10 dígitos)', () => {
    expect(parse({ phone: '(11) 3333-4444' }).success).toBe(true);
  });

  it('aceita celular com DDD (11 dígitos)', () => {
    expect(parse({ phone: '(11) 99999-8888' }).success).toBe(true);
  });

  it('rejeita máscara longa com poucos dígitos — o caso que passava antes', () => {
    // 9 caracteres, apenas 6 dígitos: passaria num min(8) sobre a string
    // mascarada e depois viraria null no toE164BrPhone do backend.
    const r = parse({ phone: '(11) 9999' });
    expect(r.success).toBe(false);
    expect(errorFor(r, 'phone')).toMatch(/mínimo 10 dígitos/);
  });
});

describe('CNPJ — opcional, mas exige 14 dígitos quando preenchido', () => {
  it('aceita vazio', () => {
    expect(parse({ cnpj: '' }).success).toBe(true);
  });

  it('aceita 14 dígitos mascarados', () => {
    expect(parse({ cnpj: '11.222.333/0001-81' }).success).toBe(true);
  });

  it('aceita 14 dígitos crus', () => {
    expect(parse({ cnpj: '11222333000181' }).success).toBe(true);
  });

  it('rejeita CNPJ incompleto', () => {
    const r = parse({ cnpj: '11.222' });
    expect(r.success).toBe(false);
    expect(errorFor(r, 'cnpj')).toMatch(/14 dígitos/);
  });
});

describe('senha — política compartilhada (BRL-183)', () => {
  it('rejeita abaixo do mínimo', () => {
    const curta = 'Ab1xkqmwz'; // PASSWORD_MIN_LENGTH - 1
    const r = parse({ password: curta, confirm_password: curta });
    expect(r.success).toBe(false);
    expect(errorFor(r, 'password')).toMatch(new RegExp(String(PASSWORD_MIN_LENGTH)));
  });

  it('aceita exatamente o mínimo', () => {
    const minima = 'Ab1xkqmwzv';
    expect(minima).toHaveLength(PASSWORD_MIN_LENGTH);
    expect(parse({ password: minima, confirm_password: minima }).success).toBe(true);
  });

  it('rejeita senha longa porém adivinhável', () => {
    // O schema não é só comprimento: delega pra validatePassword, que barra
    // senha comum, sequência e falta de variedade de caracteres.
    const r = parse({ password: 'senha1234567', confirm_password: 'senha1234567' });
    expect(r.success).toBe(false);
  });

  it('rejeita confirmação divergente', () => {
    const r = parse({ confirm_password: 'outra-senha' });
    expect(r.success).toBe(false);
    expect(errorFor(r, 'confirm_password')).toMatch(/não coincidem/);
  });
});

describe('receita anual projetada — regra 12x do AddCompanyDialog', () => {
  // 'R$ 100 mil – R$ 250 mil' tem ponto médio 175000 -> mínimo anual 2.100.000.
  const faixa = 'R$ 100 mil – R$ 250 mil';

  it('rejeita projeção abaixo de 12x a faixa', () => {
    const r = parse({
      current_monthly_revenue: faixa,
      projected_annual_revenue: '2000000',
    });
    expect(r.success).toBe(false);
    expect(errorFor(r, 'projected_annual_revenue')).toMatch(/12x o faturamento mensal/);
  });

  it('aceita exatamente 12x', () => {
    expect(parse({
      current_monthly_revenue: faixa,
      projected_annual_revenue: '2100000',
    }).success).toBe(true);
  });

  it('entende o valor MASCARADO que o campo produz', () => {
    // O campo guarda a máscara do formatBRLInput, não o número cru.
    expect(parse({
      current_monthly_revenue: faixa,
      projected_annual_revenue: '2.100.000,00',
    }).success).toBe(true);

    const r = parse({
      current_monthly_revenue: faixa,
      projected_annual_revenue: '2.000.000,00',
    });
    expect(r.success).toBe(false);
    expect(errorFor(r, 'projected_annual_revenue')).toMatch(/12x o faturamento mensal/);
  });

  it('aceita acima de 12x', () => {
    expect(parse({
      current_monthly_revenue: faixa,
      projected_annual_revenue: '5000000',
    }).success).toBe(true);
  });

  it('não aplica a regra quando a faixa não foi escolhida', () => {
    expect(parse({
      current_monthly_revenue: '',
      projected_annual_revenue: '1',
    }).success).toBe(true);
  });

  it('não aplica a regra quando a projeção está em branco', () => {
    expect(parse({
      current_monthly_revenue: faixa,
      projected_annual_revenue: '',
    }).success).toBe(true);
  });
});

describe('campos de empresa seguem opcionais (decisão: não travar o evento)', () => {
  it('aceita segmento, colaboradores, sócios e ticket em branco', () => {
    expect(parse({
      segment: '',
      number_employees: '',
      has_partners: '',
      average_ticket: '',
      main_product: '',
    }).success).toBe(true);
  });
});
