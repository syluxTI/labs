/**
 * BRL-349 — feed de notificações do CS (Vanguard).
 *
 * Central de acompanhamento do cliente: devolutiva liberada, Insight 360
 * concluído, reunião marcada, mensagem no chat, evidência de KR, NPS e riscos.
 * A UI é o componente compartilhado `NotificationsFeed`; este arquivo só
 * fornece a configuração (ícones, cores e filtros) e os dados do Vanguard.
 */
import {
  CheckCircle2,
  ClipboardCheck,
  CalendarCheck,
  MessageSquare,
  AlarmClock,
  FileCheck,
  MessageSquareHeart,
  AlertTriangle,
  CalendarClock,
} from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCsNotifications } from "@/hooks/useCsNotifications";
import {
  NotificationsFeed,
  type FeedFilter,
  type FeedTypeStyle,
} from "@/components/notifications/NotificationsFeed";

const STYLE: Record<string, FeedTypeStyle> = {
  devolutiva_aprovada: { icon: CheckCircle2, iconClass: "text-emerald-600 bg-emerald-500/10", accentClass: "bg-emerald-500" },
  insight360: { icon: ClipboardCheck, iconClass: "text-sky-600 bg-sky-500/10", accentClass: "bg-sky-500" },
  reuniao_marcada: { icon: CalendarCheck, iconClass: "text-violet-600 bg-violet-500/10", accentClass: "bg-violet-500" },
  nova_mensagem: { icon: MessageSquare, iconClass: "text-primary bg-primary/10", accentClass: "bg-primary" },
  cliente_parado: { icon: AlarmClock, iconClass: "text-amber-600 bg-amber-500/10", accentClass: "bg-amber-500" },
  kr_evidencia: { icon: FileCheck, iconClass: "text-blue-600 bg-blue-500/10", accentClass: "bg-blue-500" },
  nps: { icon: MessageSquareHeart, iconClass: "text-pink-600 bg-pink-500/10", accentClass: "bg-pink-500" },
  risco_churn: { icon: AlertTriangle, iconClass: "text-red-600 bg-red-500/10", accentClass: "bg-red-500" },
  kr_agendar: { icon: CalendarClock, iconClass: "text-amber-600 bg-amber-500/10", accentClass: "bg-amber-500" },
};

const FILTERS: FeedFilter[] = [
  { id: "all", label: "Todas", types: null },
  { id: "insight360", label: "Insight 360", types: ["insight360"] },
  { id: "devolutivas", label: "Devolutivas", types: ["devolutiva_aprovada"] },
  { id: "agendamentos", label: "Agendamentos", types: ["reuniao_marcada", "kr_agendar"] },
  { id: "mensagens", label: "Mensagens", types: ["nova_mensagem", "cliente_parado"] },
  { id: "evidencias", label: "Evidências", types: ["kr_evidencia"] },
  { id: "nps", label: "NPS", types: ["nps"] },
  { id: "riscos", label: "Riscos", types: ["risco_churn"] },
];

export default function ConsultorNotificacoes() {
  const { isCS, isConsultant, isAdmin } = useAuthContext();
  const { items, isLoading, lastSeen, markSeen, dismiss } = useCsNotifications();

  return (
    <NotificationsFeed
      items={items}
      isLoading={isLoading}
      lastSeen={lastSeen}
      markSeen={markSeen}
      dismiss={dismiss}
      filters={FILTERS}
      styleFor={STYLE}
      enabled={isCS || isConsultant || isAdmin}
      deniedText="As notificações de acompanhamento são exclusivas da equipe interna."
    />
  );
}
