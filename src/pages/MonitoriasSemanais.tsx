import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Calendar,
  Clock,
  Video,
  CheckCircle2,
  ExternalLink,
  Download,
  Lock,
} from "lucide-react";
import { useMonitoriaNps } from "@/hooks/useMonitoriaNps";
import { MonitoriaNpsSurvey } from "@/components/monitoria/MonitoriaNpsSurvey";
import { downloadMonitoriaFile, getMonitoriaFileUrl } from "@/lib/storage-monitorias";

const BORDEAUX = "#93000E";
const GREY = "#686868";

function getInitials(name: string): string {
  return name.split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

function formatSessionDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}`;
}

const MonitoriasSemanais = () => {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [showConfirmarDialog, setShowConfirmarDialog] = useState(false);
  const [showNpsSurvey, setShowNpsSurvey] = useState(false);

  // Fetch current active monitoria
  const { data: monitoriaSemanal, isLoading } = useQuery({
    queryKey: ["monitoria-semanal"],
    queryFn: async () => {
      const today = new Date().toISOString().split("T")[0];
      const { data: current } = await supabase
        .schema('vanguard')
        .from("monitorias" as any)
        .select("*")
        .lte("data", today)
        .gte("data", new Date(Date.now() - 6 * 86400000).toISOString().split("T")[0])
        .order("data", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (current) return current;
      const { data: next } = await supabase
        .schema('vanguard')
        .from("monitorias" as any)
        .select("*")
        .gt("data", today)
        .order("data", { ascending: true })
        .limit(1)
        .maybeSingle();
      return next;
    },
  });

  const { data: apresentador } = useQuery({
    queryKey: ["monitoria-apresentador", monitoriaSemanal?.apresentador_id],
    queryFn: async () => {
      if (!monitoriaSemanal?.apresentador_id) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, bio")
        .eq("id", monitoriaSemanal.apresentador_id)
        .maybeSingle();
      if (error) return null;
      return data;
    },
    enabled: !!monitoriaSemanal?.apresentador_id,
  });

  const { data: monitoriaImageUrl } = useQuery({
    queryKey: ["monitoria-image", monitoriaSemanal?.imagem_url],
    queryFn: () => getMonitoriaFileUrl(monitoriaSemanal!.imagem_url),
    enabled: !!monitoriaSemanal?.imagem_url,
  });

  const { data: presencaRow } = useQuery({
    queryKey: ["monitoria-presenca", monitoriaSemanal?.id, user?.id],
    queryFn: async () => {
      if (!monitoriaSemanal?.id || !user?.id) return null;
      const { data, error } = await supabase
        .schema('vanguard')
        .from("monitoria_presencas")
        .select("id")
        .eq("monitoria_id", monitoriaSemanal.id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!monitoriaSemanal?.id && !!user?.id,
  });

  const presencaConfirmada = !!presencaRow;

  const handleConfirmarPresenca = async () => {
    if (!monitoriaSemanal?.id || !user?.id) return;
    await supabase
      .schema('vanguard')
      .from("monitoria_presencas")
      .insert({ monitoria_id: monitoriaSemanal.id, user_id: user.id });
    queryClient.invalidateQueries({ queryKey: ["monitoria-presenca", monitoriaSemanal.id, user.id] });
    setShowConfirmarDialog(false);
  };

  const { hasCompleted: hasMonitoriaNps } = useMonitoriaNps(monitoriaSemanal?.id);

  const isMaterialReleased = !!monitoriaSemanal?.material_released;
  const hasMaterial = !!monitoriaSemanal?.material_path;
  const isDownloadAvailable = hasMonitoriaNps && isMaterialReleased && hasMaterial;

  if (isLoading) {
    return (
      <div className="space-y-4 animate-fade-in">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: "#1a1a1a" }}>
          Monitorias Semanais
        </h1>
        <p className="mt-1 text-sm" style={{ color: "#888" }}>
          Acompanhe a monitoria da semana e baixe o material após responder o NPS.
        </p>
      </div>

      {monitoriaSemanal ? (() => {
        const formattedDate = formatSessionDate(monitoriaSemanal.data);
        const formattedTime = monitoriaSemanal.horario?.slice(0, 5);
        return (
          <>
            <div className="flex flex-col md:flex-row gap-4" style={{ minHeight: 620, maxWidth: "calc(100% - 160px)" }}>
              {/* Left card — Image */}
              <Card className="overflow-hidden border-0 shadow-lg flex-1">
                <div className="relative w-full h-72 md:h-full">
                  <img
                    src={monitoriaImageUrl || ""}
                    alt={monitoriaSemanal.tema}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(to top, rgba(0,0,0,0.5) 0%, transparent 50%)",
                    }}
                  />
                  <div className="absolute top-4 left-4">
                    <Badge
                      className="text-white text-xs font-semibold px-3 py-1"
                      style={{ backgroundColor: BORDEAUX }}
                    >
                      Monitoria Semanal
                    </Badge>
                  </div>
                </div>
              </Card>

              {/* Right card — Info */}
              <Card className="border-0 shadow-lg flex-1">
                <CardContent className="p-8 flex flex-col h-full">
                  <h2 className="text-2xl font-bold leading-tight w-full mb-2" style={{ color: "#1a1a1a" }}>
                    {monitoriaSemanal.tema}
                  </h2>
                  <div className="flex flex-col justify-evenly flex-1">
                    <p className="text-base leading-relaxed w-full text-justify" style={{ color: GREY }}>
                      {monitoriaSemanal.descricao}
                    </p>

                    <div className="flex gap-3 w-full">
                      <span
                        className="flex items-center gap-2 text-base font-bold rounded-lg px-4 py-2 flex-1"
                        style={{ backgroundColor: BORDEAUX + "10", color: BORDEAUX }}
                      >
                        <Calendar className="h-5 w-5 shrink-0" />
                        {formattedDate}
                      </span>
                      <span
                        className="flex items-center gap-2 text-base font-bold rounded-lg px-4 py-2 flex-1"
                        style={{ backgroundColor: BORDEAUX + "10", color: BORDEAUX }}
                      >
                        <Clock className="h-5 w-5 shrink-0" />
                        {formattedTime}
                      </span>
                    </div>

                    {apresentador && (
                      <div className="w-full rounded-lg px-4 py-3" style={{ backgroundColor: "#f9f9f9" }}>
                        <div className="flex items-center gap-4">
                          <Avatar className="h-14 w-14 border-2 shrink-0" style={{ borderColor: BORDEAUX + "30" }}>
                            <AvatarImage src={apresentador.avatar_url || undefined} />
                            <AvatarFallback
                              className="text-lg font-semibold"
                              style={{ backgroundColor: BORDEAUX + "15", color: BORDEAUX }}
                            >
                              {getInitials(apresentador.full_name || "?")}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-base font-bold" style={{ color: "#1a1a1a" }}>
                              {apresentador.full_name}
                            </p>
                            <p className="text-sm" style={{ color: GREY }}>Apresentadora</p>
                          </div>
                        </div>
                        {apresentador.bio && (
                          <p className="text-sm leading-relaxed text-justify mt-3" style={{ color: GREY }}>
                            {apresentador.bio}
                          </p>
                        )}
                      </div>
                    )}

                    {/* CTA — manual release by CS gates the download */}
                    {isMaterialReleased && hasMaterial ? (
                      isDownloadAvailable ? (
                        <Button
                          size="lg"
                          className="gap-2 text-white w-full"
                          style={{ backgroundColor: BORDEAUX }}
                          onClick={() => downloadMonitoriaFile(monitoriaSemanal.material_path)}
                        >
                          <Download className="h-5 w-5" />
                          Baixar Material
                        </Button>
                      ) : (
                        <Button
                          className="gap-2 w-full text-white text-lg py-6"
                          style={{ backgroundColor: BORDEAUX }}
                          onClick={() => setShowNpsSurvey(true)}
                        >
                          <CheckCircle2 className="h-6 w-6" />
                          Responder NPS e Baixar Material
                        </Button>
                      )
                    ) : presencaConfirmada ? (
                      monitoriaSemanal.link ? (
                        <Button
                          size="lg"
                          className="gap-2 text-white w-full"
                          style={{ backgroundColor: BORDEAUX }}
                          onClick={() => window.open(monitoriaSemanal.link, "_blank")}
                        >
                          <Video className="h-5 w-5" />
                          Entrar na Monitoria
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      ) : (
                        <p className="text-sm text-center" style={{ color: "#888" }}>
                          O link da monitoria ainda não foi disponibilizado.
                        </p>
                      )
                    ) : (
                      <Button
                        className="gap-2 w-full text-white text-lg py-6"
                        style={{ backgroundColor: BORDEAUX }}
                        onClick={() => setShowConfirmarDialog(true)}
                      >
                        <CheckCircle2 className="h-6 w-6" />
                        Confirmar Presença
                      </Button>
                    )}

                    {/* Hint when material exists but is still locked by CS */}
                    {hasMaterial && !isMaterialReleased && presencaConfirmada && (
                      <div className="flex items-center justify-center gap-2 text-xs" style={{ color: GREY }}>
                        <Lock className="h-3.5 w-3.5" />
                        O material será liberado pelo CS após a sessão.
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            <AlertDialog open={showConfirmarDialog} onOpenChange={setShowConfirmarDialog}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Confirmar presença</AlertDialogTitle>
                  <AlertDialogDescription>
                    Deseja confirmar sua presença na monitoria{" "}
                    <strong>{monitoriaSemanal.tema}</strong> no dia{" "}
                    {formattedDate} às {formattedTime}?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    style={{ backgroundColor: BORDEAUX }}
                    onClick={handleConfirmarPresenca}
                  >
                    Confirmar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {showNpsSurvey && (
              <div className="fixed inset-0 z-50 bg-background">
                <MonitoriaNpsSurvey
                  monitoriaId={monitoriaSemanal.id}
                  onComplete={() => setShowNpsSurvey(false)}
                />
              </div>
            )}
          </>
        );
      })() : (
        <Card className="border-0 shadow-sm">
          <CardContent className="py-16 flex flex-col items-center gap-3">
            <Calendar className="h-10 w-10" style={{ color: BORDEAUX + "40" }} />
            <h3 className="text-lg font-semibold" style={{ color: "#1a1a1a" }}>
              Nenhuma monitoria agendada
            </h3>
            <p className="text-sm text-center max-w-md" style={{ color: GREY }}>
              No momento não há monitorias semanais programadas. Fique atento, em breve uma nova monitoria será disponibilizada.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default MonitoriasSemanais;
