import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  MessageSquare, 
  Briefcase, 
  GraduationCap,
  CheckCircle2,
  ArrowRight,
  Lock,
  Video,
  Loader2,
  Play
} from "lucide-react";
import palavraCeoThumb from "@/assets/palavra-do-ceo-thumb.webp";
import modoTrabalhoThumb from "@/assets/como-trabalhamos-thumb.webp";
import sobreProgramaThumb from "@/assets/sobre-programa-thumb.webp";
import { cn } from "@/lib/utils";
import { useUserOnboarding, useCompleteOnboardingStep } from "@/hooks/useOnboarding";

interface TabStatus {
  palavrasCeo: boolean;
  modoTrabalho: boolean;
  sobrePrograma: boolean;
}

interface OnboardingTabsProps {
  onComplete: () => void;
}

export function OnboardingTabs({ onComplete }: OnboardingTabsProps) {
  const navigate = useNavigate();
  const { data: onboarding, isLoading } = useUserOnboarding();
  const { mutateAsync: completeStep, isPending: isCompleting } = useCompleteOnboardingStep();
  
  const [activeTab, setActiveTab] = useState("palavras-ceo");
  const [isFinishing, setIsFinishing] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState<Record<string, boolean>>({});
  const [confirmedTabs, setConfirmedTabs] = useState<TabStatus>({
    palavrasCeo: false,
    modoTrabalho: false,
    sobrePrograma: false,
  });

  // Sincronizar estado local com banco de dados
  useEffect(() => {
    if (onboarding) {
      setConfirmedTabs({
        palavrasCeo: onboarding.palavras_ceo_completed || false,
        modoTrabalho: onboarding.modo_trabalho_completed || false,
        sobrePrograma: onboarding.sobre_programa_completed || false,
      });
    }
  }, [onboarding]);

  const tabs = [
    { 
      id: "palavras-ceo", 
      label: "Palavras do CEO", 
      key: "palavrasCeo" as keyof TabStatus,
      icon: MessageSquare,
      title: "Mensagem do CEO",
      description: "Conheça a visão e os valores que guiam nossa consultoria."
    },
    { 
      id: "modo-trabalho", 
      label: "Modo de Trabalho", 
      key: "modoTrabalho" as keyof TabStatus,
      icon: Briefcase,
      title: "Como Trabalhamos",
      description: "Entenda nossa metodologia e como será nossa parceria durante o programa."
    },
    { 
      id: "sobre-programa", 
      label: "Sobre o Programa", 
      key: "sobrePrograma" as keyof TabStatus,
      icon: GraduationCap,
      title: "O Programa Vanguard",
      description: "Descubra todas as etapas e benefícios do programa de consultoria."
    },
  ];

  const getTabIndex = (tabId: string) => tabs.findIndex(t => t.id === tabId);
  
  const isTabUnlocked = (tabId: string) => {
    const index = getTabIndex(tabId);
    if (index === 0) return true;
    
    // Previous tab must be confirmed
    const prevTab = tabs[index - 1];
    return confirmedTabs[prevTab.key];
  };

  const handleConfirm = useCallback(async (tabKey: keyof TabStatus) => {
    // Mapear key local para nome do campo no banco
    const stepMap: Record<keyof TabStatus, 'palavras_ceo' | 'modo_trabalho' | 'sobre_programa'> = {
      palavrasCeo: 'palavras_ceo',
      modoTrabalho: 'modo_trabalho',
      sobrePrograma: 'sobre_programa',
    };

    // Atualizar estado local imediatamente
    setConfirmedTabs(prev => ({ ...prev, [tabKey]: true }));
    
    // Persistir no banco
    await completeStep(stepMap[tabKey]);
  }, [completeStep]);

  const handleNext = () => {
    const currentIndex = getTabIndex(activeTab);
    if (currentIndex < tabs.length - 1) {
      const nextTab = tabs[currentIndex + 1];
      if (isTabUnlocked(nextTab.id)) {
        setActiveTab(nextTab.id);
      }
    }
  };

  const allCompleted = Object.values(confirmedTabs).every(v => v);

  const handleFinish = useCallback(async () => {
    if (!allCompleted || isFinishing) return;
    
    setIsFinishing(true);
    
    // Pequeno delay para garantir que a UI mostre o estado de conclusão
    // antes de navegar (evita o "piscar")
    await new Promise(resolve => setTimeout(resolve, 300));
    
    // Navegar para o dashboard
    navigate("/", { replace: true });
  }, [allCompleted, isFinishing, navigate]);

  const handlePlayVideo = (tabId: string) => {
    setIsVideoPlaying(prev => ({ ...prev, [tabId]: true }));
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Boas Vindas</h1>
        <p className="text-[#b8001a] font-medium">
          Parabéns por dar o primeiro passo rumo à transformação do seu negócio! 🎉
        </p>
        <p className="text-muted-foreground text-sm">
          Complete as etapas abaixo para liberar o acesso ao Insight 360º
        </p>
      </div>

      {/* Progress indicator */}
      <div className="flex items-center justify-center gap-2">
        {tabs.map((tab, index) => (
          <div key={tab.id} className="flex items-center gap-2">
            <div 
              className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors",
                confirmedTabs[tab.key] 
                  ? "bg-[#93000E] text-white"
                  : activeTab === tab.id 
                    ? "bg-primary text-primary-foreground"
                    : isTabUnlocked(tab.id)
                      ? "bg-secondary text-muted-foreground"
                      : "bg-muted text-muted-foreground"
              )}
            >
              {confirmedTabs[tab.key] ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                index + 1
              )}
            </div>
            {index < tabs.length - 1 && (
              <div 
                className={cn(
                  "w-8 h-0.5 transition-colors",
                  confirmedTabs[tab.key] ? "bg-[#93000E]" : "bg-border"
                )}
              />
            )}
          </div>
        ))}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => isTabUnlocked(v) && setActiveTab(v)}>
        <TabsList className="grid w-full grid-cols-3">
          {tabs.map((tab) => {
            const isUnlocked = isTabUnlocked(tab.id);
            const isCompleted = confirmedTabs[tab.key];
            
            return (
              <TabsTrigger 
                key={tab.id} 
                value={tab.id}
                disabled={!isUnlocked}
                className={cn(
                  "relative gap-1.5 text-xs sm:text-sm",
                  !isUnlocked && "cursor-not-allowed opacity-50"
                )}
              >
                {!isUnlocked ? (
                  <Lock className="w-3 h-3 sm:w-4 sm:h-4" />
                ) : isCompleted ? (
                  <CheckCircle2 className="w-3 h-3 sm:w-4 sm:h-4 text-[#93000E]" />
                ) : (
                  <tab.icon className="w-3 h-3 sm:w-4 sm:h-4" />
                )}
                <span className="hidden sm:inline">{tab.label}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>

        {tabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id} className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#93000E]/10 flex items-center justify-center">
                    <tab.icon className="w-5 h-5 text-[#93000E]" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold">{tab.title}</h2>
                    <p className="text-sm text-muted-foreground font-normal">{tab.description}</p>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Video Content */}
                {tab.id === "palavras-ceo" ? (
                  <>
                    <div className="aspect-video rounded-lg overflow-hidden relative">
                      {isVideoPlaying["palavras-ceo"] ? (
                        <iframe
                          src="https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=7877b2b5-5fb8-4f77-89f3-87aa7d8f977c&autoplay=1"
                          className="w-full h-full"
                          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        <button
                          onClick={() => handlePlayVideo("palavras-ceo")}
                          className="w-full h-full relative group cursor-pointer"
                        >
                          <img
                            src={palavraCeoThumb}
                            alt="Palavra do CEO - Clique para assistir"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                            <div className="w-16 h-16 rounded-full bg-white/90 group-hover:bg-white group-hover:scale-110 transition-all flex items-center justify-center shadow-lg">
                              <Play className="w-7 h-7 text-[#93000E] ml-1" fill="currentColor" />
                            </div>
                          </div>
                        </button>
                      )}
                    </div>
                    <div className="bg-muted/50 rounded-lg p-4">
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        <span className="font-medium text-foreground">Ravell Nava</span> além de sócio fundador da BRL também é sócio da rede de academias SIX Sport Life, reconhecida como a primeira academia seis estrelas do Brasil, além da Ricco Burger e realiza investimentos em outros segmentos.
                      </p>
                    </div>
                  </>
                ) : tab.id === "modo-trabalho" ? (
                  <>
                    <div className="aspect-video rounded-lg overflow-hidden relative">
                      {isVideoPlaying["modo-trabalho"] ? (
                        <iframe
                          src="https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=948414a4-9c1f-4ea7-8f7e-e23fb8af19f7&autoplay=1"
                          className="w-full h-full"
                          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        <button
                          onClick={() => handlePlayVideo("modo-trabalho")}
                          className="w-full h-full relative group cursor-pointer"
                        >
                          <img
                            src={modoTrabalhoThumb}
                            alt="Como Trabalhamos - Clique para assistir"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                            <div className="w-16 h-16 rounded-full bg-white/90 group-hover:bg-white group-hover:scale-110 transition-all flex items-center justify-center shadow-lg">
                              <Play className="w-7 h-7 text-[#93000E] ml-1" fill="currentColor" />
                            </div>
                          </div>
                        </button>
                      )}
                    </div>
                    <div className="bg-muted/50 rounded-lg p-4">
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        O <span className="font-medium text-foreground">Vanguard</span> é a materialização prática da filosofia de alta performance da BRL: uma experiência estratégica que combina visão de longo prazo, execução disciplinada e mentalidade de liderança para formar empreendedores e executivos que não apenas acompanham o mercado, mas o antecipam.
                      </p>
                      <p className="text-sm text-muted-foreground leading-relaxed mt-3">
                        Mais do que conteúdo, o programa funciona como um catalisador de mudança — provocando decisões mais maduras, pensamento sistêmico e ação orientada a resultado — posicionando os participantes como agentes de impacto real em seus negócios, times e no ecossistema empresarial.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="aspect-video rounded-lg overflow-hidden relative">
                      {isVideoPlaying["sobre-programa"] ? (
                        <iframe
                          src="https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=57f32e85-a1d4-4de1-8ba3-0b143042667a&autoplay=1"
                          className="w-full h-full"
                          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        <button
                          onClick={() => handlePlayVideo("sobre-programa")}
                          className="w-full h-full relative group cursor-pointer"
                        >
                          <img
                            src={sobreProgramaThumb}
                            alt="Sobre o Programa - Clique para assistir"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                            <div className="w-16 h-16 rounded-full bg-white/90 group-hover:bg-white group-hover:scale-110 transition-all flex items-center justify-center shadow-lg">
                              <Play className="w-7 h-7 text-[#93000E] ml-1" fill="currentColor" />
                            </div>
                          </div>
                        </button>
                      )}
                    </div>
                    <div className="bg-muted/50 rounded-lg p-4">
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        O <span className="font-medium text-foreground">Way of Working</span> define como vamos trabalhar. Ele estabelece padrões de comunicação, ritmo de entregas e critérios que garantem consistência, autonomia e foco absoluto no que gera impacto real para o programa Vanguard.
                      </p>
                    </div>
                  </>
                )}

                {/* Confirmation */}
                <div className="border-t pt-6">
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id={`confirm-${tab.id}`}
                      checked={confirmedTabs[tab.key]}
                      onCheckedChange={() => handleConfirm(tab.key)}
                      disabled={confirmedTabs[tab.key]}
                      className="border-[#93000E] data-[state=checked]:bg-[#93000E] data-[state=checked]:text-white"
                    />
                    <label 
                      htmlFor={`confirm-${tab.id}`}
                      className="text-sm text-muted-foreground cursor-pointer leading-relaxed"
                    >
                      Confirmo que assisti/li todo o conteúdo desta seção e estou pronto para continuar.
                    </label>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-3">
                  {getTabIndex(tab.id) < tabs.length - 1 ? (
                    <Button
                      onClick={handleNext}
                      disabled={!confirmedTabs[tab.key]}
                      className="bg-[#93000E] hover:bg-[#b8001a] text-white"
                    >
                      Próxima Etapa
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  ) : (
                    <Button
                      onClick={handleFinish}
                      disabled={!allCompleted || isFinishing}
                      className="bg-[#93000E] hover:bg-[#b8001a] text-white"
                    >
                      {isFinishing ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Finalizando...
                        </>
                      ) : (
                        <>
                          Concluir Onboarding
                          <CheckCircle2 className="w-4 h-4 ml-2" />
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>

      {/* Status summary */}
      <Card className="bg-muted/30">
        <CardContent className="py-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Progresso: {Object.values(confirmedTabs).filter(Boolean).length} de {tabs.length} etapas concluídas
            </span>
            {allCompleted && (
              <span className="text-[#93000E] font-medium flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                Todas as etapas concluídas!
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
