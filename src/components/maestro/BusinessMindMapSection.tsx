import { BusinessMindMap } from './BusinessMindMap';
import { useMaestroOwnership } from '@/hooks/maestro/useMaestroOwnership';
import { SkeletonLines } from '@/components/shared/Skeletons';

// Self-fetching wrapper around <BusinessMindMap> with loading and empty
// states. Hides the section entirely when the user has no profile yet —
// nothing useful to render until they finish enrollment / first edit.
export function BusinessMindMapSection() {
  const { data, isLoading } = useMaestroOwnership();

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-border bg-card/40 px-6 py-10">
        <SkeletonLines lines={3} label="Carregando seu mapa de negócio" />
      </section>
    );
  }

  if (!data) return null;

  const tierLabel = data.cohort === 'paid' ? 'Plano pago' : 'Acesso via evento';

  return (
    <section className="rounded-2xl border border-border bg-card/40 px-4 py-6 sm:px-6">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Seu mapa
          </p>
          <h3 className="text-xl font-bold leading-tight">
            Você, seus negócios e produtos
          </h3>
        </div>
        <span className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
          {tierLabel}
        </span>
      </header>
      <BusinessMindMap data={data} />
    </section>
  );
}
