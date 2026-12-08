import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Compass,
  FileCheck,
  FileText,
  Flag,
  Folder,
  KanbanSquare,
  Layers,
  LineChart,
  ListChecks,
  Map as MapIcon,
  Navigation,
  MessagesSquare,
  TreePine,
  TrendingUp,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import { CorePanel } from "@/components/core/ui/CorePanel";

/**
 * Navegador do engagement — todos os atalhos de fase e ferramentas do
 * consultor em um só lugar. Substitui a aba "Navegador" que ficava dentro
 * do portal do cliente (EngagementDetail); aqui o console inteiro é
 * staff-only, então não há gating por item.
 */
export function ConsoleNavegador({
  engagementId,
  toolsBase,
}: {
  engagementId: string;
  /** Base das ferramentas do consultor dentro da seção Empresas. */
  toolsBase: string;
}) {
  // Páginas do portal do cliente (o staff abre para ver o que o cliente vê).
  const base = `/core/engagements/${engagementId}`;
  return (
    <CorePanel
      icon={Navigation}
      title="Navegador"
      description="Atalhos para todas as telas e ferramentas do ciclo."
      bodyClassName="grid grid-cols-1 gap-2 md:grid-cols-2"
    >
        <NavGroup label="Fase 1 — Imersão" />
        <QuickLink icon={FileCheck} label="Termo de Alinhamento" to={`${base}/termo`} />
        <QuickLink
          icon={MessagesSquare}
          label="Imersão (entrevistas + documentos + líderes)"
          to={`${base}/imersao`}
        />
        <QuickLink icon={UserPlus} label="Gerenciar líderes" to={`${base}/lideres`} />
        <QuickLink icon={Folder} label="Documentos do negócio" to={`${base}/documentos`} />
        <QuickLink
          icon={MapIcon}
          label="Diagnóstico Inicial (Mapa de Sistemas)"
          to={`${base}/diagnostico-inicial`}
        />
        <QuickLink
          icon={ClipboardList}
          label="Checklist de Maturidade"
          to={`${base}/diagnostico`}
        />
        <QuickLink
          icon={ListChecks}
          label="Matrizes (Coerência + Validação)"
          to={`${toolsBase}/matrizes`}
        />
        <NavGroup label="Fases 2–4" />
        <QuickLink
          icon={TrendingUp}
          label="Fase 2 — Score de Maturidade"
          to={`${base}/score-maturidade`}
        />
        <QuickLink
          icon={FileText}
          label="Fase 2 — Diagnóstico Estrutural"
          to={`${toolsBase}/diagnostico-estrutural`}
        />
        <QuickLink
          icon={Compass}
          label="Fase 3 — Priorização + Mapa de Decisão (editor)"
          to={`${toolsBase}/priorizacao/editor`}
        />
        <QuickLink
          icon={TreePine}
          label="Fase 3 — Árvore de Problema"
          to={`${toolsBase}/arvore-problema`}
        />
        <QuickLink
          icon={Layers}
          label="Fase 4 — Arquitetura (OKR, KPIs, RACI, Plano — editor)"
          to={`${toolsBase}/arquitetura/editor`}
        />
        <NavGroup label="Fases 5–6" />
        <QuickLink
          icon={CalendarClock}
          label="Fase 5 — Execução Guiada (atas)"
          to={`${base}/execucao`}
        />
        <QuickLink
          icon={KanbanSquare}
          label="Fase 5 — Plano de Execução"
          to={`${base}/kanban`}
        />
        <QuickLink
          icon={ListChecks}
          label="Fase 5 — Checklists de Tarefas"
          to={`${base}/checklists`}
        />
        <QuickLink
          icon={BookOpen}
          label="Fase 5 — Guia de Implementação"
          to={`${base}/guia-implementacao`}
        />
        <QuickLink
          icon={LineChart}
          label="Fase 5 — Controle (dashboard de KPIs)"
          to={`${base}/controle`}
        />
        <QuickLink
          icon={LineChart}
          label="Fase 5 — Relatório de Evolução"
          to={`${base}/relatorio-evolucao`}
        />
        <QuickLink
          icon={CalendarClock}
          label="Fase 5 — Registro de Reuniões"
          to={`${toolsBase}/registro-reunioes`}
        />
        <QuickLink
          icon={Flag}
          label="Fase 6 — Consolidação (relatório final + NPS)"
          to={`${base}/consolidacao`}
        />
        <QuickLink
          icon={TrendingUp}
          label="Fase 6 — Comparativo Final"
          to={`${base}/comparativo-final`}
        />
        <QuickLink
          icon={Award}
          label="Fase 6 — Score Final CORE"
          to={`${base}/score-final`}
        />
        <QuickLink
          icon={Compass}
          label="Fase 6 — Direcionamento (próximo ciclo)"
          to={`${toolsBase}/direcionamento`}
        />
    </CorePanel>
  );
}

function NavGroup({ label }: { label: string }) {
  return (
    <p className="pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground md:col-span-2">
      {label}
    </p>
  );
}

function QuickLink({
  icon: Icon,
  label,
  to,
}: {
  icon: LucideIcon;
  label: string;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="group flex min-w-0 items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:border-primary/40 hover:bg-muted/50"
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
      <span className="min-w-0 text-sm">{label}</span>
    </Link>
  );
}
