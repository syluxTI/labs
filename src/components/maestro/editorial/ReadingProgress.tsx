import { useEffect, useState } from 'react';

/**
 * Fixed thin progress bar anchored to the top of the viewport. Driven by
 * document scroll position — we measure how far through the main scroll
 * container the user has read.
 */
export function ReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // The Maestro layout's <main> is the scroll container (overflow-auto).
    // Fall back to window if it's not present.
    const scrollRoot =
      (document.querySelector('main') as HTMLElement | null) ?? (document.documentElement as HTMLElement);

    const compute = () => {
      const target = scrollRoot === document.documentElement
        ? document.documentElement
        : scrollRoot;
      const scrollTop = target.scrollTop;
      const scrollHeight = target.scrollHeight - target.clientHeight;
      if (scrollHeight <= 0) { setProgress(0); return; }
      setProgress(Math.min(1, Math.max(0, scrollTop / scrollHeight)));
    };

    compute();
    const el = scrollRoot === document.documentElement ? window : scrollRoot;
    el.addEventListener('scroll', compute, { passive: true });
    window.addEventListener('resize', compute);
    return () => {
      el.removeEventListener('scroll', compute);
      window.removeEventListener('resize', compute);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="sticky top-0 left-0 right-0 z-30 h-[3px] bg-transparent"
    >
      <div
        className="h-full bg-primary transition-[width] duration-100 ease-out"
        style={{ width: `${progress * 100}%` }}
      />
    </div>
  );
}
