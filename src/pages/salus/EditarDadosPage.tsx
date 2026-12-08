import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Loader2, Lock, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuthContext } from '@/contexts/AuthContext';
import { useSalusProfile, type SalusBusinessProfile } from '@/hooks/salus/useSalusProfile';
import { useMustCompleteSalusSetup } from '@/hooks/salus/useMustCompleteSalusSetup';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { formatBRLInput, onlyDigits, parseBRLNumber } from '@/lib/createMyCompany';
import { stripUrlPrefix } from '@/components/shared/PrefixedInput';
import { formatBrPhoneInput } from '@/lib/br-phone';
import {
  FieldBox,
  FieldRow,
  LINK_KIND,
  LinkFieldState,
  LinkKind,
  LinkPreview,
  MAIN_PRODUCT_LIMIT,
  REVENUE_BRACKETS,
  SEGMENTS,
  Section,
  ValidatedInput,
  instagramHandle,
  revenueBracketToNumeric,
} from '@/components/maestro/enrollment-form-helpers';

// ───────────────────── Schema ─────────────────────

const schema = z.object({
  full_name: z.string().trim().min(2, 'Informe seu nome completo.'),
  phone: z.string().trim().min(8, 'WhatsApp obrigatório.'),
  company_name: z.string().trim().min(2, 'Nome da empresa obrigatório.'),
  segment: z.string().trim().min(2, 'Informe seu segmento.'),
  main_product: z
    .string()
    .trim()
    .min(5, 'Conte sobre seu produto principal.')
    .max(MAIN_PRODUCT_LIMIT, `Máximo de ${MAIN_PRODUCT_LIMIT} caracteres.`),
  years_in_business: z.string().optional().or(z.literal('')),
  number_employees: z.string().optional().or(z.literal('')),
  current_monthly_revenue: z.string().trim().min(1, 'Informe sua faixa de faturamento.'),
  projected_annual_revenue: z.string().optional().or(z.literal('')),
  average_ticket: z
    .string()
    .trim()
    .min(1, 'Ticket médio obrigatório.')
    // parseBRLNumber, não Number: o campo guarda a máscara ("350,00").
    .refine((v) => (parseBRLNumber(v) ?? 0) > 0, 'Informe um ticket médio válido.'),
  has_partners: z.enum(['sim', 'nao']).optional().or(z.literal('')),
  website: z.string().trim().optional().or(z.literal('')),
  instagram_enterprise: z.string().trim().optional().or(z.literal('')),
  instagram_personal: z.string().trim().optional().or(z.literal('')),
  linkedin_personal: z.string().trim().optional().or(z.literal('')),
  linkedin_company: z.string().trim().optional().or(z.literal('')),
  main_pain_points: z.string().trim().min(5, 'Conte um pouco sobre seus desafios.'),
  salus_expectations: z.string().trim().optional().or(z.literal('')),
}).refine(
  // Mesma regra do SalusEnrollment (e do AddCompanyDialog): a projeção anual
  // precisa ser no mínimo 12x o faturamento mensal. O faturamento é uma FAIXA,
  // então a base é o ponto médio (revenueBracketToNumeric) — o mesmo número
  // que vai parar em shared.companies.current_monthly_revenue.
  (data) => {
    const monthly = revenueBracketToNumeric(data.current_monthly_revenue ?? '');
    // parseBRLNumber, não Number: o campo guarda a máscara ("2.100.000,00").
    const projected = parseBRLNumber(data.projected_annual_revenue ?? '');
    if (monthly === null || projected === null) return true;
    return projected >= monthly * 12;
  },
  {
    message: 'A receita anual projetada deve ser pelo menos 12x o faturamento mensal médio.',
    path: ['projected_annual_revenue'],
  },
);

type FormValues = z.infer<typeof schema>;

/** Recompõe o valor completo de um campo com prefixo "https://". */
const withHttps = (raw: string): string => {
  const v = stripUrlPrefix(raw.trim());
  return v ? `https://${v}` : '';
};

/** Número em reais -> string mascarada do formatBRLInput ("2100000" ->
 *  "2.100.000,00"). A máscara é alimentada por dígitos incluindo centavos. */
const brlMaskFromNumber = (n: number | null): string =>
  n === null || n === undefined ? '' : formatBRLInput(String(Math.round(n * 100)));

// Campo monetário com a MESMA máscara do cadastro de empresa.
function MoneyInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 select-none text-muted-foreground">
        R$
      </span>
      <Input
        id={id}
        inputMode="numeric"
        className="pl-10"
        placeholder="0,00"
        value={value}
        onChange={(e) => onChange(formatBRLInput(e.target.value))}
      />
    </div>
  );
}

function profileToFormValues(p: SalusBusinessProfile): FormValues {
  const numStr = (n: number | null): string => (n === null || n === undefined ? '' : String(n));
  return {
    full_name: p.full_name ?? '',
    phone: formatBrPhoneInput(p.phone ?? ''),
    company_name: p.company_name ?? '',
    segment: p.segment ?? '',
    main_product: p.main_product ?? '',
    years_in_business: numStr(p.years_in_business),
    number_employees: numStr(p.number_employees),
    current_monthly_revenue: p.current_monthly_revenue ?? '',
    projected_annual_revenue: brlMaskFromNumber(p.projected_annual_revenue),
    average_ticket: brlMaskFromNumber(p.average_ticket),
    has_partners: p.has_partners === true ? 'sim' : p.has_partners === false ? 'nao' : '',
    // Os campos com prefixo guardam só a parte editável.
    website: stripUrlPrefix(p.website ?? ''),
    instagram_enterprise: instagramHandle(p.instagram_enterprise ?? ''),
    instagram_personal: instagramHandle(p.instagram_personal ?? ''),
    linkedin_personal: stripUrlPrefix(p.linkedin_personal ?? ''),
    linkedin_company: stripUrlPrefix(p.linkedin_company ?? ''),
    main_pain_points: p.main_pain_points ?? '',
    salus_expectations: p.salus_expectations ?? '',
  };
}

// ───────────────────── Page ─────────────────────

export default function SalusEditarDadosPage() {
  const profileQuery = useSalusProfile();
  const { mustCompleteSetup } = useMustCompleteSalusSetup();

  if (profileQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!profileQuery.data) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="rounded-xl border border-dashed border-border bg-muted/30 py-14 text-center">
          <p className="text-sm text-muted-foreground">
            Não encontramos seu cadastro. Recarregue a página ou entre em contato com o suporte.
          </p>
        </div>
      </div>
    );
  }

  return <EditarDadosForm profile={profileQuery.data} isSetupMode={mustCompleteSetup} />;
}

const STANDARD_SEGMENTS = SEGMENTS.filter((s) => s !== 'Outro');

function EditarDadosForm({
  profile,
  isSetupMode,
}: {
  profile: SalusBusinessProfile;
  isSetupMode: boolean;
}) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuthContext();
  const queryClient = useQueryClient();

  const [pendingValues, setPendingValues] = useState<FormValues | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: profileToFormValues(profile),
  });

  const initialSegment = profile.segment ?? '';
  const [usingOutro, setUsingOutro] = useState(
    !!initialSegment &&
      !STANDARD_SEGMENTS.includes(initialSegment as (typeof STANDARD_SEGMENTS)[number]),
  );

  // Regra 12x, ao vivo — mesma derivação do SalusEnrollment. O refine do schema
  // é object-level e só resolve no submit; isto alimenta o hint e o erro inline
  // enquanto o usuário digita.
  const monthlyRevenueValue = revenueBracketToNumeric(watch('current_monthly_revenue') ?? '');
  const projectedMinimum = monthlyRevenueValue === null ? null : monthlyRevenueValue * 12;
  const projectedValue = parseBRLNumber(watch('projected_annual_revenue') ?? '');
  const projectedTooLow =
    projectedMinimum !== null &&
    projectedValue !== null &&
    projectedValue < projectedMinimum;

  const partners = watch('has_partners');
  const mainProduct = watch('main_product') ?? '';
  const mainProductCount = mainProduct.length;
  const segmentValue = watch('segment') ?? '';

  // Link validation — reuses Maestro's edge function unchanged (product-agnostic).
  const [linkStatus, setLinkStatus] = useState<Record<string, LinkFieldState>>({});
  const lastCheckedRef = useRef<Record<string, string>>({});

  const validateLink = useCallback(async (field: LinkKind, rawValue: string) => {
    const value = rawValue.trim();
    if (!value) {
      lastCheckedRef.current[field] = '';
      setLinkStatus((s) => ({ ...s, [field]: { state: 'idle' } }));
      return;
    }
    if (lastCheckedRef.current[field] === value) return;
    lastCheckedRef.current[field] = value;
    setLinkStatus((s) => ({ ...s, [field]: { state: 'checking' } }));
    try {
      const { data, error } = await supabase.functions.invoke('maestro-validate-link', {
        body: { kind: LINK_KIND[field], value },
      });
      if (lastCheckedRef.current[field] !== value) return;
      if (error) {
        setLinkStatus((s) => ({
          ...s,
          [field]: { state: 'unknown', normalized: null, message: 'Não foi possível verificar agora. Salvamos como você digitou.' },
        }));
        return;
      }
      const verdict = data?.status as 'valid' | 'invalid' | 'unknown' | undefined;
      const normalized: string | null = data?.normalized ?? null;
      const reason: string | null = data?.reason ?? null;
      const preview: LinkPreview | null = data?.preview ?? null;
      if (verdict === 'valid') {
        setLinkStatus((s) => ({ ...s, [field]: { state: 'valid', normalized: normalized ?? value, preview } }));
      } else if (verdict === 'invalid') {
        setLinkStatus((s) => ({ ...s, [field]: { state: 'invalid', normalized, message: reason ?? 'Não encontrado.' } }));
      } else {
        setLinkStatus((s) => ({ ...s, [field]: { state: 'unknown', normalized, message: reason ?? 'Não foi possível verificar.' } }));
      }
    } catch {
      if (lastCheckedRef.current[field] !== value) return;
      setLinkStatus((s) => ({
        ...s,
        [field]: { state: 'unknown', normalized: null, message: 'Não foi possível verificar agora. Salvamos como você digitou.' },
      }));
    }
  }, []);

  const resolveLinkValue = (field: LinkKind, raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const st = linkStatus[field];
    if (st && (st.state === 'valid' || st.state === 'invalid' || st.state === 'unknown')) {
      return st.normalized ?? trimmed;
    }
    return trimmed;
  };

  const [productValidation, setProductValidation] = useState<{
    state: 'idle' | 'checking' | 'valid' | 'invalid';
    message?: string;
  }>({ state: 'idle' });
  const lastProductCheckedRef = useRef<string>('');

  const validateMainProduct = useCallback(async (raw: string): Promise<{
    valid: boolean;
    message?: string;
  }> => {
    const value = raw.trim();
    if (!value) {
      lastProductCheckedRef.current = '';
      setProductValidation({ state: 'idle' });
      return { valid: false, message: 'Campo vazio.' };
    }
    setProductValidation({ state: 'checking' });
    lastProductCheckedRef.current = value;
    try {
      const { data, error } = await supabase.functions.invoke('maestro-validate-main-product', {
        body: { value },
      });
      if (lastProductCheckedRef.current !== value) return { valid: true };
      if (error) {
        setProductValidation({ state: 'idle' });
        return { valid: true };
      }
      const isValid = data?.valid !== false;
      const message = typeof data?.reason === 'string' ? data.reason : undefined;
      setProductValidation({ state: isValid ? 'valid' : 'invalid', message });
      return { valid: isValid, message };
    } catch {
      if (lastProductCheckedRef.current !== value) return { valid: true };
      setProductValidation({ state: 'idle' });
      return { valid: true };
    }
  }, []);

  const [painValidation, setPainValidation] = useState<{
    state: 'idle' | 'checking' | 'valid' | 'invalid';
    message?: string;
  }>({ state: 'idle' });
  const lastPainCheckedRef = useRef<string>('');

  const validatePainPoints = useCallback(async (raw: string): Promise<{
    valid: boolean;
    message?: string;
  }> => {
    const value = raw.trim();
    if (!value) {
      lastPainCheckedRef.current = '';
      setPainValidation({ state: 'idle' });
      return { valid: false, message: 'Campo vazio.' };
    }
    setPainValidation({ state: 'checking' });
    lastPainCheckedRef.current = value;
    try {
      const { data, error } = await supabase.functions.invoke('maestro-validate-pain-points', {
        body: { value },
      });
      if (lastPainCheckedRef.current !== value) return { valid: true };
      if (error) {
        setPainValidation({ state: 'idle' });
        return { valid: true };
      }
      const isValid = data?.valid !== false;
      const message = typeof data?.reason === 'string' ? data.reason : undefined;
      setPainValidation({ state: isValid ? 'valid' : 'invalid', message });
      return { valid: isValid, message };
    } catch {
      if (lastPainCheckedRef.current !== value) return { valid: true };
      setPainValidation({ state: 'idle' });
      return { valid: true };
    }
  }, []);

  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      if (!user) throw new Error('Sessão não encontrada.');
      const payload: Record<string, unknown> = {
        full_name: values.full_name.trim(),
        phone: values.phone.trim() || null,
        company_name: values.company_name.trim() || null,
        segment: values.segment?.trim() || null,
        main_product: values.main_product?.trim() || null,
        years_in_business: values.years_in_business ? Number(values.years_in_business) : null,
        number_employees: values.number_employees ? Number(values.number_employees) : null,
        current_monthly_revenue: values.current_monthly_revenue || null,
        projected_annual_revenue: parseBRLNumber(values.projected_annual_revenue ?? ''),
        average_ticket: parseBRLNumber(values.average_ticket ?? ''),
        has_partners: values.has_partners === 'sim' ? true : values.has_partners === 'nao' ? false : null,
        main_pain_points: values.main_pain_points?.trim() || null,
        salus_expectations: values.salus_expectations?.trim() || null,
        website: resolveLinkValue('website', withHttps(values.website ?? '')),
        instagram_enterprise: resolveLinkValue('instagram_enterprise', values.instagram_enterprise ?? ''),
        instagram_personal: resolveLinkValue('instagram_personal', values.instagram_personal ?? ''),
        linkedin_personal: resolveLinkValue('linkedin_personal', withHttps(values.linkedin_personal ?? '')),
        linkedin_company: resolveLinkValue('linkedin_company', withHttps(values.linkedin_company ?? '')),
      };
      // Fase 2c: a escrita vai para shared.profiles + shared.companies + a
      // atividade 'onboarding-salus', via edge function (criar empresa em
      // shared.companies é privilégio de staff na RLS). O payload mantém as
      // chaves antigas do formulário — o mapeamento vive na function.
      const { data, error } = await supabase.functions.invoke('salus-save-profile', {
        body: payload,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.ok) {
        throw new Error(
          'O servidor aceitou a requisição mas não confirmou a gravação. ' +
          'Atualize a página e tente novamente.',
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salus-my-business-profile', user?.id] });
      setPendingValues(null);
      toast({
        title: isSetupMode ? 'Cadastro concluído!' : 'Dados atualizados com sucesso.',
      });
      navigate('/pulso');
    },
    onError: (err: Error) => {
      toast({
        variant: 'destructive',
        title: 'Não foi possível salvar',
        description: err.message ?? 'Tente novamente.',
      });
    },
  });

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl md:text-4xl font-black tracking-tight leading-[1.1]">
          {isSetupMode ? 'Bem-vindo ao Pulso' : 'Editar meus dados'}
        </h1>
        <p className="mt-2 text-sm md:text-base text-muted-foreground">
          {isSetupMode
            ? 'Conclua seu cadastro para liberar o programa.'
            : 'Atualize suas informações pessoais e da sua empresa. Seu e-mail e senha continuam os mesmos.'}
        </p>
      </div>

      {isSetupMode && (
        <div className="mb-6 rounded-lg border border-primary/40 bg-primary/10 px-4 py-3 flex items-start gap-3">
          <Lock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-primary">Cadastro pendente</p>
            <p className="text-primary/90 leading-relaxed mt-0.5">
              Preencha os campos abaixo e clique em <span className="font-semibold">Salvar</span>{' '}
              para começar a usar o Pulso.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(async (v) => {
        const productCheck = productValidation.state === 'valid'
          ? { valid: true, message: undefined as string | undefined }
          : await validateMainProduct(v.main_product);
        if (!productCheck.valid) {
          toast({
            variant: 'destructive',
            title: 'Revise "Qual é seu principal produto?"',
            description: productCheck.message ?? 'Descreva seu produto principal de forma mais específica.',
          });
          return;
        }
        const painCheck = painValidation.state === 'valid'
          ? { valid: true, message: undefined as string | undefined }
          : await validatePainPoints(v.main_pain_points);
        if (!painCheck.valid) {
          toast({
            variant: 'destructive',
            title: 'Revise "Principais dores do negócio hoje"',
            description: painCheck.message ?? 'Descreva suas dores de negócio de forma mais específica.',
          });
          return;
        }
        setPendingValues(v);
      })} className="space-y-10">
        <div className="space-y-10">
        <Section title="Sobre você" subtitle="Como podemos te chamar e onde te achar depois do evento.">
          {profile.email ? (
            <FieldBox label="E-mail (login)" htmlFor="email_display">
              <Input
                id="email_display"
                value={profile.email}
                readOnly
                disabled
                className="bg-muted/40 cursor-default"
              />
            </FieldBox>
          ) : null}
          <FieldBox label="Nome completo" htmlFor="full_name" required error={errors.full_name?.message}>
            <Input id="full_name" {...register('full_name')} autoComplete="name" />
          </FieldBox>
          <FieldBox label="WhatsApp" htmlFor="phone" required error={errors.phone?.message}>
            <Input
              id="phone"
              inputMode="tel"
              autoComplete="tel"
              placeholder="(11) 90000-0000"
              value={watch('phone') ?? ''}
              onChange={(e) => setValue('phone', formatBrPhoneInput(e.target.value), { shouldValidate: true })}
            />
          </FieldBox>
        </Section>

        <Section title="Sua empresa" subtitle="Isso ajuda o Pulso a personalizar as atividades do programa para o seu contexto.">
          <FieldBox label="Nome da empresa" htmlFor="company_name" required error={errors.company_name?.message}>
            <Input id="company_name" {...register('company_name')} />
          </FieldBox>
          <FieldBox
            label="Qual é seu principal produto?"
            htmlFor="main_product"
            required
            error={errors.main_product?.message}
          >
            <Textarea
              id="main_product"
              rows={2}
              maxLength={MAIN_PRODUCT_LIMIT}
              {...register('main_product', {
                onBlur: (e) => validateMainProduct(e.target.value),
              })}
              className="resize-none"
              placeholder="Ex.: Consultoria de gestão para empresas do setor de saúde"
            />
            <div className="flex items-start justify-between gap-3 mt-1.5">
              {productValidation.state === 'checking' && (
                <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="w-4 h-4 animate-spin" /> Verificando…
                </p>
              )}
              {productValidation.state === 'invalid' && productValidation.message && (
                <p className="text-sm font-medium text-destructive leading-snug">
                  {productValidation.message}
                </p>
              )}
              {productValidation.state === 'valid' && (
                <p className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Tudo certo
                </p>
              )}
              <p className="text-[11px] text-muted-foreground ml-auto shrink-0">
                {mainProductCount}/{MAIN_PRODUCT_LIMIT}
              </p>
            </div>
          </FieldBox>
          <FieldRow>
            <FieldBox label="Segmento" htmlFor="segment" required error={errors.segment?.message}>
              <Select
                value={usingOutro ? 'Outro' : (segmentValue || undefined)}
                onValueChange={(v) => {
                  if (v === 'Outro') {
                    setUsingOutro(true);
                    setValue('segment', '', { shouldValidate: false });
                  } else {
                    setUsingOutro(false);
                    setValue('segment', v, { shouldValidate: true });
                  }
                }}
              >
                <SelectTrigger id="segment">
                  <SelectValue placeholder="Selecione o segmento" />
                </SelectTrigger>
                <SelectContent>
                  {SEGMENTS.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {usingOutro && (
                <Input
                  className="mt-2"
                  placeholder="Qual?"
                  value={segmentValue}
                  onChange={(e) => setValue('segment', e.target.value, { shouldValidate: true })}
                />
              )}
            </FieldBox>
            <FieldBox label="Anos de mercado" htmlFor="years_in_business">
              {/* Só dígitos, filtrando no onChange — type="number" deixa
                  passar 'e', sinais e o que vier de colagem. */}
              <Input
                id="years_in_business"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={3}
                value={watch('years_in_business') ?? ''}
                onChange={(e) => setValue('years_in_business', onlyDigits(e.target.value), { shouldValidate: true })}
              />
            </FieldBox>
          </FieldRow>
          <FieldRow>
            <FieldBox label="Nº de colaboradores" htmlFor="number_employees">
              {/* Só dígitos, filtrando no onChange — type="number" deixa
                  passar 'e', sinais e o que vier de colagem. */}
              <Input
                id="number_employees"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={watch('number_employees') ?? ''}
                onChange={(e) => setValue('number_employees', onlyDigits(e.target.value), { shouldValidate: true })}
              />
            </FieldBox>
            <FieldBox label="Possui sócios?" htmlFor="has_partners">
              <div className="flex gap-2" role="radiogroup">
                {(['sim', 'nao'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={partners === v}
                    onClick={() => setValue('has_partners', v, { shouldValidate: true })}
                    className={`flex-1 h-10 rounded-md border text-sm font-semibold transition-colors ${
                      partners === v
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background border-border text-foreground/70 hover:border-primary/50'
                    }`}
                  >
                    {v === 'sim' ? 'Sim' : 'Não'}
                  </button>
                ))}
              </div>
            </FieldBox>
          </FieldRow>
          <FieldRow cols={3}>
            <FieldBox label="Faturamento mensal" htmlFor="current_monthly_revenue" required error={errors.current_monthly_revenue?.message}>
              <Select
                value={watch('current_monthly_revenue') || undefined}
                onValueChange={(v) => setValue('current_monthly_revenue', v, { shouldValidate: true })}
              >
                <SelectTrigger id="current_monthly_revenue">
                  <SelectValue placeholder="Selecione a faixa" />
                </SelectTrigger>
                <SelectContent>
                  {REVENUE_BRACKETS.map((b) => (
                    <SelectItem key={b} value={b}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldBox>
            <FieldBox
              label="Receita anual projetada"
              htmlFor="projected_annual_revenue"
              // Erro ao vivo (não espera o submit), como no SalusEnrollment.
              error={
                projectedTooLow && projectedMinimum !== null
                  ? `A receita anual projetada deve ser pelo menos 12x o faturamento mensal médio (mínimo de R$ ${projectedMinimum.toLocaleString('pt-BR')}).`
                  : errors.projected_annual_revenue?.message
              }
              hint={
                projectedMinimum !== null
                  ? `Mínimo de R$ ${projectedMinimum.toLocaleString('pt-BR')} (12x a faixa escolhida). Qualquer estimativa acima disso serve.`
                  : 'Qualquer estimativa maior que 12 vezes o faturamento mensal médio serve.'
              }
            >
              <MoneyInput
                id="projected_annual_revenue"
                value={watch('projected_annual_revenue') ?? ''}
                onChange={(v) => setValue('projected_annual_revenue', v, { shouldValidate: true })}
              />
            </FieldBox>
            <FieldBox label="Ticket médio" htmlFor="average_ticket" required error={errors.average_ticket?.message}>
              <MoneyInput
                id="average_ticket"
                value={watch('average_ticket') ?? ''}
                onChange={(v) => setValue('average_ticket', v, { shouldValidate: true })}
              />
            </FieldBox>
          </FieldRow>
        </Section>

        <Section title="Presença digital" subtitle="Pode deixar em branco se a empresa não tem o canal. Verificamos cada link automaticamente.">
          <FieldRow>
            <FieldBox label="Site" htmlFor="website" status={linkStatus.website} linkKind="website">
              <ValidatedInput
                id="website"
                fixedPrefix="https://"
                placeholder="suaempresa.com.br"
                autoComplete="url"
                status={linkStatus.website}
                value={watch('website') ?? ''}
                onChange={(e) => setValue('website', stripUrlPrefix(e.target.value), { shouldValidate: true })}
                onBlur={(e) => validateLink('website', withHttps(e.target.value))}
              />
            </FieldBox>
          </FieldRow>
          <FieldRow>
            <FieldBox label="Instagram da empresa" htmlFor="instagram_enterprise" status={linkStatus.instagram_enterprise} linkKind="instagram_enterprise">
              <ValidatedInput
                id="instagram_enterprise"
                fixedPrefix="@"
                placeholder="suaempresa"
                status={linkStatus.instagram_enterprise}
                value={watch('instagram_enterprise') ?? ''}
                onChange={(e) => setValue('instagram_enterprise', instagramHandle(e.target.value), { shouldValidate: true })}
                onBlur={(e) => validateLink('instagram_enterprise', e.target.value)}
              />
            </FieldBox>
            <FieldBox label="Instagram pessoal" htmlFor="instagram_personal" status={linkStatus.instagram_personal} linkKind="instagram_personal">
              <ValidatedInput
                id="instagram_personal"
                fixedPrefix="@"
                placeholder="seu_perfil"
                status={linkStatus.instagram_personal}
                value={watch('instagram_personal') ?? ''}
                onChange={(e) => setValue('instagram_personal', instagramHandle(e.target.value), { shouldValidate: true })}
                onBlur={(e) => validateLink('instagram_personal', e.target.value)}
              />
            </FieldBox>
          </FieldRow>
          <FieldRow>
            <FieldBox label="LinkedIn da empresa" htmlFor="linkedin_company" status={linkStatus.linkedin_company} linkKind="linkedin_company">
              <ValidatedInput
                id="linkedin_company"
                fixedPrefix="https://"
                placeholder="linkedin.com/company/sua-empresa"
                autoComplete="url"
                status={linkStatus.linkedin_company}
                value={watch('linkedin_company') ?? ''}
                onChange={(e) => setValue('linkedin_company', stripUrlPrefix(e.target.value), { shouldValidate: true })}
                onBlur={(e) => validateLink('linkedin_company', withHttps(e.target.value))}
              />
            </FieldBox>
            <FieldBox label="LinkedIn pessoal" htmlFor="linkedin_personal" status={linkStatus.linkedin_personal} linkKind="linkedin_personal">
              <ValidatedInput
                id="linkedin_personal"
                fixedPrefix="https://"
                placeholder="linkedin.com/in/seu-perfil"
                autoComplete="url"
                status={linkStatus.linkedin_personal}
                value={watch('linkedin_personal') ?? ''}
                onChange={(e) => setValue('linkedin_personal', stripUrlPrefix(e.target.value), { shouldValidate: true })}
                onBlur={(e) => validateLink('linkedin_personal', withHttps(e.target.value))}
              />
            </FieldBox>
          </FieldRow>
        </Section>

        <Section title="Seus desafios" subtitle="Quanto mais específico, mais o Pulso consegue ajudar.">
          <FieldBox label="Principais dores do negócio hoje" htmlFor="main_pain_points" required error={errors.main_pain_points?.message}>
            <Textarea
              id="main_pain_points"
              rows={4}
              {...register('main_pain_points', {
                onBlur: (e) => validatePainPoints(e.target.value),
              })}
              className="resize-none"
            />
            {painValidation.state !== 'idle' && (
              <div className="mt-1.5">
                {painValidation.state === 'checking' && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Loader2 className="w-4 h-4 animate-spin" /> Verificando…
                  </p>
                )}
                {painValidation.state === 'invalid' && painValidation.message && (
                  <p className="text-sm font-medium text-destructive leading-snug">
                    {painValidation.message}
                  </p>
                )}
                {painValidation.state === 'valid' && (
                  <p className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Tudo certo
                  </p>
                )}
              </div>
            )}
          </FieldBox>
          <FieldBox label="O que você espera alcançar com o Pulso?" htmlFor="salus_expectations">
            <Textarea id="salus_expectations" rows={3} {...register('salus_expectations')} className="resize-none" />
          </FieldBox>
        </Section>

        </div>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/pulso')}
            className="h-12 px-6 text-base gap-2"
            disabled={save.isPending}
          >
            <ArrowLeft className="w-4 h-4" />
            Cancelar
          </Button>
          <Button type="submit" className="flex-1 h-12 text-base gap-2" disabled={save.isPending}>
            {save.isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" />Salvando…</>
            ) : save.isSuccess ? (
              <><CheckCircle2 className="w-4 h-4" />Salvo!</>
            ) : (
              <><Save className="w-4 h-4" />Salvar alterações</>
            )}
          </Button>
        </div>
      </form>

      <AlertDialog
        open={pendingValues !== null}
        onOpenChange={(open) => {
          if (!open && !save.isPending) setPendingValues(null);
        }}
      >
        <AlertDialogContent className="salus-theme dark">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar atualização?</AlertDialogTitle>
            <AlertDialogDescription>
              Vamos salvar suas informações pessoais e da empresa. Confira os dados
              antes de continuar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={save.isPending}>Voltar e revisar</AlertDialogCancel>
            <AlertDialogAction
              disabled={save.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingValues) save.mutate(pendingValues);
              }}
            >
              {save.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin mr-2" />Salvando…</>
              ) : (
                'Sim, salvar agora'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
