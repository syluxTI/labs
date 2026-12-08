import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useRunAnalysis, useAnalysisHistory, useAnalysisById, useGenerateFeedback } from "@/hooks/maestro/useInstagramAnalysis";
import type { ScrapedProfileData, InstagramFeedback } from "@/hooks/maestro/useInstagramAnalysis";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import {
  useAttendeeProfile,
  useUpdateAttendeeProfile,
  type AttendeeProfileRow,
} from "@/hooks/maestro/useAttendeeProfile";
import { ActionCard } from "@/components/maestro/instagram/ActionCard";
import { AnalysisHistoryList } from "@/components/maestro/instagram/AnalysisHistoryList";
import {
  Instagram, Search, Loader2, Heart, Hash, CalendarDays, ArrowLeft, MessageCircle,
  TrendingUp, Image as ImageIcon, Play, Copy as CopyIcon, Link2, BadgeCheck,
  Users, UserPlus, Grid3X3, Briefcase, ExternalLink, Sparkles, FileText, Target,
  CheckCircle2, AlertCircle, ThumbsUp, ThumbsDown, BarChart3, Eye,
} from "lucide-react";
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";

// Brand colors
const BRAND = { primary: "#E63534", secondary: "#2B2B2B" };
const PIE_COLORS = [BRAND.primary, "#F97316", BRAND.secondary, "#6B7280", "#10B981"];

const SUPABASE_URL = "https://blrufsaciiefiujeeifn.supabase.co";

function proxyImg(url: string | null): string | undefined {
  if (!url) return undefined;
  return `${SUPABASE_URL}/functions/v1/maestro-image-proxy?url=${encodeURIComponent(url)}`;
}

function formatNumber(n: number | undefined | null): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("pt-BR");
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function TypeIcon({ type }: { type: string }) {
  if (type === "Video") return <Play className="w-3 h-3" />;
  if (type === "Sidecar") return <CopyIcon className="w-3 h-3" />;
  return <ImageIcon className="w-3 h-3" />;
}

const typeLabelMap: Record<string, string> = { Video: "Reels", Image: "Imagem", Sidecar: "Carrossel" };

// ─── Main Page ─────────────────────────────────────────────────────
export default function InstagramAnalysis() {
  const [username, setUsername] = useState("");
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);
  const { toast } = useToast();

  const runAnalysis = useRunAnalysis();
  const { data: history = [], isLoading: historyLoading } = useAnalysisHistory();
  const { data: selectedAnalysis } = useAnalysisById(selectedAnalysisId);

  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const { data: profile, isLoading: profileLoading } = useAttendeeProfile();

  const activeData: ScrapedProfileData | null =
    runAnalysis.data?.data || selectedAnalysis?.scraped_data?.extracted || null;
  const activeUsername =
    runAnalysis.data?.username || selectedAnalysis?.instagram_username || null;
  const activeAnalysisId =
    runAnalysis.data?.analysis_id || selectedAnalysisId || null;
  const activeFeedback: InstagramFeedback | null =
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
      {/* Header */}
      <div className="flex items-center gap-3">
        {activeData && (
          <Button variant="ghost" size="icon" onClick={() => { setSelectedAnalysisId(null); runAnalysis.reset(); }}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
        )}
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Instagram className="w-6 h-6" />
            Análise de Instagram
          </h2>
          <p className="text-sm text-muted-foreground">
            Analise qualquer perfil público e veja métricas detalhadas
          </p>
        </div>
      </div>

      {/* Input */}
      {!activeData && (
        roleLoading || profileLoading ? (
          <Card className="border-primary/20">
            <CardContent className="p-6 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        ) : isMaestroAdmin ? (
          <Card className="border-primary/20">
            <CardContent className="p-6">
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">@</span>
                  <Input
                    placeholder="usuario.instagram"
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
                  Coletando dados do perfil... Isso pode levar até 60 segundos.
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <StudentIgPicker
            profile={profile ?? null}
            onAnalyze={runForHandle}
            isPending={runAnalysis.isPending}
          />
        )
      )}

      {/* History */}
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

      {/* Results */}
      {activeData && activeUsername && (
        <ProfileResults data={activeData} username={activeUsername} analysisId={activeAnalysisId} feedback={activeFeedback} />
      )}
    </div>
  );
}

// ─── Student IG Picker ─────────────────────────────────────────────
// Non-admins can only analyze the Instagram handle(s) they registered with.
// If both are saved → segmented toggle. If one → read-only display. If
// neither → inline form to complete the registration and save to DB.
function StudentIgPicker({
  profile,
  onAnalyze,
  isPending,
}: {
  profile: AttendeeProfileRow | null;
  onAnalyze: (handle: string) => void;
  isPending: boolean;
}) {
  const normalize = (v: string | null | undefined) =>
    v ? v.replace(/^@/, "").trim() || null : null;

  const enterprise = normalize(profile?.instagram_enterprise);
  const personal = normalize(profile?.instagram_personal);
  const bothPresent = !!enterprise && !!personal;
  const onlyOne = !bothPresent && (enterprise || personal);

  const [picked, setPicked] = useState<"enterprise" | "personal">(
    enterprise ? "enterprise" : "personal",
  );
  const selected = picked === "enterprise" ? enterprise : personal;

  // Missing-handles form state
  const [enterpriseDraft, setEnterpriseDraft] = useState("");
  const [personalDraft, setPersonalDraft] = useState("");
  const updateIg = useUpdateAttendeeProfile();
  const { toast } = useToast();

  const handleSave = async () => {
    const eClean = enterpriseDraft.replace(/^@/, "").trim();
    const pClean = personalDraft.replace(/^@/, "").trim();
    if (!eClean && !pClean) {
      toast({
        title: "Preencha pelo menos um Instagram",
        description: "Informe o Instagram da empresa ou pessoal para continuar.",
        variant: "destructive",
      });
      return;
    }
    try {
      await updateIg.mutateAsync({
        instagram_enterprise: eClean || null,
        instagram_personal: pClean || null,
      });
      toast({
        title: "Cadastro atualizado",
        description: "Seu Instagram foi salvo. Agora é só analisar.",
      });
    } catch {
      // useUpdateAttendeeProfile already toasts the error.
    }
  };

  if (bothPresent || onlyOne) {
    const handle = (bothPresent ? selected : enterprise || personal) as string;
    return (
      <Card className="border-primary/20">
        <CardContent className="p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Seu Instagram
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Só é possível analisar o Instagram que você cadastrou no seu perfil.
            </p>
          </div>

          {bothPresent && (
            <div className="inline-flex rounded-full border border-border p-1 bg-muted/30">
              <button
                type="button"
                onClick={() => setPicked("enterprise")}
                className={`px-4 py-1.5 text-sm font-medium rounded-full transition-colors ${
                  picked === "enterprise"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Empresa
              </button>
              <button
                type="button"
                onClick={() => setPicked("personal")}
                className={`px-4 py-1.5 text-sm font-medium rounded-full transition-colors ${
                  picked === "personal"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Pessoal
              </button>
            </div>
          )}

          <div className="flex gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">
                @
              </span>
              <Input value={handle} readOnly className="pl-8 h-11 bg-muted/30" />
            </div>
            <Button
              onClick={() => onAnalyze(handle)}
              disabled={isPending}
              className="h-11 px-6"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Coletando...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 mr-2" />
                  Analisar
                </>
              )}
            </Button>
          </div>
          {isPending && (
            <p className="text-xs text-muted-foreground animate-pulse">
              Coletando dados do perfil... Isso pode levar até 60 segundos.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  // No handles on file → collect them now.
  return (
    <Card className="border-primary/20">
      <CardContent className="p-6 space-y-5">
        <div>
          <h3 className="text-lg font-bold">Complete seu cadastro</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Você ainda não cadastrou seu Instagram. Informe ao menos um dos dois
            abaixo para analisar seu perfil.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Instagram da Empresa
            </label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">
                @
              </span>
              <Input
                placeholder="empresa (sem @)"
                value={enterpriseDraft}
                onChange={(e) => setEnterpriseDraft(e.target.value)}
                className="pl-8 h-11"
                disabled={updateIg.isPending}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Instagram Pessoal
            </label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">
                @
              </span>
              <Input
                placeholder="seu_perfil (sem @)"
                value={personalDraft}
                onChange={(e) => setPersonalDraft(e.target.value)}
                className="pl-8 h-11"
                disabled={updateIg.isPending}
              />
            </div>
          </div>
        </div>

        <Button onClick={handleSave} disabled={updateIg.isPending} className="h-11 px-6">
          {updateIg.isPending ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Salvando...
            </>
          ) : (
            "Salvar e continuar"
          )}
        </Button>
      </CardContent>
    </Card>
  );
}

// ─── Profile Hero ──────────────────────────────────────────────────
function ProfileHero({ profile, username }: { profile: ScrapedProfileData["profile"]; username: string }) {
  return (
    <Card className="overflow-hidden border-0 shadow-lg">
      <div className="h-2 bg-primary" />
      <CardContent className="p-6">
        <div className="flex flex-col sm:flex-row gap-6">
          {/* Avatar */}
          <Avatar className="w-24 h-24 ring-4 ring-primary/20 shadow-md self-center sm:self-start">
            <AvatarImage src={proxyImg(profile.profilePicUrl)} alt={username} />
            <AvatarFallback className="text-2xl font-bold bg-secondary text-secondary-foreground">
              {(profile.fullName || username).charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 space-y-3 text-center sm:text-left">
            {/* Name */}
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <h2 className="text-xl font-bold">{profile.fullName}</h2>
              {profile.isVerified && <BadgeCheck className="w-5 h-5 text-blue-500" />}
            </div>
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <span className="text-sm text-muted-foreground">@{username}</span>
              {profile.isBusinessAccount && (
                <Badge variant="outline" className="text-[10px] gap-1 border-primary/30 text-primary">
                  <Briefcase className="w-2.5 h-2.5" /> Comercial
                </Badge>
              )}
              {profile.externalUrl && (
                <a href={profile.externalUrl} target="_blank" rel="noopener noreferrer">
                  <Badge variant="outline" className="text-[10px] gap-1 hover:bg-muted">
                    <Link2 className="w-2.5 h-2.5" />
                    {profile.externalUrl.replace(/^https?:\/\//, "").substring(0, 30)}
                  </Badge>
                </a>
              )}
            </div>

            {/* Bio */}
            {profile.biography && (
              <p className="text-sm text-muted-foreground leading-relaxed max-w-lg whitespace-pre-line">
                {profile.biography}
              </p>
            )}
          </div>

          {/* See on IG */}
          <a href={`https://instagram.com/${username}`} target="_blank" rel="noopener noreferrer" className="self-start hidden sm:block">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <ExternalLink className="w-3.5 h-3.5" /> Ver perfil
            </Button>
          </a>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mt-6 pt-5 border-t">
          {[
            { icon: <Users className="w-4 h-4 text-primary" />, value: profile.followers, label: "Seguidores" },
            { icon: <UserPlus className="w-4 h-4 text-primary" />, value: profile.following, label: "Seguindo" },
            { icon: <Grid3X3 className="w-4 h-4 text-primary" />, value: profile.postsCount, label: "Publicações" },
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

// ─── Post Card ─────────────────────────────────────────────────────
function PostCard({ post }: { post: ScrapedProfileData["posts"][0] }) {
  return (
    <a
      href={post.url || "#"}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block aspect-square rounded-lg overflow-hidden bg-secondary/10"
    >
      {post.displayUrl ? (
        <img src={proxyImg(post.displayUrl)} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" />
      ) : (
        <div className="w-full h-full flex items-center justify-center"><ImageIcon className="w-8 h-8 text-muted-foreground/30" /></div>
      )}

      {/* Top badges */}
      <div className="absolute top-1.5 left-1.5 right-1.5 flex justify-between">
        <div>{post.isPinned && <span className="bg-secondary/80 text-white backdrop-blur-sm rounded px-1.5 py-0.5 text-[10px]">Fixado</span>}</div>
        <span className="flex items-center gap-0.5 text-white bg-secondary/80 backdrop-blur-sm rounded px-1.5 py-0.5 text-[10px]">
          <TypeIcon type={post.type} />
          {post.productType === "clips" ? " Reel" : ""}
        </span>
      </div>

      {/* Views */}
      {post.views && (
        <div className="absolute bottom-1.5 left-1.5">
          <span className="flex items-center gap-1 text-white bg-secondary/80 backdrop-blur-sm rounded px-1.5 py-0.5 text-[10px] font-medium">
            <Eye className="w-2.5 h-2.5" /> {formatNumber(post.views)}
          </span>
        </div>
      )}

      {/* Hover overlay */}
      <div className="absolute inset-0 bg-secondary/70 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center gap-2">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1 text-white text-sm font-semibold">
            <Heart className="w-4 h-4 fill-white" /> {formatNumber(post.likes)}
          </span>
          <span className="flex items-center gap-1 text-white text-sm font-semibold">
            <MessageCircle className="w-4 h-4 fill-white" /> {formatNumber(post.comments)}
          </span>
        </div>
        {post.views && (
          <span className="flex items-center gap-1 text-white/90 text-xs"><Eye className="w-3 h-3" /> {formatNumber(post.views)} views</span>
        )}
        {post.timestamp && <span className="text-white/60 text-[10px]">{formatDate(post.timestamp)}</span>}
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

// ─── Section Card ──────────────────────────────────────────────────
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
  data: ScrapedProfileData; username: string; analysisId: string | null; feedback: InstagramFeedback | null;
}) {
  const { profile, metrics, hashtags, dayDistribution, hourDistribution, typeDistribution, posts } = data;
  const generateFeedback = useGenerateFeedback();
  const { toast } = useToast();

  const feedback: InstagramFeedback | null = generateFeedback.data?.feedback || initialFeedback;

  const handleGenerateFeedback = async () => {
    if (!analysisId) return;
    try {
      await generateFeedback.mutateAsync(analysisId);
      toast({ title: "Insights gerados!" });
    } catch (err) {
      toast({ title: "Erro ao gerar insights", description: err instanceof Error ? err.message : "Erro desconhecido", variant: "destructive" });
    }
  };

  const typeData = Object.entries(typeDistribution).map(([name, value]) => ({ name: typeLabelMap[name] || name, value }));
  const dayData = Object.entries(dayDistribution)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => {
      const order = ["Segunda", "Terca", "Quarta", "Quinta", "Sexta", "Sabado", "Domingo"];
      return order.indexOf(a.name) - order.indexOf(b.name);
    });
  const hourData = Object.entries(hourDistribution).map(([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name));
  const sortedPosts = [...posts].sort((a, b) => (b.likes + b.comments) - (a.likes + a.comments));

  return (
    <div className="space-y-5">
      <ProfileHero profile={profile} username={username} />

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard icon={<TrendingUp className="w-4 h-4 text-primary" />} value={`${metrics.engagementRate}%`} label="Engajamento" accent />
        <MetricCard icon={<Heart className="w-4 h-4 text-primary" />} value={formatNumber(metrics.avgLikes)} label="Curtidas/post" />
        <MetricCard icon={<MessageCircle className="w-4 h-4 text-primary" />} value={formatNumber(metrics.avgComments)} label="Comentários/post" />
        <MetricCard
          icon={<CalendarDays className="w-4 h-4 text-primary" />}
          value={metrics.postingFrequency.replace("x por semana", "x/sem")}
          label={metrics.postingPattern === "burst" ? "Rajadas" : metrics.postingPattern === "irregular" ? "Irregular" : "Frequência"}
          accent={metrics.postingPattern === "burst"}
        />
      </div>

      {/* Pattern detail */}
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

      {/* Posts Grid */}
      {posts.length > 0 && (
        <SectionCard title={`Publicações (${posts.length})`} icon={<Grid3X3 className="w-4 h-4 text-primary" />}
          badge={<span className="text-xs text-muted-foreground">Por engajamento</span>}>
          <div className="grid grid-cols-3 gap-1.5 rounded-lg overflow-hidden">
            {sortedPosts.map((post, i) => <PostCard key={i} post={post} />)}
          </div>
        </SectionCard>
      )}

      {/* Content + Hashtags */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <SectionCard title="Tipos de Conteúdo" icon={<ImageIcon className="w-4 h-4 text-primary" />}>
          <div className="space-y-3">
            {Object.entries(typeDistribution).map(([type, count]) => {
              const total = posts.length || 1;
              const pct = Math.round((count / total) * 100);
              return (
                <div key={type} className="flex items-center gap-3">
                  <div className="flex items-center gap-2 w-24"><TypeIcon type={type} /><span className="text-sm">{typeLabelMap[type] || type}</span></div>
                  <Progress value={pct} className="flex-1 h-2.5" />
                  <span className="text-xs font-medium w-14 text-right text-muted-foreground">{count} ({pct}%)</span>
                </div>
              );
            })}
          </div>
          {typeData.length > 0 && (
            <div className="h-44 mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={typeData} cx="50%" cy="50%" outerRadius={70} innerRadius={35} dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                    {typeData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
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

      {/* Calendar */}
      <SectionCard title="Calendário de Publicações" icon={<CalendarDays className="w-4 h-4 text-primary" />}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {dayData.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-3">Por dia da semana</p>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dayData}>
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v} posts`, "Qtd"]} />
                    <Bar dataKey="value" fill={BRAND.primary} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
          {hourData.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-3">Por horário</p>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hourData}>
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v} posts`, "Qtd"]} />
                    <Bar dataKey="value" fill={BRAND.secondary} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </SectionCard>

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
                    Pontuação, recomendações e plano de ação personalizado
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

// ─── Feedback Score Ring ───────────────────────────────────────────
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

// ─── Bullet List ───────────────────────────────────────────────────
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

// ─── AI Feedback Display ───────────────────────────────────────────
function FeedbackDisplay({ feedback, onRegenerate, isRegenerating }: {
  feedback: InstagramFeedback;
  onRegenerate: () => void;
  isRegenerating: boolean;
}) {
  const f = deepParse(feedback) as InstagramFeedback;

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

  const cats = f.pontuacao_categorias || { bio: 0, conteudo: 0, engajamento: 0, hashtags: 0 };
  const scoreColor = (s: number) => s >= 8 ? "text-green-500" : s >= 6 ? "text-yellow-500" : s >= 4 ? "text-orange-500" : "text-red-500";
  const scoreRingColor = (s: number) => s >= 80 ? "#10B981" : s >= 60 ? "#F59E0B" : s >= 40 ? "#F97316" : "#EF4444";

  return (
    <div className="space-y-4">
      {/* ── Score Overview ── */}
      <Card className="overflow-hidden border-0 shadow-lg">
        <div className="h-1.5 bg-primary" />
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
                { label: "Conteúdo", score: cats.conteudo, icon: <ImageIcon className="w-3 h-3" /> },
                { label: "Engajamento", score: cats.engajamento, icon: <Heart className="w-3 h-3" /> },
                { label: "Hashtags", score: cats.hashtags, icon: <Hash className="w-3 h-3" /> },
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

      {/* ── Bio + Engagement row ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Bio */}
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

        {/* Engagement */}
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

      {/* ── Content Strategy ── */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-primary" /> Conteúdo
            </CardTitle>
            <span className={`text-xs font-bold ${scoreColor(cats.conteudo)}`}>{cats.conteudo}/10</span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-muted/50 p-2.5 text-center">
              <p className="text-[10px] text-muted-foreground">Melhor tipo</p>
              <p className="text-xs font-bold mt-0.5">{f.conteudo?.tipo_melhor}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-2.5 text-center">
              <p className="text-[10px] text-muted-foreground">Freq. ideal</p>
              <p className="text-xs font-bold mt-0.5 text-primary">{f.conteudo?.frequencia_recomendada}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-2.5 text-center">
              <p className="text-[10px] text-muted-foreground">Mix ideal</p>
              <p className="text-xs font-bold mt-0.5">
                {Object.entries(f.conteudo?.mix_recomendado || {}).map(([t, p]) => `${t} ${p}%`).join(" · ")}
              </p>
            </div>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-1.5">Dicas</p>
            <BulletList items={f.conteudo?.dicas || []} icon={<Sparkles className="w-3 h-3" />} color="text-primary" />
          </div>
        </CardContent>
      </Card>

      {/* ── Hashtags ── */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5 text-primary" /> Hashtags
            </CardTitle>
            <span className={`text-xs font-bold ${scoreColor(cats.hashtags)}`}>{cats.hashtags}/10</span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {(f.hashtags?.efetivas || []).length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-green-600 uppercase tracking-wider mb-1.5">Funcionando</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.hashtags?.efetivas || []).map((t) => (
                  <Badge key={t} variant="secondary" className="text-[11px] bg-green-500/10 text-green-700 dark:text-green-400">{t}</Badge>
                ))}
              </div>
            </div>
          )}
          {(f.hashtags?.ineficientes || []).length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-orange-600 uppercase tracking-wider mb-1.5">Substituir</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.hashtags?.ineficientes || []).map((t) => (
                  <Badge key={t} variant="secondary" className="text-[11px] bg-orange-500/10 text-orange-700 dark:text-orange-400 line-through">{t}</Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-[10px] font-semibold text-primary uppercase tracking-wider mb-1.5">Recomendadas</p>
            <div className="flex flex-wrap gap-1.5">
              {(f.hashtags?.recomendacoes || []).map((t) => (
                <Badge key={t} variant="outline" className="text-[11px] border-primary/30 text-primary">{t}</Badge>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Action Plan ── */}
      <Card className="overflow-hidden">
        <div className="h-1.5 bg-primary" />
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-primary" /> Plano de Ação
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(Array.isArray(f.acoes_prioritarias) ? f.acoes_prioritarias : []).map((action, i) => (
            <ActionCard key={i} index={i + 1} titulo={action.titulo} descricao={action.descricao} prioridade={action.prioridade} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
