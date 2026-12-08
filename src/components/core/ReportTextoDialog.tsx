/**
 * Revisão de texto genérica dos relatórios gerados: lista TODA string do
 * report como campo editável (via `report-texto.ts`) e salva de volta no
 * artifact preservando o wrapper — o PDF baixa exatamente o texto revisado.
 *
 * Vale para qualquer relatório sem editor dedicado (Mapa de Decisão, OKR,
 * Plano de 16 Semanas, Evolução, Final). O Diagnóstico mantém o seu editor
 * campo-a-campo com orçamento de caracteres.
 */
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { useUpdateArtifactContent } from "@/hooks/core/useArtifacts";
import {
  aplicarCamposDeTexto,
  extrairCamposDeTexto,
} from "@/lib/core/report-texto";

export function ReportTextoDialog({
  open,
  onOpenChange,
  titulo,
  artifactId,
  cycleId,
  wrapper,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  titulo: string;
  artifactId: string;
  cycleId: string;
  /** Content completo do artifact: {version, generated_at, model, report}. */
  wrapper: Record<string, unknown> & { report?: unknown };
}) {
  const update = useUpdateArtifactContent();
  const campos = useMemo(
    () => extrairCamposDeTexto(wrapper.report ?? null),
    [wrapper.report],
  );
  const [edicoes, setEdicoes] = useState<Record<string, string>>({});

  function valorDe(path: string, original: string): string {
    return edicoes[path] ?? original;
  }

  async function salvar() {
    const report = aplicarCamposDeTexto(wrapper.report ?? null, edicoes);
    await update.mutateAsync({
      id: artifactId,
      cycleId,
      content: { ...wrapper, report } as Record<string, unknown>,
    });
    setEdicoes({});
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Revisar texto: {titulo}</DialogTitle>
          <DialogDescription>
            Ajuste a redação antes de baixar o PDF ou publicar. A estrutura,
            os números e os vínculos ficam intactos, só o texto muda.
            Regenerar o relatório substitui as revisões.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {campos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nada para editar. Gere o relatório primeiro.
            </p>
          ) : (
            campos.map((c) => (
              <div key={c.path} className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  {c.label}
                </Label>
                {c.valor.length > 80 || c.valor.includes("\n") ? (
                  <Textarea
                    rows={Math.min(8, Math.max(2, Math.ceil(c.valor.length / 90)))}
                    value={valorDe(c.path, c.valor)}
                    onChange={(e) =>
                      setEdicoes((s) => ({ ...s, [c.path]: e.target.value }))
                    }
                  />
                ) : (
                  <Input
                    value={valorDe(c.path, c.valor)}
                    onChange={(e) =>
                      setEdicoes((s) => ({ ...s, [c.path]: e.target.value }))
                    }
                  />
                )}
              </div>
            ))
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={salvar}
            disabled={update.isPending || Object.keys(edicoes).length === 0}
          >
            {update.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            Salvar revisão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
