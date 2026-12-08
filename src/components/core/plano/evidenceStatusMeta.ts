import type { ElementType } from "react";
import { AlertTriangle, Clock, FileText, ShieldCheck } from "lucide-react";
import type { EvidenceStatus } from "@/hooks/core/usePlanProgress";

// Aparência do badge de estado da prova (ciclo de revisão) — usada pelo
// quadro do staff e pelos diálogos de prova (`ProvaDaTarefa`). Fica fora do
// arquivo dos componentes para o fast refresh continuar valendo nele.
export const EVIDENCE_STATUS_META: Record<
  EvidenceStatus,
  { label: string; badge: string; Icon: ElementType }
> = {
  draft: {
    label: "Rascunho",
    badge: "border-muted-foreground/40 text-muted-foreground bg-muted/40",
    Icon: FileText,
  },
  submitted: {
    label: "Em avaliação",
    badge: "border-amber-500/40 text-amber-400 bg-amber-500/10",
    Icon: Clock,
  },
  approved: {
    label: "Aprovada",
    badge: "border-emerald-500/40 text-emerald-400 bg-emerald-500/10",
    Icon: ShieldCheck,
  },
  rejected: {
    label: "Rejeitada",
    badge: "border-red-500/40 text-red-400 bg-red-500/10",
    Icon: AlertTriangle,
  },
};
