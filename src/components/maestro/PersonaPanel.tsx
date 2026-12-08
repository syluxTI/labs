import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Circle,
  FileText,
  Lock,
  Package,
  Pencil,
  Plus,
  User2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useCompletedActivities } from '@/hooks/maestro/useCompletedActivities';
import { useMaestroActiveScope } from '@/contexts/MaestroActiveScopeContext';
import { useMaestroOwnership } from '@/hooks/maestro/useMaestroOwnership';
import { useMaestroProgram } from '@/hooks/maestro/useMaestroProgram';
import { useMySubscription } from '@/hooks/maestro/useMySubscription';
import { useProgramState } from '@/hooks/maestro/useProgramState';
import { type ActivityScope } from '@/hooks/maestro/useActivityDefinitions';
import { useMyProducts, type ProductRow } from '@/hooks/maestro/useBusinessesAndProducts';
import { ACTIVITY_SCOPES } from '@/lib/maestro/activity-scopes';
import { activityHref, locateActivity } from '@/lib/maestro/activity-catalog';
import { activityLabel } from './editorial/BlocoSideNav';
import { isModuleUnlocked } from '@/data/maestro/unlock-utils';
import { EditProductDialog } from './cadastro/EmpresaProdutoDialogs';

// Persona view: scope-aware activity workspace.
//
// Layout, top to bottom:
//   1. Tab strip: Pessoais | <produtos da empresa em sessão>
//   2. Active tab content — the activities for the selected scope/target
//      (a aba Pessoais também renderiza as atividades de escopo empresa,
//      como segunda seção — a empresa não tem aba própria)
//
// A empresa ativa é dirigida pelo switcher global de /produtos (via
// MaestroActiveScopeContext); criação de empresa vive em /conta e de
// produtos em /maestro/meus-negocios — o Persona só exibe e edita.
//
// Only one scope's activities are on screen at a time so the user never
// has to scroll through hundreds of rows. Switching company in the top-bar
// selector swaps the business + product tabs; tab state auto-snaps to
// the section that contains the user's "Próxima" step.
//
// Done state is target-aware: user / event = any submission;
// paid business or product = submission tagged with that target id.

interface ChecklistItem {
  activity_key: string;
  label: string;
  scope: ActivityScope;
  day: number;
  blocoId: number;
  blocoTitle: string;
  href: string;
  isUnlocked: boolean;
}

const HIDDEN_ACTIVITY_KEYS = new Set<string>(['turing-event-chat']);

// A faixa de abas mostra só "Pessoais" + os produtos da empresa em sessão
// (13/07): a aba com o nome da empresa saiu — as atividades de escopo
// business são renderizadas como segunda seção dentro de "Pessoais".
type TabKey = 'user' | { kind: 'product'; productId: string };

export function PersonaPanel() {
  const navigate = useNavigate();
  const completion = useCompletedActivities();
  const programState = useProgramState();
  const program = useMaestroProgram();
  const { data: ownership } = useMaestroOwnership();
  const { data: subscription } = useMySubscription();

  const cohort = ownership?.cohort ?? 'event';
  // Trust the subscription row over ownership.cohort — cohort comes from a
  // separate query that can lag a freshly granted paid_subscriptions row.
  const isPaidUser = !!subscription;
  // Stable reference so it can be a useEffect/useMemo dep without
  // re-running every render.
  const businesses = useMemo(
    () => ownership?.businesses ?? [],
    [ownership?.businesses],
  );

  // Empresa selection is shared with the MaestroLayout top-bar selector via
  // MaestroActiveScopeContext, so picking BRL Educação up there flips this
  // panel's tabs and vice-versa. The provider's effect already validates
  // against ownership and defaults to primary, so this component just reads
  // from the context.
  const activeScope = useMaestroActiveScope();
  const selectedBusinessId = activeScope.businessId;
  const [activeTab, setActiveTab] = useState<TabKey>('user');
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);

  // Rich rows for the product edit dialog — ownership has only the tree
  // shape, the edit form needs the full ProductRow.
  const { data: paidProductRows = [] } = useMyProducts();

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === selectedBusinessId) ?? null,
    [businesses, selectedBusinessId],
  );
  const activeProducts = activeBusiness?.products ?? [];

  // Build buckets once per program/state change.
  const buckets = useMemo(() => {
    const visibleBlocosByDay = new Map<number, Set<number>>();
    for (const p of program) {
      visibleBlocosByDay.set(p.day, new Set(p.blocos.map((b) => b.id)));
    }
    const empty: Record<ActivityScope, ChecklistItem[]> = { user: [], business: [], product: [] };
    for (const def of ACTIVITY_SCOPES) {
      if (HIDDEN_ACTIVITY_KEYS.has(def.activity_key)) continue;
      const loc = locateActivity(def.activity_key);
      if (!loc) continue;
      if (!visibleBlocosByDay.get(loc.day)?.has(loc.blocoId)) continue;
      const href = activityHref(def.activity_key);
      if (!href) continue;
      empty[def.scope].push({
        activity_key: def.activity_key,
        label: activityLabel(def.activity_key),
        scope: def.scope,
        day: loc.day,
        blocoId: loc.blocoId,
        blocoTitle: loc.blocoTitle,
        href,
        isUnlocked: isModuleUnlocked(loc.day, loc.blocoId, programState.unlockedModules),
      });
    }
    for (const arr of Object.values(empty)) {
      arr.sort((a, b) => (a.day === b.day ? a.blocoId - b.blocoId : a.day - b.day));
    }
    return empty;
  }, [program, programState.unlockedModules]);

  const isComplete = (item: ChecklistItem, targetId: string | null): boolean => {
    const entry = completion.getCompletion(item.activity_key);
    if (item.scope === 'user' || cohort === 'event') return entry.isComplete;
    if (!targetId) return false;
    return entry.doneTargetIds.has(targetId);
  };

  // Per-tab counts so the tab strip can show X/Y at a glance.
  const tabCounts = useMemo(() => {
    const userDone = buckets.user.filter((i) => isComplete(i, null)).length;
    const businessDone = activeBusiness
      ? buckets.business.filter((i) => isComplete(i, activeBusiness.id)).length
      : 0;
    const productDone = new Map<string, number>();
    for (const p of activeProducts) {
      productDone.set(p.id, buckets.product.filter((i) => isComplete(i, p.id)).length);
    }
    return { userDone, businessDone, productDone };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buckets, activeBusiness, activeProducts, completion, cohort]);

  // Find which tab the global "Próxima" lives in.
  const nextLocation = useMemo<{ tab: TabKey; key: string } | null>(() => {
    type Pending = { item: ChecklistItem; tab: TabKey; targetId: string | null };
    const pending: Pending[] = [];
    for (const it of buckets.user) {
      if (it.isUnlocked && !isComplete(it, null))
        pending.push({ item: it, tab: 'user', targetId: null });
    }
    if (activeBusiness) {
      for (const it of buckets.business) {
        // Atividades de empresa vivem dentro da aba "Pessoais" (13/07).
        if (it.isUnlocked && !isComplete(it, activeBusiness.id))
          pending.push({ item: it, tab: 'user', targetId: activeBusiness.id });
      }
      for (const p of activeProducts) {
        for (const it of buckets.product) {
          if (it.isUnlocked && !isComplete(it, p.id))
            pending.push({
              item: it,
              tab: { kind: 'product', productId: p.id },
              targetId: p.id,
            });
        }
      }
    }
    pending.sort((a, b) =>
      a.item.day === b.item.day
        ? a.item.blocoId - b.item.blocoId
        : a.item.day - b.item.day,
    );
    if (pending[0]) {
      const it = pending[0];
      return {
        tab: it.tab,
        key: `${it.item.activity_key}::${it.targetId ?? '_self_'}`,
      };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buckets, activeBusiness, activeProducts, completion, cohort]);

  // Snap the active tab to the section containing Próxima whenever the
  // empresa changes (otherwise the previous tab might no longer exist).
  // Track the last business so we only snap on actual changes, not on
  // every render.
  const [lastBusinessId, setLastBusinessId] = useState<string | null>(null);
  useEffect(() => {
    if (selectedBusinessId !== lastBusinessId) {
      setLastBusinessId(selectedBusinessId);
      if (nextLocation) setActiveTab(nextLocation.tab);
      else setActiveTab('user');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusinessId, lastBusinessId, nextLocation?.tab]);

  // Make sure activeTab references something that still exists (e.g. the
  // user removed the product the tab was pointing at).
  useEffect(() => {
    if (activeTab === 'user') return;
    if (
      typeof activeTab === 'object' &&
      activeProducts.some((p) => p.id === activeTab.productId)
    ) {
      return;
    }
    setActiveTab(nextLocation?.tab ?? 'user');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, activeBusiness, activeProducts]);

  return (
    <div className="space-y-5">
      {/* (removido 13/07) Os CTAs "Adicionar empresa"/"Adicionar produto"
          saíram do Persona: empresas novas são criadas em /conta e produtos
          em /maestro/meus-negocios. A troca de empresa ativa vive no switcher
          de /produtos (via MaestroActiveScopeContext). */}

      {/* ── Tab strip ──────────────────────────────────────────────────── */}
      {(activeBusiness || buckets.user.length > 0) && (
        <div className="flex flex-wrap gap-2">
          <ScopeTab
            label="Pessoais"
            icon={<User2 className="h-3.5 w-3.5" />}
            done={tabCounts.userDone + (activeBusiness ? tabCounts.businessDone : 0)}
            total={buckets.user.length + (activeBusiness ? buckets.business.length : 0)}
            isActive={activeTab === 'user'}
            isNext={nextLocation?.tab === 'user'}
            onClick={() => setActiveTab('user')}
          />
          {activeBusiness &&
            activeProducts.map((p) => {
              const tab: TabKey = { kind: 'product', productId: p.id };
              const isActive =
                typeof activeTab === 'object' && activeTab.productId === p.id;
              const isNext =
                nextLocation &&
                typeof nextLocation.tab === 'object' &&
                nextLocation.tab.productId === p.id;
              return (
                <ScopeTab
                  key={p.id}
                  label={p.name}
                  icon={<Package className="h-3.5 w-3.5" />}
                  done={tabCounts.productDone.get(p.id) ?? 0}
                  total={buckets.product.length}
                  isActive={!!isActive}
                  isNext={!!isNext}
                  onClick={() => setActiveTab(tab)}
                />
              );
            })}
        </div>
      )}

      {/* ── Active tab content ─────────────────────────────────────────── */}
      {activeTab === 'user' && (
        <>
          <ScopeContent
            icon={<User2 className="h-4 w-4" />}
            eyebrow="Você"
            title="Pessoais"
            subtitle="Atividades de conta — uma submissão por cadastro."
            items={buckets.user}
            targetId={null}
            nextRowKey={nextLocation?.key ?? null}
            isComplete={isComplete}
            onOpen={(activityKey) => {
              const url = activityHref(activityKey);
              if (url) navigate(url);
            }}
          />
          {/* Atividades de escopo empresa (13/07): sem aba própria — a
              empresa da sessão vem do switcher de /produtos e aparece aqui
              como segunda seção. */}
          {activeBusiness && buckets.business.length > 0 && (
            <ScopeContent
              icon={<Briefcase className="h-4 w-4" />}
              eyebrow="Empresa"
              title={activeBusiness.name}
              subtitle={activeBusiness.is_primary ? 'Empresa principal' : 'Empresa'}
              items={buckets.business}
              targetId={activeBusiness.id}
              nextRowKey={nextLocation?.key ?? null}
              isComplete={isComplete}
              onOpen={(activityKey) => {
                // Hand the active empresa to the activity page via ?business=…
                const url = activityHref(activityKey, { businessId: activeBusiness.id });
                if (url) navigate(url);
              }}
              // (removido 13/07) O "Editar empresa" saiu do Persona — dados
              // da empresa são editados em /conta ou em /maestro/meus-negocios.
            />
          )}
        </>
      )}

      {typeof activeTab === 'object' && activeBusiness && (() => {
        const product = activeProducts.find((p) => p.id === activeTab.productId);
        if (!product) return null;
        const productDone =
          buckets.product.length > 0 &&
          buckets.product.every((it) => isComplete(it, product.id));
        return (
          <ScopeContent
            icon={<Package className="h-4 w-4" />}
            eyebrow="Produto"
            title={product.name}
            subtitle={`Produto em ${activeBusiness.name}${product.is_primary ? ' · principal' : ''}`}
            items={buckets.product}
            targetId={product.id}
            nextRowKey={nextLocation?.key ?? null}
            isComplete={isComplete}
            onOpen={(activityKey) => {
              // Hand the active produto to the activity page via ?product=…
              const url = activityHref(activityKey, { productId: product.id });
              if (url) navigate(url);
            }}
            onEdit={
              isPaidUser
                ? () => {
                    const row = paidProductRows.find((pp) => pp.id === product.id);
                    if (row) setEditingProduct(row);
                  }
                : undefined
            }
            footer={
              <ProductGenerateActions
                productName={product.name}
                productId={product.id}
                ready={productDone}
                navigate={navigate}
              />
            }
          />
        );
      })()}

      {/* ── Empty states ───────────────────────────────────────────────── */}
      {!activeBusiness && businesses.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-5 py-10 text-center sm:px-6">
          <Briefcase className="mx-auto mb-2 h-6 w-6 text-muted-foreground/60" />
          <p className="text-sm text-muted-foreground">
            Cadastre sua primeira empresa em Minha conta para acompanhar
            atividades.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => navigate('/conta')}
          >
            <Plus className="mr-1 h-4 w-4" />
            Adicionar empresa em Minha conta
          </Button>
        </div>
      )}

      {/* ── Inline cadastro dialogs (só edição de PRODUTO — empresa é
          editada em /conta ou /maestro/meus-negocios) ─────────────────── */}
      {editingProduct && (
        <EditProductDialog
          open={!!editingProduct}
          onOpenChange={(o) => !o && setEditingProduct(null)}
          product={editingProduct}
        />
      )}
    </div>
  );
}

// ───────────────────── Tab strip pieces ─────────────────────

function ScopeTab({
  label,
  icon,
  done,
  total,
  isActive,
  isNext,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  done: number;
  total: number;
  isActive: boolean;
  isNext: boolean;
  onClick: () => void;
}) {
  const allDone = total > 0 && done === total;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors',
        isActive
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-transparent text-muted-foreground hover:border-primary/50 hover:text-foreground',
      )}
    >
      <span className={cn(isActive ? 'opacity-100' : 'opacity-70')}>{icon}</span>
      <span className="max-w-[12rem] truncate">{label}</span>
      <span
        className={cn(
          'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
          isActive
            ? 'bg-primary-foreground/20 text-primary-foreground'
            : allDone
              ? 'bg-emerald-500/15 text-emerald-500'
              : 'bg-muted text-muted-foreground',
        )}
      >
        {done}/{total}
      </span>
      {isNext && !isActive && (
        <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="Próxima" />
      )}
    </button>
  );
}

// ───────────────────── Scope content card ─────────────────────

function ScopeContent({
  icon,
  eyebrow,
  title,
  subtitle,
  items,
  targetId,
  nextRowKey,
  isComplete,
  onOpen,
  onEdit,
  footer,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  subtitle: string;
  items: ChecklistItem[];
  targetId: string | null;
  nextRowKey: string | null;
  isComplete: (item: ChecklistItem, targetId: string | null) => boolean;
  /**
   * Called with the row's `activity_key` (NOT a URL). The caller is
   * responsible for composing the destination URL with the active scope
   * context (e.g. `?product=…`) so `useScopedSubmissionTarget` on the
   * activity page can pick the right target.
   */
  onOpen: (activityKey: string) => void;
  onEdit?: () => void;
  footer?: React.ReactNode;
}) {
  const total = items.length;
  const doneCount = items.filter((it) => isComplete(it, targetId)).length;

  return (
    <section className="rounded-2xl border border-border bg-card/40">
      <header className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
            {icon}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              {eyebrow}
            </p>
            <h3 className="truncate text-lg font-bold leading-tight">{title}</h3>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={onEdit}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </Button>
          )}
          <span className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold tabular-nums text-muted-foreground">
            {doneCount} / {total}
          </span>
        </div>
      </header>

      {items.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">
          Nenhuma atividade neste escopo.
        </p>
      ) : (
        <ol className="divide-y divide-border/60">
          {items.map((item, i) => {
            const rowKey = `${item.activity_key}::${targetId ?? '_self_'}`;
            return (
              <ChecklistRow
                key={rowKey}
                item={item}
                number={i + 1}
                isNext={rowKey === nextRowKey}
                done={isComplete(item, targetId)}
                onOpen={onOpen}
              />
            );
          })}
        </ol>
      )}
      {footer}
    </section>
  );
}

function ProductGenerateActions({
  productName,
  productId,
  ready,
  navigate,
}: {
  productName: string;
  productId: string;
  ready: boolean;
  navigate: ReturnType<typeof useNavigate>;
}) {
  // The Dashboard hosts both panels; we hand off the active produto via
  // ?product=<id> so PlaybookPanel / PlanejamentoPanel scope their reads,
  // their generation invocation, and the persisted output row to this
  // specific product. Without this, generating from the produto B tab would
  // overwrite product A's Playbook/Planejamento.
  const playbookHref = `/maestro?product=${productId}#playbook`;
  const planejamentoHref = `/maestro?product=${productId}#planejamento`;
  return (
    <div className="flex flex-col gap-3 border-t border-border/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="min-w-0">
        <p className="text-sm font-semibold">
          Gerar para <span className="text-primary">{productName}</span>
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {ready
            ? 'Tudo pronto. Gere o Playbook e o Planejamento deste produto.'
            : 'Conclua todas as atividades deste produto para liberar a geração.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={!ready}
          onClick={() => navigate(playbookHref)}
        >
          <FileText className="h-3.5 w-3.5" />
          Gerar Playbook
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={!ready}
          onClick={() => navigate(planejamentoHref)}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          Gerar Planejamento
        </Button>
      </div>
    </div>
  );
}

function ChecklistRow({
  item,
  number,
  isNext,
  done,
  onOpen,
}: {
  item: ChecklistItem;
  number: number;
  isNext: boolean;
  done: boolean;
  onOpen: (activityKey: string) => void;
}) {
  const status: 'done' | 'available' | 'locked' = done
    ? 'done'
    : item.isUnlocked
      ? 'available'
      : 'locked';
  const interactive = status !== 'locked';

  return (
    <li>
      <button
        type="button"
        disabled={!interactive}
        onClick={() => interactive && onOpen(item.activity_key)}
        className={cn(
          'flex w-full items-center gap-3 px-5 py-3 text-left transition-colors sm:px-6',
          interactive ? 'hover:bg-primary/[0.04]' : 'cursor-not-allowed opacity-60',
          isNext && 'bg-primary/[0.06] hover:bg-primary/10',
        )}
      >
        <span
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-bold tabular-nums',
            status === 'done' && 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500',
            status === 'available' && 'border-primary/50 bg-primary/10 text-primary',
            status === 'locked' && 'border-border bg-muted text-muted-foreground',
          )}
        >
          {status === 'done' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : status === 'locked' ? (
            <Lock className="h-3.5 w-3.5" />
          ) : (
            number
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'truncate text-sm font-semibold leading-tight',
                status === 'locked' && 'text-muted-foreground',
              )}
            >
              {item.label}
            </span>
            {isNext && (
              <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary">
                Próxima
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            Manual {item.day} · Bloco {item.blocoId} · {item.blocoTitle}
          </p>
        </div>

        {status === 'done' ? (
          <Circle className="h-4 w-4 shrink-0 text-emerald-500/40" aria-hidden />
        ) : status === 'available' ? (
          <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        ) : null}
      </button>
    </li>
  );
}

