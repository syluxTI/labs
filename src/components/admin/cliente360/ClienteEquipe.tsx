import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Users,
  Crown,
  UserCheck,
  Headphones,
  Briefcase,
  ArrowRightLeft,
  UserPlus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { CompanyTeamMember } from "@/hooks/useCompanyDetails";
import { AtribuirEquipeModal } from "./AtribuirEquipeModal";

interface ClienteEquipeProps {
  team: CompanyTeamMember[];
  companyId?: string;
  companyName?: string;
  readOnly?: boolean;
  /**
   * Restringe a edição a estes papéis (ex.: o consultor só troca o slot de
   * Consultor). Ausente = todos os papéis editáveis, respeitando `readOnly`.
   */
  editableRoles?: readonly string[];
}

const ROLE_ICONS: Record<string, React.ElementType> = {
  consultant: Briefcase,
  cs: Headphones,
  commercial: UserCheck,
  support: Users,
};

const ROLE_LABELS: Record<string, string> = {
  consultant: "Consultor",
  cs: "Customer Success",
  commercial: "Comercial",
  support: "Suporte",
};

const ROLE_COLORS: Record<string, string> = {
  consultant: "bg-[#93000E]/20 text-[#93000E]",
  cs: "bg-[#686868]/20 text-muted-foreground",
  commercial: "bg-[#686868]/20 text-muted-foreground",
  support: "bg-purple-500/20 text-purple-500",
};

// Slots fixos no Vanguard: sempre renderiza Consultor e CS, mesmo vazios,
// pra quem edita (admin, CS e consultor) conseguir vincular do zero. Outras roles
// (commercial/support) aparecem só se já tiverem membro.
const CANONICAL_ROLES = ["consultant", "cs"] as const;

export function ClienteEquipe({ team, companyId, companyName, readOnly, editableRoles }: ClienteEquipeProps) {
  const [swapRole, setSwapRole] = useState<string | null>(null);
  const [swapCurrentUserId, setSwapCurrentUserId] = useState<string | undefined>();

  const groupedTeam = team.reduce((acc, member) => {
    if (!acc[member.role]) acc[member.role] = [];
    acc[member.role].push(member);
    return acc;
  }, {} as Record<string, CompanyTeamMember[]>);

  const extraRoles = Object.keys(groupedTeam).filter(
    (r) => !CANONICAL_ROLES.includes(r as typeof CANONICAL_ROLES[number])
  );
  const rolesToRender: string[] = [...CANONICAL_ROLES, ...extraRoles];

  const openModal = (role: string, currentUserId?: string) => {
    setSwapRole(role);
    setSwapCurrentUserId(currentUserId);
  };

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Users className="w-4 h-4" />
            Equipe Responsável
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {rolesToRender.map((role) => {
            const members = groupedTeam[role] ?? [];
            const Icon = ROLE_ICONS[role] || Users;
            const colorClass = ROLE_COLORS[role] || ROLE_COLORS.support;
            const label = ROLE_LABELS[role] || role;
            const canEdit =
              !readOnly && !!companyId && (!editableRoles || editableRoles.includes(role));

            return (
              <div key={role} className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className={cn("w-6 h-6 rounded flex items-center justify-center", colorClass)}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-sm font-medium">{label}</span>
                </div>
                <div className="pl-8 space-y-2">
                  {members.length === 0 ? (
                    <div className="flex items-center justify-between gap-3 p-2 rounded-lg border border-dashed border-border/60">
                      <p className="text-xs text-muted-foreground">
                        Nenhum {label.toLowerCase()} vinculado
                      </p>
                      {canEdit && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1.5 text-xs"
                          onClick={() => openModal(role, undefined)}
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Atribuir
                        </Button>
                      )}
                    </div>
                  ) : (
                    members.map((member) => (
                      <div
                        key={member.id}
                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors"
                      >
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={member.profile?.avatar_url || undefined} />
                          <AvatarFallback className="text-xs">
                            {(member.profile?.full_name || member.profile?.email || 'U').substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">
                            {member.profile?.full_name || member.profile?.email || 'Usuário'}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {member.profile?.email}
                          </p>
                        </div>
                        {member.is_primary && (
                          <Badge variant="outline" className="text-[10px] gap-1">
                            <Crown className="w-2.5 h-2.5" />
                            Principal
                          </Badge>
                        )}
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title="Alterar responsável"
                            onClick={() => openModal(role, member.user_id)}
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {companyId && swapRole && (
        <AtribuirEquipeModal
          open={!!swapRole}
          onOpenChange={(open) => { if (!open) setSwapRole(null); }}
          companyId={companyId}
          companyName={companyName || "Empresa"}
          swapRole={swapRole}
          currentUserId={swapCurrentUserId}
        />
      )}
    </>
  );
}
