import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  Clock,
  Users,
  Target,
  FileText,
  CheckCircle2,
  MessageSquareHeart,
  ContactRound,
  ScrollText,
} from "lucide-react";
import { useCompanyDetails } from "@/hooks/useCompanyDetails";
import { useAuth } from "@/hooks/useAuth";
import { useAuthContext } from "@/contexts/AuthContext";
import { ClienteHeader } from "@/components/admin/cliente360/ClienteHeader";
import { ImpersonateClientButton } from "@/components/admin/cliente360/ImpersonateClientButton";
import { ClienteKPIs } from "@/components/admin/cliente360/ClienteKPIs";
import { ClienteTimeline } from "@/components/admin/cliente360/ClienteTimeline";
import { ClienteTarefas } from "@/components/admin/cliente360/ClienteTarefas";
import { ClienteNotas } from "@/components/admin/cliente360/ClienteNotas";
import { ClienteEquipe } from "@/components/admin/cliente360/ClienteEquipe";
import { ClienteDiagnostico } from "@/components/admin/cliente360/ClienteDiagnostico";
import { ClienteRespostas } from "@/components/admin/cliente360/ClienteRespostas";
import { ClienteRelatorios } from "@/components/admin/cliente360/ClienteRelatorios";
import { AtasReuniaoSection } from "@/components/meeting-ata/AtasReuniaoSection";
import { ClienteNps } from "@/components/admin/cliente360/ClienteNps";
import { ClientePlanejamento } from "@/components/admin/cliente360/ClientePlanejamento";
import { ClienteContatos } from "@/components/admin/cliente360/ClienteContatos";
import { ChurnDialog } from "@/components/admin/cliente360/ChurnDialog";
import { differenceInDays } from "date-fns";

const AdminEmpresaDetalhe = () => {
  const { id: companyId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin } = useAuthContext();
  const [churnDialog, setChurnDialog] = useState<{ open: boolean; mode: 'churn' | 'reactivate' }>({
    open: false,
    mode: 'churn',
  });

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
  } = useCompanyDetails(companyId);

  const handleChurnConfirm = async (reason?: string) => {
    if (churnDialog.mode === 'churn') {
      await registerChurn({ reason, actorId: user?.id });
    } else {
      await reactivateCompany({ actorId: user?.id });
    }
    setChurnDialog((s) => ({ ...s, open: false }));
  };

  const handleAddTask = async (title: string) => {
    if (!companyId || !user) return;
    await addTask({
      company_id: companyId,
      title,
      description: null,
      status: 'pending',
      priority: 'medium',
      due_date: null,
      assigned_to: null,
      created_by: user.id,
    });
  };

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    await updateTask({
      id: taskId,
      status: completed ? 'completed' : 'pending',
      completed_at: completed ? new Date().toISOString() : null,
    });
  };

  const handleAddNote = async (content: string, noteType: string) => {
    if (!companyId || !user) return;
    await addNote({
      company_id: companyId,
      content,
      note_type: noteType as 'general' | 'meeting' | 'call' | 'important' | 'followup',
      is_pinned: false,
      created_by: user.id,
    });
  };

  // Calculate KPIs
  const primaryContact = contacts.find(c => c.is_primary) || contacts[0];
  const totalSessions = consultingSessions.length;
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const sessionsLast30Days = consultingSessions.filter(
    s => new Date(s.session_date) >= thirtyDaysAgo
  ).length;
  
  // Estimate total hours (1h per session)
  const totalHours = totalSessions;

  // Calculate journey progress
  const calculateJourneyProgress = () => {
    if (!company) return 0;
    let progress = 0;
    if (company.onboarding_completed_at) progress += 33;
    if (company.diagnostic_completed_at) progress += 33;
    if (company.devolutiva_completed_at) progress += 34;
    return progress;
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!company) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Empresa não encontrada</p>
        <Button variant="outline" onClick={() => navigate('/vanguard')} className="mt-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar para Empresas
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top bar: back + admin login-as-client */}
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(-1)}
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Button>

        {isAdmin && (
          <ImpersonateClientButton
            companyId={company.id}
            companyName={company.trading_name || company.name}
          />
        )}
      </div>

      {/* Header */}
      <ClienteHeader
        company={company}
        primaryContact={primaryContact ? {
          name: primaryContact.name,
          email: primaryContact.email,
          phone: primaryContact.phone,
        } : undefined}
        whatsapp={clientWhatsapp}
        onRegisterChurn={() => setChurnDialog({ open: true, mode: 'churn' })}
        onReactivate={() => setChurnDialog({ open: true, mode: 'reactivate' })}
      />

      <ChurnDialog
        open={churnDialog.open}
        onOpenChange={(open) => setChurnDialog((s) => ({ ...s, open }))}
        mode={churnDialog.mode}
        companyName={company.trading_name || company.name}
        loading={isRegisteringChurn || isReactivating}
        onConfirm={handleChurnConfirm}
      />

      {/* KPIs */}
      <ClienteKPIs
        diagnosticScore={diagnosticSession?.overall_score ?? null}
        diagnosticStatus={diagnosticSession?.status || 'not_started'}
        totalSessions={totalSessions}
        sessionsLast30Days={sessionsLast30Days}
        totalHours={totalHours}
        journeyProgress={calculateJourneyProgress()}
      />

      {/* Main Content with Tabs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Main Tabs */}
        <div className="lg:col-span-2">
          <Tabs defaultValue={isAdmin ? "contatos" : "timeline"} className="space-y-4">
            <TabsList className={isAdmin ? "grid grid-cols-10 w-full" : "grid grid-cols-9 w-full"}>
              {isAdmin && (
                <TabsTrigger value="contatos" className="gap-1 text-xs">
                  <ContactRound className="w-3 h-3" />
                  Contatos
                </TabsTrigger>
              )}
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
              <TabsTrigger value="equipe" className="gap-1 text-xs">
                <Users className="w-3 h-3" />
                Equipe
              </TabsTrigger>
              <TabsTrigger value="diagnostico" className="gap-1 text-xs">
                <Target className="w-3 h-3" />
                Insight 360°
              </TabsTrigger>
              <TabsTrigger value="nps" className="gap-1 text-xs">
                <MessageSquareHeart className="w-3 h-3" />
                NPS
              </TabsTrigger>
              <TabsTrigger value="notas" className="gap-1 text-xs">
                <FileText className="w-3 h-3" />
                Notas
              </TabsTrigger>
              <TabsTrigger value="tarefas" className="gap-1 text-xs">
                <CheckCircle2 className="w-3 h-3" />
                Tarefas
              </TabsTrigger>
            </TabsList>

            {isAdmin && (
              <TabsContent value="contatos">
                <ClienteContatos contacts={contacts as any} company={company} />
              </TabsContent>
            )}

            <TabsContent value="timeline">
              <ClienteTimeline events={timeline} />
            </TabsContent>

            <TabsContent value="relatorios">
              <ClienteRelatorios
                companyId={company.id}
                companyName={company.trading_name || company.name}
              />
            </TabsContent>

            <TabsContent value="atas">
              <AtasReuniaoSection
                companyId={company.id}
                companyName={company.trading_name || company.name}
              />
            </TabsContent>

            <TabsContent value="planejamento">
              <ClientePlanejamento companyId={company.id} />
            </TabsContent>

            <TabsContent value="equipe">
              <ClienteEquipe team={team} companyId={companyId} companyName={company.name} />
            </TabsContent>

            <TabsContent value="diagnostico">
              <div className="space-y-6">
                <ClienteDiagnostico session={diagnosticSession} companyId={companyId} />
                <ClienteRespostas
                  sessionId={diagnosticSession?.id}
                  companyName={company.trading_name || company.name}
                />
              </div>
            </TabsContent>

            <TabsContent value="nps">
              <ClienteNps companyId={company.id} />
            </TabsContent>

            <TabsContent value="notas">
              <ClienteNotas notes={notes} onAddNote={handleAddNote} />
            </TabsContent>

            <TabsContent value="tarefas">
              <ClienteTarefas
                tasks={tasks}
                onAddTask={handleAddTask}
                onToggleTask={handleToggleTask}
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
          <ClienteEquipe team={team} companyId={companyId} companyName={company.name} />
        </div>
      </div>
    </div>
  );
};

export default AdminEmpresaDetalhe;
