import { useMemo, useState } from "react";
import { CalendarPlus, Check, Copy, Mail } from "lucide-react";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { useAuthContext } from "@/contexts/AuthContext";
import {
  addMinutesToTime,
  useCoreMeetings,
  useScheduleCoreMeeting,
  type CoreMeeting,
} from "@/hooks/core/useCoreMeetings";

/**
 * Agendamento manual de reunião pelo staff, a partir do console da empresa.
 *
 * Existe porque o booking do CORE é todo por GRADE: o cliente escolhe entre os
 * 5 horários fixos de `compute_host_availability`, e quem não cabe nela — o
 * líder que só pode 7h30, a entrevista remarcada no WhatsApp — não tinha por
 * onde entrar. Aqui o staff digita dia e hora e pronto.
 *
 * QUEM AGENDA COM QUEM. O CS marca só com LÍDER; o consultor marca com líder e
 * com o dono. É uma exceção deliberada ao `canEdit = isStaff && !isCS` do
 * console (CS é leitura no resto da tela): a entrevista de líder é justamente
 * o trabalho do CS, e era o único caminho que ele não tinha.
 *
 * O tipo gravado é o REAL (`entrevista_lider` / `entrevista_dono`), não um
 * `other` decorativo — é a mesma reunião que o fluxo do cliente cria, e
 * precisa alimentar a extração e os gates de fase igual. Marcar como `other`
 * geraria uma entrevista que o pipeline ignora.
 *
 * O anfitrião é QUEM ESTÁ AGENDANDO. Quem abre esta tela é quem vai conduzir;
 * herdar o CS da carteira marcaria a agenda de outra pessoa sem ela saber.
 */
const DURACOES = [
  { value: "30", label: "30 minutos" },
  { value: "60", label: "1 hora" },
  { value: "90", label: "1h30" },
];

interface LeaderOption {
  id: string;
  full_name?: string | null;
  cargo?: string | null;
}

export function AgendarReuniaoDialog({
  engagementId,
  cycleId,
  ownerUserId,
  ownerName,
  companyName,
  leaderContacts,
  apenas,
}: {
  engagementId: string;
  cycleId: string | undefined;
  ownerUserId: string | null | undefined;
  ownerName: string | null | undefined;
  companyName?: string | null;
  leaderContacts: LeaderOption[];
  /**
   * Restringe o diálogo a um tipo. Cada aba da Imersão monta o seu: a de
   * líderes agenda líder, a da entrevista agenda o dono. Sem isto os dois
   * botões ofereceriam a lista inteira e o consultor marcaria líder pela aba
   * do dono sem perceber.
   */
  apenas?: "lider" | "dono";
}) {
  const { user, isCS } = useAuthContext();
  const [open, setOpen] = useState(false);
  const [alvo, setAlvo] = useState<string>("");
  const [data, setData] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [hora, setHora] = useState("09:00");
  const [duracao, setDuracao] = useState("60");
  // Depois de agendar o diálogo NÃO fecha: vira o comprovante com o link.
  // Fechar direto obrigaria a caçar a reunião na lista para copiar o Meet, e
  // o motivo de existir esse passo é justamente poder mandar o link na mão
  // (WhatsApp) para o líder que não abre e-mail.
  const [criada, setCriada] = useState<CoreMeeting | null>(null);
  const [copiado, setCopiado] = useState(false);

  const schedule = useScheduleCoreMeeting();
  // Reuniões do ciclo para checar choque na agenda de quem está agendando.
  const { data: meetings = [] } = useCoreMeetings(cycleId);

  // CS só enxerga líder. Consultor/admin também podem marcar com o dono.
  const alvos = useMemo(() => {
    const lista =
      apenas === "dono"
        ? []
        : leaderContacts.map((l) => ({
            value: `lider:${l.id}`,
            label: l.full_name || l.cargo || "Líder",
          }));
    // A entrevista do DONO é do consultor: o CS nunca a vê, nem aqui nem na
    // aba dela.
    if (apenas !== "lider" && !isCS && ownerUserId) {
      return [
        { value: `dono:${ownerUserId}`, label: `${ownerName || "Dono"} (dono)` },
        ...lista,
      ];
    }
    return lista;
  }, [leaderContacts, isCS, ownerUserId, ownerName, apenas]);

  const fim = addMinutesToTime(hora, Number(duracao));

  // Choque na agenda de quem agenda. O índice único do banco
  // (core_meetings_host_slot_active_uniq) só pega início IDÊNTICO; sobreposição
  // parcial — 9h30 dentro de uma reunião das 9h às 10h — passaria batido.
  const choque = useMemo(() => {
    if (!user) return null;
    const hhmm = (t: string) => t.slice(0, 5);
    return (
      meetings.find(
        (m) =>
          m.consultant_user_id === user.id &&
          m.session_date === data &&
          (m.status === "scheduled" || m.status === "confirmed") &&
          !(hhmm(hora) >= hhmm(m.end_time) || hhmm(fim) <= hhmm(m.start_time)),
      ) ?? null
    );
  }, [meetings, user, data, hora, fim]);

  const podeSalvar = !!alvo && !!data && !!hora && !!cycleId && !choque;

  async function handleSubmit() {
    if (!podeSalvar || !user || !cycleId) return;
    const [tipo, id] = alvo.split(":");
    const label = alvos.find((a) => a.value === alvo)?.label ?? "";

    const meeting = await schedule.mutateAsync({
      cycle_id: cycleId,
      engagement_id: engagementId,
      kind: tipo === "dono" ? "entrevista_dono" : "entrevista_lider",
      // Mesmo título que core-book-dono-interview / core-book-leader-interview
      // gravam quando é o cliente que marca — a reunião tem que ser
      // indistinguível na agenda e nos relatórios.
      title:
        tipo === "dono"
          ? `Entrevista do Dono — ${companyName ?? "empresa"}`
          : `Entrevista — ${label}`,
      consultant_user_id: user.id,
      // O CHECK do banco exige leader_contact_id preenchido e
      // participant_user_id nulo em entrevista_lider, e o oposto no dono.
      leader_contact_id: tipo === "lider" ? id : null,
      participant_user_id: tipo === "dono" ? id : null,
      session_date: data,
      start_time: hora,
      end_time: fim,
      status: "scheduled",
    });
    setCriada(meeting);
  }

  function fechar() {
    setOpen(false);
    setCriada(null);
    setCopiado(false);
    setAlvo("");
  }

  async function copiarLink() {
    if (!criada?.meeting_url) return;
    try {
      await navigator.clipboard.writeText(criada.meeting_url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* clipboard bloqueado pelo navegador — o link fica visível para seleção */
    }
  }

  // Sem líder cadastrado o CS não tem com quem marcar — o botão sumir aqui é
  // melhor que abrir um diálogo com a lista vazia.
  if (alvos.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : fechar())}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <CalendarPlus className="h-3.5 w-3.5" />
          {apenas === "dono" ? "Agendar entrevista do dono" : apenas === "lider" ? "Agendar entrevista de líder" : "Agendar reunião"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{criada ? "Reunião agendada" : "Agendar reunião"}</DialogTitle>
          <DialogDescription>
            {criada
              ? "O convite do Google Calendar já saiu por e-mail para quem vai participar."
              : "Dia e hora livres, fora da grade oferecida ao cliente. Você entra como anfitrião e o Meet é criado no seu calendário."}
          </DialogDescription>
        </DialogHeader>

        {criada ? (
          <div className="space-y-3">
            <p className="text-sm">
              {format(new Date(`${criada.session_date}T${criada.start_time}`), "dd/MM/yyyy 'às' HH:mm")}
              {" · "}
              {criada.title}
            </p>

            {criada.meeting_url ? (
              <>
                <div className="flex items-center gap-2">
                  <Input readOnly value={criada.meeting_url} className="text-xs" />
                  <Button variant="outline" size="sm" onClick={copiarLink} className="gap-1.5 shrink-0">
                    {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiado ? "Copiado" : "Copiar"}
                  </Button>
                </div>
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  O convite com este link já foi enviado por e-mail. Copie acima
                  se precisar mandar também por WhatsApp.
                </p>
              </>
            ) : (
              // O link é criado pelo core-create-meeting depois do insert; se
              // o Google falhar, a reunião existe e o link vem no retry. Dizer
              // isso é melhor que mostrar um campo vazio.
              <p className="text-xs text-muted-foreground">
                A reunião foi salva, mas o link do Meet ainda não foi gerado.
                Reabra a reunião na agenda para tentar de novo — aí o convite
                por e-mail também sai.
              </p>
            )}
          </div>
        ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Com quem</Label>
            <Select value={alvo} onValueChange={setAlvo}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {alvos.map((a) => (
                  <SelectItem key={a.value} value={a.value}>
                    {a.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isCS && (
              <p className="text-xs text-muted-foreground">
                O CS agenda entrevistas de líder. A entrevista do dono é do consultor.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="reuniao-data">Data</Label>
              <Input
                id="reuniao-data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reuniao-hora">Hora</Label>
              <Input
                id="reuniao-hora"
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Duração</Label>
            <Select value={duracao} onValueChange={setDuracao}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DURACOES.map((d) => (
                  <SelectItem key={d.value} value={d.value}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Termina às {fim.slice(0, 5)}.
            </p>
          </div>

          {choque && (
            <p className="text-xs text-destructive">
              Você já tem uma reunião das {choque.start_time.slice(0, 5)} às{" "}
              {choque.end_time.slice(0, 5)} nesse dia. Escolha outro horário.
            </p>
          )}
        </div>

        )}

        <DialogFooter>
          {criada ? (
            <Button onClick={fechar}>Concluir</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={fechar}>
                Cancelar
              </Button>
              <Button onClick={handleSubmit} disabled={!podeSalvar || schedule.isPending}>
                {schedule.isPending ? "Agendando…" : "Agendar"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
