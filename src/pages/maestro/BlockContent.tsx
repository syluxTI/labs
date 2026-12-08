import { useEffect } from 'react';
import { useParams, Navigate, useLocation } from 'react-router-dom';
import { ContentRenderer } from '@/components/maestro/ContentRenderer';
import { BlocoHero } from '@/components/maestro/editorial/BlocoHero';
import { BlocoNavCards } from '@/components/maestro/editorial/BlocoNavCards';
import { BlocoSideNav } from '@/components/maestro/editorial/BlocoSideNav';
import { ReadingProgress } from '@/components/maestro/editorial/ReadingProgress';
import { useProgramState } from '@/hooks/maestro/useProgramState';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { useMaestroProgram } from '@/hooks/maestro/useMaestroProgram';
import { useCompletedActivities } from '@/hooks/maestro/useCompletedActivities';
import { isModuleUnlocked } from '@/data/maestro/unlock-utils';
import { MAESTRO_TOOLS } from '@/data/maestro/tools';
import maestroLogo from '@/assets/maestro-product-logo.png';

export default function BlockContent() {
  const { dayNum, blockNum } = useParams<{ dayNum: string; blockNum: string }>();
  const location = useLocation();
  const { unlockedModules, unlockedTools, isLoading: stateLoading } = useProgramState();
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const maestroProgram = useMaestroProgram();
  const { isCompleted, isSkipped } = useCompletedActivities();

  const day = maestroProgram.find((d) => d.day === Number(dayNum));
  const bloco = day?.blocos.find((b) => b.id === Number(blockNum));

  // Scroll to the top whenever the user navigates to a new bloco (no hash).
  // The page scrolls inside the layout's <main> (overflow-auto), which React
  // Router keeps across route changes — reset it (plus the window, for safety).
  useEffect(() => {
    if (location.hash) return;
    window.scrollTo(0, 0);
    document.querySelector('main')?.scrollTo(0, 0);
  }, [day?.day, bloco?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the URL carries a section hash (e.g. cross-bloco navigation from the
  // sidebar), scroll to it once ContentRenderer has mounted the heading. We
  // re-scroll on a few timed checkpoints because the heading's y-position can
  // shift as later content (activities, images) lays out below the fold.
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

  if (!day || !bloco) return <Navigate to="/maestro" replace />;
  if (stateLoading || roleLoading) return null;
  if (!isMaestroAdmin && !isModuleUnlocked(day.day, bloco.id, unlockedModules)) {
    return <Navigate to="/maestro" replace />;
  }

  const currentIndex = day.blocos.findIndex((b) => b.id === bloco.id);
  const prevBlocoSameDay = currentIndex > 0 ? day.blocos[currentIndex - 1] : null;
  const nextBlocoSameDay = currentIndex < day.blocos.length - 1 ? day.blocos[currentIndex + 1] : null;
  // When the user is at the edge of a day, fall through to the neighboring
  // track so navigation stays linear across the whole program. Only the very
  // first/last bloco of the entire program leaves a side empty.
  const dayIndex = maestroProgram.findIndex((d) => d.day === day.day);
  const prevDay = !prevBlocoSameDay && dayIndex > 0 ? maestroProgram[dayIndex - 1] : null;
  const nextDay = !nextBlocoSameDay && dayIndex >= 0 && dayIndex < maestroProgram.length - 1
    ? maestroProgram[dayIndex + 1]
    : null;
  const prevBloco = prevBlocoSameDay ?? prevDay?.blocos[prevDay.blocos.length - 1] ?? null;
  const nextBloco = nextBlocoSameDay ?? nextDay?.blocos[0] ?? null;
  const prevBlocoDay = prevBlocoSameDay ? day : prevDay ?? day;
  const nextBlocoDay = nextBlocoSameDay ? day : nextDay ?? day;

  return (
    <>
      <ReadingProgress />

      {/* Content centered in the viewport. The floating sidebar sits in the
          left gutter; on wide viewports there's no overlap, on narrower
          ones the sidebar overlays the left edge of the content area.
          Width bumped to 88rem so the content fills more of the screen. */}
      <div className="max-w-[88rem] mx-auto pb-10 lg:pl-72 xl:pl-80">
        <div className="space-y-10">
          <BlocoHero day={day} bloco={bloco} />
          <ContentRenderer blocks={bloco.blocks} />
          <BlocoNavCards
            day={day}
            prevBloco={prevBloco}
            nextBloco={nextBloco}
            prevBlocoDay={prevBlocoDay}
            nextBlocoDay={nextBlocoDay}
          />
        </div>
      </div>

      {/* Floating, compact left-side nav panel. Anchored to viewport, only as
          tall as its content (capped at 100vh - 8rem). */}
      <BlocoSideNav
        day={day}
        bloco={bloco}
        config={{
          program: maestroProgram,
          routePrefix: '/maestro',
          productLabel: 'Maestro',
          themeClass: 'maestro-theme dark',
          logoSrc: maestroLogo,
          isAdmin: isMaestroAdmin,
          unlockedTools,
          tools: MAESTRO_TOOLS.map((t) => ({
            id: t.id,
            label: t.title,
            path: t.path,
            Icon: t.icon,
          })),
          isCompleted,
          isSkipped,
        }}
      />
    </>
  );
}
