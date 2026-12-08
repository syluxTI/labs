import { Link, useNavigate } from "react-router-dom";
import { Asterisk, ChevronDown, LogOut, Settings, PanelLeft, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthContext } from "@/contexts/AuthContext";
import { toast } from "sonner";
import type { ActiveProduct, StaffRole } from "./types";
import { homeDestinationFor, vanguardPortalFor } from "./types";
import { safeSignOut } from "@/lib/safeSignOut";
import { useCoreUnreadCompanyChats } from "@/hooks/core/useCoreUnreadCompanyChats";
import { useVanguardUnreadCompanyChats } from "@/hooks/useVanguardUnreadCompanyChats";

interface ProductTopbarProps {
  activeProduct: ActiveProduct;
  role: StaffRole | null;
  userInitials: string;
  onToggleSidebar?: () => void;
}

interface TopbarItem {
  id: ActiveProduct;
  label: string;
  icon: typeof Asterisk;
  iconColor: string;
  accentColor: string;
  to: string;
}

export function ProductTopbar({
  activeProduct,
  role,
  userInitials,
  onToggleSidebar,
}: ProductTopbarProps) {
  const navigate = useNavigate();
  const { profile, user } = useAuthContext();
  // BRL-348: indicador de mensagem de cliente não lida na aba "Core" (o hook
  // é staff-gated e por-usuário). Aparece em qualquer produto/Hub.
  const { data: coreUnread = [] } = useCoreUnreadCompanyChats();
  const hasCoreUnread = coreUnread.length > 0;
  // BRL-349: mesmo indicador pro Vanguard (escopado às empresas do consultor/CS).
  const { data: vanguardUnread = [] } = useVanguardUnreadCompanyChats();
  const hasVanguardUnread = vanguardUnread.length > 0;
  const unreadFor = (id: ActiveProduct) =>
    (id === "core" && hasCoreUnread) || (id === "vanguard" && hasVanguardUnread);
  // Todo papel interno (admin/director/consultant/cs) tem o BRL Hub como home.
  const showHub = role != null;
  const logoTo = homeDestinationFor(role);
  const vanguardTo = vanguardPortalFor(role);

  // Configurações agora vive como aba do Hub (migrada do Vanguard).
  const settingsPath = "/hub#configuracoes";

  const handleLogout = async () => {
    await safeSignOut();
    toast.success("Logout realizado com sucesso");
    navigate("/login");
  };

  const items: TopbarItem[] = [
    ...(showHub
      ? [
          {
            id: "home" as const,
            label: "Hub",
            icon: Asterisk,
            iconColor: "#FFD633",
            accentColor: "#FFD633",
            to: "/hub",
          },
        ]
      : []),
    {
      id: "vanguard",
      label: "Vanguard",
      icon: Asterisk,
      iconColor: "#C0392B",
      accentColor: "#93000E",
      to: vanguardTo,
    },
    {
      id: "maestro",
      label: "Maestro IA",
      icon: Asterisk,
      iconColor: "#E63534",
      accentColor: "#E63534",
      to: "/maestro",
    },
    {
      id: "core",
      label: "Core",
      icon: Asterisk,
      iconColor: "#E6BE29",
      accentColor: "#E6BE29",
      to: "/core",
    },
    {
      id: "atlas",
      label: "Atlas",
      icon: Asterisk,
      iconColor: "#8BBF4A",
      accentColor: "#8BBF4A",
      to: "/atlas/admin/events",
    },
    {
      id: "pulso",
      label: "Pulso",
      icon: Asterisk,
      iconColor: "#5EC3E6",
      accentColor: "#5EC3E6",
      to: "/pulso/admin/events",
    },
    {
      id: "match",
      label: "Match",
      icon: Asterisk,
      iconColor: "#0EA5E9",
      accentColor: "#0EA5E9",
      to: "/match/admin",
    },
    {
      id: "academia",
      label: "Academia",
      icon: Asterisk,
      // Verde da Academia, clareado para esta barra.
      //
      // O da paleta é #233f26 (19% de luminosidade) e sobre o #141414 do fundo
      // aqui ele viraria um borrão escuro — mesmo motivo pelo qual o tema do
      // produto já clareia o verde no modo escuro. Este é o mesmo matiz (126°),
      // só com luz suficiente para existir. Distinto do verde do Atlas
      // (#8BBF4A), que é amarelado.
      iconColor: "#46914D",
      accentColor: "#46914D",
      to: "/academia/admin/conteudo",
    },
    // {
    //   id: "talentos",
    //   label: "Talentos",
    //   icon: Asterisk,
    //   iconColor: "#D99B38",
    //   accentColor: "#D99B38",
    //   to: "/talentos",
    // },
    // Onde os checkouts são criados. Ícone diferente de propósito: não é um
    // produto como os outros, é a ferramenta que vende todos eles.
    {
      id: "eventos",
      label: "Eventos",
      icon: Ticket,
      iconColor: "#A855F7",
      accentColor: "#A855F7",
      to: "/eventos",
    },
  ];

  return (
    <header
      className="flex h-14 w-full items-center gap-1 border-b border-[#1C1C1C] px-3"
      style={{ background: "var(--brl-rail-bg)" }}
    >
      {/* Wordmark BRL LABS */}
      <Link
        to={logoTo}
        aria-label="BRL Labs"
        className="mr-3 flex flex-shrink-0 items-center text-[14px] font-bold uppercase tracking-[0.18em] text-[#FFD633] transition-opacity hover:opacity-80"
      >
        BRL Labs
      </Link>

      {/* Toggle sidebar */}
      {onToggleSidebar && (
        <button
          type="button"
          onClick={onToggleSidebar}
          className="mr-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md text-[#AAAAAA] transition-colors hover:bg-[#1C1C1C] hover:text-white"
          aria-label="Alternar menu lateral"
        >
          <PanelLeft className="h-4 w-4" />
        </button>
      )}

      {/* Mobile (< md): a lista inline de produtos não cabe — o produto ativo
          vira o gatilho de um dropdown com todos os destinos (Hub incluso). */}
      <div className="flex min-w-0 flex-1 items-center md:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Trocar de produto"
              className="flex min-w-0 items-center gap-2 rounded-md bg-[#1C1C1C] px-2.5 py-2 text-[13px] font-medium text-white"
            >
              {(() => {
                const activeItem = items.find((i) => i.id === activeProduct) ?? items[0];
                const ActiveIcon = activeItem.icon;
                return (
                  <>
                    <ActiveIcon
                      className="h-4 w-4 flex-shrink-0"
                      style={{ color: activeItem.iconColor }}
                      strokeWidth={3}
                      strokeLinecap="square"
                    />
                    <span className="truncate">{activeItem.label}</span>
                  </>
                );
              })()}
              <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-[#AAAAAA]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="bottom" align="start" className="core-theme dark w-56">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => navigate(item.to)}
                  className={activeProduct === item.id ? "bg-muted" : undefined}
                >
                  <Icon
                    className="mr-2 h-4 w-4"
                    style={{ color: item.iconColor }}
                    strokeWidth={3}
                    strokeLinecap="square"
                  />
                  {item.label}
                  {unreadFor(item.id) && (
                    <span className="ml-auto h-2 w-2 rounded-full bg-red-500" aria-label="Novas mensagens de clientes" />
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Product nav (centrais, alinhados à esquerda) — só em md+ */}
      <nav className="hidden flex-1 items-center gap-1 md:flex">
        {items.map((item) => {
          const isActive = activeProduct === item.id;
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              to={item.to}
              aria-label={item.label}
              className={cn(
                "relative flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium transition-all",
                isActive
                  ? "bg-[#1C1C1C] text-white opacity-100"
                  : "text-[#AAAAAA] opacity-80 hover:bg-[#1C1C1C] hover:text-white hover:opacity-100",
              )}
            >
              <Icon
                className="h-4 w-4 flex-shrink-0"
                style={{ color: item.iconColor }}
                strokeWidth={3}
                strokeLinecap="square"
              />
              <span className="whitespace-nowrap">{item.label}</span>
              {/* BRL-348/349: ponto de mensagem de cliente não lida (Core + Vanguard) */}
              {unreadFor(item.id) && (
                <span
                  className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-[#141414]"
                  aria-label="Novas mensagens de clientes"
                />
              )}
              {isActive && (
                <span
                  className="absolute bottom-[-1px] left-2 right-2 h-[2px] rounded-t"
                  style={{ background: item.accentColor }}
                />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Avatar */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border-2 bg-[#1C1C1C] text-[11px] font-semibold transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#FFD633]/50"
            style={{ borderColor: "#FFD633", color: "#FFD633" }}
            aria-label="Menu do usuário"
          >
            {userInitials}
          </button>
        </DropdownMenuTrigger>
        {/* Portal no <body>, fora do .brl-chrome — tema escuro explícito p/ acompanhar a topbar BRL. */}
        <DropdownMenuContent side="bottom" align="end" className="core-theme dark w-60">
          <DropdownMenuLabel>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-foreground">
                {profile?.full_name || "Usuário"}
              </span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {user?.email}
              </span>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate(settingsPath)}>
            <Settings className="mr-2 h-4 w-4" />
            Configurações
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={handleLogout} className="text-red-500 focus:text-red-500">
            <LogOut className="mr-2 h-4 w-4" />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
