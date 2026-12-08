import { Briefcase, Package, Sparkles } from 'lucide-react';
import { useMySubscription, type MySubscription } from '@/hooks/maestro/useMySubscription';

// Compact plan summary on the Maestro dashboard. Shows the live plan tier
// plus per-resource usage (X / Y) for businesses and products. Renders
// nothing for event-cohort users (hook returns null) and for pre-data
// loading states — the dashboard already has plenty of above-the-fold
// content, so a flash of skeleton would be more noise than signal.

export function MyPlanCard() {
  const { data, isLoading } = useMySubscription();
  if (isLoading || !data) return null;
  return <MyPlanCardView data={data} />;
}

function MyPlanCardView({ data }: { data: MySubscription }) {
  const { plan, businesses_used, products_used, at_business_limit, at_product_limit } = data;
  const consulting = plan.is_consulting;

  return (
    <section className="rounded-2xl border border-border bg-card/40 px-4 py-5 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Meu plano
            </p>
            <h3 className="text-lg font-bold leading-tight">{plan.name}</h3>
            {plan.description && (
              <p className="text-xs text-muted-foreground">{plan.description}</p>
            )}
          </div>
        </div>

        {consulting ? (
          <p className="text-sm text-muted-foreground sm:max-w-xs sm:text-right">
            Sem limites de negócios ou produtos.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <UsagePill
              icon={<Briefcase className="h-3.5 w-3.5" />}
              label="Negócios"
              used={businesses_used}
              max={plan.max_businesses}
              atLimit={at_business_limit}
            />
            <UsagePill
              icon={<Package className="h-3.5 w-3.5" />}
              label="Produtos"
              used={products_used}
              max={plan.max_products}
              atLimit={at_product_limit}
            />
          </div>
        )}
      </div>
    </section>
  );
}

function UsagePill({
  icon,
  label,
  used,
  max,
  atLimit,
}: {
  icon: React.ReactNode;
  label: string;
  used: number;
  max: number | null;
  atLimit: boolean;
}) {
  const tone = atLimit
    ? 'border-primary/40 bg-primary/10 text-primary'
    : 'border-border bg-background text-foreground';
  const display = max === null ? `${used}` : `${used} / ${max}`;
  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ${tone}`}>
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest">
        {icon}
        {label}
      </span>
      <span className="text-sm font-bold tabular-nums">{display}</span>
    </div>
  );
}
