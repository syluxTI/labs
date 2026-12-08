import { LayoutDashboard, Radar, Brain, Hexagon } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthContext } from "@/contexts/AuthContext";
import { GeralSubTab } from "./visao-geral/GeralSubTab";
import { VanguardSubTab } from "./visao-geral/VanguardSubTab";
import { MaestroSubTab } from "./visao-geral/MaestroSubTab";
import { CoreSubTab } from "./visao-geral/CoreSubTab";

export function VisaoGeralTab() {
  const { profile } = useAuthContext();
  const today = new Date();
  const greetingDate = today.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "short",
  });

  return (
    <div className="space-y-4">
      {/* Header (regra de 5 segundos) */}
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <LayoutDashboard className="h-4 w-4 text-primary" />
          <h2 className="text-[14px] font-medium text-foreground">Dashboard</h2>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {profile?.full_name?.split(" ")[0] || "Admin"} · {greetingDate}
        </p>
      </div>

      {/* Sub-tabs por produto */}
      <Tabs defaultValue="geral" className="w-full">
        {/* h-auto: a base do TabsList fixa h-10; no grid 2×2 do mobile a
            segunda linha vazaria por baixo do conteúdo seguinte. */}
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-card p-1 sm:h-10 sm:inline-flex sm:w-auto sm:grid-cols-none">
          <TabsTrigger
            value="geral"
            className="gap-1.5 text-[12px] data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Geral
          </TabsTrigger>
          <TabsTrigger
            value="vanguard"
            className="gap-1.5 text-[12px] data-[state=active]:bg-[#93000E] data-[state=active]:text-white"
          >
            <Radar className="h-3.5 w-3.5" />
            Vanguard
          </TabsTrigger>
          <TabsTrigger
            value="maestro"
            className="gap-1.5 text-[12px] data-[state=active]:bg-[#E63534] data-[state=active]:text-white"
          >
            <Brain className="h-3.5 w-3.5" />
            Maestro IA
          </TabsTrigger>
          <TabsTrigger
            value="core"
            className="gap-1.5 text-[12px] data-[state=active]:bg-[#E6BE29] data-[state=active]:text-[#1A1A1A]"
          >
            <Hexagon className="h-3.5 w-3.5" />
            Core
          </TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="mt-4 focus-visible:outline-none">
          <GeralSubTab />
        </TabsContent>
        <TabsContent value="vanguard" className="mt-4 focus-visible:outline-none">
          <VanguardSubTab />
        </TabsContent>
        <TabsContent value="maestro" className="mt-4 focus-visible:outline-none">
          <MaestroSubTab />
        </TabsContent>
        <TabsContent value="core" className="mt-4 focus-visible:outline-none">
          <CoreSubTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
