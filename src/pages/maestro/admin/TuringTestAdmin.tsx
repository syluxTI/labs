import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles, Loader2, MessageCircle, Bot, User as UserIcon, RefreshCw, AlertCircle, ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { supabase } from '@/integrations/supabase/client';
import { useTuringParticipant } from '@/hooks/turing/useTuringParticipant';
import { TuringChatPanel } from '@/components/turing/TuringChatPanel';
import { Navigate } from 'react-router-dom';
import { SkeletonLines } from "@/components/shared/Skeletons";

// Three dedicated test events seeded via migration
// 20260423_turing_admin_test_events. Each event has exactly one persona +
// the routing config required for its flow.
const TEST_MODES = [
  {
    id: 'ai-marcia',
    eventId: '00000000-0000-0000-0000-00000000aaaa',
    label: 'AI Marcia (Finanças)',
    description: 'Agente de IA com voz clonada de Marcia. Áudios nas respostas 2 e 5.',
    Icon: Bot,
    accent: 'border-sky-500/60 bg-sky-500/[0.06]',
    badge: 'bg-sky-500 text-white',
    kind: 'ai' as const,
  },
  {
    id: 'ai-laine',
    eventId: '00000000-0000-0000-0000-00000000bbbb',
    label: 'AI Laine (Vendas)',
    description: 'Agente de IA com voz clonada de Laine. Áudios nas respostas 2 e 5.',
    Icon: Bot,
    accent: 'border-amber-500/60 bg-amber-500/[0.06]',
    badge: 'bg-amber-500 text-white',
    kind: 'ai' as const,
  },
  {
    id: 'real-laine',
    eventId: '00000000-0000-0000-0000-00000000cccc',
    label: 'Laine real (humano)',
    description: 'Roteia para o inbox real da Laine em /consultor/turing. Ela responde manualmente.',
    Icon: UserIcon,
    accent: 'border-emerald-500/60 bg-emerald-500/[0.06]',
    badge: 'bg-emerald-500 text-white',
    kind: 'human' as const,
  },
] as const;

type TestModeId = typeof TEST_MODES[number]['id'];

export default function TuringTestAdmin() {
  const { user, isLoading: authLoading } = useAuthContext();
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const [selectedMode, setSelectedMode] = useState<TestModeId | null>(null);

  if (authLoading || roleLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!isMaestroAdmin) return <Navigate to="/maestro" replace />;

  const mode = selectedMode ? TEST_MODES.find((m) => m.id === selectedMode) ?? null : null;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          Admin · Teste do Turing
        </p>
        <h1 className="text-3xl md:text-4xl font-black tracking-tight">Converse com cada persona</h1>
        <p className="text-muted-foreground leading-relaxed max-w-2xl">
          Esta tela é só para admins. Use os três modos abaixo para validar a experiência
          do aluno antes do evento: fluxo de IA com áudio ElevenLabs (Marcia e Laine) e o
          fluxo real humano (quando a Laine responde do console dela).
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {TEST_MODES.map((m) => {
          const Icon = m.Icon;
          const active = selectedMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMode(m.id)}
              className={`text-left rounded-xl border-2 p-4 transition-all hover:shadow-md ${
                active ? `${m.accent} ring-2 ring-offset-2 ring-offset-background ring-primary/40` : 'border-border bg-card hover:border-foreground/30'
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full ${m.badge}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <p className="font-bold text-sm leading-tight">{m.label}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-snug">{m.description}</p>
              <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                {active ? 'Selecionado' : 'Abrir'}
                <ChevronRight className="w-3 h-3" />
              </p>
            </button>
          );
        })}
      </div>

      {mode && (
        <ChatForMode
          key={mode.id}
          eventId={mode.eventId}
          modeLabel={mode.label}
          kind={mode.kind}
          userId={user.id}
        />
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Chat container: ensures a participant row exists, then renders panel
// ────────────────────────────────────────────────────────────

function ChatForMode({
  eventId, modeLabel, kind, userId,
}: {
  eventId: string;
  modeLabel: string;
  kind: 'ai' | 'human';
  userId: string;
}) {
  const queryClient = useQueryClient();

  // 1) Fetch-or-create the admin's participant row for this test event.
  const participantQuery = useQuery({
    queryKey: ['admin-turing-test-participant', eventId, userId],
    queryFn: async (): Promise<{ participant_id: string; reused: boolean } | null> => {
      // deno-lint-ignore no-explicit-any
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;

      // Try to reuse an existing row.
      const { data: existing } = await client
        .from('turing_participants')
        .select('id')
        .eq('event_id', eventId)
        .eq('client_user_id', userId)
        .maybeSingle();
      if (existing?.id) return { participant_id: existing.id as string, reused: true };

      // Otherwise create a new one with the right mode + persona lookup.
      const { data: persona } = await client
        .from('turing_personas')
        .select('id, human_user_id')
        .eq('event_id', eventId)
        .limit(1)
        .maybeSingle();
      if (!persona?.id) throw new Error('Persona não encontrada para este modo de teste');

      const { data: inserted, error: insertErr } = await client
        .from('turing_participants')
        .insert({
          event_id: eventId,
          client_user_id: userId,
          persona_id: persona.id,
          mode: kind,
          routed_human_user_id: kind === 'human' ? persona.human_user_id : null,
          is_lucky: false,
        })
        .select('id')
        .single();
      if (insertErr || !inserted) throw insertErr ?? new Error('Falha ao criar participante');

      await client.from('turing_participant_state').insert({
        participant_id: inserted.id,
        responder_typing: false,
        responder_recording: false,
      }).throwOnError();

      return { participant_id: inserted.id as string, reused: false };
    },
  });

  const participantId = participantQuery.data?.participant_id ?? null;
  const view = useTuringParticipant(participantId);

  // Reset: delete all messages for this participant so admin can start fresh.
  const reset = useMutation({
    mutationFn: async () => {
      if (!participantId) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;
      await client.from('turing_messages').delete().eq('participant_id', participantId);
      // Zero out the audio counter so slot[2,5] fires again.
      await client.from('turing_participants').update({ ai_audio_count: 0 }).eq('id', participantId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['turing-participant', participantId] });
      queryClient.invalidateQueries({ queryKey: ['turing-messages', participantId] });
    },
  });

  if (participantQuery.isLoading) {
    return (
      <div className="rounded-xl border border-border/60 bg-card px-6 py-8 flex items-center gap-3">
        <Loader2 className="w-4 h-4 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Preparando chat de teste…</p>
      </div>
    );
  }

  if (participantQuery.error) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/[0.04] px-6 py-6 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold">Erro ao abrir o chat</p>
          <p className="text-xs text-muted-foreground mt-1">
            {participantQuery.error instanceof Error ? participantQuery.error.message : 'Erro desconhecido'}
          </p>
        </div>
      </div>
    );
  }

  if (!view.data) {
    return (
      <div className="rounded-xl border border-border/60 bg-card px-6 py-8">
        <SkeletonLines lines={3} label="Carregando persona" />
      </div>
    );
  }

  const { event, participant, persona, state } = view.data;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <MessageCircle className="w-3.5 h-3.5 inline-block mr-1.5 -mt-0.5" />
          Modo ativo: <strong className="text-foreground">{modeLabel}</strong>
          {kind === 'human' && (
            <span className="ml-2 text-xs text-amber-600 dark:text-amber-300">
              · A Laine precisa estar logada em /consultor/turing/{event.id.slice(0, 8)}… para responder
            </span>
          )}
        </p>
        <Button variant="outline" size="sm" onClick={() => reset.mutate()} disabled={reset.isPending} className="gap-1.5">
          {reset.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Resetar conversa
        </Button>
      </div>
      <div className="h-[600px] rounded-xl border border-border/60 bg-card overflow-hidden">
        <TuringChatPanel
          participant={participant}
          persona={persona}
          state={state}
          role="client"
          disabled={false}
        />
      </div>
    </section>
  );
}
