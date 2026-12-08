import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  useTuringEvents,
  useTuringEventWithPersonas,
  useCreateTuringEvent,
  useAssignParticipants,
  useEventLifecycle,
  useLuckyParticipant,
} from "@/hooks/turing/useTuringAdmin";
import { TuringPersonaCard } from "@/components/turing/TuringPersonaCard";
import { Sparkles, Building2, Mail, Phone, Copy } from "lucide-react";
import { formatBrPhoneDisplay } from "@/lib/br-phone";
import { SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";

type StaffOption = { id: string; label: string };
type ClientOption = { id: string; label: string };

function useStaffList() {
  return useQuery({
    queryKey: ["turing-admin-staff"],
    queryFn: async (): Promise<StaffOption[]> => {
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      // v2 enum is admin | consultant | cs | client — legacy 'director'
      // collapsed to admin and 'manager'/etc. were dropped (Phase 2).
      const { data: roles } = await client
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .in("role", ["admin", "consultant", "cs"]);
      const ids = [...new Set((roles ?? []).map((r: { user_id: string }) => r.user_id))];
      if (ids.length === 0) return [];
      const { data: profiles } = await client
        .from("profiles")
        .select("id, full_name, email")
        .in("id", ids);
      return (profiles ?? []).map(
        (p: { id: string; full_name: string | null; email: string }) => ({
          id: p.id,
          label: p.full_name || p.email,
        }),
      );
    },
  });
}

function useClientList() {
  return useQuery({
    queryKey: ["turing-admin-clients"],
    queryFn: async (): Promise<ClientOption[]> => {
      // deno-lint-ignore no-explicit-any
      const client = supabase as any;
      const { data: roles } = await client
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", "client");
      const ids = [...new Set((roles ?? []).map((r: { user_id: string }) => r.user_id))];
      if (ids.length === 0) return [];
      const { data: profiles } = await client
        .from("profiles")
        .select("id, full_name, email")
        .in("id", ids);
      return (profiles ?? []).map(
        (p: { id: string; full_name: string | null; email: string }) => ({
          id: p.id,
          label: p.full_name || p.email,
        }),
      );
    },
  });
}

function EventDetail({ eventId }: { eventId: string }) {
  const detailQuery = useTuringEventWithPersonas(eventId);
  const staff = useStaffList();
  const clients = useClientList();
  const assign = useAssignParticipants();
  const lifecycle = useEventLifecycle();

  if (!detailQuery.data) {
    return <SkeletonRows rows={3} rowClassName="h-24" />;
  }
  const { event, personas } = detailQuery.data;

  const personaSlots: Array<typeof personas[number] | null> = [
    personas[0] ?? null,
    personas[1] ?? null,
    personas[2] ?? null,
  ];

  const canStart = event.status === "draft" || event.status === "closed";
  const canClose = event.status === "open";
  const canReveal = event.status === "open" || event.status === "closed";

  const handleAssignAll = async () => {
    if (!clients.data || clients.data.length === 0) {
      toast.error("Nenhum cliente encontrado");
      return;
    }
    if (personas.length === 0) {
      toast.error("Configure pelo menos uma persona antes de atribuir");
      return;
    }
    try {
      const result = await assign.mutateAsync({
        event_id: eventId,
        client_user_ids: clients.data.map((c) => c.id),
      });
      toast.success(
        `Atribuídos ${result.inserted} clientes (pulados ${result.skipped} já atribuídos)`,
      );
    } catch (err) {
      toast.error(`Falha ao atribuir: ${String(err)}`);
    }
  };

  const handleLifecycle = async (action: "start" | "close" | "reveal") => {
    try {
      await lifecycle.mutateAsync({ event_id: eventId, action });
      toast.success(`Evento: ${action}`);
    } catch (err) {
      toast.error(`Falhou: ${String(err)}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Badge variant="outline">{event.status}</Badge>
        <span className="text-sm text-muted-foreground">
          criado {format(new Date(event.created_at), "dd/MM HH:mm")}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {personaSlots.map((p, i) => (
          <TuringPersonaCard
            key={p?.id ?? `slot-${i}`}
            eventId={eventId}
            persona={p}
            staffOptions={staff.data ?? []}
            onSaved={() => detailQuery.refetch()}
          />
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Participantes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {clients.data?.length ?? 0} clientes elegíveis no sistema.
          </p>
          <Button
            onClick={handleAssignAll}
            disabled={assign.isPending || personas.length === 0}
          >
            {assign.isPending ? "Atribuindo…" : "Atribuir todos os clientes"}
          </Button>
        </CardContent>
      </Card>

      <LuckyParticipantCard eventId={eventId} />


      <Card>
        <CardHeader>
          <CardTitle className="text-base">Controle do evento</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button
            variant="default"
            onClick={() => handleLifecycle("start")}
            disabled={!canStart || lifecycle.isPending}
          >
            Iniciar
          </Button>
          <Button
            variant="secondary"
            onClick={() => handleLifecycle("close")}
            disabled={!canClose || lifecycle.isPending}
          >
            Encerrar
          </Button>
          <Button
            variant="destructive"
            onClick={() => handleLifecycle("reveal")}
            disabled={!canReveal || lifecycle.isPending}
          >
            Revelar
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Lucky participant card
// ────────────────────────────────────────────────────────────
//
// Surfaces the single client whose chat is routed to the real Laine. The pick
// happens inside turing-assign-participants — this card just displays who it
// landed on so the host can call them on stage. Polls every 5s in case the
// admin runs assignment in another tab.

function LuckyParticipantCard({ eventId }: { eventId: string }) {
  const lucky = useLuckyParticipant(eventId);

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copiado");
  };

  return (
    <Card className="border-amber-400/60 bg-gradient-to-br from-amber-500/[0.04] via-transparent to-transparent">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500" />
          Sorteado · vai para a Laine real
        </CardTitle>
      </CardHeader>
      <CardContent>
        {lucky.isLoading && <SkeletonLines lines={2} />}
        {!lucky.isLoading && !lucky.data && (
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              Ainda não há sorteado para este evento.
            </p>
            <p className="text-xs text-muted-foreground">
              O sorteio acontece automaticamente na primeira vez que você clicar
              em <strong>Atribuir todos os clientes</strong>.
            </p>
          </div>
        )}
        {lucky.data && (
          <div className="space-y-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-amber-700 dark:text-amber-300 font-semibold mb-1">
                Chame essa pessoa no palco
              </p>
              <p className="text-2xl font-bold leading-tight">
                {lucky.data.full_name || "(sem nome cadastrado)"}
              </p>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {lucky.data.company_name && (
                <div className="flex items-start gap-2">
                  <Building2 className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Empresa</dt>
                    <dd className="font-medium">{lucky.data.company_name}</dd>
                    {lucky.data.segment && (
                      <dd className="text-xs text-muted-foreground">{lucky.data.segment}</dd>
                    )}
                  </div>
                </div>
              )}
              {lucky.data.email && (
                <div className="flex items-start gap-2">
                  <Mail className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                  <div className="min-w-0 flex-1">
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</dt>
                    <dd className="font-medium truncate flex items-center gap-1">
                      {lucky.data.email}
                      <button
                        type="button"
                        onClick={() => copy(lucky.data!.email!)}
                        className="text-muted-foreground hover:text-foreground"
                        aria-label="Copiar email"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </dd>
                  </div>
                </div>
              )}
              {lucky.data.phone && (
                <div className="flex items-start gap-2">
                  <Phone className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Telefone</dt>
                    <dd className="font-medium flex items-center gap-1">
                      {formatBrPhoneDisplay(lucky.data.phone)}
                      <button
                        type="button"
                        onClick={() => copy(lucky.data!.phone!)}
                        className="text-muted-foreground hover:text-foreground"
                        aria-label="Copiar telefone"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </dd>
                  </div>
                </div>
              )}
            </dl>
            <p className="text-[11px] text-muted-foreground pt-1 border-t">
              Atribuído em {format(new Date(lucky.data.joined_at), "dd/MM HH:mm")}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminTuringEvents() {
  const events = useTuringEvents();
  const createEvent = useCreateTuringEvent();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      const ev = await createEvent.mutateAsync({ name: newName.trim() });
      setSelectedId(ev.id);
      setNewName("");
      setCreateOpen(false);
      toast.success("Evento criado");
    } catch (err) {
      toast.error(`Falha: ${String(err)}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Teste de Turing</h1>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button>Novo evento</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo evento</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Nome</Label>
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Evento de Março"
                />
              </div>
              <div className="flex justify-end">
                <Button onClick={handleCreate} disabled={createEvent.isPending}>
                  Criar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-4">
        <aside className="space-y-2">
          {events.isLoading && <SkeletonRows rows={4} rowClassName="h-16" />}
          {(events.data ?? []).map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => setSelectedId(ev.id)}
              className={`w-full text-left p-3 rounded-lg border transition-colors ${
                selectedId === ev.id ? "bg-accent border-primary" : "bg-card"
              }`}
            >
              <p className="font-medium">{ev.name}</p>
              <p className="text-xs text-muted-foreground">{ev.status}</p>
            </button>
          ))}
        </aside>
        <section>
          {selectedId ? (
            <EventDetail eventId={selectedId} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Selecione um evento à esquerda ou crie um novo.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
