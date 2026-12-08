import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FolderDown,
  FolderTree,
  GraduationCap,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import academiaLogo from "@/assets/academia/academia-horizontal.png";
import academiaLogoBranca from "@/assets/academia/academia-horizontal-branca.png";
import { safeSignOut } from "@/lib/safeSignOut";
import { useMinhaJornada } from "@/hooks/academia/useAcademiaJornada";
import { abaLiberada, oQueFalta, type AbaId } from "@/lib/academia/abas-da-jornada";

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Item visível mas desabilitado — feature de um bloco posterior. */
  comingSoon?: boolean;
  /**
   * A aba da jornada correspondente. Quem decide se está aberta é o servidor
   * (`academia.minha_jornada()`) — aqui só se lê a resposta.
   */
  aba?: AbaId;
  somenteStaff?: boolean;
}

// A ORDEM AQUI É A ORDEM DA JORNADA, e é ela que o aluno lê de cima para baixo
// como o caminho a percorrer. Boas-vindas primeiro porque, no primeiro dia, é a
// única coisa aberta.
const ALUNO_ITEMS: NavItem[] = [
  { label: "Boas-vindas", to: "/academia/boas-vindas", icon: Sparkles, aba: "boas_vindas" },
  { label: "Início", to: "/academia/inicio", icon: Home, aba: "inicio" },
  { label: "Diagnóstico", to: "/academia/diagnostico", icon: ClipboardList, aba: "diagnostico" },
  { label: "Reuniões", to: "/academia/reunioes", icon: CalendarClock, aba: "reunioes" },
  { label: "Trilha", to: "/academia/trilha", icon: GraduationCap, aba: "trilha" },
  { label: "Entregáveis", to: "/academia/entregaveis", icon: FolderDown, somenteStaff: true },
  // O canal de ajuda abre com a matrícula, e não com a trilha: quem empaca nos
  // vídeos ou no diagnóstico é justamente quem precisa avisar. A conversa vai
  // para o CS designado do aluno (migração 20260914120000).
  { label: "Fale com a equipe", to: "/academia/suporte", icon: MessageSquare, aba: "suporte" },
];

const STAFF_ITEMS: NavItem[] = [
  { label: "Alunos", to: "/academia/admin/alunos", icon: Users },
  { label: "Agenda", to: "/academia/admin/agenda", icon: CalendarDays },
  { label: "Jornada", to: "/academia/admin/jornada", icon: Sparkles },
  { label: "Conteúdo", to: "/academia/admin/conteudo", icon: FolderTree },
  { label: "Conversas", to: "/academia/admin/conversas", icon: MessageSquare },
  { label: "Correção", to: "/academia/admin/correcao", icon: ClipboardCheck },
  { label: "Relatórios", to: "/academia/admin/relatorios", icon: FileText },
  { label: "Atas", to: "/academia/admin/atas", icon: FileText },
];

interface AcademiaSidebarProps {
  /** Fecha o Sheet no mobile depois de navegar. */
  onNavigate?: () => void;
  /**
   * Recolhe a barra. Só a instância FIXA recebe — na gaveta do celular
   * esconder não quer dizer nada, o Sheet já fecha sozinho e tem o X dele.
   */
  onEsconder?: () => void;
}

export function AcademiaSidebar({ onNavigate, onEsconder }: AcademiaSidebarProps) {
  const { isStaff } = useAuthContext();
  const { data: jornada } = useMinhaJornada();
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (to: string) => location.pathname.startsWith(to);

  const handleSignOut = async () => {
    await safeSignOut();
    navigate("/login");
  };

  const renderItem = (item: NavItem) => {
    // ENQUANTO A JORNADA NÃO CHEGOU, NÃO SE DECIDE NADA. Tratar "carregando"
    // como travado faria o menu inteiro piscar trancado a cada abertura — e
    // menu trancado piscando lê como perda de acesso, não como carregamento.
    // Staff não percorre a jornada (não tem matrícula) e enxerga tudo.
    const decidindo = !isStaff && !jornada;
    const travadoPelaJornada =
      !isStaff && !!jornada && !!item.aba && !abaLiberada(jornada, item.aba);

    // `decidindo` NÃO desenha cadeado: durante o carregamento o item vira um
    // link comum. Se a aba estiver de fato travada, o guarda da rota segura —
    // e um cadeado que aparece e some a cada carregamento lê como perda de
    // acesso, não como espera.
    if (!decidindo && (item.comingSoon || travadoPelaJornada)) {
      return (
        <div
          key={item.to}
          className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground/60"
          title={
            item.comingSoon
              ? "Disponível em breve"
              : (item.aba && oQueFalta(jornada, item.aba)) || undefined
          }
        >
          <item.icon className="h-4 w-4 shrink-0" />
          <span className="flex-1">{item.label}</span>
          <Lock className="h-3.5 w-3.5 shrink-0" />
        </div>
      );
    }

    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={onNavigate}
        className={cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
          isActive(item.to)
            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
        )}
      >
        <item.icon className="h-4 w-4 shrink-0" />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    // `h-full` funciona porque o shell (AcademiaLayout) tem altura fixa de
    // viewport. É o que mantém "Trocar produto" e "Sair" sempre na tela: a
    // lista do meio rola dentro do seu espaço e o rodapé não sai do lugar.
    <nav className="flex h-full w-64 flex-col border-r border-sidebar-border bg-sidebar-background">
      {/* Duas imagens em vez de uma: o fundo da sidebar vai de 98% de
          luminosidade no claro para 5% no escuro, e o verde da marca
          desapareceria no segundo. Trocar por CSS evita depender do estado de
          tema em JS, que aqui não existe. */}
      <div className="flex items-center gap-2 border-b border-sidebar-border px-4 py-4">
        <img
          src={academiaLogo}
          alt="Academia Empresarial do Gestor"
          className="h-10 w-auto object-contain dark:hidden"
        />
        <img
          src={academiaLogoBranca}
          alt="Academia Empresarial do Gestor"
          className="hidden h-10 w-auto object-contain dark:block"
        />

        {/* Junto da marca, e não no rodapé com "Sair": esconder a barra é uma
            ação sobre a PRÓPRIA barra, e o topo é onde se procura o controle de
            um painel. `ml-auto` empurra para a borda, do lado por onde ela sai. */}
        {onEsconder && (
          <button
            type="button"
            onClick={onEsconder}
            aria-label="Esconder a navegação"
            title="Esconder a navegação"
            className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-3">
        {ALUNO_ITEMS.filter((item) => isStaff || !item.somenteStaff).map(renderItem)}

        {isStaff && (
          <>
            <div className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/60">
              Administração
            </div>
            {STAFF_ITEMS.map(renderItem)}
          </>
        )}
      </div>

      <div className="space-y-1 border-t border-sidebar-border p-3">
        <Link
          to="/produtos"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
        >
          <LayoutGrid className="h-4 w-4 shrink-0" />
          <span>Trocar produto</span>
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Sair</span>
        </button>
      </div>
    </nav>
  );
}
