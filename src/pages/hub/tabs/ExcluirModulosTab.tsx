import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Trash2, Search, Building2, ChevronDown, ShieldAlert } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonRows } from "@/components/shared/Skeletons";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { DashboardWidget } from "../components/DashboardWidget";
import {
  useAtividadesClients,
  ResetDialog,
  prettifyKey,
  type ClientOption,
} from "./atividades/shared";
import {
  MODULOS,
  chavesDaAbaAtividades,
  excluirAtividade,
  excluirModuloTodo,
  fetchCatalogo,
  fetchConteudoEmLote,
  keyCatalogo,
  keyConteudoLote,
  type AtividadeDef,
  type ConteudoEmLote,
  type ConteudoModulo,
  type ModuloDef,
} from "./excluir-modulos/modulos";
import {
  FILTRO_QUALQUER,
  passaNoFiltro,
  rotuloDoFiltro,
  type FiltroData,
} from "./excluir-modulos/filtro-data";
import { FiltroDeData } from "./excluir-modulos/FiltroDeData";

/**
 * Hub › Excluir módulos (admin).
 *
 * Busca um cliente por empresa / nome / e-mail e, na própria linha da tabela,
 * oferece uma pílula por módulo. A pílula traz quantas atividades AQUELE cliente
 * realizou no módulo, e abre a lista dessas atividades — só as que ele fez, numa
 * lista só, sem separar por bloco — com a exclusão do módulo inteiro no topo.
 *
 * O conteúdo de todas as linhas vem numa busca em lote (ver `keyConteudoLote`),
 * porque o número tem que estar na pílula antes de qualquer clique.
 *
 * A exclusão é soft-delete: as RPCs `admin_reset_*` arquivam em `*_archive`
 * antes de apagar (ver excluir-modulos/modulos.ts). Nada aqui recarrega a
 * página: o que foi excluído sai do cache na hora e as queries equivalentes da
 * aba Atividades são invalidadas em seguida.
 */

/** Uma atividade que o cliente realizou, com o rótulo do catálogo e a contagem. */
interface AtividadeFeita {
  def: AtividadeDef;
  n: number;
}

/** Exclusão pedida e aguardando confirmação no diálogo. */
type Pendente =
  | { tipo: "tudo"; user: ClientOption; modulo: ModuloDef; total: number; chavesMaestro: string[] }
  | { tipo: "atividade"; user: ClientOption; modulo: ModuloDef; atividade: AtividadeDef; n: number };

/** Tira do cache o que acabou de ser excluído e ressincroniza a aba Atividades. */
function aplicarNoCache(qc: QueryClient, p: Pendente, chaveLote: readonly unknown[]) {
  qc.setQueryData(chaveLote, (old: ConteudoEmLote | undefined) => {
    const atual = old?.[p.modulo.id]?.[p.user.id];
    if (!old || !atual) return old;
    let novo: ConteudoModulo;
    if (p.tipo === "tudo") {
      novo = { porAtividade: {}, total: 0 };
    } else {
      const porAtividade = { ...atual.porAtividade };
      const n = porAtividade[p.atividade.id] ?? 0;
      delete porAtividade[p.atividade.id];
      novo = { porAtividade, total: Math.max(0, atual.total - n) };
    }
    return { ...old, [p.modulo.id]: { ...old[p.modulo.id], [p.user.id]: novo } };
  });
  qc.invalidateQueries({ queryKey: chaveLote });
  for (const k of chavesDaAbaAtividades(p.modulo, p.user.id)) {
    qc.invalidateQueries({ queryKey: k });
  }
}

/**
 * Atrasa a lista de ids que vai para a busca em lote. A tabela filtra na hora
 * (é memória), mas sem isso cada tecla digitada trocaria a chave da query e
 * disparava uma busca nova.
 */
function useIdsComAtraso(ids: string[], atrasoMs = 300): string[] {
  const chave = ids.join(",");
  const [valor, setValor] = useState(ids);
  useEffect(() => {
    const t = setTimeout(() => setValor(chave ? chave.split(",") : []), atrasoMs);
    return () => clearTimeout(t);
  }, [chave, atrasoMs]);
  return valor;
}

export function ExcluirModulosTab() {
  const { isAdmin } = useAuthContext();
  const qc = useQueryClient();
  const { data: clients, isLoading } = useAtividadesClients();
  const [busca, setBusca] = useState("");
  const [filtroData, setFiltroData] = useState<FiltroData>(FILTRO_QUALQUER);
  const [pendente, setPendente] = useState<Pendente | null>(null);

  const termo = busca.trim().toLowerCase();
  /**
   * Busca por texto primeiro: as contagens do menu de data saem deste recorte,
   * pra mostrar o que existe no resultado da busca e não na base inteira.
   */
  const porTexto = useMemo(() => {
    const lista = clients ?? [];
    if (!termo) return lista;
    return lista.filter(
      (c) =>
        c.name.toLowerCase().includes(termo) ||
        c.email?.toLowerCase().includes(termo) ||
        c.company?.toLowerCase().includes(termo),
    );
  }, [clients, termo]);

  const datasDoRecorte = useMemo(() => porTexto.map((c) => c.created_at), [porTexto]);

  const { linhas, totalFiltrados } = useMemo(() => {
    const filtradas =
      filtroData.tipo === "qualquer"
        ? porTexto
        : porTexto.filter((c) => passaNoFiltro(filtroData, c.created_at));
    // Sem busca nem filtro a tabela mostra uma amostra; com recorte, até 50.
    const limite = termo || filtroData.tipo !== "qualquer" ? 50 : 25;
    return { linhas: filtradas.slice(0, limite), totalFiltrados: filtradas.length };
  }, [porTexto, filtroData, termo]);

  const totalClientes = clients?.length ?? 0;
  const comRecorte = !!termo || filtroData.tipo !== "qualquer";

  const idsVisiveis = useMemo(() => linhas.map((c) => c.id), [linhas]);
  const idsBuscados = useIdsComAtraso(idsVisiveis);
  const chaveLote = keyConteudoLote(idsBuscados);

  const lote = useQuery({
    queryKey: chaveLote,
    queryFn: () => fetchConteudoEmLote(idsBuscados),
    enabled: idsBuscados.length > 0,
    staleTime: 30_000,
  });

  // As RPCs são SECURITY DEFINER e checam admin no servidor; a guarda aqui é só
  // pra não oferecer uma ação que o banco vai recusar.
  if (!isAdmin) {
    return (
      <DashboardWidget id="excluir-modulos-sem-acesso" title="Excluir módulos" wide>
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          Exclusão de conteúdo é exclusiva do administrador.
        </div>
      </DashboardWidget>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Trash2 className="h-4 w-4 text-red-400" />
        <h2 className="text-base font-semibold text-foreground">Excluir módulos</h2>
        <span className="text-xs text-muted-foreground">
          Apaga o conteúdo que o cliente respondeu, por módulo ou por atividade
        </span>
      </div>

      <DashboardWidget
        id="excluir-modulos"
        title="Cliente"
        description="Busque por empresa, nome ou e-mail e escolha o módulo"
        wide
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por empresa, nome do usuário ou e-mail…"
              className="pl-9"
              disabled={isLoading}
            />
          </div>
          <FiltroDeData
            valor={filtroData}
            onChange={setFiltroData}
            datas={datasDoRecorte}
          />
        </div>

        {isLoading ? (
          <SkeletonRows
            rows={4}
            rowClassName="h-11"
            className="mt-3"
            label="Carregando clientes"
          />
        ) : (
          <>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {comRecorte
                ? `${totalFiltrados} resultado${totalFiltrados === 1 ? "" : "s"} de ${totalClientes} cliente${totalClientes === 1 ? "" : "s"}` +
                  (filtroData.tipo !== "qualquer" ? ` · ${rotuloDoFiltro(filtroData)}` : "") +
                  (totalFiltrados > linhas.length ? ` — mostrando os ${linhas.length} primeiros` : "")
                : `${totalClientes} cliente${totalClientes === 1 ? "" : "s"} — mostrando os ${linhas.length} primeiros, busque ou filtre por data`}
            </p>

            <div className="mt-2 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[200px]">Usuário</TableHead>
                    <TableHead className="min-w-[140px]">Empresa</TableHead>
                    <TableHead className="min-w-[320px]">
                      Módulos · atividades realizadas
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-[12px] text-muted-foreground">
                        Nenhum cliente corresponde ao recorte.
                      </TableCell>
                    </TableRow>
                  ) : (
                    linhas.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="align-top">
                          <div className="text-[12.5px] font-medium text-foreground">{c.name}</div>
                          <div className="text-[11px] text-muted-foreground">{c.email ?? "—"}</div>
                        </TableCell>
                        <TableCell className="align-top">
                          {c.company ? (
                            <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground">
                              <Building2 className="h-3 w-3" /> {c.company}
                            </span>
                          ) : (
                            <span className="text-[12px] text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="align-top">
                          <div className="flex flex-wrap gap-1.5">
                            {MODULOS.map((m) => (
                              <ModuloPill
                                key={m.id}
                                user={c}
                                modulo={m}
                                conteudo={lote.data?.[m.id]?.[c.id]}
                                erro={lote.isError}
                                onPedir={setPendente}
                              />
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </DashboardWidget>

      {/* Diálogo de confirmação: vive FORA do dropdown (o menu fecha ao escolher
          o item) e é remontado por `key` pra cada pedido — assim o motivo digitado
          nunca vaza de uma exclusão para a seguinte. */}
      {pendente && (
        <ResetDialog
          key={
            pendente.tipo === "tudo"
              ? `tudo-${pendente.user.id}-${pendente.modulo.id}`
              : `atv-${pendente.user.id}-${pendente.modulo.id}-${pendente.atividade.id}`
          }
          open
          hideTrigger
          onOpenChange={(v) => {
            if (!v) setPendente(null);
          }}
          triggerLabel=""
          variant="danger"
          confirmLabel="Excluir conteúdo"
          successLabel="Conteúdo excluído"
          title={
            pendente.tipo === "tudo"
              ? `Excluir o módulo ${pendente.modulo.label} de ${pendente.user.name}`
              : `Excluir "${pendente.atividade.label}"`
          }
          description={
            pendente.tipo === "tudo"
              ? `Remove ${pendente.modulo.resumo} de ${pendente.user.name} em ${pendente.modulo.nomeCompleto} — ${pendente.total} registro(s).` +
                (pendente.chavesMaestro.length > 0
                  ? ` Inclui ${pendente.chavesMaestro.length} atividade(s) do Dia 2, que são embeds do Maestro.`
                  : "")
              : `Remove o conteúdo de "${pendente.atividade.label}" (${pendente.n} registro(s)) de ${pendente.user.name} em ${pendente.modulo.nomeCompleto}; o cliente poderá refazer.` +
                (pendente.modulo.notaAtividade ? ` ${pendente.modulo.notaAtividade}` : "")
          }
          onConfirm={(motivo) =>
            pendente.tipo === "tudo"
              ? excluirModuloTodo(
                  pendente.modulo,
                  pendente.user.id,
                  motivo,
                  pendente.chavesMaestro,
                )
              : excluirAtividade(
                  pendente.modulo,
                  pendente.atividade,
                  pendente.user.id,
                  motivo,
                )
          }
          onDone={() => {
            aplicarNoCache(qc, pendente, chaveLote);
            setPendente(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * Pílula de um módulo na linha do cliente: mostra quantas atividades ele
 * realizou ali. O catálogo do módulo (rótulo e ordem das atividades) só é
 * buscado quando o menu abre — a pílula não precisa dele.
 */
function ModuloPill({
  user,
  modulo,
  conteudo,
  erro,
  onPedir,
}: {
  user: ClientOption;
  modulo: ModuloDef;
  /** `undefined` enquanto a busca em lote não chegou. */
  conteudo: ConteudoModulo | undefined;
  erro: boolean;
  onPedir: (p: Pendente) => void;
}) {
  const [aberto, setAberto] = useState(false);

  const catalogo = useQuery({
    queryKey: keyCatalogo(modulo.id),
    queryFn: () => fetchCatalogo(modulo),
    enabled: aberto,
    // Catálogo é conteúdo de programa/definições: muda em deploy, não em uso.
    staleTime: 60 * 60 * 1000,
  });

  const temAcesso = user.products.includes(modulo.entitlement);
  const total = conteudo?.total ?? 0;
  /** Quantas atividades do módulo este cliente realizou. */
  const feitas = conteudo ? Object.keys(conteudo.porAtividade).length : null;

  /**
   * Só o que o cliente fez, na ordem do programa. O catálogo entra apenas para
   * dar rótulo e ordem; chave que ele respondeu e que não está mais no programa
   * continua na lista (com o rótulo cru), senão aquele conteúdo ficaria
   * invisível e só sairia pelo "excluir o módulo todo".
   */
  const atividadesFeitas: AtividadeFeita[] = useMemo(() => {
    const defs = catalogo.data ?? [];
    const porId = new Map(defs.map((a) => [a.id, a]));
    const ordem = new Map(defs.map((a, i) => [a.id, i]));
    return Object.entries(conteudo?.porAtividade ?? {})
      .map(([id, n]) => ({
        def:
          porId.get(id) ??
          ({
            id,
            label: prettifyKey(id),
            hint: "fora do programa atual",
            origem: "proprio",
          } as AtividadeDef),
        n,
      }))
      .sort((a, b) => (ordem.get(a.def.id) ?? Infinity) - (ordem.get(b.def.id) ?? Infinity));
  }, [catalogo.data, conteudo]);

  const chavesMaestroComConteudo = atividadesFeitas
    .filter((a) => a.def.origem === "maestro")
    .map((a) => a.def.id);

  return (
    // modal={false}: o padrão do Radix tranca a rolagem e marca o resto da
    // página como aria-hidden. Numa tabela com uma pílula por módulo por linha
    // isso atrapalha — assim o admin abre a pílula do módulo seguinte direto.
    <DropdownMenu open={aberto} onOpenChange={setAberto} modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={
            feitas == null
              ? modulo.nomeCompleto
              : `${modulo.nomeCompleto} — ${feitas} atividade(s) realizada(s), ${total} registro(s)`
          }
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
            "hover:brightness-125",
            feitas === 0 && "opacity-60",
          )}
          style={{
            borderColor: `${modulo.accent}66`,
            backgroundColor: `${modulo.accent}1f`,
            color: modulo.accent,
          }}
        >
          {/* Ponto cheio = o cliente tem o produto liberado hoje. Conteúdo pode
              existir sem acesso atual (participou do evento e perdeu o acesso). */}
          <span
            className={cn("h-1.5 w-1.5 rounded-full", temAcesso ? "opacity-100" : "opacity-30")}
            style={{ backgroundColor: modulo.accent }}
          />
          {modulo.label}
          {feitas != null ? (
            <span className="text-[10px] opacity-70">· {feitas}</span>
          ) : erro ? null : (
            // Barra no lugar do número enquanto a busca em lote não chega, pra
            // pílula não mudar de largura depois. Sem SkeletonText aqui: a
            // composição tem largura fixa de 96px, que não cabe numa pílula.
            <Skeleton className="h-3 w-5 rounded" aria-label="Carregando contagem" />
          )}
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </DropdownMenuTrigger>

      {/* Portal no <body>, fora do core-theme do Hub — tema explícito p/ não
          cair na paleta clara do Vanguard (mesma razão do AlertDialogContent). */}
      <DropdownMenuContent
        align="start"
        className="core-theme dark max-h-[60vh] w-[340px] overflow-y-auto"
      >
        <DropdownMenuLabel className="flex items-center justify-between gap-2">
          <span className="truncate">{modulo.nomeCompleto}</span>
          {feitas != null && (
            <span className="flex-shrink-0 text-[10px] font-normal text-muted-foreground">
              {feitas} atividade{feitas === 1 ? "" : "s"} · {total} registro
              {total === 1 ? "" : "s"}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        {erro || catalogo.isError ? (
          <div className="px-2 py-2 text-[12px] text-amber-400">
            Não foi possível carregar o conteúdo deste módulo.
          </div>
        ) : feitas == null || catalogo.isLoading ? (
          <SkeletonRows
            rows={4}
            rowClassName="h-6"
            className="p-2"
            label="Carregando atividades do cliente"
          />
        ) : (
          <>
            <DropdownMenuItem
              disabled={total === 0}
              className="text-red-400 focus:bg-red-500/10 focus:text-red-300"
              onSelect={() =>
                onPedir({
                  tipo: "tudo",
                  user,
                  modulo,
                  total,
                  chavesMaestro: chavesMaestroComConteudo,
                })
              }
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              <span className="flex-1">Excluir o conteúdo do módulo todo</span>
              {total === 0 && <span className="text-[10px] text-muted-foreground">vazio</span>}
            </DropdownMenuItem>
            <DropdownMenuSeparator />

            {atividadesFeitas.length === 0 ? (
              <div className="px-2 py-2 text-[12px] text-muted-foreground">
                Este cliente não realizou nenhuma atividade deste módulo.
              </div>
            ) : (
              atividadesFeitas.map(({ def, n }) => (
                <DropdownMenuItem
                  key={def.id}
                  onSelect={() => onPedir({ tipo: "atividade", user, modulo, atividade: def, n })}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px]">{def.label}</span>
                    {def.hint && (
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {def.hint}
                      </span>
                    )}
                  </span>
                  <span className="ml-2 flex-shrink-0 text-[10px] text-muted-foreground">{n}</span>
                </DropdownMenuItem>
              ))
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
