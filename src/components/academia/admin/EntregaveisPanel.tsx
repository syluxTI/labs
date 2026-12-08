import { Lock, LockOpen } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { SkeletonRows } from "@/components/shared/Skeletons";
import { cn } from "@/lib/utils";
import { ENTREGAVEIS } from "@/data/academia/entregaveis";
import {
  useDefinirBloqueioDoEntregavel,
  useEntregaveisBloqueados,
} from "@/hooks/academia/useEntregaveisConfig";

export function EntregaveisPanel() {
  const { data: bloqueios, isLoading } = useEntregaveisBloqueados();
  const definir = useDefinirBloqueioDoEntregavel();

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold">Entregáveis</h3>
        <p className="text-xs text-muted-foreground">
          Ligue a chave para bloquear o download do modelo. O aluno continua vendo o cartão, com
          um cadeado no lugar do botão.
        </p>
      </div>

      {isLoading ? (
        <SkeletonRows rows={ENTREGAVEIS.length} label="Carregando entregáveis" />
      ) : (
        <ul className="space-y-2">
          {ENTREGAVEIS.map((entregavel) => {
            const bloqueado = bloqueios?.[entregavel.id] ?? false;
            const Icone = entregavel.icone;
            return (
              <li
                key={entregavel.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-background p-2.5"
              >
                <Icone className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{entregavel.titulo}</p>
                  <p className="truncate text-xs text-muted-foreground">{entregavel.resumo}</p>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 text-xs font-medium",
                    bloqueado ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {bloqueado ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                  {bloqueado ? "Bloqueado" : "Liberado"}
                </span>
                <Switch
                  checked={bloqueado}
                  disabled={definir.isPending}
                  aria-label={`${bloqueado ? "Liberar" : "Bloquear"} ${entregavel.titulo}`}
                  onCheckedChange={(valor) =>
                    definir.mutate({ entregavelId: entregavel.id, bloqueado: valor })
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
