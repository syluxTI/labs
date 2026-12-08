import React from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { JourneyHistory } from "@/components/dashboard/JourneyHistory";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  PlayCircle,
  ClipboardCheck,
  Calendar,
  Clock,
  Sparkles,
  Rocket,
  Target,
  CheckCircle2,
  Circle,
  Video,
  Users,
  BookOpen,
  ChevronRight,
  BarChart3,
  Layers,
  FileText,
  Download,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useDiagnosticBlocks,
  useUserDiagnosticSession,
  useBlockProgress
} from "@/hooks/useDiagnosticFlow";
import { useOnboardingProgress } from "@/hooks/useOnboarding";
import { useDevolutivaStatus } from "@/hooks/useConsulting";
import { usePlanejamento, isKpiCompleted } from "@/hooks/usePlanejamento";
import { useCompanyDetails } from "@/hooks/useCompanyDetails";
import { useAutoAdvanceMeeting } from "@/hooks/useAutoAdvanceMeeting";
import { useKrMeetingRedirect } from "@/hooks/useKrMeetingRedirect";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMaterialStatuses } from "@/hooks/useMaterialStatuses";
import { materiaisPorPilar } from "@/data/materiais-validacao";
import { downloadStorageFile } from "@/lib/storage-url";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { isOnboardingCompleteByJourney, isInsightCompleteByJourney, isDevolutivaCompleteByJourney } from "@/lib/journey-status";
import { GlossaryText } from "@/components/shared/GlossaryText";

const Dashboard = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading, profile, company } = useAuthContext();

  // Hooks de dados reais
  const { data: blocks, isLoading: blocksLoading } = useDiagnosticBlocks();
  const { session } = useUserDiagnosticSession();
  const { overallProgress, completedBlocks, totalBlocks } = useBlockProgress(session?.id || null);
  const { isOnboardingComplete, isLoading: onboardingLoading } = useOnboardingProgress();
  const { data: devolutivaStatus, isLoading: devolutivaLoading } = useDevolutivaStatus();

  useAutoAdvanceMeeting();
  const isLoading = authLoading || blocksLoading || onboardingLoading || devolutivaLoading;

  // journey_status é a fonte de verdade da etapa do cliente. Derivamos os marcos
  // dele para que um cliente que já avançou (ex.: action_plan_kr2_doing) nunca
  // seja jogado de volta ao Insight 360 / Devolutiva caso as linhas derivadas
  // (diagnostic_sessions / consulting_sessions) estejam dessincronizadas,
  // re-semeadas ou filtradas por RLS. As checagens de sessão continuam como
  // fallback para o fluxo normal (quando o journey_status ainda não avançou).
  const journeyStatus = (company?.journey_status as string) ?? "";
  const onboardingCompletoPorJornada = isOnboardingCompleteByJourney(journeyStatus);
  const insightCompletoPorJornada = isInsightCompleteByJourney(journeyStatus);
  const devolutivaCompletaPorJornada = isDevolutivaCompleteByJourney(journeyStatus);

  // O onboarding (perfil da empresa + boas-vindas) é tarefa do DONO da própria
  // empresa. Quando o cliente está operando como uma empresa SECUNDÁRIA (membro
  // via company_products, empresa ativa ≠ empresa primária do perfil), ele não
  // deve ser jogado no onboarding dela — quem onboarda cada empresa é o dono
  // primário dela. Sem este gate, trocar para uma empresa secundária mandava o
  // membro pro /perfil-empresa (e o save ia pra empresa primária → loop).
  const isPrimaryCompany = !!company && company.id === profile?.company_id;

  const diagnosticoCompleto =
    session?.status === 'completed' ||
    (completedBlocks === totalBlocks && totalBlocks > 0) ||
    insightCompletoPorJornada;
  const devolutivaCompleta =
    devolutivaStatus?.status === 'completed' || devolutivaCompletaPorJornada;
  const userName = profile?.full_name || 'Usuário';

  // Redirect para perfil da empresa se o typeform não foi respondido.
  // Usamos main_pain_points (campo do typeform, nunca setado via AdminEmpresas)
  // em vez de segment, que o admin pode pré-preencher ao criar a empresa.
  // Não redireciona quem já avançou na jornada (responding_forms ou além): um
  // cliente cuja empresa nunca teve main_pain_points preenchido (ex.: criada via
  // admin, 360 feito por outro caminho) não pode ser jogado de volta ao typeform
  // de perfil toda vez que entra — journey_status é a fonte de verdade da etapa.
  React.useEffect(() => {
    if (!isLoading && isPrimaryCompany && company && !company.main_pain_points && !onboardingCompletoPorJornada) {
      navigate('/perfil-empresa', { replace: true });
    }
  }, [isLoading, isPrimaryCompany, company, onboardingCompletoPorJornada, navigate]);

  // Redirect para onboarding se não completou. Não redireciona quem já passou do
  // Insight 360 na jornada (onboarding é pré-requisito do diagnóstico). Também só
  // vale para a empresa primária (membro de empresa secundária não onboarda).
  React.useEffect(() => {
    if (!isLoading && isPrimaryCompany && company?.main_pain_points && !isOnboardingComplete && !insightCompletoPorJornada) {
      navigate('/vanguard/onboarding', { replace: true });
    }
  }, [isLoading, isPrimaryCompany, isOnboardingComplete, insightCompletoPorJornada, company, navigate]);

  // Se Insight 360º completo mas devolutiva não foi agendada, redirecionar.
  // Não redireciona quem já concluiu a devolutiva na jornada (ex.: em execução de KRs),
  // evitando empurrar um cliente avançado de volta para agendar a devolutiva.
  React.useEffect(() => {
    if (!isLoading && diagnosticoCompleto && devolutivaStatus?.status === 'not_scheduled' && !devolutivaCompletaPorJornada) {
      navigate('/vanguard/agendar-devolutiva', { replace: true });
    }
  }, [isLoading, diagnosticoCompleto, devolutivaStatus, devolutivaCompletaPorJornada, navigate]);

  // Redirect to KR meeting scheduling — only when the client GENUINELY completed the
  // KR (all actions approved). Deadline-advanced / legacy clients are not forced here,
  // so they don't get trapped on the booking screen. See useKrMeetingRedirect.
  const krMeetingRedirect = useKrMeetingRedirect();
  React.useEffect(() => {
    if (!isLoading && krMeetingRedirect) {
      navigate(krMeetingRedirect, { replace: true });
    }
  }, [isLoading, krMeetingRedirect, navigate]);

  // Loading state ou aguardando redirect. O bloqueio por main_pain_points só vale
  // enquanto a jornada não avançou — senão um cliente já adiantado ficaria preso
  // no skeleton mesmo sem ser redirecionado para o perfil da empresa.
  //
  // Os gates de onboarding (isOnboardingComplete / main_pain_points) só valem para
  // a empresa PRIMÁRIA: é o dono quem onboarda a própria empresa, e os redirects
  // acima (perfil-empresa / onboarding) só disparam quando isPrimaryCompany. Para
  // um MEMBRO operando uma empresa secundária (empresa ativa ≠ primária) esses
  // campos ficam vazios (a empresa nunca passou pelo typeform pelo membro) e não
  // há redirect que resolva — sem este recorte ele ficaria preso no skeleton para
  // sempre. Membro cai direto no render (DashboardOnboarding → inicia o Insight).
  if (
    isLoading ||
    (isPrimaryCompany &&
      (!isOnboardingComplete ||
        (company && !company.main_pain_points && !onboardingCompletoPorJornada)))
  ) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-40" />
        </div>
        <Skeleton className="h-32 w-full" />
        <div className="grid lg:grid-cols-3 gap-6">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  // Se diagnóstico completo E devolutiva completada (pela jornada ou pela sessão),
  // mostrar dashboard de execução. Checado antes de "agendada" para que um cliente
  // já em execução de KRs caia aqui mesmo se a sessão de devolutiva estiver dessincronizada.
  if (diagnosticoCompleto && devolutivaCompleta) {
    return <DashboardExecucao userName={userName} navigate={navigate} company={company} session={session} />;
  }

  // Se diagnóstico completo E devolutiva agendada, mostrar dashboard de aguardo
  if (diagnosticoCompleto && devolutivaStatus?.status === 'scheduled') {
    return (
      <DashboardAguardandoDevolutiva
        userName={userName}
        navigate={navigate}
        devolutivaSession={devolutivaStatus.session}
      />
    );
  }

  // Dashboard de Onboarding/Diagnóstico (ainda preenchendo o insight 360º)
  return (
    <DashboardOnboarding 
      userName={userName} 
      navigate={navigate} 
      company={company}
      overallProgress={overallProgress}
      completedBlocks={completedBlocks}
      totalBlocks={totalBlocks}
      session={session}
    />
  );
};

// Dashboard para quem está aguardando a devolutiva (agendou mas ainda não ocorreu)
function DashboardAguardandoDevolutiva({ 
  userName, 
  navigate, 
  devolutivaSession 
}: { 
  userName: string; 
  navigate: any;
  devolutivaSession: any;
}) {
  const sessionDate = devolutivaSession?. session_date
    ? new Date(devolutivaSession.session_date + 'T00:00:00')
    : null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              Olá, {userName}
            </h1>
            <Sparkles className="w-5 h-5 text-amber-400" />
          </div>
          <p className="text-muted-foreground">
            Sua jornada está em andamento. Aguarde a devolutiva com o consultor.
          </p>
        </div>
      </div>

      {/* Timeline de progresso */}
      <Card className="border-primary/20">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Rocket className="w-4 h-4 text-primary" />
            Sua Jornada
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            {/* Onboarding */}
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-white" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-emerald-500">Onboarding</p>
                <p className="text-xs text-muted-foreground">Concluído</p>
              </div>
            </div>

            <div className="flex-1 h-0.5 bg-emerald-500" />

            {/* Insight 360º */}
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-white" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-emerald-500">Insight 360º</p>
                <p className="text-xs text-muted-foreground">Concluído</p>
              </div>
            </div>

            <div className="flex-1 h-0.5 bg-primary" />

            {/* Devolutiva */}
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center animate-pulse">
                <Clock className="w-5 h-5 text-primary" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-primary">Devolutiva</p>
                <p className="text-xs text-muted-foreground">Agendada</p>
              </div>
            </div>

            <div className="flex-1 h-0.5 bg-muted" />

            {/* Execução */}
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                <Circle className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-muted-foreground">Execução</p>
                <p className="text-xs text-muted-foreground">Próxima etapa</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Card da devolutiva agendada */}
      <Card className="overflow-hidden border-primary/30 bg-gradient-to-br from-card via-primary/5 to-amber-500/5">
        <CardContent className="py-8">
          <div className="flex items-center gap-6">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary to-amber-500 flex items-center justify-center shrink-0">
              <Video className="w-10 h-10 text-white" />
            </div>
            <div className="flex-1">
              <Badge className="mb-2 bg-primary/20 text-primary border-primary/30">
                Aguardando sessão
              </Badge>
              <h2 className="text-2xl font-semibold mb-1">Devolutiva Individual</h2>
              <p className="text-muted-foreground">
                <GlossaryText>
                  Sua sessão de devolutiva do Insight 360º está agendada. Prepare-se para receber insights valiosos sobre seu negócio.
                </GlossaryText>
              </p>
            </div>
          </div>

          <div className="mt-6 p-4 bg-background/80 rounded-xl border border-border/50">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-primary" />
                <div>
                  <p className="text-xs text-muted-foreground">Data</p>
                  <p className="font-medium">
                    {sessionDate 
                      ? format(sessionDate, "EEEE, dd 'de' MMMM", { locale: ptBR })
                      : 'Data não definida'
                    }
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-primary" />
                <div>
                  <p className="text-xs text-muted-foreground">Horário</p>
                  <p className="font-medium">
                    {devolutivaSession?.start_time?.slice(0, 5)} - {devolutivaSession?.end_time?.slice(0, 5)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-primary" />
                <div>
                  <p className="text-xs text-muted-foreground">Consultor</p>
                  <p className="font-medium">{devolutivaSession?.consultant?.name || 'Não definido'}</p>
                </div>
              </div>
            </div>
          </div>

          {devolutivaSession?.meeting_url && (
            <div className="mt-4">
              <Button 
                className="gap-2 bg-gradient-to-r from-primary to-amber-500"
                onClick={() => window.open(devolutivaSession.meeting_url, '_blank')}
              >
                <Video className="w-4 h-4" />
                Entrar na Reunião
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dicas de preparação */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" />
            Prepare-se para sua Devolutiva
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-secondary/50">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <span className="text-sm font-bold text-primary">1</span>
                </div>
                <p className="font-medium">Reserve um momento tranquilo</p>
              </div>
              <p className="text-sm text-muted-foreground pl-11">
                Escolha um ambiente calmo para focar nas análises e recomendações.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-secondary/50">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <span className="text-sm font-bold text-primary">2</span>
                </div>
                <p className="font-medium">Prepare suas dúvidas</p>
              </div>
              <p className="text-sm text-muted-foreground pl-11">
                Anote perguntas sobre os resultados e áreas que deseja explorar.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-secondary/50">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <span className="text-sm font-bold text-primary">3</span>
                </div>
                <p className="font-medium">Tenha papel e caneta</p>
              </div>
              <p className="text-sm text-muted-foreground pl-11">
                Anote os insights e ações prioritárias durante a sessão.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-secondary/50">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <span className="text-sm font-bold text-primary">4</span>
                </div>
                <p className="font-medium">Verifique sua conexão</p>
              </div>
              <p className="text-sm text-muted-foreground pl-11">
                Teste áudio, vídeo e internet antes do horário agendado.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Collapsible documents card
function DocumentosCard({ documents }: { documents: { id: string; nome: string; categoria: string; uploaded: boolean; fileUrl: string }[] }) {
  const [open, setOpen] = React.useState(false);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const uploadedCount = documents.filter(d => d.uploaded).length;

  const handleToggle = () => {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen) {
      setTimeout(() => {
        cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    }
  };

  return (
    <Card ref={cardRef}>
      <button
        onClick={handleToggle}
        className="w-full flex items-center justify-between px-6 py-4 text-left"
      >
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#93000E]" />
          <span className="text-sm font-medium">Documentos</span>
          <span className="text-xs text-muted-foreground ml-1">
            {uploadedCount} de {documents.length} enviados
          </span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open && (
        <CardContent className="pt-0 pb-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                onClick={() => doc.uploaded && doc.fileUrl && downloadStorageFile(doc.fileUrl)}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg text-left ${
                  doc.uploaded
                    ? "bg-secondary/50 hover:bg-secondary cursor-pointer transition-colors"
                    : "bg-secondary/20 opacity-50"
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">{doc.nome}</p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {doc.uploaded ? doc.categoria : "Não enviado"}
                  </p>
                </div>
                {doc.uploaded && <Download className="w-3 h-3 text-muted-foreground shrink-0" />}
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// Dashboard para quem está em execução (devolutiva completa)
const SESSION_TYPE_LABELS: Record<string, string> = {
  devolutiva: "Devolutiva",
  followup: "Acompanhamento",
  strategic: "Estratégica",
  other: "Consultoria",
};

function DashboardExecucao({ userName, navigate, company, session }: { userName: string; navigate: any; company: any; session: any }) {
  const { fases, progress, overallProgress, hasTimeline, isLoading: planLoading } = usePlanejamento();
  const { consultingSessions, company: companyDetails } = useCompanyDetails(company?.id);

  // Fetch devolutiva report for score & maturity
  const { data: devolutivaReport } = useQuery({
    queryKey: ["devolutiva-report", company?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("ai_insights")
        .eq("company_id", company!.id)
        .eq("session_type", "devolutiva")
        .not("ai_insights", "is", null)
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.ai_insights as any;
    },
    enabled: !!company?.id,
  });

  // Material statuses for uploaded documents
  const diagnosticSessionId = session?.id || null;
  const { statusMap: materialStatuses } = useMaterialStatuses(diagnosticSessionId);

  // Collect all documents across all pilars with their upload status
  const allDocuments = Object.entries(materiaisPorPilar).flatMap(([pilar, materiais]) =>
    materiais.map(m => {
      const status = materialStatuses.get(m.id);
      return {
        ...m,
        pilar,
        uploaded: status?.type === 'uploaded',
        fileUrl: status?.fileUrl || '',
        fileName: status?.fileName,
      };
    })
  );

  // Current phase derivation
  const currentPhaseIndex = fases.findIndex((fase, i) => {
    const arr = progress[String(i)] || [];
    return !fase.execucoes.every((_, j) => isKpiCompleted(arr[j]));
  });
  const currentPhase = currentPhaseIndex === -1 ? fases.length : currentPhaseIndex + 1;
  const allPhasesComplete = hasTimeline && currentPhaseIndex === -1 && fases.length > 0;

  // Upcoming sessions
  const today = new Date().toISOString().split("T")[0];
  const upcomingSessions = (consultingSessions || [])
    .filter((s: any) => ["scheduled", "confirmed"].includes(s.status) && s.session_date >= today)
    .sort((a: any, b: any) => a.session_date.localeCompare(b.session_date))
    .slice(0, 3);

  // Current phase actions for "Próximas Ações"
  const currentFase = hasTimeline && currentPhaseIndex >= 0 ? fases[currentPhaseIndex] : null;
  const currentFaseProgress = currentFase ? (progress[String(currentPhaseIndex)] || []) : [];

  // Score & maturity from devolutiva ai_insights
  const report = devolutivaReport?.report;
  const score = report?.visao_360?.media_geral ?? report?.resumo_executivo?.nota_media_geral ?? null;
  const maturityLabel = report?.perfil_empresa?.classificacao_geral ?? null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Olá, {userName}
          </h1>
          <Sparkles className="w-5 h-5 text-[#93000E]" />
        </div>
        <p className="text-muted-foreground">
          Acompanhe seu progresso e próximas ações
        </p>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Plano de Implementação */}
        <Card className="bg-[#93000E] border-[#b8001a]">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/70">Plano de Implementação</p>
                <p className="text-2xl font-bold text-white">
                  {hasTimeline ? `${overallProgress}%` : "---"}
                </p>
              </div>
              <Target className="w-8 h-8 text-white/40" />
            </div>
            {hasTimeline && <Progress value={overallProgress} className="h-1.5 mt-3 bg-white/20 [&>div]:bg-white" />}
          </CardContent>
        </Card>

        {/* Score Insight 360º */}
        <Card className="bg-[#686868] border-[#888]">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/70">Score Insight 360º</p>
                <p className="text-2xl font-bold text-white">
                  {score != null ? `${Number(score).toFixed(1)} / 5` : "---"}
                </p>
              </div>
              <BarChart3 className="w-8 h-8 text-white/40" />
            </div>
          </CardContent>
        </Card>

        {/* Nível de Maturidade */}
        <Card className="bg-[#93000E] border-[#b8001a]">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/70">Nível de Maturidade</p>
                <p className="text-xl font-bold text-white">
                  {maturityLabel || "---"}
                </p>
              </div>
              <Layers className="w-8 h-8 text-white/40" />
            </div>
          </CardContent>
        </Card>

        {/* Fase Atual */}
        <Card className="bg-[#686868] border-[#888]">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/70">Fase Atual</p>
                <p className="text-2xl font-bold text-white">
                  {!hasTimeline
                    ? "---"
                    : allPhasesComplete
                      ? "Concluído"
                      : `Fase ${currentPhase} de ${fases.length}`}
                </p>
              </div>
              <Rocket className="w-8 h-8 text-white/40" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Journey History with real dates */}
      <JourneyHistory
        onboardingDate={companyDetails?.onboarding_completed_at
          ? format(new Date(companyDetails.onboarding_completed_at), "dd/MM/yyyy")
          : undefined}
        diagnosticoDate={companyDetails?.diagnostic_completed_at
          ? format(new Date(companyDetails.diagnostic_completed_at), "dd/MM/yyyy")
          : undefined}
        devolutivaDate={companyDetails?.devolutiva_completed_at
          ? format(new Date(companyDetails.devolutiva_completed_at), "dd/MM/yyyy")
          : undefined}
      />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Próximas Ações */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#93000E]" />
                  Próximas Ações
                </CardTitle>
                {hasTimeline && (
                  <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => navigate("/vanguard/planejamento")}>
                    Ver plano completo
                    <ChevronRight className="w-3 h-3" />
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {!hasTimeline ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Clock className="w-10 h-10 text-muted-foreground/50 mb-3" />
                  <p className="text-sm font-medium text-muted-foreground">Aguarde publicação pelo consultor</p>
                  <p className="text-xs text-muted-foreground mt-1">O plano de implementação será disponibilizado em breve.</p>
                </div>
              ) : allPhasesComplete ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <CheckCircle2 className="w-10 h-10 text-[#93000E] mb-3" />
                  <p className="text-sm font-medium text-[#93000E]">Parabéns!</p>
                  <p className="text-xs text-muted-foreground mt-1">Todas as fases do plano foram concluídas.</p>
                </div>
              ) : currentFase ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="secondary" className="text-xs">
                      <GlossaryText>{currentFase.nome || `Fase ${currentPhase}`}</GlossaryText>
                    </Badge>
                    {currentFase.periodo && (
                      <span className="text-xs text-muted-foreground">{currentFase.periodo}</span>
                    )}
                  </div>
                  {currentFase.execucoes.slice(0, 5).map((acao, j) => {
                    const completed = isKpiCompleted(currentFaseProgress[j]);
                    return (
                      <div
                        key={j}
                        className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                          completed ? "bg-[#93000E]/15" : "bg-secondary/50"
                        }`}
                      >
                        {completed ? (
                          <CheckCircle2 className="w-5 h-5 text-[#93000E] shrink-0" />
                        ) : (
                          <Circle className="w-5 h-5 text-muted-foreground shrink-0" />
                        )}
                        <p className={`text-sm font-medium ${completed ? "line-through text-muted-foreground" : ""}`}>
                          <GlossaryText>{acao}</GlossaryText>
                        </p>
                      </div>
                    );
                  })}
                  {currentFase.execucoes.length > 5 && (
                    <p className="text-xs text-muted-foreground text-center mt-2">
                      +{currentFase.execucoes.length - 5} ações restantes
                    </p>
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>

        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Próximas Consultorias */}
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-medium flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#93000E]" />
                Próximas Consultorias
              </CardTitle>
            </CardHeader>
            <CardContent>
              {upcomingSessions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <Calendar className="w-8 h-8 text-muted-foreground/50 mb-2" />
                  <p className="text-sm text-muted-foreground">Nenhuma sessão agendada</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingSessions.map((sess: any) => {
                    const sessionDate = sess.session_date
                      ? format(new Date(sess.session_date + "T00:00:00"), "dd/MM/yyyy (EEEE)", { locale: ptBR })
                      : null;
                    return (
                      <div key={sess.id} className="p-3 rounded-lg bg-secondary/50">
                        <div className="flex items-center gap-2 mb-1">
                          <Video className="w-4 h-4 text-[#93000E]" />
                          <span className="text-sm font-medium">
                            {SESSION_TYPE_LABELS[sess.session_type] || "Consultoria"}
                          </span>
                        </div>
                        {sessionDate && (
                          <p className="text-xs text-[#93000E] font-medium">{sessionDate}</p>
                        )}
                        {sess.start_time && (
                          <p className="text-xs text-muted-foreground">
                            {sess.start_time.slice(0, 5)}{sess.end_time ? ` - ${sess.end_time.slice(0, 5)}` : ""}
                          </p>
                        )}
                        {sess.consultant?.full_name && (
                          <p className="text-xs text-muted-foreground mt-1">Com: {sess.consultant.full_name}</p>
                        )}
                        {sess.meeting_url && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="mt-2 w-full gap-1 text-xs"
                            onClick={() => window.open(sess.meeting_url, "_blank")}
                          >
                            <Video className="w-3 h-3" />
                            Entrar na reunião
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

        </div>
      </div>

      {/* Documentos — full width, collapsible */}
      {allDocuments.length > 0 && (
        <DocumentosCard documents={allDocuments} />
      )}
    </div>
  );
}

// Dashboard para quem ainda está no fluxo inicial
function DashboardOnboarding({ 
  userName, 
  navigate, 
  company,
  overallProgress,
  completedBlocks,
  totalBlocks,
  session
}: { 
  userName: string; 
  navigate: any; 
  company: any;
  overallProgress: number;
  completedBlocks: number;
  totalBlocks: number;
  session: any;
}) {
  const diagnosticoIniciado = session?.status === 'in_progress';
  const hasCompany = !!company;

  // Determinar próximo passo
  const getNextStepInfo = () => {
    if (!hasCompany) {
      return {
        title: "Aguardando vinculação",
        description: "Seu perfil ainda não está vinculado a uma empresa. Entre em contato com o suporte para continuar.",
        icon: Clock,
        iconColor: "from-amber-500 to-yellow-500",
        action: () => {},
        buttonText: "Aguardar",
        disabled: true,
      };
    }

    if (diagnosticoIniciado && overallProgress > 0 && overallProgress < 100) {
      return {
        title: "Continuar Insight 360º",
        description: `Você está com ${overallProgress}% do insight 360º completo. Continue de onde parou!`,
        icon: ClipboardCheck,
        iconColor: "from-violet-500 to-purple-500",
        action: () => navigate("/vanguard/diagnostico"),
        buttonText: "Continuar Insight 360º",
      };
    }

    if (completedBlocks === totalBlocks && totalBlocks > 0) {
      return {
        title: "Ver sua Devolutiva",
        description: "Insight 360º concluído! Confira a análise completa do seu negócio.",
        icon: Target,
        iconColor: "from-emerald-500 to-teal-500",
        action: () => navigate("/vanguard/devolutiva"),
        buttonText: "Ver Devolutiva",
      };
    }

    return {
      title: "Iniciar Insight 360º",
      description: "Responda ao insight 360º completo para receber um plano personalizado para sua empresa.",
      icon: ClipboardCheck,
      iconColor: "from-violet-500 to-purple-500",
      action: () => navigate("/vanguard/diagnostico"),
      buttonText: "Começar Insight 360º",
    };
  };

  const nextStep = getNextStepInfo();

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-semibold tracking-tight">Olá, {userName}</h1>
            <Sparkles className="w-5 h-5 text-amber-400" />
          </div>
          <p className="text-muted-foreground">Bem-vindo à sua jornada de transformação empresarial.</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground mb-1.5">Progresso Geral</p>
          <div className="flex items-center gap-3">
            <Progress value={overallProgress} className="w-32 h-2" />
            <span className="text-lg font-semibold text-primary">{overallProgress}%</span>
          </div>
        </div>
      </div>

      {/* Card de próximo passo */}
      <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-card to-primary/5">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2 text-primary">
            <Rocket className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase tracking-wider">Próximo Passo</span>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${nextStep.iconColor} flex items-center justify-center shrink-0`}>
                <nextStep.icon className="w-7 h-7 text-white" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-semibold"><GlossaryText>{nextStep.title}</GlossaryText></h2>
                <p className="text-sm text-muted-foreground max-w-lg"><GlossaryText>{nextStep.description}</GlossaryText></p>
              </div>
            </div>
            <Button 
              size="lg" 
              onClick={nextStep.action}
              disabled={nextStep.disabled}
              className="gap-2 bg-gradient-to-r from-primary to-amber-500 hover:from-primary/90 hover:to-amber-500/90"
            >
              {nextStep.buttonText}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Status dos pilares - só mostra se já iniciou o diagnóstico */}
      {diagnosticoIniciado && totalBlocks > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-primary" />
              Progresso do Insight 360º
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-lg font-bold text-primary">{completedBlocks}</span>
              </div>
              <div>
                <p className="font-medium">{completedBlocks} de {totalBlocks} pilares concluídos</p>
                <p className="text-sm text-muted-foreground">
                  {completedBlocks === 0 
                    ? "Responda as perguntas para ver seu progresso"
                    : completedBlocks === totalBlocks
                      ? "Parabéns! Diagnóstico completo!"
                      : "Continue respondendo para completar"}
                </p>
              </div>
            </div>
            <Progress value={overallProgress} className="h-2" />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default Dashboard;
