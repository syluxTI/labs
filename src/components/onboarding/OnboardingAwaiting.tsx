import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  Clock,
  ArrowRight
} from "lucide-react";

export function OnboardingAwaiting() {
  const { setOnboardingStatus } = useClient();

  const handleSimulateComplete = () => {
    setOnboardingStatus("completed");
  };

  return (
    <div className="max-w-xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-secondary mb-4">
          <Clock className="w-6 h-6 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-2">Aguardando Confirmação</h1>
        <p className="text-muted-foreground">
          O consultor está validando sua participação na call.
        </p>
      </div>

      {/* Status Card */}
      <Card>
        <CardContent className="py-6 text-center">
          <p className="text-sm text-muted-foreground mb-4">
            Em breve você receberá a confirmação e poderá avançar para o Diagnóstico 360º.
          </p>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary text-xs text-muted-foreground">
            <span className="w-2 h-2 rounded-full bg-status-pending animate-pulse" />
            Aguardando...
          </div>
        </CardContent>
      </Card>

      {/* Dev: Simulate */}
      <div className="flex justify-center pt-2">
        <Button size="sm" onClick={handleSimulateComplete}>
          Simular Confirmação
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
