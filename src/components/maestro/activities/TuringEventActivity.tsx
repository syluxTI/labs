import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, MessageCircle, Hourglass, AlertCircle, Lock, Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { useAuthContext } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useTuringActiveEvent } from '@/hooks/turing/useTuringActiveEvent';
import { useTuringParticipant } from '@/hooks/turing/useTuringParticipant';
import {
  useJoinableTuringEvent,
  useJoinTuringPersona,
  type JoinableEvent,
  type JoinablePersona,
} from '@/hooks/turing/useTuringJoin';
import { TuringChatPanel } from '@/components/turing/TuringChatPanel';
import { TuringRevealModal } from '@/components/turing/TuringRevealModal';
import type { TuringEvent, TuringParticipant } from '@/hooks/turing/types';

/**
 * Maestro activity that exposes the Turing live chat in-line, for BOTH:
 *
 *  - Clients (the lucky one + everyone routed to AI). Driven by
 *    `useTuringActiveEvent` which already filters open/revealed events
 *    where the user has a `turing_participants` row.
 *
 *  - The consultor (Laine). Detected by looking up any participant whose
 *    `routed_human_user_id` is the current user. If the event is still
 *    `draft` she sees a locked placeholder; once admin clicks "Iniciar"
 *    the chat unlocks within ~15s.
 *
 * The chat is self-gating — no maestro unlock change required to "go
 * live"; admin just flips event status in AdminTuringEvents.
 */
export function TuringEventActivity() {
  const { user } = useAuthContext();
  const consultorQuery = useTuringConsultorAssignment(user?.id);
  const clientQuery = useTuringActiveEvent();
  const joinableQuery = useJoinableTuringEvent();

  // Consultor takes priority — if the user is routed as the human for an
  // event, show the responder UI even if she also happens to be a client.
  const consultor = consultorQuery.data;
  const client = clientQuery.data;
  const joinable = joinableQuery.data;

  if (!user) {
    return <Frame><PlaceholderLogin /></Frame>;
  }

  if (consultorQuery.isLoading || clientQuery.isLoading || joinableQuery.isLoading) {
    return <Frame><LoadingSkeleton /></Frame>;
  }

  if (consultor) {
    return <ConsultorView event={consultor.event} participant={consultor.participant} />;
  }
  if (client) {
    return <ClientView participantId={client.participant.id} />;
  }
  if (joinable && joinable.personas.length > 0) {
    return <Frame><PersonaPicker joinable={joinable} /></Frame>;
  }
  return <Frame><PlaceholderWaiting /></Frame>;
}

// ────────────────────────────────────────────────────────────
// Persona picker (Marcia vs Laine)
// ────────────────────────────────────────────────────────────

function PersonaPicker({ joinable }: { joinable: JoinableEvent }) {
  const join = useJoinTuringPersona();
  const { toast } = useToast();
  const [pendingId, setPendingId] = useState<string | null>(null);

  const handlePick = async (persona: JoinablePersona) => {
    setPendingId(persona.id);
    try {
      await join.mutateAsync({ event_id: joinable.event.id, persona_id: persona.id });
    } catch (err) {
      toast({
        title: 'Não foi possível entrar no chat',
        description: err instanceof Error ? err.message : 'Tente novamente',
        variant: 'destructive',
      });
      setPendingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="text-center space-y-1">
        <p className="text-base font-semibold">Com quem você quer conversar agora?</p>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          Escolha a consultora. A conversa começa na hora.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {joinable.personas.map((persona) => {
          const isPending = pendingId === persona.id;
          const specialty = personaSpecialty(persona.display_name);
          return (
            <button
              key={persona.id}
              type="button"
              onClick={() => handlePick(persona)}
              disabled={join.isPending}
              className={[
                'group relative text-left rounded-2xl border-2 p-5 transition-all',
                'hover:border-primary hover:shadow-lg hover:-translate-y-0.5',
                'disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none',
                isPending ? 'border-primary bg-primary/5' : 'border-border bg-card',
              ].join(' ')}
            >
              <div className="flex items-start gap-4">
                <Avatar className="w-16 h-16 ring-2 ring-primary/10">
                  <AvatarImage src={persona.avatar_url ?? undefined} alt={persona.display_name} />
                  <AvatarFallback className="text-lg font-bold bg-secondary">
                    {persona.display_name.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-base leading-tight">{persona.display_name}</p>
                  <p className="text-sm text-muted-foreground mt-0.5">{specialty}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                  {isPending ? 'Entrando…' : 'Conversar'}
                </span>
                {isPending && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function personaSpecialty(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('marcia')) return 'Finanças e Gestão Financeira';
  if (lower.includes('laine')) return 'Comercial e Processos Comerciais';
  return 'Consultoria BRL';
}

// ────────────────────────────────────────────────────────────
// Consultor view (real human responder)
// ────────────────────────────────────────────────────────────

function ConsultorView({ event, participant }: { event: TuringEvent; participant: TuringParticipant }) {
  if (event.status === 'draft') {
    return <Frame><PlaceholderLockedConsultor /></Frame>;
  }
  return <ChatBundle participantId={participant.id} role="responder" />;
}

// ────────────────────────────────────────────────────────────
// Client view (lucky one OR AI-routed)
// ────────────────────────────────────────────────────────────

function ClientView({ participantId }: { participantId: string }) {
  return <ChatBundle participantId={participantId} role="client" />;
}

// ────────────────────────────────────────────────────────────
// Shared chat renderer (loads full participant view + Realtime)
// ────────────────────────────────────────────────────────────

function ChatBundle({ participantId, role }: { participantId: string; role: 'client' | 'responder' }) {
  const view = useTuringParticipant(participantId);
  const [revealAck, setRevealAck] = useState(false);

  useEffect(() => {
    if (view.data?.event.status === 'revealed') setRevealAck(false);
  }, [view.data?.event.status]);

  if (view.isLoading) {
    return <Frame><LoadingSkeleton /></Frame>;
  }
  if (!view.data) {
    return <Frame><PlaceholderNotEnrolled /></Frame>;
  }

  const { event, participant, persona, state } = view.data;
  const eventClosed = event.status === 'closed' || event.status === 'revealed';

  return (
    <Frame>
      <div className="h-[600px] -mx-6 -my-6 overflow-hidden rounded-b-xl">
        <TuringChatPanel
          participant={participant}
          persona={persona}
          state={state}
          role={role}
          disabled={eventClosed}
        />
      </div>
      {role === 'client' && (
        <TuringRevealModal
          open={event.status === 'revealed' && !revealAck}
          participant={participant}
          persona={persona}
          onClose={() => setRevealAck(true)}
        />
      )}
    </Frame>
  );
}

// ────────────────────────────────────────────────────────────
// Hook: detect any event where the current user is the routed human
// ────────────────────────────────────────────────────────────

function useTuringConsultorAssignment(userId: string | undefined) {
  return useQuery({
    queryKey: ['turing-consultor-assignment', userId],
    queryFn: async (): Promise<{ event: TuringEvent; participant: TuringParticipant } | null> => {
      if (!userId) return null;
      // Supabase generated types don't include the turing schema yet.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;
      const { data } = await client
        .from('turing_participants')
        .select('*, turing_events!inner(*)')
        .eq('routed_human_user_id', userId)
        .eq('mode', 'human')
        .order('joined_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!data) return null;
      const { turing_events: event, ...rest } = data;
      return { event: event as TuringEvent, participant: rest as TuringParticipant };
    },
    enabled: !!userId,
    refetchInterval: 15000,
  });
}

// ────────────────────────────────────────────────────────────
// Frames + placeholders
// ────────────────────────────────────────────────────────────

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Sparkles className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Bate-papo ao vivo
        </p>
      </div>
      <div className="px-6 py-6">{children}</div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-4 w-72" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function PlaceholderWaiting() {
  return (
    <div className="flex flex-col items-center text-center py-8 gap-3">
      <Hourglass className="w-8 h-8 text-muted-foreground" />
      <p className="text-base font-semibold">Aguardando o início do bate-papo ao vivo</p>
      <p className="text-sm text-muted-foreground max-w-md">
        Em instantes, você será pareado com <strong className="text-foreground">Marcia</strong> (Finanças)
        ou <strong className="text-foreground">Laine</strong> (Comercial e Processos). Apenas uma pessoa
        em todo o evento conversa com o consultor de verdade — descubra se é você.
        A conversa aparece aqui automaticamente, sem precisar atualizar a página.
      </p>
    </div>
  );
}

function PlaceholderLockedConsultor() {
  return (
    <div className="flex flex-col items-center text-center py-8 gap-3">
      <Lock className="w-8 h-8 text-muted-foreground" />
      <p className="text-base font-semibold">Bate-papo travado</p>
      <p className="text-sm text-muted-foreground max-w-md">
        Aguarde o admin abrir o evento ao vivo. Assim que ele iniciar,
        a conversa com o cliente aparece aqui automaticamente.
      </p>
    </div>
  );
}

function PlaceholderNotEnrolled() {
  return (
    <div className="flex flex-col items-center text-center py-8 gap-3">
      <AlertCircle className="w-8 h-8 text-amber-500" />
      <p className="text-base font-semibold">Você não foi incluído neste bate-papo</p>
      <p className="text-sm text-muted-foreground max-w-md">
        Avise um consultor BRL para verificar a sua inscrição no evento ao vivo.
      </p>
    </div>
  );
}

function PlaceholderLogin() {
  return (
    <div className="flex flex-col items-center text-center py-8 gap-3">
      <MessageCircle className="w-8 h-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Faça login para participar do bate-papo ao vivo.</p>
    </div>
  );
}
