import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, Clock, Folder, Search, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  useCatalogoGrupos,
  useCatalogoVideos,
  type CatalogoVideo,
  type FonteVideo,
} from "@/hooks/useCourseVideoCatalog";
import { SkeletonRows } from "@/components/shared/Skeletons";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Recebe o vídeo escolhido. A tela decide o que fazer com título/descrição. */
  onEscolher: (video: CatalogoVideo) => void;
}

/**
 * Escolher um vídeo que já está no Panda ou no AlpaClass.
 *
 * Navegação em dois níveis (grupo → vídeos) em vez de uma lista única: uma
 * conta do Panda tem centenas de vídeos, e listar tudo de uma vez seria lento e
 * ilegível. A busca filtra dentro do grupo aberto.
 */
export function VideoPickerDialog({ open, onOpenChange, onEscolher }: Props) {
  const [fonte, setFonte] = useState<FonteVideo>("panda");
  const [grupoId, setGrupoId] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const grupos = useCatalogoGrupos(fonte, open);
  const videos = useCatalogoVideos(fonte, grupoId);

  useEffect(() => {
    if (!open) return;
    setGrupoId(null);
    setBusca("");
  }, [open]);

  // Trocar de fonte tem que zerar o grupo: um id de pasta do Panda não
  // significa nada no AlpaClass, e a query dispararia contra a API errada.
  const trocarFonte = (nova: FonteVideo) => {
    setFonte(nova);
    setGrupoId(null);
    setBusca("");
  };

  const grupoAberto = grupos.data?.find((g) => g.id === grupoId) ?? null;

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = videos.data ?? [];
    if (!termo) return lista;
    return lista.filter(
      (v) =>
        v.title.toLowerCase().includes(termo) ||
        (v.contexto ?? "").toLowerCase().includes(termo) ||
        (v.description ?? "").toLowerCase().includes(termo),
    );
  }, [videos.data, busca]);

  const erro = (grupoId ? videos.error : grupos.error) as Error | null;
  const carregando = grupoId ? videos.isLoading : grupos.isLoading;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col">
        <DialogHeader>
          <DialogTitle>Escolher vídeo</DialogTitle>
          <DialogDescription>
            {grupoAberto
              ? `Vídeos em «${grupoAberto.title}»`
              : fonte === "panda"
                ? "Pastas da conta do Panda Video"
                : "Cursos no AlpaClass — inclusive os que ainda estão em rascunho"}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={fonte} onValueChange={(v) => trocarFonte(v as FonteVideo)}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="panda">Panda Video</TabsTrigger>
            <TabsTrigger value="alpaclass">AlpaClass</TabsTrigger>
          </TabsList>
        </Tabs>

        {grupoId && (
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setGrupoId(null)}>
              <ChevronLeft className="mr-1 h-4 w-4" /> Voltar
            </Button>
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-8 pl-8 text-sm"
                placeholder="Filtrar por título…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {carregando && (
            <SkeletonRows rows={4} rowClassName="h-14" className="p-4" />
          )}

          {erro && (
            <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {erro.message}
            </p>
          )}

          {!carregando && !erro && !grupoId && (
            <ul className="space-y-1">
              {(grupos.data ?? []).map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => setGrupoId(g.id)}
                    className="flex w-full items-center gap-2 rounded-lg border p-2 text-left text-sm hover:bg-muted/50"
                  >
                    <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{g.title}</span>
                    {/* Curso em rascunho no AlpaClass continua tendo vídeo
                        válido — mostramos marcado em vez de esconder. */}
                    {g.status && g.status !== "published" && (
                      <Badge variant="outline" className="text-[10px]">
                        {g.status}
                      </Badge>
                    )}
                    {g.count !== null && (
                      <span className="text-xs text-muted-foreground">{g.count}</span>
                    )}
                  </button>
                </li>
              ))}
              {(grupos.data ?? []).length === 0 && (
                <p className="p-4 text-sm text-muted-foreground">
                  {fonte === "panda"
                    ? "Nenhuma pasta encontrada nesta conta do Panda."
                    : "Nenhum curso encontrado no AlpaClass."}
                </p>
              )}
            </ul>
          )}

          {!carregando && !erro && grupoId && (
            <ul className="space-y-1">
              {filtrados.map((v) => (
                <li key={`${v.video_id}-${v.contexto ?? ""}`}>
                  <button
                    type="button"
                    onClick={() => {
                      onEscolher(v);
                      onOpenChange(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border p-2 text-left hover:bg-muted/50",
                    )}
                  >
                    {v.thumbnail_url ? (
                      <img
                        src={v.thumbnail_url}
                        alt=""
                        className="h-12 w-20 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded bg-muted">
                        <Video className="h-4 w-4 text-muted-foreground" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{v.title}</span>
                      {v.contexto && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {v.contexto}
                        </span>
                      )}
                      {v.description && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {v.description}
                        </span>
                      )}
                    </span>
                    {v.duration && (
                      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {v.duration}
                      </span>
                    )}
                  </button>
                </li>
              ))}
              {filtrados.length === 0 && (
                <p className="p-4 text-sm text-muted-foreground">
                  {busca
                    ? "Nada com esse termo aqui."
                    : "Nenhum vídeo neste grupo. No AlpaClass, aula ao vivo ou só com texto não aparece."}
                </p>
              )}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
