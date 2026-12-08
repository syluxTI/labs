import { useCallback, useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { PlayCircle, Link2, ChevronDown, ExternalLink, FileText, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PandaVideoPlayer,
  type VideoProgressEvent,
} from "@/components/trilhas/PandaVideoPlayer";
import { useUpdateAulaVideoProgress } from "@/hooks/useTrilhas";
import { downloadStorageFile } from "@/lib/storage-url";
import type { PlanningActionTool } from "@/types/implementation-timeline";

/** Card de uma vídeo-aula da trilha — o iframe só é montado ao expandir (evita N players). */
function TrilhaAulaCard({ tool }: { tool: PlanningActionTool }) {
  const [open, setOpen] = useState(false);
  const updateProgress = useUpdateAulaVideoProgress();

  // Aula do cronograma é conteúdo do Vanguard: grava no schema vanguard, igual
  // a antes de o player passar a receber o destino por prop.
  const handleProgress = useCallback(
    (e: VideoProgressEvent) => {
      updateProgress.mutate({
        aulaId: e.aulaId,
        percent: e.percent,
        reached_50: e.reached50,
        reached_100: e.reached100,
      });
    },
    [updateProgress],
  );

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="rounded-lg border bg-muted/20 overflow-hidden">
        <CollapsibleTrigger className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-muted/40 transition-colors">
          <PlayCircle className="w-4 h-4 text-[#93000E] shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate">{tool.title}</p>
            <p className="text-[10px] text-muted-foreground">Vídeo-aula da trilha</p>
          </div>
          <ChevronDown
            className={cn(
              "w-4 h-4 text-muted-foreground transition-transform shrink-0",
              open && "rotate-180",
            )}
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="p-3 pt-0">
            {/* iframe montado só quando aberto */}
            {open && tool.panda_video_url && (
              <PandaVideoPlayer
                url={tool.panda_video_url}
                title={tool.title}
                aulaId={tool.aula_id}
                onProgress={handleProgress}
              />
            )}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}

/** Link/exemplo externo — abre em nova aba. */
function LinkCard({ tool }: { tool: PlanningActionTool }) {
  return (
    <a
      href={tool.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 hover:bg-muted/40 transition-colors group"
    >
      <Link2 className="w-4 h-4 text-[#93000E] shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium truncate">{tool.title}</p>
        {tool.description && (
          <p className="text-[10px] text-muted-foreground truncate">{tool.description}</p>
        )}
      </div>
      <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-[#93000E] shrink-0" />
    </a>
  );
}

/** Documento anexado pelo consultor — baixa via signed URL (bucket diagnostic-materials). */
function DocumentoCard({ tool }: { tool: PlanningActionTool }) {
  return (
    <button
      type="button"
      onClick={() => tool.path && downloadStorageFile(tool.path)}
      className="w-full flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 hover:bg-muted/40 transition-colors group text-left"
    >
      <FileText className="w-4 h-4 text-[#93000E] shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium truncate">{tool.title}</p>
        {tool.description && (
          <p className="text-[10px] text-muted-foreground truncate">{tool.description}</p>
        )}
      </div>
      <Download className="w-3.5 h-3.5 text-muted-foreground group-hover:text-[#93000E] shrink-0" />
    </button>
  );
}

/**
 * Materiais (vídeo-aulas da trilha + links + documentos) que o consultor anexou a uma ação,
 * exibidos para o cliente na página de Planejamento (BRL-66 / BRL-152).
 */
export function ActionTools({ tools }: { tools: PlanningActionTool[] }) {
  if (!tools || tools.length === 0) return null;
  return (
    <div className="ml-7 mt-2 space-y-1.5">
      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
        Como fazer
      </p>
      {tools.map((tool, idx) =>
        tool.tipo === "trilha_aula" ? (
          <TrilhaAulaCard key={idx} tool={tool} />
        ) : tool.tipo === "documento" ? (
          <DocumentoCard key={idx} tool={tool} />
        ) : (
          <LinkCard key={idx} tool={tool} />
        ),
      )}
    </div>
  );
}
