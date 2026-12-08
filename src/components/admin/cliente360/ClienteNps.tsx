import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { MessageSquareHeart, ThumbsUp, Star, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface ClienteNpsProps {
  companyId: string;
}

type NpsSurveyRow = {
  id: string;
  survey_type: string;
  program_indication: number;
  consultoria: number | null;
  feedback: string | null;
  consultant_id: string | null;
  consulting_session_id: string | null;
  monitoria_id: string | null;
  created_at: string;
};

const SURVEY_TYPE_ORDER: Record<string, number> = {
  consulting: 1,
  okr_1: 2,
  okr_2: 3,
  okr_3: 4,
  okr_4: 5,
  okr_5: 6,
  reuniao_final: 7,
  monitoria: 8,
};

function NpsCategory({ score }: { score: number }) {
  if (score >= 9) return <Badge className="bg-[#93000E]/10 text-[#93000E] hover:bg-[#93000E]/10 text-sm">Promotor</Badge>;
  if (score >= 7) return <Badge className="bg-[#686868]/10 text-muted-foreground hover:bg-[#686868]/10 text-sm">Neutro</Badge>;
  return <Badge className="bg-red-100 text-red-700 hover:bg-red-100 text-sm">Detrator</Badge>;
}

function ScoreDisplay({ score, label }: { score: number; label: string }) {
  const color =
    score >= 9
      ? "text-[#93000E] bg-[#93000E]/10"
      : score >= 7
        ? "text-muted-foreground bg-[#686868]/10"
        : score >= 5
          ? "text-muted-foreground bg-[#686868]/10"
          : "text-red-600 bg-red-50";

  return (
    <div className="flex flex-col items-center gap-2">
      <div className={cn("w-20 h-20 rounded-2xl flex items-center justify-center text-3xl font-bold", color)}>
        {score}
      </div>
      <span className="text-sm text-muted-foreground text-center">{label}</span>
    </div>
  );
}

function ScoreDots({ value }: { value: number | null }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: 11 }, (_, i) => (
        <div
          key={i}
          className={cn(
            "w-8 h-8 rounded text-sm font-semibold flex items-center justify-center",
            value !== null && i === value
              ? "bg-[#93000E] text-white"
              : "bg-muted text-muted-foreground/40",
          )}
        >
          {i}
        </div>
      ))}
    </div>
  );
}

function getSurveyMeta(
  surveyType: string,
  faseNome?: string | null,
): { title: string; q1: string; q2: string; satisfactionLabel: string } {
  if (surveyType === "consulting") {
    return {
      title: "Devolutiva",
      q1: "Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega?",
      q2: "Em uma escala de 0 a 10, o quão satisfeito você ficou com a consultoria que recebeu?",
      satisfactionLabel: "Satisfação com a consultoria",
    };
  }
  if (surveyType === "reuniao_final") {
    return {
      title: "Reunião Final",
      q1: "Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega após concluir todo o ciclo?",
      q2: "Em uma escala de 0 a 10, o quão satisfeito você ficou com a reunião final de fechamento do ciclo da consultoria?",
      satisfactionLabel: "Satisfação com a reunião final",
    };
  }
  if (surveyType === "monitoria") {
    return {
      title: "Monitoria Semanal",
      q1: "Em uma escala de 0 a 10, qual a probabilidade de você indicar a monitoria para um colega?",
      q2: "",
      satisfactionLabel: "",
    };
  }
  const krMatch = surveyType.match(/^okr_(\d)$/);
  if (krMatch) {
    const krNumber = parseInt(krMatch[1], 10);
    const krLabel = faseNome ? `KR ${krNumber} — ${faseNome}` : `KR ${krNumber}`;
    return {
      title: krLabel,
      q1: `Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega após executar o ${krLabel}?`,
      q2: `Em uma escala de 0 a 10, o quão satisfeito você ficou com o processo de execução do ${krLabel}?`,
      satisfactionLabel: `Satisfação com o KR ${krNumber}`,
    };
  }
  return { title: surveyType, q1: "", q2: "", satisfactionLabel: "Satisfação" };
}

function SurveyCard({ survey, faseNome }: { survey: NpsSurveyRow; faseNome?: string | null }) {
  const meta = getSurveyMeta(survey.survey_type, faseNome);
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageSquareHeart className="w-5 h-5" />
            {meta.title}
          </CardTitle>
          <div className="flex items-center gap-2">
            <NpsCategory score={survey.program_indication} />
            <span className="text-sm text-muted-foreground">
              {format(new Date(survey.created_at), "dd/MM/yyyy", { locale: ptBR })}
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex justify-center gap-12">
          <ScoreDisplay score={survey.program_indication} label="Indicaria para um amigo?" />
          {survey.consultoria !== null && (
            <ScoreDisplay score={survey.consultoria} label={meta.satisfactionLabel} />
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border p-4 space-y-3">
            <div className="flex items-center gap-2 text-base font-medium">
              <ThumbsUp className="w-5 h-5 text-[#93000E]" />
              Probabilidade de indicar o Vanguard
            </div>
            <p className="text-sm text-muted-foreground">{meta.q1}</p>
            <ScoreDots value={survey.program_indication} />
          </div>

          {survey.consultoria !== null && meta.q2 && (
            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center gap-2 text-base font-medium">
                <Star className="w-5 h-5 text-[#93000E]" />
                {meta.satisfactionLabel}
              </div>
              <p className="text-sm text-muted-foreground">{meta.q2}</p>
              <ScoreDots value={survey.consultoria} />
            </div>
          )}

          {survey.feedback && (
            <div className="rounded-lg border p-4 space-y-3">
              <div className="flex items-center gap-2 text-base font-medium">
                <MessageCircle className="w-5 h-5 text-[#93000E]" />
                Feedback
              </div>
              <blockquote className="border-l-2 border-[#93000E]/30 pl-3 text-base italic">
                {survey.feedback}
              </blockquote>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function ClienteNps({ companyId }: ClienteNpsProps) {
  const { data: surveys, isLoading } = useQuery({
    queryKey: ["admin-nps-surveys", companyId],
    queryFn: async (): Promise<NpsSurveyRow[]> => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("id, survey_type, program_indication, consultoria, feedback, consultant_id, consulting_session_id, monitoria_id, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as NpsSurveyRow[];
    },
    enabled: !!companyId,
  });

  // Resolve KR names from the most recent devolutiva session's implementation_timeline
  const { data: timeline } = useQuery({
    queryKey: ["admin-nps-timeline", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select("implementation_timeline")
        .eq("company_id", companyId)
        .eq("session_type", "devolutiva")
        .not("implementation_timeline", "is", null)
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      const fases = (data?.implementation_timeline as any)?.report?.fases as
        | Array<{ fase: number; nome: string }>
        | undefined;
      const map: Record<number, string> = {};
      (fases || []).forEach((f) => {
        map[f.fase] = f.nome;
      });
      return map;
    },
    enabled: !!companyId,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!surveys || surveys.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageSquareHeart className="w-5 h-5" />
            Pesquisas NPS
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">
            <MessageSquareHeart className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-base">O cliente ainda não respondeu nenhuma pesquisa NPS.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const ordered = [...surveys].sort((a, b) => {
    const oa = SURVEY_TYPE_ORDER[a.survey_type] ?? 99;
    const ob = SURVEY_TYPE_ORDER[b.survey_type] ?? 99;
    if (oa !== ob) return oa - ob;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  return (
    <div className="space-y-4">
      {ordered.map((survey) => {
        const krMatch = survey.survey_type.match(/^okr_(\d)$/);
        const faseNome = krMatch ? timeline?.[parseInt(krMatch[1], 10)] : null;
        return <SurveyCard key={survey.id} survey={survey} faseNome={faseNome} />;
      })}
    </div>
  );
}
