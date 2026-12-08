import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  useFetchReviews,
  useAnalysisHistory,
  useAnalysisById,
} from "@/hooks/maestro/useGoogleReviewsAnalysis";
import type {
  ReviewsScrapedData,
  ReviewItem,
} from "@/hooks/maestro/useGoogleReviewsAnalysis";
import {
  Star, Search, Loader2, ArrowLeft, MapPin, Phone, Globe,
  MessageSquare, Clock, CheckCircle2, XCircle, ExternalLink,
  User as UserIcon, Reply,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

const BRAND = { primary: "#E63534", secondary: "#2B2B2B" };

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Accept anything that looks like a Google Maps URL (full, short, or regional).
function isGoogleMapsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase();
    return (
      host.includes("google.") ||
      host === "maps.app.goo.gl" ||
      host === "goo.gl"
    );
  } catch {
    return false;
  }
}

// Best-effort name extraction from a `/place/<Name>/...` URL — just for labels
// and history. Apify's response overwrites this with the real place title.
function extractPlaceNameFromUrl(raw: string): string {
  try {
    const m = raw.match(/\/place\/([^/@?]+)/);
    if (m) return decodeURIComponent(m[1].replace(/\+/g, " ")).trim();
  } catch {
    // ignore
  }
  return "";
}

function StarRow({ stars, size = 14 }: { stars: number | null; size?: number }) {
  const n = Math.round(stars ?? 0);
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          style={{ width: size, height: size }}
          className={i <= n ? "fill-yellow-500 text-yellow-500" : "text-muted-foreground/40"}
        />
      ))}
    </span>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────
export default function GoogleReviewsAnalysis() {
  const [url, setUrl] = useState("");
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);
  const { toast } = useToast();

  const fetchReviews = useFetchReviews();
  const { data: history = [], isLoading: historyLoading } = useAnalysisHistory();
  const { data: selectedAnalysis } = useAnalysisById(selectedAnalysisId);

  const activeData: ReviewsScrapedData | null =
    fetchReviews.data?.data || selectedAnalysis?.scraped_data?.extracted || null;

  const handleAnalyze = async () => {
    const clean = url.trim();
    if (!clean) {
      toast({ title: "Cole o link do Google Maps", variant: "destructive" });
      return;
    }
    if (!isGoogleMapsUrl(clean)) {
      toast({
        title: "Link inválido",
        description: "Cole um link do Google Maps (google.com/maps, maps.app.goo.gl, etc.)",
        variant: "destructive",
      });
      return;
    }

    setSelectedAnalysisId(null);
    fetchReviews.reset();

    const placeName = extractPlaceNameFromUrl(clean);
    try {
      await fetchReviews.mutateAsync({
        placeUrl: clean,
        placeName,
        searchQuery: placeName || clean,
        maxReviews: 50,
      });
      toast({ title: "Avaliações coletadas!", description: "Análise concluída com sucesso." });
    } catch (err) {
      toast({
        title: "Erro na coleta",
        description: err instanceof Error ? err.message : "Erro desconhecido",
        variant: "destructive",
      });
    }
  };

  const resetAll = () => {
    setSelectedAnalysisId(null);
    fetchReviews.reset();
    setUrl("");
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex items-center gap-3">
        {activeData && (
          <Button variant="ghost" size="icon" onClick={resetAll}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
        )}
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Star className="w-6 h-6" />
            Análise de Google Reviews
          </h2>
          <p className="text-sm text-muted-foreground">
            Cole o link do Google Maps da empresa e analise as últimas avaliações
          </p>
        </div>
      </div>

      {/* URL form */}
      {!activeData && (
        <Card className="border-primary/20">
          <CardContent className="p-6 space-y-3">
            <div className="flex gap-3">
              <Input
                placeholder="https://www.google.com/maps/place/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                className="h-11"
                disabled={fetchReviews.isPending}
              />
              <Button onClick={handleAnalyze} disabled={fetchReviews.isPending} className="h-11 px-6">
                {fetchReviews.isPending ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Coletando...</>
                ) : (
                  <><Search className="w-4 h-4 mr-2" />Analisar</>
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Vá até a empresa no <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">Google Maps</a>, clique em
              {" "}<strong>Compartilhar</strong> e cole o link aqui.
            </p>
            {fetchReviews.isPending && (
              <p className="text-xs text-muted-foreground mt-1 animate-pulse">
                Coletando até 50 avaliações... pode levar até 4 minutos. Mantenha a aba aberta.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* History */}
      {!activeData && !fetchReviews.isPending && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Análises anteriores</CardTitle>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            ) : history.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nenhuma análise realizada ainda.
              </p>
            ) : (
              <HistoryList
                rows={history}
                onSelect={(id) => { fetchReviews.reset(); setSelectedAnalysisId(id); }}
                selectedId={selectedAnalysisId}
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* Results */}
      {activeData && <ReviewsResults data={activeData} />}
    </div>
  );
}

// ─── History list (inline) ──────────────────────────────────────────
const statusConfig: Record<string, { label: string; icon: React.ReactNode; className: string }> = {
  completed: { label: "Concluída", icon: <CheckCircle2 className="w-3.5 h-3.5" />, className: "bg-green-500/10 text-green-600" },
  processing: { label: "Processando", icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />, className: "bg-blue-500/10 text-blue-600" },
  pending: { label: "Pendente", icon: <Clock className="w-3.5 h-3.5" />, className: "bg-yellow-500/10 text-yellow-600" },
  failed: { label: "Erro", icon: <XCircle className="w-3.5 h-3.5" />, className: "bg-red-500/10 text-red-600" },
};

function HistoryList({
  rows,
  onSelect,
  selectedId,
}: {
  rows: Array<{
    id: string;
    search_query: string;
    place_name: string | null;
    status: string;
    scraped_data: { extracted?: { metrics?: { averageRating?: number | null; reviewsScraped?: number } } } | null;
    created_at: string;
  }>;
  onSelect: (id: string) => void;
  selectedId: string | null;
}) {
  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const config = statusConfig[r.status] || statusConfig.pending;
        const avg = r.scraped_data?.extracted?.metrics?.averageRating;
        const n = r.scraped_data?.extracted?.metrics?.reviewsScraped;
        const isSelected = selectedId === r.id;

        return (
          <button
            key={r.id}
            onClick={() => r.status === "completed" && onSelect(r.id)}
            disabled={r.status !== "completed"}
            className={`w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-left
              ${isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/50"}
              ${r.status !== "completed" ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}
            `}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-medium text-sm truncate">
                {r.place_name || r.search_query}
              </span>
              <Badge variant="outline" className={`text-[10px] gap-1 shrink-0 ${config.className}`}>
                {config.icon}
                {config.label}
              </Badge>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {typeof avg === "number" && (
                <span className="flex items-center gap-1 text-sm font-medium">
                  <Star className="w-3.5 h-3.5 fill-yellow-500 text-yellow-500" />
                  {avg.toFixed(1)}
                </span>
              )}
              {typeof n === "number" && (
                <span className="text-xs text-muted-foreground">{n} avals.</span>
              )}
              <span className="text-xs text-muted-foreground">{formatDateTime(r.created_at)}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ─── Reviews Results ────────────────────────────────────────────────
function ReviewsResults({ data }: { data: ReviewsScrapedData }) {
  const [showAll, setShowAll] = useState(false);

  const { place, metrics, reviews } = data;

  const starChartData = (["5", "4", "3", "2", "1"] as const).map((k) => ({
    label: `${k}★`,
    value: metrics.starDistribution?.[k] ?? 0,
  }));

  const maxStarBucket = Math.max(1, ...starChartData.map((d) => d.value));
  const visibleReviews = showAll ? reviews : reviews.slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Place hero */}
      <Card>
        <CardContent className="p-6 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <h3 className="text-xl font-bold">{place.title}</h3>
              {place.categoryName && (
                <Badge variant="outline" className="text-[11px]">{place.categoryName}</Badge>
              )}
            </div>
            {place.totalScore !== null && (
              <div className="text-right shrink-0">
                <div className="flex items-center gap-1.5 justify-end">
                  <Star className="w-5 h-5 fill-yellow-500 text-yellow-500" />
                  <span className="text-2xl font-bold">{place.totalScore.toFixed(1)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {place.reviewsCountOnGoogle.toLocaleString("pt-BR")} avaliações no Google
                </p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground pt-2">
            {place.address && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4" />
                {place.address}
              </span>
            )}
            {place.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="w-4 h-4" />
                {place.phone}
              </span>
            )}
            {place.website && (
              <a href={place.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-primary">
                <Globe className="w-4 h-4" />
                Site
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {place.url && (
              <a href={place.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-primary">
                <Star className="w-4 h-4" />
                Ver no Google Maps
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard
          icon={<MessageSquare className="w-4 h-4" />}
          value={String(metrics.reviewsScraped)}
          label="Avaliações coletadas"
        />
        <MetricCard
          icon={<Star className="w-4 h-4" />}
          value={metrics.averageRating !== null ? metrics.averageRating.toFixed(2) : "—"}
          label="Média (coletadas)"
          accent
        />
        <MetricCard
          icon={<MessageSquare className="w-4 h-4" />}
          value={metrics.reviewsScraped > 0
            ? `${Math.round((metrics.textReviewCount / metrics.reviewsScraped) * 100)}%`
            : "—"}
          label="Com texto"
        />
        <MetricCard
          icon={<Reply className="w-4 h-4" />}
          value={`${metrics.ownerReplyRate}%`}
          label="Resposta do dono"
        />
      </div>

      {/* Star distribution */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Distribuição de estrelas</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={starChartData} layout="vertical" margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
              <XAxis type="number" domain={[0, maxStarBucket]} stroke={BRAND.secondary} fontSize={12} />
              <YAxis type="category" dataKey="label" stroke={BRAND.secondary} fontSize={12} width={40} />
              <Tooltip
                cursor={{ fill: "rgba(0,0,0,0.04)" }}
                contentStyle={{ fontSize: 12, borderRadius: 8 }}
                formatter={(v: number) => [v, "Avaliações"]}
              />
              <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                {starChartData.map((entry, i) => (
                  <Cell
                    key={i}
                    fill={
                      entry.label === "5★" ? "#10B981"
                      : entry.label === "4★" ? "#84CC16"
                      : entry.label === "3★" ? "#F59E0B"
                      : entry.label === "2★" ? "#F97316"
                      : "#EF4444"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Reviews list */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-medium">
            Avaliações ({reviews.length})
          </CardTitle>
          {reviews.length > 10 && (
            <Button variant="outline" size="sm" onClick={() => setShowAll((s) => !s)}>
              {showAll ? "Mostrar menos" : `Ver todas (${reviews.length})`}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {visibleReviews.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Nenhuma avaliação coletada.
            </p>
          ) : (
            visibleReviews.map((r, i) => <ReviewCard key={i} review={r} />)
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  icon, value, label, accent,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  accent?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-4 space-y-1">
        <div className={`flex items-center gap-1.5 text-xs ${accent ? "text-primary" : "text-muted-foreground"}`}>
          {icon}
          <span className="uppercase tracking-wide font-medium">{label}</span>
        </div>
        <p className={`text-2xl font-bold ${accent ? "text-primary" : ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function ReviewCard({ review }: { review: ReviewItem }) {
  return (
    <div className="p-4 rounded-lg border bg-card space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
            <UserIcon className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{review.reviewerName || "Anônimo"}</p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <StarRow stars={review.stars} size={12} />
              {review.publishedAt && <span>· {formatDate(review.publishedAt)}</span>}
            </div>
          </div>
        </div>
        {review.url && (
          <a
            href={review.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-muted-foreground hover:text-primary shrink-0 flex items-center gap-1"
          >
            Ver
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      {review.text && (
        <p className="text-sm text-foreground/85 whitespace-pre-line leading-relaxed">
          {review.text}
        </p>
      )}
      {review.ownerResponse && (
        <div className="mt-2 pl-3 border-l-2 border-primary/40 bg-primary/5 rounded-r-md p-3">
          <p className="text-xs font-semibold text-primary mb-1 flex items-center gap-1.5">
            <Reply className="w-3 h-3" />
            Resposta do dono
          </p>
          <p className="text-sm text-foreground/85 whitespace-pre-line leading-relaxed">
            {review.ownerResponse}
          </p>
        </div>
      )}
    </div>
  );
}
