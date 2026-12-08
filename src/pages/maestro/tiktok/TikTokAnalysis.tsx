import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import {
  useRunTikTokAnalysis,
  useTikTokHistory,
  useTikTokAnalysisById,
  useGenerateTikTokFeedback,
} from "@/hooks/maestro/useTikTokAnalysis";
import type { ScrapedTikTokData, TikTokFeedback } from "@/hooks/maestro/useTikTokAnalysis";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import {
  useAttendeeProfile,
  useUpdateAttendeeProfile,
  type AttendeeProfileRow,
} from "@/hooks/maestro/useAttendeeProfile";
import { ActionCard } from "@/components/maestro/instagram/ActionCard";
import { AnalysisHistoryList } from "@/components/maestro/tiktok/AnalysisHistoryList";
import {
  Music2, Search, Loader2, Heart, Hash, CalendarDays, ArrowLeft, MessageCircle,
  TrendingUp, Play, Share2, Bookmark, BadgeCheck, Users, UserPlus, Video,
  ExternalLink, Sparkles, FileText, Target, CheckCircle2, AlertCircle,
  ThumbsUp, BarChart3, Eye, Clock, Disc3, Pin,
} from "lucide-react";
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";

const BRAND = { primary: "#FF0050", secondary: "#00F2EA", dark: "#000000" };
const PIE_COLORS = [BRAND.primary, BRAND.secondary, "#F97316", "#6B7280", "#10B981"];

const SUPABASE_URL = "https://blrufsaciiefiujeeifn.supabase.co";

function proxyImg(url: string | null): string | undefined {
  if (!url) return undefined;
  return `${SUPABASE_URL}/functions/v1/maestro-image-proxy?url=${encodeURIComponent(url)}`;
}

function formatNumber(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("pt-BR");
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function formatDuration(s: number): string {
  if (s <= 0) return "—";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r === 0 ? `${m}min` : `${m}m${r}s`;
}

// ─── Main Page ─────────────────────────────────────────────────────
export default function TikTokAnalysis() {
  const [username, setUsername] = useState("");
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);
  const { toast } = useToast();

  const runAnalysis = useRunTikTokAnalysis();
  const { data: history = [], isLoading: historyLoading } = useTikTokHistory();
  const { data: selectedAnalysis } = useTikTokAnalysisById(selectedAnalysisId);

  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const { data: profile, isLoading: profileLoading } = useAttendeeProfile();

  const activeData: ScrapedTikTokData | null =
    runAnalysis.data?.data || selectedAnalysis?.scraped_data?.extracted || null;
  const activeUsername =
    runAnalysis.data?.username || selectedAnalysis?.tiktok_username || null;
  const activeAnalysisId =
    runAnalysis.data?.analysis_id || selectedAnalysisId || null;
  const activeFeedback: TikTokFeedback | null =
    selectedAnalysis?.analysis_result || null;

  const runForHandle = async (raw: string) => {
    const clean = raw.replace(/^@/, "").trim();
    if (!clean) { toast({ title: "Digite um username", variant: "destructive" }); return; }
    setSelectedAnalysisId(null);
    runAnalysis.reset();
    try {
      await runAnalysis.mutateAsync(clean);
      toast({ title: "Dados coletados!", description: `@${clean} foi analisado com sucesso.` });
    } catch (err) {
      toast({ title: "Erro na coleta", description: err instanceof Error ? err.message : "Erro desconhecido", variant: "destructive" });
    }
  };

  const handleAnalyze = () => runForHandle(username);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <div className="flex items-center gap-3">
        {activeData && (
          <Button variant="ghost" size="icon" onClick={() => { setSelectedAnalysisId(null); runAnalysis.reset(); }}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
        )}
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Music2 className="w-6 h-6" />
            Análise de TikTok
          </h2>
          <p className="text-sm text-muted-foreground">
            Analise qualquer perfil público e veja métricas detalhadas dos vídeos
          </p>
        </div>
      </div>

      {!activeData && (
        roleLoading || profileLoading ? (
          <Card className="border-primary/20">
            <CardContent className="p-6 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        ) : isMaestroAdmin && !profile?.tiktok_enterprise && !profile?.tiktok_personal ? (
          <Card className="border-primary/20">
            <CardContent className="p-6">
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">@</span>
                  <Input
                    placeholder="usuario.tiktok"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                    className="pl-8 h-11"
                    disabled={runAnalysis.isPending}
                  />
                </div>
                <Button onClick={handleAnalyze} disabled={runAnalysis.isPending} className="h-11 px-6">
                  {runAnalysis.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Coletando...</>
                  ) : (
                    <><Search className="w-4 h-4 mr-2" />Analisar</>
                  )}
                </Button>
              </div>
              {runAnalysis.isPending && (
                <p className="text-xs text-muted-foreground mt-3 animate-pulse">
                  Coletando dados do perfil... Isso pode levar até 90 segundos.
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <StudentTikTokPicker
            profile={profile ?? null}
            onAnalyze={runForHandle}
            isPending={runAnalysis.isPending}
          />
        )
      )}

      {!activeData && !runAnalysis.isPending && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Análises anteriores</CardTitle>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            ) : (
              <AnalysisHistoryList analyses={history} onSelect={(id) => { runAnalysis.reset(); setSelectedAnalysisId(id); }} selectedId={selectedAnalysisId} />
            )}
          </CardContent>
        </Card>
      )}

      {activeData && activeUsername && (
        <ProfileResults data={activeData} username={activeUsername} analysisId={activeAnalysisId} feedback={activeFeedback} />
      )}
    </div>
  );
}

// ─── Profile Hero ──────────────────────────────────────────────────
function ProfileHero({ profile, username }: { profile: ScrapedTikTokData["profile"]; username: string }) {
  return (
    <Card className="overflow-hidden border-0 shadow-lg">
      <div className="h-2" style={{ background: `linear-gradient(90deg, ${BRAND.primary} 0%, ${BRAND.secondary} 100%)` }} />
      <CardContent className="p-6">
        <div className="flex flex-col sm:flex-row gap-6">
          <Avatar className="w-24 h-24 ring-4 ring-primary/20 shadow-md self-center sm:self-start">
            <AvatarImage src={proxyImg(profile.profilePicUrl)} alt={username} />
            <AvatarFallback className="text-2xl font-bold bg-secondary text-secondary-foreground">
              {(profile.nickName || username).charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 space-y-3 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <h2 className="text-xl font-bold">{profile.nickName || username}</h2>
              {profile.isVerified && <BadgeCheck className="w-5 h-5 text-blue-500" />}
            </div>
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <span className="text-sm text-muted-foreground">@{username}</span>
              {profile.region && (
                <Badge variant="outline" className="text-[10px]">{profile.region}</Badge>
              )}
            </div>

            {profile.biography && (
              <p className="text-sm text-muted-foreground leading-relaxed max-w-lg whitespace-pre-line">
                {profile.biography}
              </p>
            )}
          </div>

          <a href={profile.profileUrl || `https://tiktok.com/@${username}`} target="_blank" rel="noopener noreferrer" className="self-start hidden sm:block">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <ExternalLink className="w-3.5 h-3.5" /> Ver perfil
            </Button>
          </a>
        </div>

        <div className="grid grid-cols-4 gap-4 mt-6 pt-5 border-t">
          {[
            { icon: <Users className="w-4 h-4 text-primary" />, value: profile.followers, label: "Seguidores" },
            { icon: <UserPlus className="w-4 h-4 text-primary" />, value: profile.following, label: "Seguindo" },
            { icon: <Heart className="w-4 h-4 text-primary" />, value: profile.hearts, label: "Curtidas totais" },
            { icon: <Video className="w-4 h-4 text-primary" />, value: profile.videoCount, label: "Vídeos" },
          ].map((s) => (
            <div key={s.label} className="text-center">
              <div className="flex justify-center mb-1">{s.icon}</div>
              <p className="text-2xl font-bold">{formatNumber(s.value)}</p>
              <p className="text-[11px] text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Video Card ────────────────────────────────────────────────────
function VideoCard({ video }: { video: ScrapedTikTokData["videos"][0] }) {
  return (
    <a
      href={video.webVideoUrl || "#"}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block aspect-[9/16] rounded-lg overflow-hidden bg-secondary/10"
    >
      {video.coverUrl ? (
        <img src={proxyImg(video.coverUrl)} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" />
      ) : (
        <div className="w-full h-full flex items-center justify-center"><Video className="w-8 h-8 text-muted-foreground/30" /></div>
      )}

      <div className="absolute top-1.5 left-1.5 right-1.5 flex justify-between gap-1">
        <div className="flex gap-1">
          {video.isPinned && (
            <span className="bg-secondary/80 text-white backdrop-blur-sm rounded px-1.5 py-0.5 text-[10px] flex items-center gap-0.5">
              <Pin className="w-2.5 h-2.5" />
            </span>
          )}
          {video.isAd && (
            <span className="bg-orange-500/80 text-white backdrop-blur-sm rounded px-1.5 py-0.5 text-[10px]">Ad</span>
          )}
        </div>
        <span className="bg-black/60 text-white backdrop-blur-sm rounded px-1.5 py-0.5 text-[10px] flex items-center gap-0.5">
          <Clock className="w-2.5 h-2.5" /> {formatDuration(video.duration)}
        </span>
      </div>

      <div className="absolute bottom-1.5 left-1.5 right-1.5 flex justify-between items-end">
        <span className="flex items-center gap-1 text-white bg-black/60 backdrop-blur-sm rounded px-1.5 py-0.5 text-[10px] font-medium">
          <Play className="w-2.5 h-2.5 fill-white" /> {formatNumber(video.plays)}
        </span>
      </div>

      <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center gap-2 p-2">
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-white text-xs">
          <span className="flex items-center gap-1"><Heart className="w-3 h-3 fill-white" /> {formatNumber(video.likes)}</span>
          <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3 fill-white" /> {formatNumber(video.comments)}</span>
          <span className="flex items-center gap-1"><Share2 className="w-3 h-3" /> {formatNumber(video.shares)}</span>
          <span className="flex items-center gap-1"><Bookmark className="w-3 h-3 fill-white" /> {formatNumber(video.saves)}</span>
        </div>
        {video.createTime && <span className="text-white/60 text-[10px]">{formatDate(video.createTime)}</span>}
      </div>
    </a>
  );
}

// ─── Metric Card ───────────────────────────────────────────────────
function MetricCard({ icon, value, label, accent }: { icon: React.ReactNode; value: string; label: string; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="p-4 flex flex-col items-center text-center gap-1">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-1 ${accent ? "bg-primary/10" : "bg-muted"}`}>{icon}</div>
        <p className="text-xl font-bold">{value}</p>
        <p className="text-[11px] text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}

function SectionCard({ title, icon, badge, children }: { title: string; icon: React.ReactNode; badge?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">{icon}{title}</CardTitle>
          {badge}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

// ─── Profile Results ───────────────────────────────────────────────
function ProfileResults({ data, username, analysisId, feedback: initialFeedback }: {
  data: ScrapedTikTokData; username: string; analysisId: string | null; feedback: TikTokFeedback | null;
}) {
  const { profile, metrics, hashtags, music, dayDistribution, hourDistribution, durationDistribution, videos } = data;
  const generateFeedback = useGenerateTikTokFeedback();
  const { toast } = useToast();

  const feedback: TikTokFeedback | null = generateFeedback.data?.feedback || initialFeedback;

  const handleGenerateFeedback = async () => {
    if (!analysisId) return;
    try {
      await generateFeedback.mutateAsync(analysisId);
      toast({ title: "Insights gerados!" });
    } catch (err) {
      toast({ title: "Erro ao gerar insights", description: err instanceof Error ? err.message : "Erro desconhecido", variant: "destructive" });
    }
  };

  const dayData = Object.entries(dayDistribution)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => {
      const order = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
      return order.indexOf(a.name) - order.indexOf(b.name);
    });
  const hourData = Object.entries(hourDistribution).map(([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name));
  const durationData = Object.entries(durationDistribution).map(([name, value]) => ({ name, value }));
  const sortedVideos = [...videos].sort((a, b) => b.plays - a.plays);

  return (
    <div className="space-y-5">
      <ProfileHero profile={profile} username={username} />

      {/* Metrics row 1 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard icon={<TrendingUp className="w-4 h-4 text-primary" />} value={`${metrics.engagementRate}%`} label="Engajamento (views)" accent />
        <MetricCard icon={<Play className="w-4 h-4 text-primary" />} value={formatNumber(metrics.avgPlays)} label="Plays/vídeo" />
        <MetricCard icon={<Heart className="w-4 h-4 text-primary" />} value={formatNumber(metrics.avgLikes)} label="Curtidas/vídeo" />
        <MetricCard icon={<Share2 className="w-4 h-4 text-primary" />} value={formatNumber(metrics.avgShares)} label="Shares/vídeo" />
      </div>

      {/* Metrics row 2 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard icon={<MessageCircle className="w-4 h-4 text-primary" />} value={formatNumber(metrics.avgComments)} label="Comentários/vídeo" />
        <MetricCard icon={<Bookmark className="w-4 h-4 text-primary" />} value={formatNumber(metrics.avgSaves)} label="Saves/vídeo" />
        <MetricCard icon={<Clock className="w-4 h-4 text-primary" />} value={formatDuration(metrics.avgDurationSec)} label="Duração média" />
        <MetricCard
          icon={<CalendarDays className="w-4 h-4 text-primary" />}
          value={metrics.postingFrequency.replace("x por semana", "x/sem")}
          label={metrics.postingPattern === "burst" ? "Rajadas" : metrics.postingPattern === "irregular" ? "Irregular" : "Frequência"}
          accent={metrics.postingPattern === "burst"}
        />
      </div>

      {metrics.patternDetail && (
        <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs ${
          metrics.postingPattern === "burst" ? "bg-orange-500/10 text-orange-700 dark:text-orange-400" :
          metrics.postingPattern === "irregular" ? "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400" :
          "bg-green-500/10 text-green-700 dark:text-green-400"
        }`}>
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>{metrics.patternDetail}</span>
        </div>
      )}

      {/* Videos grid */}
      {videos.length > 0 && (
        <SectionCard title={`Vídeos (${videos.length})`} icon={<Video className="w-4 h-4 text-primary" />}
          badge={<span className="text-xs text-muted-foreground">Por views</span>}>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-1.5">
            {sortedVideos.map((v) => <VideoCard key={v.id} video={v} />)}
          </div>
        </SectionCard>
      )}

      {/* Duration + Hashtags */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <SectionCard title="Duração dos Vídeos" icon={<Clock className="w-4 h-4 text-primary" />}>
          <div className="space-y-3">
            {Object.entries(durationDistribution).map(([range, count]) => {
              const total = videos.length || 1;
              const pct = Math.round((count / total) * 100);
              return (
                <div key={range} className="flex items-center gap-3">
                  <div className="w-20 text-sm">{range}</div>
                  <Progress value={pct} className="flex-1 h-2.5" />
                  <span className="text-xs font-medium w-14 text-right text-muted-foreground">{count} ({pct}%)</span>
                </div>
              );
            })}
          </div>
          {durationData.length > 0 && (
            <div className="h-44 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={durationData} cx="50%" cy="50%" outerRadius={70} innerRadius={35} dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                    {durationData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard title={`Hashtags (${hashtags.length})`} icon={<Hash className="w-4 h-4 text-primary" />}>
          {hashtags.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {hashtags.map(({ tag, count }) => (
                <Badge key={tag} variant="secondary" className="text-xs py-1.5 px-3 gap-1.5">
                  {tag}
                  <span className="bg-primary/10 text-primary px-1.5 py-0.5 rounded-full text-[10px] font-bold">{count}x</span>
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">Nenhuma hashtag encontrada.</p>
          )}
        </SectionCard>
      </div>

      {/* Music + Calendar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <SectionCard title={`Sons / Músicas (${music.length})`} icon={<Disc3 className="w-4 h-4 text-primary" />}>
          {music.length > 0 ? (
            <ul className="space-y-2">
              {music.map((m) => (
                <li key={m.name} className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/40">
                  <Disc3 className="w-4 h-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{m.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {m.original ? <span className="text-primary font-semibold">Som original</span> : m.author || "—"}
                    </p>
                  </div>
                  <Badge variant="secondary" className="text-[10px]">{m.count}x</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">Nenhum som identificado.</p>
          )}
        </SectionCard>

        <SectionCard title="Calendário de Publicações" icon={<CalendarDays className="w-4 h-4 text-primary" />}>
          <div className="space-y-4">
            {dayData.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-2">Por dia da semana</p>
                <div className="h-32">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dayData}>
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis hide />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v} vídeos`, "Qtd"]} />
                      <Bar dataKey="value" fill={BRAND.primary} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
            {hourData.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-2">Por horário</p>
                <div className="h-32">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourData}>
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis hide />
                      <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v} vídeos`, "Qtd"]} />
                      <Bar dataKey="value" fill={BRAND.secondary} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </SectionCard>
      </div>

      {/* AI Feedback */}
      {analysisId && (
        <>
          {!feedback && !generateFeedback.isPending && (
            <Card className="border-2 border-dashed border-primary/30 bg-primary/[0.02]">
              <CardContent className="py-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
                  <Sparkles className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <h3 className="font-bold text-lg">Gerar Insights com Maestro</h3>
                  <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
                    Pontuação, recomendações de duração, sons e plano de ação personalizado
                  </p>
                </div>
                <Button onClick={handleGenerateFeedback} size="lg" className="gap-2 px-8">
                  <Sparkles className="w-4 h-4" />Gerar insights
                </Button>
              </CardContent>
            </Card>
          )}

          {generateFeedback.isPending && (
            <Card className="border-primary/20">
              <CardContent className="py-10 text-center space-y-3">
                <Loader2 className="w-8 h-8 mx-auto animate-spin text-primary" />
                <p className="text-sm font-medium">Gerando insights com Maestro...</p>
                <p className="text-xs text-muted-foreground">Isso pode levar alguns segundos</p>
              </CardContent>
            </Card>
          )}

          {feedback && (
            <FeedbackDisplay feedback={feedback} onRegenerate={handleGenerateFeedback} isRegenerating={generateFeedback.isPending} />
          )}
        </>
      )}
    </div>
  );
}

// ─── Deep parse helper ─────────────────────────────────────────────
function deepParse(obj: any): any {
  if (typeof obj === "string") { try { const p = JSON.parse(obj); return typeof p === "object" ? deepParse(p) : p; } catch { return obj; } }
  if (Array.isArray(obj)) return obj.map(deepParse);
  if (obj && typeof obj === "object") { const r: any = {}; for (const [k, v] of Object.entries(obj)) r[k] = deepParse(v); return r; }
  return obj;
}

function ScoreRing({ score, size = 120 }: { score: number; size?: number }) {
  const radius = (size - 16) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = (score / 100) * circumference;
  const color = score >= 80 ? "#10B981" : score >= 60 ? "#F59E0B" : score >= 40 ? "#F97316" : "#EF4444";

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg className="w-full h-full -rotate-90" viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth="8" className="stroke-muted/30" />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={circumference - progress} stroke={color}
          className="transition-all duration-1000 ease-out" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold" style={{ color }}>{score}</span>
        <span className="text-[10px] text-muted-foreground">/100</span>
      </div>
    </div>
  );
}

function BulletList({ items, icon, color }: { items: string[]; icon: React.ReactNode; color: string }) {
  return (
    <ul className="space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2 text-[13px] text-muted-foreground">
          <span className={`mt-0.5 shrink-0 ${color}`}>{icon}</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function FeedbackDisplay({ feedback, onRegenerate, isRegenerating }: {
  feedback: TikTokFeedback;
  onRegenerate: () => void;
  isRegenerating: boolean;
}) {
  const f = deepParse(feedback) as TikTokFeedback;

  if (!f || typeof f.bio === "string" || typeof f.conteudo === "string") {
    return (
      <Card className="border-primary/20">
        <CardContent className="p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 mx-auto text-primary" />
          <p className="text-sm font-medium">Formato inválido</p>
          <Button onClick={onRegenerate} variant="outline" size="sm" className="gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Gerar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  const cats = f.pontuacao_categorias || { bio: 0, conteudo: 0, engajamento: 0, hashtags_e_sons: 0 };
  const scoreColor = (s: number) => s >= 8 ? "text-green-500" : s >= 6 ? "text-yellow-500" : s >= 4 ? "text-orange-500" : "text-red-500";

  return (
    <div className="space-y-4">
      {/* Score Overview */}
      <Card className="overflow-hidden border-0 shadow-lg">
        <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${BRAND.primary} 0%, ${BRAND.secondary} 100%)` }} />
        <CardContent className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <h3 className="font-bold">Insights do Maestro</h3>
            </div>
            <Button onClick={onRegenerate} disabled={isRegenerating} variant="ghost" size="sm" className="gap-1.5 text-xs text-muted-foreground">
              {isRegenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Regenerar
            </Button>
          </div>

          <div className="flex items-center gap-6">
            <ScoreRing score={f.pontuacao_geral} size={100} />
            <div className="flex-1 grid grid-cols-4 gap-2">
              {[
                { label: "Bio", score: cats.bio, icon: <FileText className="w-3 h-3" /> },
                { label: "Conteúdo", score: cats.conteudo, icon: <Video className="w-3 h-3" /> },
                { label: "Engajamento", score: cats.engajamento, icon: <Heart className="w-3 h-3" /> },
                { label: "Hashtags + Sons", score: cats.hashtags_e_sons, icon: <Hash className="w-3 h-3" /> },
              ].map((c) => (
                <div key={c.label} className="text-center rounded-lg border p-2.5">
                  <div className="flex justify-center text-primary mb-1">{c.icon}</div>
                  <p className={`text-lg font-bold ${scoreColor(c.score)}`}>{c.score}</p>
                  <p className="text-[10px] text-muted-foreground">{c.label}</p>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bio + Engagement */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-primary" /> Biografia
              </CardTitle>
              <span className={`text-xs font-bold ${scoreColor(cats.bio)}`}>{cats.bio}/10</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground bg-muted/50 rounded p-2">{f.bio?.analise}</p>
            <div>
              <p className="text-[10px] font-semibold text-green-600 uppercase tracking-wider mb-1.5">Pontos fortes</p>
              <BulletList items={f.bio?.pontos_fortes || []} icon={<CheckCircle2 className="w-3 h-3" />} color="text-green-500" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-1.5">Melhorar</p>
              <BulletList items={f.bio?.melhorias || []} icon={<AlertCircle className="w-3 h-3" />} color="text-primary" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-primary" /> Engajamento
              </CardTitle>
              <Badge className={`text-[10px] capitalize ${
                f.engajamento?.classificacao === "excelente" || f.engajamento?.classificacao === "acima_da_media" ? "bg-green-500" :
                f.engajamento?.classificacao === "na_media" ? "bg-yellow-500" : "bg-primary"
              }`}>
                {(f.engajamento?.classificacao || "").replace(/_/g, " ")}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground bg-muted/50 rounded p-2 flex items-start gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {f.engajamento?.benchmark}
            </p>
            <div>
              <p className="text-[10px] font-semibold text-green-600 uppercase tracking-wider mb-1.5">Positivo</p>
              <BulletList items={f.engajamento?.fatores_positivos || []} icon={<ThumbsUp className="w-3 h-3" />} color="text-green-500" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-1.5">Melhorar</p>
              <BulletList items={f.engajamento?.como_melhorar || []} icon={<Target className="w-3 h-3" />} color="text-primary" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Content Strategy */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 text-primary" /> Conteúdo
            </CardTitle>
            <span className={`text-xs font-bold ${scoreColor(cats.conteudo)}`}>{cats.conteudo}/10</span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground bg-muted/50 rounded p-2">{f.conteudo?.analise}</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            <div className="rounded-lg bg-muted/50 p-2.5">
              <p className="text-[10px] text-muted-foreground">Duração ideal</p>
              <p className="text-xs font-bold mt-0.5 text-primary">{f.conteudo?.duracao_recomendada}</p>
              <p className="text-[10px] text-muted-foreground mt-1">{f.conteudo?.duracao_avaliacao}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-2.5">
              <p className="text-[10px] text-muted-foreground">Frequência</p>
              <p className="text-xs font-bold mt-0.5 text-primary">{f.conteudo?.frequencia_recomendada}</p>
              <p className="text-[10px] text-muted-foreground mt-1">{f.conteudo?.consistencia_avaliacao}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-2.5">
              <p className="text-[10px] text-muted-foreground">Hooks</p>
              <p className="text-[11px] mt-0.5">{f.conteudo?.hook_avaliacao}</p>
            </div>
          </div>
          {(f.conteudo?.temas_que_funcionam || []).length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-green-600 uppercase tracking-wider mb-1.5">Temas que funcionam</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.conteudo?.temas_que_funcionam || []).map((t) => (
                  <Badge key={t} variant="secondary" className="text-[11px] bg-green-500/10 text-green-700 dark:text-green-400">{t}</Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-1.5">Dicas</p>
            <BulletList items={f.conteudo?.dicas || []} icon={<Sparkles className="w-3 h-3" />} color="text-primary" />
          </div>
        </CardContent>
      </Card>

      {/* Hashtags + Sons */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-primary" /> Hashtags e Sons
            </CardTitle>
            <span className={`text-xs font-bold ${scoreColor(cats.hashtags_e_sons)}`}>{cats.hashtags_e_sons}/10</span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground bg-muted/50 rounded p-2">{f.hashtags_e_sons?.analise}</p>
          {(f.hashtags_e_sons?.hashtags_efetivas || []).length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-green-600 uppercase tracking-wider mb-1.5">Funcionando</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.hashtags_e_sons?.hashtags_efetivas || []).map((t) => (
                  <Badge key={t} variant="secondary" className="text-[11px] bg-green-500/10 text-green-700 dark:text-green-400">{t}</Badge>
                ))}
              </div>
            </div>
          )}
          {(f.hashtags_e_sons?.hashtags_substituir || []).length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-orange-600 uppercase tracking-wider mb-1.5">Substituir</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.hashtags_e_sons?.hashtags_substituir || []).map((t) => (
                  <Badge key={t} variant="secondary" className="text-[11px] bg-orange-500/10 text-orange-700 dark:text-orange-400 line-through">{t}</Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-1.5">Recomendadas</p>
            <div className="flex flex-wrap gap-1.5">
              {(f.hashtags_e_sons?.hashtags_recomendadas || []).map((t) => (
                <Badge key={t} variant="outline" className="text-[11px] border-primary/30 text-primary">{t}</Badge>
              ))}
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3">
            <Disc3 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
            <div>
              <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-1">Estratégia de sons</p>
              <p className="text-xs text-muted-foreground">{f.hashtags_e_sons?.estrategia_sons}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Action Plan */}
      <Card className="overflow-hidden">
        <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${BRAND.primary} 0%, ${BRAND.secondary} 100%)` }} />
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-primary" /> Plano de Ação
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(f.acoes_prioritarias || []).map((action, i) => (
            <ActionCard key={i} index={i + 1} titulo={action.titulo} descricao={action.descricao} prioridade={action.prioridade} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
