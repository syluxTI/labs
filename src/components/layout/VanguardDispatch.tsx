import { useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { useAuthContext } from "@/contexts/AuthContext";
import { guardarPedidoDoChat } from "@/lib/vanguard-chat-link";
import { Skeleton } from "@/components/ui/skeleton";

// Tudo aqui é lazy de propósito. Este arquivo era o maior responsável
// pelo bundle inicial: importava estaticamente as 46 páginas dos três
// portais do Vanguard, e por tabela o @react-pdf/renderer (525 KB gzip,
// via os PDFs de ata/devolutiva/relatório), o framer-motion e o recharts
// entravam no grafo estático do entry. Resultado: todo mundo — cliente,
// consultor, admin — baixava as páginas de todos os papéis na primeira
// visita. Com lazyWithRetry cada rota vira um chunk próprio, buscado só
// quando a rota casa. O <Suspense> fica dentro de cada layout (em volta do
// <Outlet />), pra sidebar e header não piscarem na troca de página.
const AdminLayout = lazyWithRetry(() =>
  import("./AdminLayout").then((m) => ({ default: m.AdminLayout })),
);
const ConsultorLayout = lazyWithRetry(() =>
  import("./ConsultorLayout").then((m) => ({ default: m.ConsultorLayout })),
);
const ClientLayout = lazyWithRetry(() =>
  import("./ClientLayout").then((m) => ({ default: m.ClientLayout })),
);

const AdminDashboard = lazyWithRetry(() => import("@/pages/admin/AdminDashboard"));
const AdminEmpresas = lazyWithRetry(() => import("@/pages/admin/AdminEmpresas"));
const AdminEmpresaDetalhe = lazyWithRetry(() => import("@/pages/admin/AdminEmpresaDetalhe"));
const AdminCarteiras = lazyWithRetry(() => import("@/pages/admin/AdminCarteiras"));
const AdminDiagnosticos = lazyWithRetry(() => import("@/pages/admin/AdminDiagnosticos"));
const AdminRespostas = lazyWithRetry(() => import("@/pages/admin/AdminRespostas"));
const AdminNps = lazyWithRetry(() => import("@/pages/admin/AdminNps"));
const AdminMapaAceleracao = lazyWithRetry(() => import("@/pages/admin/AdminMapaAceleracao"));
const AdminTuringEvents = lazyWithRetry(() => import("@/pages/admin/AdminTuringEvents"));
const AdminTrilhas = lazyWithRetry(() => import("@/pages/admin/AdminTrilhas"));
const PipelineKanban = lazyWithRetry(() => import("@/pages/PipelineKanban"));

const ConsultorDashboard = lazyWithRetry(() => import("@/pages/consultor/ConsultorDashboard"));
const ConsultorCarteira = lazyWithRetry(() => import("@/pages/consultor/ConsultorCarteira"));
const ConsultorEmpresas = lazyWithRetry(() => import("@/pages/consultor/ConsultorEmpresas"));
const ConsultorAgenda = lazyWithRetry(() => import("@/pages/consultor/ConsultorAgenda"));
const ConsultorTarefas = lazyWithRetry(() => import("@/pages/consultor/ConsultorTarefas"));
const ConsultorMetricas = lazyWithRetry(() => import("@/pages/consultor/ConsultorMetricas"));
const ConsultorRespostas = lazyWithRetry(() => import("@/pages/consultor/ConsultorRespostas"));
const ConsultorEmpresaDetalhe = lazyWithRetry(() => import("@/pages/consultor/ConsultorEmpresaDetalhe"));
const ConsultorInbox = lazyWithRetry(() => import("@/pages/consultor/ConsultorInbox"));
const ConsultorNotificacoes = lazyWithRetry(() => import("@/pages/consultor/ConsultorNotificacoes"));
const ConsultorMonitorias = lazyWithRetry(() => import("@/pages/consultor/ConsultorMonitorias"));
const CsCronograma = lazyWithRetry(() => import("@/pages/consultor/CsCronograma"));
const ConsultorReagendar = lazyWithRetry(() => import("@/pages/consultor/ConsultorReagendar"));
const ConsultorTrilhas = lazyWithRetry(() => import("@/pages/consultor/ConsultorTrilhas"));
const TuringConsole = lazyWithRetry(() => import("@/pages/consultor/TuringConsole"));

const Dashboard = lazyWithRetry(() => import("@/pages/Dashboard"));
const Onboarding = lazyWithRetry(() => import("@/pages/Onboarding"));
const OnboardingAgendar = lazyWithRetry(() => import("@/pages/OnboardingAgendar"));
const Diagnostico = lazyWithRetry(() => import("@/pages/DiagnosticoIntegrado"));
const DiagnosticoPilar = lazyWithRetry(() => import("@/pages/DiagnosticoPilarIntegrado"));
const DiagnosticoMultiBloco = lazyWithRetry(() => import("@/pages/DiagnosticoMultiBloco"));
const DiagnosticoMateriais = lazyWithRetry(() => import("@/pages/DiagnosticoMateriais"));
const Devolutiva = lazyWithRetry(() => import("@/pages/Devolutiva"));
const AgendarDevolutiva = lazyWithRetry(() => import("@/pages/AgendarDevolutiva"));
const AgendarReuniao = lazyWithRetry(() => import("@/pages/AgendarReuniao"));
const Planejamento = lazyWithRetry(() => import("@/pages/Planejamento"));
const Trilhas = lazyWithRetry(() => import("@/pages/Trilhas"));
const Consultorias = lazyWithRetry(() => import("@/pages/Consultorias"));
const MonitoriasSemanais = lazyWithRetry(() => import("@/pages/MonitoriasSemanais"));
const Comunidade = lazyWithRetry(() => import("@/pages/Comunidade"));
const Financeiro = lazyWithRetry(() => import("@/pages/Financeiro"));
const Avaliacao = lazyWithRetry(() => import("@/pages/Avaliacao"));
const BrandAudit = lazyWithRetry(() => import("@/pages/BrandAudit"));
const PlanejamentoMarketing = lazyWithRetry(() => import("@/pages/PlanejamentoMarketing"));
const TuringTest = lazyWithRetry(() => import("@/pages/TuringTest"));

function AdminVanguardRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<AdminDashboard />} />
        <Route path="empresas" element={<AdminEmpresas />} />
        <Route path="empresas/:id" element={<AdminEmpresaDetalhe />} />
        {/* Abas Usuários e Cadastros (liberar acesso) centralizadas no BRL Hub. */}
        <Route path="usuarios" element={<Navigate to="/hub#usuarios" replace />} />
        <Route path="cadastros" element={<Navigate to="/hub#cadastros" replace />} />
        <Route path="carteiras" element={<AdminCarteiras />} />
        <Route path="pipeline" element={<PipelineKanban />} />
        <Route path="diagnosticos" element={<AdminDiagnosticos />} />
        <Route path="respostas" element={<AdminRespostas />} />
        <Route path="mapa-aceleracao" element={<AdminMapaAceleracao />} />
        <Route path="nps" element={<AdminNps />} />
        <Route path="turing" element={<AdminTuringEvents />} />
        <Route path="trilhas" element={<AdminTrilhas />} />
        {/* Configurações centralizada no BRL Hub. */}
        <Route path="configuracoes" element={<Navigate to="/hub#configuracoes" replace />} />
        <Route path="agenda" element={<ConsultorAgenda />} />
        <Route path="reagendar/:sessionId" element={<ConsultorReagendar />} />
      </Route>
    </Routes>
  );
}

function ConsultorVanguardRoutes() {
  return (
    <Routes>
      <Route element={<ConsultorLayout />}>
        <Route index element={<ConsultorDashboard />} />
        <Route path="inbox" element={<ConsultorInbox />} />
        <Route path="notificacoes" element={<ConsultorNotificacoes />} />
        <Route path="carteira" element={<ConsultorCarteira />} />
        <Route path="empresas" element={<ConsultorEmpresas />} />
        <Route path="empresa/:id" element={<ConsultorEmpresaDetalhe />} />
        <Route path="agenda" element={<ConsultorAgenda />} />
        <Route path="tarefas" element={<ConsultorTarefas />} />
        <Route path="metricas" element={<ConsultorMetricas />} />
        <Route path="respostas" element={<ConsultorRespostas />} />
        {/* Configurações (perfil do consultor/CS) centralizada no BRL Hub. */}
        <Route path="configuracoes" element={<Navigate to="/hub#configuracoes" replace />} />
        {/* Liberar acesso centralizado no BRL Hub. */}
        <Route path="cadastros" element={<Navigate to="/hub#cadastros" replace />} />
        <Route path="pipeline" element={<PipelineKanban />} />
        <Route path="nps" element={<AdminNps />} />
        <Route path="monitorias" element={<ConsultorMonitorias />} />
        <Route path="carteiras" element={<Navigate to="/vanguard/carteira?tab=equipe" replace />} />
        <Route path="cronograma" element={<CsCronograma />} />
        <Route path="trilhas" element={<ConsultorTrilhas />} />
        <Route path="turing/:eventId" element={<TuringConsole />} />
        <Route path="reagendar/:sessionId" element={<ConsultorReagendar />} />
      </Route>
    </Routes>
  );
}

function ClientVanguardRoutes() {
  return (
    <Routes>
      <Route element={<ClientLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="onboarding" element={<Onboarding />} />
        <Route path="onboarding/agendar" element={<OnboardingAgendar />} />
        <Route path="diagnostico" element={<Diagnostico />} />
        <Route path="diagnostico/:pilar" element={<DiagnosticoMultiBloco />} />
        <Route path="diagnostico/:pilar/materiais" element={<DiagnosticoMateriais />} />
        <Route path="diagnostico/:pilar/:bloco" element={<DiagnosticoPilar />} />
        <Route path="devolutiva" element={<Devolutiva />} />
        <Route path="agendar-devolutiva" element={<AgendarDevolutiva />} />
        <Route path="agendar-reuniao/:krNumber" element={<AgendarReuniao />} />
        <Route path="planejamento" element={<Planejamento />} />
        <Route path="trilhas" element={<Trilhas />} />
        <Route path="consultorias" element={<Consultorias />} />
        <Route path="monitorias" element={<MonitoriasSemanais />} />
        <Route path="comunidade" element={<Comunidade />} />
        <Route path="financeiro" element={<Financeiro />} />
        <Route path="avaliacao" element={<Avaliacao />} />
        <Route path="brand-audit" element={<BrandAudit />} />
        <Route path="planejamento-marketing" element={<PlanejamentoMarketing />} />
        {/* BRL-202: cliente edita seus dados na conta global, fora do produto.
            Staff usa a aba Configurações do BRL Hub (/hub#configuracoes). */}
        <Route path="configuracoes" element={<Navigate to="/conta" replace />} />
        <Route path="turing/:eventId" element={<TuringTest />} />
      </Route>
    </Routes>
  );
}

export function VanguardDispatch() {
  const { isAuthenticated, isLoading, role } = useAuthContext();
  const location = useLocation();

  // O Vanguard era o único produto que ficava na paleta clara. Aqui basta o
  // `dark`: a paleta base do index.css (:root + .dark) É a do Vanguard, e o
  // bloco .dark já tem o jogo completo de tokens — não entra `core-theme`,
  // que trocaria o coral da marca pelo amarelo do CORE.
  //
  // Vai no <html>, e não numa div deste componente, pelo mesmo motivo do
  // CoreLayout/HubShell: os portais do Radix (Dialog, Select, Dropdown,
  // Sheet) montam no document.body, FORA desta árvore — numa div, cada
  // diálogo do Vanguard abriria claro. Só removemos no unmount se fomos nós
  // que pusemos a classe: vindo do Hub (que também liga `dark`), tirar aqui
  // apagaria o tema dele.
  useEffect(() => {
    const root = document.documentElement;
    if (root.classList.contains("dark")) return;
    root.classList.add("dark");
    return () => root.classList.remove("dark");
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-[300px]">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Link do e-mail de aviso do chat: o Login não devolve ao destino, então o
    // pedido (abrir o chat / a conversa) fica guardado para depois do login.
    guardarPedidoDoChat(location.search);
    return <Navigate to="/login" replace />;
  }

  if (role === "admin" || role === "director") {
    return <AdminVanguardRoutes />;
  }

  if (role === "consultant" || role === "cs") {
    return <ConsultorVanguardRoutes />;
  }

  return <ClientVanguardRoutes />;
}

export default VanguardDispatch;
