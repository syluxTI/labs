import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Search, Loader2, Ticket, ChevronRight } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NovosClientesTab } from "./NovosClientesTab";
import { useContactsIntake } from "@/hooks/useContactsIntake";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  MAESTRO_PLAN_OPTIONS,
  PRODUCTS,
  type MaestroPlan,
  type ProductSlug,
} from "./products";
import { EVENT_PRODUCTS } from "./eventProducts";
import { EventProductsDialog } from "./EventProductsDialog";
import { ConvitesEnviadosTab } from "./ConvitesEnviadosTab";
import { SendClientInviteDialog } from "./SendClientInviteDialog";
import { SkeletonCards } from "@/components/shared/Skeletons";
import { Paginacao } from "@/components/shared/Paginacao";

/** Itens por página nas abas "Sem produtos" e "Com produtos". */
const PAGE_SIZE = 50;

interface CadastroRow {
  id: string;
  name: string;
  cnpj: string | null;
  created_at: string;
  contact: {
    name: string;
    email: string | null;
    phone: string | null;
    role: string | null;
  } | null;
  userId: string | null;
  userEmail: string | null;
  products: Set<ProductSlug>;
  /** Produto de evento onde a conta nasceu (atlas/pulso/maestro) ou null p/ cadastro direto. */
  eventOrigin: string | null;
}

const EVENT_ORIGIN_LABELS: Record<string, string> = {
  atlas: "Atlas",
  pulso: "Pulso",
  maestro: "Maestro",
};

interface CadastrosTableProps {
  /** React-Query keys to invalidate when a grant/revoke succeeds (e.g., sidebar badge counts). */
  invalidateOnGrant?: string[][];
}

// Um .in() com todos os ids vai na URL (GET do PostgREST); com ~700 empresas
// ela passa de 20KB e o gateway responde 400 antes de chegar no banco. Fatiar
// também mantém cada resposta abaixo do max-rows (1000) do PostgREST, que
// truncaria silenciosamente uma query sem filtro.
const IN_CHUNK_SIZE = 100;

async function fetchInChunks<T>(
  ids: string[],
  fetchChunk: (chunk: string[]) => Promise<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < ids.length; i += IN_CHUNK_SIZE) {
    const { data, error } = await fetchChunk(ids.slice(i, i + IN_CHUNK_SIZE));
    if (error) throw error;
    results.push(...(data ?? []));
  }
  return results;
}

export function CadastrosTable({ invalidateOnGrant = [] }: CadastrosTableProps) {
  const [search, setSearch] = useState("");
  const [maestroDialog, setMaestroDialog] = useState<{
    row: CadastroRow;
    plan: MaestroPlan;
  } | null>(null);
  const [revokeDialog, setRevokeDialog] = useState<{
    row: CadastroRow;
    product: ProductSlug;
  } | null>(null);
  // Acesso por eventos (Atlas/Pulso/Maestro-evento): só o administrador altera.
  const [eventDialog, setEventDialog] = useState<CadastroRow | null>(null);
  // Uma página por aba: as duas listas são independentes.
  const [pendingPage, setPendingPage] = useState(1);
  const [approvedPage, setApprovedPage] = useState(1);
  const { isAdmin } = useAuthContext();
  const queryClient = useQueryClient();

  const queryKey = ["cadastros-multi-product"];

  const { data: rows = [], isLoading } = useQuery({
    queryKey,
    queryFn: async (): Promise<CadastroRow[]> => {
      const { data: companies, error: companiesError } = await supabase
        .from("companies")
        .select(
          `id, name, cnpj, created_at, source,
           company_contacts(name, email, phone, role, is_primary)`
        )
        .order("created_at", { ascending: false });

      if (companiesError) throw companiesError;

      const companyIds = (companies || []).map((c: any) => c.id);
      if (companyIds.length === 0) return [];

      // Membros por empresa (Fases 2–3 TI-390): pertença em users_companies.
      // O vínculo mais antigo é o "usuário primário" (exibição/badge de
      // origem) — o grant NÃO depende mais dele, é por empresa.
      const memberships = await fetchInChunks(companyIds, (chunk) =>
        supabase
          .schema("shared")
          .from("users_companies")
          .select("company_id, user_id, granted_at")
          .in("company_id", chunk)
          .order("granted_at", { ascending: true }),
      );
      memberships.sort((a: any, b: any) => a.granted_at.localeCompare(b.granted_at));

      const userIds = Array.from(new Set((memberships || []).map((m: any) => m.user_id)));
      const profiles = await fetchInChunks(userIds, (chunk) =>
        supabase.from("profiles").select("id, email").in("id", chunk),
      );
      const emailById = new Map((profiles || []).map((p: any) => [p.id, p.email]));

      // Produtos DA EMPRESA (company_entitlements ativos).
      const ents = await fetchInChunks(companyIds, (chunk) =>
        supabase
          .schema("shared")
          .from("company_entitlements")
          .select("company_id, product, status")
          .in("company_id", chunk)
          .in("status", ["active", "trialing"]),
      );

      // Origem de evento (Atlas/Pulso/Maestro) das contas — a RPC combina o
      // metadata enrolled_via, entitlements de evento e event_enrollments,
      // porque nenhum sinal sozinho cobre contas promovidas a cliente.
      // Falha silenciosa: se a função não existir ainda, ninguém ganha badge.
      const originByUser = new Map<string, string>();
      if (userIds.length) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: origins } = await (supabase as any)
          .schema("shared")
          .rpc("get_event_origins", { p_user_ids: userIds });
        for (const o of (origins as Array<{ user_id: string; origin: string }>) ?? []) {
          originByUser.set(o.user_id, o.origin);
        }
      }

      const productsByCompany = new Map<string, Set<ProductSlug>>();
      for (const row of ents || []) {
        const set = productsByCompany.get(row.company_id) ?? new Set<ProductSlug>();
        set.add(row.product as ProductSlug);
        productsByCompany.set(row.company_id, set);
      }

      // Primeiro vínculo por empresa (pertença mais antiga) e, na direção
      // inversa, a primeira empresa de cada usuário (ex-primária) — o badge
      // de origem de evento é atributo do USUÁRIO e só vale na empresa de
      // origem dele, não em empresas adicionais que ele criou depois.
      const primaryByCompany = new Map<string, { id: string; email: string | null }>();
      const firstCompanyByUser = new Map<string, string>();
      for (const m of memberships || []) {
        if (!primaryByCompany.has(m.company_id)) {
          primaryByCompany.set(m.company_id, {
            id: m.user_id,
            email: emailById.get(m.user_id) ?? null,
          });
        }
        if (!firstCompanyByUser.has(m.user_id)) {
          firstCompanyByUser.set(m.user_id, m.company_id);
        }
      }

      // Origem da EMPRESA: source próprio quando nasceu de evento; senão a
      // origem do usuário primário, apenas na primeira empresa dele.
      const SOURCE_ORIGIN: Record<string, string> = {
        maestro: "maestro",
        atlas: "atlas",
        salus: "pulso",
      };

      return (companies || []).map((c: any) => {
        const primary = primaryByCompany.get(c.id) ?? null;
        const contacts = (c.company_contacts ?? []) as any[];
        const contact =
          contacts.find((cc) => cc.is_primary) ?? contacts[0] ?? null;
        return {
          id: c.id,
          name: c.name,
          cnpj: c.cnpj,
          created_at: c.created_at,
          contact: contact
            ? {
                name: contact.name,
                email: contact.email,
                phone: contact.phone,
                role: contact.role,
              }
            : null,
          userId: primary?.id ?? null,
          userEmail: primary?.email ?? null,
          products: productsByCompany.get(c.id) ?? new Set<ProductSlug>(),
          eventOrigin:
            SOURCE_ORIGIN[c.source as string] ??
            (primary && firstCompanyByUser.get(primary.id) === c.id
              ? originByUser.get(primary.id) ?? null
              : null),
        };
      });
    },
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey });
    for (const k of invalidateOnGrant) {
      queryClient.invalidateQueries({ queryKey: k });
    }
  };

  // Grant POR EMPRESA (Fase 2 TI-390): grant_company_product escreve o
  // entitlement em company_entitlements — funciona mesmo para empresas sem
  // nenhum usuário vinculado (CORE/maestro pago exigem um membro para o
  // engagement/billing; o erro do servidor explica).
  const grantMutation = useMutation({
    mutationFn: async ({
      companyId,
      product,
      planCode,
    }: {
      companyId: string;
      product: ProductSlug;
      planCode?: MaestroPlan;
    }) => {
      const { error } = await supabase.rpc("grant_company_product" as never, {
        p_company_id: companyId,
        p_product: product,
        p_plan_code: planCode ?? null,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Produto liberado para o cliente.");
      invalidateAll();
      setMaestroDialog(null);
    },
    onError: (err: any) => {
      toast.error("Erro ao liberar o produto", {
        description: err?.message ?? "Tente novamente em alguns instantes.",
      });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async ({
      companyId,
      userId,
      product,
    }: {
      companyId: string;
      userId: string | null;
      product: ProductSlug;
    }) => {
      // Com usuário primário, o wrapper por usuário preserva os efeitos
      // colaterais por pessoa (cancela assinatura maestro, arquiva
      // leader_contacts do core); sem usuário, revoga só o entitlement.
      const { error } = userId
        ? await supabase.rpc("revoke_product_access", {
            p_user_id: userId,
            p_product: product,
            p_company_id: companyId,
          } as never)
        : await supabase.rpc("revoke_company_product" as never, {
            p_company_id: companyId,
            p_product: product,
          } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Acesso revogado.");
      invalidateAll();
      setRevokeDialog(null);
    },
    onError: (err: any) => {
      toast.error("Erro ao revogar o acesso", {
        description: err?.message ?? "Tente novamente em alguns instantes.",
      });
    },
  });

  // Buscar de novo volta para a primeira página: o resultado é outra lista, e
  // ficar na página 7 de uma lista que agora tem 2 mostraria vazio.
  useEffect(() => {
    setPendingPage(1);
    setApprovedPage(1);
  }, [search]);

  const filtered = rows.filter((r) => {
    const term = search.toLowerCase();
    // Inclui o email do usuário primário — contas sem company_contacts (ex.:
    // promovidas de evento) eram inacháveis buscando pelo email da pessoa.
    return (
      r.name.toLowerCase().includes(term) ||
      r.contact?.email?.toLowerCase().includes(term) ||
      r.contact?.name?.toLowerCase().includes(term) ||
      r.userEmail?.toLowerCase().includes(term) ||
      false
    );
  });

  const pending = filtered.filter((r) => r.products.size === 0);
  const approved = filtered.filter((r) => r.products.size > 0);

  // Contagem de staging do BRL Mail pra mostrar badge na tab "Novos Clientes".
  // Reusa o mesmo cache do hook usado pelo NovosClientesTab — sem double fetch.
  const intake = useContactsIntake();
  const intakeCount = intake.data?.length ?? 0;

  const isGranting = (companyId: string, product: ProductSlug) =>
    grantMutation.isPending &&
    grantMutation.variables?.companyId === companyId &&
    grantMutation.variables?.product === product;

  const isRevoking = (companyId: string, product: ProductSlug) =>
    revokeMutation.isPending &&
    revokeMutation.variables?.companyId === companyId &&
    revokeMutation.variables?.product === product;

  const handleGrantClick = (row: CadastroRow, product: ProductSlug) => {
    if (product === "maestro") {
      setMaestroDialog({ row, plan: "pro" });
      return;
    }
    // CORE: sem popup. A RPC grant_company_product auto-atribui o próximo CS
    // via round-robin (core.pick_next_cs). Pra trocar depois, usa o
    // CoreVincularStaffDialog na Carteira.
    grantMutation.mutate({ companyId: row.id, product });
  };

  // Um switch por produto: ligar libera, desligar revoga — pelos mesmos
  // caminhos de antes (o Maestro abre o seletor de plano ao ligar, e desligar
  // sempre passa pela confirmação). O ON usa a cor do produto; enquanto a RPC
  // roda, o switch vira spinner num espaço do mesmo tamanho, sem pular a linha.
  const renderProductSwitch = (row: CadastroRow, p: (typeof PRODUCTS)[number]) => {
    const granted = row.products.has(p.slug);
    const busy = isGranting(row.id, p.slug) || isRevoking(row.id, p.slug);
    const switchId = `sw-${row.id}-${p.slug}`;

    return (
      <div
        key={p.slug}
        className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-muted/50"
      >
        <Label
          htmlFor={switchId}
          className="flex min-w-0 cursor-pointer items-center gap-1.5 text-xs font-medium"
          style={{ color: p.accent }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: p.accent }}
          />
          <span className="truncate">{p.label}</span>
        </Label>
        {/* Largura fixa = a do switch: trocar por spinner não mexe no layout. */}
        <div className="flex h-6 w-11 shrink-0 items-center justify-end">
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : (
            <Switch
              id={switchId}
              checked={granted}
              aria-label={`${granted ? "Revogar" : "Liberar"} ${p.label} para ${row.name}`}
              // Inline vence o data-[state=checked]:bg-primary do componente.
              style={granted ? { backgroundColor: p.accent } : undefined}
              disabled={grantMutation.isPending || revokeMutation.isPending}
              onCheckedChange={(on) =>
                on
                  ? handleGrantClick(row, p.slug)
                  : setRevokeDialog({ row, product: p.slug })
              }
            />
          )}
        </div>
      </div>
    );
  };

  const formatCnpj = (cnpj: string | null) =>
    cnpj
      ? cnpj.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5")
      : null;

  // Paginação em cima (logo abaixo das abas) e embaixo da lista. A página
  // efetiva é limitada ao total: liberar um produto move a empresa de aba e
  // encurta a lista, e sem o limite a aba ficaria numa página inexistente.
  const renderPaginated = (
    list: CadastroRow[],
    page: number,
    setPage: (p: number) => void,
  ) => {
    const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const current = Math.min(page, pageCount);
    const slice = list.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

    return (
      <div className="space-y-3">
        <Paginacao page={current} pageCount={pageCount} onPageChange={setPage} />
        {renderList(slice)}
        <Paginacao page={current} pageCount={pageCount} onPageChange={setPage} />
      </div>
    );
  };

  // Sempre dois cards por linha (sem breakpoint, foi pedido assim). A
  // informação fica em três linhas truncadas e os produtos ficam empilhados,
  // um switch por linha — o que se usa aqui é ligar/desligar ferramenta.
  const renderList = (list: CadastroRow[]) => {
    if (list.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          Nenhum registro encontrado.
        </div>
      );
    }
    return (
      <div className="grid grid-cols-2 gap-3">
        {list.map((row) => {
          // Atlas/Pulso não têm switch: entram pelo diálogo de evento.
          const eventBadges = EVENT_PRODUCTS.filter(
            (p) => p.slug !== "maestro" && (row.products as Set<string>).has(p.slug),
          );
          return (
            <div
              key={row.id}
              className="flex flex-col rounded-lg border border-border bg-card p-3"
            >
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-sm font-medium leading-tight">{row.name}</p>
                  {row.eventOrigin && (
                    <Badge
                      variant="outline"
                      className="shrink-0 border-amber-400/60 bg-amber-500/10 text-[10px] font-normal text-amber-700 dark:text-amber-400"
                      title="Conta criada via inscrição em evento e depois promovida a cliente — não veio do cadastro direto."
                    >
                      Evento · {EVENT_ORIGIN_LABELS[row.eventOrigin] ?? row.eventOrigin}
                    </Badge>
                  )}
                </div>
                {/* Email de login (profiles) tem prioridade: é o que identifica
                    a conta que recebe o acesso — o email do contato pode estar
                    desatualizado após uma troca de email. */}
                <p className="truncate text-xs text-muted-foreground">
                  {row.contact?.name || "—"}
                  {(row.userEmail || row.contact?.email) &&
                    ` · ${row.userEmail || row.contact?.email}`}
                </p>
                <p className="truncate text-[11px] text-muted-foreground/70">
                  {formatCnpj(row.cnpj) && <>{formatCnpj(row.cnpj)} · </>}
                  {format(new Date(row.created_at), "dd/MM/yyyy", { locale: ptBR })}
                </p>
              </div>

              <div className="mt-2.5 border-t border-border/60 pb-1.5 pt-1.5">
                {PRODUCTS.map((p) => renderProductSwitch(row, p))}
              </div>

              {/* Acesso por eventos (Atlas, Pulso, Maestro-evento): uma linha
                  discreta no pé do card, mostrando o que já está ativo. Só o
                  administrador altera — para os outros fica só a etiqueta. */}
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setEventDialog(row)}
                  className="group mt-auto flex items-center gap-1.5 rounded-md border border-[#80808042] px-1.5 pb-[0.6em] pt-2 text-left text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Ticket className="h-3.5 w-3.5 shrink-0" />
                  <span className="shrink-0">Acesso por eventos</span>
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                    {eventBadges.map((p) => (
                      <Badge
                        key={p.slug}
                        variant="outline"
                        className="text-[10px] font-normal"
                        style={{ borderColor: p.accent, color: p.accent }}
                      >
                        {p.label}
                      </Badge>
                    ))}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50 transition-transform group-hover:translate-x-0.5" />
                </button>
              ) : (
                eventBadges.length > 0 && (
                  <div className="mt-auto flex flex-wrap items-center gap-1 border-t border-border/60 px-1.5 pt-2">
                    {eventBadges.map((p) => (
                      <Badge
                        key={p.slug}
                        variant="outline"
                        className="text-[10px] font-normal"
                        style={{ borderColor: p.accent, color: p.accent }}
                      >
                        {p.label}
                      </Badge>
                    ))}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[200px] max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por empresa ou e-mail..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <SendClientInviteDialog />
      </div>

      <Tabs defaultValue="approved">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="novos" className="gap-2">
            Novos Clientes
            {intakeCount > 0 && (
              <Badge
                variant="outline"
                className="h-5 min-w-5 text-xs bg-yellow-100 text-yellow-900 border-yellow-300"
              >
                {intakeCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="pending" className="gap-2">
            Sem produtos
            {pending.length > 0 && (
              <Badge
                variant="destructive"
                className="h-5 min-w-5 text-xs bg-[#93000E] text-white"
              >
                {pending.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="approved" className="gap-2">
            Com produtos
            {approved.length > 0 && (
              <Badge variant="secondary" className="h-5 min-w-5 text-xs">
                {approved.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="convites">Convites enviados</TabsTrigger>
        </TabsList>

        <TabsContent value="novos" className="mt-4">
          <NovosClientesTab />
        </TabsContent>

        <TabsContent value="pending" className="mt-4">
          {isLoading ? (
            <SkeletonCards count={4} className="grid-cols-2" cardClassName="h-[17rem]" />
          ) : (
            renderPaginated(pending, pendingPage, setPendingPage)
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-4">
          {isLoading ? (
            <SkeletonCards count={4} className="grid-cols-2" cardClassName="h-[17rem]" />
          ) : (
            renderPaginated(approved, approvedPage, setApprovedPage)
          )}
        </TabsContent>

        <TabsContent value="convites" className="mt-4">
          <ConvitesEnviadosTab />
        </TabsContent>
      </Tabs>

      {/* Maestro plan picker */}
      <Dialog
        open={!!maestroDialog}
        onOpenChange={(open) => {
          if (!open) setMaestroDialog(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Liberar acesso ao Maestro</DialogTitle>
            <DialogDescription>
              Escolha o plano que será atribuído a {maestroDialog?.row.name}.
            </DialogDescription>
          </DialogHeader>
          <RadioGroup
            value={maestroDialog?.plan ?? "pro"}
            onValueChange={(v) =>
              setMaestroDialog((d) => (d ? { ...d, plan: v as MaestroPlan } : d))
            }
            className="gap-3"
          >
            {MAESTRO_PLAN_OPTIONS.map((opt) => (
              <Label
                key={opt.code}
                htmlFor={`maestro-plan-${opt.code}`}
                className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-3 hover:bg-muted/50"
              >
                <RadioGroupItem value={opt.code} id={`maestro-plan-${opt.code}`} />
                <div className="flex-1">
                  <p className="text-sm font-medium">{opt.name}</p>
                  <p className="text-xs text-muted-foreground">{opt.description}</p>
                </div>
              </Label>
            ))}
          </RadioGroup>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setMaestroDialog(null)}
              disabled={grantMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!maestroDialog) return;
                grantMutation.mutate({
                  companyId: maestroDialog.row.id,
                  product: "maestro",
                  planCode: maestroDialog.plan,
                });
              }}
              disabled={grantMutation.isPending}
              className="gap-2"
            >
              {grantMutation.isPending && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              Liberar acesso
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EventProductsDialog
        company={eventDialog ? { id: eventDialog.id, name: eventDialog.name } : null}
        onOpenChange={(open) => {
          if (!open) setEventDialog(null);
        }}
        onSaved={invalidateAll}
      />

      {/* Revoke confirmation */}
      <AlertDialog
        open={!!revokeDialog}
        onOpenChange={(open) => {
          if (!open) setRevokeDialog(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revogar acesso?</AlertDialogTitle>
            <AlertDialogDescription>
              {revokeDialog &&
                `Vai retirar o acesso de ${revokeDialog.row.name} ao ${
                  PRODUCTS.find((p) => p.slug === revokeDialog.product)?.label
                }. ${
                  revokeDialog.product === "maestro"
                    ? "A assinatura ativa será cancelada (o histórico fica preservado)."
                    : revokeDialog.product === "vanguard"
                    ? "O cliente será deslogado do portal Vanguard, mas a jornada atual será preservada."
                    : ""
                }`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revokeMutation.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={revokeMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!revokeDialog) return;
                revokeMutation.mutate({
                  companyId: revokeDialog.row.id,
                  userId: revokeDialog.row.userId,
                  product: revokeDialog.product,
                });
              }}
            >
              {revokeMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Revogando...
                </>
              ) : (
                "Revogar"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
