import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  BadgeCheck,
  Heart,
  Instagram,
  MessageCircle,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { InstagramFeedback, ScrapedProfileData } from '@/hooks/maestro/useInstagramAnalysis';

const SUPABASE_URL = 'https://blrufsaciiefiujeeifn.supabase.co';

function proxyImg(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return `${SUPABASE_URL}/functions/v1/maestro-image-proxy?url=${encodeURIComponent(url)}`;
}

function formatNumber(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('pt-BR');
}

const PRIORITY_TONE: Record<'alta' | 'media' | 'baixa', string> = {
  alta: 'border-destructive/30 bg-destructive/5 text-destructive',
  media: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  baixa: 'border-border bg-muted/40 text-muted-foreground',
};

/**
 * Compact Instagram analysis summary rendered inside the ZMOT activity result.
 * Shows: profile pic + handle/name, key engagement stats, AI overall score (if
 * available), and the top 3 priority actions from the feedback.
 */
export function InstagramSummary({
  data,
  feedback,
}: {
  data: ScrapedProfileData;
  feedback: InstagramFeedback | null;
}) {
  const { profile, metrics } = data;
  const topActions = (feedback?.acoes_prioritarias ?? []).slice(0, 3);

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Avatar className="w-12 h-12 ring-2 ring-primary/20">
          <AvatarImage src={proxyImg(profile.profilePicUrl)} alt={profile.username} />
          <AvatarFallback className="text-sm font-bold bg-secondary text-secondary-foreground">
            {(profile.fullName || profile.username).charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <a
              href={`https://instagram.com/${profile.username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-sm hover:text-primary transition-colors truncate"
            >
              @{profile.username}
            </a>
            {profile.isVerified && <BadgeCheck className="w-3.5 h-3.5 text-primary shrink-0" />}
          </div>
          {profile.fullName && (
            <p className="text-xs text-muted-foreground truncate">{profile.fullName}</p>
          )}
        </div>
        {feedback && (
          <div className="text-right shrink-0">
            <p className="text-2xl font-black leading-none text-primary">{feedback.pontuacao_geral}</p>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              de 100
            </p>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat icon={<Users className="w-3.5 h-3.5" />} label="Seguidores" value={formatNumber(profile.followers)} />
        <Stat icon={<Heart className="w-3.5 h-3.5" />} label="Média de curtidas" value={formatNumber(metrics.avgLikes)} />
        <Stat icon={<MessageCircle className="w-3.5 h-3.5" />} label="Média de comentários" value={formatNumber(metrics.avgComments)} />
        <Stat icon={<TrendingUp className="w-3.5 h-3.5" />} label="Engajamento" value={metrics.engagementRate != null ? `${metrics.engagementRate.toFixed(2)}%` : '—'} />
      </div>

      {/* Top actions */}
      {topActions.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <Target className="w-3 h-3" />
            Próximas ações
          </p>
          <ul className="space-y-2">
            {topActions.map((action, i) => (
              <li
                key={i}
                className="rounded-md border border-border bg-background px-3 py-2 space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{action.titulo}</p>
                  <Badge
                    variant="outline"
                    className={`text-[10px] uppercase tracking-widest font-bold shrink-0 ${PRIORITY_TONE[action.prioridade]}`}
                  >
                    {action.prioridade}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{action.descricao}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!feedback && (
        <p className="text-xs text-muted-foreground italic flex items-center gap-1.5">
          <Instagram className="w-3.5 h-3.5" />
          Análise detalhada com IA será adicionada em breve.
        </p>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-background px-2.5 py-2">
      <div className="flex items-center gap-1 text-muted-foreground mb-0.5">
        {icon}
        <p className="text-[10px] font-semibold uppercase tracking-widest truncate">{label}</p>
      </div>
      <p className="text-base font-bold text-foreground leading-tight">{value}</p>
    </div>
  );
}
