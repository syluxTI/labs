import { useParams, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Clock,
  Users,
  Target,
  FileText,
  CheckCircle2,
  MessageSquareHeart,
  MessageCircle,
  Activity,
  ScrollText,
} from "lucide-react";
import { useCompanyDetails } from "@/hooks/useCompanyDetails";
import { useAuthContext } from "@/contexts/AuthContext";
import { useStaffChatMessages } from "@/hooks/useChatMessages";
import { ClienteHeader } from "@/components/admin/cliente360/ClienteHeader";
import { ClienteKPIs } from "@/components/admin/cliente360/ClienteKPIs";
import { getJourneyProgress } from "@/lib/journey-status";
import { ClienteDiagnostico } from "@/components/admin/cliente360/ClienteDiagnostico";
import { ClienteTimeline } from "@/components/admin/cliente360/ClienteTimeline";
import { ClienteTarefas } from "@/components/admin/cliente360/ClienteTarefas";
import { ClienteNotas } from "@/components/admin/cliente360/ClienteNotas";
import { ClienteEquipe } from "@/components/admin/cliente360/ClienteEquipe";
import { ClienteChat } from "@/components/admin/cliente360/ClienteChat";
import { ClienteRespostas } from "@/components/admin/cliente360/ClienteRespostas";
import { ClienteRelatorios } from "@/components/admin/cliente360/ClienteRelatorios";
import { AtasReuniaoSection } from "@/components/meeting-ata/AtasReuniaoSection";
import { ClienteNps } from "@/components/admin/cliente360/ClienteNps";
import { ClientePlanejamento } from "@/components/admin/cliente360/ClientePlanejamento";
import { ClienteHealth } from "@/components/admin/cliente360/ClienteHealth";
import { ChurnDialog } from "@/components/admin/cliente360/ChurnDialog";
import { toast } from "sonner";

const CONSULTOR_EDITA_EQUIPE = ["consultant"] as const;

export default function ConsultorEmpresaDetalhe() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [churnDialog, setChurnDialog] = useState<{ open: boolean; mode: 'churn' | 'reactivate' }>({
    open: false,
    mode: 'churn',
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  const { user, isCS } = useAuthContext();
  // Equipe Responsável: CS troca consultor e CS; consultor troca só o consultor.
  const equipeEditavel = isCS ? undefined : CONSULTOR_EDITA_EQUIPE;
  const {
    company,
    contacts,
    clientWhatsapp,
    team,
    tasks,
    timeline,
    notes,
    diagnosticSession,
    consultingSessions,
    isLoading,
    addTask,
    updateTask,
    addNote,
    registerChurn,
    isRegisteringChurn,
    reactivateCompany,
    isReactivating,
  } = useCompanyDetails(id);

  const handleChurnConfirm = async (reason?: string) => {
    if (churnDialog.mode === 'churn') {
      await registerChurn({ reason, actorId: user?.id });
    } else {
      await reactivateCompany({ actorId: user?.id });
    }
    setChurnDialog((s) => ({ ...s, open: false }));
  };

  const { unreadCount: chatUnreadCount } = useStaffChatMessages(id);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!company) {
    return (
      <div className="flex items-center justify-center h-96">
        <p className="text-muted-foreground">Empresa não encontrada</p>
      </div>
    );
  }

  const primaryContact = contacts.find(c => c.is_primary) || contacts[0];
  const diagnosticScore = diagnosticSession?.overall_score ?? null;
  const diagnosticStatus = diagnosticSession?.status ?? 'not_started';
  const sessionsLast30Days = consultingSessions.filter(s => {
    const sessionDate = new Date(s.session_date);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    return sessionDate >= thirtyDaysAgo && s.status === 'completed';
  }).length;
  const totalHours = consultingSessions.filter(s => s.status === 'completed').length;
  const journeyProgress = getJourneyProgress(company.journey_status);

  const handleAddTask = async (title: string) => {
    if (!user?.id) return;
    try {
      await addTask({
        company_id: company.id,
        title,
        description: null,
        status: 'pending',
        priority: 'medium',
        due_date: null,
        assigned_to: user.id,
        created_by: user.id,
      });
      toast.success('Tarefa adicionada');
    } catch {
      toast.error('Erro ao adicionar tarefa');
    }
  };

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    try {
      await updateTask({
        id: taskId,
        status: completed ? 'completed' : 'pending',
        completed_at: completed ? new Date().toISOString() : null,
      });
    } catch {
      toast.error('Erro ao atualizar tarefa');
    }
  };

  const handleAddNote = async (content: string, noteType: string) => {
    if (!user?.id) return;
    try {
      await addNote({
        company_id: company.id,
        content,
        note_type: noteType as 'general' | 'meeting' | 'call' | 'important' | 'followup',
        is_pinned: false,
        created_by: user.id,
      });
      toast.success('Nota adicionada');
    } catch {
      toast.error('Erro ao adicionar nota');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top bar: Voltar */}
      <div className="flex items-center">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(-1)}
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Button>
      </div>

      <ClienteHeader
        company={company}
        primaryContact={primaryContact ? {
          name: primaryContact.name,
          email: primaryContact.email,
          phone: primaryContact.phone,
        } : undefined}
        whatsapp={clientWhatsapp}
        onRegisterChurn={isCS ? () => setChurnDialog({ open: true, mode: 'churn' }) : undefined}
        onReactivate={isCS ? () => setChurnDialog({ open: true, mode: 'reactivate' }) : undefined}
      />

      {isCS && (
        <ChurnDialog
          open={churnDialog.open}
          onOpenChange={(open) => setChurnDialog((s) => ({ ...s, open }))}
          mode={churnDialog.mode}
          companyName={company.trading_name || company.name}
          loading={isRegisteringChurn || isReactivating}
          onConfirm={handleChurnConfirm}
        />
      )}

      <ClienteKPIs
        diagnosticScore={diagnosticScore}
        diagnosticStatus={diagnosticStatus}
        totalSessions={consultingSessions.length}
        sessionsLast30Days={sessionsLast30Days}
        totalHours={totalHours}
        journeyProgress={journeyProgress}
      />

      {/* Main Content with Tabs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Main Tabs */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="timeline" className="space-y-4">
            <TabsList className="grid grid-cols-10 w-full">
              <TabsTrigger value="timeline" className="gap-1 text-xs">
                <Clock className="w-3 h-3" />
                Timeline
              </TabsTrigger>
              <TabsTrigger value="relatorios" className="gap-1 text-xs">
                <FileText className="w-3 h-3" />
                Documentos
              </TabsTrigger>
              <TabsTrigger value="atas" className="gap-1 text-xs">
                <ScrollText className="w-3 h-3" />
                Atas
              </TabsTrigger>
              <TabsTrigger value="planejamento" className="gap-1 text-xs">
                <Target className="w-3 h-3" />
                Planejamento
              </TabsTrigger>
              <TabsTrigger value="chat" className="gap-1 text-xs relative">
                <MessageCircle className="w-3 h-3" />
                Chat
                {chatUnreadCount > 0 && (
                  <Badge variant="destructive" className="ml-1 h-4 min-w-4 flex items-center justify-center text-[9px] px-1">
                    {chatUnreadCount}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="diagnostico" className="gap-1 text-xs">
                <Target className="w-3 h-3" />
                Insight 360°
              </TabsTrigger>
              <TabsTrigger value="nps" className="gap-1 text-xs">
                <MessageSquareHeart className="w-3 h-3" />
                NPS
              </TabsTrigger>
              <TabsTrigger value="health" className="gap-1 text-xs">
                <Activity className="w-3 h-3" />
                Health
              </TabsTrigger>
              <TabsTrigger value="notas" className="gap-1 text-xs">
                <FileText className="w-3 h-3" />
                Notas
              </TabsTrigger>
              <TabsTrigger value="equipe" className="gap-1 text-xs">
                <Users className="w-3 h-3" />
                Equipe
              </TabsTrigger>
            </TabsList>

            <TabsContent value="timeline">
              <ClienteTimeline
                events={timeline}
                diagnosticSession={diagnosticSession ? {
                  id: diagnosticSession.id,
                  status: diagnosticSession.status,
                  overall_score: diagnosticSession.overall_score,
                  maturity_level: diagnosticSession.maturity_level,
                  started_at: diagnosticSession.started_at,
                  completed_at: diagnosticSession.completed_at,
                  diagnostic: diagnosticSession.diagnostic,
                } : undefined}
                consultingSessions={consultingSessions}
              />
            </TabsContent>

            <TabsContent value="relatorios">
              <ClienteRelatorios
                companyId={company.id}
                companyName={company.trading_name || company.name}
                readOnly={isCS}
              />
            </TabsContent>

            <TabsContent value="atas">
              <AtasReuniaoSection
                companyId={company.id}
                companyName={company.trading_name || company.name}
                readOnly={isCS}
              />
            </TabsContent>

            <TabsContent value="planejamento">
              <ClientePlanejamento companyId={company.id} />
            </TabsContent>

            <TabsContent value="chat">
              <ClienteChat
                companyId={company.id}
                companyName={company.trading_name || company.name}
              />
            </TabsContent>

            <TabsContent value="diagnostico">
              <div className="space-y-6">
                <ClienteDiagnostico
                  session={diagnosticSession ? {
                    id: diagnosticSession.id,
                    status: diagnosticSession.status,
                    overall_score: diagnosticSession.overall_score,
                    maturity_level: diagnosticSession.maturity_level,
                    started_at: diagnosticSession.started_at,
                    completed_at: diagnosticSession.completed_at,
                    diagnostic: diagnosticSession.diagnostic,
                  } : null}
                  companyId={company?.id}
                />
                <ClienteRespostas
                  sessionId={diagnosticSession?.id}
                  companyName={company.trading_name || company.name}
                />
              </div>
            </TabsContent>

            <TabsContent value="nps">
              <ClienteNps companyId={company.id} />
            </TabsContent>

            <TabsContent value="health">
              <ClienteHealth companyId={company.id} />
            </TabsContent>

            <TabsContent value="notas">
              <ClienteNotas
                notes={notes}
                onAddNote={handleAddNote}
              />
            </TabsContent>

            <TabsContent value="equipe">
              {/* CS redistribui carteira: troca consultor e CS responsável, igual
                  ao admin. Consultor troca só o consultor responsável. */}
              <ClienteEquipe
                team={team}
                companyId={company.id}
                companyName={company.name}
                editableRoles={equipeEditavel}
              />
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column - Quick Actions */}
        <div className="space-y-4">
          <ClienteTarefas
            tasks={tasks.slice(0, 5)}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
          />
          <ClienteEquipe
            team={team}
            companyId={company.id}
            companyName={company.name}
            editableRoles={equipeEditavel}
          />
        </div>
      </div>
    </div>
  );
}
