import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { SyncTargetKey } from "./course-sync-targets";

/**
 * Importar cursos do AlpaClass: prévia com checkbox por módulo, depois importa
 * só o que foi marcado.
 *
 * Extraído de `src/pages/admin/AdminTrilhas.tsx`, onde o fluxo nasceu, para a
 * Academia usar o MESMO caminho em vez de um paralelo. A edge function já era
 * multi-produto desde `course-sync-targets.ts`; faltava a tela.
 *
 * O que faz o preview valer a pena: o `sync-alpaclass` cria um módulo por par
 * curso+módulo do AlpaClass. Sem escolher, uma conta com 8 cursos despeja
 * dezenas de módulos na trilha, e desfazer isso é manual.
 */

interface SyncPreviewModule {
  id: number;
  name: string;
  lessons: number;
}

interface SyncPreview {
  content: string;
  content_id: number;
  status?: string;
  modules: SyncPreviewModule[];
}

interface AlpaClassSyncResult {
  success: boolean;
  dry_run: boolean;
  contents_processed: number;
  modules_upserted: number;
  aulas_upserted: number;
  aulas_skipped_no_video: number;
  errors: Array<{ scope: string; error: string }>;
  preview: SyncPreview[];
}

interface Props {
  target: SyncTargetKey;
  /** Chamado depois de uma importação bem-sucedida, para invalidar as queries. */
  onImported: () => void;
  /**
   * Classe do botão de confirmar. O default é o vermelho do Vanguard, que é a
   * paleta da Academia hoje também — trocar depois é este prop, não um find
   * and replace.
   */
  accentClass?: string;
  className?: string;
}

const ACCENT_PADRAO = "bg-[#93000E] hover:bg-[#93000E]/90 text-white";

export function AlpaClassSyncButton({
  target,
  onImported,
  accentClass = ACCENT_PADRAO,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<AlpaClassSyncResult | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [importing, setImporting] = useState(false);

  async function chamar(query: string, body?: unknown): Promise<AlpaClassSyncResult> {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(
      `${(supabase as any).supabaseUrl}/functions/v1/sync-alpaclass?${query}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session?.access_token ?? ""}`,
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    );
    const data = (await res.json()) as AlpaClassSyncResult | { error: string };
    if (!res.ok || "error" in data) {
      throw new Error("error" in data ? data.error : `HTTP ${res.status}`);
    }
    return data;
  }

  async function handlePreview() {
    setPreviewing(true);
    setPreview(null);
    setSelected(new Set());
    setOpen(true);
    try {
      setPreview(await chamar(`dry_run=true&target=${target}`));
      // Default: nada marcado — o admin opta módulo a módulo.
      setSelected(new Set());
    } catch (e) {
      toast.error("Falha ao consultar AlpaClass.", {
        description: e instanceof Error ? e.message : String(e),
      });
      setOpen(false);
    } finally {
      setPreviewing(false);
    }
  }

  async function handleImport() {
    if (selected.size === 0) {
      toast.error("Selecione pelo menos um módulo para importar.");
      return;
    }
    setImporting(true);
    try {
      const data = await chamar(`target=${target}`, {
        selected_module_ids: Array.from(selected),
      });
      if (data.errors.length > 0) {
        toast.warning(
          `Sync parcial: ${data.modules_upserted} módulos, ${data.aulas_upserted} aulas. ${data.errors.length} erro(s).`,
          {
            description: data.errors
              .slice(0, 3)
              .map((e) => `${e.scope}: ${e.error}`)
              .join(" • "),
          },
        );
      } else {
        toast.success(
          `Importado: ${data.modules_upserted} módulos, ${data.aulas_upserted} aulas (${data.aulas_skipped_no_video} aulas sem vídeo ignoradas).`,
        );
      }
      onImported();
      setOpen(false);
      setPreview(null);
      setSelected(new Set());
    } catch (e) {
      toast.error("Falha ao importar AlpaClass.", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setImporting(false);
    }
  }

  function toggleModule(moduleId: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) next.delete(moduleId);
      else next.add(moduleId);
      return next;
    });
  }

  function toggleContent(content: SyncPreview) {
    setSelected((prev) => {
      const next = new Set(prev);
      const ids = content.modules.map((m) => m.id);
      const allSelected = ids.every((id) => next.has(id));
      if (allSelected) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  }

  function toggleAll() {
    if (!preview) return;
    const allIds = preview.preview.flatMap((c) => c.modules.map((m) => m.id));
    setSelected((prev) => {
      const allSelected = allIds.every((id) => prev.has(id));
      return new Set(allSelected ? [] : allIds);
    });
  }

  const todosIds = preview?.preview.flatMap((c) => c.modules.map((m) => m.id)) ?? [];
  const todosMarcados = todosIds.length > 0 && todosIds.every((id) => selected.has(id));

  return (
    <>
      <Button
        variant="outline"
        onClick={handlePreview}
        disabled={previewing}
        className={cn("gap-2", className)}
      >
        {previewing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        Sincronizar AlpaClass
      </Button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (importing) return;
          setOpen(o);
          if (!o) setPreview(null);
        }}
      >
        <DialogContent className="flex max-h-[80vh] max-w-2xl flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Sincronizar com AlpaClass</DialogTitle>
            <DialogDescription>
              Preview do que será importado. Módulos e aulas com IDs do AlpaClass já existentes
              são atualizados; novos são criados. Nada existente fora do AlpaClass é apagado.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-2">
            {previewing && (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            )}
            {preview && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="text-muted-foreground">
                    <strong>{preview.contents_processed}</strong> cursos ·{" "}
                    <strong>{selected.size}</strong> módulo(s) selecionado(s)
                  </div>
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-xs text-[#93000E] hover:underline"
                  >
                    {todosMarcados ? "Desmarcar tudo" : "Selecionar tudo"}
                  </button>
                </div>
                {(preview.preview ?? []).map((c) => {
                  const moduleIds = c.modules.map((m) => m.id);
                  const allSelected =
                    moduleIds.length > 0 && moduleIds.every((id) => selected.has(id));
                  const someSelected = moduleIds.some((id) => selected.has(id));
                  return (
                    <div key={c.content_id} className="space-y-2 rounded border p-3">
                      <label className="flex cursor-pointer select-none items-center gap-2 font-medium">
                        <Checkbox
                          checked={allSelected ? true : someSelected ? "indeterminate" : false}
                          onCheckedChange={() => toggleContent(c)}
                        />
                        <span>{c.content}</span>
                      </label>
                      <ul className="space-y-1 pl-7">
                        {c.modules.map((m) => (
                          <li key={m.id}>
                            <label className="flex cursor-pointer select-none items-center gap-2 text-sm">
                              <Checkbox
                                checked={selected.has(m.id)}
                                onCheckedChange={() => toggleModule(m.id)}
                              />
                              <span>
                                {m.name}{" "}
                                <span className="text-xs text-muted-foreground">
                                  — {m.lessons} aula(s)
                                </span>
                              </span>
                            </label>
                          </li>
                        ))}
                        {c.modules.length === 0 && (
                          <li className="text-xs italic text-muted-foreground">
                            Sem módulos retornados.
                          </li>
                        )}
                      </ul>
                    </div>
                  );
                })}
                {(preview.preview ?? []).length === 0 && (
                  <div className="py-6 text-center text-muted-foreground">
                    Nenhum conteúdo retornado pela API do AlpaClass.
                  </div>
                )}
                {preview.errors.length > 0 && (
                  <div className="space-y-1 rounded border border-destructive/30 p-3 text-xs">
                    <div className="font-medium text-destructive">Avisos da prévia:</div>
                    {preview.errors.map((e, i) => (
                      <div key={i} className="text-muted-foreground">
                        {e.scope}: {e.error}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={importing}>
              Cancelar
            </Button>
            <Button
              onClick={handleImport}
              disabled={importing || selected.size === 0}
              className={accentClass}
            >
              {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Importar selecionados ({selected.size})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
