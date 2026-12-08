import { useMemo, useState } from "react";
import { FileSearch, Search, X, Building2, Radar, Brain, Leaf, Activity } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DashboardWidget } from "../components/DashboardWidget";
import { useAtividadesClients, type ClientOption } from "./atividades/shared";
import { TrilhasViewer } from "./atividades/TrilhasViewer";
import { MaestroViewer } from "./atividades/MaestroViewer";
import { AtlasViewer } from "./atividades/AtlasViewer";
import { PulsoViewer } from "./atividades/PulsoViewer";

export function AtividadesTab() {
  const { isAdmin } = useAuthContext();
  // Reset (arquivar/remover respostas) é exclusivo do admin. O consultor só
  // visualiza e baixa documentos — o RLS/RPC também barram reset no servidor.
  const canReset = isAdmin;
  const { data: clients, isLoading } = useAtividadesClients();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ClientOption | null>(null);

  const matches = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = clients ?? [];
    const filtered = term
      ? list.filter(
          (c) =>
            c.name.toLowerCase().includes(term) ||
            c.email?.toLowerCase().includes(term) ||
            c.company?.toLowerCase().includes(term),
        )
      : list;
    return filtered.slice(0, 50);
  }, [clients, search]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-2">
        <FileSearch className="h-4 w-4 text-primary" />
        <h2 className="text-base font-semibold text-foreground">Atividades dos clientes</h2>
        <span className="text-xs text-muted-foreground">
          Respostas e documentos gerados por produto
        </span>
      </div>

      {/* Seletor de cliente — quando nenhum cliente está selecionado, o card
          preenche a altura da tela e a lista rola por dentro. */}
      <DashboardWidget
        id="atv-cliente"
        title="Cliente"
        description="Selecione um cliente para inspecionar"
        wide
        className={selected ? undefined : "h-[calc(100dvh-190px)]"}
      >
        {selected ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-foreground">{selected.name}</div>
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="truncate">{selected.email ?? "—"}</span>
                {selected.company && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3" /> {selected.company}
                  </span>
                )}
              </div>
              {selected.products.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {selected.products.map((p) => (
                    <Badge
                      key={p}
                      variant="outline"
                      className="border-border text-[10px] capitalize text-muted-foreground"
                    >
                      {p}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setSearch("");
              }}
              className="inline-flex flex-shrink-0 items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-[12px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" /> Trocar
            </button>
          </div>
        ) : (
          <div className="relative flex h-full min-h-0 flex-col">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, email ou empresa…"
                className="pl-9"
                disabled={isLoading}
              />
            </div>
            {isLoading ? (
              <div className="mt-2 space-y-1.5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-9 w-full bg-muted" />
                ))}
              </div>
            ) : (
              <>
                <p className="mt-2 mb-1 text-[11px] text-muted-foreground">
                  {(clients?.length ?? 0)} cliente{(clients?.length ?? 0) === 1 ? "" : "s"}
                  {search.trim() ? ` · ${matches.length} no filtro` : ""}
                </p>
                <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                  {matches.length === 0 ? (
                    <li className="px-2 py-2 text-[12px] text-muted-foreground">
                      {clients && clients.length === 0
                        ? "Nenhum cliente encontrado (verifique se há clientes com acesso/perfil)."
                        : "Nenhum cliente corresponde à busca."}
                    </li>
                  ) : (
                    matches.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(c)}
                          className="flex w-full items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-left transition-colors hover:border-primary/50"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[12.5px] font-medium text-foreground">
                              {c.name}
                            </div>
                            <div className="truncate text-[11px] text-muted-foreground">
                              {c.email ?? "—"}
                              {c.company ? ` · ${c.company}` : ""}
                            </div>
                          </div>
                          {c.products.length > 0 && (
                            <span className="flex-shrink-0 text-[10px] text-muted-foreground">
                              {c.products.length} produto{c.products.length > 1 ? "s" : ""}
                            </span>
                          )}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </>
            )}
          </div>
        )}
      </DashboardWidget>

      {/* Conteúdo por produto */}
      {selected && (
        <Tabs defaultValue="trilhas" className="w-full">
          {/* h-auto: a base do TabsList fixa h-10; no grid 2×2 do mobile a
              segunda linha vazaria por baixo do conteúdo seguinte. */}
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-card p-1 sm:h-10 sm:inline-flex sm:w-auto sm:grid-cols-none">
            <TabsTrigger
              value="trilhas"
              className="gap-1.5 text-[12px] data-[state=active]:bg-[#93000E] data-[state=active]:text-white"
            >
              <Radar className="h-3.5 w-3.5" /> Trilhas Vanguard
            </TabsTrigger>
            <TabsTrigger
              value="maestro"
              className="gap-1.5 text-[12px] data-[state=active]:bg-[#E63534] data-[state=active]:text-white"
            >
              <Brain className="h-3.5 w-3.5" /> Maestro
            </TabsTrigger>
            <TabsTrigger
              value="atlas"
              className="gap-1.5 text-[12px] data-[state=active]:bg-[#8BBF4A] data-[state=active]:text-[#1A1A1A]"
            >
              <Leaf className="h-3.5 w-3.5" /> Atlas
            </TabsTrigger>
            <TabsTrigger
              value="pulso"
              className="gap-1.5 text-[12px] data-[state=active]:bg-[#5EC3E6] data-[state=active]:text-[#1A1A1A]"
            >
              <Activity className="h-3.5 w-3.5" /> Pulso
            </TabsTrigger>
          </TabsList>

          <TabsContent value="trilhas" className="mt-4 focus-visible:outline-none">
            <DashboardWidget id="atv-trilhas" title="Trilhas Vanguard" description="Questionários e respostas das aulas" wide>
              <TrilhasViewer userId={selected.id} canReset={canReset} />
            </DashboardWidget>
          </TabsContent>
          <TabsContent value="maestro" className="mt-4 focus-visible:outline-none">
            <DashboardWidget id="atv-maestro" title="Maestro IA" description="Atividades, respostas e documentos" wide>
              <MaestroViewer
                userId={selected.id}
                hasMaestro={selected.products.includes("maestro")}
                canReset={canReset}
              />
            </DashboardWidget>
          </TabsContent>
          <TabsContent value="atlas" className="mt-4 focus-visible:outline-none">
            <DashboardWidget id="atv-atlas" title="Atlas" description="Atividades, respostas e documentos do evento" wide>
              <AtlasViewer userId={selected.id} canReset={canReset} />
            </DashboardWidget>
          </TabsContent>
          <TabsContent value="pulso" className="mt-4 focus-visible:outline-none">
            <DashboardWidget id="atv-pulso" title="Pulso" description="Atividades, respostas e documentos do evento" wide>
              <PulsoViewer userId={selected.id} canReset={canReset} />
            </DashboardWidget>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
