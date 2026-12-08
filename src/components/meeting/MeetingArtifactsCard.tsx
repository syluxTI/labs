import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Video,
  FileText,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { RecordingStatus, TranscriptStatus } from "@/hooks/useConsulting";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface MeetingArtifactsCardProps {
  sessionId: string;
  recordingStatus: RecordingStatus | null;
  recordingUrl: string | null;
  transcriptStatus: TranscriptStatus | null;
  transcriptText: string | null;
  showManualFetch?: boolean;
  onRefresh?: () => void;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon?: React.ElementType }> = {
  pending: { label: "Aguardando processamento", color: "bg-amber-500/20 text-amber-700", icon: Loader2 },
  processing: { label: "Processando...", color: "bg-blue-500/20 text-blue-700", icon: Loader2 },
  ready: { label: "Disponível", color: "bg-emerald-500/20 text-emerald-700" },
  failed: { label: "Falha", color: "bg-red-500/20 text-red-700", icon: AlertCircle },
  not_available: { label: "Não disponível", color: "bg-slate-500/20 text-slate-700" },
};

export function MeetingArtifactsCard({
  sessionId,
  recordingStatus,
  recordingUrl,
  transcriptStatus,
  transcriptText,
  showManualFetch = false,
  onRefresh,
}: MeetingArtifactsCardProps) {
  const [transcriptExpanded, setTranscriptExpanded] = useState(false);
  const [fetching, setFetching] = useState(false);
  const { toast } = useToast();

  // Don't render if no recording/transcript data exists
  if (!recordingStatus && !transcriptStatus) return null;

  const recConfig = recordingStatus ? STATUS_CONFIG[recordingStatus] : null;
  const transConfig = transcriptStatus ? STATUS_CONFIG[transcriptStatus] : null;

  const handleManualFetch = async () => {
    setFetching(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-meeting-artifacts", {
        body: { session_id: sessionId },
      });
      if (error) throw error;
      toast({
        title: "Artefatos atualizados",
        description: `Gravação: ${data?.results?.[0]?.recording_status || "N/A"} | Transcrição: ${data?.results?.[0]?.transcript_status || "N/A"}`,
      });
      onRefresh?.();
    } catch (err) {
      toast({
        title: "Erro ao buscar artefatos",
        description: String(err),
        variant: "destructive",
      });
    } finally {
      setFetching(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Video className="w-4 h-4" />
            Gravação e Transcrição
          </CardTitle>
          {showManualFetch && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={handleManualFetch}
              disabled={fetching}
            >
              {fetching ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <RefreshCw className="h-3 w-3 mr-1" />}
              Buscar Gravação
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Recording */}
        {recConfig && (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Video className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Gravação</span>
              <Badge className={cn("text-xs", recConfig.color)}>
                {recConfig.icon && recordingStatus !== "ready" && (
                  <recConfig.icon className={cn("h-3 w-3 mr-1", recordingStatus === "processing" || recordingStatus === "pending" ? "animate-spin" : "")} />
                )}
                {recConfig.label}
              </Badge>
            </div>
            {recordingStatus === "ready" && recordingUrl && (
              <Button variant="outline" size="sm" className="h-7" asChild>
                <a href={recordingUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3 w-3 mr-1" />
                  Assistir
                </a>
              </Button>
            )}
          </div>
        )}

        {/* Transcript */}
        {transConfig && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Transcrição</span>
                <Badge className={cn("text-xs", transConfig.color)}>
                  {transConfig.icon && transcriptStatus !== "ready" && (
                    <transConfig.icon className={cn("h-3 w-3 mr-1", transcriptStatus === "processing" || transcriptStatus === "pending" ? "animate-spin" : "")} />
                  )}
                  {transConfig.label}
                </Badge>
              </div>
              {transcriptStatus === "ready" && transcriptText && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7"
                  onClick={() => setTranscriptExpanded(!transcriptExpanded)}
                >
                  {transcriptExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>
              )}
            </div>

            {transcriptExpanded && transcriptText && (
              <div className="bg-muted/50 rounded-lg p-4 max-h-96 overflow-y-auto">
                <pre className="text-xs whitespace-pre-wrap font-mono leading-relaxed">
                  {transcriptText}
                </pre>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
