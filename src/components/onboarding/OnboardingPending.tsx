import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  PlayCircle, 
  Calendar, 
  Clock, 
  CheckCircle2,
  Lock,
  ArrowRight,
  Video
} from "lucide-react";

export function OnboardingPending() {
  const navigate = useNavigate();

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary mb-4">
          <PlayCircle className="w-6 h-6 text-primary-foreground" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-2">Bem-vindo ao Onboarding</h1>
        <p className="text-muted-foreground max-w-xl mx-auto">
          Antes de começar sua jornada, precisamos alinhar expectativas e explicar como funciona a consultoria.
        </p>
      </div>

      {/* Video Placeholder */}
      <Card className="overflow-hidden">
        <div className="aspect-video bg-secondary flex items-center justify-center">
          <div className="text-center">
            <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
              <Video className="w-6 h-6 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium">Vídeo Explicativo</p>
            <p className="text-xs text-muted-foreground">Assista para entender o método</p>
          </div>
        </div>
      </Card>

      {/* Info Cards */}
      <div className="grid md:grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-5 pb-4">
            <Clock className="w-4 h-4 text-muted-foreground mb-2" />
            <h3 className="text-sm font-medium mb-0.5">Duração</h3>
            <p className="text-xs text-muted-foreground">
              Aprox. 45 minutos
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <Video className="w-4 h-4 text-muted-foreground mb-2" />
            <h3 className="text-sm font-medium mb-0.5">Formato</h3>
            <p className="text-xs text-muted-foreground">
              Video call com consultor
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <CheckCircle2 className="w-4 h-4 text-muted-foreground mb-2" />
            <h3 className="text-sm font-medium mb-0.5">Resultado</h3>
            <p className="text-xs text-muted-foreground">
              Acesso liberado
            </p>
          </CardContent>
        </Card>
      </div>

      {/* What we'll cover */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">O que vamos abordar</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {[
              "Como funciona o método Vanguard",
              "Quais são seus compromissos durante o ano",
              "A jornada completa: do diagnóstico à premiação",
              "Tire suas dúvidas sobre o processo",
            ].map((item, index) => (
              <li key={index} className="flex items-center gap-3 text-sm">
                <span className="w-5 h-5 rounded-full bg-secondary flex items-center justify-center text-xs text-muted-foreground">
                  {index + 1}
                </span>
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Locked Areas Warning */}
      <Card className="border-border">
        <CardContent className="py-3">
          <div className="flex items-center gap-3">
            <Lock className="w-4 h-4 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">
              O Diagnóstico 360º será liberado após a conclusão do onboarding.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* CTA */}
      <div className="flex justify-center pt-2">
        <Button onClick={() => navigate("/vanguard/onboarding/agendar")}>
          <Calendar className="w-4 h-4 mr-2" />
          Agendar minha Call
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
