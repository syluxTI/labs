import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import {
  useRunLinkedInAnalysis,
  useLinkedInAnalysisHistory,
  useLinkedInAnalysisById,
  useGenerateLinkedInFeedback,
} from "@/hooks/maestro/useLinkedInAnalysis";
import type { ScrapedLinkedInData, LinkedInFeedback, LinkedInAnalysisRow } from "@/hooks/maestro/useLinkedInAnalysis";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import {
  useAttendeeProfile,
  useUpdateAttendeeProfile,
  type AttendeeProfileRow,
} from "@/hooks/maestro/useAttendeeProfile";
import { InsightSection } from "@/components/maestro/instagram/InsightSection";
import { ScoreGauge } from "@/components/maestro/instagram/ScoreGauge";
import { ActionCard } from "@/components/maestro/instagram/ActionCard";
import {
  Linkedin,
  Search,
  Loader2,
  ArrowLeft,
  Sparkles,
  Target,
  CheckCircle2,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  Briefcase,
  GraduationCap,
  Award,
  Globe,
  MapPin,
  Users,
  UserPlus,
  FileText,
  ExternalLink,
  Clock,
  XCircle,
  Lightbulb,
  Wrench,
  CircleCheck,
  Languages,
} from "lucide-react";

// ─── History List ─────────────────────────────────────────────────
const SUPABASE_URL = 'https://blrufsaciiefiujeeifn.supabase.co';

// LinkedIn's CDN (media.licdn.com) blocks direct browser loads, so route
// avatar/banner URLs through the maestro-image-proxy edge function.
function proxyImg(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return `${SUPABASE_URL}/functions/v1/maestro-image-proxy?url=${encodeURIComponent(url)}`;
}

const statusConfig: Record<string, { label: string; icon: React.ReactNode; className: string }> = {
  completed: { label: "Concluída", icon: <CheckCircle2 className="w-3.5 h-3.5" />, className: "bg-green-500/10 text-green-600" },
  processing: { label: "Processando", icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />, className: "bg-blue-500/10 text-blue-600" },
  pending: { label: "Pendente", icon: <Clock className="w-3.5 h-3.5" />, className: "bg-yellow-500/10 text-yellow-600" },
  failed: { label: "Erro", icon: <XCircle className="w-3.5 h-3.5" />, className: "bg-red-500/10 text-red-600" },
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getProfileName(url: string): string {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    return parts[parts.length - 1] || url;
  } catch {
    return url;
  }
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("pt-BR");
}

function LinkedInHistoryList({ analyses, onSelect, selectedId }: {
  analyses: LinkedInAnalysisRow[];
  onSelect: (id: string) => void;
  selectedId?: string | null;
}) {
  if (analyses.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        Nenhuma análise realizada ainda.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {analyses.map((a) => {
        const config = statusConfig[a.status] || statusConfig.pending;
        const name = (a.scraped_data as any)?.extracted?.profile?.name;
        const isSelected = selectedId === a.id;

        return (
          <button
            key={a.id}
            onClick={() => a.status === "completed" && onSelect(a.id)}
            disabled={a.status !== "completed"}
            className={`w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-left
              ${isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/50"}
              ${a.status !== "completed" ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}
            `}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Linkedin className="w-4 h-4 flex-shrink-0 text-[#0A66C2]" />
              <span className="font-medium text-sm truncate">
                {name || getProfileName(a.linkedin_url)}
              </span>
              <Badge variant="outline" className={`text-[10px] gap-1 flex-shrink-0 ${config.className}`}>
                {config.icon}
                {config.label}
              </Badge>
            </div>
            <span className="text-xs text-muted-foreground flex-shrink-0">{formatDate(a.created_at)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────
export default function LinkedInAnalysis() {
  const [url, setUrl] = useState("");
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);
  const { toast } = useToast();

  const runAnalysis = useRunLinkedInAnalysis();
  const { data: history = [], isLoading: historyLoading } = useLinkedInAnalysisHistory();
  const { data: selectedAnalysis } = useLinkedInAnalysisById(selectedAnalysisId);

  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const { data: profile, isLoading: profileLoading } = useAttendeeProfile();

  const activeData: ScrapedLinkedInData | null =
    runAnalysis.data?.data ||
    selectedAnalysis?.scraped_data?.extracted ||
    null;

  const activeAnalysisId =
    runAnalysis.data?.analysis_id ||
    selectedAnalysisId ||
    null;

  const activeFeedback: LinkedInFeedback | null =
    selectedAnalysis?.analysis_result || null;

  const runForUrl = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) {
      toast({ title: "Digite uma URL do LinkedIn", variant: "destructive" });
      return;
    }
    setSelectedAnalysisId(null);
    runAnalysis.reset();
    try {
      await runAnalysis.mutateAsync(clean);
      toast({ title: "Dados coletados!", description: "O perfil foi analisado com sucesso." });
    } catch (err) {
      toast({
        title: "Erro na coleta",
        description: err instanceof Error ? err.message : "Erro desconhecido",
        variant: "destructive",
      });
    }
  };

  const handleAnalyze = () => runForUrl(url);

  const handleSelectHistory = (id: string) => {
    runAnalysis.reset();
    setSelectedAnalysisId(id);
  };

  const handleBack = () => {
    setSelectedAnalysisId(null);
    runAnalysis.reset();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center gap-3">
        {activeData && (
          <Button variant="ghost" size="icon" onClick={handleBack}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
        )}
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Linkedin className="w-6 h-6 text-[#0A66C2]" />
            Análise de LinkedIn
          </h2>
          <p className="text-sm text-muted-foreground">
            Analise qualquer perfil público e otimize seu personal branding
          </p>
        </div>
      </div>

      {/* Input */}
      {!activeData && (
        roleLoading || profileLoading ? (
          <Card>
            <CardContent className="p-6 flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        ) : isMaestroAdmin && !profile?.linkedin_company && !profile?.linkedin_personal ? (
          <Card>
            <CardContent className="p-6">
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="linkedin.com/in/seu-perfil"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                    className="pl-9"
                    disabled={runAnalysis.isPending}
                  />
                </div>
                <Button onClick={handleAnalyze} disabled={runAnalysis.isPending}>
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
          <StudentLinkedinPicker
            profile={profile ?? null}
            onAnalyze={runForUrl}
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
              <LinkedInHistoryList analyses={history} onSelect={handleSelectHistory} selectedId={selectedAnalysisId} />
            )}
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {activeData && (
        <ProfileResults data={activeData} analysisId={activeAnalysisId} feedback={activeFeedback} />
      )}
    </div>
  );
}

// ─── Profile Hero ─────────────────────────────────────────────────
function ProfileHero({ profile, completeness }: { profile: ScrapedLinkedInData["profile"]; completeness: ScrapedLinkedInData["completeness"] }) {
  return (
    <Card className="overflow-hidden">
      {/* Banner */}
      {profile.backgroundUrl ? (
        <div className="h-28 bg-muted relative">
          <img src={proxyImg(profile.backgroundUrl)} alt="" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
        </div>
      ) : (
        <div className="h-20 bg-gradient-to-r from-[#0A66C2] via-[#0073B1] to-[#00A0DC]" />
      )}

      <CardContent className="relative px-6 pb-6">
        {/* Avatar */}
        <Avatar className="w-24 h-24 -mt-12 ring-4 ring-background shadow-lg">
          <AvatarImage src={proxyImg(profile.profilePicUrl)} alt={profile.name} />
          <AvatarFallback className="text-2xl font-bold bg-[#0A66C2] text-white">
            {profile.name.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="mt-3 space-y-3">
          {/* Name row */}
          <div className="flex items-start justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold">{profile.name}</h2>
                {profile.isOpenToWork && (
                  <Badge className="bg-green-500/10 text-green-600 border-green-200 text-[10px]">Open to Work</Badge>
                )}
                {profile.isHiring && (
                  <Badge className="bg-purple-500/10 text-purple-600 border-purple-200 text-[10px]">Hiring</Badge>
                )}
              </div>
              {profile.headline && (
                <p className="text-sm text-muted-foreground mt-0.5">{profile.headline}</p>
              )}
            </div>
            {profile.profileUrl && (
              <a href={profile.profileUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                  <ExternalLink className="w-3.5 h-3.5" />
                  Ver perfil
                </Button>
              </a>
            )}
          </div>

          {/* Info badges */}
          <div className="flex flex-wrap gap-2">
            {profile.location && (
              <Badge variant="outline" className="text-xs gap-1">
                <MapPin className="w-3 h-3" /> {profile.location}
              </Badge>
            )}
            <Badge variant="secondary" className="text-xs gap-1">
              <CircleCheck className="w-3 h-3" /> {completeness.percent}% completo
            </Badge>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 pt-3 border-t">
            <div className="text-center">
              <p className="text-2xl font-bold">{formatNumber(profile.connections)}</p>
              <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                <Users className="w-3 h-3" /> Conexões
              </p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold">{formatNumber(profile.followers)}</p>
              <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                <UserPlus className="w-3 h-3" /> Seguidores
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Profile Results ──────────────────────────────────��───────────
function ProfileResults({ data, analysisId, feedback: initialFeedback }: {
  data: ScrapedLinkedInData;
  analysisId: string | null;
  feedback: LinkedInFeedback | null;
}) {
  const { profile, completeness, experience, education, skills, certifications, languages, stats } = data;
  const generateFeedback = useGenerateLinkedInFeedback();
  const { toast } = useToast();

  const feedback: LinkedInFeedback | null = generateFeedback.data?.feedback || initialFeedback;

  const handleGenerateFeedback = async () => {
    if (!analysisId) return;
    try {
      await generateFeedback.mutateAsync(analysisId);
      toast({ title: "Insights gerados!", description: "O Maestro analisou o perfil com sucesso." });
    } catch (err) {
      toast({
        title: "Erro ao gerar insights",
        description: err instanceof Error ? err.message : "Erro desconhecido",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Profile Hero */}
      <ProfileHero profile={profile} completeness={completeness} />

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4 text-center">
            <Briefcase className="w-5 h-5 mx-auto mb-2 text-primary" />
            <p className="text-2xl font-bold">{stats.experienceCount}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Experiências</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <GraduationCap className="w-5 h-5 mx-auto mb-2 text-blue-500" />
            <p className="text-2xl font-bold">{stats.educationCount}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Formações</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Wrench className="w-5 h-5 mx-auto mb-2 text-orange-500" />
            <p className="text-2xl font-bold">{stats.skillsCount}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Habilidades</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Award className="w-5 h-5 mx-auto mb-2 text-green-500" />
            <p className="text-2xl font-bold">{stats.certificationsCount}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Certificações</p>
          </CardContent>
        </Card>
      </div>

      {/* About Section */}
      {profile.about && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Sobre
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
              {profile.about}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Experience + Skills side by side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Experience */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Briefcase className="w-4 h-4" />
              Experiência ({experience.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {experience.length > 0 ? (
              <div className="space-y-3">
                {experience.slice(0, 5).map((exp, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="w-2 h-2 mt-2 rounded-full bg-primary flex-shrink-0" />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-medium flex items-center gap-1.5">
                        {exp.title}
                        {exp.current && <Badge className="text-[9px] py-0 bg-green-500/10 text-green-600">Atual</Badge>}
                      </p>
                      <p className="text-xs text-muted-foreground">{exp.company}</p>
                      {exp.duration && <p className="text-xs text-muted-foreground">{exp.duration}</p>}
                      {exp.description && (
                        <p className="text-xs text-muted-foreground/80 line-clamp-2">{exp.description}</p>
                      )}
                    </div>
                  </div>
                ))}
                {experience.length > 5 && (
                  <p className="text-xs text-muted-foreground text-center">
                    +{experience.length - 5} experiências
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">Nenhuma experiência listada.</p>
            )}
          </CardContent>
        </Card>

        {/* Skills */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Wrench className="w-4 h-4" />
              Habilidades ({skills.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {skills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {skills.map((skill, i) => (
                  <Badge key={i} variant="secondary" className="text-xs py-1.5 px-3">
                    {skill}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">Nenhuma habilidade listada.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Education + Certifications + Languages */}
      {(education.length > 0 || certifications.length > 0 || languages.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {education.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <GraduationCap className="w-4 h-4" /> Formação
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {education.map((edu, i) => (
                  <div key={i} className="text-sm">
                    <p className="font-medium">{edu.school}</p>
                    <p className="text-xs text-muted-foreground">{edu.degree}{edu.field ? ` em ${edu.field}` : ""}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {certifications.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Award className="w-4 h-4" /> Certificações
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {certifications.slice(0, 5).map((cert, i) => (
                  <div key={i} className="text-sm">
                    <p className="font-medium">{cert.name}</p>
                    <p className="text-xs text-muted-foreground">{cert.authority}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {languages.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Languages className="w-4 h-4" /> Idiomas
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {languages.map((lang, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span>{lang.name}</span>
                    {lang.proficiency && (
                      <span className="text-xs text-muted-foreground">{lang.proficiency}</span>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Completeness Card */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <CircleCheck className="w-4 h-4" />
            Completude do Perfil — {completeness.percent}%
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="w-full h-3 bg-muted rounded-full overflow-hidden mb-3">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                completeness.percent >= 80 ? "bg-green-500" : completeness.percent >= 50 ? "bg-yellow-500" : "bg-red-500"
              }`}
              style={{ width: `${completeness.percent}%` }}
            />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {[
              { label: "Headline", done: completeness.hasHeadline },
              { label: "Sobre", done: completeness.hasAbout },
              { label: "Foto", done: completeness.hasProfilePic },
              { label: "Experiência", done: completeness.hasExperience },
              { label: "Educação", done: completeness.hasEducation },
              { label: "Habilidades", done: completeness.hasSkills },
              { label: "Localização", done: completeness.hasLocation },
              { label: "Certificações", done: completeness.hasCertifications },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2 text-sm">
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-400" />
                )}
                <span className={item.done ? "text-foreground" : "text-muted-foreground"}>{item.label}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* AI Feedback Section */}
      {!feedback && analysisId && (
        <Card className="border-dashed border-2">
          <CardContent className="p-8 text-center space-y-4">
            <Sparkles className="w-10 h-10 mx-auto text-primary/60" />
            <div>
              <h3 className="font-semibold text-lg">Insights com Maestro</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Gere uma análise detalhada do perfil com recomendações para personal branding
              </p>
            </div>
            <Button
              onClick={handleGenerateFeedback}
              disabled={generateFeedback.isPending}
              size="lg"
              className="gap-2"
            >
              {generateFeedback.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" />Gerando insights...</>
              ) : (
                <><Sparkles className="w-4 h-4" />Gerar insights com Maestro</>
              )}
            </Button>
            {generateFeedback.isPending && (
              <p className="text-xs text-muted-foreground animate-pulse">
                Analisando perfil com Claude Haiku... Isso leva alguns segundos.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {feedback && <FeedbackDisplay feedback={feedback} />}
    </div>
  );
}

// ─── AI Feedback Display ──────────────────────────────────────────
function deepParse(obj: any): any {
  if (typeof obj === "string") {
    try {
      const parsed = JSON.parse(obj);
      return typeof parsed === "object" ? deepParse(parsed) : parsed;
    } catch { return obj; }
  }
  if (Array.isArray(obj)) return obj.map(deepParse);
  if (obj && typeof obj === "object") {
    const result: any = {};
    for (const [k, v] of Object.entries(obj)) result[k] = deepParse(v);
    return result;
  }
  return obj;
}

function FeedbackDisplay({ feedback }: { feedback: LinkedInFeedback }) {
  const f = deepParse(feedback) as LinkedInFeedback;

  if (!f || typeof f.headline === "string" || typeof f.sobre === "string") {
    return (
      <Card className="border-orange-200 bg-orange-50/50 dark:bg-orange-950/20">
        <CardContent className="p-6 text-center">
          <AlertCircle className="w-8 h-8 mx-auto mb-2 text-orange-500" />
          <p className="text-sm font-medium">Erro ao processar feedback do Maestro</p>
          <p className="text-xs text-muted-foreground mt-1">
            Os dados retornados estão em formato inválido. Tente gerar novamente.
          </p>
        </CardContent>
      </Card>
    );
  }

  const cats = f.pontuacao_categorias || { headline: 0, sobre: 0, experiencia: 0, habilidades: 0, completude: 0 };

  function CategoryBar({ label, score }: { label: string; score: number }) {
    const pct = (score / 10) * 100;
    return (
      <div className="flex items-center gap-3">
        <span className="text-sm w-28">{label}</span>
        <div className="flex-1 h-2.5 bg-muted rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              score >= 8 ? "bg-green-500" : score >= 6 ? "bg-yellow-500" : score >= 4 ? "bg-orange-500" : "bg-red-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-sm font-bold w-8 text-right">{score}</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-primary" />
        <h3 className="text-lg font-bold">Insights do Maestro</h3>
      </div>

      {/* Score + Categories */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ScoreGauge score={f.pontuacao_geral} />
        <Card className="md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Pontuação por Categoria</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <CategoryBar label="Headline" score={cats.headline} />
            <CategoryBar label="Sobre" score={cats.sobre} />
            <CategoryBar label="Experiência" score={cats.experiencia} />
            <CategoryBar label="Habilidades" score={cats.habilidades} />
            <CategoryBar label="Completude" score={cats.completude} />
          </CardContent>
        </Card>
      </div>

      {/* Headline Analysis */}
      <InsightSection title="Headline" icon={<Lightbulb className="w-4 h-4" />} score={cats.headline}>
        <p className="text-sm text-muted-foreground mb-3">{f.headline?.analise}</p>
        {(f.headline?.clareza_proposta || f.headline?.sugestao_headline) && (
          <div className="space-y-3 mb-3">
            {f.headline?.clareza_proposta && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Clareza da proposta</p>
                <p className="text-sm mt-1">{f.headline.clareza_proposta}</p>
              </div>
            )}
            {f.headline?.sugestao_headline && (
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
                <p className="text-xs font-medium text-primary">Sugestão de headline</p>
                <p className="text-sm mt-1 font-medium">{f.headline.sugestao_headline}</p>
              </div>
            )}
          </div>
        )}
        {(f.headline?.palavras_chave || []).length > 0 && (
          <div className="mb-3">
            <p className="text-xs font-medium text-muted-foreground mb-1.5">Palavras-chave identificadas</p>
            <div className="flex flex-wrap gap-1.5">
              {(f.headline?.palavras_chave || []).map((kw, i) => (
                <Badge key={i} variant="outline" className="text-xs">{kw}</Badge>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-medium text-green-600 mb-2 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Pontos fortes
            </p>
            <ul className="space-y-1.5">
              {(f.headline?.pontos_fortes || []).map((p, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsUp className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-500" />{p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium text-orange-600 mb-2 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> Melhorias
            </p>
            <ul className="space-y-1.5">
              {(f.headline?.melhorias || []).map((m, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsDown className="w-3 h-3 mt-0.5 flex-shrink-0 text-orange-500" />{m}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </InsightSection>

      {/* About Analysis */}
      <InsightSection title="Seção Sobre" icon={<FileText className="w-4 h-4" />} score={cats.sobre}>
        <p className="text-sm text-muted-foreground mb-3">{f.sobre?.analise}</p>
        {(f.sobre?.tom_voz || f.sobre?.estrutura) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            {f.sobre?.tom_voz && (
              <div className="p-3 rounded-lg bg-muted/50 text-center">
                <p className="text-xs text-muted-foreground">Tom de voz</p>
                <p className="text-sm font-bold mt-1">{f.sobre.tom_voz}</p>
              </div>
            )}
            {f.sobre?.estrutura && (
              <div className="p-3 rounded-lg bg-muted/50 text-center">
                <p className="text-xs text-muted-foreground">Estrutura narrativa</p>
                <p className="text-sm font-bold mt-1">{f.sobre.estrutura}</p>
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-medium text-green-600 mb-2 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Pontos fortes
            </p>
            <ul className="space-y-1.5">
              {(f.sobre?.pontos_fortes || []).map((p, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsUp className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-500" />{p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium text-orange-600 mb-2 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> Melhorias
            </p>
            <ul className="space-y-1.5">
              {(f.sobre?.melhorias || []).map((m, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsDown className="w-3 h-3 mt-0.5 flex-shrink-0 text-orange-500" />{m}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </InsightSection>

      {/* Experience Analysis */}
      <InsightSection title="Experiência Profissional" icon={<Briefcase className="w-4 h-4" />} score={cats.experiencia}>
        <p className="text-sm text-muted-foreground mb-3">{f.experiencia?.analise}</p>
        {(f.experiencia?.uso_resultados || f.experiencia?.consistencia_narrativa) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            {f.experiencia?.uso_resultados && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Uso de resultados/métricas</p>
                <p className="text-sm mt-1">{f.experiencia.uso_resultados}</p>
              </div>
            )}
            {f.experiencia?.consistencia_narrativa && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Consistência narrativa</p>
                <p className="text-sm mt-1">{f.experiencia.consistencia_narrativa}</p>
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-medium text-green-600 mb-2 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Pontos fortes
            </p>
            <ul className="space-y-1.5">
              {(f.experiencia?.pontos_fortes || []).map((p, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsUp className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-500" />{p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium text-orange-600 mb-2 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> Melhorias
            </p>
            <ul className="space-y-1.5">
              {(f.experiencia?.melhorias || []).map((m, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsDown className="w-3 h-3 mt-0.5 flex-shrink-0 text-orange-500" />{m}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </InsightSection>

      {/* Skills Analysis */}
      <InsightSection title="Habilidades" icon={<Wrench className="w-4 h-4" />} score={cats.habilidades}>
        <p className="text-sm text-muted-foreground mb-3">{f.habilidades?.analise}</p>
        <div className="space-y-3">
          {(f.habilidades?.relevantes || []).length > 0 && (
            <div>
              <p className="text-xs font-medium text-green-600 mb-1.5">Mais relevantes para o posicionamento</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.habilidades?.relevantes || []).map((s, i) => (
                  <Badge key={i} variant="secondary" className="text-xs bg-green-500/10 text-green-700">{s}</Badge>
                ))}
              </div>
            </div>
          )}
          {(f.habilidades?.ausentes || []).length > 0 && (
            <div>
              <p className="text-xs font-medium text-orange-600 mb-1.5">Recomendadas (ausentes)</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.habilidades?.ausentes || []).map((s, i) => (
                  <Badge key={i} variant="outline" className="text-xs border-orange-300 text-orange-700">{s}</Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-primary mb-1.5">Recomendações</p>
            <ul className="space-y-1.5">
              {(f.habilidades?.recomendacoes || []).map((r, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <CheckCircle2 className="w-3 h-3 mt-0.5 flex-shrink-0 text-primary" />{r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </InsightSection>

      {/* Completeness Analysis */}
      <InsightSection title="Completude do Perfil" icon={<CircleCheck className="w-4 h-4" />} score={cats.completude}>
        <p className="text-sm text-muted-foreground mb-3">{f.completude?.analise}</p>
        {(f.completude?.secoes_faltantes || []).length > 0 && (
          <div className="mb-3">
            <p className="text-xs font-medium text-orange-600 mb-1.5">Seções faltantes ou incompletas</p>
            <div className="flex flex-wrap gap-1.5">
              {(f.completude?.secoes_faltantes || []).map((s, i) => (
                <Badge key={i} variant="secondary" className="text-xs bg-orange-500/10 text-orange-700">{s}</Badge>
              ))}
            </div>
          </div>
        )}
        <div>
          <p className="text-xs font-medium text-primary mb-1.5">Recomendações</p>
          <ul className="space-y-1.5">
            {(f.completude?.recomendacoes || []).map((r, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <CheckCircle2 className="w-3 h-3 mt-0.5 flex-shrink-0 text-primary" />{r}
              </li>
            ))}
          </ul>
        </div>
      </InsightSection>

      {/* Priority Actions */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Target className="w-4 h-4" />
            Ações Prioritárias
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(Array.isArray(f.acoes_prioritarias) ? f.acoes_prioritarias : []).map((action, i) => (
            <ActionCard
              key={i}
              index={i + 1}
              titulo={action.titulo}
              descricao={action.descricao}
              prioridade={action.prioridade}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Student LinkedIn Picker ──────────────────────────────────────
// Non-admins can only analyze the LinkedIn URL(s) registered on their attendee
// profile. Both saved → toggle Empresa / Pessoal. One saved → use it
// read-only. None saved → inline form to capture and persist (mirrors the
// Instagram gate pattern).
function StudentLinkedinPicker({
  profile,
  onAnalyze,
  isPending,
}: {
  profile: AttendeeProfileRow | null;
  onAnalyze: (url: string) => void;
  isPending: boolean;
}) {
  const norm = (v: string | null | undefined) => (v ? v.trim() || null : null);
  const company = norm(profile?.linkedin_company);
  const personal = norm(profile?.linkedin_personal);
  const bothPresent = !!company && !!personal;
  const onlyOne = !bothPresent && (company || personal);

  const [picked, setPicked] = useState<"company" | "personal">(
    company ? "company" : "personal",
  );
  const selected = picked === "company" ? company : personal;

  const [companyDraft, setCompanyDraft] = useState("");
  const [personalDraft, setPersonalDraft] = useState("");
  const updateProfile = useUpdateAttendeeProfile();
  const { toast } = useToast();

  const handleSave = async () => {
    const c = companyDraft.trim();
    const p = personalDraft.trim();
    if (!c && !p) {
      toast({
        title: "Preencha pelo menos um LinkedIn",
        description: "Informe o LinkedIn da empresa ou o pessoal para continuar.",
        variant: "destructive",
      });
      return;
    }
    try {
      await updateProfile.mutateAsync({
        linkedin_company: c || null,
        linkedin_personal: p || null,
      });
      toast({
        title: "Cadastro atualizado",
        description: "Seu LinkedIn foi salvo. Agora é só analisar.",
      });
    } catch {
      // useUpdateAttendeeProfile already toasts the error.
    }
  };

  if (bothPresent || onlyOne) {
    const url = (bothPresent ? selected : company || personal) as string;
    return (
      <Card>
        <CardContent className="p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Seu LinkedIn
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Só é possível analisar o LinkedIn que você cadastrou no seu perfil.
            </p>
          </div>

          {bothPresent && (
            <div className="inline-flex rounded-full border border-border p-1 bg-muted/30">
              <button
                type="button"
                onClick={() => setPicked("company")}
                className={`px-4 py-1.5 text-sm font-medium rounded-full transition-colors ${
                  picked === "company"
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
              <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={url} readOnly className="pl-9 bg-muted/30" />
            </div>
            <Button onClick={() => onAnalyze(url)} disabled={isPending}>
              {isPending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Coletando...</>
              ) : (
                <><Search className="w-4 h-4 mr-2" />Analisar</>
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

  return (
    <Card>
      <CardContent className="p-6 space-y-5">
        <div>
          <h3 className="text-lg font-bold">Complete seu cadastro</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Você ainda não cadastrou seu LinkedIn. Informe pelo menos um dos
            campos abaixo para analisar seu perfil.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              LinkedIn da Empresa
            </label>
            <div className="relative mt-1">
              <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="linkedin.com/company/sua-empresa"
                value={companyDraft}
                onChange={(e) => setCompanyDraft(e.target.value)}
                className="pl-9 h-11"
                disabled={updateProfile.isPending}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              LinkedIn Pessoal
            </label>
            <div className="relative mt-1">
              <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="linkedin.com/in/seu-perfil"
                value={personalDraft}
                onChange={(e) => setPersonalDraft(e.target.value)}
                className="pl-9 h-11"
                disabled={updateProfile.isPending}
              />
            </div>
          </div>
        </div>

        <Button
          onClick={handleSave}
          disabled={updateProfile.isPending}
          className="h-11 px-6"
        >
          {updateProfile.isPending ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Salvando...</>
          ) : (
            "Salvar e continuar"
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
