import { Suspense, lazy, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  MousePointerClick,
  Plug,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Unplug,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SkeletonCards, SkeletonLines } from '@/components/shared/Skeletons';
import { useMaestroDashboard } from '@/hooks/maestro/useMaestroDashboard';
import { useResolvedActiveTarget } from '@/hooks/maestro/useResolvedActiveTarget';
import { useMetricConnections, type MetricConnection } from '@/hooks/maestro/useMetricConnections';
import { activityHref } from '@/lib/maestro/activity-catalog';
import {
  METRICS_CONSUMERS,
  PROVIDERS,
  crossAnalyze,
  delta,
  derive,
  fmtBRL,
  fmtInt,
  fmtMetric,
  fmtPct,
  providerDef,
  type CampaignMetrics,
  type CrossInsight,
  type MaestroDeclared,
  type MetricProvider,
  type MetricSnapshot,
  type PlatformMetrics,
} from '@/lib/maestro/metricas';

const MetricasChart = lazy(() =>
  import('./MetricasChart').then((m) => ({ default: m.MetricasChart })),
);

const CARD = 'rounded-2xl border border-border bg-card p-4 sm:p-5';

/**
 * Maestro › Métricas.
 *
 *   1. Escolha da plataforma (Meta Business, Google Ads, GA4).
 *   2. Aviso de SSO + botão de conexão (popup OAuth).
 *   3. Dashboard da plataforma cruzado com o que o aluno declarou no Maestro.
 *
 * Cada plataforma tem no máximo uma conexão por pessoa; o workspace inteiro
 * (sócios) enxerga as conexões e os snapshots.
 */
export function MetricasPanel() {
  const dashboard = useMaestroDashboard();
  const target = useResolvedActiveTarget();
  const metrics = useMetricConnections();
  const [selected, setSelected] = useState<MetricProvider | null>(null);

  const byProvider = useMemo(() => {
    const map = new Map<MetricProvider, MetricConnection>();
    for (const c of metrics.connections) if (!map.has(c.provider)) map.set(c.provider, c);
    return map;
  }, [metrics.connections]);

  // Abre direto na plataforma já conectada quando só há uma.
  const active: MetricProvider | null =
    selected ?? (byProvider.size === 1 ? [...byProvider.keys()][0] : null);
  const activeConn = active ? byProvider.get(active) ?? null : null;
  const snapshot = activeConn ? metrics.snapshots[activeConn.id]?.data ?? null : null;

  const declared = useMemo<MaestroDeclared>(() => {
    const read = (id: string) => dashboard.metrics.find((m) => m.def.id === id)?.last.value ?? null;
    return {
      company: dashboard.company?.name ?? null,
      leadsMes: read('leads_mes'),
      cpl: read('cpl'),
      conversaoLeadVenda: read('conversao_lead_venda'),
      ticketMedio: read('ticket_medio'),
      cac: read('cac'),
      ltv: read('ltv'),
      churnMensal: read('churn_mensal'),
      investimentoMes: null,
    };
  }, [dashboard.metrics, dashboard.company]);

  if (metrics.isLoading && metrics.connections.length === 0) {
    return (
      <div className="space-y-4">
        <SkeletonCards columns={3} label="Carregando plataformas" />
        <SkeletonLines />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PlatformPicker active={active} byProvider={byProvider} onSelect={setSelected} />

      {active && (
        <ConnectCard
          provider={active}
          connection={activeConn}
          connecting={metrics.connecting === active}
          onConnect={() => metrics.connect(active, target.businessId)}
          onDisconnect={() => activeConn && metrics.disconnect.mutate(activeConn.id)}
          onSync={(accountId, days) =>
            activeConn && metrics.sync.mutate({ connectionId: activeConn.id, accountId, days })
          }
          syncing={metrics.sync.isPending}
          disconnecting={metrics.disconnect.isPending}
        />
      )}

      {active && activeConn && snapshot && (
        <MetricsDashboard
          snapshot={snapshot}
          declared={declared}
          target={dashboard.target}
          onSync={(days) => metrics.sync.mutate({ connectionId: activeConn.id, days })}
          syncing={metrics.sync.isPending}
        />
      )}
    </div>
  );
}

// ─── 1. Escolha da plataforma ───────────────────────────────────────────

function PlatformPicker({
  active,
  byProvider,
  onSelect,
}: {
  active: MetricProvider | null;
  byProvider: Map<MetricProvider, MetricConnection>;
  onSelect: (p: MetricProvider) => void;
}) {
  return (
    <section className={CARD}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-bold leading-tight">
            <Plug className="h-4 w-4 shrink-0 text-primary" />
            Qual plataforma você usa?
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Escolha uma para começar. Dá para conectar as três, uma de cada vez.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {PROVIDERS.map((p) => {
          const conn = byProvider.get(p.id);
          const isActive = active === p.id;
          const connected = conn?.status === 'connected';
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p.id)}
              aria-pressed={isActive}
              className={`group relative flex flex-col items-start gap-3 rounded-2xl border p-4 text-left transition-all duration-200 ${
                isActive
                  ? 'border-primary bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary))]'
                  : 'border-border bg-background/40 hover:border-primary/60 hover:bg-primary/5'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <ProviderMark provider={p.id} />
                {conn ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      connected
                        ? 'border-status-completed/40 bg-status-completed/10 text-status-completed'
                        : 'border-status-pending/40 bg-status-pending/10 text-status-pending'
                    }`}
                  >
                    {connected ? <Check className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    {connected ? 'Conectado' : conn.status === 'needs_account' ? 'Escolher conta' : 'Reconectar'}
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Não conectado
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight">{p.label}</p>
                <p className="mt-1 text-xs leading-snug text-muted-foreground">{p.reads}</p>
              </div>
              <span
                className={`mt-auto inline-flex items-center gap-1 text-xs font-semibold ${
                  isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'
                }`}
              >
                {conn ? 'Abrir' : 'Conectar'}
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Marca da plataforma, desenhada inline (sem depender de asset externo). */
function ProviderMark({ provider, size = 36 }: { provider: MetricProvider; size?: number }) {
  if (provider === 'meta') {
    return (
      <span
        className="inline-flex items-center justify-center rounded-xl bg-[#0866FF]/15 text-[#0866FF]"
        style={{ width: size, height: size }}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="currentColor">
          <path d="M6.9 5C4.5 5 2 8.4 2 12.4 2 15.1 3.3 17 5.3 17c1.9 0 3-1.5 4.8-5l1.2-2.3L12.6 12c1.8 3.5 2.9 5 4.9 5 2 0 3.5-1.9 3.5-4.6C21 8.4 18.6 5 16.3 5c-1.7 0-3 1.5-4.5 4.2L11 10.8C9.7 8 8.4 5 6.9 5zm0 2.3c.8 0 1.7 1.6 3.1 4.4l-.7 1.3c-1.5 2.8-2.2 3.6-3.1 3.6-.9 0-1.6-1-1.6-2.4 0-3 1.1-6.9 2.3-6.9zm9.4 0c1.2 0 2.3 3.9 2.3 6.9 0 1.4-.6 2.4-1.5 2.4-.9 0-1.6-.9-3.1-3.6l-.6-1.2c1.3-2.8 2.1-4.5 2.9-4.5z" />
        </svg>
      </span>
    );
  }
  const google = (
    <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} aria-hidden>
      <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z" />
      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6C4.8 19.8 8.1 22 12 22z" />
      <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1C2.4 8.8 2 10.4 2 12s.4 3.2 1.1 4.6L6.4 14z" />
      <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C17 3 14.7 2 12 2 8.1 2 4.8 4.2 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z" />
    </svg>
  );
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl ${
        provider === 'ga4' ? 'bg-[#F9AB00]/15' : 'bg-[#4285F4]/15'
      }`}
      style={{ width: size, height: size }}
    >
      {google}
    </span>
  );
}

// ─── 2. Aviso de SSO + conexão ──────────────────────────────────────────

function ConnectCard({
  provider,
  connection,
  connecting,
  syncing,
  disconnecting,
  onConnect,
  onDisconnect,
  onSync,
}: {
  provider: MetricProvider;
  connection: MetricConnection | null;
  connecting: boolean;
  syncing: boolean;
  disconnecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync: (accountId: string | undefined, days: number) => void;
}) {
  const def = providerDef(provider);
  const [accountId, setAccountId] = useState<string>('');
  const needsAccount = connection?.status === 'needs_account';
  const expired = connection?.status === 'expired' || connection?.status === 'error';
  const identity = connection?.identity ?? {};
  const who = identity.email || identity.name || null;

  return (
    <section className={CARD}>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-bold leading-tight">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
            Entrar com a conta da empresa
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            O login é feito na própria {def.accountKind}, por SSO. A BRL Labs não vê sua senha e só
            lê relatórios: nada é alterado nas suas campanhas.
          </p>

          <div className="mt-4 rounded-xl border border-status-pending/40 bg-status-pending/10 p-3.5">
            <p className="flex items-start gap-2 text-xs leading-relaxed">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-pending" />
              <span>
                <strong className="font-semibold">Atenção à conta.</strong> {def.ssoNotice}
              </span>
            </p>
          </div>

          <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
            <li className="flex items-start gap-2">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Permissão somente leitura. Você pode desconectar quando quiser.
            </li>
            <li className="flex items-start gap-2">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Sócios do mesmo negócio no Maestro enxergam os números importados.
            </li>
            <li className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              O Maestro usa esses números no Planejamento, no Playbook e nas atividades de marketing, junto com o que você declarou.
            </li>
            <li className="flex items-start gap-2">
              <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Reimportação automática toda semana. Você pode atualizar na hora quando quiser.
            </li>
          </ul>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-background/40 p-4">
          <div className="flex items-center gap-3">
            <ProviderMark provider={provider} size={44} />
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight">{def.label}</p>
              {connection ? (
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {who ? `Conectado como ${who}` : 'Conectado'}
                  {connection.account_name ? ` · ${connection.account_name}` : ''}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-muted-foreground">Ainda não conectado</p>
              )}
            </div>
          </div>

          {!connection && (
            <Button onClick={onConnect} disabled={connecting} className="w-full gap-2">
              {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
              {connecting ? 'Aguardando a plataforma…' : `Conectar com ${def.label}`}
            </Button>
          )}

          {connection && expired && (
            <div className="space-y-2">
              <p className="text-xs text-destructive">
                {connection.last_error || 'A autorização venceu. Conecte de novo.'}
              </p>
              <Button onClick={onConnect} disabled={connecting} className="w-full gap-2">
                {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Reconectar
              </Button>
            </div>
          )}

          {connection && needsAccount && (
            <div className="space-y-2">
              {connection.account_options.length === 0 ? (
                <>
                  <p className="text-xs text-destructive">
                    {connection.last_error ||
                      `A conta autorizada não enxerga nenhuma ${def.accountKind}. Entre com a conta da empresa.`}
                  </p>
                  <Button onClick={onConnect} disabled={connecting} variant="outline" className="w-full gap-2">
                    {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    Conectar com outra conta
                  </Button>
                </>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    Essa conta enxerga {connection.account_options.length} contas. Qual importar?
                  </p>
                  <Select value={accountId} onValueChange={setAccountId}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Escolha a conta" />
                    </SelectTrigger>
                    <SelectContent>
                      {connection.account_options.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.name}
                          {o.extra ? ` · ${o.extra}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    onClick={() => onSync(accountId, 30)}
                    disabled={!accountId || syncing}
                    className="w-full gap-2"
                  >
                    {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    Importar últimos 30 dias
                  </Button>
                </>
              )}
            </div>
          )}

          {connection && connection.status === 'connected' && (
            <div className="space-y-2">
              {!connection.last_sync_at && (
                <Button onClick={() => onSync(undefined, 30)} disabled={syncing} className="w-full gap-2">
                  {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Importar últimos 30 dias
                </Button>
              )}
              {connection.last_sync_at && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-status-completed" />
                  Última importação {new Date(connection.last_sync_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                </p>
              )}
              {connection.account_options.length > 1 && (
                <Select
                  value={connection.account_id ?? ''}
                  onValueChange={(v) => onSync(v, 30)}
                  disabled={syncing}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Trocar de conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {connection.account_options.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          {connection && (
            <button
              type="button"
              onClick={onDisconnect}
              disabled={disconnecting}
              className="inline-flex items-center justify-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-destructive"
            >
              {disconnecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unplug className="h-3.5 w-3.5" />}
              Desconectar {def.label}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

// ─── 3. Dashboard cruzado ───────────────────────────────────────────────

function MetricsDashboard({
  snapshot,
  declared,
  target,
  onSync,
  syncing,
}: {
  snapshot: MetricSnapshot;
  declared: MaestroDeclared;
  target: { businessId: string | null; productId: string | null };
  onSync: (days: number) => void;
  syncing: boolean;
}) {
  const def = providerDef(snapshot.provider);
  const t = snapshot.totals;
  const d = derive(t);
  const p = snapshot.previous;
  const pd = p ? derive(p) : null;
  const isGa4 = snapshot.provider === 'ga4';
  const analysis = useMemo(() => crossAnalyze(snapshot, declared), [snapshot, declared]);
  const hrefFor = (key: string) => activityHref(key, target);

  const tiles: Array<{ label: string; value: string; delta: number | null; betterWhen: 'up' | 'down'; icon: typeof Wallet }> = isGa4
    ? [
        { label: 'Sessões', value: fmtInt(t.sessions), delta: delta(t.sessions, p?.sessions ?? null), betterWhen: 'up', icon: TrendingUp },
        { label: 'Usuários', value: fmtInt(t.users), delta: delta(t.users, p?.users ?? null), betterWhen: 'up', icon: Users },
        { label: 'Eventos-chave', value: fmtInt(t.leads), delta: delta(t.leads, p?.leads ?? null), betterWhen: 'up', icon: MousePointerClick },
        { label: 'Engajamento', value: fmtPct(t.engagementRate, false), delta: delta(t.engagementRate, p?.engagementRate ?? null), betterWhen: 'up', icon: BarChart3 },
      ]
    : [
        { label: 'Investimento', value: fmtBRL(t.spend), delta: delta(t.spend, p?.spend ?? null), betterWhen: 'down', icon: Wallet },
        { label: 'Leads', value: fmtInt(t.leads), delta: delta(t.leads, p?.leads ?? null), betterWhen: 'up', icon: Users },
        { label: 'Custo por lead', value: fmtBRL(d.cpl), delta: delta(d.cpl, pd?.cpl ?? null), betterWhen: 'down', icon: MousePointerClick },
        { label: 'CTR', value: fmtPct(d.ctr, false), delta: delta(d.ctr, pd?.ctr ?? null), betterWhen: 'up', icon: BarChart3 },
      ];

  const periodLabel = `${snapshot.period.start.slice(8, 10)}/${snapshot.period.start.slice(5, 7)} a ${snapshot.period.end.slice(8, 10)}/${snapshot.period.end.slice(5, 7)}`;

  return (
    <div className="space-y-4">
      {/* Cabeçalho + período */}
      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ProviderMark provider={snapshot.provider} />
            <div>
              <p className="text-sm font-bold leading-tight">{snapshot.accountName}</p>
              <p className="text-xs text-muted-foreground">
                {def.label} · {periodLabel} · {snapshot.period.days} dias
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-border p-1">
            {[7, 30, 90].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => onSync(days)}
                disabled={syncing}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  snapshot.period.days === days
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {days} dias
              </button>
            ))}
            <button
              type="button"
              onClick={() => onSync(snapshot.period.days)}
              disabled={syncing}
              aria-label="Atualizar"
              title="Atualizar"
              className="rounded-full p-1.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-xl border border-border bg-background/40 p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tile.icon className="h-3.5 w-3.5" />
                {tile.label}
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums">{tile.value}</p>
              <DeltaLine value={tile.delta} betterWhen={tile.betterWhen} />
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* Série diária */}
        <section className={CARD}>
          <h3 className="mb-1 text-sm font-bold">Dia a dia</h3>
          <p className="mb-3 text-xs text-muted-foreground">
            {isGa4 ? 'Sessões e eventos-chave por dia.' : 'Investimento e leads por dia.'}
          </p>
          {snapshot.daily.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">Sem dados no período.</p>
          ) : (
            <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-muted" aria-label="Carregando gráfico" />}>
              <MetricasChart daily={snapshot.daily} provider={snapshot.provider} />
            </Suspense>
          )}
        </section>

        {/* Campanhas / canais */}
        <section className={CARD}>
          <h3 className="mb-1 text-sm font-bold">
            {snapshot.breakdown.kind === 'campanhas' ? 'Onde o dinheiro está' : 'De onde vêm as visitas'}
          </h3>
          <p className="mb-3 text-xs text-muted-foreground">
            {snapshot.breakdown.kind === 'campanhas' ? 'Investimento por campanha no período.' : 'Sessões por canal no período.'}
          </p>
          <Breakdown items={snapshot.breakdown.items} money={snapshot.breakdown.kind === 'campanhas'} />
          {snapshot.platforms && snapshot.platforms.length > 1 && <PlatformSplit platforms={snapshot.platforms} />}
        </section>
      </div>

      {snapshot.campaigns && snapshot.campaigns.length > 0 && (
        <section className={CARD}>
          <h3 className="mb-1 text-sm font-bold">Campanhas: leads, clientes e retorno</h3>
          <p className="mb-3 text-xs text-muted-foreground">
            O que cada campanha trouxe no período. É esta tabela que o Maestro usa para sugerir onde cortar, manter ou escalar.
          </p>
          <CampaignsTable campaigns={snapshot.campaigns} />
        </section>
      )}

      {/* Cruzamento com o Maestro */}
      <section className={CARD}>
        <div className="mb-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold leading-tight">
            <Sparkles className="h-4 w-4 shrink-0 text-primary" />
            Plataforma × Maestro
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            O que {def.label} mede, ao lado do que você declarou nas atividades
            {declared.company ? ` da ${declared.company}` : ''}. Projeções para 30 dias.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Métrica</th>
                  <th className="px-3 py-2 text-right font-semibold">{def.label}</th>
                  <th className="px-3 py-2 text-right font-semibold">Maestro</th>
                  <th className="px-3 py-2 text-right font-semibold">Diferença</th>
                </tr>
              </thead>
              <tbody>
                {analysis.rows.map((row) => {
                  const diff = delta(row.real, row.declared);
                  const good = diff === null ? null : row.betterWhen === 'up' ? diff >= 0 : diff <= 0;
                  return (
                    <tr key={row.id} className="border-b border-border/60 last:border-0">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold">{row.label}</p>
                        {row.note && <p className="mt-0.5 text-[10px] text-muted-foreground">{row.note}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums">{fmtMetric(row.real, row.unit)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{fmtMetric(row.declared, row.unit)}</td>
                      <td
                        className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                          good === null ? 'text-muted-foreground' : good ? 'text-status-completed' : 'text-destructive'
                        }`}
                      >
                        {diff === null ? '—' : fmtPct(diff)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <EstimatesStrip analysis={analysis} isGa4={isGa4} />
          </div>

          <div className="space-y-2.5">
            {analysis.insights.map((i) => (
              <InsightCard key={i.id} insight={i} href={i.activityKey ? hrefFor(i.activityKey) : null} />
            ))}
          </div>
        </div>
      </section>

      <section className={CARD}>
        <h3 className="flex items-center gap-1.5 text-sm font-bold leading-tight">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          Para onde esses números vão
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Toda geração do Maestro passa a receber o último snapshot de {def.label} ao lado do que você declarou.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {METRICS_CONSUMERS.map((c) => (
            <li key={c.label} className="rounded-xl border border-border bg-background/40 p-3">
              <p className="text-xs font-semibold">{c.label}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{c.detail}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function PlatformSplit({ platforms }: { platforms: PlatformMetrics[] }) {
  const total = platforms.reduce((s, p) => s + p.spend, 0) || 1;
  return (
    <div className="mt-4 border-t border-border pt-3">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Por plataforma</p>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
        {platforms.map((p, idx) => (
          <div
            key={p.platform}
            className={idx % 2 === 0 ? 'h-full bg-primary' : 'h-full bg-primary/50'}
            style={{ width: `${(p.spend / total) * 100}%` }}
            title={`${p.platform}: ${fmtBRL(p.spend)}`}
          />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {platforms.map((p) => (
          <li key={p.platform} className="text-muted-foreground">
            <span className="font-medium text-foreground">{p.platform}</span> {Math.round((p.spend / total) * 100)}% · {fmtInt(p.leads)} leads
          </li>
        ))}
      </ul>
    </div>
  );
}

function CampaignsTable({ campaigns }: { campaigns: CampaignMetrics[] }) {
  const hasPurchases = campaigns.some((c) => c.purchases > 0 || (c.revenue ?? 0) > 0);
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border text-left text-[10px] uppercase tracking-wider text-muted-foreground">
            <th className="px-3 py-2 font-semibold">Campanha</th>
            <th className="px-3 py-2 text-right font-semibold">Investimento</th>
            <th className="px-3 py-2 text-right font-semibold">Leads</th>
            <th className="px-3 py-2 text-right font-semibold">CPL</th>
            {hasPurchases && <th className="px-3 py-2 text-right font-semibold">Compras</th>}
            {hasPurchases && <th className="px-3 py-2 text-right font-semibold">Receita</th>}
          </tr>
        </thead>
        <tbody>
          {campaigns.map((c) => {
            const cpl = c.leads > 0 ? c.spend / c.leads : null;
            return (
              <tr key={c.id || c.name} className="border-b border-border/60 last:border-0">
                <td className="max-w-[16rem] px-3 py-2.5">
                  <p className="truncate font-semibold" title={c.name}>{c.name}</p>
                  {c.objective && <p className="mt-0.5 text-[10px] text-muted-foreground">{c.objective}</p>}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmtBRL(c.spend)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmtInt(c.leads)}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{fmtBRL(cpl)}</td>
                {hasPurchases && <td className="px-3 py-2.5 text-right tabular-nums">{fmtInt(c.purchases)}</td>}
                {hasPurchases && <td className="px-3 py-2.5 text-right tabular-nums">{fmtBRL(c.revenue)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DeltaLine({ value, betterWhen }: { value: number | null; betterWhen: 'up' | 'down' }) {
  if (value === null) return <p className="mt-1 text-[10px] text-muted-foreground">sem período anterior</p>;
  const good = betterWhen === 'up' ? value >= 0 : value <= 0;
  return (
    <p className={`mt-1 inline-flex items-center gap-0.5 text-[10px] font-medium ${good ? 'text-status-completed' : 'text-destructive'}`}>
      {value >= 0 ? <ArrowUp className="h-2.5 w-2.5" /> : <ArrowDown className="h-2.5 w-2.5" />}
      {fmtPct(value)} vs. período anterior
    </p>
  );
}

function Breakdown({ items, money }: { items: Array<{ label: string; value: number }>; money: boolean }) {
  if (items.length === 0) {
    return <p className="py-10 text-center text-xs text-muted-foreground">Sem dados no período.</p>;
  }
  const max = Math.max(...items.map((i) => i.value), 1);
  const total = items.reduce((s, i) => s + i.value, 0) || 1;
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex items-center justify-between gap-3 text-xs">
            <span className="truncate font-medium">{i.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {money ? fmtBRL(i.value) : fmtInt(i.value)} · {Math.round((i.value / total) * 100)}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function EstimatesStrip({ analysis, isGa4 }: { analysis: ReturnType<typeof crossAnalyze>; isGa4: boolean }) {
  const e = analysis.estimates;
  if (isGa4) return null;
  const cells = [
    { label: 'Vendas esperadas/mês', value: fmtInt(e.vendasEsperadas) },
    { label: 'Receita esperada/mês', value: fmtBRL(e.receitaEsperada) },
    { label: 'CAC real', value: fmtBRL(e.cacReal) },
    { label: 'Retorno por R$ 1', value: e.retorno === null ? 'sem dado' : `R$ ${e.retorno.toFixed(2)}` },
  ];
  return (
    <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-4">
      {cells.map((c) => (
        <div key={c.label} className="bg-card px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{c.label}</p>
          <p className="mt-0.5 text-sm font-bold tabular-nums">{c.value}</p>
        </div>
      ))}
    </div>
  );
}

const TONE: Record<CrossInsight['tone'], { ring: string; icon: typeof CheckCircle2; iconColor: string }> = {
  bom: { ring: 'border-status-completed/40 bg-status-completed/10', icon: CheckCircle2, iconColor: 'text-status-completed' },
  atencao: { ring: 'border-status-pending/40 bg-status-pending/10', icon: AlertTriangle, iconColor: 'text-status-pending' },
  critico: { ring: 'border-destructive/40 bg-destructive/10', icon: AlertTriangle, iconColor: 'text-destructive' },
  neutro: { ring: 'border-border bg-background/40', icon: Sparkles, iconColor: 'text-primary' },
};

function InsightCard({ insight, href }: { insight: CrossInsight; href: string | null }) {
  const tone = TONE[insight.tone];
  const Icon = tone.icon;
  return (
    <div className={`rounded-xl border p-3.5 ${tone.ring}`}>
      <p className="flex items-start gap-2 text-sm font-semibold leading-tight">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone.iconColor}`} />
        {insight.title}
      </p>
      <p className="mt-1.5 pl-6 text-xs leading-relaxed text-muted-foreground">{insight.body}</p>
      {href && insight.activityLabel && (
        <Link
          to={href}
          className="mt-2 inline-flex items-center gap-1 pl-6 text-xs font-semibold text-primary hover:underline"
        >
          Revisar {insight.activityLabel}
          <ArrowRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}
