import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';

/**
 * Página do popup OAuth de Maestro › Métricas. A edge function
 * `maestro-metrics-oauth` redireciona para cá com `?status=success|error&message=`
 * (o gateway de Functions força text/plain em HTML, igual ao Google Calendar).
 * Mostra o resultado e fecha a janela; quem abriu (`useMetricConnections`)
 * recarrega as conexões quando o popup fecha.
 */
export default function MetricasCallback() {
  const [params] = useSearchParams();
  const status = (params.get('status') || 'success').toLowerCase();
  const isSuccess = status === 'success';
  const message =
    params.get('message') ||
    (isSuccess ? 'Plataforma conectada.' : 'Não foi possível conectar a plataforma.');

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        window.close();
      } catch {
        /* alguns navegadores não deixam fechar; a mensagem fica na tela */
      }
    }, isSuccess ? 2500 : 6000);
    return () => clearTimeout(t);
  }, [isSuccess]);

  return (
    <div className="maestro-theme dark flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 text-center shadow-xl">
        <div className={`mx-auto mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full ${isSuccess ? 'bg-status-completed/15 text-status-completed' : 'bg-destructive/15 text-destructive'}`}>
          {isSuccess ? <CheckCircle2 className="h-9 w-9" /> : <XCircle className="h-9 w-9" />}
        </div>
        <p className="text-base font-semibold">{message}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          {isSuccess ? 'Pode fechar esta janela e voltar ao Maestro.' : 'Feche esta janela e tente de novo com a conta da empresa.'}
        </p>
      </div>
    </div>
  );
}
