import { Link, useLocation, useNavigate } from "react-router-dom";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Building,
  Building2,
  Calendar,
  CalendarDays,
  CheckSquare,
  Settings,
  LogOut,
  BarChart3,
  MessageSquare,
  MessageSquareHeart,
  ClipboardList,
  LayoutGrid,
  GraduationCap,
  BookOpen,
  Radio,
  Bell,
  ChevronLeft,
} from "lucide-react";
import { useCsNotifications } from "@/hooks/useCsNotifications";
import { useAuthContext } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useKrPendingValidations } from "@/hooks/useKrPendingValidations";
import { toast } from "sonner";
import { safeSignOut } from "@/lib/safeSignOut";

const menuItems = [
  {
    title: "Dashboard",
    url: "/vanguard",
    icon: LayoutDashboard,
  },
  {
    title: "Inbox",
    url: "/vanguard/inbox",
    icon: MessageSquare,
    showBadge: true,
  },
  {
    // BRL-349: CS e consultor veem as notificações das empresas que acompanham.
    title: "Notificações",
    url: "/vanguard/notificacoes",
    icon: Bell,
    showNotifBadge: true,
  },
  {
    title: "Carteira",
    url: "/vanguard/carteira",
    icon: Building2,
  },
  {
    title: "Empresas",
    url: "/vanguard/empresas",
    icon: Building,
    showValidationsBadge: true,
  },
  {
    title: "Pipeline",
    url: "/vanguard/pipeline",
    icon: LayoutGrid,
  },
  {
    title: "Agenda",
    csTitle: "Agenda consultores",
    url: "/vanguard/agenda",
    icon: Calendar,
  },
  {
    title: "Tarefas",
    url: "/vanguard/tarefas",
    icon: CheckSquare,
    showTasksBadge: true,
  },
  {
    title: "Métricas",
    url: "/vanguard/metricas",
    icon: BarChart3,
  },
  {
    title: "Respostas",
    url: "/vanguard/respostas",
    icon: ClipboardList,
  },
  {
    title: "NPS",
    url: "/vanguard/nps",
    icon: MessageSquareHeart,
  },
  {
    title: "Monitorias",
    url: "/vanguard/monitorias",
    icon: GraduationCap,
    csOnly: true,
  },
  {
    title: "Cronograma",
    url: "/vanguard/cronograma",
    icon: CalendarDays,
  },
  {
    title: "Trilhas",
    url: "/vanguard/trilhas",
    icon: BookOpen,
  },
];

export function ConsultorSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, user, role } = useAuthContext();

  // Mensagens de cliente não lidas — de qualquer empresa: o chat do Vanguard
  // é da equipe, não só da carteira de quem está logado.
  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['unread-messages-count', user?.id],
    queryFn: async () => {
      if (!user?.id) return 0;
      const { count } = await supabase
        .from('chat_messages')
        .select('*', { count: 'exact', head: true })
        .eq('product', 'vanguard')
        .eq('sender_type', 'client')
        .eq('is_read', false);
      return count || 0;
    },
    enabled: !!user?.id,
    refetchInterval: 30000,
  });

  // Contar tarefas pendentes do usuário logado
  const { data: pendingTasksCount = 0 } = useQuery({
    queryKey: ['consultor-pending-tasks-count', user?.id],
    queryFn: async () => {
      if (!user?.id) return 0;
      const { count } = await supabase
        .from('company_tasks')
        .select('*', { count: 'exact', head: true })
        .eq('assigned_to', user.id)
        .neq('status', 'completed');
      return count || 0;
    },
    enabled: !!user?.id,
    refetchInterval: 30000,
  });

  // Evidências de KR aguardando validação na carteira do consultor
  const { data: pendingValidations } = useKrPendingValidations();
  const validationsCount = pendingValidations?.total ?? 0;

  // BRL-349: notificações do CS não lidas (badge do menu).
  const { unreadCount: notifUnread } = useCsNotifications();

  // Active Turing event routed to this consultor
  const { data: turingEventId } = useQuery({
    queryKey: ["consultor-turing-active", user?.id],
    queryFn: async (): Promise<string | null> => {
      if (!user?.id) return null;
      const client = supabase as any;
      const { data } = await client
        .from("turing_participants")
        .select("event_id, turing_events!inner(status)")
        .eq("routed_human_user_id", user.id)
        .eq("mode", "human")
        .eq("turing_events.status", "open")
        .limit(1)
        .maybeSingle();
      return data?.event_id ?? null;
    },
    enabled: !!user?.id,
    refetchInterval: 30000,
  });

  const handleLogout = async () => {
    await safeSignOut();
    toast.success("Logout realizado com sucesso");
    navigate("/login");
  };

  return (
    <Sidebar className="border-r border-border">
      <SidebarHeader className="p-4 border-b border-border">
        <div className="flex items-center gap-3">
          <img 
            src={brlLabsLogo} 
            alt="BRL Labs" 
            className="h-7 md:h-8 w-auto max-w-[140px] object-contain"
          />
          <div>
            <h2 className="font-semibold text-sm">Portal do Consultor</h2>
            <p className="text-xs text-muted-foreground">BRL Labs</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems
                .filter((item) => !(item as any).csOnly || role === "cs")
                .filter((item) => !(item as any).consultantOnly || role === "consultant")
                .map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === item.url}
                  >
                    <Link to={item.url} className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <item.icon className="h-4 w-4" />
                        <span>{role === "cs" && (item as any).csTitle ? (item as any).csTitle : item.title}</span>
                      </div>
                      {item.showBadge && unreadCount > 0 && (
                        <Badge className="h-5 min-w-5 flex items-center justify-center text-xs text-white" style={{ backgroundColor: '#93000E' }}>
                          {unreadCount}
                        </Badge>
                      )}
                      {(item as any).showTasksBadge && pendingTasksCount > 0 && (
                        <Badge className="h-5 min-w-5 flex items-center justify-center text-xs text-white" style={{ backgroundColor: '#93000E' }}>
                          {pendingTasksCount}
                        </Badge>
                      )}
                      {(item as any).showNotifBadge && notifUnread > 0 && (
                        <Badge className="h-5 min-w-5 flex items-center justify-center text-xs text-white" style={{ backgroundColor: '#93000E' }}>
                          {notifUnread}
                        </Badge>
                      )}
                      {(item as any).showValidationsBadge && validationsCount > 0 && (
                        <Badge
                          className="h-5 min-w-5 flex items-center justify-center text-xs text-white"
                          style={{ backgroundColor: '#D97706' }}
                          title="Evidências de KR aguardando sua validação"
                        >
                          {validationsCount}
                        </Badge>
                      )}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {turingEventId && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname.startsWith("/vanguard/turing")}
                  >
                    <Link to={`/vanguard/turing/${turingEventId}`} className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <Radio className="h-4 w-4" />
                        <span>Evento ao vivo</span>
                      </div>
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                      </span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 border-t border-border space-y-2">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={() => navigate("/produtos")}
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Trocar Produto</span>
        </Button>

        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9 shrink-0">
            <AvatarImage src={profile?.avatar_url} />
            <AvatarFallback>
              {(profile?.full_name || profile?.email || 'C').substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">
              {profile?.full_name || 'Consultor'}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {profile?.email}
            </p>
          </div>
          <Button variant="ghost" size="icon" className="shrink-0" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2" asChild>
          {/* Configurações migrou para o BRL Hub. */}
          <Link to="/hub#configuracoes">
            <Settings className="h-4 w-4" />
            Configurações
          </Link>
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
