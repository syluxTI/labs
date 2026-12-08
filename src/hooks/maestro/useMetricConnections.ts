import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';
import type { MetricProvider, MetricSnapshot } from '@/lib/maestro/metricas';

/**
 * Maestro › Métricas: conexões OAuth (Meta Business / Google Ads / GA4) do
 * workspace, o último snapshot de cada uma, e as ações de conectar (popup),
 * sincronizar, escolher a conta e desconectar.
 *
 * Fluxo de conexão igual ao do Google Calendar (`useConnectGoogleCalendar`):
 * POST em `maestro-metrics-oauth` devolve a `auth_url`, abre num popup, a
 * plataforma volta no GET da mesma function, que grava a conexão e redireciona
 * para `/maestro/metricas/callback`; aqui, quando o popup fecha, as queries
 * são invalidadas.
 */

export type MetricConnectionStatus = 'connected' | 'needs_account' | 'expired' | 'error';

export interface MetricAccountOption {
  id: string;
  name: string;
  currency?: string;
  extra?: string;
}

export interface MetricConnection {
  id: string;
  user_id: string;
  company_id: string | null;
  provider: MetricProvider;
  identity: { email?: string; name?: string; domain?: string; id?: string };
  account_options: MetricAccountOption[];
  account_id: string | null;
  account_name: string | null;
  status: MetricConnectionStatus;
  last_sync_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface MetricSnapshotRow {
  id: string;
  connection_id: string;
  period_start: string;
  period_end: string;
  data: MetricSnapshot;
  fetched_at: string;
}

// As tabelas de métricas ainda não estão nos tipos gerados do schema maestro;
// o cast evita depender do `db:types` para compilar.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = maestroClient as unknown as { from: (table: string) => any };

export function useMetricConnections() {
  const { user } = useAuthContext();
  const { memberIds } = useMaestroWorkspaceMembers();
  const qc = useQueryClient();
  const [connecting, setConnecting] = useState<MetricProvider | null>(null);

  const connectionsKey = ['maestro-metric-connections', user?.id, memberIds] as const;

  const connections = useQuery({
    queryKey: connectionsKey,
    enabled: !!user,
    queryFn: async (): Promise<MetricConnection[]> => {
      const { data, error } = await db
        .from('metric_connections')
        .select('*')
        .in('user_id', memberIds)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as MetricConnection[];
    },
  });

  const connectionIds = (connections.data ?? []).map((c) => c.id);
  const snapshots = useQuery({
    queryKey: ['maestro-metric-snapshots', connectionIds],
    enabled: connectionIds.length > 0,
    queryFn: async (): Promise<Record<string, MetricSnapshotRow>> => {
      const { data, error } = await db
        .from('metric_snapshots')
        .select('*')
        .in('connection_id', connectionIds)
        .order('fetched_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      const latest: Record<string, MetricSnapshotRow> = {};
      for (const row of (data ?? []) as MetricSnapshotRow[]) {
        if (!latest[row.connection_id]) latest[row.connection_id] = row;
      }
      return latest;
    },
  });

  const invalidate = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['maestro-metric-connections'] });
    qc.invalidateQueries({ queryKey: ['maestro-metric-snapshots'] });
  }, [qc]);

  const connect = useCallback(
    async (provider: MetricProvider, companyId: string | null) => {
      setConnecting(provider);
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session?.access_token) {
          toast.error('Sessão expirada. Faça login novamente.');
          setConnecting(null);
          return;
        }
        const resp = await supabase.functions.invoke('maestro-metrics-oauth', {
          method: 'POST',
          body: { provider, origin: window.location.origin, companyId },
        });
        if (resp.error) {
          let msg = resp.error.message;
          try {
            const body = await (resp.error as { context?: Response }).context?.json();
            if (body?.error) msg = body.error;
          } catch {
            /* corpo não era JSON */
          }
          throw new Error(msg);
        }
        const authUrl = (resp.data as { auth_url?: string } | null)?.auth_url;
        if (!authUrl) throw new Error('URL de autorização não recebida.');

        const popup = window.open(authUrl, 'maestro-metrics-oauth', 'width=560,height=720,scrollbars=yes');
        if (!popup) {
          // Popup bloqueado: segue na mesma aba.
          window.location.href = authUrl;
          return;
        }
        const timer = setInterval(() => {
          if (popup.closed) {
            clearInterval(timer);
            invalidate();
            setConnecting(null);
          }
        }, 800);
        setTimeout(() => {
          clearInterval(timer);
          setConnecting(null);
        }, 180_000);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Não foi possível iniciar a conexão.');
        setConnecting(null);
      }
    },
    [invalidate],
  );

  const sync = useMutation({
    mutationFn: async (args: { connectionId: string; accountId?: string; days?: number }) => {
      const resp = await supabase.functions.invoke('maestro-metrics-sync', { body: args });
      if (resp.error) {
        let msg = resp.error.message;
        try {
          const body = await (resp.error as { context?: Response }).context?.json();
          if (body?.error) msg = body.error;
        } catch {
          /* idem */
        }
        throw new Error(msg);
      }
      return (resp.data as { snapshot: MetricSnapshot }).snapshot;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Métricas atualizadas.');
    },
    onError: (err: Error) => toast.error(err.message || 'Não foi possível sincronizar.'),
  });

  const disconnect = useMutation({
    mutationFn: async (connectionId: string) => {
      const { error } = await db.from('metric_connections').delete().eq('id', connectionId);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Plataforma desconectada.');
    },
    onError: (err: Error) => toast.error(err.message || 'Não foi possível desconectar.'),
  });

  return {
    connections: connections.data ?? [],
    snapshots: snapshots.data ?? {},
    isLoading: connections.isLoading || (connectionIds.length > 0 && snapshots.isLoading),
    connecting,
    connect,
    sync,
    disconnect,
    refresh: invalidate,
  };
}
