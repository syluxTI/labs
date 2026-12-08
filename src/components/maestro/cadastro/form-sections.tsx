import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  BrlCurrencyInput,
  MAIN_PRODUCT_LIMIT,
  REVENUE_BRACKETS,
  SEGMENTS,
} from '@/components/maestro/enrollment-form-helpers';
import {
  type BusinessProfilePatch,
  type BusinessRow,
  type ProductProfilePatch,
  type ProductRow,
} from '@/hooks/maestro/useBusinessesAndProducts';

// Shared empresa + produto form sections. Used by:
//   - the inline AddEmpresaFullDialog / EditEmpresaDialog / AddProductFullDialog
//     / EditProductDialog modals in PersonaPanel
//   - the SetupWizard (forced first-time cadastro for paid users with zero
//     empresas)
//
// Keeping the form state shape, validators, and field renderers in one place
// stops the two cadastro entry points from drifting apart.

const STANDARD_SEGMENTS = SEGMENTS.filter((s) => s !== 'Outro');

// ───────────────────── Empresa form state ─────────────────────

export interface EmpresaFormState {
  name: string;
  segment: string;
  usingOutro: boolean;
  years_in_business: string;
  number_employees: string;
  current_monthly_revenue: string;
  projected_annual_revenue: string;
  has_partners: 'sim' | 'nao' | '';
  website: string;
  instagram_enterprise: string;
  linkedin_company: string;
  tiktok_enterprise: string;
}

export const EMPTY_EMPRESA: EmpresaFormState = {
  name: '',
  segment: '',
  usingOutro: false,
  years_in_business: '',
  number_employees: '',
  current_monthly_revenue: '',
  projected_annual_revenue: '',
  has_partners: '',
  website: '',
  instagram_enterprise: '',
  linkedin_company: '',
  tiktok_enterprise: '',
};

export function rowToEmpresaForm(row: BusinessRow): EmpresaFormState {
  const seg = row.segment ?? '';
  const usingOutro =
    !!seg && !STANDARD_SEGMENTS.includes(seg as (typeof STANDARD_SEGMENTS)[number]);
  return {
    name: row.name ?? '',
    segment: seg,
    usingOutro,
    years_in_business: row.years_in_business?.toString() ?? '',
    number_employees: row.number_employees?.toString() ?? '',
    current_monthly_revenue: row.current_monthly_revenue ?? '',
    projected_annual_revenue: row.projected_annual_revenue?.toString() ?? '',
    has_partners:
      row.has_partners === true ? 'sim' : row.has_partners === false ? 'nao' : '',
    website: row.website ?? '',
    instagram_enterprise: row.instagram_enterprise ?? '',
    linkedin_company: row.linkedin_company ?? '',
    tiktok_enterprise: row.tiktok_enterprise ?? '',
  };
}

export function empresaFormToPatch(state: EmpresaFormState): BusinessProfilePatch {
  return {
    name: state.name.trim(),
    segment: state.segment.trim() || null,
    years_in_business: state.years_in_business ? Number(state.years_in_business) : null,
    number_employees: state.number_employees ? Number(state.number_employees) : null,
    current_monthly_revenue: state.current_monthly_revenue || null,
    projected_annual_revenue: state.projected_annual_revenue
      ? Number(state.projected_annual_revenue)
      : null,
    has_partners:
      state.has_partners === 'sim' ? true : state.has_partners === 'nao' ? false : null,
    website: state.website.trim() || null,
    instagram_enterprise: state.instagram_enterprise.trim() || null,
    linkedin_company: state.linkedin_company.trim() || null,
    tiktok_enterprise: state.tiktok_enterprise.trim() || null,
  };
}

export function validateEmpresa(state: EmpresaFormState): string | null {
  if (state.name.trim().length < 2) return 'Informe o nome da empresa.';
  if (!state.segment.trim()) return 'Informe o segmento.';
  if (!state.current_monthly_revenue) return 'Informe a faixa de faturamento mensal.';
  return null;
}

// ───────────────────── Produto form state ─────────────────────

export interface ProductFormState {
  name: string;
  description: string;
  average_ticket: string;
}

export const EMPTY_PRODUCT: ProductFormState = {
  name: '',
  description: '',
  average_ticket: '',
};

export function rowToProductForm(row: ProductRow): ProductFormState {
  return {
    name: row.name ?? '',
    description: row.description ?? '',
    average_ticket: row.average_ticket?.toString() ?? '',
  };
}

export function productFormToPatch(state: ProductFormState): ProductProfilePatch {
  return {
    name: state.name.trim(),
    description: state.description.trim() || null,
    average_ticket: state.average_ticket ? Number(state.average_ticket) : null,
  };
}

export function validateProduct(state: ProductFormState): string | null {
  if (state.name.trim().length < 2) return 'Informe o nome do produto.';
  if (state.description.trim().length < 5) return 'Conte um pouco sobre o produto.';
  if (state.description.trim().length > MAIN_PRODUCT_LIMIT)
    return `Máximo de ${MAIN_PRODUCT_LIMIT} caracteres.`;
  if (!state.average_ticket || Number(state.average_ticket) <= 0)
    return 'Informe um ticket médio válido.';
  return null;
}

// ───────────────────── Field renderers ─────────────────────

export function EmpresaFields({
  state,
  setState,
  disabled,
}: {
  state: EmpresaFormState;
  setState: (next: EmpresaFormState) => void;
  disabled?: boolean;
}) {
  const update = <K extends keyof EmpresaFormState>(k: K, v: EmpresaFormState[K]) =>
    setState({ ...state, [k]: v });
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="emp-name">Nome da empresa</Label>
        <Input
          id="emp-name"
          value={state.name}
          onChange={(e) => update('name', e.target.value)}
          placeholder="Ex.: Tech Distribuidora"
          disabled={disabled}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-segment">Segmento</Label>
        <Select
          disabled={disabled}
          value={state.usingOutro ? 'Outro' : state.segment || undefined}
          onValueChange={(v) => {
            if (v === 'Outro') setState({ ...state, usingOutro: true, segment: '' });
            else setState({ ...state, usingOutro: false, segment: v });
          }}
        >
          <SelectTrigger id="emp-segment">
            <SelectValue placeholder="Selecione o segmento" />
          </SelectTrigger>
          <SelectContent>
            {SEGMENTS.map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {state.usingOutro && (
          <Input
            placeholder="Qual?"
            value={state.segment}
            onChange={(e) => update('segment', e.target.value)}
            disabled={disabled}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="emp-years">Anos de mercado</Label>
          <Input
            id="emp-years"
            type="number"
            min={0}
            value={state.years_in_business}
            onChange={(e) => update('years_in_business', e.target.value)}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="emp-employees">Nº de colaboradores</Label>
          <Input
            id="emp-employees"
            type="number"
            min={0}
            value={state.number_employees}
            onChange={(e) => update('number_employees', e.target.value)}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Possui sócios?</Label>
        <div className="flex gap-2">
          {(['sim', 'nao'] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={state.has_partners === v}
              disabled={disabled}
              onClick={() => update('has_partners', v)}
              className={`flex-1 rounded-md border px-3 py-2 text-sm font-semibold transition-colors ${
                state.has_partners === v
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-foreground/70 hover:border-primary/50'
              }`}
            >
              {v === 'sim' ? 'Sim' : 'Não'}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-revenue">Faturamento mensal</Label>
        <Select
          disabled={disabled}
          value={state.current_monthly_revenue || undefined}
          onValueChange={(v) => update('current_monthly_revenue', v)}
        >
          <SelectTrigger id="emp-revenue">
            <SelectValue placeholder="Selecione a faixa" />
          </SelectTrigger>
          <SelectContent>
            {REVENUE_BRACKETS.map((b) => (
              <SelectItem key={b} value={b}>{b}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-projected">Receita anual projetada</Label>
        <BrlCurrencyInput
          id="emp-projected"
          value={state.projected_annual_revenue}
          onChange={(v) => update('projected_annual_revenue', v)}
          readOnly={disabled}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-website">Site</Label>
        <Input
          id="emp-website"
          placeholder="https://"
          value={state.website}
          onChange={(e) => update('website', e.target.value)}
          disabled={disabled}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="emp-ig">Instagram da empresa</Label>
          <Input
            id="emp-ig"
            placeholder="@empresa ou link"
            value={state.instagram_enterprise}
            onChange={(e) => update('instagram_enterprise', e.target.value.replace(/^@+/, ''))}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="emp-li">LinkedIn da empresa</Label>
          <Input
            id="emp-li"
            placeholder="URL ou nome da company page"
            value={state.linkedin_company}
            onChange={(e) => update('linkedin_company', e.target.value)}
            disabled={disabled}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-tk">TikTok da empresa</Label>
        <Input
          id="emp-tk"
          placeholder="@empresa ou link"
          value={state.tiktok_enterprise}
          onChange={(e) => update('tiktok_enterprise', e.target.value.replace(/^@+/, ''))}
          disabled={disabled}
        />
      </div>

    </div>
  );
}

export function ProductFields({
  state,
  setState,
  disabled,
  labelPrefix,
}: {
  state: ProductFormState;
  setState: (next: ProductFormState) => void;
  disabled?: boolean;
  labelPrefix?: string;
}) {
  const update = <K extends keyof ProductFormState>(k: K, v: ProductFormState[K]) =>
    setState({ ...state, [k]: v });
  const idBase = labelPrefix ?? 'prod';
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${idBase}-name`}>Nome do produto</Label>
        <Input
          id={`${idBase}-name`}
          value={state.name}
          onChange={(e) => update('name', e.target.value)}
          placeholder="Ex.: Consultoria estratégica"
          disabled={disabled}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idBase}-desc`}>Descrição</Label>
        <Textarea
          id={`${idBase}-desc`}
          rows={2}
          maxLength={MAIN_PRODUCT_LIMIT}
          value={state.description}
          onChange={(e) => update('description', e.target.value)}
          className="resize-none"
          placeholder="Ex.: Consultoria de gestão para empresas do setor de saúde"
          disabled={disabled}
        />
        <p className="text-right text-[11px] text-muted-foreground">
          {state.description.length}/{MAIN_PRODUCT_LIMIT}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idBase}-ticket`}>Ticket médio</Label>
        <BrlCurrencyInput
          id={`${idBase}-ticket`}
          value={state.average_ticket}
          onChange={(v) => update('average_ticket', v)}
          readOnly={disabled}
        />
      </div>
    </div>
  );
}
