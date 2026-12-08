import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  useRunWebsiteAnalysis,
  useWebsiteAnalysisHistory,
  useWebsiteAnalysisById,
  useGenerateWebsiteFeedback,
} from "@/hooks/maestro/useWebsiteAnalysis";
import type { ScrapedWebsiteData, WebsiteFeedback, WebsiteAnalysisRow } from "@/hooks/maestro/useWebsiteAnalysis";
import { useMaestroRole } from "@/hooks/maestro/useMaestroRole";
import {
  useAttendeeProfile,
  useUpdateAttendeeProfile,
  type AttendeeProfileRow,
} from "@/hooks/maestro/useAttendeeProfile";
import { InsightSection } from "@/components/maestro/instagram/InsightSection";
import { ScoreGauge } from "@/components/maestro/instagram/ScoreGauge";
import { ActionCard } from "@/components/maestro/instagram/ActionCard";
import { SiteHeader } from "@/components/maestro/website/SiteHeader";
import {
  Globe,
  Search,
  Loader2,
  ArrowLeft,
  Sparkles,
  FileText,
  Target,
  CheckCircle2,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  MousePointerClick,
  Award,
  LayoutList,
  Heading,
  Clock,
  XCircle,
} from "lucide-react";

// ─── History List ─────────────────────────────────────────────────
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

function getDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function WebsiteHistoryList({ analyses, onSelect, selectedId }: {
  analyses: WebsiteAnalysisRow[];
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
        const wordCount = (a.scraped_data as any)?.extracted?.content?.wordCount;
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
              <Globe className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
              <span className="font-medium text-sm truncate">{getDomain(a.website_url)}</span>
              <Badge variant="outline" className={`text-[10px] gap-1 flex-shrink-0 ${config.className}`}>
                {config.icon}
                {config.label}
              </Badge>
            </div>
            <div className="flex items-center gap-3 flex-shrink-0">
              {wordCount !== undefined && (
                <span className="text-xs text-muted-foreground">{wordCount} palavras</span>
              )}
              <span className="text-xs text-muted-foreground">{formatDate(a.created_at)}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────
export default function WebsiteAnalysis() {
  const [url, setUrl] = useState("");
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);
  const { toast } = useToast();

  const runAnalysis = useRunWebsiteAnalysis();
  const { data: history = [], isLoading: historyLoading } = useWebsiteAnalysisHistory();
  const { data: selectedAnalysis } = useWebsiteAnalysisById(selectedAnalysisId);

  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const { data: profile, isLoading: profileLoading } = useAttendeeProfile();

  const activeData: ScrapedWebsiteData | null =
    runAnalysis.data?.data ||
    selectedAnalysis?.scraped_data?.extracted ||
    null;

  const activeUrl =
    runAnalysis.data?.url ||
    selectedAnalysis?.website_url ||
    null;

  const activeAnalysisId =
    runAnalysis.data?.analysis_id ||
    selectedAnalysisId ||
    null;

  const activeFeedback: WebsiteFeedback | null =
    selectedAnalysis?.analysis_result || null;

  const runForUrl = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) {
      toast({ title: "Digite uma URL", variant: "destructive" });
      return;
    }
    setSelectedAnalysisId(null);
    runAnalysis.reset();
    try {
      await runAnalysis.mutateAsync(clean);
      toast({ title: "Dados coletados!", description: "O website foi analisado com sucesso." });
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
            <Globe className="w-6 h-6" />
            Análise de Website
          </h2>
          <p className="text-sm text-muted-foreground">
            Analise o conteúdo e a mensagem de qualquer site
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
        ) : isMaestroAdmin && !profile?.website ? (
          <Card>
            <CardContent className="p-6">
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="www.exemplo.com.br"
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
                  Acessando o site e extraindo conteúdo... Isso pode levar alguns segundos.
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <StudentWebsitePicker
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
              <WebsiteHistoryList analyses={history} onSelect={handleSelectHistory} selectedId={selectedAnalysisId} />
            )}
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {activeData && activeUrl && (
        <WebsiteResults data={activeData} url={activeUrl} analysisId={activeAnalysisId} feedback={activeFeedback} />
      )}
    </div>
  );
}

// ─── Website Results ──────────────────────────────────────────────
function WebsiteResults({ data, url, analysisId, feedback: initialFeedback }: {
  data: ScrapedWebsiteData;
  url: string;
  analysisId: string | null;
  feedback: WebsiteFeedback | null;
}) {
  const { headings, ctas, links } = data;
  const generateFeedback = useGenerateWebsiteFeedback();
  const { toast } = useToast();

  const feedback: WebsiteFeedback | null = generateFeedback.data?.feedback || initialFeedback;

  const handleGenerateFeedback = async () => {
    if (!analysisId) return;
    try {
      await generateFeedback.mutateAsync(analysisId);
      toast({ title: "Insights gerados!", description: "O Maestro analisou o website com sucesso." });
    } catch (err) {
      toast({
        title: "Erro ao gerar insights",
        description: err instanceof Error ? err.message : "Erro desconhecido",
        variant: "destructive",
      });
    }
  };

  const allCtas = [
    ...ctas.buttons.map((b) => b.text),
    ...links.ctaLinks.map((l) => l.text),
  ];

  const totalHeadings = Object.values(headings).reduce((sum, arr) => sum + arr.length, 0);

  return (
    <div className="space-y-5">
      {/* Site Header */}
      <SiteHeader data={data} />

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4 text-center">
            <FileText className="w-5 h-5 mx-auto mb-2 text-primary" />
            <p className="text-2xl font-bold">{data.content.wordCount.toLocaleString("pt-BR")}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Palavras</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Heading className="w-5 h-5 mx-auto mb-2 text-blue-500" />
            <p className="text-2xl font-bold">{totalHeadings}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Títulos</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <MousePointerClick className="w-5 h-5 mx-auto mb-2 text-orange-500" />
            <p className="text-2xl font-bold">{allCtas.length}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">CTAs</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Award className="w-5 h-5 mx-auto mb-2 text-green-500" />
            <p className="text-2xl font-bold">
              {(data.socialProof.hasTestimonials ? 1 : 0) +
                (data.socialProof.hasClientLogos ? 1 : 0) +
                data.socialProof.numbersFound.length}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Provas sociais</p>
          </CardContent>
        </Card>
      </div>

      {/* CTAs + Heading Hierarchy side by side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* CTAs Found */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <MousePointerClick className="w-4 h-4" />
              CTAs Encontrados ({allCtas.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {allCtas.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {[...new Set(allCtas)].map((text, i) => (
                  <Badge key={i} variant="secondary" className="text-xs py-1.5 px-3">
                    {text}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-8">
                Nenhum CTA identificado na página.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Heading Hierarchy */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <LayoutList className="w-4 h-4" />
              Hierarquia de Títulos
            </CardTitle>
          </CardHeader>
          <CardContent>
            {totalHeadings > 0 ? (
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {(["h1", "h2", "h3", "h4", "h5", "h6"] as const).map((level) =>
                  (headings[level] || []).map((text, i) => (
                    <div
                      key={`${level}-${i}`}
                      className="flex items-start gap-2"
                      style={{ paddingLeft: `${(parseInt(level.charAt(1)) - 1) * 12}px` }}
                    >
                      <Badge
                        variant="outline"
                        className={`text-[10px] flex-shrink-0 ${level === "h1" ? "bg-primary/10 text-primary" : ""}`}
                      >
                        {level.toUpperCase()}
                      </Badge>
                      <span className={`text-sm ${level === "h1" ? "font-semibold" : "text-muted-foreground"}`}>
                        {text}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-8">
                Nenhum título encontrado na página.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* AI Feedback Section */}
      {!feedback && analysisId && (
        <Card className="border-dashed border-2">
          <CardContent className="p-8 text-center space-y-4">
            <Sparkles className="w-10 h-10 mx-auto text-primary/60" />
            <div>
              <h3 className="font-semibold text-lg">Insights com Maestro</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Gere uma análise detalhada do conteúdo e mensagem do site com recomendações personalizadas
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
                Analisando conteúdo com Claude Haiku... Isso leva alguns segundos.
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

function FeedbackDisplay({ feedback }: { feedback: WebsiteFeedback }) {
  const f = deepParse(feedback) as WebsiteFeedback;

  if (!f || typeof f.proposta_valor === "string" || typeof f.conteudo_copy === "string") {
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

  const cats = f.pontuacao_categorias || {
    proposta_valor: 0,
    conteudo_copy: 0,
    chamadas_acao: 0,
    prova_social: 0,
    estrutura_hierarquia: 0,
  };

  function CategoryBar({ label, score }: { label: string; score: number }) {
    const pct = (score / 10) * 100;
    return (
      <div className="flex items-center gap-3">
        <span className="text-sm w-36">{label}</span>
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

  const persuasaoLabels: Record<string, string> = {
    muito_fraco: "Muito fraco",
    fraco: "Fraco",
    moderado: "Moderado",
    bom: "Bom",
    excelente: "Excelente",
  };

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
            <CategoryBar label="Proposta de Valor" score={cats.proposta_valor} />
            <CategoryBar label="Conteúdo & Copy" score={cats.conteudo_copy} />
            <CategoryBar label="Chamadas à Ação" score={cats.chamadas_acao} />
            <CategoryBar label="Prova Social" score={cats.prova_social} />
            <CategoryBar label="Estrutura" score={cats.estrutura_hierarquia} />
          </CardContent>
        </Card>
      </div>

      {/* Value Proposition */}
      <InsightSection title="Proposta de Valor" icon={<Target className="w-4 h-4" />} score={cats.proposta_valor}>
        <p className="text-sm text-muted-foreground mb-3">{f.proposta_valor?.analise}</p>
        {(f.proposta_valor?.clareza || f.proposta_valor?.diferenciacao) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            {f.proposta_valor?.clareza && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Clareza</p>
                <p className="text-sm mt-1">{f.proposta_valor.clareza}</p>
              </div>
            )}
            {f.proposta_valor?.diferenciacao && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Diferenciação</p>
                <p className="text-sm mt-1">{f.proposta_valor.diferenciacao}</p>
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
              {(f.proposta_valor?.pontos_fortes || []).map((p, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsUp className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-500" />{p}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium text-orange-600 mb-2 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> Melhorias sugeridas
            </p>
            <ul className="space-y-1.5">
              {(f.proposta_valor?.melhorias || []).map((m, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsDown className="w-3 h-3 mt-0.5 flex-shrink-0 text-orange-500" />{m}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </InsightSection>

      {/* Content & Copy */}
      <InsightSection title="Conteúdo & Copy" icon={<FileText className="w-4 h-4" />} score={cats.conteudo_copy}>
        <p className="text-sm text-muted-foreground mb-3">{f.conteudo_copy?.analise}</p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-3">
          {f.conteudo_copy?.tom_voz && (
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground">Tom de voz</p>
              <p className="text-sm font-bold mt-1">{f.conteudo_copy.tom_voz}</p>
            </div>
          )}
          {f.conteudo_copy?.nivel_persuasao && (
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground">Persuasão</p>
              <p className="text-sm font-bold mt-1 text-primary">
                {persuasaoLabels[f.conteudo_copy.nivel_persuasao] || f.conteudo_copy.nivel_persuasao}
              </p>
            </div>
          )}
          {f.conteudo_copy?.legibilidade && (
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground">Legibilidade</p>
              <p className="text-sm font-bold mt-1">{f.conteudo_copy.legibilidade}</p>
            </div>
          )}
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">Dicas</p>
          <ul className="space-y-1.5">
            {(f.conteudo_copy?.dicas || []).map((d, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <CheckCircle2 className="w-3 h-3 mt-0.5 flex-shrink-0 text-primary" />{d}
              </li>
            ))}
          </ul>
        </div>
      </InsightSection>

      {/* CTAs */}
      <InsightSection title="Chamadas à Ação" icon={<MousePointerClick className="w-4 h-4" />} score={cats.chamadas_acao}>
        <p className="text-sm text-muted-foreground mb-3">{f.chamadas_acao?.analise}</p>
        {(f.chamadas_acao?.ctas_encontrados || []).length > 0 && (
          <div className="mb-3">
            <p className="text-xs font-medium text-muted-foreground mb-1.5">CTAs identificados</p>
            <div className="flex flex-wrap gap-1.5">
              {(f.chamadas_acao?.ctas_encontrados || []).map((cta, i) => (
                <Badge key={i} variant="secondary" className="text-xs">{cta}</Badge>
              ))}
            </div>
          </div>
        )}
        {(f.chamadas_acao?.visibilidade || f.chamadas_acao?.clareza_acoes) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            {f.chamadas_acao?.visibilidade && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Visibilidade</p>
                <p className="text-sm mt-1">{f.chamadas_acao.visibilidade}</p>
              </div>
            )}
            {f.chamadas_acao?.clareza_acoes && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Clareza do próximo passo</p>
                <p className="text-sm mt-1">{f.chamadas_acao.clareza_acoes}</p>
              </div>
            )}
          </div>
        )}
        <div>
          <p className="text-xs font-medium text-orange-600 mb-2">Melhorias</p>
          <ul className="space-y-1.5">
            {(f.chamadas_acao?.melhorias || []).map((m, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <Target className="w-3 h-3 mt-0.5 flex-shrink-0 text-orange-500" />{m}
              </li>
            ))}
          </ul>
        </div>
      </InsightSection>

      {/* Social Proof */}
      <InsightSection title="Prova Social" icon={<Award className="w-4 h-4" />} score={cats.prova_social}>
        <p className="text-sm text-muted-foreground mb-3">{f.prova_social?.analise}</p>
        <div className="space-y-3">
          {(f.prova_social?.elementos_encontrados || []).length > 0 && (
            <div>
              <p className="text-xs font-medium text-green-600 mb-1.5">Elementos encontrados</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.prova_social?.elementos_encontrados || []).map((el, i) => (
                  <Badge key={i} variant="secondary" className="text-xs bg-green-500/10 text-green-700">{el}</Badge>
                ))}
              </div>
            </div>
          )}
          {(f.prova_social?.ausentes || []).length > 0 && (
            <div>
              <p className="text-xs font-medium text-orange-600 mb-1.5">Elementos ausentes</p>
              <div className="flex flex-wrap gap-1.5">
                {(f.prova_social?.ausentes || []).map((el, i) => (
                  <Badge key={i} variant="secondary" className="text-xs bg-orange-500/10 text-orange-700">{el}</Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-primary mb-1.5">Recomendações</p>
            <ul className="space-y-1.5">
              {(f.prova_social?.recomendacoes || []).map((r, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <CheckCircle2 className="w-3 h-3 mt-0.5 flex-shrink-0 text-primary" />{r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </InsightSection>

      {/* Structure & Hierarchy */}
      <InsightSection title="Estrutura & Hierarquia" icon={<LayoutList className="w-4 h-4" />} score={cats.estrutura_hierarquia}>
        <p className="text-sm text-muted-foreground mb-3">{f.estrutura_hierarquia?.analise}</p>
        {(f.estrutura_hierarquia?.fluxo_informacao || f.estrutura_hierarquia?.uso_headings) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            {f.estrutura_hierarquia?.fluxo_informacao && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Fluxo de informação</p>
                <p className="text-sm mt-1">{f.estrutura_hierarquia.fluxo_informacao}</p>
              </div>
            )}
            {f.estrutura_hierarquia?.uso_headings && (
              <div className="p-3 rounded-lg bg-muted/50">
                <p className="text-xs text-muted-foreground">Uso de títulos</p>
                <p className="text-sm mt-1">{f.estrutura_hierarquia.uso_headings}</p>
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
              {(f.estrutura_hierarquia?.pontos_fortes || []).map((p, i) => (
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
              {(f.estrutura_hierarquia?.melhorias || []).map((m, i) => (
                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                  <ThumbsDown className="w-3 h-3 mt-0.5 flex-shrink-0 text-orange-500" />{m}
                </li>
              ))}
            </ul>
          </div>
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

// ─── Student Website Picker ──────────────────────────────────────
// Non-admins can only analyze the website registered on their attendee
// profile. If it's saved, show it read-only with the Analisar button. If not,
// inline form to capture and persist it (mirrors the Instagram gate).
function StudentWebsitePicker({
  profile,
  onAnalyze,
  isPending,
}: {
  profile: AttendeeProfileRow | null;
  onAnalyze: (url: string) => void;
  isPending: boolean;
}) {
  const saved = profile?.website?.trim() || null;

  const [draft, setDraft] = useState("");
  const updateProfile = useUpdateAttendeeProfile();
  const { toast } = useToast();

  const handleSave = async () => {
    const value = draft.trim();
    if (!value) {
      toast({ title: "Informe seu website", variant: "destructive" });
      return;
    }
    try {
      await updateProfile.mutateAsync({ website: value });
      toast({
        title: "Cadastro atualizado",
        description: "Seu website foi salvo. Agora é só analisar.",
      });
    } catch {
      // useUpdateAttendeeProfile already toasts the error.
    }
  };

  if (saved) {
    return (
      <Card>
        <CardContent className="p-6 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Seu website
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              Só é possível analisar o website que você cadastrou no seu perfil.
            </p>
          </div>
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={saved} readOnly className="pl-9 bg-muted/30" />
            </div>
            <Button onClick={() => onAnalyze(saved)} disabled={isPending}>
              {isPending ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Coletando...</>
              ) : (
                <><Search className="w-4 h-4 mr-2" />Analisar</>
              )}
            </Button>
          </div>
          {isPending && (
            <p className="text-xs text-muted-foreground animate-pulse">
              Acessando o site e extraindo conteúdo... Isso pode levar alguns segundos.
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
            Você ainda não cadastrou seu website. Informe o endereço para analisar
            sua presença digital.
          </p>
        </div>
        <div>
          <label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Website
          </label>
          <div className="relative mt-1">
            <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="https://seusite.com.br"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
              className="pl-9 h-11"
              disabled={updateProfile.isPending}
            />
          </div>
        </div>
        <Button
          onClick={handleSave}
          disabled={updateProfile.isPending || !draft.trim()}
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
