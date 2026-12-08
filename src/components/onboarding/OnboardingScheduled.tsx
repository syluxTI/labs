import { useNavigate } from "react-router-dom";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  Calendar, 
  Clock,
  Video,
  ArrowRight
} from "lucide-react";

export function OnboardingScheduled() {
  const navigate = useNavigate();
  const { state, setOnboardingStatus } = useClient();

  const handleSimulateCall = () => {
    setOnboardingStatus("awaiting");
  };

  return (
    <div className="max-w-xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-status-pending/20 mb-4">
          <Calendar className="w-6 h-6 text-status-pending" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-2">Call Agendada!</h1>
        <p className="text-muted-foreground">
          Sua call de onboarding foi agendada com sucesso.
        </p>
      </div>

      {/* Confirmation Card */}
      <Card>
        <CardContent className="py-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3 pb-4 border-b border-border">
              <Clock className="w-4 h-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Data e Horário</p>
                <p className="text-sm font-medium">{state.scheduledDate}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Video className="w-4 h-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Formato</p>
                <p className="text-sm font-medium">Video call com seu consultor</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Instructions */}
      <Card>
        <CardContent className="py-4">
          <h3 className="text-sm font-medium mb-3">Prepare-se para a call:</h3>
          <ul className="space-y-2 text-xs text-muted-foreground">
            <li>• Tenha uma conexão estável de internet</li>
            <li>• Prepare suas dúvidas sobre o processo</li>
            <li>• Você receberá o link por email</li>
          </ul>
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex justify-center gap-3 pt-2">
        <Button variant="outline" size="sm" onClick={() => navigate("/vanguard/onboarding/agendar")}>
          Reagendar
        </Button>
        <Button size="sm" onClick={handleSimulateCall}>
          Simular Call Realizada
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
