import { useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Bell, Copy, MessageCircle, Smartphone, Store } from "lucide-react";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { SkeletonCards } from "@/components/shared/Skeletons";
import { MatchLogo } from "@/components/match/branding/MatchLogo";
import { SearchScreen } from "@/match-app/screens/SearchScreen";
import { CompanyScreen } from "@/match-app/screens/CompanyScreen";
import { MatchesScreen } from "@/match-app/screens/MatchesScreen";
import { ConversationsScreen } from "@/match-app/screens/ConversationsScreen";
import { ChatScreen } from "@/match-app/screens/ChatScreen";
import { EventsScreen } from "@/match-app/screens/EventsScreen";
import { OnboardingScreen } from "@/match-app/screens/OnboardingScreen";
import { EditProfileScreen, EditSectionScreen, ProfileScreen } from "@/match-app/screens/profile/ProfileScreens";
import { ProductEditorScreen, ProductsScreen } from "@/match-app/screens/profile/ProductsScreens";
import { ReferralsScreen } from "@/match-app/screens/profile/ExtraScreens";
import { EmptyState, PrimaryButton, ScreenHeader } from "@/match-app/components/ui";
import { useOpenChat } from "@/match-app/hooks/useMatchActions";
import { useMatchNav } from "@/match-app/lib/nav";

// Páginas do Match web montadas com as telas do PWA (src/match-app/screens):
// mesma cara e mesmas funções nos dois. No celular a tela ocupa tudo, como no
// app; no computador fica numa coluna central (cartão branco sobre o cinza,
// como o Instagram na web). As conversas, no computador, abrem lado a lado.

/** Coluna central do computador. No celular não acrescenta nada. */
export function MatchColumn({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full md:px-6 md:py-6">
      <div className="mx-auto w-full bg-white md:max-w-[680px] md:overflow-clip md:rounded-[24px] md:border md:border-[var(--match-border)] md:shadow-[0_1px_3px_rgba(16,24,40,0.05)] md:[--match-screen-min:calc(var(--match-main-h,100dvh)_-_3rem)]">
        {children}
      </div>
    </div>
  );
}

const inColumn = (node: ReactNode) => () => <MatchColumn>{node}</MatchColumn>;

export const MatchBuscarPage = inColumn(<SearchScreen />);
export const MatchEmpresaPage = inColumn(<CompanyScreen />);
export const MatchMatchesPage = inColumn(<MatchesScreen />);
export const MatchIndicacoesPage = inColumn(<ReferralsScreen />);
export const MatchEventosPage = inColumn(<EventsScreen />);
/**
 * Perfil. Cliente sempre tem perfil aqui (sem ele, o layout manda para o
 * cadastro guiado). A equipe não passa por esse cadastro — então pode chegar
 * sem empresa vinculada ou sem perfil, casos que o app nunca vê.
 */
export function MatchPerfilPage() {
  const { company } = useAuthContext();
  const { data: profile, isLoading } = useMyMatchProfile();
  const { paths } = useMatchNav();
  const navigate = useNavigate();
  return (
    <MatchColumn>
      {!company?.id ? (
        <EmptyState icon={<Store className="h-7 w-7" />} title="Nenhuma empresa vinculada">
          Sua conta ainda não está vinculada a uma empresa, então não há perfil no Match.
        </EmptyState>
      ) : isLoading ? (
        <SkeletonCards columns={1} className="p-6 [&>*]:h-72" label="Carregando perfil" />
      ) : !profile ? (
        <EmptyState
          icon={<Store className="h-7 w-7" />}
          title="Sua empresa ainda não tem perfil no Match"
          action={<PrimaryButton onClick={() => navigate(paths.boasVindas)}>Criar perfil</PrimaryButton>}
        >
          Em poucos passos ela aparece para as outras empresas.
        </EmptyState>
      ) : (
        <ProfileScreen />
      )}
    </MatchColumn>
  );
}
export const MatchEditarPerfilPage = inColumn(<EditProfileScreen />);
export const MatchEditarSecaoPage = inColumn(<EditSectionScreen />);
export const MatchProdutosPage = inColumn(<ProductsScreen />);
export const MatchProdutoPage = inColumn(<ProductEditorScreen />);
export const MatchBemVindoPage = inColumn(<OnboardingScreen />);

/**
 * Conversas. Celular: a lista, ou a conversa em tela cheia (como no app).
 * Computador: lista à esquerda e conversa à direita, estilo WhatsApp Web.
 *
 * Links antigos do Match web: `?t=<conversa>` e `?with=<empresa>` (abre ou cria
 * a conversa com quem já tem match mútuo).
 */
export function MatchConversasPage() {
  const { threadId } = useParams<{ threadId?: string }>();
  const [params] = useSearchParams();
  const isMobile = useIsMobile();
  const { paths } = useMatchNav();

  const legacyThread = params.get("t");
  const legacyWith = params.get("with");
  if (!threadId && legacyThread) return <Navigate to={paths.conversa(legacyThread)} replace />;
  if (!threadId && legacyWith) return <AbrirConversaCom companyId={legacyWith} />;

  if (isMobile) {
    return threadId ? <ChatScreen key={threadId} /> : <ConversationsScreen />;
  }

  return (
    <div className="flex h-full min-h-0 md:p-6">
      <div className="flex min-h-0 w-full overflow-hidden bg-white md:rounded-[24px] md:border md:border-[var(--match-border)] md:shadow-[0_1px_3px_rgba(16,24,40,0.05)]">
        <div className="w-[340px] shrink-0 overflow-y-auto border-r border-[var(--match-border)] [--match-screen-min:0px] lg:w-[380px]">
          <ConversationsScreen activeThreadId={threadId} />
        </div>
        <div className="min-w-0 flex-1 [--match-screen-full:100%]">
          {threadId ? (
            <ChatScreen key={threadId} variant="embedded" />
          ) : (
            <div className="flex h-full items-center justify-center bg-[#eef1f5]">
              <EmptyState icon={<MessageCircle className="h-7 w-7" />} title="Escolha uma conversa">
                As conversas aparecem aqui depois de um match mútuo.
              </EmptyState>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** `?with=<empresa>`: abre (ou cria) a conversa e troca a URL pela dela. */
function AbrirConversaCom({ companyId }: { companyId: string }) {
  const { openChat } = useOpenChat();
  const { paths } = useMatchNav();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    openChat(companyId, { replace: true }).catch(() => {
      setFailed(true);
      toast.error("Não foi possível abrir a conversa. Vocês precisam ter um match mútuo.");
    });
  }, [companyId, openChat]);
  return failed ? <Navigate to={paths.conversas} replace /> : null;
}

/** Endereços antigos: /match/empresas(?q=) → busca, ou o Descobrir sem termo. */
export function MatchEmpresasRedirect() {
  const { search } = useLocation();
  const { paths } = useMatchNav();
  const q = new URLSearchParams(search).get("q");
  return <Navigate to={q ? `${paths.buscar}?q=${encodeURIComponent(q)}` : paths.descobrir} replace />;
}

/**
 * "Match no celular": push e instalação são do app (/m). O site explica como
 * instalar e leva até ele.
 */
export function MatchNoCelularPage() {
  const { paths } = useMatchNav();
  const appUrl = `${window.location.origin}/m`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      toast.success("Link copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };
  return (
    <MatchColumn>
      <div className="min-h-[var(--match-screen-min,100dvh)] bg-white pb-10">
        <ScreenHeader back={paths.perfil} title="Match no celular" />
        <div className="px-6 pt-8 text-center">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-[22px] bg-[var(--match-navy)] shadow-lg">
            <MatchLogo variant="icon" size={44} />
          </div>
          <h2 className="text-xl font-bold text-[var(--match-grey-shadow)]">Leve o Match no bolso</h2>
          <p className="mx-auto mt-2 max-w-sm text-[15px] text-[var(--match-grey-medium)]">
            Instale o app do Match no celular e receba um aviso na hora quando alguém der match ou mandar mensagem.
          </p>
        </div>

        <ol className="mx-6 mt-8 space-y-4">
          {[
            { icon: <Smartphone className="h-5 w-5" />, text: <>No celular, abra <strong>{appUrl.replace(/^https?:\/\//, "")}</strong></> },
            { icon: <span className="text-sm font-bold">@</span>, text: <>Entre com o mesmo e-mail e senha daqui</> },
            {
              icon: <Bell className="h-5 w-5" />,
              text: (
                <>
                  Toque em <strong>Instalar</strong> (Android) ou em <strong>Compartilhar → Adicionar à Tela de Início</strong> (iPhone) e ative as notificações no Perfil
                </>
              ),
            },
          ].map((step, i) => (
            <li key={i} className="flex items-start gap-3 rounded-2xl border border-[var(--match-border)] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--match-accent-soft)] text-[var(--match-navy)]">
                {step.icon}
              </span>
              <span className="pt-1.5 text-[15px] text-[var(--match-grey-shadow)]">{step.text}</span>
            </li>
          ))}
        </ol>

        <div className="mx-6 mt-6">
          <PrimaryButton variant="outline" onClick={copiar}>
            <Copy className="h-4 w-4" /> Copiar o link do app
          </PrimaryButton>
        </div>
      </div>
    </MatchColumn>
  );
}
