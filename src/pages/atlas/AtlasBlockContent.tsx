import { useEffect } from 'react';
import { useParams, Navigate, useLocation } from 'react-router-dom';
import { ContentRenderer } from '@/components/maestro/ContentRenderer';
import { BlocoHero } from '@/components/maestro/editorial/BlocoHero';
import { BlocoNavCards } from '@/components/maestro/editorial/BlocoNavCards';
import { BlocoSideNav } from '@/components/maestro/editorial/BlocoSideNav';
import { ReadingProgress } from '@/components/maestro/editorial/ReadingProgress';
import { AtlasActivity } from '@/components/atlas/AtlasActivity';
import { useAtlasProgramState } from '@/hooks/atlas/useAtlasProgramState';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';
import { useAtlasProgram } from '@/hooks/atlas/useAtlasProgram';
import { isModuleUnlocked } from '@/data/atlas/unlock-utils';
import { useAtlasActivityTitles } from '@/hooks/atlas/useAtlasActivity';
import atlasLogo from '@/assets/atlas-logo-1.svg';
import maestroLogo from '@/assets/maestro-product-logo.png';

export default function AtlasBlockContent() {
  const { dayNum, blockNum } = useParams<{ dayNum: string; blockNum: string }>();
  const location = useLocation();
  const { unlockedModules, unlockedTools, blockedEssenciais, isLoading: stateLoading } = useAtlasProgramState();
  const { isAtlasAdmin, isLoading: roleLoading } = useAtlasRole();
  const atlasProgram = useAtlasProgram();
  const { data: activityTitles } = useAtlasActivityTitles();

  const day = atlasProgram.find((d) => d.day === Number(dayNum));
  const bloco = day?.blocos.find((b) => b.id === Number(blockNum));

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

  if (!day || !bloco) return <Navigate to="/atlas" replace />;
  if (stateLoading || roleLoading) return null;
  if (!isAtlasAdmin && !isModuleUnlocked(day.day, bloco.id, unlockedModules, blockedEssenciais)) {
    return <Navigate to="/atlas" replace />;
  }

  const currentIndex = day.blocos.findIndex((b) => b.id === bloco.id);
  const prevBlocoSameDay = currentIndex > 0 ? day.blocos[currentIndex - 1] : null;
  const nextBlocoSameDay =
    currentIndex < day.blocos.length - 1 ? day.blocos[currentIndex + 1] : null;
  const dayIndex = atlasProgram.findIndex((d) => d.day === day.day);
  const prevDay = !prevBlocoSameDay && dayIndex > 0 ? atlasProgram[dayIndex - 1] : null;
  const nextDay =
    !nextBlocoSameDay && dayIndex >= 0 && dayIndex < atlasProgram.length - 1
      ? atlasProgram[dayIndex + 1]
      : null;
  const prevBloco = prevBlocoSameDay ?? prevDay?.blocos[prevDay.blocos.length - 1] ?? null;
  const nextBloco = nextBlocoSameDay ?? nextDay?.blocos[0] ?? null;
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
              <AtlasActivity activityKey={activityKey} />
            )}
          />
          <BlocoNavCards
            day={day}
            prevBloco={prevBloco}
            nextBloco={nextBloco}
            prevBlocoDay={prevBlocoDay}
            nextBlocoDay={nextBlocoDay}
            routePrefix="/atlas"
            backLabel="Voltar ao Atlas"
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
            program: atlasProgram,
            routePrefix: '/atlas',
            productLabel: isMaestroEmbed ? 'Maestro' : 'Atlas',
            themeClass: isMaestroEmbed ? 'maestro-theme dark' : 'atlas-theme dark',
            logoSrc: isMaestroEmbed ? maestroLogo : atlasLogo,
            isAdmin: isAtlasAdmin,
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
