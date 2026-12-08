import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  CheckCircle2,
  ArrowRight,
  ClipboardCheck,
  Unlock,
  Sparkles
} from "lucide-react";

export function OnboardingCompleted() {
  const navigate = useNavigate();

  return (
    <div className="max-w-xl mx-auto space-y-8 animate-fade-in py-8">
      {/* Success Icon */}
      <div className="flex justify-center">
        <div className="relative">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#93000E]/20 to-[#93000E]/10 flex items-center justify-center border border-[#93000E]/30">
            <CheckCircle2 className="w-10 h-10 text-[#93000E]" />
          </div>
          <div className="absolute -inset-2 rounded-full bg-[#93000E]/10 blur-xl -z-10" />
        </div>
      </div>

      {/* Title */}
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">
          <span className="text-[#b8001a]">Parabéns!</span>{" "}
          <span className="text-foreground">Onboarding Concluído</span>
        </h1>
        <p className="text-muted-foreground">
          Você completou a primeira etapa da sua jornada de transformação.
        </p>
      </div>

      {/* Unlock Card */}
      <Card className="bg-gradient-to-br from-[#93000E]/15 to-[#93000E]/5 border-[#93000E]/20">
        <CardContent className="py-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center shrink-0">
              <Unlock className="w-6 h-6 text-primary-foreground" />
            </div>
            <div>
              <h3 className="font-semibold flex items-center gap-2">
                Acesso Liberado!
                <Sparkles className="w-4 h-4 text-[#b8001a]" />
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
51:                 O <strong className="text-foreground">Insight 360º</strong> agora está disponível para você. 
52:                 Responda todas as perguntas com honestidade para um insight 360° preciso.
53:               </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Next Steps */}
      <Card>
        <CardContent className="py-5 space-y-3">
          <p className="text-sm font-semibold text-foreground">Próximos passos:</p>
          
          {/* Step 1 - Active */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-primary/20 to-primary/5 border border-primary/30">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-medium text-primary">Insight 360º</p>
                <p className="text-sm text-muted-foreground">
                  5 pilares com perguntas sobre sua empresa. Reserve cerca de 30 minutos.
                </p>
              </div>
            </div>
          </div>

          {/* Step 2 - Locked */}
          <div className="p-4 rounded-xl bg-secondary/50 border border-border">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-sm font-medium text-muted-foreground">
                2
              </div>
              <div>
                <p className="font-medium text-muted-foreground">Devolutiva com Consultor</p>
                <p className="text-sm text-muted-foreground/70">
                  Após o diagnóstico, você receberá uma análise detalhada
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* CTA Button */}
      <div className="flex justify-center pt-2">
        <Button 
          size="lg"
          onClick={() => navigate("/vanguard/diagnostico")}
          className="gap-2 px-8 bg-[#93000E] hover:bg-[#b8001a] text-white"
        >
          <ClipboardCheck className="w-5 h-5" />
          Iniciar Insight 360º
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
