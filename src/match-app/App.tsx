import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { AppShell } from "./components/AppShell";
import { SplashScreen } from "./components/SplashScreen";
import { SectorsPrompt } from "./components/SectorsPrompt";
import { useMatchGate } from "./hooks/useMatchGate";
import { ForgotPasswordScreen, LoginScreen, NoAccessScreen, NoCompanyScreen } from "./screens/AuthScreens";
import { DiscoverScreen } from "./screens/DiscoverScreen";
import { CompanyScreen } from "./screens/CompanyScreen";
import { SearchScreen } from "./screens/SearchScreen";
import { MatchesScreen } from "./screens/MatchesScreen";
import { ConversationsScreen } from "./screens/ConversationsScreen";
import { ChatScreen } from "./screens/ChatScreen";
import { EventsScreen } from "./screens/EventsScreen";
import { OnboardingScreen } from "./screens/OnboardingScreen";
import { EditProfileScreen, EditSectionScreen, ProfileScreen } from "./screens/profile/ProfileScreens";
import { ProductEditorScreen, ProductsScreen } from "./screens/profile/ProductsScreens";
import { InstallScreen, NotificationsScreen, ReferralsScreen } from "./screens/profile/ExtraScreens";
import { InstalarScreen, SoComLogin } from "./screens/InstalarScreen";
import { destinoDaQuery } from "./lib/voltar";

// Rotas do PWA (basename /m). Tudo exceto login/recuperação passa pela porta
// de entrada (useMatchGate): login → acesso ao Match → perfil criado.

function Gate() {
  const { status } = useMatchGate();
  const location = useLocation();

  if (status === "loading") return <SplashScreen />;
  if (status === "signed-out") {
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  }
  if (status === "no-access") return <NoAccessScreen />;
  if (status === "no-company") return <NoCompanyScreen />;
  if (status === "needs-profile" && location.pathname !== "/bem-vindo") {
    return <Navigate to="/bem-vindo" replace />;
  }
  return (
    <>
      <Outlet />
      {/* Perfis de antes dos setores: pede setor e interesses uma vez. */}
      <SectorsPrompt />
    </>
  );
}

/** Login só para quem não está logado; quem já está vai direto para o app. */
function PublicOnly({ children }: { children: JSX.Element }) {
  const { isAuthenticated, isLoading } = useAuthContext();
  const location = useLocation();
  if (isLoading && !isAuthenticated) return children;
  if (isAuthenticated) {
    const from =
      (location.state as { from?: string } | null)?.from ?? destinoDaQuery(location.search) ?? "/descobrir";
    return <Navigate to={from} replace />;
  }
  return children;
}

export function MatchApp() {
  return (
    <Routes>
      <Route path="/entrar" element={<PublicOnly><LoginScreen /></PublicOnly>} />
      <Route path="/esqueci-senha" element={<ForgotPasswordScreen />} />
      {/* Destino do QR code de instalação: só exige login (fora da porta de entrada). */}
      <Route path="/instalar" element={<SoComLogin><InstalarScreen /></SoComLogin>} />

      <Route element={<Gate />}>
        <Route path="/bem-vindo" element={<OnboardingScreen />} />

        <Route element={<AppShell />}>
          <Route path="/descobrir" element={<DiscoverScreen />} />
          <Route path="/matches" element={<MatchesScreen />} />
          <Route path="/conversas" element={<ConversationsScreen />} />
          <Route path="/eventos" element={<EventsScreen />} />
          <Route path="/perfil" element={<ProfileScreen />} />
        </Route>

        <Route path="/conversas/:threadId" element={<ChatScreen />} />
        <Route path="/empresa/:companyId" element={<CompanyScreen />} />
        <Route path="/buscar" element={<SearchScreen />} />
        <Route path="/perfil/editar" element={<EditProfileScreen />} />
        <Route path="/perfil/editar/:section" element={<EditSectionScreen />} />
        <Route path="/perfil/produtos" element={<ProductsScreen />} />
        <Route path="/perfil/produtos/:productId" element={<ProductEditorScreen />} />
        <Route path="/perfil/indicacoes" element={<ReferralsScreen />} />
        <Route path="/perfil/notificacoes" element={<NotificationsScreen />} />
        <Route path="/perfil/instalar" element={<InstallScreen />} />
      </Route>

      <Route path="*" element={<Navigate to="/descobrir" replace />} />
    </Routes>
  );
}
