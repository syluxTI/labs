import { useEffect, Suspense, type ReactNode } from "react";
import { useProgramState } from "@/hooks/maestro/useProgramState";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, QueryCache, MutationCache, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from "react-router-dom";
import { ClientProvider } from "@/contexts/ClientContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { useAuth } from "@/hooks/useAuth";
import { SharedDataSync } from "@/hooks/useSharedDataSync";
import { ChatRealtimeSync } from "@/hooks/useChatRealtimeSync";
import { supabase } from "@/integrations/supabase/client";
import { Sentry, captureError } from "@/lib/sentry";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { RouteErrorFallback } from "@/components/shared/RouteErrorFallback";
import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import { VanguardDispatch } from "@/components/layout/VanguardDispatch";
import { LegacyVanguardRedirect } from "@/components/layout/LegacyVanguardRedirect";
import { HubShell } from "@/components/layout/HubShell";
import { HubPage } from "@/pages/hub/HubPage";
import { StaffShell } from "@/components/layout/StaffShell";
import { CoreIncomingMessageToaster } from "@/components/layout/CoreIncomingMessageToaster";
import { VanguardIncomingMessageToaster } from "@/components/layout/VanguardIncomingMessageToaster";
import { Skeleton } from "@/components/ui/skeleton";
import { RedirectEngagementToolToEmpresa } from "@/components/core/RedirectEngagementToolToEmpresa";

// Lazy-load Core module for bundle splitting
const CoreLearningPath = lazyWithRetry(() => import("@/pages/core/CoreLearningPath"));
const CoreLayout = lazyWithRetry(() => import("@/components/layout/CoreLayout"));
const CoreDashboard = lazyWithRetry(() => import("@/pages/core/CoreDashboard"));
const CoreAgenda = lazyWithRetry(() => import("@/pages/core/CoreAgenda"));
const CoreReagendar = lazyWithRetry(() => import("@/pages/core/CoreReagendar"));
const CoreCarteira = lazyWithRetry(() => import("@/pages/core/CoreCarteira"));
const CoreEquipe = lazyWithRetry(() => import("@/pages/core/CoreEquipe"));
const CoreEmpresas = lazyWithRetry(() => import("@/pages/core/CoreEmpresas"));
const CoreEmpresaDetalhe = lazyWithRetry(
  () => import("@/pages/core/CoreEmpresaDetalhe"),
);
const CorePipeline = lazyWithRetry(() => import("@/pages/core/CorePipeline"));
const CoreInbox = lazyWithRetry(() => import("@/pages/core/CoreInbox"));
const CoreNotificacoes = lazyWithRetry(
  () => import("@/pages/core/CoreNotificacoes"),
);
const CorePerguntasLideres = lazyWithRetry(
  () => import("@/pages/core/CorePerguntasLideres"),
);
const CorePerfilIndex = lazyWithRetry(
  () => import("@/pages/core/engagements/perfil/PerfilIndexPage"),
);
const CorePerfilArea = lazyWithRetry(
  () => import("@/pages/core/engagements/perfil/PerfilAreaPage"),
);
const CoreEngagementsList = lazyWithRetry(
  () => import("@/pages/core/engagements/EngagementsList"),
);
const CoreEngagementDetail = lazyWithRetry(
  () => import("@/pages/core/engagements/EngagementDetail"),
);
const CoreTermoAlinhamento = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/TermoAlinhamentoPage"),
);
const CoreDiagnostico = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/DiagnosticoPage"),
);
const CoreAgendarEntrevistaDono = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/AgendarEntrevistaDonoPage"),
);
const CoreAgendarDevolutiva = lazyWithRetry(
  () => import("@/pages/core/engagements/fase2/AgendarDevolutivaPage"),
);
const CoreLideres = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/LideresPage"),
);
const CoreMatrizes = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/MatrizesPage"),
);
const CoreMeuPilar = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/MeuPilarPage"),
);
const CoreDiagnosticoEstrutural = lazyWithRetry(
  () => import("@/pages/core/engagements/fase2/DiagnosticoEstruturalPage"),
);
const CorePriorizacao = lazyWithRetry(
  () => import("@/pages/core/engagements/fase3/PriorizacaoPage"),
);
const CorePriorizacaoEditor = lazyWithRetry(() =>
  import("@/pages/core/engagements/fase3/PriorizacaoPage").then((m) => ({
    default: m.PriorizacaoEditorPage,
  })),
);
const CoreArquitetura = lazyWithRetry(
  () => import("@/pages/core/engagements/fase4/ArquiteturaPage"),
);
const CoreArquiteturaEditor = lazyWithRetry(() =>
  import("@/pages/core/engagements/fase4/ArquiteturaPage").then((m) => ({
    default: m.ArquiteturaEditorPage,
  })),
);
const CoreExecucaoGuiada = lazyWithRetry(
  () => import("@/pages/core/engagements/fase5/ExecucaoGuiadaPage"),
);
const CoreConvidarLiderDefinitivo = lazyWithRetry(
  () => import("@/pages/core/engagements/fase5/ConvidarLiderDefinitivoPage"),
);
const CoreAtaQuinzenal = lazyWithRetry(
  () => import("@/pages/core/engagements/fase5/AtaQuinzenalPage"),
);
const CoreControle = lazyWithRetry(
  () => import("@/pages/core/engagements/fase6/ControlePage"),
);
const CoreAvaliacaoLideranca = lazyWithRetry(
  () => import("@/pages/core/engagements/fase7/AvaliacaoLiderancaPage"),
);
const CoreConsolidacao = lazyWithRetry(
  () => import("@/pages/core/engagements/fase7/ConsolidacaoPage"),
);
const CoreDiagnosticoInicial = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/DiagnosticoInicialPage"),
);
const CoreImersao = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/ImersaoPage"),
);
const CoreScoreMaturidade = lazyWithRetry(
  () => import("@/pages/core/engagements/fase2/ScoreMaturidadePage"),
);
const CoreArvoreProblema = lazyWithRetry(
  () => import("@/pages/core/engagements/fase3/ArvoreProblemaPage"),
);
const CoreKanban = lazyWithRetry(
  () => import("@/pages/core/engagements/fase5/KanbanPage"),
);
const CoreProtocolo90 = lazyWithRetry(
  () => import("@/pages/core/engagements/Protocolo90Page"),
);
const CoreChecklists = lazyWithRetry(
  () => import("@/pages/core/engagements/fase5/ChecklistsPage"),
);
const CoreGuiaImplementacao = lazyWithRetry(
  () => import("@/pages/core/engagements/fase5/GuiaImplementacaoPage"),
);
const CoreRelatorioEvolucao = lazyWithRetry(
  () => import("@/pages/core/engagements/fase6/RelatorioEvolucaoPage"),
);
const CoreRegistroReunioes = lazyWithRetry(
  () => import("@/pages/core/engagements/fase6/RegistroReunioesPage"),
);
const CoreComparativoFinal = lazyWithRetry(
  () => import("@/pages/core/engagements/fase7/ComparativoFinalPage"),
);
const CoreScoreFinal = lazyWithRetry(
  () => import("@/pages/core/engagements/fase7/ScoreFinalPage"),
);
const CoreDirecionamento = lazyWithRetry(
  () => import("@/pages/core/engagements/fase7/DirecionamentoPage"),
);
const CoreEntrevistaRoteiro = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/EntrevistaRoteiroPage"),
);
const CoreDocumentosFrios = lazyWithRetry(
  () => import("@/pages/core/engagements/fase1/DocumentosFriosPage"),
);
const CorePublicBookInterview = lazyWithRetry(
  () => import("@/pages/core/PublicBookInterviewPage"),
);
const OnboardingForm = lazyWithRetry(
  () => import("@/pages/onboarding/OnboardingFormPage"),
);
const CoreResetPassword = lazyWithRetry(
  () => import("@/pages/core/CoreResetPassword"),
);

// Lazy-load MaestroIA module for bundle splitting
const MaestroLayout = lazyWithRetry(() => import("@/components/layout/MaestroLayout"));
const MaestroDashboard = lazyWithRetry(() => import("@/pages/maestro/Dashboard"));
const MaestroBlockContent = lazyWithRetry(() => import("@/pages/maestro/BlockContent"));
const InstagramAnalysis = lazyWithRetry(() => import("@/pages/maestro/instagram/InstagramAnalysis"));
const WebsiteAnalysis = lazyWithRetry(() => import("@/pages/maestro/website/WebsiteAnalysis"));
const LinkedInAnalysis = lazyWithRetry(() => import("@/pages/maestro/linkedin/LinkedInAnalysis"));
const GoogleReviewsAnalysis = lazyWithRetry(() => import("@/pages/maestro/google-reviews/GoogleReviewsAnalysis"));
const TikTokAnalysis = lazyWithRetry(() => import("@/pages/maestro/tiktok/TikTokAnalysis"));
const MaestroBibliotecaPrompts = lazyWithRetry(() => import("@/pages/maestro/BibliotecaPrompts"));
const MaestroScriptVendas = lazyWithRetry(() => import("@/pages/maestro/ScriptVendasPage"));
const MaestroVendedorIdeal = lazyWithRetry(() => import("@/pages/maestro/VendedorIdealPage"));
const MaestroCodeDisplay = lazyWithRetry(() => import("@/pages/maestro/admin/CodeDisplayPage"));
const MaestroEventsAdmin = lazyWithRetry(() => import("@/pages/maestro/admin/EventsAdminPage"));
const MaestroEventDetail = lazyWithRetry(() => import("@/pages/maestro/admin/EventDetailPage"));
const MaestroEventUsuarios = lazyWithRetry(() => import("@/pages/maestro/admin/EventUsuariosPage"));
const MaestroTuringTestAdmin = lazyWithRetry(() => import("@/pages/maestro/admin/TuringTestAdmin"));
const MaestroUsuariosAdmin = lazyWithRetry(() => import("@/pages/maestro/admin/UsuariosAdminPage"));
const MaestroAssinaturasAdmin = lazyWithRetry(() => import("@/pages/maestro/admin/AssinaturasAdminPage"));
const MaestroEnrollment = lazyWithRetry(() => import("@/pages/maestro/MaestroEnrollment"));
const MaestroLogin = lazyWithRetry(() => import("@/pages/maestro/MaestroLogin"));
const GoogleCallback = lazyWithRetry(() => import("@/pages/GoogleCallback"));
const MaestroMetricasCallback = lazyWithRetry(() => import("@/pages/maestro/MetricasCallback"));
const MaestroOnboarding = lazyWithRetry(() => import("@/pages/maestro/OnboardingPage"));
const MaestroMeusNegocios = lazyWithRetry(() => import("@/pages/maestro/MeusNegociosPage"));

// Lazy-load Atlas module for bundle splitting
// Checkout público (Pix) — linkado por LPs externas, sem sessão.
const CheckoutPage = lazyWithRetry(() => import("@/pages/checkout/CheckoutPage"));
// Aba Eventos — onde a equipe cria os checkouts. Staff-only.
const EventosPage = lazyWithRetry(() => import("@/pages/eventos/EventosPage"));

const AtlasLayout = lazyWithRetry(() => import("@/components/layout/AtlasLayout"));
const AtlasDashboard = lazyWithRetry(() => import("@/pages/atlas/AtlasDashboard"));
const AtlasBlockContent = lazyWithRetry(() => import("@/pages/atlas/AtlasBlockContent"));
const AtlasEditarDados = lazyWithRetry(() => import("@/pages/atlas/EditarDadosPage"));
const AtlasLogin = lazyWithRetry(() => import("@/pages/atlas/AtlasLogin"));
const AtlasEnrollment = lazyWithRetry(() => import("@/pages/atlas/AtlasEnrollment"));
const AtlasEventsAdmin = lazyWithRetry(() => import("@/pages/atlas/admin/EventsAdminPage"));
const AtlasEventDetail = lazyWithRetry(() => import("@/pages/atlas/admin/EventDetailPage"));
const AtlasEventUsuarios = lazyWithRetry(() => import("@/pages/atlas/admin/EventUsuariosPage"));

// Lazy-load Salus module (clone of Atlas) for bundle splitting
const SalusLayout = lazyWithRetry(() => import("@/components/layout/SalusLayout"));
const SalusDashboard = lazyWithRetry(() => import("@/pages/salus/SalusDashboard"));
const SalusBlockContent = lazyWithRetry(() => import("@/pages/salus/SalusBlockContent"));
const SalusEditarDados = lazyWithRetry(() => import("@/pages/salus/EditarDadosPage"));
const SalusLogin = lazyWithRetry(() => import("@/pages/salus/SalusLogin"));
const SalusEnrollment = lazyWithRetry(() => import("@/pages/salus/SalusEnrollment"));
const SalusEventsAdmin = lazyWithRetry(() => import("@/pages/salus/admin/EventsAdminPage"));
const SalusEventDetail = lazyWithRetry(() => import("@/pages/salus/admin/EventDetailPage"));
const SalusEventUsuarios = lazyWithRetry(() => import("@/pages/salus/admin/EventUsuariosPage"));
const AgendarConsulta = lazyWithRetry(() => import("@/pages/evento/AgendarConsulta"));
const AgendaAdmin = lazyWithRetry(() => import("@/pages/evento/AgendaAdmin"));

// Lazy-load Academia do Gestor module for bundle splitting
const AcademiaLayout = lazyWithRetry(() => import("@/components/layout/AcademiaLayout"));
const AcademiaInicio = lazyWithRetry(() => import("@/pages/academia/AcademiaInicio"));
const AcademiaTrilha = lazyWithRetry(() => import("@/pages/academia/AcademiaTrilha"));
const AcademiaBoasVindas = lazyWithRetry(() => import("@/pages/academia/AcademiaBoasVindas"));
const AcademiaDiagnostico = lazyWithRetry(() => import("@/pages/academia/AcademiaDiagnostico"));
const AcademiaReunioes = lazyWithRetry(() => import("@/pages/academia/AcademiaReunioes"));
const AcademiaSuporte = lazyWithRetry(() => import("@/pages/academia/AcademiaSuporte"));
const AcademiaEntregaveis = lazyWithRetry(() => import("@/pages/academia/AcademiaEntregaveis"));
const AcademiaAdminConversas = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminConversas"),
);
const AcademiaAdminCorrecao = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminCorrecao"),
);
const AcademiaAdminRelatorios = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminRelatorios"),
);
import { ExigeAba, PortaDaAcademia, SomenteStaff } from "@/components/academia/ExigeAba";

const AcademiaAdminAgenda = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminAgenda"),
);
const TalentosLayout = lazyWithRetry(() => import("@/components/layout/TalentosLayout"));
const TalentosVisaoGeral = lazyWithRetry(
  () => import("@/pages/talentos/TalentosVisaoGeral"),
);
const TalentosVagas = lazyWithRetry(() => import("@/pages/talentos/TalentosVagas"));
const TalentosVagaDetalhe = lazyWithRetry(
  () => import("@/pages/talentos/TalentosVagaDetalhe"),
);
const TalentosCandidatos = lazyWithRetry(
  () => import("@/pages/talentos/TalentosCandidatos"),
);
const TalentosCandidatoDetalhe = lazyWithRetry(
  () => import("@/pages/talentos/TalentosCandidatoDetalhe"),
);
const TalentosGarantia = lazyWithRetry(() => import("@/pages/talentos/TalentosGarantia"));
const TalentosConsultoras = lazyWithRetry(
  () => import("@/pages/talentos/TalentosConsultoras"),
);
const TalentosIndicadores = lazyWithRetry(
  () => import("@/pages/talentos/TalentosIndicadores"),
);
const TalentosRoteiros = lazyWithRetry(() => import("@/pages/talentos/TalentosRoteiros"));
const TalentosMetodo = lazyWithRetry(() => import("@/pages/talentos/TalentosMetodo"));
const TalentosParametros = lazyWithRetry(
  () => import("@/pages/talentos/TalentosParametros"),
);
const AcademiaAdminAtas = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminAtas"),
);
const AcademiaAdminConteudo = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminConteudo"),
);
const AcademiaAdminJornada = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminJornada"),
);
const AcademiaAdminAlunos = lazyWithRetry(
  () => import("@/pages/academia/admin/AcademiaAdminAlunos"),
);

// Lazy-load Match module for bundle splitting
const MatchLayout = lazyWithRetry(() => import("@/components/layout/MatchLayout"));
// O Match web usa as telas do PWA (src/match-app/screens) — ver MatchWebScreens.
const MatchDescobrir = lazyWithRetry(() => import("@/pages/match/MatchDescobrir"));
const matchWeb = <K extends keyof typeof import("@/pages/match/MatchWebScreens")>(name: K) =>
  lazyWithRetry(() =>
    import("@/pages/match/MatchWebScreens").then((m) => ({ default: m[name] as React.ComponentType })),
  );
const MatchBuscarPage = matchWeb("MatchBuscarPage");
const MatchEmpresaPage = matchWeb("MatchEmpresaPage");
const MatchEmpresasRedirect = matchWeb("MatchEmpresasRedirect");
const MatchMatchesPage = matchWeb("MatchMatchesPage");
const MatchConversasPage = matchWeb("MatchConversasPage");
const MatchIndicacoesPage = matchWeb("MatchIndicacoesPage");
const MatchEventosPage = matchWeb("MatchEventosPage");
const MatchPerfilPage = matchWeb("MatchPerfilPage");
const MatchEditarPerfilPage = matchWeb("MatchEditarPerfilPage");
const MatchEditarSecaoPage = matchWeb("MatchEditarSecaoPage");
const MatchProdutosPage = matchWeb("MatchProdutosPage");
const MatchProdutoPage = matchWeb("MatchProdutoPage");
const MatchNoCelularPage = matchWeb("MatchNoCelularPage");
const MatchBemVindoPage = matchWeb("MatchBemVindoPage");
const AdminMatchDashboard = lazyWithRetry(() => import("@/pages/admin/AdminMatchDashboard"));
const AdminMatchMembers = lazyWithRetry(() => import("@/pages/admin/AdminMatchMembers"));
const AdminMatchProfiles = lazyWithRetry(() => import("@/pages/admin/AdminMatchProfiles"));
const AdminMatchNotifications = lazyWithRetry(() => import("@/pages/admin/AdminMatchNotifications"));
const AdminMatchEvents = lazyWithRetry(() => import("@/pages/admin/AdminMatchEvents"));
const AdminMatchSettingsPage = lazyWithRetry(() => import("@/pages/admin/AdminMatchSettings"));

// Standalone / public pages — eager only for the post-login critical path
// (Login, Index, SelectProduct, AuthConfirm, NotFound).
// Everything else lazy to keep the initial bundle slim.
import Login from "./pages/Login";
import Cadastro from "./pages/Cadastro";
import SelectCompany from "./pages/SelectCompany";
import SelectProduct from "./pages/SelectProduct";
import NotFound from "./pages/NotFound";
import AuthConfirm from "./pages/AuthConfirm";
const PrivacyPolicy = lazyWithRetry(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazyWithRetry(() => import("./pages/TermsOfService"));
const PerfilEmpresa = lazyWithRetry(() => import("./pages/PerfilEmpresa"));
const Conta = lazyWithRetry(() => import("./pages/Conta"));
const ConfirmarEmail = lazyWithRetry(() => import("./pages/ConfirmarEmail"));
const ForgotPassword = lazyWithRetry(() => import("./pages/ForgotPassword"));
const ResetPassword = lazyWithRetry(() => import("./pages/ResetPassword"));
const DiagnosticoRapido = lazyWithRetry(() => import("./pages/DiagnosticoRapido"));
const MiniDevolutiva = lazyWithRetry(() =>
  import("./components/mini-quiz/MiniDevolutiva").then((m) => ({ default: m.MiniDevolutiva })),
);
import type { AnaliseVanguard } from "./lib/vanguard-methodology";
import type { LeadData } from "./hooks/useMiniQuiz";

// Test component — skip quiz, show results directly
function DiagnosticoRapidoTest() {
  const mockLead: LeadData = {
    nome: "Dr. Carlos Mendes", email: "carlos@clinica.com.br", telefone: "(11) 99999-8888",
    empresa: "Clínica Exemplo Odonto", segmento: "Odontologia", faturamento: "150.000",
    ticketMedio: "800", cnpj: "12.345.678/0001-90", numeroFuncionarios: "15",
  };
  const mockAnalise: AnaliseVanguard = {
    maturidades: [
      { pilarId: "vendas", pilarNome: "Vendas", mediaLikert: 3.2, estagio: "estruturacao", scorePercentual: 55, temEvidencia: false, scoreAjustado: 55, estagioAjustado: "estruturacao" },
      { pilarId: "pessoas", pilarNome: "Gestão de Pessoas", mediaLikert: 2.6, estagio: "intuicao", scorePercentual: 40, temEvidencia: false, scoreAjustado: 40, estagioAjustado: "intuicao" },
      { pilarId: "processos", pilarNome: "Processos", mediaLikert: 2.4, estagio: "intuicao", scorePercentual: 35, temEvidencia: false, scoreAjustado: 35, estagioAjustado: "intuicao" },
      { pilarId: "financeiro", pilarNome: "Financeiro", mediaLikert: 1.7, estagio: "sobrevivencia", scorePercentual: 18, temEvidencia: false, scoreAjustado: 18, estagioAjustado: "sobrevivencia" },
      { pilarId: "marketing", pilarNome: "Marketing", mediaLikert: 2.6, estagio: "intuicao", scorePercentual: 40, temEvidencia: false, scoreAjustado: 40, estagioAjustado: "intuicao" },
    ],
    paretoImpacto: [
      { pilarId: "financeiro", pilarNome: "Financeiro", score: 18, impactoNegocio: 3, indicePrioridade: 9.9, isGargaloPrincipal: true },
      { pilarId: "vendas", pilarNome: "Vendas", score: 55, impactoNegocio: 3, indicePrioridade: 5.4, isGargaloPrincipal: false },
      { pilarId: "pessoas", pilarNome: "Gestão de Pessoas", score: 40, impactoNegocio: 2, indicePrioridade: 4.8, isGargaloPrincipal: false },
      { pilarId: "processos", pilarNome: "Processos", score: 35, impactoNegocio: 2, indicePrioridade: 5.2, isGargaloPrincipal: false },
      { pilarId: "marketing", pilarNome: "Marketing", score: 40, impactoNegocio: 2, indicePrioridade: 4.8, isGargaloPrincipal: false },
    ],
    gargaloPrincipal: { pilarId: "financeiro", pilarNome: "Financeiro", score: 18, impactoNegocio: 3, indicePrioridade: 9.9, isGargaloPrincipal: true },
    scoreGeralBruto: 37, scoreGeralAjustado: 37, estagioGeral: "intuicao",
  };
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <MiniDevolutiva analise={mockAnalise} lead={mockLead} answers={{}} onRestart={() => window.location.reload()} />
    </div>
  );
}
const Index = lazyWithRetry(() => import("./pages/Index"));

// Errors marked userFacing represent expected user states (missing profile
// fields, validation errors) — they're shown in the UI as guidance and should
// not be reported to Sentry as bugs.
function isUserFacing(error: unknown): boolean {
  return !!(error && typeof error === "object" && (error as { userFacing?: boolean }).userFacing);
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (isUserFacing(error)) return;
      captureError(error, {
        source: "react-query",
        operation: "query",
        extra: { queryKey: query.queryKey },
      });
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (isUserFacing(error)) return;
      captureError(error, {
        source: "react-query",
        operation: "mutation",
        extra: { mutationKey: mutation.options.mutationKey ?? undefined },
      });
    },
  }),
});

const SentryRoutes = Sentry.withSentryReactRouterV6Routing(Routes);

// Onboarding has been folded into Imersão — the legacy /entrevistas URL
// (still emailed to leaders via tokenized links) redirects to /imersao.
function RedirectEntrevistasToImersao() {
  const { engagementId } = useParams();
  return (
    <Navigate
      to={`/core/engagements/${engagementId}/imersao`}
      replace
    />
  );
}

// Gate for Maestro tool routes — redirects to /maestro when this tool is locked for students.
// Rendered inside MaestroLayout so the hooks share the same QueryClient context.
function ToolsGuard({ toolId, children }: { toolId: number; children: ReactNode }) {
  const { unlockedTools, isLoading } = useProgramState();
  const { isMaestroAdmin } = useMaestroRole();
  if (isLoading) return null;
  if (!isMaestroAdmin && !unlockedTools.has(toolId)) return <Navigate to="/maestro" replace />;
  return <>{children}</>;
}

// Refetch auth-derived queries whenever the supabase auth state changes so they
// always run with the freshest JWT. Without this, a query that flushed to the
// network before the JWT was applied (race during initial session restore, or
// silent token refresh) can cache an empty/anon-permission response — which
// surfaces as "all products locked" because hasProduct() returns false until
// the cache eventually evicts.
function AuthQuerySync() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") {
        queryClient.invalidateQueries({ queryKey: ["product-access"] });
        queryClient.invalidateQueries({ queryKey: ["user-role"] });
        queryClient.invalidateQueries({ queryKey: ["profile"] });
        queryClient.invalidateQueries({ queryKey: ["maestro-role"] });
      }
      if (event === "SIGNED_OUT") {
        queryClient.clear();
      }
    });
    return () => subscription.unsubscribe();
  }, [queryClient]);
  return null;
}

// Redirect to /reset-password when PASSWORD_RECOVERY event fires.
// Leaves /core/reset-password alone — that path is the CORE-specific
// variant for líderes definitivos and renders its own recovery handler.
function PasswordRecoveryRedirect() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isPasswordRecovery } = useAuth();

  useEffect(() => {
    if (!isPasswordRecovery) return;
    const path = location.pathname;
    if (path === "/reset-password" || path === "/core/reset-password") return;
    navigate("/reset-password", { replace: true });
  }, [isPasswordRecovery, location.pathname, navigate]);

  return null;
}

const App = () => (
  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />} showDialog>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <AuthQuerySync />
          <SharedDataSync />
          <ChatRealtimeSync />
          <ClientProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <PasswordRecoveryRedirect />
              {/* BRL-348: notificação de mensagem de cliente do CORE roda em
                  QUALQUER página (Hub/outro produto), não só dentro do CORE. */}
              <CoreIncomingMessageToaster />
              {/* Idem para o chat do Vanguard (consultor/CS): antes só rodava
                  dentro do Portal do Consultor, e quem estava no Hub ou no
                  CORE não ficava sabendo da mensagem do cliente. */}
              <VanguardIncomingMessageToaster />
              {/* Staff "Acessar como cliente": persistent return bar shown
                  across every product while impersonating (self-hides otherwise). */}
              <div className="sticky top-0 z-[100]">
                <ImpersonationBanner />
              </div>
              {/* Top-level Suspense boundary: public routes below render lazy
                  components directly. Without a boundary here, clicking a link
                  to a not-yet-loaded route chunk suspends during a synchronous
                  navigation → React error #426. Inner Suspense boundaries in the
                  product shells still take precedence. */}
              <Suspense
                fallback={
                  <div className="min-h-screen flex items-center justify-center bg-background">
                    <div className="space-y-4 w-64">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                    </div>
                  </div>
                }
              >
              <SentryRoutes>
            {/* Rotas públicas (sem layout) */}
              <Route path="/home" element={<Index />} />
              <Route path="/login" element={<Login />} />
              <Route path="/cadastro" element={<Cadastro />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/auth/confirm" element={<AuthConfirm />} />
              {/* /resultado é rota-FILHA de propósito: trocar a URL ao concluir
                  não remonta a página — o estado do quiz vive só em memória. */}
              <Route path="/mapa-aceleracao-de-receita" element={<DiagnosticoRapido />}>
                <Route path="resultado" element={null} />
              </Route>
              <Route path="/mapa-aceleracao-de-receita/test" element={<DiagnosticoRapidoTest />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />

              {/* Checkout público (Pix) — é o link que as LPs externas apontam.
                  Sem sessão: a conta do comprador nasce no webhook de pagamento. */}
              <Route path="/checkout/:offerSlug" element={
                <Suspense fallback={null}><CheckoutPage /></Suspense>
              } />

              {/* Eventos — onde os checkouts são criados. StaffShell dá a topbar
                  de produtos; a própria página barra quem não é staff. */}
              <Route path="/eventos" element={
                <StaffShell>
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense fallback={null}><EventosPage /></Suspense>
                  </Sentry.ErrorBoundary>
                </StaffShell>
              } />

              {/* CORE public booking page — token-only, no auth required. */}
              <Route path="/core/book/:token" element={<CorePublicBookInterview />} />

              {/* Onboarding pós-contrato ClickSign — magic link público
                  (token + desafio de e-mail), no auth required. */}
              <Route path="/onboarding/:token" element={<OnboardingForm />} />

              {/* CORE leader set-password page — token-only, no auth required.
                  Must come BEFORE the /core/* shell so unauthenticated leaders
                  can land here from the email link. */}
              <Route path="/core/reset-password" element={<CoreResetPassword />} />

              {/* Seleção de empresa (BRL-296): landing obrigatória entre o
                  login e /produtos — SelectProduct redireciona pra cá enquanto
                  a sessão não tiver uma empresa confirmada. */}
              <Route path="/selecionar-empresa" element={<SelectCompany />} />
              {/* Rota de seleção de produto (após login) */}
              <Route path="/produtos" element={<SelectProduct />} />
              <Route path="/perfil-empresa" element={<PerfilEmpresa />} />
              {/* Conta global (BRL-202): dados pessoais + empresa do dono,
                  acessível sem entrar em produto */}
              <Route path="/conta" element={<Conta />} />
              <Route path="/conta/confirmar-email" element={<ConfirmarEmail />} />

              {/* BRL Hub — cockpit interno (admin/director/consultor/cs). ADITIVO:
                  só envolve /hub; não altera os portais de produto nem o cliente.
                  O guard em HubPage redireciona client/não-staff para fora. */}
              <Route element={<HubShell />}>
                <Route path="/hub" element={<HubPage />} />
              </Route>

              {/* Vanguard — single product shell; role-aware content (mirrors /core pattern).
                  StaffShell adiciona a topbar de troca de produto p/ a equipe interna
                  (passthrough para cliente — portal do cliente intocado). */}
              <Route
                path="/vanguard/*"
                element={
                  <StaffShell>
                    <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                      <VanguardDispatch />
                    </Sentry.ErrorBoundary>
                  </StaffShell>
                }
              />

              {/* Legacy redirects — preserve bookmarks for the old role-prefixed URLs */}
              <Route path="/admin/*" element={<LegacyVanguardRedirect prefix="/admin" />} />
              <Route path="/consultor/*" element={<LegacyVanguardRedirect prefix="/consultor" />} />

              {/* CORE product — shell with nested routes; role-aware content.
                  StaffShell: topbar de troca de produto p/ staff (passthrough p/ cliente). */}
              <Route
                path="/core"
                element={
                  <StaffShell>
                    <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                      <Suspense
                        fallback={
                          <div className="min-h-screen flex items-center justify-center bg-background">
                            <div className="space-y-4 w-64">
                              <Skeleton className="h-8 w-full" />
                              <Skeleton className="h-4 w-3/4" />
                            </div>
                          </div>
                        }
                      >
                        <CoreLayout />
                      </Suspense>
                    </Sentry.ErrorBoundary>
                  </StaffShell>
                }
              >
                <Route index element={<CoreDashboard />} />
                <Route path="agenda" element={<CoreAgenda />} />
                <Route path="agenda/reagendar/:meetingId" element={<CoreReagendar />} />
                <Route path="carteira" element={<CoreCarteira />} />
                <Route path="equipe" element={<CoreEquipe />} />
                <Route path="empresas" element={<CoreEmpresas />} />
                {/* Detalhe da empresa é LAYOUT: as ferramentas do consultor
                    (editores, matrizes, roteiro…) abrem como
                    filhas, mantendo o cabeçalho da empresa visível. */}
                <Route path="empresas/:companyId" element={<CoreEmpresaDetalhe />}>
                  <Route
                    path="engagements/:engagementId/matrizes"
                    element={<CoreMatrizes />}
                  />
                  <Route
                    path="engagements/:engagementId/diagnostico-estrutural"
                    element={<CoreDiagnosticoEstrutural />}
                  />
                  <Route
                    path="engagements/:engagementId/arvore-problema"
                    element={<CoreArvoreProblema />}
                  />
                  <Route
                    path="engagements/:engagementId/priorizacao/editor"
                    element={<CorePriorizacaoEditor />}
                  />
                  <Route
                    path="engagements/:engagementId/arquitetura/editor"
                    element={<CoreArquiteturaEditor />}
                  />
                  <Route
                    path="engagements/:engagementId/atas/:ataId"
                    element={<CoreAtaQuinzenal />}
                  />
                  <Route
                    path="engagements/:engagementId/avaliacao-lideranca"
                    element={<CoreAvaliacaoLideranca />}
                  />
                  <Route
                    path="engagements/:engagementId/entrevistas/:meetingId/roteiro"
                    element={<CoreEntrevistaRoteiro />}
                  />
                  <Route
                    path="engagements/:engagementId/registro-reunioes"
                    element={<CoreRegistroReunioes />}
                  />
                  <Route
                    path="engagements/:engagementId/direcionamento"
                    element={<CoreDirecionamento />}
                  />
                </Route>
                <Route path="pipeline" element={<CorePipeline />} />
                <Route path="inbox" element={<CoreInbox />} />
                <Route path="notificacoes" element={<CoreNotificacoes />} />
                <Route path="roteiros" element={<CorePerguntasLideres />} />
                {/* Compat: rota antiga preserva query string (deep-link de líder). */}
                <Route
                  path="perguntas-lideres"
                  element={<Navigate to={{ pathname: "/core/roteiros", search: window.location.search }} replace />}
                />
                <Route path="engagements" element={<CoreEngagementsList />} />
                <Route
                  path="engagements/:engagementId"
                  element={<CoreEngagementDetail />}
                />
                <Route
                  path="engagements/:engagementId/termo"
                  element={<CoreTermoAlinhamento />}
                />
                <Route
                  path="engagements/:engagementId/diagnostico"
                  element={<CoreDiagnostico />}
                />
                <Route
                  path="engagements/:engagementId/entrevistas"
                  element={<RedirectEntrevistasToImersao />}
                />
                <Route
                  path="engagements/:engagementId/agendar-entrevista"
                  element={<CoreAgendarEntrevistaDono />}
                />
                <Route
                  path="engagements/:engagementId/agendar-devolutiva"
                  element={<CoreAgendarDevolutiva />}
                />
                <Route
                  path="engagements/:engagementId/lideres"
                  element={<CoreLideres />}
                />
                <Route
                  path="engagements/:engagementId/matrizes"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/meu-pilar"
                  element={<CoreMeuPilar />}
                />
                <Route
                  path="engagements/:engagementId/diagnostico-estrutural"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/priorizacao"
                  element={<CorePriorizacao />}
                />
                <Route
                  path="engagements/:engagementId/priorizacao/editor"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/arquitetura"
                  element={<CoreArquitetura />}
                />
                <Route
                  path="engagements/:engagementId/arquitetura/editor"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/execucao"
                  element={<CoreExecucaoGuiada />}
                />
                <Route
                  path="engagements/:engagementId/execucao/lider-definitivo/:pilar"
                  element={<CoreConvidarLiderDefinitivo />}
                />
                <Route
                  path="engagements/:engagementId/atas/:ataId"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/controle"
                  element={<CoreControle />}
                />
                <Route
                  path="engagements/:engagementId/avaliacao-lideranca"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/consolidacao"
                  element={<CoreConsolidacao />}
                />
                <Route
                  path="engagements/:engagementId/diagnostico-inicial"
                  element={<CoreDiagnosticoInicial />}
                />
                <Route
                  path="engagements/:engagementId/imersao"
                  element={<CoreImersao />}
                />
                <Route
                  path="engagements/:engagementId/perfil"
                  element={<CorePerfilIndex />}
                />
                <Route
                  path="engagements/:engagementId/perfil/:area"
                  element={<CorePerfilArea />}
                />
                <Route
                  path="engagements/:engagementId/score-maturidade"
                  element={<CoreScoreMaturidade />}
                />
                <Route
                  path="engagements/:engagementId/arvore-problema"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/kanban"
                  element={<CoreKanban />}
                />
                <Route
                  path="engagements/:engagementId/protocolo-90s"
                  element={<CoreProtocolo90 />}
                />
                <Route
                  path="engagements/:engagementId/checklists"
                  element={<CoreChecklists />}
                />
                <Route
                  path="engagements/:engagementId/guia-implementacao"
                  element={<CoreGuiaImplementacao />}
                />
                <Route
                  path="engagements/:engagementId/relatorio-evolucao"
                  element={<CoreRelatorioEvolucao />}
                />
                <Route
                  path="engagements/:engagementId/registro-reunioes"
                  element={<CoreRegistroReunioes />}
                />
                <Route
                  path="engagements/:engagementId/comparativo-final"
                  element={<CoreComparativoFinal />}
                />
                <Route
                  path="engagements/:engagementId/score-final"
                  element={<CoreScoreFinal />}
                />
                <Route
                  path="engagements/:engagementId/direcionamento"
                  element={<CoreDirecionamento />}
                />
                <Route
                  path="engagements/:engagementId/entrevistas/:meetingId/roteiro"
                  element={<RedirectEngagementToolToEmpresa />}
                />
                <Route
                  path="engagements/:engagementId/documentos"
                  element={<CoreDocumentosFrios />}
                />
              </Route>

              {/* Legacy standalone Core learning path (kept for /produtos preview) */}
              <Route
                path="/produtos/core"
                element={
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense
                      fallback={
                        <div className="min-h-screen flex items-center justify-center bg-background">
                          <div className="space-y-4 w-64">
                            <Skeleton className="h-8 w-full" />
                            <Skeleton className="h-4 w-3/4" />
                          </div>
                        </div>
                      }
                    >
                      <CoreLearningPath />
                    </Suspense>
                  </Sentry.ErrorBoundary>
                }
              />

              {/* Rotas MaestroIA (learning platform) */}
              <Route path="/maestro" element={
                <StaffShell>
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense fallback={
                      <div className="min-h-screen flex items-center justify-center bg-background">
                        <div className="space-y-4 w-64">
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      </div>
                    }>
                      <MaestroLayout />
                    </Suspense>
                  </Sentry.ErrorBoundary>
                </StaffShell>
              }>
                <Route index element={<Suspense fallback={null}><MaestroDashboard /></Suspense>} />
                <Route path="dia/:dayNum" element={<Navigate to="/maestro" replace />} />
                <Route path="dia/:dayNum/bloco/:blockNum" element={<Suspense fallback={null}><MaestroBlockContent /></Suspense>} />
                <Route path="instagram" element={<ToolsGuard toolId={4}><Suspense fallback={null}><InstagramAnalysis /></Suspense></ToolsGuard>} />
                <Route path="website" element={<ToolsGuard toolId={5}><Suspense fallback={null}><WebsiteAnalysis /></Suspense></ToolsGuard>} />
                <Route path="linkedin" element={<ToolsGuard toolId={6}><Suspense fallback={null}><LinkedInAnalysis /></Suspense></ToolsGuard>} />
                <Route path="google-reviews" element={<ToolsGuard toolId={7}><Suspense fallback={null}><GoogleReviewsAnalysis /></Suspense></ToolsGuard>} />
                <Route path="tiktok" element={<ToolsGuard toolId={8}><Suspense fallback={null}><TikTokAnalysis /></Suspense></ToolsGuard>} />
                <Route path="biblioteca-prompts" element={<ToolsGuard toolId={1}><Suspense fallback={null}><MaestroBibliotecaPrompts /></Suspense></ToolsGuard>} />
                <Route path="script-vendas" element={<ToolsGuard toolId={2}><Suspense fallback={null}><MaestroScriptVendas /></Suspense></ToolsGuard>} />
                <Route path="vendedor-ideal" element={<ToolsGuard toolId={3}><Suspense fallback={null}><MaestroVendedorIdeal /></Suspense></ToolsGuard>} />
                <Route path="admin/venue" element={<Navigate to="/maestro/admin/events" replace />} />
                <Route path="admin/events" element={<Suspense fallback={null}><MaestroEventsAdmin /></Suspense>} />
                <Route path="admin/events/:eventId" element={<Suspense fallback={null}><MaestroEventDetail /></Suspense>} />
                <Route path="admin/events/:eventId/usuarios" element={<Suspense fallback={null}><MaestroEventUsuarios /></Suspense>} />
                <Route path="admin/turing-test" element={<Suspense fallback={null}><MaestroTuringTestAdmin /></Suspense>} />
                <Route path="admin/usuarios" element={<Suspense fallback={null}><MaestroUsuariosAdmin /></Suspense>} />
                <Route path="admin/assinaturas" element={<Suspense fallback={null}><MaestroAssinaturasAdmin /></Suspense>} />
                <Route path="onboarding" element={<Suspense fallback={null}><MaestroOnboarding /></Suspense>} />
                <Route path="meus-negocios" element={<Suspense fallback={null}><MaestroMeusNegocios /></Suspense>} />
              </Route>

              {/* Rotas Atlas (programa de aceleração) */}
              <Route path="/atlas" element={
                <StaffShell>
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense fallback={
                      <div className="min-h-screen flex items-center justify-center bg-background">
                        <div className="space-y-4 w-64">
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      </div>
                    }>
                      <AtlasLayout />
                    </Suspense>
                  </Sentry.ErrorBoundary>
                </StaffShell>
              }>
                <Route index element={<Suspense fallback={null}><AtlasDashboard /></Suspense>} />
                <Route path="editar-dados" element={<Suspense fallback={null}><AtlasEditarDados /></Suspense>} />
                <Route path="dia/:dayNum" element={<Navigate to="/atlas" replace />} />
                <Route path="dia/:dayNum/bloco/:blockNum" element={<Suspense fallback={null}><AtlasBlockContent /></Suspense>} />
                <Route path="admin/events" element={<Suspense fallback={null}><AtlasEventsAdmin /></Suspense>} />
                <Route path="admin/events/:eventId" element={<Suspense fallback={null}><AtlasEventDetail /></Suspense>} />
                <Route path="admin/events/:eventId/usuarios" element={<Suspense fallback={null}><AtlasEventUsuarios /></Suspense>} />
              </Route>

              {/* Atlas attendee onboarding — standalone, no session required */}
              <Route path="/atlas/acesso/:eventSlug" element={
                <Suspense fallback={null}><AtlasEnrollment /></Suspense>
              } />

              {/* Atlas login — standalone, no session required */}
              <Route path="/atlas/login" element={
                <Suspense fallback={null}><AtlasLogin /></Suspense>
              } />

              {/* Rotas Salus (clone do Atlas — programa de aceleração) */}
              <Route path="/pulso" element={
                <StaffShell>
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense fallback={
                      <div className="min-h-screen flex items-center justify-center bg-background">
                        <div className="space-y-4 w-64">
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      </div>
                    }>
                      <SalusLayout />
                    </Suspense>
                  </Sentry.ErrorBoundary>
                </StaffShell>
              }>
                <Route index element={<Suspense fallback={null}><SalusDashboard /></Suspense>} />
                <Route path="editar-dados" element={<Suspense fallback={null}><SalusEditarDados /></Suspense>} />
                <Route path="dia/:dayNum" element={<Navigate to="/pulso" replace />} />
                <Route path="dia/:dayNum/bloco/:blockNum" element={<Suspense fallback={null}><SalusBlockContent /></Suspense>} />
                <Route path="admin/events" element={<Suspense fallback={null}><SalusEventsAdmin /></Suspense>} />
                <Route path="admin/events/:eventId" element={<Suspense fallback={null}><SalusEventDetail /></Suspense>} />
                <Route path="admin/events/:eventId/usuarios" element={<Suspense fallback={null}><SalusEventUsuarios /></Suspense>} />
              </Route>

              {/* Salus attendee onboarding — standalone, no session required */}
              <Route path="/pulso/acesso/:eventSlug" element={
                <Suspense fallback={null}><SalusEnrollment /></Suspense>
              } />

              {/* Salus login — standalone, no session required */}
              <Route path="/pulso/login" element={
                <Suspense fallback={null}><SalusLogin /></Suspense>
              } />

              {/* Maestro admin — standalone full-screen pages */}
              <Route path="/maestro/admin/code-display" element={
                <Suspense fallback={null}><MaestroCodeDisplay /></Suspense>
              } />

              {/* Maestro attendee onboarding — standalone, no session required */}
              <Route path="/maestro/acesso/:eventSlug" element={
                <Suspense fallback={null}><MaestroEnrollment /></Suspense>
              } />

              {/* Maestro login — standalone, no session required */}
              <Route path="/maestro/login" element={
                <Suspense fallback={null}><MaestroLogin /></Suspense>
              } />

              {/* Match — standalone product (root-level, like /core and /maestro) */}
              <Route path="/match" element={
                <StaffShell>
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense fallback={
                      <div className="min-h-screen flex items-center justify-center bg-background">
                        <div className="space-y-4 w-64">
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      </div>
                    }>
                      <MatchLayout />
                    </Suspense>
                  </Sentry.ErrorBoundary>
                </StaffShell>
              }>
                <Route index element={<Suspense fallback={null}><MatchDescobrir /></Suspense>} />
                <Route path="buscar" element={<Suspense fallback={null}><MatchBuscarPage /></Suspense>} />
                <Route path="empresa/:companyId" element={<Suspense fallback={null}><MatchEmpresaPage /></Suspense>} />
                <Route path="matches" element={<Suspense fallback={null}><MatchMatchesPage /></Suspense>} />
                <Route path="mensagens" element={<Suspense fallback={null}><MatchConversasPage /></Suspense>} />
                <Route path="mensagens/:threadId" element={<Suspense fallback={null}><MatchConversasPage /></Suspense>} />
                <Route path="indicacoes" element={<Suspense fallback={null}><MatchIndicacoesPage /></Suspense>} />
                <Route path="eventos" element={<Suspense fallback={null}><MatchEventosPage /></Suspense>} />
                <Route path="perfil" element={<Suspense fallback={null}><MatchPerfilPage /></Suspense>} />
                <Route path="perfil/editar" element={<Suspense fallback={null}><MatchEditarPerfilPage /></Suspense>} />
                <Route path="perfil/editar/:section" element={<Suspense fallback={null}><MatchEditarSecaoPage /></Suspense>} />
                <Route path="perfil/produtos" element={<Suspense fallback={null}><MatchProdutosPage /></Suspense>} />
                <Route path="perfil/produtos/:productId" element={<Suspense fallback={null}><MatchProdutoPage /></Suspense>} />
                <Route path="perfil/app" element={<Suspense fallback={null}><MatchNoCelularPage /></Suspense>} />
                <Route path="bem-vindo" element={<Suspense fallback={null}><MatchBemVindoPage /></Suspense>} />
                {/* Endereços antigos do Match web (e-mails, favoritos). */}
                <Route path="empresas" element={<Suspense fallback={null}><MatchEmpresasRedirect /></Suspense>} />
                <Route path="recomendacoes" element={<Navigate to="/match" replace />} />
                <Route path="admin" element={<Suspense fallback={null}><AdminMatchDashboard /></Suspense>} />
                <Route path="admin/membros" element={<Suspense fallback={null}><AdminMatchMembers /></Suspense>} />
                <Route path="admin/perfis" element={<Suspense fallback={null}><AdminMatchProfiles /></Suspense>} />
                <Route path="admin/eventos" element={<Suspense fallback={null}><AdminMatchEvents /></Suspense>} />
                <Route path="admin/notificacoes" element={<Suspense fallback={null}><AdminMatchNotifications /></Suspense>} />
                <Route path="admin/configuracoes" element={<Suspense fallback={null}><AdminMatchSettingsPage /></Suspense>} />
              </Route>

              {/* Academia do Gestor. O estado da trilha vive na URL (e não em
                  useState como em /vanguard/trilhas), pra o refresh não perder
                  a aula e a sidebar de módulos poder linkar direto. */}
              <Route path="/academia" element={
                <StaffShell>
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense fallback={
                      <div className="min-h-screen flex items-center justify-center bg-background">
                        <div className="space-y-4 w-64">
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      </div>
                    }>
                      <AcademiaLayout />
                    </Suspense>
                  </Sentry.ErrorBoundary>
                </StaffShell>
              }>
                {/* O Início é a porta do aluno. Ele é quem manda para as
                    boas-vindas quem ainda não as concluiu — o gate mora nele, e
                    não aqui nem no layout, para não trancar o suporte de quem
                    travou logo no começo. */}
                {/* A porta decide para onde mandar: o Início quando ele já
                    abriu, as Boas-vindas no primeiro dia — quando é a única
                    coisa aberta. */}
                <Route index element={<PortaDaAcademia />} />
                <Route path="inicio" element={<ExigeAba aba="inicio"><Suspense fallback={null}><AcademiaInicio /></Suspense></ExigeAba>} />
                {/* Boas-vindas nunca trava: é o começo de tudo. */}
                <Route path="boas-vindas" element={<Suspense fallback={null}><AcademiaBoasVindas /></Suspense>} />
                <Route path="diagnostico" element={<ExigeAba aba="diagnostico"><Suspense fallback={null}><AcademiaDiagnostico /></Suspense></ExigeAba>} />
                <Route path="trilha" element={<ExigeAba aba="trilha"><Suspense fallback={null}><AcademiaTrilha /></Suspense></ExigeAba>} />
                <Route path="trilha/:aulaId" element={<ExigeAba aba="trilha"><Suspense fallback={null}><AcademiaTrilha /></Suspense></ExigeAba>} />
                <Route path="reunioes" element={<ExigeAba aba="reunioes"><Suspense fallback={null}><AcademiaReunioes /></Suspense></ExigeAba>} />
                <Route path="suporte" element={<ExigeAba aba="suporte"><Suspense fallback={null}><AcademiaSuporte /></Suspense></ExigeAba>} />
                <Route path="entregaveis" element={<SomenteStaff><Suspense fallback={null}><AcademiaEntregaveis /></Suspense></SomenteStaff>} />
                <Route path="admin/conteudo" element={<Suspense fallback={null}><AcademiaAdminConteudo /></Suspense>} />
                <Route path="admin/jornada" element={<Suspense fallback={null}><AcademiaAdminJornada /></Suspense>} />
                <Route path="admin/alunos" element={<Suspense fallback={null}><AcademiaAdminAlunos /></Suspense>} />
                <Route path="admin/conversas" element={<Suspense fallback={null}><AcademiaAdminConversas /></Suspense>} />
                <Route path="admin/correcao" element={<Suspense fallback={null}><AcademiaAdminCorrecao /></Suspense>} />
                <Route path="admin/relatorios" element={<Suspense fallback={null}><AcademiaAdminRelatorios /></Suspense>} />
                <Route path="admin/agenda" element={<Suspense fallback={null}><AcademiaAdminAgenda /></Suspense>} />
                <Route path="admin/atas" element={<Suspense fallback={null}><AcademiaAdminAtas /></Suspense>} />
              </Route>

              <Route path="/talentos" element={
                <StaffShell>
                  <Sentry.ErrorBoundary fallback={<RouteErrorFallback />}>
                    <Suspense fallback={
                      <div className="min-h-screen flex items-center justify-center bg-background">
                        <div className="space-y-4 w-64">
                          <Skeleton className="h-8 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      </div>
                    }>
                      <TalentosLayout />
                    </Suspense>
                  </Sentry.ErrorBoundary>
                </StaffShell>
              }>
                <Route index element={<Suspense fallback={null}><TalentosVisaoGeral /></Suspense>} />
                <Route path="vagas" element={<Suspense fallback={null}><TalentosVagas /></Suspense>} />
                <Route path="vagas/:vagaId" element={<Suspense fallback={null}><TalentosVagaDetalhe /></Suspense>} />
                <Route path="candidatos" element={<Suspense fallback={null}><TalentosCandidatos /></Suspense>} />
                <Route path="candidatos/:candidatoId" element={<Suspense fallback={null}><TalentosCandidatoDetalhe /></Suspense>} />
                <Route path="garantia" element={<Suspense fallback={null}><TalentosGarantia /></Suspense>} />
                <Route path="consultoras" element={<Suspense fallback={null}><TalentosConsultoras /></Suspense>} />
                <Route path="indicadores" element={<Suspense fallback={null}><TalentosIndicadores /></Suspense>} />
                <Route path="roteiros" element={<Suspense fallback={null}><TalentosRoteiros /></Suspense>} />
                <Route path="metodo" element={<Suspense fallback={null}><TalentosMetodo /></Suspense>} />
                <Route path="parametros" element={<Suspense fallback={null}><TalentosParametros /></Suspense>} />
              </Route>

              {/* Event consultation scheduling — standalone, public */}
              <Route path="/evento/agendar" element={
                <Suspense fallback={null}><AgendarConsulta /></Suspense>
              } />
              <Route path="/evento/agenda" element={
                <Suspense fallback={null}><AgendaAdmin /></Suspense>
              } />

              {/* Legacy client redirects — preserve bookmarks for the old root-level URLs */}
              <Route path="/" element={<Navigate to="/vanguard" replace />} />
              <Route path="/onboarding" element={<Navigate to="/vanguard/onboarding" replace />} />
              <Route path="/onboarding/agendar" element={<Navigate to="/vanguard/onboarding/agendar" replace />} />
              <Route path="/diagnostico" element={<Navigate to="/vanguard/diagnostico" replace />} />
              <Route path="/diagnostico/:pilar" element={<LegacyVanguardRedirect prefix="" />} />
              <Route path="/diagnostico/:pilar/materiais" element={<LegacyVanguardRedirect prefix="" />} />
              <Route path="/diagnostico/:pilar/:bloco" element={<LegacyVanguardRedirect prefix="" />} />
              <Route path="/devolutiva" element={<Navigate to="/vanguard/devolutiva" replace />} />
              <Route path="/agendar-devolutiva" element={<Navigate to="/vanguard/agendar-devolutiva" replace />} />
              <Route path="/agendar-reuniao/:krNumber" element={<LegacyVanguardRedirect prefix="" />} />
              <Route path="/planejamento" element={<Navigate to="/vanguard/planejamento" replace />} />
              <Route path="/trilhas" element={<Navigate to="/vanguard/trilhas" replace />} />
              <Route path="/consultorias" element={<Navigate to="/vanguard/consultorias" replace />} />
              <Route path="/monitorias" element={<Navigate to="/vanguard/monitorias" replace />} />
              <Route path="/comunidade" element={<Navigate to="/vanguard/comunidade" replace />} />
              <Route path="/match-vanguard" element={<Navigate to="/match" replace />} />
              <Route path="/financeiro" element={<Navigate to="/vanguard/financeiro" replace />} />
              <Route path="/avaliacao" element={<Navigate to="/vanguard/avaliacao" replace />} />
              <Route path="/brand-audit" element={<Navigate to="/vanguard/brand-audit" replace />} />
              <Route path="/planejamento-marketing" element={<Navigate to="/vanguard/planejamento-marketing" replace />} />
              <Route path="/configuracoes" element={<Navigate to="/conta" replace />} />
              <Route path="/turing/:eventId" element={<LegacyVanguardRedirect prefix="" />} />
              <Route path="/google-callback" element={<GoogleCallback />} />
              <Route path="/maestro/metricas/callback" element={<Suspense fallback={null}><MaestroMetricasCallback /></Suspense>} />
              <Route path="*" element={<NotFound />} />
            </SentryRoutes>
              </Suspense>
            </BrowserRouter>
          </ClientProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </Sentry.ErrorBoundary>
);

export default App;
