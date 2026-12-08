import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";
import { fetchEffectiveAccess } from "@/lib/effective-access";
import { useAuthContext } from "@/contexts/AuthContext";
import { vanguardEmpresaPath } from "@/lib/vanguard-empresa-path";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Search,
  Users as UsersIcon,
  Building2,
  Shield,
  ExternalLink,
  Pencil,
  UserPlus,
  Ticket,
  LogIn,
  Trash2,
  CalendarDays,
  Check,
  ChevronDown,
  ShieldOff,
  X,
  CalendarCheck,
  ArrowUpDown,
} from "lucide-react";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import { ImpersonateClientButton } from "@/components/admin/cliente360/ImpersonateClientButton";
import {
  ImpersonateUserDialog,
  type ImpersonateTarget,
} from "@/components/admin/ImpersonateUserDialog";
import EditUsuarioDialog, { type EditableUser } from "@/components/admin/EditUsuarioDialog";
import { CreateUserDialog } from "@/components/admin/CreateUserDialog";
import {
  CONSULTORIA_GESTORES_KEY,
  avisarResultadoGestor,
  useConsultoriaGestores,
  useDefinirGestorConsultoria,
} from "@/hooks/useConsultoriaGestores";
import { JOURNEY_PHASE_GROUPINGS } from "@/lib/journey-status";
import { Database } from "@/integrations/supabase/types";
import { descreverExclusaoEquipe, type ResumoExclusaoEquipe } from "./exclusao-equipe";
import {
  ORDENACAO_PADRAO,
  ORDENACOES,
  ordenarLista,
  type OrdenacaoId,
} from "./ordenacao-usuarios";
import { HerancaResponsabilidadesDialog } from "@/components/admin/HerancaResponsabilidadesDialog";
import { PENDENTES_KEY } from "@/hooks/useHerancaResponsabilidades";

type AppRole = Database["public"]["Enums"]["app_role"];

interface CompanyRow {
  id: string;
  name: string;
  segment: string | null;
  journey_status: string | null;
  is_active: boolean | null;
  updated_at: string;
  products: string[];
}

interface EventOrigin {
  /** Produto do evento: pulso (salus) | atlas | maestro. */
  product: string;
  eventId: string | null;
  eventName: string | null;
  enrolledAt: string;
}

interface UserRow {
  id: string;
  name: string;
  email: string | null;
  companyId: string | null;
  companyName: string | null;
  roles: string[];
  products: string[];
  created_at: string;
  /**
   * Produtos em que o usuário tem PAPEL (shared.user_roles_v2). Distinto de
   * `products` (entitlement da empresa): Maestro/Atlas/Pulso abrem só com o
   * papel, mesmo sem entitlement — por isso a revogação tem que derrubar os
   * dois, e o indicador "sem acesso" tem que olhar os dois.
   */
  roleProducts: string[];
  /** Presente quando a conta foi criada via um evento (Pulso/Atlas/Maestro). */
  event?: EventOrigin;
}

/** Produtos cujo gate de entrada é o PAPEL (layout lê use{Maestro,Atlas,Salus}Role). */
const ROLE_GATED_PRODUCTS = ["maestro", "atlas", "salus"] as const;

/** Produtos de evento → schema com `event_enrollments`. */
const EVENT_SCHEMAS: { schema: string; label: string }[] = [
  { schema: "salus", label: "pulso" },
  { schema: "atlas", label: "atlas" },
  { schema: "maestro", label: "maestro" },
];

const INTERNAL_ROLES = new Set(["admin", "director", "consultant", "cs"]);

/**
 * Produtos que caracterizam "plano ativo conosco" (→ aba Clientes). São os
 * produtos pagos/contratados. Os produtos de evento (salus/atlas/maestro)
 * acompanham a inscrição no próprio evento e por isso NÃO contam como plano.
 * Ver BRL-367.
 */
const PLAN_PRODUCTS = new Set(["vanguard", "core", "match"]);

/**
 * Popups (Dialog/Select/AlertDialog) renderizam via portal no <body>, FORA do
 * wrapper `core-theme dark` do Hub — sem isto cairiam na paleta clara do
 * Vanguard. `hub-drawer` ainda remapeia hexes Vanguard hardcoded (#93000E →
 * amarelo) via index.css, como já acontece na gaveta da empresa.
 */
const HUB_POPUP_THEME = "core-theme dark hub-drawer";

const ROLE_META: Record<string, { label: string; color: string }> = {
  admin: { label: "Admin", color: "border-red-500/30 bg-red-500/15 text-red-300" },
  director: { label: "Diretor", color: "border-purple-500/30 bg-purple-500/15 text-purple-300" },
  consultant: { label: "Consultor", color: "border-cyan-500/30 bg-cyan-500/15 text-cyan-300" },
  cs: { label: "CS", color: "border-teal-500/30 bg-teal-500/15 text-teal-300" },
  client: { label: "Cliente", color: "border-gray-500/30 bg-gray-500/15 text-gray-300" },
};

function statusBadge(status: string | null) {
  if (!status) return { label: "—", color: "#666" };
  const phase = JOURNEY_PHASE_GROUPINGS.find((p) =>
    (p.statuses as readonly string[]).includes(status),
  );
  return { label: phase?.label ?? status, color: phase?.color ?? "#888" };
}

async function readEdgeError(error: unknown): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  try {
    if (ctx?.json) {
      const body = (await ctx.json()) as { error?: unknown } | null;
      if (body && typeof body.error === "string" && body.error) return body.error;
    }
  } catch {
    // body wasn't JSON; fall through to raw message
  }
  return (error as Error)?.message || "Erro desconhecido";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

/** Chave `YYYY-MM-DD` (fuso local) do dia da inscrição — base do filtro por dia. */
function dayKeyOf(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** "qui, 11 set 2026" a partir da chave `YYYY-MM-DD`. */
function formatDayLabel(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  if (!y || !m || !d) return "Sem data";
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Sem entitlement ativo E sem papel de produto = nenhuma ferramenta abre.
 * É o estado em que a revogação em massa deixa o usuário (a conta continua).
 */
function hasAnyToolAccess(u: UserRow): boolean {
  return (
    u.products.length > 0 ||
    u.roleProducts.some((p) => (ROLE_GATED_PRODUCTS as readonly string[]).includes(p))
  );
}

interface DayOption {
  key: string;
  label: string;
  count: number;
}

const ACESSORES_USUARIO = {
  nome: (u: UserRow) => u.name,
  produtos: (u: UserRow) => u.products,
  data: (u: UserRow) => u.event?.enrolledAt ?? u.created_at,
};

function matchUsers(
  list: UserRow[],
  term: string,
  productFilter: string,
  applyProduct: boolean,
): UserRow[] {
  return list.filter((u) => {
    const matchesSearch =
      !term ||
      u.name?.toLowerCase().includes(term) ||
      u.email?.toLowerCase().includes(term) ||
      u.companyName?.toLowerCase().includes(term);
    const matchesProduct = !applyProduct || productFilter === "all" || u.products.includes(productFilter);
    return matchesSearch && matchesProduct;
  });
}

function toEditableUser(u: UserRow): EditableUser {
  return {
    id: u.id,
    full_name: u.name,
    email: u.email,
    company_id: u.companyId,
    roles: (u.roles.length ? u.roles : ["client"]).map((r) => ({ role: r as AppRole })),
  };
}

function ProductBadges({ products }: { products: string[] }) {
  if (products.length === 0) {
    return <span className="text-[10px] text-muted-foreground">Sem produto</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {products.map((product) => (
        <Badge
          key={product}
          variant="outline"
          className="border-border text-[10px] capitalize text-muted-foreground"
        >
          {product}
        </Badge>
      ))}
    </div>
  );
}

function RoleBadges({ roles }: { roles: string[] }) {
  if (roles.length === 0) return <span className="text-[10px] text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {roles.map((r) => {
        const meta = ROLE_META[r] ?? { label: r, color: "border-border text-muted-foreground" };
        return (
          <Badge key={r} variant="outline" className={`text-[10px] ${meta.color}`}>
            {meta.label}
          </Badge>
        );
      })}
    </div>
  );
}

export function UsuariosTab() {
  const { role, user } = useAuthContext();
  // A própria conta não ganha lixeira na aba Equipe (a edge function também
  // recusa — aqui é só para não oferecer o botão).
  const selfId = user?.id ?? null;
  // Criar contas e marcar gestor(a) é só para admin/diretor.
  const canManage = role === "admin" || role === "director";
  // Editar o perfil de um usuário (dados, e-mail, senha, empresa, contato):
  // admin, diretor e CS. O CS não troca o papel (canChangeRole) — o RLS de
  // user_roles_v2 libera para todo staff, então o gate é aqui e no diálogo.
  const canEditUsers = canManage || role === "cs";
  // Deletar empresa é mais restrito que editar: só admin, por pedido explícito.
  const canDeleteCompany = role === "admin";
  // Excluir conta de cliente (abas Clientes/Evento): mesmo gate da empresa — a
  // edge function `delete-user` só aceita chamada de admin (has_role admin).
  const canDeleteUser = role === "admin";
  // "Acessar como cliente": admin, CS e consultor (a edge function
  // vanguard-impersonate autoriza os três). Diretor não impersona.
  // Distinto de canManage de propósito.
  const canImpersonate = role === "admin" || role === "cs" || role === "consultant";
  // Revogar acesso em massa dos inscritos de um dia: só admin — as RPCs
  // `revoke_product_access` / a RLS de user_roles_v2 exigem staff, e o efeito
  // atinge o entitlement da EMPRESA de cada usuário.
  const canBulkRevoke = role === "admin";

  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState<
    "all" | "vanguard" | "maestro" | "core" | "match" | "academia"
  >("all");
  const [eventFilter, setEventFilter] = useState<string>("all");
  /** Filtro por DIA de inscrição na aba Evento ("all" = todos os dias). */
  const [dayFilter, setDayFilter] = useState<string>("all");
  const [ordenacao, setOrdenacao] = useState<OrdenacaoId>(ORDENACAO_PADRAO);
  const [bulkRevokeOpen, setBulkRevokeOpen] = useState(false);
  const [subTab, setSubTab] = useState<"empresas" | "clientes" | "evento" | "equipe">("empresas");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  // Cliente sem empresa vinculada — a gaveta 360° é por empresa, então este
  // recebe uma gaveta própria centrada no usuário (BRL-248 cobria só a aba Evento).
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);
  const [impersonateTarget, setImpersonateTarget] = useState<ImpersonateTarget | null>(null);
  const [editingUser, setEditingUser] = useState<EditableUser | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deletingCompany, setDeletingCompany] = useState<CompanyRow | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserRow | null>(null);
  // Membro da equipe interna (aba Equipe): exclusão completa — acesso E toda
  // distribuição de responsabilidade (carteiras, gestor, pools, CORE…).
  const [deletingStaff, setDeletingStaff] = useState<UserRow | null>(null);
  // Gestor(a) da consultoria: convidado(a) em toda reunião do Vanguard e do
  // CORE. Daqui alcança qualquer conta da equipe (o painel das carteiras só
  // lista consultores).
  const [gestorTarget, setGestorTarget] = useState<{ user: UserRow; gestor: boolean } | null>(null);
  const gestores = useConsultoriaGestores();
  const definirGestor = useDefinirGestorConsultoria();
  const gestorIds = useMemo(() => new Set(gestores.data ?? []), [gestores.data]);

  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["hub-usuarios"],
    queryFn: async (): Promise<{
      companies: CompanyRow[];
      clients: UserRow[];
      internal: UserRow[];
      eventUsers: UserRow[];
    }> => {
      const [companiesRes, profilesRes, rolesRes, accessRes] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name, segment, journey_status, is_active, updated_at")
          .order("updated_at", { ascending: false }),
        // Sem embed companies (Fase 3 TI-390: company_id é sintetizado na
        // view e não tem FK) — o nome vem do companiesRes já carregado.
        supabase
          .from("profiles")
          .select("id, full_name, email, company_id, created_at")
          .order("created_at", { ascending: false }),
        // Cast: os tipos gerados do client public não cobrem o schema shared —
        // sem ele o TS resolve a linha como SelectQueryError e todo acesso a
        // user_id/role/product vira erro (mesmo idioma do `(supabase as any)
        // .schema(schema)` dos eventos, mais abaixo).
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .schema("shared")
          .from("user_roles_v2")
          .select("user_id, role, product") as Promise<{
          data: Array<{ user_id: string; role: string; product: string | null }> | null;
        }>,
        // Acesso efetivo (Fase 2 TI-390): users_companies ⋈ company_entitlements.
        fetchEffectiveAccess().then((rows) => ({ data: rows, error: null })),
      ]);

      if (companiesRes.error) throw companiesRes.error;
      if (profilesRes.error) throw profilesRes.error;

      const companies = companiesRes.data || [];
      const profiles = profilesRes.data || [];

      const productsByUser = new Map<string, Set<string>>();
      for (const a of accessRes.data || []) {
        const set = productsByUser.get(a.user_id) ?? new Set<string>();
        set.add(a.product);
        productsByUser.set(a.user_id, set);
      }

      // Roles via user_roles_v2 (a tabela CORRETA — a legada user_roles está
      // vazia, e era por isso que a Equipe Interna aparecia zerada).
      const rolesByUser = new Map<string, Set<string>>();
      // Produtos em que a pessoa tem PAPEL — o outro gate de entrada, ao lado
      // do entitlement (ver ROLE_GATED_PRODUCTS).
      const roleProductsByUser = new Map<string, Set<string>>();
      const internalUserIds = new Set<string>();
      for (const r of rolesRes.data || []) {
        const set = rolesByUser.get(r.user_id) ?? new Set<string>();
        set.add(r.role);
        rolesByUser.set(r.user_id, set);
        if (r.product) {
          const prods = roleProductsByUser.get(r.user_id) ?? new Set<string>();
          prods.add(r.product);
          roleProductsByUser.set(r.user_id, prods);
        }
        if (INTERNAL_ROLES.has(r.role)) internalUserIds.add(r.user_id);
      }

      const productsByCompany = new Map<string, Set<string>>();
      for (const p of profiles) {
        if (!p.company_id) continue;
        const userProducts = productsByUser.get(p.id);
        if (!userProducts) continue;
        const target = productsByCompany.get(p.company_id) ?? new Set<string>();
        for (const prod of userProducts) target.add(prod);
        productsByCompany.set(p.company_id, target);
      }

      const companyRows: CompanyRow[] = companies.map((c) => ({
        ...c,
        products: Array.from(productsByCompany.get(c.id) ?? []),
      }));

      const companyNameById = new Map(companies.map((c) => [c.id, c.name as string | null]));
      const toRow = (p: (typeof profiles)[number]): UserRow => ({
        id: p.id,
        name: p.full_name || "Sem nome",
        email: p.email,
        companyId: p.company_id,
        companyName: p.company_id ? companyNameById.get(p.company_id) ?? null : null,
        roles: Array.from(rolesByUser.get(p.id) ?? []),
        products: Array.from(productsByUser.get(p.id) ?? []),
        roleProducts: Array.from(roleProductsByUser.get(p.id) ?? []),
        created_at: p.created_at,
      });

      // Origem de evento: presença em {salus|atlas|maestro}.event_enrollments.
      // RLS libera SELECT só para admin (is_admin); p/ outros papéis a query
      // falha silenciosamente e a aba Evento fica vazia.
      const eventInfo = new Map<string, EventOrigin>();
      for (const { schema, label } of EVENT_SCHEMAS) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const sb = (supabase as any).schema(schema);
          const enrollRes = await sb
            .from("event_enrollments")
            .select("user_id, event_id, enrolled_at");
          const enrolls = (enrollRes.data as Array<{
            user_id: string;
            event_id: string | null;
            enrolled_at: string;
          }>) ?? [];
          if (enrollRes.error || enrolls.length === 0) continue;

          const eventIds = Array.from(
            new Set(enrolls.map((e) => e.event_id).filter(Boolean)),
          ) as string[];
          const evName = new Map<string, string>();
          if (eventIds.length > 0) {
            const evRes = await sb
              .from("enrollment_events")
              .select("id, name")
              .in("id", eventIds);
            for (const ev of (evRes.data as Array<{ id: string; name: string }>) ?? []) {
              evName.set(ev.id, ev.name);
            }
          }
          for (const e of enrolls) {
            if (!eventInfo.has(e.user_id)) {
              eventInfo.set(e.user_id, {
                product: label,
                eventId: e.event_id ?? null,
                eventName: e.event_id ? evName.get(e.event_id) ?? null : null,
                enrolledAt: e.enrolled_at,
              });
            }
          }
        } catch {
          /* schema indisponível / sem permissão → ignora */
        }
      }

      // BRL-367: a aba é decidida SÓ pelo plano ativo, não pela inscrição em
      // evento. Cliente = possui um produto pago (PLAN_PRODUCTS:
      // vanguard/core/match). Todo o resto dos não-internos é Evento —
      // independentemente de existir ou não linha em *.event_enrollments (essa
      // consulta ainda depende de RLS e falha p/ papéis não-admin). O eventInfo
      // abaixo serve apenas para enriquecer a linha com o evento de origem,
      // quando houver.
      const hasActivePlan = (id: string): boolean => {
        const prods = productsByUser.get(id);
        if (!prods) return false;
        for (const prod of prods) if (PLAN_PRODUCTS.has(prod)) return true;
        return false;
      };

      const internal = profiles.filter((p) => internalUserIds.has(p.id)).map(toRow);
      const nonInternal = profiles.filter((p) => !internalUserIds.has(p.id));
      const clients = nonInternal.filter((p) => hasActivePlan(p.id)).map(toRow);
      const eventUsers = nonInternal
        .filter((p) => !hasActivePlan(p.id))
        .map((p) => ({ ...toRow(p), event: eventInfo.get(p.id) }));

      return { companies: companyRows, clients, internal, eventUsers };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["hub-usuarios"] });

  const deleteCompanyMutation = useMutation({
    mutationFn: async (companyId: string) => {
      const response = await supabase.functions.invoke("delete-company", { body: { companyId } });
      if (response.error) throw new Error(await readEdgeError(response.error));
      return response.data;
    },
    onSuccess: () => {
      refresh();
      toast.success("Empresa movida para quarentena.");
      setDeletingCompany(null);
    },
    onError: (error: Error) => toast.error("Erro ao deletar empresa: " + error.message),
  });

  /**
   * Exclusão definitiva da conta de um cliente. A edge function `delete-user`
   * remove papéis, onboarding, vínculos, perfil e o usuário do auth — e, se a
   * empresa ficar sem nenhum usuário, apaga a empresa órfã também.
   */
  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const response = await supabase.functions.invoke("delete-user", {
        body: { userIds: [userId] },
      });
      if (response.error) throw new Error(await readEdgeError(response.error));
      const results = response.data?.results;
      if (results?.[0] && !results[0].success) {
        throw new Error(results[0].error || "Falha ao excluir cliente");
      }
      return response.data;
    },
    onSuccess: () => {
      refresh();
      toast.success("Cliente excluído.");
      setDeletingUser(null);
    },
    onError: (error: Error) => toast.error("Erro ao excluir cliente: " + error.message),
  });

  /**
   * Exclusão completa de um membro da equipe interna. `delete-user` com
   * `scope: "staff"` chama `offboard_staff_user` com quem herda: carteiras,
   * reuniões do Vanguard, chat, CORE, Academia e tarefas abertas passam para
   * essa pessoa (a empresa nunca fica sem ninguém); o que é pessoal (gestor(a)
   * da consultoria, pools, especialidades, bloqueios, Match) sai, e depois o
   * login. As reuniões FUTURAS o modal já transferiu (transfer-agendas).
   */
  const deleteStaffMutation = useMutation({
    mutationFn: async (vars: { userId: string; successorId: string | null }): Promise<ResumoExclusaoEquipe> => {
      const { data, error } = await invokeEdgeFunction<{
        results?: Array<{ success: boolean; error?: string; resumo?: ResumoExclusaoEquipe }>;
      }>("delete-user", {
        userIds: [vars.userId],
        scope: "staff",
        ...(vars.successorId ? { successorId: vars.successorId } : {}),
      });
      if (error) throw new Error(error.message || "Falha ao excluir membro da equipe");
      const r = data?.results?.[0];
      if (!r?.success) throw new Error(r?.error || "Falha ao excluir membro da equipe");
      return r.resumo ?? {};
    },
    onSuccess: (resumo) => {
      refresh();
      queryClient.invalidateQueries({ queryKey: CONSULTORIA_GESTORES_KEY });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-consultants"] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["core-carteiras-staff"] });
      queryClient.invalidateQueries({ queryKey: PENDENTES_KEY });
      toast.success(descreverExclusaoEquipe(deletingStaff?.name ?? "Membro", resumo));
      setDeletingStaff(null);
    },
    onError: (error: Error) => toast.error(error.message || "Erro ao excluir membro da equipe"),
  });

  /**
   * Revogação em massa do acesso dos usuários do dia filtrado — as contas e os
   * dados PERMANECEM no banco. São os dois gates que existem hoje:
   *
   *  1. `revoke_product_access(user, produto)` marca o entitlement da empresa
   *     como `revoked` (é o que `get_my_products` lê) e roda os efeitos por
   *     produto — cancela assinatura Maestro, arquiva leader_contact do Core.
   *  2. o papel em `shared.user_roles_v2` dos produtos com gate por papel
   *     (Maestro/Atlas/Pulso), que abrem mesmo sem entitlement.
   *
   * Sem (2) o usuário continuaria entrando no /maestro; sem (1) o
   * `ensure_user_role` de cada produto recriaria o papel no próximo login.
   */
  const bulkRevokeMutation = useMutation({
    mutationFn: async (users: UserRow[]) => {
      let revoked = 0;
      const failures: string[] = [];

      // (1) Entitlements — só os produtos que o usuário realmente tem.
      for (const u of users) {
        try {
          for (const product of u.products) {
            const { error } = await supabase.rpc("revoke_product_access" as never, {
              p_user_id: u.id,
              p_product: product,
              // Explícito: sem ele a RPC estoura quando a pessoa está em mais
              // de uma empresa ("informe p_company_id para escolher").
              p_company_id: u.companyId,
            } as never);
            if (error) throw error;
          }
          revoked += 1;
        } catch (error) {
          failures.push(u.email || u.id);
        }
      }

      // (2) Papéis por produto, em lote (URL de `.in()` curta o bastante).
      const CHUNK = 100;
      const ids = users.map((u) => u.id);
      for (let i = 0; i < ids.length; i += CHUNK) {
        // Cast: os tipos gerados do client public não enxergam o schema shared
        // (mesmo motivo do `(supabase as any).schema(schema)` dos eventos).
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await (supabase as any)
          .schema("shared")
          .from("user_roles_v2")
          .delete()
          .in("user_id", ids.slice(i, i + CHUNK))
          .in("product", ROLE_GATED_PRODUCTS as unknown as string[])
          // Admin de produto não perde o papel por aqui (mesma regra do
          // `_revoke_users_access_internal` do banco).
          .neq("role", "admin");
        if (error) throw error;
      }

      return { revoked, failures };
    },
    onSuccess: ({ revoked, failures }) => {
      refresh();
      setBulkRevokeOpen(false);
      if (failures.length > 0) {
        toast.warning(
          `Acesso revogado de ${revoked} usuário(s); ${failures.length} falharam.`,
        );
      } else {
        toast.success(`Acesso revogado de ${revoked} usuário(s).`);
      }
    },
    onError: (error: Error) => toast.error("Erro ao revogar acesso: " + error.message),
  });

  const term = search.toLowerCase();

  const filteredCompanies = useMemo(() => {
    const base = (data?.companies ?? []).filter((c) => {
      const matchesSearch =
        !term || c.name?.toLowerCase().includes(term) || c.segment?.toLowerCase().includes(term);
      const matchesProduct = productFilter === "all" || c.products.includes(productFilter);
      return matchesSearch && matchesProduct;
    });
    return ordenarLista(base, ordenacao, {
      nome: (c) => c.name,
      produtos: (c) => c.products,
      data: (c) => c.updated_at,
    });
  }, [data, term, productFilter, ordenacao]);

  const filteredClients = useMemo(
    () => ordenarLista(matchUsers(data?.clients ?? [], term, productFilter, true), ordenacao, ACESSORES_USUARIO),
    [data, term, productFilter, ordenacao],
  );
  const filteredInternal = useMemo(
    () => ordenarLista(matchUsers(data?.internal ?? [], term, productFilter, false), ordenacao, ACESSORES_USUARIO),
    [data, term, productFilter, ordenacao],
  );
  const eventOptions = useMemo(() => {
    const map = new Map<string, { id: string; product: string; name: string | null }>();
    for (const u of data?.eventUsers ?? []) {
      if (u.event?.eventId && !map.has(u.event.eventId)) {
        map.set(u.event.eventId, {
          id: u.event.eventId,
          product: u.event.product,
          name: u.event.eventName,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      (a.name ?? a.product).localeCompare(b.name ?? b.product),
    );
  }, [data]);

  /** Aba Evento ANTES do filtro por dia — base das opções do dropdown. */
  const eventoBase = useMemo(() => {
    const base = matchUsers(data?.eventUsers ?? [], term, productFilter, false);
    return eventFilter === "all"
      ? base
      : base.filter((u) => u.event?.eventId === eventFilter);
  }, [data, term, productFilter, eventFilter]);

  /** Dias de inscrição presentes na listagem atual, do mais recente ao mais antigo. */
  const dayOptions = useMemo<DayOption[]>(() => {
    const counts = new Map<string, number>();
    for (const u of eventoBase) {
      const key = dayKeyOf(u.event?.enrolledAt ?? u.created_at);
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, count]) => ({ key, label: formatDayLabel(key), count }));
  }, [eventoBase]);

  const filteredEvento = useMemo(() => {
    const base =
      dayFilter === "all"
        ? eventoBase
        : eventoBase.filter((u) => dayKeyOf(u.event?.enrolledAt ?? u.created_at) === dayFilter);
    return ordenarLista(base, ordenacao, ACESSORES_USUARIO);
  }, [eventoBase, dayFilter, ordenacao]);

  const primaryUserByCompany = useMemo(() => {
    const map = new Map<string, UserRow>();
    for (const u of data?.clients ?? []) {
      if (u.companyId && !map.has(u.companyId)) map.set(u.companyId, u);
    }
    return map;
  }, [data]);

  const drawerUsers = useMemo(
    () => (data?.clients ?? []).filter((u) => u.companyId === selectedCompanyId),
    [data, selectedCompanyId],
  );

  const selectedCompanyDetailsPath = useMemo(() => {
    if (!selectedCompanyId) return null;
    const company = (data?.companies ?? []).find((c) => c.id === selectedCompanyId);
    return company?.products.includes("core")
      ? `/core/empresas/${selectedCompanyId}`
      : vanguardEmpresaPath(role, selectedCompanyId);
  }, [data, selectedCompanyId, role]);

  // Contadores acompanham a busca/filtros: ao digitar, cada aba mostra quantos
  // resultados tem ali — dá para ver de cara em qual aba o usuário buscado está.
  const empresasCount = filteredCompanies.length;
  const clientesCount = filteredClients.length;
  const eventoCount = filteredEvento.length;
  const equipeCount = filteredInternal.length;

  const showProductFilter = subTab !== "equipe" && subTab !== "evento";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UsersIcon className="h-4 w-4 text-primary" />
          <h2 className="text-[14px] font-medium text-foreground">Usuários</h2>
          <span className="text-[11px] text-muted-foreground">Equipe interna e clientes da plataforma</span>
        </div>
        {canManage && (
          <Button
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="h-8 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Novo usuário
          </Button>
        )}
      </div>

      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as typeof subTab)}>
        <div className="flex flex-col gap-3">
          {/* Busca + filtro — à esquerda, acima das abas */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={
                  subTab === "empresas"
                    ? "Buscar empresa ou segmento..."
                    : "Buscar nome, email ou empresa..."
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border-border bg-muted/40 pl-9 text-foreground placeholder:text-muted-foreground"
              />
            </div>
            <Select value={ordenacao} onValueChange={(v) => setOrdenacao(v as OrdenacaoId)}>
              <SelectTrigger
                aria-label="Ordenar por"
                className="border-border bg-muted/40 text-foreground sm:w-52"
              >
                <ArrowUpDown className="mr-2 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <SelectValue placeholder="Ordenar por" />
              </SelectTrigger>
              <SelectContent className={HUB_POPUP_THEME}>
                {ORDENACOES.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {showProductFilter && (
              <Select value={productFilter} onValueChange={(v) => setProductFilter(v as typeof productFilter)}>
                <SelectTrigger className="border-border bg-muted/40 text-foreground sm:w-44">
                  <SelectValue placeholder="Filtrar por produto" />
                </SelectTrigger>
                <SelectContent className={HUB_POPUP_THEME}>
                  <SelectItem value="all">Todos os produtos</SelectItem>
                  <SelectItem value="vanguard">Vanguard</SelectItem>
                  <SelectItem value="maestro">Maestro</SelectItem>
                  <SelectItem value="core">Core</SelectItem>
                  <SelectItem value="match">Match</SelectItem>
                  <SelectItem value="academia">Academia</SelectItem>
                </SelectContent>
              </Select>
            )}
            {subTab === "evento" && (
              <Select
                value={eventFilter}
                onValueChange={(v) => {
                  setEventFilter(v);
                  // Trocar de evento invalida o dia escolhido (é outro calendário).
                  setDayFilter("all");
                }}
              >
                <SelectTrigger className="border-border bg-muted/40 text-foreground sm:w-56">
                  <SelectValue placeholder="Filtrar por evento" />
                </SelectTrigger>
                <SelectContent className={HUB_POPUP_THEME}>
                  <SelectItem value="all">Todos os eventos</SelectItem>
                  {eventOptions.map((ev) => (
                    <SelectItem key={ev.id} value={ev.id}>
                      {ev.product.charAt(0).toUpperCase() + ev.product.slice(1)}
                      {ev.name ? ` · ${ev.name}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <TabsList className="h-auto w-fit flex-wrap justify-start">
            <TabsTrigger value="empresas" className="gap-2">
              <Building2 className="h-4 w-4" />
              Empresas ({empresasCount})
            </TabsTrigger>
            <TabsTrigger value="clientes" className="gap-2">
              <UsersIcon className="h-4 w-4" />
              Clientes ({clientesCount})
            </TabsTrigger>
            <TabsTrigger value="evento" className="gap-2">
              <Ticket className="h-4 w-4" />
              Evento ({eventoCount})
            </TabsTrigger>
            <TabsTrigger value="equipe" className="gap-2">
              <Shield className="h-4 w-4" />
              Equipe interna ({equipeCount})
            </TabsTrigger>
          </TabsList>
        </div>

        {/* EMPRESAS */}
        <TabsContent value="empresas" className="mt-4">
          <div className="dark h-[60vh] overflow-hidden rounded-lg border border-border bg-muted/40 [&>div]:h-full">
            {isLoading ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-10 w-full bg-muted" />
                ))}
              </div>
            ) : filteredCompanies.length === 0 ? (
              <div className="p-8 text-center text-[12px] text-muted-foreground">Nenhuma empresa encontrada.</div>
            ) : (
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-muted">
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">Empresa</TableHead>
                    <TableHead className="text-muted-foreground">Segmento</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground">Produtos</TableHead>
                    <TableHead className="text-muted-foreground">Atualizado</TableHead>
                    <TableHead className="w-16" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCompanies.map((c) => {
                    const status = statusBadge(c.journey_status);
                    return (
                      <TableRow
                        key={c.id}
                        onClick={() => setSelectedCompanyId(c.id)}
                        className="cursor-pointer border-border hover:bg-card"
                      >
                        <TableCell className="font-medium text-foreground">{c.name}</TableCell>
                        <TableCell className="text-muted-foreground">{c.segment || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="border-current text-[10px]"
                            style={{ color: status.color, borderColor: `${status.color}55` }}
                          >
                            {status.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ProductBadges products={c.products} />
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground">{formatDate(c.updated_at)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            {canEditUsers && primaryUserByCompany.has(c.id) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const primary = primaryUserByCompany.get(c.id);
                                  if (primary) setEditingUser(toEditableUser(primary));
                                }}
                                className="text-muted-foreground transition-colors hover:text-primary"
                                title="Editar empresa"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDeleteCompany && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeletingCompany(c);
                                }}
                                className="text-muted-foreground transition-colors hover:text-destructive"
                                title="Deletar empresa"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <Link
                              to={vanguardEmpresaPath(role, c.id)}
                              onClick={(e) => e.stopPropagation()}
                              className="text-muted-foreground transition-colors hover:text-primary"
                              title="Abrir página completa"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>

        {/* CLIENTES */}
        <TabsContent value="clientes" className="mt-4">
          <UserTable
            users={filteredClients}
            isLoading={isLoading}
            emptyLabel="Nenhum cliente encontrado."
            mode="clientes"
            canManage={canEditUsers}
            onRowClick={(u) =>
              u.companyId ? setSelectedCompanyId(u.companyId) : setSelectedUser(u)
            }
            onEdit={(u) => setEditingUser(toEditableUser(u))}
            onDelete={canDeleteUser ? (u) => setDeletingUser(u) : undefined}
          />
        </TabsContent>

        {/* EVENTO — contas criadas via evento (Pulso/Atlas/Maestro) */}
        <TabsContent value="evento" className="mt-4 space-y-3">
          {/* Barra de ação do filtro por dia: só aparece com um dia escolhido e
              com gente na lista — a revogação é sempre do recorte visível. */}
          {dayFilter !== "all" && (
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <CalendarDays className="h-4 w-4 text-primary" />
                <span>
                  Filtrando por{" "}
                  <span className="font-semibold text-foreground">
                    {formatDayLabel(dayFilter)}
                  </span>{" "}
                  · {filteredEvento.length} usuário{filteredEvento.length === 1 ? "" : "s"}
                </span>
                <button
                  type="button"
                  onClick={() => setDayFilter("all")}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                  title="Limpar filtro de dia"
                >
                  <X className="h-3 w-3" />
                  Limpar
                </button>
              </div>

              {canBulkRevoke && filteredEvento.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkRevokeOpen(true)}
                  className="group inline-flex items-center justify-center gap-2 rounded-lg border border-amber-400/60 bg-amber-500/10 px-3.5 py-2 text-[12px] font-semibold uppercase tracking-wide text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.35),inset_0_0_10px_rgba(251,191,36,0.12)] transition-all duration-200 hover:border-amber-300 hover:bg-amber-500/20 hover:text-amber-200 hover:shadow-[0_0_26px_rgba(251,191,36,0.6),inset_0_0_14px_rgba(251,191,36,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  <ShieldOff className="h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110" />
                  Revogar acesso de {filteredEvento.length} usuário
                  {filteredEvento.length === 1 ? "" : "s"} deste dia
                </button>
              )}
            </div>
          )}

          <UserTable
            users={filteredEvento}
            isLoading={isLoading}
            emptyLabel="Nenhum usuário criado via evento."
            mode="evento"
            canManage={canEditUsers}
            dayFilter={dayFilter}
            dayOptions={dayOptions}
            onDayFilterChange={setDayFilter}
            onRowClick={
              canImpersonate
                ? (u) => setImpersonateTarget({ id: u.id, name: u.name, email: u.email })
                : undefined
            }
            onEdit={(u) => setEditingUser(toEditableUser(u))}
            onDelete={canDeleteUser ? (u) => setDeletingUser(u) : undefined}
          />
        </TabsContent>

        {/* EQUIPE INTERNA */}
        <TabsContent value="equipe" className="mt-4">
          <UserTable
            users={filteredInternal}
            isLoading={isLoading}
            emptyLabel="Nenhum membro da equipe encontrado."
            mode="equipe"
            canManage={canManage}
            selfId={selfId}
            onEdit={(u) => setEditingUser(toEditableUser(u))}
            onDelete={canDeleteUser ? (u) => setDeletingStaff(u) : undefined}
            gestorIds={gestorIds}
            onToggleGestor={canManage ? (u, gestor) => setGestorTarget({ user: u, gestor }) : undefined}
          />
        </TabsContent>
      </Tabs>

      <Sheet open={!!selectedCompanyId} onOpenChange={(open) => !open && setSelectedCompanyId(null)}>
        <SheetContent
          side="right"
          className="hub-drawer core-theme dark w-full max-w-5xl overflow-y-auto p-0 sm:max-w-5xl"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Painel do cliente</SheetTitle>
            <SheetDescription>Visão 360° da empresa selecionada</SheetDescription>
          </SheetHeader>

          {(canEditUsers || canImpersonate) && selectedCompanyId && (
            <div className="space-y-2 border-b border-border bg-muted/40 p-3 text-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  {canEditUsers ? "Gerenciar conta" : "Conta do cliente"}
                </span>
                {canImpersonate && drawerUsers.length > 0 && (
                  <ImpersonateClientButton
                    companyId={selectedCompanyId}
                    companyName={drawerUsers[0]?.companyName ?? ""}
                    returnPath="/hub"
                    returnLabel="Voltar ao Hub"
                    dialogClassName={HUB_POPUP_THEME}
                  />
                )}
              </div>
              {canEditUsers && drawerUsers.length > 0 && (
                <div className="space-y-1">
                  {drawerUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-2 rounded border border-border bg-background px-2 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium">{u.name}</div>
                        <div className="truncate text-[11px] text-muted-foreground">{u.email}</div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1.5 px-2 text-xs"
                        onClick={() => setEditingUser(toEditableUser(u))}
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {selectedCompanyId && (
            <AdminCarteiraClientePanel
              open
              onOpenChange={(open) => !open && setSelectedCompanyId(null)}
              companyId={selectedCompanyId}
              _embedded
              dialogClassName={HUB_POPUP_THEME}
              detailsPath={selectedCompanyDetailsPath ?? undefined}
            />
          )}
          <div className="border-t border-border bg-background p-3 text-right">
            <Button asChild variant="outline" size="sm">
              <Link to={selectedCompanyDetailsPath ?? "/hub"}>
                Abrir página completa
                <ExternalLink className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Gaveta de cliente SEM empresa vinculada — a 360° acima é por empresa. */}
      <Sheet open={!!selectedUser} onOpenChange={(open) => !open && setSelectedUser(null)}>
        <SheetContent
          side="right"
          className="hub-drawer core-theme dark w-full overflow-y-auto sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>{selectedUser?.name}</SheetTitle>
            <SheetDescription>{selectedUser?.email || "Sem email"}</SheetDescription>
          </SheetHeader>

          {selectedUser && (
            <div className="mt-4 space-y-4 text-foreground">
              <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Empresa</span>
                  <span className="text-xs">Sem empresa vinculada</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Produtos</span>
                  <ProductBadges products={selectedUser.products} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Papéis</span>
                  <RoleBadges roles={selectedUser.roles.length ? selectedUser.roles : ["client"]} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Criado em</span>
                  <span className="text-xs">{formatDate(selectedUser.created_at)}</span>
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground">
                Este cliente não tem empresa vinculada, então não há painel 360°.
                Use "Editar usuário" para vincular uma empresa.
              </p>

              <div className="flex flex-col gap-2">
                {canImpersonate && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-2"
                    onClick={() =>
                      setImpersonateTarget({
                        id: selectedUser.id,
                        name: selectedUser.name,
                        email: selectedUser.email,
                      })
                    }
                  >
                    <LogIn className="h-4 w-4" />
                    Acessar como cliente
                  </Button>
                )}
                {canEditUsers && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full gap-2"
                    onClick={() => setEditingUser(toEditableUser(selectedUser))}
                  >
                    <Pencil className="h-4 w-4" />
                    Editar usuário
                  </Button>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ImpersonateUserDialog
        target={impersonateTarget}
        onOpenChange={(open) => !open && setImpersonateTarget(null)}
        returnPath="/hub"
        returnLabel="Voltar ao Hub"
        dialogClassName={HUB_POPUP_THEME}
      />
      <EditUsuarioDialog
        open={!!editingUser}
        onOpenChange={(open) => !open && setEditingUser(null)}
        user={editingUser}
        mode="admin"
        canChangeRole={canManage}
        onSaved={refresh}
        dialogClassName={HUB_POPUP_THEME}
      />
      <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={refresh}
        dialogClassName={HUB_POPUP_THEME}
      />

      {/* Revogação de acesso em massa dos inscritos do dia filtrado.
          As contas PERMANECEM no banco — só o acesso às ferramentas cai. */}
      <AlertDialog
        open={bulkRevokeOpen}
        onOpenChange={(open) => !bulkRevokeMutation.isPending && setBulkRevokeOpen(open)}
      >
        <AlertDialogContent className={HUB_POPUP_THEME}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-amber-400">
              <ShieldOff className="h-4 w-4" />
              Revogar o acesso de {filteredEvento.length} usuário
              {filteredEvento.length === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  Todos os usuários inscritos em{" "}
                  <span className="font-semibold text-foreground">
                    {dayFilter !== "all" ? formatDayLabel(dayFilter) : "—"}
                  </span>{" "}
                  que estão listados agora <strong>perdem o acesso às ferramentas</strong>{" "}
                  (Vanguard, Maestro, Core, Match, Academia, Atlas e Pulso): o
                  entitlement da empresa vai para <em>revogado</em> e o papel de cada
                  produto é removido. Nenhuma página de produto abre mais para eles —
                  o login continua existindo, mas cai em /produtos sem nada liberado.
                </p>
                <p>
                  <strong className="text-foreground">Nada é apagado:</strong> conta,
                  perfil, empresa, respostas e inscrições nos eventos continuam no
                  banco. É reversível concedendo o produto de novo (ou restaurando o
                  acesso do evento).
                </p>
                <p className="text-[11px]">
                  Atenção: o entitlement é da <strong>empresa</strong> — se outra
                  pessoa compartilhar a mesma empresa, ela também perde o produto.
                </p>
                <div className="max-h-40 overflow-y-auto rounded border border-border bg-background p-2">
                  {filteredEvento.slice(0, 50).map((u) => (
                    <div key={u.id} className="truncate text-[11px] text-muted-foreground">
                      {u.name} · {u.email || "sem email"}
                    </div>
                  ))}
                  {filteredEvento.length > 50 && (
                    <div className="pt-1 text-[11px] font-medium text-muted-foreground">
                      + {filteredEvento.length - 50} outro
                      {filteredEvento.length - 50 === 1 ? "" : "s"}…
                    </div>
                  )}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkRevokeMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkRevokeMutation.isPending || filteredEvento.length === 0}
              onClick={(e) => {
                e.preventDefault();
                bulkRevokeMutation.mutate(filteredEvento);
              }}
              className="bg-amber-500 text-black hover:bg-amber-400"
            >
              {bulkRevokeMutation.isPending
                ? "Revogando..."
                : `Revogar acesso de ${filteredEvento.length} usuário${filteredEvento.length === 1 ? "" : "s"}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Marcar/desmarcar gestor(a) da consultoria (aba Equipe). Confirma
          porque mexe em todas as reuniões futuras no Google. */}
      <AlertDialog
        open={!!gestorTarget}
        onOpenChange={(open) => !definirGestor.isPending && !open && setGestorTarget(null)}
      >
        <AlertDialogContent className={HUB_POPUP_THEME}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4" />
              {gestorTarget?.gestor
                ? `Marcar "${gestorTarget.user.name}" como gestor(a) da consultoria?`
                : `Tirar "${gestorTarget?.user.name}" de gestor(a) da consultoria?`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                {gestorTarget?.gestor ? (
                  <p>
                    A conta{" "}
                    <span className="font-semibold text-foreground">{gestorTarget.user.email}</span>{" "}
                    passa a ser convidada em <strong>todas as reuniões do Vanguard e do CORE</strong>,
                    inclusive nas futuras que já estão marcadas (sem e-mail para os clientes), e abre
                    as agendas vendo a de todos os consultores.
                  </p>
                ) : (
                  <p>
                    A conta sai das reuniões futuras em que entrou como gestor(a). Continua nas que
                    ela mesma atende.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={definirGestor.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={definirGestor.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!gestorTarget) return;
                const { user, gestor } = gestorTarget;
                definirGestor.mutate(
                  { userId: user.id, gestor },
                  {
                    onSuccess: (res) => {
                      avisarResultadoGestor(user.name, gestor, res);
                      setGestorTarget(null);
                    },
                    onError: (err) =>
                      toast.error(err.message || "Erro ao atualizar o(a) gestor(a) da consultoria"),
                  },
                );
              }}
            >
              {definirGestor.isPending
                ? "Atualizando reuniões..."
                : gestorTarget?.gestor
                  ? "Marcar como gestor(a)"
                  : "Tirar de gestor(a)"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Exclusão da conta de um cliente (abas Clientes/Evento). */}
      <AlertDialog
        open={!!deletingUser}
        onOpenChange={(open) => !deleteUserMutation.isPending && !open && setDeletingUser(null)}
      >
        <AlertDialogContent className={HUB_POPUP_THEME}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-4 w-4" />
              Excluir "{deletingUser?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  A conta de{" "}
                  <span className="font-semibold text-foreground">
                    {deletingUser?.email || "sem email"}
                  </span>{" "}
                  será <strong>excluída definitivamente</strong>: login, perfil, papéis,
                  onboarding e vínculos com a empresa. Esta ação não pode ser desfeita.
                </p>
                <p className="text-[11px]">
                  Se a empresa ficar sem nenhum usuário vinculado, ela também é removida.
                  Para apenas tirar o acesso mantendo os dados, use a revogação de acesso.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteUserMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteUserMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (deletingUser) deleteUserMutation.mutate(deletingUser.id);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteUserMutation.isPending ? "Excluindo..." : "Excluir cliente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Exclusão completa de um membro da equipe interna (aba Equipe): o
          modal mostra o que está com a pessoa e pede quem herda. */}
      <HerancaResponsabilidadesDialog
        modo="excluir"
        pessoa={
          deletingStaff
            ? { id: deletingStaff.id, nome: deletingStaff.name, email: deletingStaff.email }
            : null
        }
        onOpenChange={(open) => !open && setDeletingStaff(null)}
        onConfirmar={async (successorId) => {
          if (!deletingStaff) return;
          await deleteStaffMutation.mutateAsync({ userId: deletingStaff.id, successorId });
        }}
        popupClassName={HUB_POPUP_THEME}
      />

      <AlertDialog open={!!deletingCompany} onOpenChange={(open) => !open && setDeletingCompany(null)}>
        <AlertDialogContent className={HUB_POPUP_THEME}>
          <AlertDialogHeader>
            <AlertDialogTitle>Deletar "{deletingCompany?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              A empresa e todos os dados relacionados (usuários vinculados,
              engajamentos, submissões, contatos etc.) serão movidos para
              quarentena e removidos das listas ativas. Esta ação não é
              reversível pela interface.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteCompanyMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteCompanyMutation.isPending}
              onClick={() => deletingCompany && deleteCompanyMutation.mutate(deletingCompany.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteCompanyMutation.isPending ? "Deletando..." : "Deletar empresa"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/**
 * Dropdown do cabeçalho "Inscrito" (aba Evento): filtra a listagem por DIA de
 * inscrição. Renderiza via portal no <body>, por isso carrega o tema do Hub.
 */
function DayFilterDropdown({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: DayOption[];
  onChange: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = value !== "all";
  const total = options.reduce((sum, o) => sum + o.count, 0);

  const pick = (day: string) => {
    onChange(day);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Filtrar por dia de inscrição"
          className={`-ml-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium transition-all ${
            active
              ? "bg-primary/15 text-primary shadow-[0_0_12px_rgba(255,214,51,0.25)]"
              : "text-muted-foreground hover:bg-card hover:text-foreground"
          }`}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          {label}
          <ChevronDown
            className={`h-3 w-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={`${HUB_POPUP_THEME} w-64 border-border bg-card p-0 shadow-xl`}
      >
        <div className="border-b border-border px-3 py-2">
          <p className="text-[12px] font-semibold text-foreground">Filtrar por dia</p>
          <p className="text-[10px] text-muted-foreground">Dia da inscrição no evento</p>
        </div>
        <ScrollArea className="max-h-64">
          <div className="p-1">
            <DayFilterItem
              label="Todos os dias"
              count={total}
              selected={value === "all"}
              onSelect={() => pick("all")}
            />
            {options.length === 0 ? (
              <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                Nenhuma data disponível.
              </p>
            ) : (
              options.map((o) => (
                <DayFilterItem
                  key={o.key}
                  label={o.label}
                  count={o.count}
                  selected={value === o.key}
                  onSelect={() => pick(o.key)}
                />
              ))
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

function DayFilterItem({
  label,
  count,
  selected,
  onSelect,
}: {
  label: string;
  count: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors ${
        selected
          ? "bg-primary/15 font-semibold text-primary"
          : "text-foreground hover:bg-muted/60"
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <Check className={`h-3.5 w-3.5 shrink-0 ${selected ? "opacity-100" : "opacity-0"}`} />
        <span className="truncate capitalize">{label}</span>
      </span>
      <Badge
        variant="outline"
        className="shrink-0 border-border text-[10px] text-muted-foreground"
      >
        {count}
      </Badge>
    </button>
  );
}

function UserTable({
  users,
  isLoading,
  emptyLabel,
  mode,
  canManage,
  dayFilter = "all",
  dayOptions = [],
  onDayFilterChange,
  onRowClick,
  onEdit,
  onDelete,
  selfId,
  gestorIds,
  onToggleGestor,
}: {
  users: UserRow[];
  isLoading: boolean;
  emptyLabel: string;
  mode: "clientes" | "equipe" | "evento";
  canManage: boolean;
  /** Só no modo evento: dia selecionado no dropdown do cabeçalho "Inscrito". */
  dayFilter?: string;
  dayOptions?: DayOption[];
  onDayFilterChange?: (day: string) => void;
  onRowClick?: (u: UserRow) => void;
  onEdit: (u: UserRow) => void;
  /** Só quando o papel pode excluir contas (admin) — ausente esconde o botão. */
  onDelete?: (u: UserRow) => void;
  /** Conta de quem está olhando: nunca ganha lixeira. */
  selfId?: string | null;
  /** Só na aba Equipe: quem é gestor(a) da consultoria e a ação de marcar/desmarcar. */
  gestorIds?: Set<string>;
  onToggleGestor?: (u: UserRow, gestor: boolean) => void;
}) {
  const deleteLabel = mode === "equipe" ? "Excluir membro da equipe" : "Excluir cliente";
  const secondColLabel = mode === "equipe" ? "Função" : "Empresa";
  const thirdColLabel = mode === "equipe" ? "Empresa" : mode === "evento" ? "Evento" : "Produtos";
  const lastColLabel = mode === "evento" ? "Inscrito" : "Criado";
  const dayFilterable = mode === "evento" && !!onDayFilterChange;
  return (
    <div className="dark h-[60vh] overflow-hidden rounded-lg border border-border bg-muted/40 [&>div]:h-full">
      {isLoading ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-full bg-muted" />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="p-8 text-center text-[12px] text-muted-foreground">{emptyLabel}</div>
      ) : (
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-muted">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-muted-foreground">Usuário</TableHead>
              <TableHead className="text-muted-foreground">{secondColLabel}</TableHead>
              <TableHead className="text-muted-foreground">{thirdColLabel}</TableHead>
              <TableHead className="text-muted-foreground">
                {dayFilterable ? (
                  <DayFilterDropdown
                    label={lastColLabel}
                    value={dayFilter}
                    options={dayOptions}
                    onChange={onDayFilterChange!}
                  />
                ) : (
                  lastColLabel
                )}
              </TableHead>
              {canManage && <TableHead className={onDelete || onToggleGestor ? "w-20" : "w-12"} />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const clickable = !!onRowClick;
              return (
                <TableRow
                  key={u.id}
                  onClick={clickable ? () => onRowClick?.(u) : undefined}
                  className={`border-border ${clickable ? "cursor-pointer hover:bg-card" : ""}`}
                >
                  <TableCell>
                    <div className="font-medium text-foreground">{u.name}</div>
                    <div className="text-[11px] text-muted-foreground">{u.email || "—"}</div>
                  </TableCell>
                  <TableCell>
                    {mode === "equipe" ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <RoleBadges roles={u.roles} />
                        {gestorIds?.has(u.id) && (
                          <Badge
                            variant="outline"
                            className="gap-1 border-primary/40 bg-primary/10 text-[10px] text-primary"
                          >
                            <CalendarCheck className="h-2.5 w-2.5" />
                            Gestor(a) da consultoria
                          </Badge>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">
                        {u.companyName || <span className="text-muted-foreground">Sem empresa</span>}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {mode === "equipe" ? (
                      <span className="text-muted-foreground">
                        {u.companyName || <span className="text-muted-foreground">—</span>}
                      </span>
                    ) : mode === "evento" ? (
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge
                            variant="outline"
                            className="w-fit border-border text-[10px] capitalize text-muted-foreground"
                          >
                            {u.event?.product ?? "evento"}
                          </Badge>
                          {!hasAnyToolAccess(u) && (
                            <Badge
                              variant="outline"
                              className="w-fit gap-1 border-amber-400/40 bg-amber-500/10 text-[10px] text-amber-300"
                              title="Sem entitlement ativo e sem papel de produto — nenhuma ferramenta abre para este usuário."
                            >
                              <ShieldOff className="h-2.5 w-2.5" />
                              Sem acesso
                            </Badge>
                          )}
                        </div>
                        {u.event?.eventName && (
                          <span className="text-[11px] text-muted-foreground">{u.event.eventName}</span>
                        )}
                      </div>
                    ) : (
                      <ProductBadges products={u.products} />
                    )}
                  </TableCell>
                  <TableCell className="text-[11px] text-muted-foreground">
                    {formatDate(mode === "evento" && u.event ? u.event.enrolledAt : u.created_at)}
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {onToggleGestor && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleGestor(u, !gestorIds?.has(u.id));
                            }}
                            className={`transition-colors hover:text-primary ${
                              gestorIds?.has(u.id) ? "text-primary" : "text-muted-foreground"
                            }`}
                            title={
                              gestorIds?.has(u.id)
                                ? "Tirar de gestor(a) da consultoria"
                                : "Marcar como gestor(a) da consultoria"
                            }
                            aria-label={
                              gestorIds?.has(u.id)
                                ? `Tirar ${u.name} de gestor(a) da consultoria`
                                : `Marcar ${u.name} como gestor(a) da consultoria`
                            }
                          >
                            <CalendarCheck className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEdit(u);
                          }}
                          className="text-muted-foreground transition-colors hover:text-primary"
                          title="Editar usuário"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {onDelete && u.id !== selfId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(u);
                            }}
                            className="text-muted-foreground transition-colors hover:text-destructive"
                            title={deleteLabel}
                            aria-label={`Excluir ${u.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
