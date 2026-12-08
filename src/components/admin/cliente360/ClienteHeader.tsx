import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Building2,
  Mail,
  Phone,
  MessageCircle,
  Globe,
  Calendar,
  AlertTriangle,
  RotateCcw,
  ExternalLink
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";

interface ClienteHeaderProps {
  company: {
    id: string;
    name: string;
    trading_name: string | null;
    logo_url: string | null;
    journey_status: string;
    health_score: number | null;
    created_at: string;
    website: string | null;
    is_active?: boolean;
  };
  primaryContact?: {
    name: string;
    email: string | null;
    phone: string | null;
  };
  whatsapp?: string | null;
  onRegisterChurn?: () => void;
  onReactivate?: () => void;
}

import {
  JOURNEY_STATUS_LABELS,
  JOURNEY_STATUS_COLORS,
} from "@/lib/journey-status";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

export function ClienteHeader({ company, primaryContact, whatsapp, onRegisterChurn, onReactivate }: ClienteHeaderProps) {
  const diasComoCliente = differenceInDays(new Date(), new Date(company.created_at));
  // Churn é sinalizado exclusivamente por journey_status === 'churned' (setado
  // pelo registerChurn quando o CS/admin clica). is_active === false NÃO é churn —
  // muitas empresas têm is_active false por outros motivos (cadastro cancelado etc.).
  const isChurned = company.journey_status === 'churned';
  const healthScore = company.health_score ?? 0;
  
  const getHealthScoreColor = (score: number) => {
    if (score >= 70) return "text-[#93000E] border-[#93000E]/30 bg-[#93000E]/10";
    if (score >= 50) return "text-muted-foreground border-[#686868]/30 bg-[#686868]/10";
    return "text-red-500 border-red-500/30 bg-red-500/10";
  };

  const needsAttention = healthScore < 50;

  return (
    <div className={cn(
      "rounded-xl border p-6",
      needsAttention 
        ? "border-red-500/30 bg-gradient-to-br from-red-950/20 to-background" 
        : "border-border bg-card"
    )}>
      <div className="flex items-start justify-between gap-6">
        {/* Left: Avatar + Info */}
        <div className="flex items-start gap-4">
          <Avatar className="h-16 w-16 rounded-xl">
            <AvatarImage src={company.logo_url || undefined} />
            <AvatarFallback className="rounded-xl bg-[#93000E]/10 text-[#93000E] text-xl">
              {company.name.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold">{company.name}</h1>
              {needsAttention && (
                <Badge variant="destructive" className="gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Atenção
                </Badge>
              )}
            </div>

            {/* Journey Status Badge */}
            <div className="flex items-center gap-2">
              {isChurned ? (
                <Badge className="text-xs text-white bg-red-600 gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Churn
                </Badge>
              ) : (
                <Badge
                  className={cn(
                    "text-xs text-white",
                    JOURNEY_STATUS_COLORS[company.journey_status as keyof typeof JOURNEY_STATUS_COLORS] || "bg-gray-500"
                  )}
                >
                  {JOURNEY_STATUS_LABELS[company.journey_status as keyof typeof JOURNEY_STATUS_LABELS] || company.journey_status}
                </Badge>
              )}
            </div>

            {/* Contact Info */}
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              {primaryContact && (
                <>
                  <span className="flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" />
                    {primaryContact.name}
                  </span>
                  {primaryContact.email && (
                    <span className="flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" />
                      {primaryContact.email}
                    </span>
                  )}
                  {whatsapp && (
                    <a
                      href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 hover:text-[#93000E] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {formatBrPhoneDisplay(whatsapp)}
                    </a>
                  )}
                  {!whatsapp && primaryContact.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      {primaryContact.phone}
                    </span>
                  )}
                </>
              )}
            </div>

            {/* Meta Info */}
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                Cliente há {diasComoCliente} dias
              </span>
              {company.website && (
                <a 
                  href={company.website} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 hover:text-[#93000E] transition-colors"
                >
                  <Globe className="w-3 h-3" />
                  Website
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
              {isChurned && onReactivate ? (
                <button
                  onClick={onReactivate}
                  className="flex items-center gap-1 text-emerald-500 hover:text-emerald-400 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reativar acesso
                </button>
              ) : (
                !isChurned && onRegisterChurn && (
                  <button
                    onClick={onRegisterChurn}
                    className="flex items-center gap-1 text-red-500 hover:text-red-400 transition-colors"
                  >
                    <AlertTriangle className="w-3 h-3" />
                    Registrar Churn
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        {/* Right: Health Score */}
        <div className={cn(
          "flex flex-col items-center justify-center w-24 h-24 rounded-xl border-2",
          getHealthScoreColor(healthScore)
        )}>
          <span className="text-3xl font-bold">{healthScore}</span>
          <span className="text-[10px] uppercase tracking-wider opacity-80">Health Score</span>
        </div>
      </div>
    </div>
  );
}
