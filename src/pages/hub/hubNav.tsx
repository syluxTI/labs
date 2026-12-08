import {
  LayoutDashboard,
  Gauge,
  Users,
  Contact,
  ClipboardCheck,
  ClipboardList,
  FileSearch,
  Trash2,
  Settings,
  type LucideIcon,
} from "lucide-react";

/**
 * Single source of truth for the BRL Hub tab set per role. Consumed by both
 * HubPage (renders the TabsContent) and the hub ContextualSidebar (renders the
 * nav links) so they never drift. The hash id is the URL fragment (e.g.
 * /hub#cadastros) that drives the active tab.
 *
 * The hub is internal-only and ADDITIVE: these tabs surface/centralize team
 * work, they don't remove anything from the product portals.
 */
export type HubTabId =
  | "visao-geral"
  | "cockpit"
  | "usuarios"
  | "clientes"
  | "cadastros"
  | "onboarding"
  | "atividades"
  | "excluir-modulos"
  | "configuracoes";

export interface HubTab {
  id: HubTabId;
  label: string;
  icon: LucideIcon;
  /** Fora do sidebar do Hub; continua acessível pelo hash (menu do avatar na topbar). */
  hidden?: boolean;
}

const TAB_DEFS: Record<HubTabId, HubTab> = {
  "visao-geral": { id: "visao-geral", label: "Visão Geral", icon: LayoutDashboard },
  cockpit: { id: "cockpit", label: "Meu Resumo", icon: Gauge },
  // "Usuários" = equipe interna + clientes + empresas (unificado, igual ao Vanguard).
  // Admin, diretor e CS: o CS edita o perfil dos clientes como o admin (sem
  // criar contas, trocar papel ou excluir — ver UsuariosTab).
  usuarios: { id: "usuarios", label: "Usuários", icon: Users },
  // "Clientes" (consultor) = lista de TODOS os clientes da plataforma (fora
  // da carteira) com busca ampla + "acessar como cliente". Mesma tela da aba
  // Usuários do admin, em modo leitura.
  clientes: { id: "clientes", label: "Clientes", icon: Contact },
  cadastros: { id: "cadastros", label: "Liberar acesso", icon: ClipboardCheck },
  // "Onboarding" = respostas do formulário pós-contrato ClickSign (o typeform
  // que o cliente responde depois de assinar). Admin e CS: leem e corrigem.
  // Consultor: só lê (can_view_onboarding_forms no banco).
  onboarding: { id: "onboarding", label: "Onboarding", icon: ClipboardList },
  // "Atividades" = inspeção de respostas/documentos dos clientes por produto.
  // Admin: vê + reseta. Consultor: só vê e baixa documentos (sem reset).
  atividades: { id: "atividades", label: "Atividades", icon: FileSearch },
  // "Excluir módulos" = apaga o conteúdo que o cliente respondeu, por módulo ou
  // por atividade. Só admin: as RPCs admin_reset_* exigem role=admin no banco.
  "excluir-modulos": { id: "excluir-modulos", label: "Excluir módulos", icon: Trash2 },
  // "Configurações" (migrada do Vanguard): admin/director = sistema
  // (visibilidade de produtos etc.); consultant/cs = perfil pessoal.
  // Saiu do sidebar (06/11/2026): abre pelo menu do avatar na topbar.
  configuracoes: { id: "configuracoes", label: "Configurações", icon: Settings, hidden: true },
};

type Staffish = string | null | undefined;

/** Ordered tab list a given internal role sees in the hub. */
export function getHubTabs(role: Staffish): HubTab[] {
  if (role === "admin" || role === "director") {
    const tabs = [
      TAB_DEFS["visao-geral"],
      TAB_DEFS.usuarios,
      TAB_DEFS.cadastros,
      TAB_DEFS.onboarding,
    ];
    if (role === "admin") tabs.push(TAB_DEFS.atividades);
    if (role === "admin") tabs.push(TAB_DEFS["excluir-modulos"]);
    tabs.push(TAB_DEFS.configuracoes);
    return tabs;
  }
  if (role === "cs") {
    // CS tem a aba Usuários (a mesma do admin) e edita o perfil dos clientes
    // por ali; criar contas, trocar papel e excluir continuam com admin.
    return [
      TAB_DEFS.cockpit,
      TAB_DEFS.usuarios,
      TAB_DEFS.cadastros,
      TAB_DEFS.onboarding,
      TAB_DEFS.configuracoes,
    ];
  }
  if (role === "consultant") {
    // Consultor vê o próprio resumo e a aba Atividades (só leitura/download dos
    // documentos dos clientes — sem reset, garantido pela UI e pelo RLS/RPC).
    // Clientes: mesma aba do CS — enxerga TODOS os clientes da plataforma (RLS
    // de staff) e pode "acessar como cliente". Onboarding: consulta as
    // respostas do formulário pós-contrato, sem corrigir. Não gerencia usuários
    // nem libera acesso (grant_product_access não autoriza consultor).
    return [
      TAB_DEFS.cockpit,
      TAB_DEFS.atividades,
      TAB_DEFS.clientes,
      TAB_DEFS.onboarding,
      TAB_DEFS.configuracoes,
    ];
  }
  return [];
}

/** First/default tab id for a role (used to canonicalize an empty hash). */
export function defaultHubTab(role: Staffish): HubTabId | null {
  return getHubTabs(role)[0]?.id ?? null;
}
