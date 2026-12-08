import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { useLocation } from "react-router-dom";

const routeTitles: Record<string, string> = {
  "/vanguard": "Dashboard",
  "/vanguard/empresas": "Gestão de Empresas",
  "/vanguard/usuarios": "Gestão de Usuários",
  "/vanguard/diagnosticos": "Questionários",
  "/vanguard/respostas": "Respostas do Diagnóstico",
  "/vanguard/mapa-aceleracao": "Mapa de Aceleração de Receita",
};

export function AdminHeader() {
  const location = useLocation();
  const title = routeTitles[location.pathname] || "Admin";

  return (
    <header className="h-14 border-b border-border flex items-center px-4 gap-4 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-6" />
      <h1 className="font-semibold">{title}</h1>
    </header>
  );
}
