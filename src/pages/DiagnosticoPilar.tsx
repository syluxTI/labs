import { useState } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { 
  ArrowLeft, 
  ArrowRight,
  Target,
  Users,
  Crown,
  TrendingUp,
  Settings,
  Megaphone,
  Wallet,
  Check
} from "lucide-react";

const pilaresInfo: Record<string, { title: string; icon: any; questions: string[] }> = {
  estrategia: {
    title: "Planejamento Estratégico",
    icon: Target,
    questions: [
      "Sua empresa possui um planejamento estratégico formalizado?",
      "As metas da empresa são claras e conhecidas por toda a equipe?",
      "Existe acompanhamento regular dos indicadores de desempenho?",
      "A empresa revisa periodicamente sua estratégia de mercado?",
      "Os objetivos de curto e longo prazo estão alinhados?",
    ],
  },
  pessoas: {
    title: "Cultura e Pessoas",
    icon: Users,
    questions: [
      "A empresa possui valores e cultura bem definidos?",
      "Existe um processo estruturado de recrutamento e seleção?",
      "Os colaboradores recebem feedback regularmente?",
      "Há investimento em treinamento e desenvolvimento?",
      "O clima organizacional é monitorado?",
    ],
  },
  lideranca: {
    title: "Liderança",
    icon: Crown,
    questions: [
      "Os líderes possuem as competências necessárias para o cargo?",
      "Existe um programa de desenvolvimento de líderes?",
      "A comunicação entre liderança e equipe é eficiente?",
      "Os líderes delegam responsabilidades adequadamente?",
      "A tomada de decisão é baseada em dados?",
    ],
  },
  receita: {
    title: "Vendas e Receita",
    icon: TrendingUp,
    questions: [
      "A empresa possui processo de vendas estruturado?",
      "O funil de vendas é monitorado regularmente?",
      "Existe estratégia definida para captação de clientes?",
      "O ticket médio é acompanhado e otimizado?",
      "A recorrência/retenção de clientes é medida?",
    ],
  },
  processos: {
    title: "Gestão de Processos",
    icon: Settings,
    questions: [
      "Os processos da empresa estão documentados?",
      "Existe melhoria contínua nos processos?",
      "A tecnologia é utilizada para automação?",
      "Os gargalos são identificados e tratados?",
      "Há indicadores de eficiência operacional?",
    ],
  },
  marketing: {
    title: "Marketing",
    icon: Megaphone,
    questions: [
      "A empresa possui estratégia de marketing definida?",
      "O posicionamento de marca está claro?",
      "Há investimento em marketing digital?",
      "O ROI das ações de marketing é medido?",
      "A jornada do cliente está mapeada?",
    ],
  },
  financeiro: {
    title: "Financeiro/Governança",
    icon: Wallet,
    questions: [
      "O fluxo de caixa é controlado diariamente?",
      "Existe planejamento orçamentário anual?",
      "Os custos fixos e variáveis são monitorados?",
      "A margem de lucro é conhecida por produto/serviço?",
      "Há governança corporativa estruturada?",
    ],
  },
};

const pilarOrder = ["estrategia", "pessoas", "lideranca", "receita", "processos", "marketing", "financeiro"];

const DiagnosticoPilar = () => {
  const { pilar } = useParams<{ pilar: string }>();
  const navigate = useNavigate();
  const { state, updateDiagnosticoProgress } = useClient();
  const [answers, setAnswers] = useState<Record<number, number>>({});

  if (!pilar || !pilaresInfo[pilar]) {
    return <Navigate to="/vanguard/diagnostico" replace />;
  }

  if (state.onboardingStatus !== "completed") {
    return <Navigate to="/vanguard/onboarding" replace />;
  }

  const info = pilaresInfo[pilar];
  const currentIndex = pilarOrder.indexOf(pilar);
  const nextPilar = pilarOrder[currentIndex + 1];
  const prevPilar = pilarOrder[currentIndex - 1];

  const answeredCount = Object.keys(answers).length;
  const progress = Math.round((answeredCount / info.questions.length) * 100);
  const isComplete = answeredCount === info.questions.length;

  const handleAnswer = (questionIndex: number, value: number) => {
    setAnswers(prev => ({ ...prev, [questionIndex]: value }));
  };

  const handleSave = () => {
    updateDiagnosticoProgress(pilar, progress);
    if (isComplete && nextPilar) {
      updateDiagnosticoProgress(pilar, 100);
      navigate(`/vanguard/diagnostico/${nextPilar}`);
    } else if (isComplete && !nextPilar) {
      updateDiagnosticoProgress(pilar, 100);
      navigate("/vanguard/diagnostico");
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/vanguard/diagnostico")} className="h-8 w-8">
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="w-9 h-9 rounded-md bg-secondary flex items-center justify-center">
          <info.icon className="w-4 h-4 text-muted-foreground" />
        </div>
        <div className="flex-1">
          <h1 className="text-lg font-semibold">{info.title}</h1>
          <p className="text-xs text-muted-foreground">
            Pilar {currentIndex + 1} de {pilarOrder.length}
          </p>
        </div>
        <div className="text-right">
          <div className="flex items-center gap-2">
            <Progress value={progress} className="w-20 h-1.5" />
            <span className="text-xs font-medium">{progress}%</span>
          </div>
        </div>
      </div>

      {/* Questions */}
      <div className="space-y-3">
        {info.questions.map((question, index) => (
          <Card key={index} className={cn(
            "transition-colors",
            answers[index] !== undefined && "border-status-completed/20"
          )}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <div className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs",
                  answers[index] !== undefined 
                    ? "bg-status-completed/20 text-status-completed" 
                    : "bg-secondary text-muted-foreground"
                )}>
                  {answers[index] !== undefined ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    index + 1
                  )}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium mb-3">{question}</p>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Button
                        key={value}
                        variant={answers[index] === value ? "default" : "outline"}
                        size="sm"
                        className={cn(
                          "w-10 h-10 p-0"
                        )}
                        onClick={() => handleAnswer(index, value)}
                      >
                        {value}
                      </Button>
                    ))}
                  </div>
                  <div className="flex justify-between mt-2 text-[10px] text-muted-foreground">
                    <span>Não executo</span>
                    <span>Alta performance</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-2">
        {prevPilar ? (
          <Button variant="outline" size="sm" onClick={() => navigate(`/vanguard/diagnostico/${prevPilar}`)}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Anterior
          </Button>
        ) : (
          <div />
        )}
        <Button 
          onClick={handleSave}
          size="sm"
          disabled={answeredCount === 0}
        >
          {isComplete ? (
            nextPilar ? "Salvar e Próximo" : "Finalizar"
          ) : (
            "Salvar"
          )}
          <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
};

export default DiagnosticoPilar;
