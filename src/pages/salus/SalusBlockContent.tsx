import { useEffect } from 'react';
import { useParams, Navigate, useLocation } from 'react-router-dom';
import { ContentRenderer } from '@/components/maestro/ContentRenderer';
import { BlocoHero } from '@/components/maestro/editorial/BlocoHero';
import { BlocoNavCards } from '@/components/maestro/editorial/BlocoNavCards';
import { BlocoSideNav } from '@/components/maestro/editorial/BlocoSideNav';
import { ReadingProgress } from '@/components/maestro/editorial/ReadingProgress';
import { SalusActivity } from '@/components/salus/SalusActivity';
import { useSalusProgramState } from '@/hooks/salus/useSalusProgramState';
import { useSalusRole } from '@/hooks/salus/useSalusRole';
import { useSalusProgram } from '@/hooks/salus/useSalusProgram';
import { isModuleUnlocked } from '@/data/salus/unlock-utils';
import { useSalusActivityTitles } from '@/hooks/salus/useSalusActivity';
import salusLogo from '@/assets/pulso-principal-dark-theme.png';
import maestroLogo from '@/assets/maestro-product-logo.png';

export default function SalusBlockContent() {
  const { dayNum, blockNum } = useParams<{ dayNum: string; blockNum: string }>();
  const location = useLocation();
  const { unlockedModules, unlockedTools, blockedEssenciais, isLoading: stateLoading } = useSalusProgramState();
  const { isSalusAdmin, isLoading: roleLoading } = useSalusRole();
  const salusProgram = useSalusProgram();
  const { data: activityTitles } = useSalusActivityTitles();

  const day = salusProgram.find((d) => d.day === Number(dayNum));
  // Hidden blocos are treated as non-existent → the route redirects below.
  const bloco = day?.blocos.find((b) => b.id === Number(blockNum) && !b.hidden);

  useEffect(() => {
    if (location.hash) return;
    window.scrollTo(0, 0);
    // The page scrolls inside the layout's <main> (overflow-auto), which
    // React Router keeps across route changes — reset it too.
    document.querySelector('main')?.scrollTo(0, 0);
  }, [day?.day, bloco?.id, location.hash]);

  useEffect(() => {
    const hash = location.hash.replace(/^#/, '');
    if (!hash || !bloco) return;
    let cancelled = false;
    const scrollIfFound = () => {
      if (cancelled) return;
      const el = document.getElementById(hash);
      if (!el) return;
      // scrollIntoView reaches the layout's <main> (the actual scroller).
      el.style.scrollMarginTop = '24px';
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const timers = [0, 100, 300, 700].map((d) => setTimeout(scrollIfFound, d));
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [location.hash, bloco?.id]);

  if (!day || !bloco) return <Navigate to="/pulso" replace />;
  if (stateLoading || roleLoading) return null;
  if (!isSalusAdmin && !isModuleUnlocked(day.day, bloco.id, unlockedModules, blockedEssenciais)) {
    return <Navigate to="/pulso" replace />;
  }

  // Skip hidden blocos when computing prev/next so navigation never lands on one.
  const visibleBlocos = day.blocos.filter((b) => !b.hidden);
  const currentIndex = visibleBlocos.findIndex((b) => b.id === bloco.id);
  const prevBlocoSameDay = currentIndex > 0 ? visibleBlocos[currentIndex - 1] : null;
  const nextBlocoSameDay =
    currentIndex < visibleBlocos.length - 1 ? visibleBlocos[currentIndex + 1] : null;
  const dayIndex = salusProgram.findIndex((d) => d.day === day.day);
  const prevDay = !prevBlocoSameDay && dayIndex > 0 ? salusProgram[dayIndex - 1] : null;
  const nextDay =
    !nextBlocoSameDay && dayIndex >= 0 && dayIndex < salusProgram.length - 1
      ? salusProgram[dayIndex + 1]
      : null;
  const prevDayVisible = prevDay?.blocos.filter((b) => !b.hidden) ?? [];
  const nextDayVisible = nextDay?.blocos.filter((b) => !b.hidden) ?? [];
  const prevBloco = prevBlocoSameDay ?? prevDayVisible[prevDayVisible.length - 1] ?? null;
  const nextBloco = nextBlocoSameDay ?? nextDayVisible[0] ?? null;
  const prevBlocoDay = prevBlocoSameDay ? day : prevDay ?? day;
  const nextBlocoDay = nextBlocoSameDay ? day : nextDay ?? day;

  // Day 2 (Marketing e Vendas) embeds Maestro activities — wrap in
  // maestro-theme so the Maestro primary color + dark tokens apply to
  // this day only, matching the look of the original Maestro program.
  const isMaestroEmbed = day.day === 2;

  return (
    <>
      <ReadingProgress />

      <div
        className={`max-w-[88rem] mx-auto pb-10 lg:pl-72 xl:pl-80${
          isMaestroEmbed ? ' maestro-theme dark' : ''
        }`}
      >
        <div className="space-y-10">
          <BlocoHero day={day} bloco={bloco} />
          <ContentRenderer
            blocks={bloco.blocks}
            showSectionNumbers={false}
            renderActivity={({ activityKey }) => (
              <SalusActivity activityKey={activityKey} />
            )}
          />
          <BlocoNavCards
            day={day}
            prevBloco={prevBloco}
            nextBloco={nextBloco}
            prevBlocoDay={prevBlocoDay}
            nextBlocoDay={nextBlocoDay}
            routePrefix="/pulso"
            backLabel="Voltar ao Pulso"
          />
        </div>
      </div>

      {/* Day 2 (Marketing e Vendas) — wrap the side nav too so its
          background, primary color, and gradient header all flip to the
          Maestro palette in sync with the main content area. */}
      <div className={isMaestroEmbed ? 'maestro-theme dark' : 'contents'}>
        <BlocoSideNav
          day={day}
          bloco={bloco}
          config={{
            program: salusProgram,
            routePrefix: '/pulso',
            productLabel: isMaestroEmbed ? 'Maestro' : 'Pulso',
            themeClass: isMaestroEmbed ? 'maestro-theme dark' : 'salus-theme dark',
            logoSrc: isMaestroEmbed ? maestroLogo : salusLogo,
            isAdmin: isSalusAdmin,
            unlockedTools,
            tools: [],
            isCompleted: () => false,
            activityTitleResolver: (key) => activityTitles?.[key],
          }}
        />
      </div>
    </>
  );
}
