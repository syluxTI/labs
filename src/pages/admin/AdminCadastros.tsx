import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, XCircle, Video, Loader2 } from "lucide-react";
import { CadastrosTable } from "@/components/cadastros/CadastrosTable";

export default function AdminCadastros() {
  const [reemitResults, setReemitResults] = useState<Record<string, 'pending' | 'success' | 'error'>>({});

  // Sessions without meeting URL — Admin-only utility kept on this page.
  const { data: sessionsWithoutLink = [], refetch: refetchSessions } = useQuery({
    queryKey: ["sessions-without-link"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("id, session_date, start_time, end_time, status, company:companies(name, trading_name), consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)")
        .is("meeting_url", null)
        .in("status", ["scheduled", "confirmed"])
        .order("session_date", { ascending: true });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const handleReemitAll = async () => {
    const ids = sessionsWithoutLink.map((s: any) => s.id);
    const results: Record<string, 'pending' | 'success' | 'error'> = {};
    ids.forEach((id: string) => { results[id] = 'pending'; });
    setReemitResults({ ...results });

    for (const id of ids) {
      try {
        const { data, error } = await supabase.functions.invoke('create-calendar-event', {
          body: { session_id: id },
        });
        if (error || data?.error) {
          results[id] = 'error';
          console.error(`[Reemit] ${id}:`, error || data?.error);
        } else {
          results[id] = 'success';
        }
      } catch (e) {
        results[id] = 'error';
        console.error(`[Reemit] ${id}:`, e);
      }
      setReemitResults({ ...results });
    }

    const successCount = Object.values(results).filter(v => v === 'success').length;
    const errorCount = Object.values(results).filter(v => v === 'error').length;
    if (successCount > 0) toast.success(`${successCount} evento(s) criado(s) com sucesso!`);
    if (errorCount > 0) toast.error(`${errorCount} evento(s) falharam. Verifique os logs.`);
    refetchSessions();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Cadastros</h1>
        <p className="text-muted-foreground">
          Libere o acesso de cada cliente, produto a produto.
        </p>
      </div>

      {sessionsWithoutLink.length > 0 && (
        <Card className="border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Video className="h-4 w-4" />
                  Sessões sem link do Google Meet
                </CardTitle>
                <CardDescription>
                  {sessionsWithoutLink.length} sessão(ões) agendada(s) sem evento no Google Calendar
                </CardDescription>
              </div>
              <Button className="bg-[#93000E] hover:bg-[#7a000b] text-white" onClick={handleReemitAll} disabled={Object.values(reemitResults).some(v => v === 'pending')}>
                {Object.values(reemitResults).some(v => v === 'pending') && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Criar Eventos
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="space-y-1 text-sm">
              {sessionsWithoutLink.map((s: any) => (
                <div key={s.id} className="flex items-center gap-2 text-muted-foreground">
                  {reemitResults[s.id] === 'success' && <CheckCircle className="h-3.5 w-3.5 text-green-600" />}
                  {reemitResults[s.id] === 'error' && <XCircle className="h-3.5 w-3.5 text-destructive" />}
                  {reemitResults[s.id] === 'pending' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {!reemitResults[s.id] && <span className="w-3.5" />}
                  <span>{format(new Date(s.session_date + 'T12:00:00'), "dd/MM")} {s.start_time?.slice(0,5)}</span>
                  <span>•</span>
                  <span>{s.company?.trading_name || s.company?.name}</span>
                  <span className="text-xs">({s.consultant?.full_name})</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <CadastrosTable
        invalidateOnGrant={[["pending-cadastros-count"], ["pending-cadastros-count-cs"]]}
      />
    </div>
  );
}
