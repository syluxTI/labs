import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { useAtasAprovadas } from "@/hooks/core/useAtasAprovadas";
import type { AtaContent } from "@/components/core/CoreAtaEditor";

interface ClienteAtasCardProps {
  cycleId: string | undefined;
  companyName: string;
}

/**
 * Atas aprovadas no Mapa do CORE (visão do staff/líder). Somente leitura: o
 * cliente só baixa o PDF, nunca edita. Quais atas entram e o download moram
 * em `useAtasAprovadas`.
 */
export function ClienteAtasCard({ cycleId, companyName }: ClienteAtasCardProps) {
  const { aprovadas, isLoading, baixando, baixar } = useAtasAprovadas(
    cycleId,
    companyName,
  );

  if (!cycleId) return null;

  return (
    <CorePanel
      icon={FileText}
      title="Atas das reuniões"
      description="Resumo aprovado de cada reunião, pronto para download."
    >
      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : aprovadas.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">
          As atas das suas reuniões aparecem aqui assim que a equipe BRL
          aprová-las.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {aprovadas.map((ata) => {
            const content = ata.content as unknown as AtaContent;
            const dateStr = content?.data_reuniao
              ? format(parseISO(content.data_reuniao), "dd/MM/yyyy", {
                  locale: ptBR,
                })
              : null;
            return (
              <li
                key={ata.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{ata.title}</p>
                  {dateStr ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {dateStr}
                    </p>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => baixar(ata)}
                  disabled={baixando === ata.id}
                >
                  {baixando === ata.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Baixar PDF
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </CorePanel>
  );
}
