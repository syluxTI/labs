import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Users } from "lucide-react";
import { CoreCarteirasView } from "@/components/core/CoreCarteirasView";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";

/**
 * Visão de equipe interna do CORE (admin) — espelho do `/admin/carteiras` do
 * Vanguard. Lista consultores e CS em cards; clicar abre a carteira de empresas
 * sob responsabilidade daquele staff, com busca por empresa e atalho de perfil.
 */
export default function CoreEquipe() {
  return (
    <div className="space-y-6 animate-fade-in">
      <CorePageHeader
        eyebrow="Gestão"
        eyebrowIcon={Users}
        title="Equipe"
        description="Consultores e CS do CORE e as empresas sob responsabilidade de cada um."
      />

      <Tabs defaultValue="consultores">
        <TabsList>
          <TabsTrigger value="consultores">Consultores</TabsTrigger>
          <TabsTrigger value="cs">Customer Success</TabsTrigger>
        </TabsList>

        <TabsContent value="consultores" className="mt-4">
          <CoreCarteirasView role="consultant" />
        </TabsContent>

        <TabsContent value="cs" className="mt-4">
          <CoreCarteirasView role="cs" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
