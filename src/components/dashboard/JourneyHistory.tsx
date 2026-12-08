import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  PlayCircle,
  ClipboardCheck,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Calendar,
  Sparkles
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface JourneyStep {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  path: string;
  completedDate?: string;
  status: "completed" | "current" | "locked";
}

interface JourneyHistoryProps {
  onboardingDate?: string;
  diagnosticoDate?: string;
  devolutivaDate?: string;
}

export function JourneyHistory({
  onboardingDate = "10/01/2025",
  diagnosticoDate = "15/01/2025",
  devolutivaDate = "22/01/2025"
}: JourneyHistoryProps) {
  const navigate = useNavigate();
  const [isExpanded, setIsExpanded] = useState(false);

  const journeySteps: JourneyStep[] = [
    {
      id: "onboarding",
      title: "Onboarding",
      description: "Call de apresentação do método",
      icon: PlayCircle,
      path: "/vanguard/onboarding",
      completedDate: onboardingDate,
      status: "completed",
    },
    {
      id: "diagnostico",
      title: "Insight 360º",
      description: "Avaliação completa dos 5 pilares",
      icon: ClipboardCheck,
      path: "/vanguard/diagnostico",
      completedDate: diagnosticoDate,
      status: "completed",
    },
    {
      id: "devolutiva",
      title: "Devolutiva",
      description: "Análise detalhada com consultor",
      icon: BarChart3,
      path: "/vanguard/devolutiva",
      completedDate: devolutivaDate,
      status: "completed",
    },
  ];

  return (
    <Card className="border-[#b8001a] bg-[#93000E]">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium flex items-center gap-2 text-white">
            <Sparkles className="w-4 h-4 text-white" />
            Minha Jornada Inicial
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-7 text-xs gap-1 text-white/80 hover:text-white hover:bg-white/10"
          >
            {isExpanded ? (
              <>
                Recolher <ChevronUp className="w-3 h-3" />
              </>
            ) : (
              <>
                Ver histórico <ChevronDown className="w-3 h-3" />
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      {/* Summary (always visible) */}
      <CardContent className="pt-2">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1">
            {journeySteps.map((step, index) => (
              <div key={step.id} className="flex items-center">
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center",
                  step.status === "completed" && "bg-white/20"
                )}>
                  <CheckCircle2 className="w-4 h-4 text-white" />
                </div>
                {index < journeySteps.length - 1 && (
                  <div className="w-6 h-0.5 bg-white/30" />
                )}
              </div>
            ))}
          </div>
          <p className="text-sm text-white font-medium">
            Jornada inicial concluída!
          </p>
        </div>

        {/* Expanded Details */}
        {isExpanded && (
          <div className="mt-4 space-y-3 pt-4 border-t border-white/20">
            {journeySteps.map((step) => (
              <div
                key={step.id}
                onClick={() => navigate(step.path)}
                className="flex items-center gap-4 p-3 rounded-lg bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                  <step.icon className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm text-white">{step.title}</p>
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  </div>
                  <p className="text-xs text-white/60">{step.description}</p>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1 text-xs text-white/60">
                    <Calendar className="w-3 h-3" />
                    {step.completedDate}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
