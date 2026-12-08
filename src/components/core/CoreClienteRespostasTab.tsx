/**
 * Aba "Respostas" dentro da gaveta do cliente (Carteira do consultor).
 *
 * Wrapper fino que carrega dados via `useCoreClienteDetalhe` e delega
 * a renderização pro `RespostasByPilarView`. A mesma view é usada na
 * aba Empresas (CoreEmpresaDetalhe), garantindo paridade visual.
 */
import { Skeleton } from "@/components/ui/skeleton";
import { useCoreClienteDetalhe } from "@/hooks/core/useCoreClienteDetalhe";
import { RespostasByPilarView } from "@/components/core/RespostasByPilarView";
import type { MeetingForRespostas } from "@/lib/core-respostas";

export function CoreClienteRespostasTab({
  engagementId,
}: {
  engagementId: string;
}) {
  const { data, isLoading } = useCoreClienteDetalhe(engagementId);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <RespostasByPilarView
      meetings={(data?.meetings ?? []) as MeetingForRespostas[]}
      leaderContacts={(data?.leader_contacts ?? []) as Array<{
        id: string;
        full_name: string;
        cargo: string | null;
      }>}
      profiles={data?.profiles ?? new Map()}
    />
  );
}
