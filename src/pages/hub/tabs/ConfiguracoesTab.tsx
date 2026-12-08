import { Settings } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { SistemaSettings } from "./configuracoes/SistemaSettings";
import { PerfilSettings } from "./configuracoes/PerfilSettings";

/**
 * Aba Configurações do Hub (migrada do Vanguard — /vanguard/configuracoes
 * agora redireciona para cá). Conteúdo role-aware, com paridade ao que cada
 * papel via no Vanguard:
 *  - admin/director → configurações de sistema (visibilidade de produtos etc.)
 *  - consultant/cs  → perfil pessoal (foto, bio, Google Calendar, especialidades)
 */
export function ConfiguracoesTab() {
  const { role } = useAuthContext();
  const isAdmin = role === "admin" || role === "director";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Settings className="h-4 w-4 text-primary" />
        <h2 className="text-[14px] font-medium text-foreground">Configurações</h2>
        <span className="text-[11px] text-muted-foreground">
          {isAdmin ? "Configurações do sistema" : "Gerencie seu perfil e preferências"}
        </span>
      </div>

      {isAdmin ? <SistemaSettings /> : <PerfilSettings />}
    </div>
  );
}
