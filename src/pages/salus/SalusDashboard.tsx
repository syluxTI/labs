import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BlocoCard } from '@/components/maestro/BlocoCard';
import type { ProgramBlock, ProgramDay } from '@/data/salus/types';
import { useSalusProgramState } from '@/hooks/salus/useSalusProgramState';
import { useSalusRole } from '@/hooks/salus/useSalusRole';
import { useSalusProgram } from '@/hooks/salus/useSalusProgram';
import { toLinearPosition, isModuleUnlocked } from '@/data/salus/unlock-utils';
import { DayOutputPanel } from '@/components/salus/dia-output/DayOutputPanel';
import { SalusPlanejamentoPanel } from '@/components/salus/planejamento/SalusPlanejamentoPanel';

type ActiveTab = number | 'planejamento';

export default function SalusDashboard() {
  const navigate = useNavigate();
  const salusProgram = useSalusProgram();
  // Tab state: day-index for the 3 day tabs OR 'planejamento' for the capstone.
  const [activeTab, setActiveTab] = useState<ActiveTab>(0);
  const day = typeof activeTab === 'number' ? salusProgram[activeTab] : null;
  const isPlanejamento = activeTab === 'planejamento';
  const programState = useSalusProgramState();
  const { isSalusAdmin } = useSalusRole();

  return (
    <div className="max-w-7xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary mb-2">
            Formação Focus 2026
          </p>
          <h2 className="text-3xl font-bold">
            Gestão Estratégica com <span className="text-primary">Visão 360°</span>
          </h2>
          <p className="text-muted-foreground mt-2 max-w-2xl">
            3 dias de formação, 19 blocos, potencializados por IA. Da auditoria do
            tempo do empresário ao Plano de 30 Dias que consolida tudo.
          </p>
        </div>
      </div>

      {/* Tabs — one per Manual (Day) + a capstone Planejamento tab. */}
      <div className="flex flex-wrap gap-3">
        {salusProgram.map((d, i) => (
          <button
            key={d.day}
            onClick={() => setActiveTab(i)}
            className={`${d.day === 2 ? 'maestro-theme dark ' : ''}rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
              activeTab === i
                ? 'bg-primary border-primary text-primary-foreground'
                : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
            }`}
          >
            {d.tabLabel}
          </button>
        ))}
        <button
          key="planejamento"
          onClick={() => setActiveTab('planejamento')}
          className={`rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 ${
            isPlanejamento
              ? 'bg-primary border-primary text-primary-foreground'
              : 'bg-transparent border-border text-muted-foreground hover:border-primary hover:text-foreground'
          }`}
        >
          Planejamento 30d
        </button>
      </div>

      {day && (
        // Day 2 (Marketing e Vendas) embeds Maestro activities — wrap the
        // hero + bloco grid in `maestro-theme dark` so the day card carries
        // the Maestro primary color and dark surface tokens. Other days
        // keep the Pulso theme tokens that come from SalusLayout.
        // `space-y-10` on both branches gives the gap between the document
        // card and the bloco grid (a `contents` wrapper would collapse it,
        // since the root's space-y can't reach grandchildren).
        <div className={day.day === 2 ? 'maestro-theme dark space-y-10' : 'space-y-10'}>
          <DayOutputPanel day={day.day} dayTitle={day.title} />
          <DayPanel
            day={day}
            navigate={navigate}
            unlockedModules={programState.unlockedModules}
            blockedEssenciais={programState.blockedEssenciais}
            justUnlockedPosition={programState.justUnlockedPosition}
            justUnblockedEssenciaisId={programState.justUnblockedEssenciaisId}
            isAdmin={isSalusAdmin}
            onToggleModule={programState.toggleModule}
            isTogglingModule={programState.isTogglingModule}
            onToggleEssenciais={programState.toggleEssenciais}
            isTogglingEssenciais={programState.isTogglingEssenciais}
          />
        </div>
      )}

      {/* Capstone tab — Planejamento dos 30 Dias. Renders only when its tab is
          active; same UX as Maestro's PlanejamentoPanel (3-state: locked /
          unlocked / ready). */}
      {isPlanejamento && <SalusPlanejamentoPanel />}
    </div>
  );
}

interface DayPanelProps {
  day: ProgramDay;
  navigate: ReturnType<typeof useNavigate>;
  unlockedModules: Set<number>;
  blockedEssenciais: Set<number>;
  justUnlockedPosition: number | null;
  justUnblockedEssenciaisId: number | null;
  isAdmin: boolean;
  onToggleModule?: (position: number) => void;
  isTogglingModule: boolean;
  onToggleEssenciais?: (blocoId: number) => void;
  isTogglingEssenciais: boolean;
}

function DayPanel({
  day,
  navigate,
  unlockedModules,
  blockedEssenciais,
  justUnlockedPosition,
  justUnblockedEssenciaisId,
  isAdmin,
  onToggleModule,
  isTogglingModule,
  onToggleEssenciais,
  isTogglingEssenciais,
}: DayPanelProps) {
  const isEssenciais = day.day === 0;

  const handleCardClick = (bloco: ProgramBlock) => {
    if (isAdmin) return;
    if (isModuleUnlocked(day.day, bloco.id, unlockedModules, blockedEssenciais)) {
      navigate(`/pulso/dia/${day.day}/bloco/${bloco.id}`);
    }
  };

  const handleToggleBlock = (bloco: ProgramBlock) => {
    if (isEssenciais) {
      onToggleEssenciais?.(bloco.id);
      return;
    }
    const position = toLinearPosition(day.day, bloco.id);
    if (position < 1) return;
    onToggleModule?.(position);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-8 lg:gap-12">
      {/* Left — sticky hero */}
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

      {/* Right — bloco cards grid */}
      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {day.blocos.filter((bloco) => !bloco.hidden).map((bloco) => {
          const position = toLinearPosition(day.day, bloco.id);
          const unlocked = isModuleUnlocked(day.day, bloco.id, unlockedModules, blockedEssenciais);
          const isJustUnlocked = isEssenciais
            ? justUnblockedEssenciaisId === bloco.id
            : justUnlockedPosition === position;

          return (
            <BlocoCard
              key={bloco.id}
              day={day}
              bloco={bloco}
              unlocked={unlocked}
              isJustUnlocked={isJustUnlocked}
              isAdmin={isAdmin}
              onClick={() => handleCardClick(bloco)}
              onViewContent={() => navigate(`/pulso/dia/${day.day}/bloco/${bloco.id}`)}
              onToggleBlock={() => handleToggleBlock(bloco)}
              isToggling={isEssenciais ? isTogglingEssenciais : isTogglingModule}
            />
          );
        })}
      </div>
    </div>
  );
}
