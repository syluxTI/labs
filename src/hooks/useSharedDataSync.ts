import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

// ============================================================================
// REGRA SUPREMA — Shared data sync
// ============================================================================
//
// `shared.companies`, `shared.profiles`, `shared.product_access` e
// `public.company_contacts` são fonte única de verdade pra todos os 4
// produtos (Vanguard / Match / Core / Maestro).
//
// Sem esse hook, cada produto tem seu próprio React Query cache: mudança em
// uma empresa via admin Vanguard não aparece no admin Match até o usuário
// dar refresh.
//
// Com esse hook montado no root da app:
//   1. Supabase Realtime nos streama todo INSERT/UPDATE/DELETE nessas 4 tabelas
//      (a publication `supabase_realtime` foi configurada na migration
//      20260525120000)
//   2. Cada evento invalida os query keys registrados abaixo
//   3. TanStack Query re-fetcha automaticamente, e qualquer view aberta
//      (mesma aba, outra aba, outro user) atualiza em < 1s
//
// RLS continua aplicado — o usuário só recebe eventos das rows que ele pode
// SELECT. Mudanças em rows fora do alcance dele não geram tráfego de invalidação.
//
// Pra adicionar novo hook que lê de uma dessas tabelas: adicione o queryKey
// prefix na lista correspondente em REGISTRY (prefix match — `["empresas"]`
// invalida `["empresas"]`, `["empresas", id]`, `["empresas", { filter }]`,
// tudo).

const REGISTRY: Record<string, ReadonlyArray<readonly unknown[]>> = {
  "shared:companies": [
    ["empresas"],
    ["empresa"],
    ["company"],
    ["company-details"],
    ["companies-picker"],
    ["company-contacts"],
    ["company-consulting-sessions"],
    ["company-notes"],
    ["company-client-whatsapp"],
    ["assigned-consultant"],
    ["chat-recipient"],
    ["core", "empresa"],
    ["core", "empresas"],
    ["core", "cliente-detalhe"],
    ["core", "carteira"],
    ["consultor-companies"],
    ["match-members"],
    ["match-profiles"],
    ["match-admin-stats"],
    ["match-admin-interests"],
    ["match-member-contact"],
    ["match-addable-candidates"],
    ["cadastros"],
    ["inbox-linked-companies"],
    ["inbox-conversations"],
  ],
  "shared:profiles": [
    ["profile"],
    ["match-members"],
    ["match-profiles"],
    ["match-member-contact"],
    ["match-admin-stats"],
    ["match-admin-referrals"],
    ["match-addable-candidates"],
    ["consultor-companies"],
    ["consultant-options"],
    ["cs-options"],
    ["core", "carteira"],
    ["core", "role-lookup"],
    ["core", "leader_contacts"],
    ["company-details"],
    ["cadastros"],
  ],
  // Fase 2 TI-390: o acesso vive em company_entitlements (+ pertença em
  // users_companies); product_access foi arquivada (não existe mais).
  "shared:company_entitlements": [
    ["match-members"],
    ["match-admin-stats"],
    ["product-access"],
    ["core", "carteira"],
  ],
  "shared:users_companies": [
    ["user-companies"],
    ["my-company-memberships"],
    ["match-members"],
  ],
  "public:company_contacts": [
    ["company-contacts"],
    ["company-details"],
    ["match-members"],
    ["match-addable-candidates"],
  ],
};

export function useSharedDataSync() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;

    // Um único canal com um binding por tabela, em vez de 5 canais.
    //
    // Cada canal custa um `channel join` no Realtime, e o teto do plano Pro é
    // 500 joins/s — com 5 canais aqui + o do chat + os por produto, cada aba
    // logada gastava 6-8 joins, ou seja ~65 logins/s derrubavam o limite. Com
    // um canal só isso cai pra 2-3 por aba, e também sobra folga no limite de
    // 100 canais por conexão.
    //
    // O que NÃO muda: o número de subscriptions `postgres_changes` no banco
    // continua sendo um por tabela (é por binding, não por canal), então o
    // custo do walrus no Postgres segue igual. Reduzir aquilo exige trocar
    // postgres_changes por broadcast disparado por trigger — outra mudança.
    const channel = supabase.channel("shared-sync");

    for (const [schemaTable, prefixes] of Object.entries(REGISTRY)) {
      const [schema, table] = schemaTable.split(":");
      channel.on(
        // supabase-js não tipa bem schema != public; em runtime o payload chega
        // normalmente. (Com o `.on()` chamado na variável, e não encadeado no
        // `.channel()`, o TS para de reclamar — o `@ts-expect-error` que existia
        // aqui virou diretiva não usada e foi removido.)
        "postgres_changes",
        { event: "*", schema, table },
        () => {
          for (const prefix of prefixes) {
            qc.invalidateQueries({ queryKey: prefix as readonly unknown[] });
          }
        },
      );
    }

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc, userId]);
}

// Componente fino só pra montar o hook — fica next to <AuthQuerySync /> no
// App.tsx. Precisa estar dentro de QueryClientProvider + AuthProvider.
export function SharedDataSync() {
  useSharedDataSync();
  return null;
}
