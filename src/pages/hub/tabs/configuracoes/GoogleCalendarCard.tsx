import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SkeletonLines } from "@/components/shared/Skeletons";
import { CalendarDays, CheckCircle2, Loader2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { captureError } from "@/lib/sentry";
import { useConnectGoogleCalendar } from "@/hooks/core/useConnectGoogleCalendar";

const googleCalendarConnectionKey = (userId: string | undefined) =>
  ["staff-google-calendar", userId] as const;

export function GoogleCalendarCard({ className }: { className?: string }) {
  const { user, isStaff } = useAuthContext();
  const queryClient = useQueryClient();

  const { data: connection, isLoading } = useQuery({
    queryKey: googleCalendarConnectionKey(user?.id),
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from("staff_profiles")
        .select("google_calendar_id, google_calendar_connected")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id && isStaff,
  });

  const { connect, isConnecting } = useConnectGoogleCalendar({
    invalidateOnClose: [
      googleCalendarConnectionKey(user?.id),
      ["consultant-profile", user?.id],
      ["core", "agenda", "my-gcal-connection", user?.id],
    ],
  });

  const isConnected = connection?.google_calendar_connected === true;
  const calendarId = connection?.google_calendar_id || "";

  const handleDisconnect = async () => {
    if (!user?.id) return;
    try {
      const { error } = await supabase
        .from("staff_profiles")
        .update({
          google_refresh_token: null,
          google_calendar_id: null,
          google_calendar_connected: false,
        } as any)
        .eq("id", user.id);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: googleCalendarConnectionKey(user.id) });
      queryClient.invalidateQueries({ queryKey: ["consultant-profile"] });
      queryClient.invalidateQueries({ queryKey: ["core", "agenda", "my-gcal-connection", user.id] });
      toast.success("Google Calendar desconectado.");
    } catch (error) {
      captureError(error, { source: "GoogleCalendarCard", operation: "disconnectGoogle" });
      toast.error("Erro ao desconectar");
    }
  };

  if (!isStaff) return null;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarDays className="w-4 h-4" />
          Google Calendar
        </CardTitle>
        <CardDescription>
          Conecte seu Google Calendar para receber os convites das reuniões e ver sua agenda no CORE
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <SkeletonLines lines={2} label="Carregando conexão com o Google Calendar" />
        ) : isConnected ? (
          <div className="space-y-4">
            <Alert>
              <CheckCircle2 className="h-4 w-4 text-primary" />
              <AlertTitle className="text-sm">Conectado</AlertTitle>
              <AlertDescription className="text-xs">
                Google Calendar conectado como <strong>{calendarId}</strong>.
                Os eventos das suas reuniões aparecem no seu calendário com link do Google Meet.
              </AlertDescription>
            </Alert>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDisconnect}
              className="gap-2 text-destructive hover:text-destructive"
            >
              <Unlink className="h-4 w-4" />
              Desconectar
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Conecte sua conta Google do domínio brleducacao.com.br para que os eventos das suas
              reuniões sejam criados automaticamente no seu calendário com link do Google Meet.
            </p>
            <Button onClick={() => void connect()} disabled={isConnecting} className="gap-2">
              {isConnecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CalendarDays className="h-4 w-4" />
              )}
              Conectar Google Calendar
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
