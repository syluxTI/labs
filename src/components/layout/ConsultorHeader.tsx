import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Bell, ArrowLeft } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCsNotifications } from "@/hooks/useCsNotifications";

export function ConsultorHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, isStaff } = useAuthContext();
  // Mesma contagem do badge de "Notificações" na sidebar (mesma query).
  const { unreadCount: notifUnread } = useCsNotifications();

  const showBackButton = location.pathname !== '/vanguard';

  return (
    <header className="flex h-14 items-center gap-4 border-b border-border bg-background px-4">
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-6" />
      
      {showBackButton && (
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => navigate(-1)}
          className="gap-1"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>
      )}

      <div className="flex-1" />

      <div className="flex items-center gap-2">
        {/* Link para admin se tiver permissão */}
        {(isAdmin || isStaff) && (
          <Button variant="outline" size="sm" onClick={() => navigate('/vanguard')}>
            Painel Admin
          </Button>
        )}
        
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          onClick={() => navigate("/vanguard/notificacoes")}
          aria-label={
            notifUnread > 0 ? `Notificações: ${notifUnread} novas` : "Notificações"
          }
          title="Notificações"
        >
          <Bell className="h-4 w-4" />
          {notifUnread > 0 && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none text-white"
              style={{ backgroundColor: "#93000E" }}
            >
              {notifUnread > 99 ? "99+" : notifUnread}
            </span>
          )}
        </Button>
      </div>
    </header>
  );
}
