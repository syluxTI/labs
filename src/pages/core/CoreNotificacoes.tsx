/**
 * BRL-349 — feed de notificações da equipe interna no CORE.
 *
 * Mesma UI do Vanguard (`NotificationsFeed`), mas com os eventos do CORE
 * (reunião agendada pelo cliente, documento enviado) e as cores do CORE —
 * que vêm automaticamente do tema `.core-theme` (Pineapple Yellow) via os
 * tokens `--primary`. O CORE é sempre escuro: os ícones por tipo usam os
 * tons claros (`-300`) para ficar legíveis sobre o fundo tingido.
 */
import { CalendarCheck, FileText } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCoreNotifications } from "@/hooks/core/useCoreNotifications";
import {
  NotificationsFeed,
  type FeedFilter,
  type FeedTypeStyle,
} from "@/components/notifications/NotificationsFeed";

const STYLE: Record<string, FeedTypeStyle> = {
  reuniao_agendada: {
    icon: CalendarCheck,
    iconClass: "text-violet-300 bg-violet-500/10",
    accentClass: "bg-violet-500",
  },
  documento_enviado: {
    icon: FileText,
    iconClass: "text-blue-300 bg-blue-500/10",
    accentClass: "bg-blue-500",
  },
};

const FILTERS: FeedFilter[] = [
  { id: "all", label: "Todas", types: null },
  { id: "reunioes", label: "Reuniões", types: ["reuniao_agendada"] },
  { id: "documentos", label: "Documentos", types: ["documento_enviado"] },
];

export default function CoreNotificacoes() {
  const { isStaff } = useAuthContext();
  const { items, isLoading, lastSeen, markSeen, dismiss } = useCoreNotifications();

  return (
    <NotificationsFeed
      items={items}
      isLoading={isLoading}
      lastSeen={lastSeen}
      markSeen={markSeen}
      dismiss={dismiss}
      filters={FILTERS}
      styleFor={STYLE}
      enabled={isStaff}
      subtitleEmpty="Acompanhe seus clientes do CORE em um só lugar."
      deniedText="As notificações de acompanhamento são exclusivas da equipe interna."
    />
  );
}
