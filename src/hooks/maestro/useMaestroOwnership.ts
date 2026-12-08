import { useQuery } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useActiveCompany } from '@/hooks/useActiveCompany';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';

// Mind-map data: the owner identity (from shared.profiles — the
// maestro.business_profiles table is quarantined, BRL-223 Fase 2b), their
// business (or businesses, for paid users on Business+ tiers), and the
// products under each business. Businesses/products span the shared
// workspace (memberIds), so a sócio sees the owner's businesses in the
// scope picker. Event users only have the shared company (name +
// services_description) instead of businesses rows, so this hook
// synthesizes a single business+product node so the mind map renders the
// same shape.

export interface OwnerNode {
  user_id: string;
  full_name: string;
  email: string;
}

export interface ProductNode {
  id: string;
  name: string;
  is_primary: boolean;
}

export interface BusinessNode {
  /** Desde BRL-295 (fonte única shared.companies), id === company_id: todo o
   *  escopo do Maestro carrega ids de EMPRESA. */
  id: string;
  name: string;
  is_primary: boolean;
  /** Empresa canônica em shared.companies — igual a `id` (mantido para os
   *  consumidores que casam com a empresa ativa global de /produtos). */
  company_id: string | null;
  products: ProductNode[];
}

export interface MaestroOwnership {
  owner: OwnerNode;
  cohort: 'event' | 'paid';
  businesses: BusinessNode[];
}

type ProductRow = { id: string; name: string; is_primary: boolean; company_id: string };

export function useMaestroOwnership() {
  const { user } = useAuthContext();
  // Workspace compartilhado (BRL-223 Fase 2b): businesses/products abrangem
  // todos os sócios. O cohort (paid_subscriptions) continua sendo do próprio
  // usuário.
  const { memberIds } = useMaestroWorkspaceMembers();
  // Empresa ativa global (switcher de /produtos): no cohort de evento o
  // business sintético segue ela — sem isso, um usuário multi-empresa via
  // sempre a empresa primária do perfil no "Trabalhando em" e no Persona
  // (BRL-297), independente da seleção.
  const { activeCompanyId } = useActiveCompany();
  return useQuery({
    queryKey: ['maestro-ownership', user?.id, memberIds, activeCompanyId],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<MaestroOwnership | null> => {
      if (!user) return null;

      // Identidade vem da view public.profiles (espelho de shared.profiles) —
      // maestro.business_profiles está quarentenada.
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, email, company_id')
        .eq('id', user.id)
        .maybeSingle();

      if (!profile) return null;

      // Cohort do WORKSPACE (BRL-297): sócio de um assinante entra no branch
      // paid e enxerga os negócios reais do dono — mesmas permissões.
      const { data: paidRow } = await maestroClient
        .from('paid_subscriptions')
        .select('user_id')
        .in('user_id', memberIds)
        .limit(1)
        .maybeSingle();

      const cohort: 'paid' | 'event' = paidRow ? 'paid' : 'event';

      const owner: OwnerNode = {
        user_id: user.id,
        full_name: (profile as { full_name?: string | null }).full_name?.trim() || 'Você',
        email: (profile as { email?: string | null }).email?.trim() || user.email || '',
      };

      let businesses: BusinessNode[];

      if (cohort === 'paid') {
        // Fonte única (BRL-295): os "negócios" são shared.companies. Cada nó
        // tem id === company_id (o escopo inteiro — contexto, submissions,
        // deep-links — passa a carregar ids de empresa). Descoberta:
        //   a) empresas com produtos maestro do workspace (products é
        //      workspace-readable via RLS);
        //   b) vínculos próprios em shared.users_companies (pertença);
        //   c) a empresa primária do próprio assinante.
        // A leitura de `companies` filtra por RLS: o sócio só vê as empresas
        // que tem em comum — nós inacessíveis somem da lista.
        const prodClient = maestroClient as unknown as {
          from: (table: string) => {
            select: (cols: string) => {
              in: (col: string, vals: string[]) => Promise<{ data: unknown[] | null }>;
            };
          };
        };

        const prodRows = ((await prodClient
          .from('products')
          .select('id, name, is_primary, company_id')
          .in('user_id', memberIds)).data ?? []) as ProductRow[];

        const { data: cpRows } = await supabase
          .schema('shared')
          .from('users_companies')
          .select('company_id')
          .eq('user_id', user.id);

        const myPrimaryCompanyId =
          (profile as { company_id?: string | null }).company_id ?? null;

        const companyIds = Array.from(
          new Set(
            [
              ...prodRows.map((p) => p.company_id),
              ...((cpRows ?? []) as Array<{ company_id: string }>).map((r) => r.company_id),
              paidRow?.user_id === user.id ? myPrimaryCompanyId : null,
            ].filter(Boolean) as string[],
          ),
        );

        type CompanyRow = {
          id: string;
          name: string;
          trading_name: string | null;
          source: string | null;
        };
        const { data: companyRows } = companyIds.length
          ? await supabase
              .from('companies')
              .select('id, name, trading_name, source')
              .in('id', companyIds)
          : { data: [] as CompanyRow[] };

        // BRL-318: a empresa-CONTA (Vanguard/CORE) entra na descoberta via
        // users_companies (linha de pertença) e via a
        // empresa primária do perfil, mesmo sem ser negócio Maestro — o
        // cliente via um "segundo negócio/produto" fantasma nos pickers e no
        // mind map. Negócio Maestro de verdade tem maestro.products OU nasceu
        // no enroll (companies.source='maestro'); quando existe pelo menos um,
        // as demais empresas são acesso, não negócio, e ficam fora da árvore.
        // Sem nenhuma qualificada (assinante recém-inscrito, ainda sem
        // produto), mantém todas — a lista nunca esvazia.
        const allCompanies = (companyRows ?? []) as CompanyRow[];
        const isMaestroBusiness = (c: CompanyRow) =>
          c.source === 'maestro' || prodRows.some((p) => p.company_id === c.id);
        const qualified = allCompanies.filter(isMaestroBusiness);
        const visible = qualified.length > 0 ? qualified : allCompanies;

        // Primária: a do perfil quando é negócio Maestro visível; senão a
        // dona do produto primário; senão a primeira. Sem o re-rank, o
        // fallback do escopo ativo cairia na empresa-conta e a conclusão por
        // escopo (PR #123) não valeria para quem tem o negócio Maestro fora
        // de profiles.company_id.
        const primaryCompanyId = visible.some((c) => c.id === myPrimaryCompanyId)
          ? myPrimaryCompanyId
          : (visible.find((c) =>
              prodRows.some((p) => p.company_id === c.id && p.is_primary),
            )?.id ??
            visible[0]?.id ??
            null);

        businesses = visible
          .map((c) => ({
            id: c.id,
            name: c.trading_name || c.name,
            is_primary: c.id === primaryCompanyId,
            company_id: c.id,
            products: prodRows
              .filter((p) => p.company_id === c.id)
              .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
              .map((p) => ({ id: p.id, name: p.name, is_primary: p.is_primary })),
          }))
          .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name));
      } else {
        // Empresa do usuário no shared: a empresa ativa global quando há uma
        // (BRL-297), senão profiles.company_id, com fallback na primeira
        // vinculação em shared.users_companies (usuários de evento sem
        // empresa principal no perfil). name→company_name e
        // services_description→main_product alimentam o business sintético.
        let companyId =
          activeCompanyId ??
          (profile as { company_id?: string | null }).company_id ??
          null;
        if (!companyId) {
          const { data: cpRow } = await supabase
            .schema('shared')
            .from('users_companies')
            .select('company_id')
            .eq('user_id', user.id)
            .limit(1)
            .maybeSingle();
          companyId = (cpRow as { company_id?: string | null } | null)?.company_id ?? null;
        }

        let companyName: string | undefined;
        let productName: string | undefined;
        if (companyId) {
          const { data: company } = await supabase
            .from('companies')
            .select('name, services_description')
            .eq('id', companyId)
            .maybeSingle();
          companyName = (company as { name?: string | null } | null)?.name?.trim() || undefined;
          productName = (company as { services_description?: string | null } | null)?.services_description?.trim() || undefined;
        }

        businesses = [
          {
            // id === company_id quando há empresa (padrão BRL-295); o id
            // sintético sobrevive só para usuários de evento sem empresa.
            id: companyId ?? `synthetic-business-${user.id}`,
            name: companyName || 'Meu Negócio',
            is_primary: true,
            company_id: companyId,
            products: productName
              ? [{ id: `synthetic-product-${user.id}`, name: productName, is_primary: true }]
              : [],
          },
        ];
      }

      return { owner, cohort, businesses };
    },
  });
}
