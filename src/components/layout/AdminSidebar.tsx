import {
  Briefcase,
  Building2,
  FileText,
  BarChart3,
  LogOut,
  ChevronLeft,
  LayoutGrid,
  MessageSquareHeart,
  Calendar,
  BookOpen,
  Gauge,
} from "lucide-react";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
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
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { useAuthContext } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { safeSignOut } from "@/lib/safeSignOut";

const menuGroups = [
  {
    group: "Gestão",
    items: [
      { title: "Dashboard", url: "/vanguard", icon: BarChart3 },
      { title: "Pipeline", url: "/vanguard/pipeline", icon: LayoutGrid },
      { title: "Carteiras", url: "/vanguard/carteiras", icon: Briefcase },
      { title: "Empresas", url: "/vanguard/empresas", icon: Building2 },
      { title: "NPS", url: "/vanguard/nps", icon: MessageSquareHeart },
      { title: "Agenda", url: "/vanguard/agenda", icon: Calendar },
    ]
  },
  {
    group: "Insight 360°",
    items: [
      { title: "Questionários", url: "/vanguard/diagnosticos", icon: FileText },
      { title: "Respostas", url: "/vanguard/respostas", icon: FileText },
    ]
  },
  {
    group: "Leads",
    items: [
      { title: "Mapa de Aceleração", url: "/vanguard/mapa-aceleracao", icon: Gauge },
    ]
  },
  {
    group: "Aprendizado",
    items: [
      { title: "Trilhas", url: "/vanguard/trilhas", icon: BookOpen },
    ]
  },
  // Configurações migrou para o BRL Hub (/hub#configuracoes) — a rota
  // /vanguard/configuracoes redireciona para lá.
];

export function AdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuthContext();

  const handleLogout = async () => {
    await safeSignOut();
    toast.success("Logout realizado com sucesso");
    navigate("/login");
  };

  const handleBackToClient = () => {
    navigate("/produtos");
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-border">
      <SidebarHeader className="p-4 border-b border-border">
        <div className="flex items-center gap-3">
          {collapsed ? (
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">B</span>
            </div>
          ) : (
            <img 
              src={brlLabsLogo} 
              alt="BRL Labs" 
              className="h-7 w-auto max-w-[120px] object-contain"
            />
          )}
          {!collapsed && (
            <div>
              <h2 className="font-semibold text-sm">Admin</h2>
              <p className="text-xs text-muted-foreground">Painel de Gestão</p>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="p-2">
        {menuGroups.map((group) => (
          <SidebarGroup key={group.group}>
            {!collapsed && (
              <SidebarGroupLabel className="text-xs text-muted-foreground uppercase tracking-wider px-2 mb-1">
                {group.group}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const isActive = item.url === "/vanguard"
                    ? location.pathname === "/vanguard"
                    : location.pathname.startsWith(item.url);
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton asChild isActive={isActive}>
                        <Link to={item.url} className="flex items-center justify-between w-full">
                          <div className="flex items-center gap-2">
                            <item.icon className={cn("h-4 w-4", isActive ? "text-[#93000E]" : "text-black dark:text-white")} />
                            {!collapsed && <span>{item.title}</span>}
                          </div>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-4 border-t border-border space-y-2">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={handleBackToClient}
        >
          <ChevronLeft className="w-4 h-4" />
          {!collapsed && <span>Trocar Produto</span>}
        </Button>

        <div className="flex items-center gap-3 px-2">
          <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
            <span className="text-xs font-medium">
              {profile?.full_name?.charAt(0) || "U"}
            </span>
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {profile?.full_name || "Usuário"}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {profile?.email}
              </p>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={handleLogout}
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
