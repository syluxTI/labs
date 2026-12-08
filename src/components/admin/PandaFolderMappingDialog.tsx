import { useEffect, useState } from "react";
import { FolderTree, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
import { cn } from "@/lib/utils";
import { SYNC_TARGETS_FRONT, type SyncTargetKey } from "./course-sync-targets";

/**
 * Mapear pasta do Panda → módulo, e puxar os vídeos da pasta.
 *
 * Extraído de `src/pages/admin/AdminTrilhas.tsx` para a Academia usar o mesmo
 * caminho. Duas diferenças em relação ao original, ambas correções:
 *
 * 1. O botão "Puxar vídeos agora" ficava fora daqui (era um botão solto na
 *    barra do Vanguard), e o texto do diálogo dizia que o mapeamento só serviria
 *    "se você habilitar sync automático no futuro" — o `sync-panda-videos` já
 *    existe e é justamente o que consome este campo. Mapear e sincronizar no
 *    mesmo lugar é o que torna o campo compreensível.
 * 2. Módulo arquivado (`deleted_at`) não é listado: mapeá-lo faria o sync
 *    despejar vídeos num módulo que nenhum aluno vê.
 */

interface ModuloComPasta {
  id: string;
  title: string;
  panda_folder_id: string | null;
}

/** Campos conforme `sync-panda-videos/index.ts` devolve — não invente aqui:
 *  chave errada vira "0 aula(s) importada(s)" numa sincronização que funcionou. */
interface PandaSyncResult {
  success?: boolean;
  modulos_synced?: number;
  aulas_added?: number;
  aulas_updated?: number;
  errors?: Array<{ modulo: string; error: string }>;
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  target: SyncTargetKey;
}

export function PandaFolderMappingDialog({ open, onOpenChange, target }: Props) {
  const cfg = SYNC_TARGETS_FRONT[target];
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const { data: modulos, isLoading } = useQuery({
    queryKey: [cfg.invalidar[0], target],
    enabled: open,
    queryFn: async (): Promise<ModuloComPasta[]> => {
      let q = (supabase as any)
        .schema(cfg.schema)
        .from(cfg.modulos)
        .select(`id, title, panda_folder_id, ${cfg.ordem}`);
      if (cfg.softDelete) q = q.is("deleted_at", null);
      const { data, error } = await q.order(cfg.ordem, { ascending: true });
      if (error) throw error;
      return data as ModuloComPasta[];
    },
  });

  useEffect(() => {
    if (!modulos) return;
    const inicial: Record<string, string> = {};
    for (const m of modulos) inicial[m.id] = m.panda_folder_id ?? "";
    setDrafts(inicial);
  }, [modulos]);

  const alterados = (modulos ?? []).filter(
    (m) => (drafts[m.id] ?? "") !== (m.panda_folder_id ?? ""),
  );

  async function handleSave() {
    if (alterados.length === 0) {
      toast.info("Nenhuma alteração para salvar.");
      return;
    }
    setSaving(true);
    try {
      for (const m of alterados) {
        const { error } = await (supabase as any)
          .schema(cfg.schema)
          .from(cfg.modulos)
          .update({ panda_folder_id: drafts[m.id]?.trim() || null })
          .eq("id", m.id);
        if (error) throw error;
      }
      toast.success(`${alterados.length} módulo(s) atualizado(s).`);
      cfg.invalidar.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    } catch (e) {
      toast.error("Falha ao salvar.", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${(supabase as any).supabaseUrl}/functions/v1/sync-panda-videos?target=${target}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session?.access_token ?? ""}`,
            "Content-Type": "application/json",
          },
        },
      );
      const data = (await res.json()) as PandaSyncResult | { error: string };
      if (!res.ok || "error" in data) {
        throw new Error("error" in data ? data.error : `HTTP ${res.status}`);
      }
      const erros = data.errors ?? [];
      const novas = data.aulas_added ?? 0;
      const atualizadas = data.aulas_updated ?? 0;
      const resumo = `${novas} aula(s) nova(s), ${atualizadas} atualizada(s)`;
      if (erros.length > 0) {
        toast.warning(`Sync parcial: ${resumo}. ${erros.length} erro(s).`, {
          description: erros.slice(0, 3).map((e) => `${e.modulo}: ${e.error}`).join(" • "),
        });
      } else {
        toast.success(`${resumo} — ${data.modulos_synced ?? 0} pasta(s) lida(s).`);
      }
      cfg.invalidar.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    } catch (e) {
      toast.error("Falha ao puxar vídeos do Panda.", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setSyncing(false);
    }
  }

  const comPasta = (modulos ?? []).filter((m) => (drafts[m.id] ?? "").trim().length > 0).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[80vh] max-w-2xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Pastas do Panda Video</DialogTitle>
          <DialogDescription>
            Cole o UUID da pasta do Panda em cada módulo e depois puxe os vídeos: cada vídeo da
            pasta vira uma aula do módulo. Vídeo já importado é atualizado, não duplicado, e
            nada é apagado quando some da pasta.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-3 overflow-y-auto py-2">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : !modulos?.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum módulo ainda. Crie um módulo antes de mapear pastas.
            </p>
          ) : (
            modulos.map((m) => (
              <div key={m.id} className="space-y-1.5">
                <Label htmlFor={`folder-${m.id}`} className="text-sm font-medium">
                  {m.title}
                </Label>
                <Input
                  id={`folder-${m.id}`}
                  placeholder="ex: a1b2c3d4-…"
                  value={drafts[m.id] ?? ""}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  className="font-mono text-sm"
                />
              </div>
            ))
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          {/* Puxar usa o que está SALVO, não o rascunho — daí o aviso quando há
              edição pendente, em vez de sincronizar com o valor antigo em
              silêncio. */}
          <Button
            variant="outline"
            onClick={handleSync}
            disabled={syncing || saving || comPasta === 0 || alterados.length > 0}
            className={cn("gap-2", alterados.length > 0 && "opacity-60")}
            title={
              alterados.length > 0
                ? "Salve os mapeamentos antes de puxar"
                : comPasta === 0
                  ? "Nenhum módulo tem pasta mapeada"
                  : undefined
            }
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Puxar vídeos ({comPasta} pasta{comPasta === 1 ? "" : "s"})
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving || syncing}>
              Fechar
            </Button>
            <Button onClick={handleSave} disabled={saving || isLoading || alterados.length === 0}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar mapeamentos
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Botão + diálogo, para a página não precisar carregar o estado de abertura. */
export function PandaFolderMappingButton({
  target,
  className,
}: {
  target: SyncTargetKey;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} className={cn("gap-2", className)}>
        <FolderTree className="h-4 w-4" />
        Pastas do Panda
      </Button>
      <PandaFolderMappingDialog open={open} onOpenChange={setOpen} target={target} />
    </>
  );
}
