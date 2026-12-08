import {
  forwardRef,
  useEffect,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Check,
  ExternalLink,
  Globe,
  Info,
  Instagram,
  Linkedin,
  Loader2,
  XCircle,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

// ───────────────────── Shared constants ─────────────────────

export const MAIN_PRODUCT_LIMIT = 150;

// Brazilian phone formatter — wired into the WhatsApp input on the
// enrollment form and the editar-dados profile form. Idempotent: feeding
// it a partially-formatted string strips the non-digits first, then
// re-applies the format. Trims to 11 digits (max DDD + 9-digit mobile).
//
//   ""          → ""
//   "11"        → "(11"
//   "1198"      → "(11) 98"
//   "119876543" → "(11) 9876-543"     (10-digit landline pattern in progress)
//   "11987654321" → "(11) 98765-4321" (11-digit mobile pattern complete)
export function formatBRPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export const REVENUE_BRACKETS = [
  'Até R$ 10 mil',
  'R$ 10 mil – R$ 30 mil',
  'R$ 30 mil – R$ 50 mil',
  'R$ 50 mil – R$ 100 mil',
  'R$ 100 mil – R$ 250 mil',
  'R$ 250 mil – R$ 500 mil',
  'R$ 500 mil – R$ 1 milhão',
  'R$ 1 milhão – R$ 5 milhões',
  'Acima de R$ 5 milhões',
] as const;

// BRL-223 Fase 2b: shared.companies.current_monthly_revenue é NUMERIC — o
// banco guarda o PONTO MÉDIO da faixa, enquanto os formulários continuam
// exibindo os rótulos de REVENUE_BRACKETS no Select. Estes helpers convertem
// nas duas direções (rótulo ↔ ponto médio). Faixas abertas usam o limite
// prático: 'Até R$ 10 mil' → 5000 e 'Acima de R$ 5 milhões' → 5000000.
const REVENUE_BRACKET_MIDPOINTS: Record<string, number> = {
  'Até R$ 10 mil': 5000,
  'R$ 10 mil – R$ 30 mil': 20000,
  'R$ 30 mil – R$ 50 mil': 40000,
  'R$ 50 mil – R$ 100 mil': 75000,
  'R$ 100 mil – R$ 250 mil': 175000,
  'R$ 250 mil – R$ 500 mil': 375000,
  'R$ 500 mil – R$ 1 milhão': 750000,
  'R$ 1 milhão – R$ 5 milhões': 3000000,
  'Acima de R$ 5 milhões': 5000000,
};

/** Rótulo da faixa (REVENUE_BRACKETS) → ponto médio numérico persistido no banco. */
export function revenueBracketToNumeric(label: string): number | null {
  return REVENUE_BRACKET_MIDPOINTS[label] ?? null;
}

/** Inverso exato por valor: ponto médio persistido → rótulo da faixa (null se não bater). */
export function numericToRevenueBracket(value: number | null): string | null {
  if (value === null || value === undefined) return null;
  const entry = Object.entries(REVENUE_BRACKET_MIDPOINTS).find(([, mid]) => mid === value);
  return entry ? entry[0] : null;
}


export const SEGMENTS = [
  'Agronegócio',
  'Alimentação e Bebidas',
  'Automotivo',
  'Beleza e Estética',
  'Comércio / Varejo',
  'Construção e Reformas',
  'Consultoria e Serviços Profissionais',
  'Educação e Treinamento',
  'Eventos e Entretenimento',
  'Fitness e Bem-estar',
  'Imobiliário',
  'Indústria e Manufatura',
  'Jurídico',
  'Logística e Transporte',
  'Marketing e Publicidade',
  'Moda e Vestuário',
  'Pet',
  'Saúde e Nutrição',
  'Saúde e Odontologia',
  'Serviços Financeiros e Seguros',
  'Tecnologia e SaaS',
  'Telecomunicações e Internet',
  'Turismo e Hotelaria',
  'Outro',
] as const;

// ───────────────────── Link validation types ─────────────────────

export type LinkKind =
  | 'website'
  | 'instagram_personal'
  | 'instagram_enterprise'
  | 'linkedin_personal'
  | 'linkedin_company';

export interface LinkPreview {
  image_url?: string | null;
  title?: string | null;
  subtitle?: string | null;
  meta?: Array<{ label: string; value: string }>;
}

export type LinkFieldState =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'valid'; normalized: string; preview?: LinkPreview | null }
  | { state: 'invalid'; normalized: string | null; message: string }
  | { state: 'unknown'; normalized: string | null; message: string };

/** Maps our form field name → the `kind` the edge function expects. */
export const LINK_KIND: Record<
  LinkKind,
  'website' | 'instagram' | 'linkedin_personal' | 'linkedin_company'
> = {
  website: 'website',
  instagram_personal: 'instagram',
  instagram_enterprise: 'instagram',
  linkedin_personal: 'linkedin_personal',
  linkedin_company: 'linkedin_company',
};

// ───────────────────── Layout helpers ─────────────────────

export function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-foreground">{title}</h2>
        {subtitle && <p className="text-base text-muted-foreground mt-1">{subtitle}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function FieldRow({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  const gridClass = cols === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2';
  return <div className={`grid grid-cols-1 ${gridClass} gap-4`}>{children}</div>;
}

/** Extrai o nome do perfil de um valor de Instagram, venha ele como URL
 *  completa ("https://www.instagram.com/fulano/"), com "@" ou já limpo.
 *
 *  A verificação de link (maestro-validate-link) devolve a URL normalizada e é
 *  ela que fica salva, então o campo com prefixo "@" precisa reduzir de volta
 *  ao handle — senão a tela mostra "@https://www.instagram.com/fulano/". */
export function instagramHandle(value: string): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  const withoutScheme = raw.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  const fromUrl = /^instagram\.com\//i.test(withoutScheme)
    ? withoutScheme.slice('instagram.com/'.length)
    : withoutScheme;
  // Descarta querystring, fragmento e barras sobrando; fica só o 1º segmento.
  return fromUrl
    .split(/[?#]/)[0]
    .split('/')
    .filter(Boolean)[0]
    ?.replace(/^@+/, '') ?? '';
}

export function FieldBox({
  label,
  htmlFor,
  required,
  error,
  hint,
  status,
  linkKind,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  /** Texto de ajuda abaixo do campo, no padrão dos dialogs de /selecionar-empresa. */
  hint?: ReactNode;
  status?: LinkFieldState;
  linkKind?: LinkKind;
  children: ReactNode;
}) {
  return (
    // Arbitrary descendant variants bump the input/textarea/select-trigger
    // text size on desktop where shadcn defaults shrink to 14px (md:text-sm).
    // Force 16px throughout this form so label and field text match and the
    // form stays readable on dense viewports.
    // data-error marca o campo para o scroll-até-o-primeiro-erro dos formulários
    // longos (ver goToStep2 em SalusEnrollment).
    <div
      data-error={error ? 'true' : undefined}
      className="space-y-2 [&_input]:md:text-base [&_textarea]:md:text-base [&_button[role=combobox]]:md:text-base"
    >
      {/* Label em vermelho quando o campo tem erro — mesmo padrão do
          AddCompanyDialog/NoCompanyDialog. */}
      <Label htmlFor={htmlFor} className={cn('text-base font-medium', error && 'text-destructive')}>
        {label}
        {required && <span className="text-primary ml-1">*</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p className="text-sm text-destructive flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4" />
          {error}
        </p>
      )}
      {!error && status && status.state === 'valid' && status.preview && linkKind && (
        <LinkPreviewCard preview={status.preview} url={status.normalized} kind={linkKind} />
      )}
      {!error && status && status.state !== 'idle' && (status.state !== 'valid' || !status.preview) && (
        <LinkStatusLine status={status} />
      )}
    </div>
  );
}

// ───────────────────── Link preview ─────────────────────

interface PlatformTheme {
  label: string;
  accent: string;
  iconBg: string;
  iconRing: string;
  avatarShape: 'circle' | 'square';
  Icon: typeof Globe;
}

function platformTheme(kind: LinkKind): PlatformTheme {
  switch (kind) {
    case 'instagram_personal':
    case 'instagram_enterprise':
      return {
        label: 'Instagram',
        accent: 'bg-gradient-to-b from-fuchsia-500 via-pink-500 to-orange-400',
        iconBg: 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-orange-400',
        iconRing: 'ring-pink-500/30',
        avatarShape: 'circle',
        Icon: Instagram,
      };
    case 'linkedin_personal':
      return {
        label: 'LinkedIn',
        accent: 'bg-[#0A66C2]',
        iconBg: 'bg-[#0A66C2]',
        iconRing: 'ring-[#0A66C2]/30',
        avatarShape: 'circle',
        Icon: Linkedin,
      };
    case 'linkedin_company':
      return {
        label: 'LinkedIn',
        accent: 'bg-[#0A66C2]',
        iconBg: 'bg-[#0A66C2]',
        iconRing: 'ring-[#0A66C2]/30',
        avatarShape: 'square',
        Icon: Linkedin,
      };
    case 'website':
    default:
      return {
        label: 'Site',
        accent: 'bg-gradient-to-b from-emerald-400 to-emerald-600',
        iconBg: 'bg-emerald-500',
        iconRing: 'ring-emerald-500/30',
        avatarShape: 'square',
        Icon: Globe,
      };
  }
}

export function LinkPreviewCard({
  preview,
  url,
  kind,
}: {
  preview: LinkPreview;
  url: string | null;
  kind: LinkKind;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const theme = platformTheme(kind);
  const hasImage = !!preview.image_url && !imgFailed;
  const initials = (preview.title ?? '?').replace('@', '').slice(0, 2).toUpperCase();
  const shapeClass = theme.avatarShape === 'circle' ? 'rounded-full' : 'rounded-xl';

  return (
    <a
      href={url ?? '#'}
      target={url ? '_blank' : undefined}
      rel="noopener noreferrer"
      className="group relative mt-2 flex items-stretch gap-0 overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm hover:shadow-lg hover:border-primary/40 hover:-translate-y-[1px] transition-all duration-200 no-underline"
    >
      <div className={`w-1 shrink-0 ${theme.accent}`} aria-hidden />

      <div className="flex items-center gap-4 px-5 py-4 min-w-0 flex-1">
        <div className="relative shrink-0">
          <div
            className={`w-20 h-20 ${shapeClass} overflow-hidden bg-gradient-to-br from-muted to-muted/60 border border-border/60 flex items-center justify-center shadow-sm`}
          >
            {hasImage ? (
              <img
                src={preview.image_url!}
                alt=""
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                loading="lazy"
              />
            ) : (
              <span className="text-lg font-black tracking-tight text-muted-foreground/70">
                {initials}
              </span>
            )}
          </div>
          <div
            className={`absolute -bottom-1 -right-1 w-7 h-7 rounded-full ${theme.iconBg} ring-2 ring-card flex items-center justify-center shadow-sm`}
          >
            <theme.Icon className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="font-bold text-foreground truncate text-lg leading-tight">
              {preview.title ?? 'Link verificado'}
            </p>
            <BadgeCheck className="w-5 h-5 text-emerald-500 shrink-0" />
          </div>
          {preview.subtitle && (
            <p className="text-sm text-muted-foreground line-clamp-2 mt-1 leading-relaxed">
              {preview.subtitle}
            </p>
          )}
          {preview.meta && preview.meta.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {preview.meta.map((m, i) => (
                <span
                  key={i}
                  className="inline-flex items-baseline gap-1 rounded-full bg-muted/80 border border-border/50 px-2.5 py-1 text-xs leading-none"
                >
                  <span className="font-bold text-foreground tabular-nums tracking-tight">
                    {m.value}
                  </span>
                  <span className="text-muted-foreground">{m.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <ExternalLink className="w-4 h-4 text-muted-foreground/50 shrink-0 group-hover:text-primary transition-colors" />
      </div>
    </a>
  );
}

export const ValidatedInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & {
    status?: LinkFieldState;
    /** Prefixo fixo e não editável ("@" ou "https://"), no padrão da BRL-310.
     *  É só visual: o value guarda apenas o que o usuário digitou, e quem
     *  chama recompõe o valor completo no submit. */
    fixedPrefix?: string;
  }
>(function ValidatedInput({ status, className, fixedPrefix, ...props }, ref) {
  const state = status?.state ?? 'idle';
  const ringClass =
    state === 'valid'
      ? 'pr-9 border-emerald-500/50 focus-visible:ring-emerald-500/30'
      : state === 'invalid'
        ? 'pr-9 border-destructive/60 focus-visible:ring-destructive/30'
        : state === 'unknown'
          ? 'pr-9 border-amber-500/50 focus-visible:ring-amber-500/30'
          : state === 'checking'
            ? 'pr-9'
            : '';

  // Com prefixo, a borda vai para o contêiner e o prefixo ocupa largura REAL no
  // fluxo (flex), em vez de ficar absoluto com um padding calculado. Calcular o
  // recuo em `ch` não funciona: `ch` é a largura do "0", e "@" é bem mais largo
  // — o texto do usuário passava por baixo do prefixo.
  if (fixedPrefix) {
    const borderClass =
      state === 'valid'
        ? 'border-emerald-500/50 focus-within:ring-emerald-500/30'
        : state === 'invalid'
          ? 'border-destructive/60 focus-within:ring-destructive/30'
          : state === 'unknown'
            ? 'border-amber-500/50 focus-within:ring-amber-500/30'
            : 'border-input';
    return (
      <div
        className={cn(
          'flex h-10 w-full items-center rounded-md border bg-background text-base ring-offset-background',
          'focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
          borderClass,
          className,
        )}
      >
        <span className="shrink-0 select-none pl-3 text-muted-foreground">{fixedPrefix}</span>
        <input
          ref={ref}
          {...props}
          className="h-full w-full min-w-0 bg-transparent py-2 pl-1 pr-1 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
        />
        <span className="shrink-0 pr-2.5">
          <LinkStatusIcon state={state} />
        </span>
      </div>
    );
  }

  return (
    <div className="relative">
      <Input ref={ref} {...props} className={`${ringClass} ${className ?? ''}`} />
      <span className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
        <LinkStatusIcon state={state} />
      </span>
    </div>
  );
});

function LinkStatusIcon({ state }: { state: LinkFieldState['state'] }) {
  if (state === 'checking') return <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />;
  if (state === 'valid') return <Check className="w-4 h-4 text-emerald-500" />;
  if (state === 'invalid') return <XCircle className="w-4 h-4 text-destructive" />;
  if (state === 'unknown') return <AlertTriangle className="w-4 h-4 text-amber-500" />;
  return null;
}

export function LinkStatusLine({ status }: { status: LinkFieldState }) {
  if (status.state === 'idle' || status.state === 'checking') {
    return status.state === 'checking' ? (
      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
        <Loader2 className="w-3 h-3 animate-spin" />
        Verificando…
      </p>
    ) : null;
  }
  if (status.state === 'valid') {
    return (
      <p className="text-[11px] text-emerald-500 flex items-center gap-1.5">
        <Check className="w-3 h-3" />
        Link verificado.
      </p>
    );
  }
  const isInvalid = status.state === 'invalid';
  const tone = isInvalid ? 'text-destructive' : 'text-muted-foreground';
  const Icon = isInvalid ? XCircle : Info;
  return (
    <p className={`text-[11px] ${tone} flex items-center gap-1.5`}>
      <Icon className="w-3 h-3 shrink-0" />
      <span>{status.message}</span>
    </p>
  );
}

// ───────────────────── Currency input ─────────────────────

/**
 * Controlled text input that stores a raw numeric string but displays
 * Brazilian Real formatting (e.g. "R$ 1.234"). On focus it shows the plain
 * number for easy editing; on blur it re-formats.
 */
export function BrlCurrencyInput({
  value,
  onChange,
  id,
  readOnly = false,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  /**
   * When true, the field shows the formatted value at full opacity but
   * rejects edits. Implemented via the `readOnly` HTML attribute (NOT
   * `disabled`) so the value renders crisply — `disabled` would ghost
   * the text via shadcn's `disabled:opacity-50`.
   */
  readOnly?: boolean;
}) {
  const [display, setDisplay] = useState(() => formatBrl(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDisplay(formatBrl(value));
  }, [value, focused]);

  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">
        R$
      </span>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        value={display}
        readOnly={readOnly}
        onFocus={() => {
          if (readOnly) return;
          setFocused(true);
          setDisplay(value);
        }}
        onBlur={() => {
          if (readOnly) return;
          setFocused(false);
          setDisplay(formatBrl(value));
        }}
        onChange={(e) => {
          if (readOnly) return;
          const raw = e.target.value.replace(/\D/g, '');
          onChange(raw);
          setDisplay(raw);
        }}
        placeholder="0"
        className="pl-9"
      />
    </div>
  );
}

export function formatBrl(raw: string): string {
  const n = parseInt(raw, 10);
  if (!raw || isNaN(n)) return '';
  return n.toLocaleString('pt-BR');
}
