import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Zap, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { captureError } from "@/lib/sentry";
import { toast } from "sonner";
import { Json } from "@/integrations/supabase/types";

interface DevQuickFillProps {
  sessionId: string | undefined;
  onComplete?: () => void;
}

/**
 * Componente de desenvolvimento para preencher automaticamente
 * todas as perguntas do diagnóstico para testes rápidos.
 * 
 * Deve ser removido em produção.
 */
export function DevQuickFill({ sessionId, onComplete }: DevQuickFillProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);

  const generateMockAnswer = (inputType: string, config: Json): Json => {
    switch (inputType) {
      case 'likert':
      case 'scale':
        return Math.floor(Math.random() * 5) + 1; // 1-5

      case 'text':
        return "Resposta de teste automático para validação do fluxo.";

      case 'number':
        return Math.floor(Math.random() * 100) + 1;

      case 'currency':
        return Math.floor(Math.random() * 100000) + 10000;

      case 'percentage':
        return Math.floor(Math.random() * 100);

      case 'single_choice':
      case 'choice': {
        const options = (config as Record<string, Json>)?.options as string[] || [];
        if (options.length > 0) {
          return options[Math.floor(Math.random() * options.length)];
        }
        return "Opção A";
      }

      case 'multiple_choice': {
        const multiOptions = (config as Record<string, Json>)?.options as string[] || [];
        if (multiOptions.length > 0) {
          // Selecionar 1-3 opções aleatórias
          const count = Math.min(Math.floor(Math.random() * 3) + 1, multiOptions.length);
          const shuffled = [...multiOptions].sort(() => Math.random() - 0.5);
          return shuffled.slice(0, count);
        }
        return ["Opção A"];
      }

      case 'yes_no':
        return Math.random() > 0.5 ? "Sim" : "Não";
      
      case 'yes_no_explain':
        return {
          answer: Math.random() > 0.5 ? "Sim" : "Não",
          explanation: "Explicação de teste automático."
        };
      
      case 'list':
        return ["Item 1 de teste", "Item 2 de teste", "Item 3 de teste"];
      
      case 'funnel':
        return {
          stages: [
            { name: "Visitantes", value: 1000 },
            { name: "Leads", value: 200 },
            { name: "MQLs", value: 50 },
            { name: "SQLs", value: 20 },
            { name: "Clientes", value: 5 }
          ]
        };
      
      case 'journey_stages':
        return {
          stages: [
            { name: "Conscientização", description: "Cliente descobre a empresa" },
            { name: "Consideração", description: "Cliente avalia opções" },
            { name: "Decisão", description: "Cliente decide comprar" },
            { name: "Retenção", description: "Cliente continua comprando" }
          ]
        };
      
      case 'tools_by_area':
        return {
          areas: [
            { name: "Marketing", tools: ["HubSpot", "Google Analytics"] },
            { name: "Vendas", tools: ["Pipedrive", "Salesforce"] },
            { name: "Financeiro", tools: ["ContaAzul", "Omie"] }
          ]
        };
      
      case 'area_mapping':
        return {
          areas: [
            { name: "Marketing", responsavel: "João", qtdPessoas: 3 },
            { name: "Vendas", responsavel: "Maria", qtdPessoas: 5 },
            { name: "Operações", responsavel: "Pedro", qtdPessoas: 10 }
          ]
        };
      
      default:
        return "Resposta padrão de teste";
    }
  };

  const fillAllQuestions = async () => {
    if (!sessionId) {
      toast.error("Sessão não encontrada");
      return;
    }

    setIsLoading(true);
    setProgress(0);

    try {
      // 1. Buscar todas as perguntas ativas
      const { data: questions, error: questionsError } = await supabase
        .schema('vanguard')
        .from('diagnostic_questions')
        .select('id, input_type, config, block_id')
        .eq('is_active', true)
        .order('order_index');

      if (questionsError) throw questionsError;

      if (!questions || questions.length === 0) {
        toast.error("Nenhuma pergunta encontrada");
        return;
      }

      // 2. Buscar respostas já existentes para esta sessão
      const { data: existingAnswers } = await supabase
        .schema('vanguard')
        .from('diagnostic_answers')
        .select('question_id')
        .eq('session_id', sessionId);

      const answeredIds = new Set(existingAnswers?.map(a => a.question_id) || []);

      // 3. Filtrar apenas perguntas não respondidas
      const unansweredQuestions = questions.filter(q => !answeredIds.has(q.id));

      if (unansweredQuestions.length === 0) {
        toast.info("Todas as perguntas já foram respondidas!");
        setIsLoading(false);
        return;
      }

      toast.info(`Preenchendo ${unansweredQuestions.length} perguntas...`);

      // 4. Criar respostas em lotes
      const batchSize = 20;
      const batches = [];
      
      for (let i = 0; i < unansweredQuestions.length; i += batchSize) {
        batches.push(unansweredQuestions.slice(i, i + batchSize));
      }

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        
        const answers = batch.map(question => ({
          session_id: sessionId,
          question_id: question.id,
          value: generateMockAnswer(question.input_type, question.config),
          raw_score: ['likert', 'scale'].includes(question.input_type) 
            ? Math.floor(Math.random() * 5) + 1 
            : null,
        }));

        const { error: insertError } = await supabase
          .schema('vanguard')
          .from('diagnostic_answers')
          .upsert(answers, {
            onConflict: 'session_id,question_id',
            ignoreDuplicates: false 
          });

        if (insertError) throw insertError;

        const progressPercent = Math.round(((batchIndex + 1) / batches.length) * 100);
        setProgress(progressPercent);
      }

      toast.success(`✅ ${unansweredQuestions.length} respostas inseridas com sucesso!`);
      
      // Dar um refresh na página para recarregar os dados
      if (onComplete) {
        onComplete();
      } else {
        window.location.reload();
      }

    } catch (error) {
      captureError(error, { source: 'DevQuickFill', operation: 'fillQuestions' });
      toast.error("Erro ao preencher perguntas.");
    } finally {
      setIsLoading(false);
      setProgress(0);
    }
  };

  // Só mostrar em desenvolvimento
  if (import.meta.env.PROD) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <Button
        variant="outline"
        size="sm"
        onClick={fillAllQuestions}
        disabled={isLoading || !sessionId}
        className="bg-amber-500/20 border-amber-500/50 text-amber-400 hover:bg-amber-500/30 gap-2"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            {progress}%
          </>
        ) : (
          <>
            <Zap className="w-4 h-4" />
            Quick Fill (DEV)
          </>
        )}
      </Button>
    </div>
  );
}
