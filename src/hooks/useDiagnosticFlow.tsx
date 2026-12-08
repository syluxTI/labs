import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { Json } from '@/integrations/supabase/types';
import { getMateriaisPorPilar } from '@/data/materiais-validacao';
import { captureError } from '@/lib/sentry';
import { upsertVanguardCompanyData } from '@/lib/vanguardCompanyData';
import { toast } from 'sonner';

// Types
interface Block {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  order_index: number;
  weight: number;
}

interface Question {
  id: string;
  block_id: string;
  text: string;
  description: string | null;
  input_type: string;
  order_index: number;
  is_required: boolean;
  weight: number;
  config: Json;
  requires_evidence: boolean;
  evidence_description: string | null;
}

interface BlockWithQuestions extends Block {
  questions: Question[];
}

interface DiagnosticSession {
  id: string;
  company_id: string;
  diagnostic_id: string;
  respondent_id: string | null;
  status: 'not_started' | 'in_progress' | 'completed';
  current_block_id: string | null;
  current_question_index: number;
  overall_score: number | null;
  maturity_level: string | null;
  metadata: Json;
  completed_at: string | null;
}

interface DiagnosticAnswer {
  id: string;
  session_id: string;
  question_id: string;
  value: Json;
  raw_score: number | null;
}

// Hook para buscar todos os blocos (pilares) do diagnóstico 360
export function useDiagnosticBlocks() {
  return useQuery({
    queryKey: ['diagnostic-blocks'],
    queryFn: async (): Promise<BlockWithQuestions[]> => {
      // Primeiro buscar o diagnóstico principal
      const { data: diagnostic, error: diagError } = await supabase
        .schema('vanguard')
        .from('diagnostic_templates')
        .select('id')
        .eq('slug', 'diagnostico-360')
        .eq('is_active', true)
        .single();

      if (diagError) throw diagError;
      if (!diagnostic) return [];

      // Buscar blocos
      const { data: blocks, error: blocksError } = await supabase
        .schema('vanguard')
        .from('diagnostic_blocks')
        .select('*')
        .eq('diagnostic_id', diagnostic.id)
        .eq('is_active', true)
        .order('order_index');

      if (blocksError) throw blocksError;

      // Buscar perguntas para cada bloco
      const blocksWithQuestions: BlockWithQuestions[] = await Promise.all(
        (blocks || []).map(async (block) => {
          const { data: questions, error: qError } = await supabase
            .schema('vanguard')
            .from('diagnostic_questions')
            .select('*')
            .eq('block_id', block.id)
            .eq('is_active', true)
            .order('order_index');

          return {
            ...block,
            questions: questions || [],
          };
        })
      );

      return blocksWithQuestions;
    },
    staleTime: 1000 * 60 * 2, // 2 min cache (reduzido para refletir mudanças mais rapidamente)
  });
}

// Hook para gerenciar a sessão de diagnóstico do usuário
export function useUserDiagnosticSession() {
  const { company } = useAuthContext();
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: ['user-diagnostic-session', company?.id],
    queryFn: async (): Promise<DiagnosticSession | null> => {
      if (!company?.id) return null;

      // Buscar diagnóstico
      const { data: diagnostic } = await supabase
        .schema('vanguard')
        .from('diagnostic_templates')
        .select('id')
        .eq('slug', 'diagnostico-360')
        .eq('is_active', true)
        .single();

      if (!diagnostic) return null;

      // Buscar sessão existente
      const { data: session, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .select('*')
        .eq('company_id', company.id)
        .eq('diagnostic_id', diagnostic.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      return session as DiagnosticSession | null;
    },
    enabled: !!company?.id,
  });

  // Criar ou retornar sessão existente
  const getOrCreateSession = useMutation({
    mutationFn: async (): Promise<DiagnosticSession | null> => {
      if (!company?.id) throw new Error('No company');

      // Buscar diagnóstico
      const { data: diagnostic } = await supabase
        .schema('vanguard')
        .from('diagnostic_templates')
        .select('id')
        .eq('slug', 'diagnostico-360')
        .eq('is_active', true)
        .single();

      if (!diagnostic) throw new Error('No diagnostic found');

      // Verificar se já existe sessão
      const { data: existingSession } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .select('*')
        .eq('company_id', company.id)
        .eq('diagnostic_id', diagnostic.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingSession) {
        return existingSession as DiagnosticSession;
      }

      // Criar nova sessão
      const { data: user } = await supabase.auth.getUser();
      
      const { data: newSession, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .insert({
          company_id: company.id,
          diagnostic_id: diagnostic.id,
          respondent_id: user.user?.id,
          status: 'in_progress',
          started_at: new Date().toISOString(),
          current_question_index: 0,
        })
        .select()
        .single();

      if (error) throw error;

      // Update journey status
      await supabase
        .from('companies')
        .update({ journey_status: 'responding_devolutiva' })
        .eq('id', company.id);

      return newSession as DiagnosticSession;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-diagnostic-session', company?.id] });
    },
  });

  // Atualizar posição na sessão (o "avanço" que o cliente vê ao voltar)
  const updatePosition = useMutation({
    mutationFn: async ({ blockId, questionIndex }: { blockId: string; questionIndex: number }) => {
      if (!sessionQuery.data?.id) throw new Error('No session');

      const { error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .update({
          current_block_id: blockId,
          current_question_index: questionIndex,
          status: 'in_progress',
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionQuery.data.id);

      if (error) throw error;
    },
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
    onMutate: async ({ blockId, questionIndex }) => {
      // Reflete a posição na hora: um refetch atrasado não pode "puxar" o
      // usuário de volta para a pergunta anterior.
      await queryClient.cancelQueries({ queryKey: ['user-diagnostic-session', company?.id] });
      queryClient.setQueryData<DiagnosticSession | null>(
        ['user-diagnostic-session', company?.id],
        (prev) =>
          prev
            ? { ...prev, current_block_id: blockId, current_question_index: questionIndex }
            : prev
      );
    },
    onError: (error, variables) => {
      captureError(error, {
        source: 'useDiagnosticFlow',
        operation: 'updatePosition',
        extra: { sessionId: sessionQuery.data?.id, ...variables },
      });
      queryClient.invalidateQueries({ queryKey: ['user-diagnostic-session', company?.id] });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-diagnostic-session', company?.id] });
    },
  });

  // Finalizar sessão
  const completeSession = useMutation({
    mutationFn: async ({ overallScore, maturityLevel }: { overallScore: number; maturityLevel: string }) => {
      if (!sessionQuery.data?.id) throw new Error('No session');

      const { error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .update({
          status: 'completed',
          overall_score: overallScore,
          maturity_level: maturityLevel,
          completed_at: new Date().toISOString(),
        })
        .eq('id', sessionQuery.data.id);

      if (error) throw error;

      // Update journey status; o timestamp do diagnóstico vive em
      // vanguard.company_data (BRL-317).
      if (company?.id) {
        await supabase
          .from('companies')
          .update({ journey_status: 'devolutiva_awaiting_schedule' })
          .eq('id', company.id);
        await upsertVanguardCompanyData(company.id, {
          diagnostic_completed_at: new Date().toISOString(),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-diagnostic-session', company?.id] });
    },
  });

  return {
    session: sessionQuery.data,
    isLoading: sessionQuery.isLoading,
    // A query fica desabilitada enquanto company?.id não resolve, e query
    // desabilitada no React Query v5 reporta isLoading === false. Quem depende
    // de "já sei se existe sessão" precisa deste flag.
    // `!isPending` cobre sucesso E erro: numa falha de rede o formulário segue
    // (degradado) em vez de travar para sempre no spinner.
    isReady: !!company?.id && !sessionQuery.isPending,
    getOrCreateSession,
    updatePosition,
    completeSession,
  };
}

// Hook para gerenciar respostas do diagnóstico
export function useDiagnosticAnswers(sessionId: string | null) {
  const queryClient = useQueryClient();

  const answersQuery = useQuery({
    queryKey: ['diagnostic-answers', sessionId],
    queryFn: async (): Promise<DiagnosticAnswer[]> => {
      if (!sessionId) return [];

      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_answers')
        .select('*')
        .eq('session_id', sessionId);

      if (error) throw error;

      return (data || []) as DiagnosticAnswer[];
    },
    enabled: !!sessionId,
  });

  // Mapa de respostas por question_id
  const answersMap = useMemo(() => {
    return (answersQuery.data || []).reduce((acc, answer) => {
      acc[answer.question_id] = answer.value;
      return acc;
    }, {} as Record<string, Json>);
  }, [answersQuery.data]);

  // Escreve (ou substitui) uma resposta no cache local sem esperar o servidor.
  // Mantém o progresso/checkbox do formulário coerente mesmo offline ou com a
  // rede lenta — o refetch posterior reconcilia com a verdade do banco.
  const patchAnswerCache = useCallback(
    (row: DiagnosticAnswer) => {
      queryClient.setQueryData<DiagnosticAnswer[]>(['diagnostic-answers', sessionId], (prev) => {
        const list = prev ?? [];
        const idx = list.findIndex((a) => a.question_id === row.question_id);
        if (idx < 0) return [...list, row];
        const next = [...list];
        next[idx] = { ...next[idx], ...row };
        return next;
      });
    },
    [queryClient, sessionId]
  );

  // Salvar resposta.
  //
  // UPSERT atômico na unique (session_id, question_id). O fluxo antigo era
  // SELECT -> INSERT/UPDATE: com dois saves da mesma pergunta em voo (digitação
  // em moeda/numero/lista, que disparam onChange por tecla) ambos liam "não
  // existe" e o segundo INSERT estourava 23505 — a resposta se perdia em
  // silêncio, porque a mutation não tinha onError.
  const saveAnswer = useMutation({
    mutationFn: async ({
      questionId,
      value,
      rawScore,
    }: {
      questionId: string;
      value: Json;
      rawScore?: number;
    }): Promise<DiagnosticAnswer> => {
      if (!sessionId) throw new Error('No session');

      const payload: Record<string, unknown> = {
        session_id: sessionId,
        question_id: questionId,
        value: value,
        answered_at: new Date().toISOString(),
      };
      // Só envia raw_score quando calculável — omitir preserva o valor atual
      // no ON CONFLICT DO UPDATE em vez de zerá-lo.
      if (rawScore !== undefined) payload.raw_score = rawScore;

      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_answers')
        .upsert(payload as never, { onConflict: 'session_id,question_id' })
        .select('id, session_id, question_id, value, raw_score')
        .single();

      if (error) throw error;

      return data as DiagnosticAnswer;
    },
    // Rede instável não pode custar a resposta do cliente.
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    onMutate: async ({ questionId, value, rawScore }) => {
      if (!sessionId) return;
      await queryClient.cancelQueries({ queryKey: ['diagnostic-answers', sessionId] });
      patchAnswerCache({
        id: `optimistic:${questionId}`,
        session_id: sessionId,
        question_id: questionId,
        value,
        raw_score: rawScore ?? null,
      });
    },
    onSuccess: (row) => {
      if (row) patchAnswerCache(row);
    },
    onError: (error, variables) => {
      captureError(error, {
        source: 'useDiagnosticFlow',
        operation: 'saveAnswer',
        extra: { sessionId, questionId: variables?.questionId },
      });
      toast.error('Não conseguimos salvar sua resposta. Verifique a conexão e tente novamente.');
      // Descarta o otimismo: o cache volta a refletir o banco.
      queryClient.invalidateQueries({ queryKey: ['diagnostic-answers', sessionId] });
    },
  });

  return {
    answers: answersQuery.data || [],
    answersMap,
    isLoading: answersQuery.isLoading,
    // `isLoading` de uma query desabilitada (sessionId ainda null) é false no
    // React Query v5 — quem precisa saber se as respostas JÁ chegaram tem que
    // olhar isReady, senão inicializa o formulário com answersMap vazio e
    // "esquece" o que o usuário já respondeu. `!isPending` resolve em sucesso
    // ou erro, para que uma falha de leitura não trave a tela.
    isReady: !!sessionId && !answersQuery.isPending,
    isSaving: saveAnswer.isPending,
    saveAnswer,
  };
}

// Hook para calcular progresso por bloco
export function useBlockProgress(sessionId: string | null) {
  const { data: blocks } = useDiagnosticBlocks();
  const { answersMap, isLoading: answersLoading } = useDiagnosticAnswers(sessionId);

  // Load material statuses from session metadata
  const { data: sessionMeta } = useQuery({
    queryKey: ['session-metadata-materials', sessionId],
    queryFn: async () => {
      if (!sessionId) return null;
      const { data } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .select('metadata')
        .eq('id', sessionId)
        .single();
      return (data?.metadata as Record<string, any>)?.materialStatuses || {};
    },
    enabled: !!sessionId,
  });

  const progress = useMemo(() => {
    if (!blocks || blocks.length === 0) return {};

    const progressMap: Record<string, number> = {};

    blocks.forEach((block) => {
      const totalQuestions = block.questions.length;
      if (totalQuestions === 0) {
        progressMap[block.slug] = 0;
        return;
      }

      const answeredQuestions = block.questions.filter(
        (q) => answersMap[q.id] !== undefined && answersMap[q.id] !== null
      ).length;

      // Add materials requirement for pilars that have them
      const materiais = getMateriaisPorPilar(block.slug);
      const materiaisTotal = materiais.length;
      const materiaisResolved = materiais.filter(m => {
        const status = sessionMeta?.[m.id];
        return status && (status.type === 'uploaded' || status.type === 'not_available');
      }).length;

      const total = totalQuestions + materiaisTotal;
      const answered = answeredQuestions + materiaisResolved;

      progressMap[block.slug] = Math.round((answered / total) * 100);
    });

    return progressMap;
  }, [blocks, answersMap, sessionMeta]);

  const overallProgress = useMemo(() => {
    if (!blocks || blocks.length === 0) return 0;

    let totalItems = 0;
    let answeredItems = 0;

    blocks.forEach(block => {
      totalItems += block.questions.length;
      answeredItems += block.questions.filter(q => answersMap[q.id] !== undefined).length;

      const materiais = getMateriaisPorPilar(block.slug);
      totalItems += materiais.length;
      answeredItems += materiais.filter(m => {
        const status = sessionMeta?.[m.id];
        return status && (status.type === 'uploaded' || status.type === 'not_available');
      }).length;
    });

    return totalItems > 0 ? Math.round((answeredItems / totalItems) * 100) : 0;
  }, [blocks, answersMap, sessionMeta]);

  const completedBlocks = useMemo(() => {
    return Object.entries(progress).filter(([_, p]) => p === 100).length;
  }, [progress]);

  // Auto-complete session when all questions + materials are 100%
  const { session, completeSession } = useUserDiagnosticSession();
  
  useEffect(() => {
    if (
      !session ||
      session.status !== 'in_progress' ||
      overallProgress < 100 ||
      !blocks ||
      blocks.length === 0 ||
      answersLoading
    ) return;

    // Calculate score and complete
    const doAutoComplete = async () => {
      try {
        const { data: scoreData } = await supabase
          .schema('vanguard')
          .from('diagnostic_answers')
          .select('raw_score')
          .eq('session_id', session.id)
          .not('raw_score', 'is', null);

        let calculatedScore = 0;
        let maturityLabel = 'pendente';

        if (scoreData && scoreData.length > 0) {
          const avg = scoreData.reduce((sum, a) => sum + Number(a.raw_score), 0) / scoreData.length;
          calculatedScore = Math.round(((avg - 1) / 4) * 100 * 10) / 10;

          if (calculatedScore >= 80) maturityLabel = 'otimizado';
          else if (calculatedScore >= 60) maturityLabel = 'gerenciado';
          else if (calculatedScore >= 40) maturityLabel = 'definido';
          else if (calculatedScore >= 20) maturityLabel = 'repetível';
          else maturityLabel = 'inicial';
        }

        await completeSession.mutateAsync({
          overallScore: calculatedScore,
          maturityLevel: maturityLabel,
        });
      } catch (err) {
        captureError(err, { source: 'useDiagnosticFlow', operation: 'autoComplete', extra: { sessionId: session.id } });
      }
    };

    doAutoComplete();
  }, [session, overallProgress, blocks, answersLoading, completeSession]);

  return {
    progress,
    overallProgress,
    completedBlocks,
    totalBlocks: blocks?.length || 0,
    isLoading: answersLoading,
  };
}

// Mapa de prefixos para pilares multi-bloco
// (Marketing agora é single-bloco, então não precisa mais de prefixo)
const PILAR_PREFIXES: Record<string, string> = {
  // Adicionar outros pilares multi-bloco conforme necessário
};

// Hook para buscar blocos de um pilar específico
export function usePilarBlocks(pilarSlug: string) {
  const { data: allBlocks, isLoading } = useDiagnosticBlocks();

  const pilarBlocks = useMemo(() => {
    if (!allBlocks) return [];
    
    const prefix = PILAR_PREFIXES[pilarSlug];
    
    if (prefix) {
      // Pilar multi-bloco: buscar todos os blocos com o prefixo
      return allBlocks.filter(b => b.slug.startsWith(prefix));
    } else {
      // Pilar single-bloco: buscar bloco com slug exato
      const singleBlock = allBlocks.find(b => b.slug === pilarSlug);
      return singleBlock ? [singleBlock] : [];
    }
  }, [allBlocks, pilarSlug]);

  return {
    blocks: pilarBlocks,
    isLoading,
  };
}

// Hook para buscar bloco específico por slug
export function useBlock(blockSlug: string) {
  const { data: blocks, isLoading } = useDiagnosticBlocks();

  const block = useMemo(() => {
    return blocks?.find((b) => b.slug === blockSlug) || null;
  }, [blocks, blockSlug]);

  const blockIndex = useMemo(() => {
    return blocks?.findIndex((b) => b.slug === blockSlug) ?? -1;
  }, [blocks, blockSlug]);

  const nextBlock = useMemo(() => {
    if (!blocks || blockIndex < 0 || blockIndex >= blocks.length - 1) return null;
    return blocks[blockIndex + 1];
  }, [blocks, blockIndex]);

  const prevBlock = useMemo(() => {
    if (!blocks || blockIndex <= 0) return null;
    return blocks[blockIndex - 1];
  }, [blocks, blockIndex]);

  return {
    block,
    blockIndex,
    nextBlock,
    prevBlock,
    totalBlocks: blocks?.length || 0,
    isLoading,
  };
}
