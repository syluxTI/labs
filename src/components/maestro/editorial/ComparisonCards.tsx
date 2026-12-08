import { Check, X } from 'lucide-react';

interface ComparisonCardsProps {
  headers: [string, string];
  rows: Array<[string, string]>;
}

/**
 * Renders a 2-column comparison (e.g. "IA É vs IA NÃO É" / "Sem Branding vs
 * Com Branding") as a pair of labelled card stacks rather than an HTML table.
 * We flip the header polarity based on a heuristic — if the left header
 * contains a negative marker ("não"/"sem"), the right becomes the positive side.
 */
export function ComparisonCards({ headers, rows }: ComparisonCardsProps) {
  const [leftHeader, rightHeader] = headers;
  const leftIsNegative = detectNegative(leftHeader);
  const rightIsNegative = detectNegative(rightHeader);

  // If neither or both are negative, fall back to primary/neutral accent (not
  // red-vs-green). We only flip polarity when exactly one side is clearly negative.
  const polarized = leftIsNegative !== rightIsNegative;

  return (
    <div className="grid md:grid-cols-2 gap-4 mb-8">
      <ComparisonColumn
        header={leftHeader}
        items={rows.map((r) => r[0])}
        tone={polarized ? (leftIsNegative ? 'negative' : 'positive') : 'neutral'}
      />
      <ComparisonColumn
        header={rightHeader}
        items={rows.map((r) => r[1])}
        tone={polarized ? (rightIsNegative ? 'negative' : 'positive') : 'accent'}
      />
    </div>
  );
}

type Tone = 'positive' | 'negative' | 'neutral' | 'accent';

function ComparisonColumn({
  header, items, tone,
}: {
  header: string;
  items: string[];
  tone: Tone;
}) {
  const styles = {
    positive: {
      container: 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950',
      header: 'text-emerald-700 dark:text-emerald-400',
      icon: <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
      marker: 'bg-emerald-500',
    },
    negative: {
      container: 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950',
      header: 'text-destructive',
      icon: <X className="w-3.5 h-3.5 text-destructive" />,
      marker: 'bg-destructive',
    },
    neutral: {
      container: 'border-border bg-card',
      header: 'text-foreground',
      icon: null,
      marker: 'bg-primary',
    },
    accent: {
      container: 'border-primary bg-card',
      header: 'text-primary',
      icon: null,
      marker: 'bg-primary',
    },
  }[tone];

  return (
    <div className={`rounded-2xl border ${styles.container} p-5 md:p-6`}>
      <p className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] ${styles.header} mb-4`}>
        {styles.icon}
        {header}
      </p>
      <ul className="space-y-3">
        {items.map((item, i) => (
          <li key={i} className="flex gap-3 text-sm text-foreground/90 leading-relaxed">
            <span className={`mt-2 h-1.5 w-1.5 rounded-full shrink-0 ${styles.marker}`} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function detectNegative(header: string): boolean {
  const h = header.toLowerCase();
  // Portuguese negation markers common in our content.
  return /\bnão\b|\bnao\b|\bsem\b|\bevite\b|\bruim\b|\berro/.test(h);
}
