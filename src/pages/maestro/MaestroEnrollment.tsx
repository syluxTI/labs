import { forwardRef, useCallback, useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PasswordStrengthMeter, usePasswordCheck } from '@/components/ui/password-strength';
import { supabase } from '@/integrations/supabase/client';
import maestroLogo from '@/assets/maestro-product-logo.png';
import {
  BrlCurrencyInput,
  FieldBox,
  FieldRow,
  LINK_KIND,
  LinkFieldState,
  LinkKind,
  LinkPreview,
  MAIN_PRODUCT_LIMIT,
  formatBRPhone,
  REVENUE_BRACKETS,
  SEGMENTS,
  Section,
  ValidatedInput,
} from '@/components/maestro/enrollment-form-helpers';
import { passwordSchema } from '@/lib/password';

// ───────────────────── Schema ─────────────────────

const schema = z.object({
  full_name: z.string().trim().min(2, 'Informe seu nome completo.'),
  phone: z.string().trim().min(8, 'WhatsApp obrigatório.'),
  company_name: z.string().trim().min(2, 'Nome da empresa obrigatório.'),
  segment: z.string().trim().optional().or(z.literal('')),
  main_product: z
    .string()
    .trim()
    .max(MAIN_PRODUCT_LIMIT, `Máximo de ${MAIN_PRODUCT_LIMIT} caracteres.`)
    .optional()
    .or(z.literal('')),
  years_in_business: z.string().optional().or(z.literal('')),
  number_employees: z.string().optional().or(z.literal('')),
  current_monthly_revenue: z.string().optional().or(z.literal('')),
  projected_annual_revenue: z.string().optional().or(z.literal('')),
  average_ticket: z.string().optional().or(z.literal('')),
  has_partners: z.enum(['sim', 'nao']).optional().or(z.literal('')),
  website: z.string().trim().optional().or(z.literal('')),
  instagram_enterprise: z.string().trim().optional().or(z.literal('')),
  instagram_personal: z.string().trim().optional().or(z.literal('')),
  linkedin_personal: z.string().trim().optional().or(z.literal('')),
  linkedin_company: z.string().trim().optional().or(z.literal('')),
  main_pain_points: z.string().trim().min(5, 'Conte um pouco sobre seus desafios.'),
  maestro_expectations: z.string().trim().optional().or(z.literal('')),
  accepted_terms: z.literal(true, {
    errorMap: () => ({ message: 'Você precisa aceitar o tratamento de dados.' }),
  }),
  // Step 2 — account creation
  email: z.string().trim().email('E-mail inválido.'),
  password: passwordSchema(),
  confirm_password: z.string().min(1, 'Confirme sua senha.'),
}).refine((data) => data.password === data.confirm_password, {
  message: 'As senhas não coincidem.',
  path: ['confirm_password'],
});

type FormValues = z.infer<typeof schema>;

const STEP1_FIELDS: Array<keyof FormValues> = [
  'full_name', 'phone', 'company_name', 'main_pain_points', 'accepted_terms',
];

const STEP2_FIELDS: Array<keyof FormValues> = [
  'email', 'password', 'confirm_password',
];

// ───────────────────── Page ─────────────────────

export default function MaestroEnrollment() {
  const { eventSlug = '' } = useParams<{ eventSlug: string }>();
  const navigate = useNavigate();

  const [accessCode, setAccessCode] = useState('');
  const [codeValidated, setCodeValidated] = useState(false);
  const [eventName, setEventName] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  const {
    register,
    handleSubmit,
    trigger,
    formState: { errors },
    setValue,
    watch,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: '',
      phone: '',
      company_name: '',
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
      main_pain_points: '',
      maestro_expectations: '',
      accepted_terms: undefined as unknown as true,
      email: '',
      password: '',
      confirm_password: '',
    },
  });

  const partners = watch('has_partners');
  const termsChecked = watch('accepted_terms') === true;
  const mainProduct = watch('main_product') ?? '';
  const mainProductCount = mainProduct.length;

  // `company` precisa entrar aqui: o maestro-enroll passa company_name pro
  // checkPassword server-side, então sem ele a senha com o nome da empresa
  // passa no form e volta 400 do servidor.
  const passwordCheck = usePasswordCheck(watch('password') ?? '', {
    email: watch('email') ?? '',
    name: watch('full_name') ?? '',
    company: watch('company_name') ?? '',
  });

  // Per-field link validation state. Validation fires on blur, is cached so the
  // same value isn't re-checked, and never blocks submit (it's advisory).
  const [linkStatus, setLinkStatus] = useState<Record<string, LinkFieldState>>({});
  const lastCheckedRef = useRef<Record<string, string>>({});

  const validateLink = useCallback(
    async (field: LinkKind, rawValue: string) => {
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
        // If the user has since typed a different value, drop this stale response.
        if (lastCheckedRef.current[field] !== value) return;
        if (error) {
          // Network/edge-fn failures shouldn't scare the user — we save the
          // raw value either way. Show a soft, friendly hint instead of the
          // technical "Failed to send a request to the Edge Function".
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
          setLinkStatus((s) => ({
            ...s,
            [field]: { state: 'valid', normalized: normalized ?? value, preview },
          }));
        } else if (verdict === 'invalid') {
          setLinkStatus((s) => ({
            ...s,
            [field]: { state: 'invalid', normalized, message: reason ?? 'Não encontrado.' },
          }));
        } else {
          setLinkStatus((s) => ({
            ...s,
            [field]: { state: 'unknown', normalized, message: reason ?? 'Não foi possível verificar.' },
          }));
        }
      } catch {
        if (lastCheckedRef.current[field] !== value) return;
        setLinkStatus((s) => ({
          ...s,
          [field]: {
            state: 'unknown',
            normalized: null,
            message: 'Não foi possível verificar agora. Salvamos como você digitou.',
          },
        }));
      }
    },
    [],
  );

  // Resolve the best value to submit for a link field (prefer normalized when available).
  const resolveLinkValue = (field: LinkKind, raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const st = linkStatus[field];
    if (st && (st.state === 'valid' || st.state === 'invalid' || st.state === 'unknown')) {
      return st.normalized ?? trimmed;
    }
    return trimmed;
  };

  // AI-backed quality check on "Qual é seu principal produto?". Catches
  // gibberish/placeholders that pass the Zod length minimum.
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
      setProductValidation({
        state: isValid ? 'valid' : 'invalid',
        message,
      });
      return { valid: isValid, message };
    } catch {
      if (lastProductCheckedRef.current !== value) return { valid: true };
      setProductValidation({ state: 'idle' });
      return { valid: true };
    }
  }, []);

  // AI quality check on "Principais dores do negócio hoje" — same pattern
  // as the main_product validator, scoped to business pain points.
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

  const validateCode = async () => {
    const code = accessCode.trim();
    if (!code) {
      setCodeError('Informe o código do evento.');
      return;
    }
    setCheckingCode(true);
    setCodeError(null);
    try {
      const { data, error } = await supabase.functions.invoke('maestro-enroll', {
        body: { event_slug: eventSlug, access_code: code, dry_run: true },
      });
      if (error) {
        setCodeError(await parseFunctionError(error));
        return;
      }
      if (!data?.valid) {
        setCodeError('Código do evento inválido.');
        return;
      }
      setEventName(data.event?.name ?? null);
      setCodeValidated(true);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Erro ao validar o código.');
    } finally {
      setCheckingCode(false);
    }
  };

  const goToStep2 = async () => {
    const valid = await trigger(STEP1_FIELDS);
    if (valid) {
      setServerError(null);
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    // Required validation: run the AI check now if it hasn't already passed
    // for the current value. Already-valid short-circuits.
    const productCheck = productValidation.state === 'valid'
      ? { valid: true, message: undefined as string | undefined }
      : await validateMainProduct(values.main_product);
    if (!productCheck.valid) {
      setServerError(
        productCheck.message ??
          'Revise "Qual é seu principal produto?" — descreva seu produto principal de forma mais específica.',
      );
      return;
    }
    const painCheck = painValidation.state === 'valid'
      ? { valid: true, message: undefined as string | undefined }
      : await validatePainPoints(values.main_pain_points);
    if (!painCheck.valid) {
      setServerError(
        painCheck.message ??
          'Revise "Principais dores do negócio hoje" — descreva suas dores de negócio de forma mais específica.',
      );
      return;
    }
    const code = accessCode.trim();
    if (!code) {
      setServerError('Informe o código do evento.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        event_slug: eventSlug,
        access_code: code,
        email: values.email.trim().toLowerCase(),
        password: values.password,
        full_name: values.full_name.trim(),
        phone: values.phone.trim() || null,
        company_name: values.company_name.trim() || null,
        segment: values.segment?.trim() || null,
        main_product: values.main_product?.trim() || null,
        years_in_business: values.years_in_business || null,
        number_employees: values.number_employees || null,
        current_monthly_revenue: values.current_monthly_revenue || null,
        projected_annual_revenue: values.projected_annual_revenue || null,
        average_ticket: values.average_ticket || null,
        has_partners: values.has_partners === 'sim' ? true : values.has_partners === 'nao' ? false : null,
        main_pain_points: values.main_pain_points?.trim() || null,
        maestro_expectations: values.maestro_expectations?.trim() || null,
        website: resolveLinkValue('website', values.website ?? ''),
        instagram_enterprise: resolveLinkValue('instagram_enterprise', values.instagram_enterprise ?? ''),
        instagram_personal: resolveLinkValue('instagram_personal', values.instagram_personal ?? ''),
        linkedin_personal: resolveLinkValue('linkedin_personal', values.linkedin_personal ?? ''),
        linkedin_company: resolveLinkValue('linkedin_company', values.linkedin_company ?? ''),
        accepted_terms: true,
      };

      const { data, error } = await supabase.functions.invoke('maestro-enroll', { body: payload });
      if (error) {
        setServerError(await parseFunctionError(error));
        return;
      }
      const tokenHash: string | undefined = data?.token_hash;
      if (!tokenHash) {
        setServerError('Resposta inesperada do servidor. Tente novamente.');
        return;
      }

      const { error: verifyErr } = await supabase.auth.verifyOtp({
        type: 'magiclink',
        token_hash: tokenHash,
      });
      if (verifyErr) {
        setServerError(`Não foi possível iniciar a sessão: ${verifyErr.message}`);
        return;
      }

      setDone(true);
      setTimeout(() => navigate('/maestro', { replace: true }), 800);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    document.body.classList.add('maestro-enrollment-open');
    return () => document.body.classList.remove('maestro-enrollment-open');
  }, []);

  return (
    <div className="maestro-theme dark min-h-screen bg-background text-foreground">
      <div className="max-w-2xl mx-auto px-5 py-10 md:py-14">
        <header className="flex flex-col items-center text-center mb-10">
          <img src={maestroLogo} alt="MaestroIA" className="h-10 w-auto object-contain" />
          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.25em] text-primary">
            Credenciamento
          </p>
          <h1 className="mt-3 text-3xl md:text-4xl font-black tracking-tight leading-[1.1]">
            Bem-vindo ao MaestroIA
          </h1>
          <p className="mt-3 text-sm md:text-base text-muted-foreground max-w-md">
            {codeValidated
              ? `Você está entrando em ${eventName ?? 'um evento ao vivo'}. Preencha seus dados para liberar o acesso.`
              : 'Informe o código do evento para começar.'}
          </p>

        </header>

        {done ? (
          <SuccessCard />
        ) : !codeValidated ? (
          <CodeGate
            accessCode={accessCode}
            onCodeChange={setAccessCode}
            onSubmit={validateCode}
            submitting={checkingCode}
            error={codeError}
          />
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-10">
            {/* Login link */}
            <div className="w-full rounded-xl border-2 border-primary/30 bg-primary/[0.06] px-5 py-4 text-center">
              <p className="text-sm text-foreground font-medium">
                Já tem uma conta?
              </p>
              <a
                href="/maestro/login"
                className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Faça login aqui
              </a>
            </div>
            {/* Step indicator */}
            <StepIndicator current={step} />

            {/* ═══ STEP 1 — Dados ═══ */}
            {step === 1 && (
              <>
                <Section title="Sobre você" subtitle="Como podemos te chamar e onde te achar depois do evento.">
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
                      onChange={(e) => setValue('phone', formatBRPhone(e.target.value), { shouldValidate: true })}
                    />
                  </FieldBox>
                </Section>

                <Section title="Sua empresa" subtitle="Isso ajuda o Maestro a personalizar as atividades do curso para o seu contexto.">
                  <FieldBox label="Nome da empresa" htmlFor="company_name" required error={errors.company_name?.message}>
                    <Input id="company_name" {...register('company_name')} />
                  </FieldBox>
                  <FieldBox
                    label="Qual é seu principal produto?"
                    htmlFor="main_product"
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
                    <FieldBox label="Segmento" htmlFor="segment">
                      <Select
                        value={watch('segment') || undefined}
                        onValueChange={(v) => setValue('segment', v, { shouldValidate: true })}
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
                    </FieldBox>
                    <FieldBox label="Anos de mercado" htmlFor="years_in_business">
                      <Input id="years_in_business" type="number" min={0} {...register('years_in_business')} />
                    </FieldBox>
                  </FieldRow>
                  <FieldRow>
                    <FieldBox label="Nº de colaboradores" htmlFor="number_employees">
                      <Input id="number_employees" type="number" min={0} {...register('number_employees')} />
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
                    <FieldBox label="Faturamento mensal" htmlFor="current_monthly_revenue">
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
                    <FieldBox label="Receita anual projetada" htmlFor="projected_annual_revenue">
                      <BrlCurrencyInput
                        value={watch('projected_annual_revenue') ?? ''}
                        onChange={(v) => setValue('projected_annual_revenue', v, { shouldValidate: true })}
                        id="projected_annual_revenue"
                      />
                    </FieldBox>
                    <FieldBox label="Ticket médio" htmlFor="average_ticket">
                      <BrlCurrencyInput
                        value={watch('average_ticket') ?? ''}
                        onChange={(v) => setValue('average_ticket', v, { shouldValidate: true })}
                        id="average_ticket"
                      />
                    </FieldBox>
                  </FieldRow>
                </Section>

                <Section
                  title="Presença digital"
                  subtitle="Pode deixar em branco se a empresa não tem o canal. Verificamos cada link automaticamente."
                >
                  <FieldRow>
                    <FieldBox label="Site" htmlFor="website" status={linkStatus.website} linkKind="website">
                      <ValidatedInput id="website" placeholder="https://" autoComplete="url" status={linkStatus.website}
                        {...register('website', { onBlur: (e) => validateLink('website', e.target.value) })} />
                    </FieldBox>
                  </FieldRow>
                  <FieldRow>
                    <FieldBox label="Instagram da empresa" htmlFor="instagram_enterprise" status={linkStatus.instagram_enterprise} linkKind="instagram_enterprise">
                      <ValidatedInput id="instagram_enterprise" placeholder="empresa (sem @)" status={linkStatus.instagram_enterprise}
                        {...register('instagram_enterprise', { onBlur: (e) => validateLink('instagram_enterprise', e.target.value) })}
                        onChange={(e) => {
                          // Auto-strip leading @ so users can paste either form. Backend
                          // also accepts plain handle, full URL, or @handle.
                          const cleaned = e.target.value.replace(/^@+/, '');
                          setValue('instagram_enterprise', cleaned, { shouldValidate: true });
                        }} />
                    </FieldBox>
                    <FieldBox label="Instagram pessoal" htmlFor="instagram_personal" status={linkStatus.instagram_personal} linkKind="instagram_personal">
                      <ValidatedInput id="instagram_personal" placeholder="seu_perfil (sem @)" status={linkStatus.instagram_personal}
                        {...register('instagram_personal', { onBlur: (e) => validateLink('instagram_personal', e.target.value) })}
                        onChange={(e) => {
                          const cleaned = e.target.value.replace(/^@+/, '');
                          setValue('instagram_personal', cleaned, { shouldValidate: true });
                        }} />
                    </FieldBox>
                  </FieldRow>
                  <FieldRow>
                    <FieldBox label="LinkedIn da empresa" htmlFor="linkedin_company" status={linkStatus.linkedin_company} linkKind="linkedin_company">
                      <ValidatedInput id="linkedin_company" placeholder="URL da company page" autoComplete="url" status={linkStatus.linkedin_company}
                        {...register('linkedin_company', { onBlur: (e) => validateLink('linkedin_company', e.target.value) })} />
                    </FieldBox>
                    <FieldBox label="LinkedIn pessoal" htmlFor="linkedin_personal" status={linkStatus.linkedin_personal} linkKind="linkedin_personal">
                      <ValidatedInput id="linkedin_personal" placeholder="URL do seu perfil" autoComplete="url" status={linkStatus.linkedin_personal}
                        {...register('linkedin_personal', { onBlur: (e) => validateLink('linkedin_personal', e.target.value) })} />
                    </FieldBox>
                  </FieldRow>
                </Section>

                <Section title="Seus desafios" subtitle="Quanto mais específico, mais o Maestro consegue ajudar.">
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
                  <FieldBox label="O que você espera alcançar com o MaestroIA?" htmlFor="maestro_expectations">
                    <Textarea id="maestro_expectations" rows={3} {...register('maestro_expectations')} className="resize-none" />
                  </FieldBox>
                </Section>

                <div className="space-y-3 pt-2">
                  <label className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3 cursor-pointer">
                    <Checkbox
                      checked={termsChecked}
                      onCheckedChange={(v) => setValue('accepted_terms', v === true ? true : (undefined as unknown as true), { shouldValidate: true })}
                      className="mt-0.5"
                    />
                    <span className="text-sm text-foreground/85 leading-relaxed">
                      Aceito que o <strong>MaestroIA</strong> trate meus dados conforme a <strong>LGPD</strong> para
                      viabilizar meu acesso à plataforma e entrar em contato sobre o evento.
                    </span>
                  </label>
                  {errors.accepted_terms && (
                    <p className="text-xs text-destructive flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {errors.accepted_terms.message}
                    </p>
                  )}
                </div>

                <Button type="button" onClick={goToStep2} className="w-full h-12 text-base gap-2">
                  Próximo<ArrowRight className="w-4 h-4" />
                </Button>
              </>
            )}

            {/* ═══ STEP 2 — Conta ═══ */}
            {step === 2 && (
              <>
                <Section title="Crie sua conta" subtitle="Defina seu e-mail e senha para acessar o MaestroIA.">
                  <FieldBox label="E-mail (seu login)" htmlFor="email" required error={errors.email?.message}>
                    <Input id="email" type="email" {...register('email')} autoComplete="email" autoFocus />
                  </FieldBox>
                  <FieldRow>
                    <FieldBox label="Senha" htmlFor="password" required error={errors.password?.message}>
                      <PasswordInput id="password" {...register('password')} autoComplete="new-password" />
                      <PasswordStrengthMeter
                        password={watch('password') ?? ''}
                        check={passwordCheck}
                        email={watch('email') ?? ''}
                        name={watch('full_name') ?? ''}
                        company={watch('company_name') ?? ''}
                      />
                    </FieldBox>
                    <FieldBox label="Confirmar senha" htmlFor="confirm_password" required error={errors.confirm_password?.message}>
                      <PasswordInput id="confirm_password" {...register('confirm_password')} autoComplete="new-password" />
                    </FieldBox>
                  </FieldRow>
                </Section>

                {serverError && (
                  <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-4 py-3 text-sm flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{serverError}</span>
                  </div>
                )}

                <div className="flex gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => { setStep(1); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className="h-12 px-6 text-base gap-2"
                  >
                    <ArrowLeft className="w-4 h-4" />Voltar
                  </Button>
                  {/* `acceptable` (e não `valid`) inclui o HIBP: senha vazada
                      passava no form e só era barrada com 400 no enroll. */}
                  <Button type="submit" disabled={submitting || !passwordCheck.acceptable} className="flex-1 h-12 text-base gap-2">
                    {submitting ? (
                      <><Loader2 className="w-4 h-4 animate-spin" />Criando conta…</>
                    ) : (
                      <><UserPlus className="w-4 h-4" />Registrar</>
                    )}
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

// ───────────────────── Gate ─────────────────────

function CodeGate({
  accessCode,
  onCodeChange,
  onSubmit,
  submitting,
  error,
}: {
  accessCode: string;
  onCodeChange: (v: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-5 rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/5 to-transparent p-6 md:p-8"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
          <LockKeyhole className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h2 className="text-base md:text-lg font-bold text-foreground">Código de acesso</h2>
          <p className="text-xs text-muted-foreground">
            Aquele código de 6 caracteres que você recebeu no evento.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="access_code">Código</Label>
        <div className="relative">
          <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            id="access_code"
            value={accessCode}
            onChange={(e) => onCodeChange(e.target.value.toUpperCase())}
            className="pl-9 h-12 text-base font-mono tracking-[0.3em] uppercase"
            autoComplete="off"
            autoFocus
            placeholder="XXXXXX"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Button type="submit" disabled={submitting || accessCode.trim().length === 0} className="w-full h-12 text-base gap-2">
        {submitting ? (
          <><Loader2 className="w-4 h-4 animate-spin" />Verificando…</>
        ) : (
          <>Continuar<ArrowRight className="w-4 h-4" /></>
        )}
      </Button>
    </form>
  );
}

function SuccessCard() {
  return (
    <div className="rounded-2xl border border-primary/40 bg-primary/5 px-6 py-10 text-center space-y-4">
      <div className="mx-auto w-14 h-14 rounded-full bg-primary/15 flex items-center justify-center">
        <CheckCircle2 className="w-7 h-7 text-primary" />
      </div>
      <h2 className="text-xl font-bold">Acesso liberado!</h2>
      <p className="text-sm text-muted-foreground">Abrindo o MaestroIA…</p>
      <Loader2 className="w-5 h-5 mx-auto animate-spin text-muted-foreground" />
    </div>
  );
}

// ───────────────────── Helpers ─────────────────────

function StepIndicator({ current }: { current: 1 | 2 }) {
  return (
    <div className="flex items-center justify-center gap-3">
      {([
        { step: 1 as const, label: 'Dados' },
        { step: 2 as const, label: 'Conta' },
      ]).map(({ step: s, label }, i) => (
        <div key={s} className="flex items-center gap-3">
          {i > 0 && <div className={`w-10 h-px ${current >= s ? 'bg-primary' : 'bg-border'}`} />}
          <div className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
              current === s
                ? 'bg-primary text-primary-foreground'
                : current > s
                  ? 'bg-primary/20 text-primary'
                  : 'bg-muted text-muted-foreground'
            }`}>
              {current > s ? <Check className="w-3.5 h-3.5" /> : s}
            </div>
            <span className={`text-sm font-medium ${current === s ? 'text-foreground' : 'text-muted-foreground'}`}>
              {label}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function PasswordInputInner(props, ref) {
    const [show, setShow] = useState(false);
    return (
      <div className="relative">
        <Input ref={ref} {...props} type={show ? 'text' : 'password'} className={`pr-10 ${props.className ?? ''}`} />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setShow((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    );
  },
);

// supabase.functions.invoke embrulha resposta não-2xx num FunctionsHttpError
// cujo `context` é o Response CRU — `.body` é um ReadableStream, não string.
// A versão antiga lia `context.body` como string/objeto, nunca casava e caía
// no fallback `error.message`, que é sempre o genérico "Edge Function returned
// a non-2xx status code" — engolindo a mensagem em português que a função
// devolve em `{ error: "..." }`. Precisa clonar e ler o corpo. Mesmo parser de
// AtlasEnrollment/SalusEnrollment.
async function parseFunctionError(error: unknown): Promise<string> {
  const anyErr = error as { message?: string; context?: Response };
  const ctx = anyErr?.context;
  if (ctx && typeof ctx.clone === 'function') {
    try {
      const body = await ctx.clone().json();
      // `step` só existe nos 500 do maestro-enroll — marca qual escrita falhou.
      console.error('[maestro-enroll]', ctx.status, body);
      if (typeof body?.error === 'string') return body.error;
    } catch {
      try {
        const text = await ctx.clone().text();
        if (text) return text;
      } catch {
        /* noop */
      }
    }
  }
  return anyErr?.message ?? 'Erro ao validar. Tente novamente.';
}
