import { Suspense, lazy, useEffect, useMemo, type ComponentType } from "react";
import { useLocation, useNavigate, Navigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { ShieldCheck } from "lucide-react";
import { SkeletonCards, SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";
import { getHubTabs, defaultHubTab, type HubTabId } from "./hubNav";

// Abas lazy. O HubPage é importado de forma eager pelo App.tsx (é o destino
// de login da equipe), então tudo que as abas alcançam ia pro bundle da
// primeira visita — inclusive o @react-pdf/renderer, puxado por
// UsuariosTab → AdminCarteiraClientePanel → DevolutivaPdf e por
// AtividadesTab → MaestroViewer → PlaybookPdf. O <TabsContent> do Radix só
// monta a aba ativa, logo cada papel baixa apenas a aba que abriu.
const VisaoGeralTab = lazy(() =>
  import("./tabs/VisaoGeralTab").then((m) => ({ default: m.VisaoGeralTab })),
);
const CockpitTab = lazy(() =>
  import("./tabs/CockpitTab").then((m) => ({ default: m.CockpitTab })),
);
const UsuariosTab = lazy(() =>
  import("./tabs/UsuariosTab").then((m) => ({ default: m.UsuariosTab })),
);
const CadastrosTab = lazy(() =>
  import("./tabs/CadastrosTab").then((m) => ({ default: m.CadastrosTab })),
);
const OnboardingRespostasTab = lazy(() =>
  import("./tabs/OnboardingRespostasTab").then((m) => ({
    default: m.OnboardingRespostasTab,
  })),
);
const AtividadesTab = lazy(() =>
  import("./tabs/AtividadesTab").then((m) => ({ default: m.AtividadesTab })),
);
const ExcluirModulosTab = lazy(() =>
  import("./tabs/ExcluirModulosTab").then((m) => ({
    default: m.ExcluirModulosTab,
  })),
);
const ConfiguracoesTab = lazy(() =>
  import("./tabs/ConfiguracoesTab").then((m) => ({
    default: m.ConfiguracoesTab,
  })),
);

function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

function firstName(fullName: string | null | undefined): string {
  if (!fullName) return "Equipe";
  return fullName.split(/\s+/)[0] || "Equipe";
}

function roleLabel(role: string | null): string {
  switch (role) {
    case "admin": return "Administrador";
    case "director": return "Diretor";
    case "consultant": return "Consultor";
    case "cs": return "Customer Success";
    case "client": return "Cliente";
    default: return "Usuário";
  }
}

const TAB_COMPONENTS: Record<HubTabId, ComponentType> = {
  "visao-geral": VisaoGeralTab,
  cockpit: CockpitTab,
  usuarios: UsuariosTab,
  // CS e consultor veem a mesma tela do admin sob o id `clientes`
  // (rótulo "Clientes" na sidebar), em modo leitura + "acessar como cliente".
  clientes: UsuariosTab,
  cadastros: CadastrosTab,
  // Respostas do formulário pós-contrato ClickSign (admin e CS).
  onboarding: OnboardingRespostasTab,
  atividades: AtividadesTab,
  "excluir-modulos": ExcluirModulosTab,
  configuracoes: ConfiguracoesTab,
};

export function HubPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, profile, isLoading: authLoading } = useAuthContext();

  const isInternal =
    role === "admin" || role === "director" || role === "consultant" || role === "cs";

  // Abas que ESTE papel vê (fonte única em hubNav — sidebar usa a mesma).
  const tabs = useMemo(() => getHubTabs(role), [role]);
  const allowedIds = useMemo(() => tabs.map((t) => t.id), [tabs]);
  const fallbackTab = defaultHubTab(role);

  const activeTab = useMemo<HubTabId | null>(() => {
    const stripped = (location.hash || "").replace(/^#/, "") as HubTabId;
    return allowedIds.includes(stripped) ? stripped : fallbackTab;
  }, [location.hash, allowedIds, fallbackTab]);

  // Canonicaliza o hash para a primeira aba do papel quando vazio/ inválido.
  useEffect(() => {
    if (authLoading || !isInternal || !fallbackTab) return;
    const current = (location.hash || "").replace(/^#/, "") as HubTabId;
    if (!allowedIds.includes(current)) {
      navigate({ hash: fallbackTab }, { replace: true });
    }
  }, [authLoading, isInternal, fallbackTab, allowedIds, location.hash, navigate]);

  // Guard de acesso: Hub é EXCLUSIVO da equipe interna. Cliente segue como
  // sempre foi (redirecionado para o destino dele); não-logado → login.
  if (!authLoading) {
    if (role === "client") return <Navigate to="/" replace />;
    if (!isInternal) return <Navigate to="/login" replace />;
  }

  const handleTabChange = (next: string) => {
    if (allowedIds.includes(next as HubTabId)) {
      navigate({ hash: next }, { replace: true });
    }
  };

  // Apply .core-theme.dark on the wrapper so shadcn components rendered inside
  // (Tabs, CadastrosTable, AdminCarteiraClientePanel) inherit the CORE dark
  // palette (near-black + Pineapple Yellow) — same tokens as the produto CORE,
  // matching the Hub's --brl-* chrome instead of clashing white/grey cards.
  return (
    <main
      className="core-theme dark flex-1 overflow-y-auto p-4 text-foreground md:p-8"
      style={{ background: "var(--brl-content-bg)" }}
    >
      <div className="w-full space-y-5">
        {/* Header */}
        <div>
          <div
            className="mb-2 inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
            style={{ background: "rgba(255,214,51,0.12)", color: "var(--brl-yellow)" }}
          >
            <ShieldCheck className="h-3 w-3" />
            {roleLabel(role)}
          </div>
          <h1 className="text-xl font-medium text-[#F0F0F0]">
            {greetingFor(new Date())}, {firstName(profile?.full_name)}
          </h1>
          <p className="text-xs text-[#777]">
            {roleLabel(role)} · Hub
          </p>
        </div>

        {/* Conteúdo controlado pela sidebar BRL via URL hash (sem TabsList).
            Só renderiza as abas que o papel pode ver. */}
        {activeTab && (
          <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
            {tabs.map((t) => {
              const Component = TAB_COMPONENTS[t.id];
              return (
                <TabsContent key={t.id} value={t.id} className="focus-visible:outline-none">
                  <Suspense fallback={<HubTabFallback />}>
                    <Component />
                  </Suspense>
                </TabsContent>
              );
            })}
          </Tabs>
        )}
      </div>
    </main>
  );
}

// Placeholder enquanto o chunk da aba é baixado — com a forma de uma aba do
// Hub (cabeçalho, cards de indicador, tabela), pra tela não saltar na troca.
function HubTabFallback() {
  return (
    <div className="space-y-4">
      <SkeletonLines lines={1} className="max-w-xs" label="Carregando aba" />
      <SkeletonCards count={2} columns={2} cardClassName="h-24" />
      <SkeletonRows rows={4} />
    </div>
  );
}
