import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CreditCard,
  Eye,
  LayoutDashboard,
  Lock,
  LockOpen,
  Sparkles,
  User,
  Users,
  Ticket,
  Wrench,
} from 'lucide-react';
import type { ProgramBlock, ProgramDay } from '@/data/maestro/types';
import { MAESTRO_TOOLS, type ToolDef } from '@/data/maestro/tools';
import { useProgramState } from '@/hooks/maestro/useProgramState';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { useMaestroProgram } from '@/hooks/maestro/useMaestroProgram';
import { useCompletedActivities } from '@/hooks/maestro/useCompletedActivities';
import { toLinearPosition, isModuleUnlocked, isToolUnlocked } from '@/data/maestro/unlock-utils';
import { estimateBlocoMinutes, countInteractiveBlocks } from '@/data/maestro/reading-time';
import {
  PLAYBOOK_ACTIVITY_KEY,
  PLAYBOOK_SOURCE_COUNT,
  PLAYBOOK_SOURCE_KEYS,
} from '@/lib/maestro/playbook-sources';
import { PlaybookPanel } from '@/components/maestro/playbook/PlaybookPanel';
import { PlanejamentoPanel } from '@/components/maestro/planejamento/PlanejamentoPanel';
import { DashboardPanel } from '@/components/maestro/dashboard/DashboardPanel';
import { MetricasPanel } from '@/components/maestro/metricas/MetricasPanel';
// BusinessMindMapSection is preserved (file kept) but no longer rendered on
// the dashboard — the radial mind map will come back later. Today the same
// toggle slot points at the persona-scoped checklist.
import { PersonaPanel } from '@/components/maestro/PersonaPanel';
import { MyPlanCard } from '@/components/maestro/MyPlanCard';
import { BlocoCard } from '@/components/maestro/BlocoCard';

// Single red gradient used for every bloco's top accent strip — keeps the
// grid visually cohesive and on-brand rather than rainbow-cycled.
const ACCENT_GRADIENT = 'from-primary via-primary/70 to-primary/30';

// O Dashboard é a aba default: o aluno cai primeiro na leitura do próprio negócio
// (onde está, o que avançou, a diferença entre seguir e não seguir o material)
// e só depois no conteúdo programático.
const DASHBOARD_TAB = 'dashboard' as const;
const TOOLS_TAB = 'tools' as const;
const PLAYBOOK_TAB = 'playbook' as const;
const PLANEJAMENTO_TAB = 'planejamento' as const;
// Métricas: conexão com Meta Business / Google Ads / GA4 cruzada com o Dashboard.
const METRICAS_TAB = 'metricas' as const;
// Same slot the radial mind map used to occupy — kept the constant name so
// nothing downstream had to change. Renders ActivityChecklist for now.
const MAPA_TAB = 'mapa' as const;
type TabValue =
  | number
  | typeof DASHBOARD_TAB
  | typeof TOOLS_TAB
  | typeof PLAYBOOK_TAB
  | typeof PLANEJAMENTO_TAB
  | typeof METRICAS_TAB
  | typeof MAPA_TAB;

export default function MaestroDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabValue>(DASHBOARD_TAB);
  const isDashboardTab = activeTab === DASHBOARD_TAB;
  const isToolsTab = activeTab === TOOLS_TAB;
  const isPlaybookTab = activeTab === PLAYBOOK_TAB;
  const isPlanejamentoTab = activeTab === PLANEJAMENTO_TAB;
  const isMetricasTab = activeTab === METRICAS_TAB;
  const isMapaTab = activeTab === MAPA_TAB;
  const maestroProgram = useMaestroProgram();
  const day =
    isDashboardTab || isToolsTab || isPlaybookTab || isPlanejamentoTab || isMetricasTab || isMapaTab
      ? null
      : maestroProgram[activeTab as number];
  const programState = useProgramState();
  const { isMaestroAdmin } = useMaestroRole();

  return (
    <div className="max-w-7xl mx-auto space-y-10">
      {/* Header — empilha no mobile: os botões (shrink-0) esmagariam a
          coluna do título/texto numa largura de celular. */}
      <div className="flex flex-col md:flex-row items-start md:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary mb-2">
            {isDashboardTab ? 'Painel do seu negócio' : isMetricasTab ? 'Métricas conectadas' : 'Conteúdo Programático'}
          </p>
          <h2 className="text-3xl font-bold">
            {isDashboardTab ? (
              <>
                Onde você <span className="text-primary">está</span>
              </>
            ) : isMetricasTab ? (
              <>
                Seus números <span className="text-primary">reais</span>
              </>
            ) : (
              <>
                O que você vai <span className="text-primary">aprender</span>
              </>
            )}
          </h2>
          <p className="text-muted-foreground mt-2">
            {isDashboardTab
              ? 'Seu estágio hoje, o que avançou desde a primeira medição e o que muda nos próximos 12 meses seguindo — ou não — o material.'
              : isMetricasTab
              ? 'Conecte o Meta Business, o Google Ads ou o GA4 da empresa e veja o que a plataforma mede ao lado do que você declarou no Maestro.'
              : '5 manuais para dominar o sistema BRL Turbo. Da fundação de IA e marca à implementação prática no seu negócio.'}
          </p>
        </div>
        <div className="flex items-center gap-2 md:shrink-0 flex-wrap md:justify-end">
          <Button
            variant={isMapaTab ? 'default' : 'outline'}
            size="sm"
            className="gap-2"
            onClick={() => setActiveTab(isMapaTab ? 0 : MAPA_TAB)}
            aria-pressed={isMapaTab}
          >
            <User className="w-4 h-4" />
            Persona
          </Button>
          {isMaestroAdmin && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => navigate('/maestro/admin/turing-test')}
              >
                <Sparkles className="w-4 h-4" />
                Testar Turing
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => navigate('/maestro/admin/events')}
              >
                <Ticket className="w-4 h-4" />
                Eventos
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => navigate('/maestro/admin/usuarios')}
              >
                <Users className="w-4 h-4" />
                Usuários
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => navigate('/maestro/admin/assinaturas')}
              >
                <CreditCard className="w-4 h-4" />
                Assinaturas
              </Button>
            </>
          )}
        </div>
      </div>

      <MyPlanCard />

      {!isMapaTab && !isDashboardTab && (
        <PlaybookBanner onSelect={() => setActiveTab(PLAYBOOK_TAB)} isAdmin={isMaestroAdmin} />
      )}

      {/* Tabs — 5 manuais + Ferramentas + Playbook. Hidden when the
          Persona panel is active so the swap reads as a focused view. */}
      {!isMapaTab && (
      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => setActiveTab(DASHBOARD_TAB)}
          className={`inline-flex items-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
            isDashboardTab
              ? 'bg-primary border-primary text-primary-foreground'
              : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
          }`}
        >
          <LayoutDashboard className="w-3.5 h-3.5" />
          Dashboard
        </button>
        {maestroProgram.map((d, i) => (
          <button
            key={d.day}
            onClick={() => setActiveTab(i)}
            className={`rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
              activeTab === i
                ? 'bg-primary border-primary text-primary-foreground'
                : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
            }`}
          >
            {d.tabLabel}
          </button>
        ))}
        <button
          onClick={() => setActiveTab(TOOLS_TAB)}
          className={`inline-flex items-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
            isToolsTab
              ? 'bg-primary border-primary text-primary-foreground'
              : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
          }`}
        >
          Ferramentas
        </button>
        <button
          onClick={() => setActiveTab(PLAYBOOK_TAB)}
          className={`inline-flex items-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
            isPlaybookTab
              ? 'bg-primary border-primary text-primary-foreground'
              : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5" />
          Playbook
        </button>
        <button
          onClick={() => setActiveTab(PLANEJAMENTO_TAB)}
          className={`inline-flex items-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
            isPlanejamentoTab
              ? 'bg-primary border-primary text-primary-foreground'
              : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5" />
          Planejamento
        </button>
        <button
          onClick={() => setActiveTab(METRICAS_TAB)}
          className={`inline-flex items-center gap-1.5 rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
            isMetricasTab
              ? 'bg-primary border-primary text-primary-foreground'
              : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Métricas
        </button>
      </div>
      )}

      {/* Active panel */}
      {isMapaTab ? (
        <PersonaPanel />
      ) : isDashboardTab ? (
        <DashboardPanel onSelectTab={(tab) => setActiveTab(tab as TabValue)} />
      ) : isMetricasTab ? (
        <MetricasPanel />
      ) : isPlanejamentoTab ? (
        <PlanejamentoPanel />
      ) : isPlaybookTab ? (
        <PlaybookPanel />
      ) : isToolsTab ? (
        <ToolsPanel
          navigate={navigate}
          unlockedTools={programState.unlockedTools}
          justUnlockedToolId={programState.justUnlockedToolId}
          isAdmin={isMaestroAdmin}
          onToggleTool={programState.toggleTool}
          isTogglingTool={programState.isTogglingTool}
        />
      ) : (
        <DayPanel
          day={day!}
          navigate={navigate}
          unlockedModules={programState.unlockedModules}
          justUnlockedPosition={programState.justUnlockedPosition}
          isAdmin={isMaestroAdmin}
          onToggleModule={programState.toggleModule}
          isTogglingModule={programState.isTogglingModule}
        />
      )}
    </div>
  );
}

interface DayPanelProps {
  day: ProgramDay;
  navigate: ReturnType<typeof useNavigate>;
  unlockedModules: Set<number>;
  justUnlockedPosition: number | null;
  isAdmin: boolean;
  onToggleModule?: (position: number) => void;
  isTogglingModule: boolean;
}

function DayPanel({
  day,
  navigate,
  unlockedModules,
  justUnlockedPosition,
  isAdmin,
  onToggleModule,
  isTogglingModule,
}: DayPanelProps) {
  const { resolved } = useCompletedActivities();

  const blocoConcluido = (bloco: ProgramBlock) => {
    const keys = bloco.blocks
      .filter((b): b is Extract<typeof b, { type: 'activity' }> => b.type === 'activity')
      .map((b) => b.activity_key);
    return keys.length > 0 && keys.every((k) => resolved.has(k));
  };

  const handleCardClick = (bloco: ProgramBlock) => {
    if (isAdmin || blocoConcluido(bloco)) return;
    if (isModuleUnlocked(day.day, bloco.id, unlockedModules)) {
      navigate(`/maestro/dia/${day.day}/bloco/${bloco.id}`);
    }
  };

  const handleToggleBlock = (bloco: ProgramBlock) => {
    onToggleModule?.(toLinearPosition(day.day, bloco.id));
  };

  return (
    <>
      <div className="flex flex-col lg:flex-row gap-8 lg:gap-12">
        {/* Left — sticky hero (unchanged layout) */}
        <div className="lg:w-[320px] lg:shrink-0 lg:sticky lg:top-24 lg:self-start space-y-1">
          <span className="text-8xl font-black leading-none text-muted-foreground/10 select-none">
            {String(day.day).padStart(2, '0')}
          </span>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Manual {day.day}
          </p>
          <h3 className="text-2xl font-bold">{day.title}</h3>
          <p className="text-sm text-muted-foreground leading-relaxed pt-2">
            {day.heroDescription}
          </p>

          <div className="flex gap-8 pt-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Horário
              </p>
              <p className="text-sm font-medium">{day.horario}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Foco
              </p>
              <p className="text-sm font-medium">{day.foco}</p>
            </div>
          </div>
        </div>

        {/* Right — bloco cards grid (same 2-column layout as before) */}
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {day.blocos.map((bloco) => {
            const position = toLinearPosition(day.day, bloco.id);
            const unlocked = isModuleUnlocked(day.day, bloco.id, unlockedModules);
            const isJustUnlocked = justUnlockedPosition === position;

            return (
              <BlocoCard
                key={bloco.id}
                day={day}
                bloco={bloco}
                unlocked={unlocked}
                completed={blocoConcluido(bloco)}
                isJustUnlocked={isJustUnlocked}
                isAdmin={isAdmin}
                onClick={() => handleCardClick(bloco)}
                onViewContent={() => navigate(`/maestro/dia/${day.day}/bloco/${bloco.id}`)}
                onToggleBlock={() => handleToggleBlock(bloco)}
                isToggling={isTogglingModule}
              />
            );
          })}
        </div>
      </div>

    </>
  );
}

// ─── Tools tab ─────────────────────────────────────────────────────

/**
 * Shown when the "Ferramentas" tab is active. Mirrors the DayPanel layout —
 * sticky left hero describing the Ferramentas, right-side grid of tool cards
 * rendered with the same BlocoCard visual (per-tool lock + admin controls).
 */
function ToolsPanel({
  navigate,
  unlockedTools,
  justUnlockedToolId,
  isAdmin,
  onToggleTool,
  isTogglingTool,
}: {
  navigate: ReturnType<typeof useNavigate>;
  unlockedTools: Set<number>;
  justUnlockedToolId: number | null;
  isAdmin: boolean;
  onToggleTool?: (toolId: number) => void;
  isTogglingTool: boolean;
}) {
  return (
    <div className="flex flex-col lg:flex-row gap-8 lg:gap-12">
      {/* Left — sticky hero */}
      <div className="lg:w-[320px] lg:shrink-0 lg:sticky lg:top-24 lg:self-start space-y-1">
        <span className="text-8xl font-black leading-none text-muted-foreground/10 select-none">
          FF
        </span>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Caixa de Ferramentas
        </p>
        <h3 className="text-2xl font-bold">Ferramentas</h3>
        <p className="text-sm text-muted-foreground leading-relaxed pt-2">
          Análises com Maestro e biblioteca de prompts — use a qualquer momento, independente
          de onde você está no curso.
        </p>
      </div>

      {/* Right — tool cards grid */}
      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {MAESTRO_TOOLS.map((tool) => {
          const unlocked = isToolUnlocked(tool.id, unlockedTools);
          const isJustUnlocked = justUnlockedToolId === tool.id;
          return (
            <ToolCard
              key={tool.id}
              tool={tool}
              unlocked={unlocked}
              isJustUnlocked={isJustUnlocked}
              isAdmin={isAdmin}
              onClick={() => navigate(tool.path)}
              onViewContent={() => navigate(tool.path)}
              onToggleTool={() => onToggleTool?.(tool.id)}
              isToggling={isTogglingTool}
            />
          );
        })}
      </div>
    </div>
  );
}

interface ToolCardProps {
  tool: ToolDef;
  unlocked: boolean;
  isJustUnlocked: boolean;
  isAdmin: boolean;
  onClick: () => void;
  onViewContent: () => void;
  onToggleTool: () => void;
  isToggling: boolean;
}

/**
 * Port of BlocoCard for tools — gradient top strip, icon + title + description,
 * Ferramenta footer with unlock state. Same admin action bar pattern
 * (Ver conteúdo / Bloquear ↔ Desbloquear) with per-tool glow animation.
 */
function ToolCard({
  tool,
  unlocked,
  isJustUnlocked,
  isAdmin,
  onClick,
  onViewContent,
  onToggleTool,
  isToggling,
}: ToolCardProps) {
  const Icon = tool.icon;
  const isClickable = !isAdmin && unlocked;

  const shellClass = [
    'group relative overflow-hidden rounded-2xl border bg-card text-left w-full transition-all duration-300',
    isJustUnlocked
      ? 'animate-card-glow border-primary/60'
      : unlocked
        ? isClickable
          ? 'border-border hover:border-primary/50 hover:shadow-xl hover:-translate-y-0.5'
          : 'border-border'
        : isAdmin
          ? 'border-dashed border-primary/40'
          : 'border-border/40',
  ].join(' ');

  return (
    <article className={shellClass}>
      <button
        type="button"
        onClick={isClickable ? onClick : undefined}
        className={`block w-full text-left ${isClickable ? 'cursor-pointer' : isAdmin ? 'cursor-default' : 'cursor-not-allowed'}`}
      >
        {/* Top accent strip — always brand red */}
        <div
          aria-hidden="true"
          className={`h-1.5 w-full bg-gradient-to-r ${ACCENT_GRADIENT} ${unlocked ? '' : 'opacity-40'}`}
        />

        <div className={`p-6 space-y-4 ${unlocked ? '' : 'opacity-70'}`}>
          <div className="flex items-start gap-4">
            <span className="shrink-0 w-12 h-12 rounded-xl grid place-items-center border border-primary/25 bg-primary/10">
              <Icon className="w-6 h-6 text-primary" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg md:text-xl font-bold leading-tight text-foreground">
                  {tool.title}
                </h3>
                {unlocked ? (
                  <LockOpen className="w-3.5 h-3.5 text-primary/50 mt-1 shrink-0" />
                ) : (
                  <Lock className={`w-3.5 h-3.5 mt-1 shrink-0 ${isJustUnlocked ? 'animate-lock-break text-primary' : 'text-muted-foreground/50'}`} />
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                {tool.description}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              <Wrench className="w-3 h-3" />
              Ferramenta
            </span>
            <span
              className={`inline-flex items-center gap-1 text-sm font-semibold ${
                unlocked ? 'text-primary' : 'text-muted-foreground'
              }`}
            >
              {unlocked ? (
                <>
                  Abrir
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Bloqueada
                </>
              )}
            </span>
          </div>
        </div>
      </button>

      {isAdmin && (
        <div className="px-6 pb-5 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 gap-1.5 h-8 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              onViewContent();
            }}
          >
            <Eye className="w-3.5 h-3.5" />
            Ver conteúdo
          </Button>
          <Button
            variant={unlocked ? 'secondary' : 'default'}
            size="sm"
            className="flex-1 gap-1.5 h-8 text-xs"
            disabled={isToggling}
            onClick={(e) => {
              e.stopPropagation();
              onToggleTool();
            }}
          >
            {unlocked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
            {unlocked ? 'Bloquear' : 'Desbloquear'}
          </Button>
        </div>
      )}

      {!isAdmin && !unlocked && !isJustUnlocked && (
        <div className="absolute inset-0 bg-background/30 backdrop-blur-[0.5px] flex items-center justify-center pointer-events-none">
          <Lock className="w-8 h-8 text-muted-foreground/30" />
        </div>
      )}
    </article>
  );
}

// Capstone CTA on the Maestro home — selects the Playbook tab when clicked.
// Shows progress when locked, "generate" when unlocked, "download" when a
// submission already exists. Admins always see the unlocked CTA.
function PlaybookBanner({
  onSelect,
  isAdmin,
}: {
  onSelect: () => void;
  isAdmin: boolean;
}) {
  const { completed, resolved, skipped, isLoading } = useCompletedActivities();
  // BRL-340: o cadeado abre com `resolved` (concluídas + puladas), mas a
  // contagem exibida mostra as duas parcelas — 38/38 quando metade foi pulada
  // seria uma promessa falsa sobre o conteúdo do documento.
  const resolvedCount = useMemo(
    () => PLAYBOOK_SOURCE_KEYS.filter((k) => resolved.has(k)).length,
    [resolved],
  );
  const skippedCount = useMemo(
    () => PLAYBOOK_SOURCE_KEYS.filter((k) => skipped.has(k)).length,
    [skipped],
  );
  const doneCount = resolvedCount - skippedCount;
  const isUnlocked = isAdmin || resolvedCount >= PLAYBOOK_SOURCE_COUNT;
  const alreadyGenerated = completed.has(PLAYBOOK_ACTIVITY_KEY);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/60 bg-card px-6 py-5">
        <div className="h-5 w-64 bg-muted rounded mb-2" />
        <div className="h-4 w-80 bg-muted rounded" />
      </div>
    );
  }

  const pct = Math.min(100, Math.round((doneCount / PLAYBOOK_SOURCE_COUNT) * 100));
  const skippedPct = Math.min(100 - pct, Math.round((skippedCount / PLAYBOOK_SOURCE_COUNT) * 100));

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left rounded-xl border transition-colors overflow-hidden ${
        isUnlocked
          ? 'border-primary/40 bg-gradient-to-br from-primary/10 via-card to-card hover:border-primary/60'
          : 'border-border/60 bg-card hover:border-border'
      }`}
    >
      <div className="px-6 py-5 flex items-center gap-5">
        <span
          className={`shrink-0 w-14 h-14 rounded-xl grid place-items-center border ${
            isUnlocked
              ? 'bg-primary/15 border-primary/30 text-primary'
              : 'bg-muted border-border text-muted-foreground'
          }`}
        >
          {isUnlocked ? <CalendarClock className="w-7 h-7" /> : <Lock className="w-6 h-6" />}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary mb-1">
            Capstone do Programa
          </p>
          <h3 className="text-lg md:text-xl font-bold leading-tight text-foreground">
            {alreadyGenerated
              ? 'Seu Playbook está pronto'
              : isUnlocked
                ? 'Playbook destravado'
                : 'Playbook'}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
            {alreadyGenerated
              ? 'Baixe o PDF personalizado com seu cronograma semana a semana.'
              : isUnlocked
                ? 'Gere o PDF personalizado que consolida tudo o que você construiu nos Manuais 1–3.'
                : 'Conclua todas as atividades dos Manuais 1 a 3 para desbloquear seu Playbook de 30 dias.'}
          </p>
          {!isUnlocked && (
            <div className="mt-3">
              <div className="flex items-center justify-between gap-3 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Progresso
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {doneCount} / {PLAYBOOK_SOURCE_COUNT}
                  {skippedCount > 0 && (
                    <span className="font-normal text-muted-foreground">
                      {' '}· {skippedCount} pulada{skippedCount > 1 ? 's' : ''}
                    </span>
                  )}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden flex">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${pct}%` }}
                />
                <div
                  className="h-full bg-muted-foreground/30 transition-all"
                  style={{ width: `${skippedPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 text-sm font-semibold text-primary">
          {alreadyGenerated ? 'Baixar' : isUnlocked ? 'Gerar' : 'Ver'}
          <ArrowRight className="w-4 h-4" />
        </span>
      </div>
    </button>
  );
}
