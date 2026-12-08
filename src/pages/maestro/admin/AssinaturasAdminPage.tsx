import { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Ban, Loader2, Search, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import {
  useAdminSubscriptions,
  usePlansCatalog,
  useAssignPlan,
  useCancelSubscription,
  type AdminSubscriberRow,
} from '@/hooks/maestro/useAdminSubscriptions';
import type { SubscriptionStatus, PlanRow } from '@/hooks/maestro/useMySubscription';

// Admin view of Maestro paid subscriptions: list every paid_subscriptions row
// with their current plan + status, and let admins assign / change / cancel.
// Granting paid access in the first place still happens on UsuariosAdminPage
// — once a row exists in paid_subscriptions, that user shows up here.

export default function AssinaturasAdminPage() {
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const [search, setSearch] = useState('');
  const [assigning, setAssigning] = useState<AdminSubscriberRow | null>(null);
  const [cancelling, setCancelling] = useState<AdminSubscriberRow | null>(null);

  const subscribersQuery = useAdminSubscriptions(isMaestroAdmin);
  const plansQuery = usePlansCatalog();

  const filtered = useMemo(() => {
    const all = subscribersQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (r) =>
        (r.email ?? '').toLowerCase().includes(q) ||
        (r.full_name ?? '').toLowerCase().includes(q),
    );
  }, [subscribersQuery.data, search]);

  if (roleLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!isMaestroAdmin) return <Navigate to="/maestro" replace />;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Maestro · Admin
          </p>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight leading-[1.1]">
            Assinaturas
          </h1>
          <p className="mt-2 text-sm md:text-base text-muted-foreground">
            Atribua planos, troque o tier e cancele assinaturas dos usuários pagos.
          </p>
        </div>
      </header>

      <div className="rounded-xl border border-border bg-card/40 p-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou e-mail…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {subscribersQuery.isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 px-6 py-14 text-center">
          <p className="text-sm text-muted-foreground">
            {search.trim() ? 'Nenhum usuário encontrado.' : 'Nenhum assinante pago ainda.'}
          </p>
        </div>
      ) : (
        <ul className="rounded-xl border border-border bg-card divide-y divide-border">
          {filtered.map((row) => (
            <SubscriberRow
              key={row.user_id}
              row={row}
              onAssign={() => setAssigning(row)}
              onCancel={() => setCancelling(row)}
            />
          ))}
        </ul>
      )}

      {assigning && (
        <AssignPlanDialog
          open={!!assigning}
          onOpenChange={(o) => !o && setAssigning(null)}
          subscriber={assigning}
          plans={plansQuery.data ?? []}
        />
      )}
      {cancelling && cancelling.subscription && (
        <CancelDialog
          open={!!cancelling}
          onOpenChange={(o) => !o && setCancelling(null)}
          subscriber={cancelling}
        />
      )}
    </div>
  );
}

function SubscriberRow({
  row,
  onAssign,
  onCancel,
}: {
  row: AdminSubscriberRow;
  onAssign: () => void;
  onCancel: () => void;
}) {
  const sub = row.subscription;
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold truncate">
          {row.full_name?.trim() || row.email || row.user_id}
        </p>
        <p className="text-xs text-muted-foreground truncate">{row.email}</p>
      </div>

      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
        {sub ? (
          <span className="inline-flex items-center gap-2">
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-bold uppercase tracking-widest text-primary">
              {sub.plan_name}
            </span>
            <StatusPill status={sub.status} />
          </span>
        ) : (
          <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            Sem plano
          </span>
        )}
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={onAssign}>
            <Sparkles className="w-3.5 h-3.5" />
            {sub ? 'Trocar plano' : 'Atribuir plano'}
          </Button>
          {sub && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5 text-destructive hover:text-destructive"
              onClick={onCancel}
            >
              <Ban className="w-3.5 h-3.5" />
              Cancelar
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function StatusPill({ status }: { status: SubscriptionStatus }) {
  const label =
    status === 'active'
      ? 'Ativa'
      : status === 'past_due'
        ? 'Em atraso'
        : status === 'cancelled'
          ? 'Cancelada'
          : 'Expirada';
  const tone =
    status === 'active'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
      : status === 'past_due'
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
        : 'border-border bg-background text-muted-foreground';
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${tone}`}>
      {label}
    </span>
  );
}

function AssignPlanDialog({
  open,
  onOpenChange,
  subscriber,
  plans,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscriber: AdminSubscriberRow;
  plans: PlanRow[];
}) {
  const { toast } = useToast();
  // Two paths into this dialog: the subscriber already has a subscription
  // (plan switch) or doesn't (first grant via Assinaturas). Either way we
  // route through grant_product_access, which the RPC scopes to pro/business.
  const initialPlanId = subscriber.subscription?.plan_id ?? '';
  const [planId, setPlanId] = useState<string>(initialPlanId);
  const assign = useAssignPlan();

  const submit = async () => {
    const picked = plans.find((p) => p.id === planId);
    if (!picked) {
      toast({ variant: 'destructive', title: 'Selecione um plano.' });
      return;
    }
    if (picked.code !== 'pro' && picked.code !== 'business') {
      toast({
        variant: 'destructive',
        title: 'Plano não permitido por este caminho.',
        description: 'Apenas Pro e Business são atribuíveis aqui.',
      });
      return;
    }
    try {
      await assign.mutateAsync({
        user_id: subscriber.user_id,
        plan_code: picked.code as 'pro' | 'business',
      });
      toast({
        title: subscriber.subscription ? 'Plano atualizado.' : 'Plano atribuído.',
      });
      onOpenChange(false);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível salvar.',
        description: (err as Error).message,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="maestro-theme dark">
        <DialogHeader>
          <DialogTitle>
            {subscriber.subscription ? 'Trocar plano' : 'Atribuir plano'}
          </DialogTitle>
          <DialogDescription>
            {subscriber.full_name?.trim() || subscriber.email}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="plan-pick">Plano</Label>
          <Select value={planId} onValueChange={setPlanId} disabled={assign.isPending}>
            <SelectTrigger id="plan-pick">
              <SelectValue placeholder="Selecione um plano" />
            </SelectTrigger>
            <SelectContent>
              {plans.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} — {planLimitsLabel(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={assign.isPending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={assign.isPending}>
            {assign.isPending ? <><Loader2 className="w-4 h-4 animate-spin mr-1.5" />Salvando…</> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({
  open,
  onOpenChange,
  subscriber,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscriber: AdminSubscriberRow;
}) {
  const { toast } = useToast();
  const cancel = useCancelSubscription();
  const subscription = subscriber.subscription!;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="maestro-theme dark">
        <AlertDialogHeader>
          <AlertDialogTitle>Cancelar a assinatura?</AlertDialogTitle>
          <AlertDialogDescription>
            A assinatura <span className="font-medium">{subscription.plan_name}</span> de{' '}
            <span className="font-medium">{subscriber.full_name?.trim() || subscriber.email}</span>{' '}
            será marcada como cancelada. O histórico fica preservado.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={cancel.isPending}>Voltar</AlertDialogCancel>
          <AlertDialogAction
            disabled={cancel.isPending}
            onClick={async (e) => {
              e.preventDefault();
              try {
                await cancel.mutateAsync({ user_id: subscriber.user_id });
                toast({ title: 'Assinatura cancelada.' });
                onOpenChange(false);
              } catch (err) {
                toast({
                  variant: 'destructive',
                  title: 'Não foi possível cancelar.',
                  description: (err as Error).message,
                });
              }
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {cancel.isPending ? <><Loader2 className="w-4 h-4 animate-spin mr-1.5" />Cancelando…</> : 'Sim, cancelar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function planLimitsLabel(p: { max_businesses: number | null; max_products: number | null; is_consulting: boolean }): string {
  if (p.is_consulting || (p.max_businesses === null && p.max_products === null)) {
    return 'sem limites';
  }
  const b = p.max_businesses === null ? '∞' : `${p.max_businesses} ${p.max_businesses === 1 ? 'negócio' : 'negócios'}`;
  const pr = p.max_products === null ? '∞' : `${p.max_products} ${p.max_products === 1 ? 'produto' : 'produtos'}`;
  return `${b}, ${pr}`;
}
