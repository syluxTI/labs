import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { BadgeCheck, Users, UserPlus, Grid3X3 } from "lucide-react";
import type { InstagramAnalysisResult } from "@/integrations/supabase/maestro-types";

interface ProfileHeaderProps {
  perfil: InstagramAnalysisResult["perfil"];
  username: string;
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("pt-BR");
}

export function ProfileHeader({ perfil, username }: ProfileHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 p-6 rounded-xl border bg-card">
      <Avatar className="w-20 h-20 ring-2 ring-primary/20">
        <AvatarImage src={perfil.foto_perfil} alt={username} />
        <AvatarFallback className="text-2xl font-bold">
          {(perfil.nome || username).charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 text-center sm:text-left space-y-2">
        <div className="flex items-center justify-center sm:justify-start gap-2">
          <h2 className="text-xl font-bold">@{username}</h2>
          {perfil.verificado && (
            <BadgeCheck className="w-5 h-5 text-blue-500" />
          )}
        </div>
        {perfil.nome && perfil.nome !== username && (
          <p className="text-sm text-muted-foreground">{perfil.nome}</p>
        )}
        {perfil.biografia && (
          <p className="text-sm text-muted-foreground max-w-md">{perfil.biografia}</p>
        )}
      </div>

      <div className="flex gap-6 text-center">
        <div className="flex flex-col items-center">
          <Users className="w-4 h-4 text-muted-foreground mb-1" />
          <span className="text-lg font-bold">{formatNumber(perfil.seguidores)}</span>
          <span className="text-xs text-muted-foreground">Seguidores</span>
        </div>
        <div className="flex flex-col items-center">
          <UserPlus className="w-4 h-4 text-muted-foreground mb-1" />
          <span className="text-lg font-bold">{formatNumber(perfil.seguindo)}</span>
          <span className="text-xs text-muted-foreground">Seguindo</span>
        </div>
        <div className="flex flex-col items-center">
          <Grid3X3 className="w-4 h-4 text-muted-foreground mb-1" />
          <span className="text-lg font-bold">{formatNumber(perfil.publicacoes)}</span>
          <span className="text-xs text-muted-foreground">Posts</span>
        </div>
      </div>
    </div>
  );
}
