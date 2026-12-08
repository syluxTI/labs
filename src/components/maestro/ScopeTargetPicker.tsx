import { Building2, Package } from 'lucide-react';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { ScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';

interface ScopeTargetPickerProps {
  state: ScopedSubmissionTarget;
  className?: string;
}

// Picker for "which business/product am I submitting this activity for?".
// Renders nothing when there's only one option (event users, paid users with
// a single business/product) — the parent already auto-selected it.
//
// Show this above the activity form so the user explicitly picks before
// filling the input. Reading order: pick target → fill form → submit.
export function ScopeTargetPicker({ state, className }: ScopeTargetPickerProps) {
  if (!state.needsPicker || !state.selectedId) return null;

  const isProduct = state.scope === 'product';
  const Icon = isProduct ? Package : Building2;
  const label = isProduct ? 'Para qual produto?' : 'Para qual negócio?';
  const subtitle = isProduct
    ? 'Você refaz esta atividade uma vez por produto. Cada produto recebe sua própria saída.'
    : 'Você refaz esta atividade uma vez por negócio. Cada negócio recebe sua própria saída.';

  return (
    <div className={cn('rounded-xl border border-primary/30 bg-primary/5 p-4', className)}>
      <div className="mb-3 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <Label className="text-sm font-semibold">{label}</Label>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <Select value={state.selectedId} onValueChange={state.setSelectedId}>
        <SelectTrigger className="bg-background">
          <SelectValue placeholder="Selecione…" />
        </SelectTrigger>
        <SelectContent>
          {state.targets.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              <span className="flex items-center gap-2">
                <span className="font-medium">{t.label}</span>
                {t.businessName && (
                  <span className="text-xs text-muted-foreground">· {t.businessName}</span>
                )}
                {t.isPrimary && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">
                    Principal
                  </span>
                )}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
