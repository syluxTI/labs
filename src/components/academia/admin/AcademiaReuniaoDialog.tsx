import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarClock, Check, Loader2, Video, X } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { minutosEntre, somarMinutos } from "@/lib/academia/agenda-grid";
import { useReabrirAta } from "@/hooks/academia/useAcademiaAta";
import {
  useCancelarReuniaoAcademia,
  useMarcarComparecimento,
  useRemarcarReuniaoAcademia,
  type ReuniaoDaAgenda,
} from "@/hooks/academia/useAcademiaAgenda";

/**
 * A reunião por inteiro, e tudo o que a equipe pode fazer com ela.
 *
 * Antes desta tela não havia caminho NENHUM: uma devolutiva marcada no horário
 * errado só saía do ar por SQL na mão, e uma que já tinha acontecido ficava
 * `scheduled` para sempre porque ninguém tinha onde dizer se o aluno apareceu.
 *
 * Remarcar mora aqui dentro, e não numa rota separada como no CORE, porque a
 * Academia não tem grade de disponibilidade para a equipe escolher: quem remarca
 * digita o horário. Uma rota inteira para dois campos seria cerimônia.
 */

const DURACOES = [
  { valor: "30", rotulo: "30 minutos" },
  { valor: "60", rotulo: "1 hora" },
  { valor: "90", rotulo: "1h30" },
];

const STATUS_ROTULO: Record<string, string> = {
  scheduled: "Marcada",
  confirmed: "Confirmada",
  completed: "Realizada",
  cancelled: "Cancelada",
  no_show: "Não compareceu",
};

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  // `min-w-0` porque DialogContent é grid, e item de grid tem min-width auto:
  // sem isto um e-mail longo estoura a borda do modal.
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 text-sm min-w-0">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

export function AcademiaReuniaoDialog({
  reuniao,
  onOpenChange,
}: {
  reuniao: ReuniaoDaAgenda | null;
  onOpenChange: (aberto: boolean) => void;
}) {
  const cancelar = useCancelarReuniaoAcademia();
  const remarcar = useRemarcarReuniaoAcademia();
  const comparecimento = useMarcarComparecimento();
  const reabrirAta = useReabrirAta();

  const [remarcando, setRemarcando] = useState(false);
  const [data, setData] = useState("");
  const [hora, setHora] = useState("");
  const [duracao, setDuracao] = useState("60");
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false);

  // Recarrega a cada reunião aberta, senão a segunda abre com os campos da
  // primeira — e salvar moveria a reunião errada.
  useEffect(() => {
    if (!reuniao) return;
    setRemarcando(false);
    setData(reuniao.session_date);
    setHora(reuniao.start_time.slice(0, 5));
    const d = minutosEntre(reuniao.start_time, reuniao.end_time);
    setDuracao(DURACOES.some((x) => x.valor === String(d)) ? String(d) : "60");
  }, [reuniao]);

  if (!reuniao) return null;

  const cancelada = reuniao.status === "cancelled";
  const passou = reuniao.session_date < format(new Date(), "yyyy-MM-dd");
  const ocupado =
    cancelar.isPending || remarcar.isPending || comparecimento.isPending || reabrirAta.isPending;

  const fim = somarMinutos(hora || "00:00", Number(duracao));
  const mudou = data !== reuniao.session_date || hora !== reuniao.start_time.slice(0, 5)
    || fim !== reuniao.end_time.slice(0, 5);

  const confirmarRemarcacao = () => {
    remarcar.mutate(
      { meetingId: reuniao.id, sessionDate: data, startTime: hora, endTime: fim },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <>
      <Dialog open={!!reuniao} onOpenChange={(a) => !ocupado && onOpenChange(a)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="break-words">
              {reuniao.aluno_nome || "Aluno"}
            </DialogTitle>
            <DialogDescription>
              {reuniao.kind === "devolutiva"
                ? "Devolutiva do diagnóstico"
                : reuniao.kind === "conclusao"
                  ? "Conversa de conclusão"
                  : reuniao.title}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap gap-1.5">
            <Badge variant={cancelada ? "destructive" : "secondary"}>
              {STATUS_ROTULO[reuniao.status] ?? reuniao.status}
            </Badge>
            {reuniao.was_rescheduled ? <Badge variant="outline">Remarcada</Badge> : null}
            {reuniao.attendance_answer === "attended" ? (
              <Badge variant="outline" className="border-emerald-500/40 text-emerald-600">
                Compareceu
              </Badge>
            ) : null}
            {reuniao.ata_status === "approved" ? (
              <Badge variant="outline">Ata aprovada</Badge>
            ) : reuniao.ata_status === "draft" ? (
              <Badge variant="outline" className="border-amber-500/40 text-amber-600">
                Ata em revisão
              </Badge>
            ) : null}
          </div>

          <div className="rounded-md border border-border p-3 space-y-2">
            <Linha rotulo="Empresa">{reuniao.empresa || "—"}</Linha>
            <Linha rotulo="E-mail">{reuniao.aluno_email || "—"}</Linha>
            <Linha rotulo={reuniao.kind === "cs" ? "Responsável" : "Consultor"}>
              {reuniao.professor_nome || "—"}
            </Linha>
            {reuniao.convidado_nome ? (
              <Linha rotulo="Convidado">{reuniao.convidado_nome}</Linha>
            ) : null}
            <Linha rotulo="Data">
              {format(parseISO(reuniao.session_date), "EEEE, dd 'de' MMMM 'de' yyyy", {
                locale: ptBR,
              })}
            </Linha>
            <Linha rotulo="Horário">
              {reuniao.start_time.slice(0, 5)} – {reuniao.end_time.slice(0, 5)}
            </Linha>
            {reuniao.meeting_url ? (
              <Linha rotulo="Meet">
                <a
                  href={reuniao.meeting_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline break-all"
                >
                  {reuniao.meeting_url}
                </a>
              </Linha>
            ) : null}
          </div>

          {/* O comparecimento só faz sentido depois que a reunião passou. Antes
              disso o botão convidaria a responder o que ainda não aconteceu. */}
          {passou && !cancelada ? (
            <div className="rounded-md border border-border p-3 space-y-2">
              <p className="text-sm font-medium">O aluno compareceu?</p>
              {reuniao.attendance_answer ? (
                <p className="text-xs text-muted-foreground">
                  Já respondido:{" "}
                  {reuniao.attendance_answer === "attended" ? "compareceu" : "não compareceu"}. Dá
                  para corrigir clicando de novo.
                </p>
              ) : null}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={reuniao.attendance_answer === "attended" ? "default" : "outline"}
                  disabled={ocupado}
                  onClick={() =>
                    comparecimento.mutate({ meetingId: reuniao.id, compareceu: true })
                  }
                >
                  <Check className="mr-1.5 h-4 w-4" />
                  Compareceu
                </Button>
                <Button
                  size="sm"
                  variant={reuniao.attendance_answer === "no_show" ? "destructive" : "outline"}
                  disabled={ocupado}
                  onClick={() =>
                    comparecimento.mutate({ meetingId: reuniao.id, compareceu: false })
                  }
                >
                  <X className="mr-1.5 h-4 w-4" />
                  Não compareceu
                </Button>
              </div>
            </div>
          ) : null}

          {/* A ata liberada só volta a ser editável por um ato explícito — o
              aluno já leu aquele texto. A RPC `reabrir_ata` existia desde o
              começo e nunca teve botão em tela nenhuma. */}
          {reuniao.ata_status === "approved" ? (
            <div className="rounded-md border border-border p-3 space-y-2">
              <p className="text-sm font-medium">A ata está liberada para o aluno</p>
              <p className="text-xs text-muted-foreground">
                Para corrigir, reabra: ela sai da tela do aluno e volta para a fila de atas.
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={ocupado}
                onClick={() => reabrirAta.mutate(reuniao.id)}
              >
                Reabrir a ata
              </Button>
            </div>
          ) : null}

          {remarcando ? (
            <div className="rounded-md border border-border p-3 space-y-3">
              <p className="text-sm font-medium">Novo horário</p>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="remarcar-data" className="text-xs">Data</Label>
                  <Input
                    id="remarcar-data"
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="remarcar-hora" className="text-xs">Início</Label>
                  <Input
                    id="remarcar-hora"
                    type="time"
                    value={hora}
                    onChange={(e) => setHora(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Duração</Label>
                  <Select value={duracao} onValueChange={setDuracao}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DURACOES.map((d) => (
                        <SelectItem key={d.valor} value={d.valor}>{d.rotulo}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Termina às {fim}. O link do Meet muda, e o aluno recebe o convite novo.
              </p>
              <div className="flex gap-2">
                <Button size="sm" disabled={!mudou || ocupado} onClick={confirmarRemarcacao}>
                  {remarcar.isPending ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : null}
                  Confirmar
                </Button>
                <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setRemarcando(false)}>
                  Voltar
                </Button>
              </div>
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:justify-between">
            <div className="flex gap-2">
              {reuniao.meeting_url && !cancelada ? (
                <Button size="sm" variant="outline" asChild>
                  <a href={reuniao.meeting_url} target="_blank" rel="noreferrer">
                    <Video className="mr-1.5 h-4 w-4" />
                    Entrar
                  </a>
                </Button>
              ) : null}
              {!cancelada && !remarcando ? (
                <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setRemarcando(true)}>
                  <CalendarClock className="mr-1.5 h-4 w-4" />
                  Remarcar
                </Button>
              ) : null}
            </div>
            {!cancelada ? (
              <Button
                size="sm"
                variant="destructive"
                disabled={ocupado}
                onClick={() => setConfirmandoCancelar(true)}
              >
                Cancelar reunião
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmandoCancelar} onOpenChange={setConfirmandoCancelar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar esta reunião?</AlertDialogTitle>
            <AlertDialogDescription>
              O evento sai do Google Calendar e o aluno recebe o aviso de cancelamento. A reunião
              continua na agenda, riscada, para o histórico do dia. Ela não volta atrás — para
              manter o horário, use «Remarcar».
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                cancelar.mutate(reuniao.id, { onSuccess: () => onOpenChange(false) })
              }
            >
              Cancelar reunião
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
