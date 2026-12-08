import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMaestroActiveScope } from '@/contexts/MaestroActiveScopeContext';
import { useMaestroOwnership } from './useMaestroOwnership';

// Resolução ÚNICA do alvo ativo (empresa + produto) da sessão, compartilhada
// por tudo que conta/gera por escopo: useCompletedActivities (cadeado da
// home, Planejamento), PlaybookPanel e PlanejamentoPanel. Antes do BRL-318
// cada superfície resolvia o alvo por conta própria — o cadeado caía no
// negócio primário (business-first) enquanto a aba Playbook caía no produto
// primário global (product-first), e um usuário cujo negócio Maestro não é a
// empresa primária do perfil via contagens divergentes entre as abas.
//
// Regra (a mesma do fallback do MaestroActiveScopeContext): negócio da
// seleção ativa quando válido → primário → primeiro; produto da seleção
// ativa quando pertence a esse negócio → primário → primeiro.
//
// Cohort evento devolve nulls: o ownership sintetiza um negócio/produto com
// ids que não existem no banco — resolvê-los aqui faria os gates exigirem
// submissões com tags que usuários de evento nunca têm.

export interface ResolvedActiveTarget {
  businessId: string | null;
  productId: string | null;
  isLoading: boolean;
}

export function useResolvedActiveTarget(): ResolvedActiveTarget {
  const activeScope = useMaestroActiveScope();
  const ownership = useMaestroOwnership();

  return useMemo(() => {
    if (ownership.data?.cohort !== 'paid') {
      return { businessId: null, productId: null, isLoading: ownership.isLoading };
    }
    const businesses = ownership.data.businesses;
    const activeBusiness =
      businesses.find((b) => b.id === activeScope.businessId) ??
      businesses.find((b) => b.is_primary) ??
      businesses[0] ??
      null;
    const productId =
      (activeScope.productId &&
      activeBusiness?.products.some((p) => p.id === activeScope.productId)
        ? activeScope.productId
        : null) ??
      activeBusiness?.products.find((p) => p.is_primary)?.id ??
      activeBusiness?.products[0]?.id ??
      null;
    return {
      businessId: activeBusiness?.id ?? null,
      productId,
      isLoading: ownership.isLoading,
    };
  }, [ownership.data, ownership.isLoading, activeScope.businessId, activeScope.productId]);
}

// Deep-links `?product=<id>` (PersonaPanel → Playbook/Planejamento) passam a
// ATUALIZAR o escopo ativo em vez de sobrepor localmente o produto do painel:
// com um override local o gate de conclusão (que segue o escopo da sessão) e
// o alvo de geração apontariam para produtos diferentes.
export function useSyncProductDeepLink() {
  const [searchParams] = useSearchParams();
  const urlProductId = searchParams.get('product');
  const { data: ownership } = useMaestroOwnership();
  const { businessId, productId, setBusinessId, setProductId } = useMaestroActiveScope();

  useEffect(() => {
    if (!urlProductId || ownership?.cohort !== 'paid') return;
    const business = ownership.businesses.find((b) =>
      b.products.some((p) => p.id === urlProductId),
    );
    if (!business || urlProductId === productId) return;
    if (business.id !== businessId) setBusinessId(business.id);
    // setBusinessId zera o produto; reafirma o produto do deep-link em seguida.
    setProductId(urlProductId);
  }, [urlProductId, ownership, businessId, productId, setBusinessId, setProductId]);
}
