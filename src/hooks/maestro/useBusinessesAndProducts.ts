import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';
import { useMaestroOwnership } from './useMaestroOwnership';

// Empresas + produtos do Maestro sobre a FONTE ÚNICA shared.companies
// (BRL-295 — maestro.businesses está em quarentena). O shape legado
// `BusinessRow` é preservado no boundary destes hooks: a UI de cadastro
// (form-sections/EmpresaProdutoDialogs/MeusNegociosPage) continua falando
// "business", mas os ids são de EMPRESA e os campos são traduzidos de/para as
// colunas de shared.companies (instagram_handle etc.). Produtos continuam em
// maestro.products, agora com company_id.

export interface BusinessProfilePatch {
  name?: string;
  segment?: string | null;
  years_in_business?: number | null;
  number_employees?: number | null;
  current_monthly_revenue?: string | null;
  projected_annual_revenue?: number | null;
  has_partners?: boolean | null;
  website?: string | null;
  instagram_enterprise?: string | null;
  linkedin_company?: string | null;
  tiktok_enterprise?: string | null;
}

export interface BusinessRow extends Required<Pick<BusinessProfilePatch, 'name'>> {
  /** id da EMPRESA em shared.companies (BRL-295). */
  id: string;
  is_primary: boolean;
  segment: string | null;
  years_in_business: number | null;
  number_employees: number | null;
  current_monthly_revenue: string | null;
  projected_annual_revenue: number | null;
  has_partners: boolean | null;
  website: string | null;
  instagram_enterprise: string | null;
  linkedin_company: string | null;
  tiktok_enterprise: string | null;
}

export interface ProductProfilePatch {
  name?: string;
  description?: string | null;
  average_ticket?: number | null;
}

export interface ProductRow {
  id: string;
  /** Empresa dona do produto (shared.companies) — era business_id pré-BRL-295. */
  company_id: string;
  user_id: string;
  name: string;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
  description: string | null;
  average_ticket: number | null;
}

const QK_BUSINESSES = ['my-businesses'] as const;
const QK_PRODUCTS = ['my-products'] as const;

const PRODUCT_COLUMNS =
  'id, company_id, user_id, name, is_primary, created_at, updated_at, description, average_ticket';

// Colunas de shared.companies que alimentam o shape legado.
const COMPANY_COLUMNS =
  'id, name, segment, years_in_business, number_employees, current_monthly_revenue, projected_annual_revenue, has_partners, website, instagram_handle, linkedin_handle, tiktok_handle';

// Faixas de faturamento: o formulário do Maestro usa rótulos (select), mas
// shared.companies guarda o ponto médio NUMERIC — espelho exato de
// shared.revenue_bracket_to_numeric (20260713155000).
const REVENUE_BRACKET_TO_NUMERIC: Record<string, number> = {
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

function numericToRevenueBracket(v: number | null | undefined): string | null {
  if (v == null) return null;
  const hit = Object.entries(REVENUE_BRACKET_TO_NUMERIC).find(([, n]) => n === Number(v));
  return hit ? hit[0] : null;
}

type CompanyRichRow = {
  id: string;
  name: string;
  segment: string | null;
  years_in_business: number | string | null;
  number_employees: string | null;
  current_monthly_revenue: number | string | null;
  projected_annual_revenue: number | string | null;
  has_partners: boolean | null;
  website: string | null;
  instagram_handle: string | null;
  linkedin_handle: string | null;
  tiktok_handle: string | null;
};

function companyToBusinessRow(c: CompanyRichRow, isPrimary: boolean): BusinessRow {
  return {
    id: c.id,
    name: c.name,
    is_primary: isPrimary,
    segment: c.segment,
    years_in_business: c.years_in_business == null ? null : Number(c.years_in_business),
    number_employees:
      c.number_employees == null || c.number_employees === ''
        ? null
        : Number.parseInt(c.number_employees, 10) || null,
    current_monthly_revenue: numericToRevenueBracket(
      c.current_monthly_revenue == null ? null : Number(c.current_monthly_revenue),
    ),
    projected_annual_revenue:
      c.projected_annual_revenue == null ? null : Number(c.projected_annual_revenue),
    has_partners: c.has_partners,
    website: c.website,
    instagram_enterprise: c.instagram_handle,
    linkedin_company: c.linkedin_handle,
    tiktok_enterprise: c.tiktok_handle,
  };
}

function businessPatchToCompanyUpdate(patch: BusinessProfilePatch): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (patch.name !== undefined) out.name = patch.name?.trim();
  if (patch.segment !== undefined) out.segment = patch.segment;
  if (patch.years_in_business !== undefined) out.years_in_business = patch.years_in_business;
  if (patch.number_employees !== undefined)
    out.number_employees = patch.number_employees == null ? null : String(patch.number_employees);
  if (patch.current_monthly_revenue !== undefined)
    out.current_monthly_revenue = patch.current_monthly_revenue
      ? (REVENUE_BRACKET_TO_NUMERIC[patch.current_monthly_revenue] ?? null)
      : null;
  if (patch.projected_annual_revenue !== undefined)
    out.projected_annual_revenue = patch.projected_annual_revenue;
  if (patch.has_partners !== undefined) out.has_partners = patch.has_partners;
  if (patch.website !== undefined) out.website = patch.website;
  if (patch.instagram_enterprise !== undefined) out.instagram_handle = patch.instagram_enterprise;
  if (patch.linkedin_company !== undefined) out.linkedin_handle = patch.linkedin_company;
  if (patch.tiktok_enterprise !== undefined) out.tiktok_handle = patch.tiktok_enterprise;
  return out;
}

function invalidateOwnershipAndSubscription(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: QK_BUSINESSES });
  queryClient.invalidateQueries({ queryKey: QK_PRODUCTS });
  queryClient.invalidateQueries({ queryKey: ['maestro-ownership'] });
  queryClient.invalidateQueries({ queryKey: ['my-subscription'] });
  queryClient.invalidateQueries({ queryKey: ['user-companies'] });
}

// Strip any keys whose values are `undefined`. PostgREST treats undefined as
// "set to null"; for partial patches we want to leave unspecified columns alone.
function definedOnly<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

// Empresas do escopo Maestro (as mesmas de useMaestroOwnership), com os
// campos ricos de shared.companies traduzidos ao shape legado.
export function useMyBusinesses() {
  const { user } = useAuthContext();
  const ownershipQuery = useMaestroOwnership();
  const companyIds = (ownershipQuery.data?.businesses ?? [])
    .map((b) => b.company_id)
    .filter(Boolean) as string[];
  const primaryId =
    ownershipQuery.data?.businesses.find((b) => b.is_primary)?.company_id ?? null;

  const query = useQuery({
    queryKey: [...QK_BUSINESSES, user?.id, companyIds],
    enabled: !!user && !!ownershipQuery.data,
    staleTime: 30_000,
    queryFn: async (): Promise<BusinessRow[]> => {
      if (companyIds.length === 0) return [];
      const { data, error } = await supabase
        .from('companies')
        .select(COMPANY_COLUMNS)
        .in('id', companyIds);
      if (error) throw error;
      const rows = ((data ?? []) as unknown as CompanyRichRow[]).map((c) =>
        companyToBusinessRow(c, c.id === primaryId),
      );
      return rows.sort((a, b) =>
        a.is_primary === b.is_primary
          ? a.name.localeCompare(b.name)
          : Number(b.is_primary) - Number(a.is_primary),
      );
    },
  });

  return {
    ...query,
    isLoading: query.isLoading || ownershipQuery.isLoading,
  } as typeof query;
}

export function useMyProducts() {
  const { user } = useAuthContext();
  const { memberIds } = useMaestroWorkspaceMembers();
  return useQuery({
    queryKey: [...QK_PRODUCTS, user?.id, memberIds],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async (): Promise<ProductRow[]> => {
      if (!user) return [];
      const { data, error } = await maestroClient
        .from('products' as never)
        .select(PRODUCT_COLUMNS as never)
        .in('user_id' as never, memberIds);
      if (error) throw error;
      return (data as unknown as ProductRow[] | null) ?? [];
    },
  });
}

// Cria uma EMPRESA canônica via RPC create_my_company (o mesmo fluxo do
// "Adicionar empresa" de /conta: vincula o usuário via product_access) e em
// seguida completa os campos ricos que a RPC não recebe.
export function useCreateBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      patch: BusinessProfilePatch & { name: string },
    ): Promise<BusinessRow> => {
      const { data: companyId, error } = await supabase.rpc('create_my_company', {
        p_name: patch.name.trim(),
        p_segment: patch.segment ?? undefined,
        p_website: patch.website ?? undefined,
      });
      if (error) throw error;
      const update = businessPatchToCompanyUpdate({
        ...patch,
        name: undefined,
        segment: undefined,
        website: undefined,
      });
      if (Object.keys(update).length > 0) {
        const { error: updateError } = await supabase
          .from('companies')
          .update(update)
          .eq('id', companyId as string);
        if (updateError) throw updateError;
      }
      return {
        id: companyId as string,
        name: patch.name.trim(),
        is_primary: false,
        segment: patch.segment ?? null,
        years_in_business: patch.years_in_business ?? null,
        number_employees: patch.number_employees ?? null,
        current_monthly_revenue: patch.current_monthly_revenue ?? null,
        projected_annual_revenue: patch.projected_annual_revenue ?? null,
        has_partners: patch.has_partners ?? null,
        website: patch.website ?? null,
        instagram_enterprise: patch.instagram_enterprise ?? null,
        linkedin_company: patch.linkedin_company ?? null,
        tiktok_enterprise: patch.tiktok_enterprise ?? null,
      };
    },
    onSuccess: () => invalidateOwnershipAndSubscription(queryClient),
  });
}

// Atualiza os dados da empresa em shared.companies (fonte única). RLS: dono
// (user_owns_company) e, desde BRL-295, membros (user_in_company).
export function useUpdateBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: BusinessProfilePatch;
    }): Promise<void> => {
      const update = businessPatchToCompanyUpdate(patch);
      if (Object.keys(update).length === 0) return;
      const { error } = await supabase.from('companies').update(update).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidateOwnershipAndSubscription(queryClient),
  });
}

// Create a product under a specific company. user_id (assinante do workspace
// da empresa) é resolvido pelos triggers tg_enforce_product_limit /
// tg_products_sync_user_id.
export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      patch: ProductProfilePatch & { company_id: string; name: string },
    ): Promise<ProductRow> => {
      const payload = definedOnly({
        ...patch,
        name: patch.name.trim(),
      });
      const { data, error } = await maestroClient
        .from('products' as never)
        .insert(payload as never)
        .select(PRODUCT_COLUMNS as never)
        .single();
      if (error) throw error;
      return data as unknown as ProductRow;
    },
    onSuccess: () => invalidateOwnershipAndSubscription(queryClient),
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: ProductProfilePatch;
    }): Promise<ProductRow> => {
      const sanitized = definedOnly({
        ...patch,
        name: patch.name?.trim(),
      });
      const { data, error } = await maestroClient
        .from('products' as never)
        .update(sanitized as never)
        .eq('id' as never, id)
        .select(PRODUCT_COLUMNS as never)
        .single();
      if (error) throw error;
      return data as unknown as ProductRow;
    },
    onSuccess: () => invalidateOwnershipAndSubscription(queryClient),
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const { error } = await maestroClient
        .from('products' as never)
        .delete()
        .eq('id' as never, id);
      if (error) throw error;
    },
    onSuccess: () => invalidateOwnershipAndSubscription(queryClient),
  });
}
