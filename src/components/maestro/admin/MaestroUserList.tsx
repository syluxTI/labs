import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpCircle,
  Check,
  ClipboardCopy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Ticket,
} from 'lucide-react';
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
import { PasswordStrengthMeter } from '@/components/ui/password-strength';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { formatBrPhoneDisplay } from '@/lib/br-phone';
import { PASSWORD_MIN_LENGTH, validatePassword } from '@/lib/password';

// ───────────── Types ─────────────

export type MaestroUserOrigin =
  | { kind: 'event'; eventId: string; eventName: string; eventSlug: string }
  | { kind: 'paid' };

export interface MaestroUserRow {
  user_id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  company_name: string | null;
  role: 'admin' | 'student' | null;
  granted_at: string;
  origin: MaestroUserOrigin;
}

// ───────────── List ─────────────

/**
 * Renders a list of Maestro users with edit + revoke per row. The list of
 * rows + the edit/revoke handlers are owned by the parent page so a single
 * page-level dialog can handle either action; this keeps the row component
 * presentational. The dialogs themselves are exported below for the parent
 * to mount.
 */
export function MaestroUserList({
  users,
  onEdit,
  onRevoke,
  onUpgrade,
}: {
  users: MaestroUserRow[];
  onEdit: (user: MaestroUserRow) => void;
  onRevoke: (user: MaestroUserRow) => void;
  onUpgrade?: (user: MaestroUserRow) => void;
}) {
  if (users.length === 0) return null;
  return (
    <ul className="space-y-2">
      {users.map((u) => (
        <UserRow
          key={u.user_id}
          user={u}
          onEdit={() => onEdit(u)}
          onRevoke={() => onRevoke(u)}
          onUpgrade={onUpgrade ? () => onUpgrade(u) : undefined}
        />
      ))}
    </ul>
  );
}

function UserRow({
  user,
  onEdit,
  onRevoke,
  onUpgrade,
}: {
  user: MaestroUserRow;
  onEdit: () => void;
  onRevoke: () => void;
  onUpgrade?: () => void;
}) {
  return (
    <li className="rounded-xl border border-border bg-card p-4 flex items-center justify-between gap-4 flex-wrap">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-semibold text-foreground truncate">
            {user.full_name?.trim() || user.email}
          </h3>
          {user.role === 'admin' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 border border-primary/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
              <ShieldCheck className="w-3 h-3" /> Admin
            </span>
          )}
          {user.origin.kind === 'paid' ? (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-500"
              title="Acesso concedido manualmente — cliente pago / direto"
            >
              <ClipboardCopy className="w-3 h-3" /> Pago / Direto
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
              title={`Inscrito pelo evento ${user.origin.eventName}`}
            >
              <Ticket className="w-3 h-3" /> {user.origin.eventName}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground truncate">
          <Mail className="inline w-3 h-3 mr-1 -mt-0.5" />
          {user.email}
          {user.phone && <span className="ml-3">· {formatBrPhoneDisplay(user.phone)}</span>}
          {user.company_name && <span className="ml-3">· {user.company_name}</span>}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {user.origin.kind === 'event' && onUpgrade && (
          <Button
            variant="outline"
            size="sm"
            className="gap-2 border-emerald-500/40 text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-400"
            onClick={onUpgrade}
            title="Converter em assinatura paga (Pro ou Business)"
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            Liberar pago
          </Button>
        )}
        <Button variant="outline" size="sm" className="gap-2" onClick={onEdit}>
          <Pencil className="w-3.5 h-3.5" />
          Editar
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-muted-foreground hover:text-destructive"
          onClick={onRevoke}
          title="Revogar acesso ao Maestro"
        >
          <ShieldOff className="w-3.5 h-3.5" />
          Revogar
        </Button>
      </div>
    </li>
  );
}

// ───────────── Edit dialog ─────────────

/**
 * Edits e-mail and/or password for a Maestro user via the
 * `maestro-admin-update-user` edge function. `invalidateKeys` lets the host
 * page refresh the right query (`'maestro-admin-users'`,
 * `['maestro-event-users', eventId]`, etc.) after a successful save.
 */
export function MaestroEditUserDialog({
  user,
  onOpenChange,
  invalidateKeys,
}: {
  user: MaestroUserRow | null;
  onOpenChange: (open: boolean) => void;
  invalidateKeys: readonly (readonly unknown[])[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setEmail(user?.email ?? '');
    setPassword('');
    setShowPassword(false);
  }, [user?.user_id, user?.email]);

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Nenhum usuário selecionado.');
      const payload: { userId: string; email?: string; password?: string } = {
        userId: user.user_id,
      };
      const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase();
      if (emailChanged) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          throw new Error('Informe um e-mail válido.');
        }
        payload.email = email.trim();
      }
      if (password) {
        const { valid, errors } = validatePassword(password, {
          email: email.trim(),
          name: user.full_name,
          company: user.company_name,
        });
        if (!valid) {
          throw new Error(errors[0]);
        }
        payload.password = password;
      }
      if (!payload.email && !payload.password) {
        throw new Error('Altere o e-mail ou informe uma nova senha.');
      }
      const { data, error } = await supabase.functions.invoke('maestro-admin-update-user', {
        body: payload,
      });
      if (error) {
        const msg =
          (data as { error?: string } | null)?.error ??
          error.message ??
          'Não foi possível atualizar o usuário.';
        throw new Error(msg);
      }
      if ((data as { error?: string } | null)?.error) {
        throw new Error((data as { error: string }).error);
      }
    },
    onSuccess: () => {
      for (const key of invalidateKeys) {
        queryClient.invalidateQueries({ queryKey: key as readonly unknown[] });
      }
      toast({ title: 'Usuário atualizado.' });
      onOpenChange(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao atualizar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const open = user !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="maestro-theme dark">
        <DialogHeader>
          <DialogTitle>Editar usuário</DialogTitle>
          <DialogDescription>
            {user?.full_name?.trim() || user?.email}. Altere o e-mail de login ou defina uma
            nova senha.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-user-email" className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" /> E-mail
            </Label>
            <Input
              id="edit-user-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@exemplo.com"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-user-password" className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" /> Nova senha
            </Label>
            <div className="flex gap-2">
              <Input
                id="edit-user-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Deixe em branco para manter a atual"
                autoComplete="new-password"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="shrink-0"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </Button>
            </div>
            <PasswordStrengthMeter
              password={password}
              email={email.trim()}
              name={user?.full_name}
              company={user?.company_name}
            />
            <p className="text-xs text-muted-foreground">
              Mínimo {PASSWORD_MIN_LENGTH} caracteres, com maiúscula, minúscula e número.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ───────────── Revoke dialog ─────────────

export function MaestroRevokeAccessDialog({
  user,
  onOpenChange,
  invalidateKeys,
}: {
  user: MaestroUserRow | null;
  onOpenChange: (open: boolean) => void;
  invalidateKeys: readonly (readonly unknown[])[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const revoke = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Nenhum usuário selecionado.');
      // Fase 2 TI-390: revoga o entitlement maestro nas empresas do usuário.
      const { data: uc, error: ucErr } = await supabase
        .schema('shared')
        .from('users_companies')
        .select('company_id')
        .eq('user_id', user.user_id);
      if (ucErr) throw ucErr;
      const companyIds = ((uc ?? []) as Array<{ company_id: string }>).map((r) => r.company_id);
      if (companyIds.length === 0) return;
      const { error } = await supabase
        .schema('shared')
        .from('company_entitlements')
        .update({ status: 'revoked' })
        .in('company_id', companyIds)
        .eq('product', 'maestro')
        .in('status', ['active', 'trialing']);
      if (error) throw error;
    },
    onSuccess: () => {
      for (const key of invalidateKeys) {
        queryClient.invalidateQueries({ queryKey: key as readonly unknown[] });
      }
      toast({ title: 'Acesso revogado.' });
      onOpenChange(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao revogar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const open = user !== null;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="maestro-theme dark">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-destructive" />
            Revogar acesso ao Maestro
          </AlertDialogTitle>
          <AlertDialogDescription>
            <strong>{user?.full_name?.trim() || user?.email}</strong> perderá imediatamente o
            acesso ao MaestroIA. A conta e o histórico permanecem — você pode reconceder depois
            pelo botão "Conceder Maestro".
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={revoke.isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={revoke.isPending}
            onClick={(e) => {
              e.preventDefault();
              revoke.mutate();
            }}
          >
            {revoke.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              'Revogar acesso'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ───────────── Upgrade-to-paid dialog ─────────────
//
// Converts an event-cohort user into a paid Pro or Business subscriber. Calls
// public.grant_product_access(user_id, 'maestro', <plan>) which:
//   • DELETEs the event_enrollments row (XOR trigger is deferrable, so the
//     swap happens atomically inside the RPC's transaction).
//   • INSERTs paid_subscriptions (cohort marker + audit trail in notes).
//   • INSERTs the active subscription with the chosen plan_id.
//   • Preserves the user's existing business_profiles row (ON CONFLICT) and
//     primary businesses row (WHERE NOT EXISTS) so they don't have to re-fill
//     cadastro. activity_submissions / products / program_state are untouched
//     (none of them FK to event_enrollments).

type UpgradePlan = 'pro' | 'business';

const UPGRADE_PLAN_COPY: Record<
  UpgradePlan,
  {
    label: string;
    limits: string;
    tagline: string;
    features: readonly string[];
  }
> = {
  pro: {
    label: 'Pro',
    limits: '1 negócio, até 2 produtos',
    tagline: 'Para quem está começando a estruturar.',
    features: ['1 negócio', 'Até 2 produtos', 'Acesso completo ao Maestro'],
  },
  business: {
    label: 'Business',
    limits: '2 negócios, até 4 produtos',
    tagline: 'Para quem opera mais de uma marca.',
    features: ['2 negócios', 'Até 4 produtos', 'Acesso completo ao Maestro'],
  },
};

export function MaestroUpgradeToPaidDialog({
  user,
  onOpenChange,
  invalidateKeys,
}: {
  user: MaestroUserRow | null;
  onOpenChange: (open: boolean) => void;
  invalidateKeys: readonly (readonly unknown[])[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [plan, setPlan] = useState<UpgradePlan>('pro');

  useEffect(() => {
    if (user) setPlan('pro');
  }, [user]);

  const upgrade = useMutation({
    mutationFn: async (chosen: UpgradePlan) => {
      if (!user) throw new Error('Nenhum usuário selecionado.');
      const { error } = await supabase.rpc('grant_product_access', {
        p_user_id: user.user_id,
        p_product: 'maestro',
        p_plan_code: chosen,
      });
      if (error) throw error;
      return chosen;
    },
    onSuccess: (chosen) => {
      for (const key of invalidateKeys) {
        queryClient.invalidateQueries({ queryKey: key as readonly unknown[] });
      }
      toast({
        title: `Plano ${UPGRADE_PLAN_COPY[chosen].label} liberado.`,
        description: 'Os dados do cadastro foram preservados.',
      });
      onOpenChange(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao liberar plano',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const open = user !== null;
  const eventName =
    user?.origin.kind === 'event' ? user.origin.eventName : null;
  const copy = UPGRADE_PLAN_COPY[plan];

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="maestro-theme dark sm:max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-white">
            <ArrowUpCircle className="w-5 h-5 text-primary" />
            Converter em plano pago
          </AlertDialogTitle>
          <AlertDialogDescription>
            <strong>{user?.full_name?.trim() || user?.email}</strong>
            {eventName && (
              <>
                {' '}sai do cohort do evento <em>{eventName}</em> e
              </>
            )}{' '}
            passa a ter uma assinatura paga. O cadastro do negócio, produtos e
            atividades concluídas são preservados — o cliente não precisa
            preencher de novo.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-2 pt-2">
          <Label className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            Escolha o plano
          </Label>
          <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
            {(['pro', 'business'] as const).map((code) => {
              const selected = plan === code;
              const meta = UPGRADE_PLAN_COPY[code];
              return (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={upgrade.isPending}
                  onClick={() => setPlan(code)}
                  className={
                    'group relative flex flex-col gap-3 rounded-xl border p-4 text-left transition disabled:opacity-60 disabled:cursor-not-allowed ' +
                    (selected
                      ? 'border-primary ring-2 ring-primary/40 bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary)/0.25)]'
                      : 'border-border bg-card hover:border-primary/50 hover:bg-primary/5')
                  }
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={
                        'flex h-4 w-4 items-center justify-center rounded-full border-2 transition ' +
                        (selected
                          ? 'border-primary bg-primary'
                          : 'border-muted-foreground/40 bg-transparent')
                      }
                    >
                      {selected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-background" />
                      )}
                    </span>
                    <span className="text-lg font-black tracking-tight text-white">
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground -mt-1">
                    {meta.tagline}
                  </p>
                  <ul className="space-y-1.5">
                    {meta.features.map((f) => (
                      <li
                        key={f}
                        className="flex items-center gap-2 text-sm text-foreground/90"
                      >
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-primary"
                          strokeWidth={3}
                        />
                        {f}
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>
        </div>

        <AlertDialogFooter className="flex-row justify-center gap-2 pt-2 sm:justify-center">
          <AlertDialogCancel
            disabled={upgrade.isPending}
            className="mt-0 h-11 min-w-[120px] border-white/15 bg-transparent text-white/80 hover:bg-white/5 hover:text-white"
          >
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={upgrade.isPending}
            onClick={(e) => {
              e.preventDefault();
              upgrade.mutate(plan);
            }}
            className="h-11 min-w-[180px] gap-2 bg-primary text-primary-foreground font-semibold tracking-tight shadow-[0_8px_24px_-12px_hsl(var(--primary)/0.7)] hover:bg-primary/90 hover:shadow-[0_10px_28px_-10px_hsl(var(--primary)/0.8)] transition"
          >
            {upgrade.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Liberando…
              </>
            ) : (
              <>
                <ArrowUpCircle className="w-4 h-4" />
                Liberar {copy.label}
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
