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
import { useAuthContext } from '@/contexts/AuthContext';
import salusLogo from '@/assets/pulso-principal-dark-theme.png';
import {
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
  instagramHandle,
  revenueBracketToNumeric,
} from '@/components/maestro/enrollment-form-helpers';
import { formatBRLInput, formatCNPJ, onlyDigits, parseBRLNumber } from '@/lib/createMyCompany';
import { passwordSchema } from '@/lib/password';
import { stripUrlPrefix } from '@/components/shared/PrefixedInput';

// Campo monetário com a MESMA máscara do cadastro de empresa (formatBRLInput,
// estilo bancário: dígitos entram pela direita, "2000000" -> "20.000,00").
// O value guarda a string mascarada; quem consome converte com parseBRLNumber.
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

/** Recompõe o valor completo de um campo com prefixo "https://". */
const withHttps = (raw: string): string => {
  const v = stripUrlPrefix(raw.trim());
  return v ? `https://${v}` : '';
};

// Exportado para teste (src/pages/salus/__tests__/salus-enrollment-schema.test.ts).
export const enrollmentSchema = z.object({
  full_name: z.string().trim().min(2, 'Informe seu nome completo.').max(200, 'Máximo 200 caracteres.'),
  // Conta DÍGITOS, não caracteres da máscara: "(11) 9999" tem 9 caracteres mas
  // só 6 dígitos e passaria num min() sobre a string mascarada. Abaixo de 10
  // dígitos o toE164BrPhone do backend devolve null e o telefone sumiria.
  phone: z
    .string()
    .trim()
    .refine((v) => onlyDigits(v).length >= 10, 'Informe DDD + número (mínimo 10 dígitos).'),
  company_name: z.string().trim().min(2, 'Nome da empresa obrigatório.').max(200, 'Máximo 200 caracteres.'),
  // Opcional; quando preenchido exige os 14 dígitos — shared.companies tem
  // CHECK (cnpj ~ '^[0-9]{14}$') e índice único.
  cnpj: z
    .string()
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || onlyDigits(v).length === 14, 'CNPJ incompleto — confira os 14 dígitos.'),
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
  salus_expectations: z.string().trim().optional().or(z.literal('')),
  accepted_terms: z.literal(true, {
    errorMap: () => ({ message: 'Você precisa aceitar o tratamento de dados.' }),
  }),
  email: z.string().trim().email('E-mail inválido.').max(255, 'E-mail muito longo.'),
  password: passwordSchema(),
  confirm_password: z.string().min(1, 'Confirme sua senha.'),
}).refine((data) => data.password === data.confirm_password, {
  message: 'As senhas não coincidem.',
  path: ['confirm_password'],
}).refine(
  // Mesma regra do AddCompanyDialog: a projeção anual precisa ser no mínimo
  // 12x o faturamento mensal. Aqui o faturamento é uma FAIXA, então usamos o
  // ponto médio (revenueBracketToNumeric) como base — o mesmo número que vai
  // parar em shared.companies.current_monthly_revenue.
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

type FormValues = z.infer<typeof enrollmentSchema>;

const STEP1_FIELDS: Array<keyof FormValues> = [
  'full_name', 'phone', 'company_name', 'cnpj', 'main_pain_points', 'accepted_terms',
];

export default function SalusEnrollment() {
  const { eventSlug = '' } = useParams<{ eventSlug: string }>();
  const navigate = useNavigate();
  const { user: currentUser, isAuthenticated, isLoading: authLoading } = useAuthContext();

  const [accessCode, setAccessCode] = useState('');
  const [codeValidated, setCodeValidated] = useState(false);
  const [eventName, setEventName] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  // Inline "I already have an account" flow: existing brllabs users sign in
  // with their existing creds, the access_code typed at the gate doubles as
  // proof-of-invite, and salus-claim-event grants salus access + enrolls
  // them in this event. They then land on /salus/editar-dados (cadastro).
  const [showLogin, setShowLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    trigger,
    formState: { errors },
    setValue,
    watch,
  } = useForm<FormValues>({
    resolver: zodResolver(enrollmentSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      company_name: '',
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
      main_pain_points: '',
      salus_expectations: '',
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

  // Só o cadastro passa por aqui — o login inline abaixo usa `loginPassword` e
  // continua sem política, senão usuários antigos não conseguiriam entrar.
  const passwordCheck = usePasswordCheck(watch('password') ?? '', {
    email: watch('email') ?? '',
    name: watch('full_name') ?? '',
  });

  // Regra 12x, ao vivo. O refine equivalente no schema é object-level, então
  // o `trigger(STEP1_FIELDS)` de goToStep2 NÃO o executa — o erro só apareceria
  // no submit final, uma etapa depois do campo. Por isso a checagem também vive
  // aqui: alimenta o hint, o erro inline e o bloqueio do "Próximo".
  const monthlyRevenueValue = revenueBracketToNumeric(watch('current_monthly_revenue') ?? '');
  const projectedMinimum = monthlyRevenueValue === null ? null : monthlyRevenueValue * 12;
  const projectedValue = parseBRLNumber(watch('projected_annual_revenue') ?? '');
  const projectedTooLow =
    projectedMinimum !== null &&
    projectedValue !== null &&
    projectedValue < projectedMinimum;

  // Per-field link validation — reuses the maestro-validate-link edge fn
  // (same shape as SalusEditarDados). Advisory, never blocks submit.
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

  const resolveLinkValue = (field: LinkKind, raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const st = linkStatus[field];
    if (st && (st.state === 'valid' || st.state === 'invalid' || st.state === 'unknown')) {
      return st.normalized ?? trimmed;
    }
    return trimmed;
  };

  // AI-backed quality check on "Qual é seu principal produto?" — mirrors
  // MaestroEnrollment. Catches gibberish/placeholders that pass the Zod
  // length minimum. The edge fn is product-agnostic so salus reuses it.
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

  const validateCode = async () => {
    const code = accessCode.trim();
    if (!code) {
      setCodeError('Informe o código do evento.');
      return;
    }
    setCheckingCode(true);
    setCodeError(null);
    try {
      const { data, error } = await supabase.functions.invoke('salus-enroll', {
        body: { event_slug: eventSlug, access_code: code, dry_run: true },
      });
      if (error) {
        // salus-enroll status map (see supabase/functions/salus-enroll/index.ts):
        //   403 + "Código…" → wrong code (THE common case)
        //   403 + "ativo"   → event paused
        //   404             → slug doesn't match any event
        //   anything else   → genuine server/db failure
        const { status, message } = await parseFunctionError(error);
        if (status === 403 && /código/i.test(message)) {
          setCodeError(`Código "${code}" incorreto. Confira com o organizador do evento.`);
        } else if (status === 403) {
          setCodeError(message || 'Este evento não está aceitando inscrições agora.');
        } else if (status === 404) {
          setCodeError('Evento não encontrado para este link. Confira a URL com o organizador.');
        } else {
          setCodeError(`Não foi possível verificar o código agora (${message}). Tente novamente em instantes.`);
        }
        return;
      }
      if (!data?.valid) {
        // Defensive: edge fn returned 2xx but valid !== true. Treat as wrong code.
        setCodeError(`Código "${code}" incorreto. Confira com o organizador do evento.`);
        return;
      }
      setEventName(data.event?.name ?? null);
      setCodeValidated(true);
    } catch (err) {
      // Network/throw — never reaches the server. Don't claim the code is wrong.
      const detail = err instanceof Error ? err.message : 'sem detalhes';
      setCodeError(`Falha de rede ao verificar o código (${detail}). Verifique sua conexão e tente novamente.`);
    } finally {
      setCheckingCode(false);
    }
  };

  // Shared helper: assumes the user is already signed in. Calls salus-claim-event
  // with the access_code (proof-of-invite) and routes to the cadastro page on
  // success. Returns the error message for the caller to surface, or null on
  // success. Called by both the "already signed in" one-click button and the
  // sign-in-then-claim form below.
  const claimSalusForCurrentSession = async (): Promise<string | null> => {
    const code = accessCode.trim();
    if (!code) return 'Código do evento ausente.';
    const { data, error } = await supabase.functions.invoke('salus-claim-event', {
      body: { event_slug: eventSlug, access_code: code },
    });
    if (error) {
      const { status, message } = await parseFunctionError(error);
      if (status === 403 && /código/i.test(message)) {
        return `Código "${code}" incorreto. Volte ao topo e refaça o código do evento.`;
      }
      if (status === 403) return message || 'Este evento não está aceitando inscrições agora.';
      if (status === 404) return 'Evento não encontrado para este link.';
      return `Não foi possível liberar o Pulso (${message}). Tente novamente.`;
    }
    if (!data?.user_id) return 'Resposta inesperada do servidor. Tente novamente.';
    navigate('/pulso/editar-dados', { replace: true });
    return null;
  };

  // One-click path: brllabs session already present, just claim + go.
  const handleClaimWithExistingSession = async () => {
    setLoggingIn(true);
    setLoginError(null);
    try {
      const errMsg = await claimSalusForCurrentSession();
      if (errMsg) setLoginError(errMsg);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleExistingLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = loginEmail.trim().toLowerCase();
    const password = loginPassword;
    if (!email || !password) {
      setLoginError('Informe e-mail e senha.');
      return;
    }
    const code = accessCode.trim();
    if (!code) {
      setLoginError('Código do evento ausente.');
      return;
    }
    setLoggingIn(true);
    setLoginError(null);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) {
        setLoginError(
          signInErr.message === 'Invalid login credentials'
            ? 'E-mail ou senha incorretos.'
            : signInErr.message,
        );
        return;
      }
      const errMsg = await claimSalusForCurrentSession();
      if (errMsg) {
        setLoginError(errMsg);
        return;
      }
      return;
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Erro inesperado ao entrar.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setShowLogin(false);
    setLoginError(null);
  };

  const goToStep2 = async () => {
    const valid = await trigger(STEP1_FIELDS);
    // projectedTooLow entra à parte: é refine object-level, invisível ao trigger.
    if (!valid || projectedTooLow) {
      // O formulário é longo; sem isso o usuário clica em "Próximo", nada
      // acontece e o erro fica acima da dobra.
      requestAnimationFrame(() => {
        const firstInvalid = document.querySelector<HTMLElement>(
          '[aria-invalid="true"], [data-error="true"]',
        );
        firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalid?.focus?.();
      });
      return;
    }
    setServerError(null);
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    const mainProductValue = (values.main_product ?? '').trim();
    const productCheck = !mainProductValue
      ? { valid: true, message: undefined as string | undefined }
      : productValidation.state === 'valid'
      ? { valid: true, message: undefined as string | undefined }
      : await validateMainProduct(mainProductValue);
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
        cnpj: (values.cnpj ?? '').replace(/\D/g, '') || null,
        segment: values.segment?.trim() || null,
        main_product: values.main_product?.trim() || null,
        years_in_business: values.years_in_business || null,
        number_employees: values.number_employees || null,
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
        accepted_terms: true,
      };

      const { data, error } = await supabase.functions.invoke('salus-enroll', { body: payload });
      if (error) {
        const { status, message } = await parseFunctionError(error);
        if (status === 403 && /código/i.test(message)) {
          setServerError(`Código "${code}" incorreto. Volte ao topo e refaça o código do evento.`);
        } else if (status === 403) {
          setServerError(message || 'Este evento não está aceitando inscrições agora.');
        } else if (status === 404) {
          setServerError('Evento não encontrado para este link.');
        } else if (status === 400) {
          setServerError(message || 'Algum campo está incompleto. Revise os dados acima.');
        } else {
          setServerError(`Não foi possível concluir o cadastro (${message}). Tente novamente.`);
        }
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
      setTimeout(() => navigate('/pulso', { replace: true }), 800);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Erro inesperado.');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    document.body.classList.add('salus-enrollment-open');
    return () => document.body.classList.remove('salus-enrollment-open');
  }, []);

  return (
    <div className="salus-theme dark min-h-screen bg-background text-foreground">
      <div className="max-w-2xl mx-auto px-5 py-10 md:py-14">
        <header className="flex flex-col items-center text-center mb-10">
          <img src={salusLogo} alt="Pulso" className="h-10 w-auto object-contain" />
          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.25em] text-primary">
            Credenciamento
          </p>
          <h1 className="mt-3 text-3xl md:text-4xl font-black tracking-tight leading-[1.1]">
            Bem-vindo ao Pulso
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
            <div className="w-full rounded-xl border-2 border-primary/30 bg-primary/[0.06] px-5 py-4">
              {authLoading ? (
                <div className="flex items-center justify-center py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                </div>
              ) : isAuthenticated ? (
                // Path A — brllabs session already present. One click claims
                // Pulso using the code typed at the gate above.
                <div className="space-y-3">
                  <div>
                    <p className="text-sm text-foreground font-medium">
                      Você já está conectado{currentUser?.email ? ` como ${currentUser.email}` : ''}.
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Libere o Pulso com este código e siga para o cadastro.
                    </p>
                  </div>
                  {loginError && (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 text-xs flex items-start gap-2">
                      <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>{loginError}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      onClick={handleClaimWithExistingSession}
                      disabled={loggingIn}
                      className="flex-1 gap-2"
                    >
                      {loggingIn ? (
                        <><Loader2 className="w-4 h-4 animate-spin" />Liberando Pulso…</>
                      ) : (
                        <>Liberar Pulso e continuar<ArrowRight className="w-4 h-4" /></>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleSignOut}
                      disabled={loggingIn}
                      className="shrink-0"
                    >
                      Trocar de conta
                    </Button>
                  </div>
                </div>
              ) : !showLogin ? (
                <div className="text-center">
                  <p className="text-sm text-foreground font-medium">Já tem uma conta brllabs?</p>
                  <button
                    type="button"
                    onClick={() => { setShowLogin(true); setLoginError(null); }}
                    className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    Faça login aqui
                  </button>
                </div>
              ) : (
                // Path B — no session. Sign in + claim happen on submit.
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-foreground font-medium">Entrar com sua conta brllabs</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Liberamos o Pulso e abrimos seu cadastro.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setShowLogin(false); setLoginError(null); }}
                      className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    <Input
                      type="email"
                      placeholder="E-mail"
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleExistingLogin(e as unknown as React.FormEvent); }}
                    />
                    <PasswordInput
                      placeholder="Senha"
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleExistingLogin(e as unknown as React.FormEvent); }}
                    />
                  </div>
                  {loginError && (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 text-xs flex items-start gap-2">
                      <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>{loginError}</span>
                    </div>
                  )}
                  <Button
                    type="button"
                    onClick={handleExistingLogin}
                    disabled={loggingIn || !loginEmail.trim() || !loginPassword}
                    className="w-full gap-2"
                  >
                    {loggingIn ? (
                      <><Loader2 className="w-4 h-4 animate-spin" />Entrando…</>
                    ) : (
                      <>Entrar e liberar Pulso<ArrowRight className="w-4 h-4" /></>
                    )}
                  </Button>
                </div>
              )}
            </div>

            <StepIndicator current={step} />

            {step === 1 && (
              <>
                <Section title="Sobre você" subtitle="Como podemos te chamar e onde te achar depois do evento.">
                  <FieldBox label="Nome completo" htmlFor="full_name" required error={errors.full_name?.message}>
                    <Input id="full_name" {...register('full_name')} autoComplete="name" />
                  </FieldBox>
                  <FieldBox
                    label="WhatsApp"
                    htmlFor="phone"
                    required
                    error={errors.phone?.message}
                    hint="Com DDD. É por aqui que você recebe os avisos do evento."
                  >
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

                <Section title="Sua empresa" subtitle="Isso ajuda o Pulso a personalizar as atividades do curso para o seu contexto.">
                  <FieldBox
                    label="Nome da empresa"
                    htmlFor="company_name"
                    required
                    error={errors.company_name?.message}
                    hint="Pode ser a razão social ou o nome fantasia."
                  >
                    <Input id="company_name" maxLength={200} {...register('company_name')} />
                  </FieldBox>
                  <FieldBox
                    label="CNPJ"
                    htmlFor="cnpj"
                    error={errors.cnpj?.message}
                    hint="Opcional. Se não tiver CNPJ ainda, é só deixar em branco."
                  >
                    <Input
                      id="cnpj"
                      inputMode="numeric"
                      placeholder="00.000.000/0000-00"
                      value={watch('cnpj') ?? ''}
                      onChange={(e) => setValue('cnpj', formatCNPJ(e.target.value), { shouldValidate: true })}
                    />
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
                    <FieldBox
                      label="Anos de mercado"
                      htmlFor="years_in_business"
                      hint="Menos de 1 ano? Responda 1."
                    >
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
                    <FieldBox
                      label="Nº de colaboradores"
                      htmlFor="number_employees"
                      hint="Contando você."
                    >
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
                    <FieldBox
                      label="Faturamento mensal"
                      htmlFor="current_monthly_revenue"
                      hint="Uma estimativa da média dos últimos meses já basta."
                    >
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
                      // Erro ao vivo (não espera o submit), como no AddCompanyDialog.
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
                    <FieldBox
                      label="Ticket médio"
                      htmlFor="average_ticket"
                      hint="Quanto um cliente paga, em média, por compra."
                    >
                      <MoneyInput
                        id="average_ticket"
                        value={watch('average_ticket') ?? ''}
                        onChange={(v) => setValue('average_ticket', v, { shouldValidate: true })}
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

                <div className="space-y-3 pt-2">
                  <label className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3 cursor-pointer">
                    <Checkbox
                      checked={termsChecked}
                      onCheckedChange={(v) => setValue('accepted_terms', v === true ? true : (undefined as unknown as true), { shouldValidate: true })}
                      className="mt-0.5"
                    />
                    <span className="text-sm text-foreground/85 leading-relaxed">
                      Aceito que o <strong>Pulso</strong> trate meus dados conforme a <strong>LGPD</strong> para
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

            {step === 2 && (
              <>
                <Section title="Crie sua conta" subtitle="Defina seu e-mail e senha para acessar o Pulso.">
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
                  <Button type="submit" disabled={submitting || !passwordCheck.valid} className="flex-1 h-12 text-base gap-2">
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
      <p className="text-sm text-muted-foreground">Abrindo o Pulso…</p>
      <Loader2 className="w-5 h-5 mx-auto animate-spin text-muted-foreground" />
    </div>
  );
}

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

// supabase.functions.invoke wraps non-2xx responses as FunctionsHttpError
// whose `context` is the raw Response. `.body` is a ReadableStream, so we
// must clone+read it ourselves to get at the {error: "..."} payload the
// edge function returns. Returns both the status and the parsed message
// so callers can branch on specific codes (403 = wrong code, etc.).
async function parseFunctionError(
  error: unknown,
): Promise<{ status: number | null; message: string }> {
  const anyErr = error as { message?: string; context?: Response };
  const ctx = anyErr?.context;
  const status = typeof ctx?.status === 'number' ? ctx.status : null;
  if (ctx && typeof ctx.clone === 'function') {
    try {
      const body = await ctx.clone().json();
      if (typeof body?.error === 'string') return { status, message: body.error };
    } catch {
      try {
        const text = await ctx.clone().text();
        if (text) return { status, message: text };
      } catch {
        /* noop */
      }
    }
  }
  return { status, message: anyErr?.message ?? 'Erro ao validar. Tente novamente.' };
}
