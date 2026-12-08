import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { Json } from '@/integrations/supabase/types';

// Types baseados no schema do banco
interface Diagnostic {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  version: string | null;
  is_active: boolean;
  config: Json;
  created_at: string;
  updated_at: string;
}

interface Block {
  id: string;
  diagnostic_id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  order_index: number;
  weight: number;
  config: Json;
  is_active: boolean;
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
  is_active: boolean;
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
  started_at: string | null;
  completed_at: string | null;
  notes: string | null;
  metadata: Json;
  created_at: string;
  updated_at: string;
}

interface DiagnosticAnswer {
  id: string;
  session_id: string;
  question_id: string;
  value: Json;
  raw_score: number | null;
  adjusted_score: number | null;
  evidence_url: string | null;
  evidence_verified: boolean;
  notes: string | null;
  answered_at: string;
}

interface BlockWithQuestions extends Block {
  questions: Question[];
}

interface DiagnosticWithBlocks extends Diagnostic {
  blocks: BlockWithQuestions[];
}

// Hook para buscar diagnóstico completo (com blocos e perguntas)
export function useDiagnostic(slug: string) {
  return useQuery({
    queryKey: ['diagnostic', slug],
    queryFn: async (): Promise<DiagnosticWithBlocks | null> => {
      // Buscar diagnóstico
      const { data: diagnostic, error: diagError } = await supabase
        .schema('vanguard')
        .from('diagnostic_templates')
        .select('*')
        .eq('slug', slug)
        .eq('is_active', true)
        .single();

      if (diagError) throw diagError;
      if (!diagnostic) return null;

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

          if (qError) throw qError;

          return { ...block, questions: questions || [] };
        })
      );

      return {
        ...diagnostic,
        blocks: blocksWithQuestions,
      };
    },
    enabled: !!slug,
    staleTime: 1000 * 60 * 5, // 5 minutos de cache
  });
}

// Hook para buscar todos os diagnósticos ativos
export function useDiagnostics() {
  return useQuery({
    queryKey: ['diagnostics'],
    queryFn: async (): Promise<Diagnostic[]> => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_templates')
        .select('*')
        .eq('is_active', true)
        .order('created_at');

      if (error) throw error;

      return data || [];
    },
    staleTime: 1000 * 60 * 5,
  });
}

// Hook para gerenciar sessão de diagnóstico
export function useDiagnosticSession(companyId: string | null, diagnosticId: string | null) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Buscar sessão existente ou criar nova
  const sessionQuery = useQuery({
    queryKey: ['diagnostic-session', companyId, diagnosticId],
    queryFn: async (): Promise<DiagnosticSession | null> => {
      if (!companyId || !diagnosticId) return null;

      // Buscar sessão existente
      const { data: existingSession, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .select('*')
        .eq('company_id', companyId)
        .eq('diagnostic_id', diagnosticId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      return existingSession as DiagnosticSession | null;
    },
    enabled: !!companyId && !!diagnosticId,
  });

  // Criar nova sessão
  const createSession = useMutation({
    mutationFn: async () => {
      if (!companyId || !diagnosticId || !user) {
        throw new Error('Missing required data');
      }

      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .insert({
          company_id: companyId,
          diagnostic_id: diagnosticId,
          respondent_id: user.id,
          status: 'in_progress',
          started_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['diagnostic-session', companyId, diagnosticId] });
    },
  });

  // Atualizar progresso da sessão
  const updateSession = useMutation({
    mutationFn: async (updates: Partial<DiagnosticSession>) => {
      if (!sessionQuery.data?.id) {
        throw new Error('No active session');
      }

      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionQuery.data.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['diagnostic-session', companyId, diagnosticId] });
    },
  });

  // Finalizar sessão
  const completeSession = useMutation({
    mutationFn: async ({ overallScore, maturityLevel }: { overallScore: number; maturityLevel: string }) => {
      if (!sessionQuery.data?.id) {
        throw new Error('No active session');
      }

      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .update({
          status: 'completed',
          overall_score: overallScore,
          maturity_level: maturityLevel,
          completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionQuery.data.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['diagnostic-session', companyId, diagnosticId] });
    },
  });

  return {
    session: sessionQuery.data,
    isLoading: sessionQuery.isLoading,
    error: sessionQuery.error,
    createSession,
    updateSession,
    completeSession,
  };
}

// Hook para gerenciar respostas
export function useDiagnosticAnswers(sessionId: string | null) {
  const queryClient = useQueryClient();

  // Buscar todas as respostas da sessão
  const answersQuery = useQuery({
    queryKey: ['diagnostic-answers', sessionId],
    queryFn: async (): Promise<DiagnosticAnswer[]> => {
      if (!sessionId) return [];

      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_answers')
        .select('*')
        .eq('session_id', sessionId)
        .order('answered_at');

      if (error) throw error;

      return (data || []) as DiagnosticAnswer[];
    },
    enabled: !!sessionId,
  });

  // Salvar ou atualizar resposta
  const saveAnswer = useMutation({
    mutationFn: async ({
      questionId,
      value,
      rawScore,
    }: {
      questionId: string;
      value: Json;
      rawScore?: number;
    }) => {
      if (!sessionId) {
        throw new Error('No active session');
      }

      // Upsert - insere ou atualiza
      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_answers')
        .upsert(
          {
            session_id: sessionId,
            question_id: questionId,
            value: value,
            raw_score: rawScore,
            answered_at: new Date().toISOString(),
          },
          {
            onConflict: 'session_id,question_id',
          }
        )
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['diagnostic-answers', sessionId] });
    },
  });

  // Converter respostas para mapa (questionId -> value)
  const answersMap = (answersQuery.data || []).reduce((acc, answer) => {
    acc[answer.question_id] = answer.value;
    return acc;
  }, {} as Record<string, Json>);

  return {
    answers: answersQuery.data || [],
    answersMap,
    isLoading: answersQuery.isLoading,
    error: answersQuery.error,
    saveAnswer,
  };
}

// Export types
export type { Diagnostic, Block, Question, DiagnosticSession, DiagnosticAnswer, DiagnosticWithBlocks, BlockWithQuestions };
