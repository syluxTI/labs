import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useParams, useNavigate, Navigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { captureError } from "@/lib/sentry";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, SkipForward, X, Loader2, Eye, Check } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  useBlock, 
  useUserDiagnosticSession, 
  useDiagnosticAnswers,
  useDiagnosticBlocks
} from "@/hooks/useDiagnosticFlow";
import { useAuthContext } from "@/contexts/AuthContext";
import { QuestionCard } from "@/components/diagnostico/QuestionCard";
import { BlockProgress } from "@/components/diagnostico/BlockProgress";
import { PillarCompletion } from "@/components/diagnostico/PillarCompletion";
import { BlockIntro } from "@/components/diagnostico/BlockIntro";
import { MateriaisSection } from "@/components/diagnostico/MateriaisSection";
import { ThematicBlockMilestone } from "@/components/diagnostico/ThematicBlockMilestone";
import { MateriaisResumo } from "@/components/diagnostico/MateriaisResumo";
import { useMaterialStatuses } from "@/hooks/useMaterialStatuses";
import { getMateriaisPorPilar } from "@/data/materiais-validacao";
import { Json } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { SkeletonLines, SkeletonCards, SkeletonRows } from "@/components/shared/Skeletons";

// Interface para blocos temáticos derivados de config.category
interface ThematicBlock {
  id: string;
  name: string;
  category: string;
  questionIds: string[];
  firstOrderIndex: number;
}

// Mapear input_type do banco para tipo do componente
const mapInputType = (dbType: string): string => {
  const map: Record<string, string> = {
    likert: 'escala',
    scale: 'escala',
    text: 'texto',
    number: 'numero',
    currency: 'moeda',
    percentage: 'percentual',
    single_choice: 'escolha_unica',
    multiple_choice: 'escolha_multipla',
    choice: 'escolha_unica', // Escolha única do banco (Financeiro, etc)
    yes_no: 'sim_nao',
    list: 'lista',
    funnel: 'funnel',
    journey_stages: 'journey_stages',
    tools_by_area: 'tools_by_area',
    yes_no_explain: 'yes_no_explain',
    area_mapping: 'mapeamento_areas',
  };
  return map[dbType] || dbType;
};

// Tipos que o usuário responde com UM gesto (clique/tecla): salvar na hora.
// Todo o resto é construído aos poucos (digitando, montando lista/tabela/funil)
// e dispara onChange a cada tecla — esses vão para a fila com debounce.
const TIPOS_RESPOSTA_IMEDIATA = new Set(['escala', 'escolha_unica', 'sim_nao']);

// Janela de coalescência do autosave. Curta o bastante para sobreviver a um
// "fechei a aba", longa o bastante para não gravar a cada tecla.
const AUTOSAVE_DEBOUNCE_MS = 600;

const DiagnosticoPilarIntegrado = () => {
  const { pilar, bloco } = useParams<{ pilar: string; bloco: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isViewOnly = searchParams.get('modo') === 'visualizar';
  const { isAuthenticated, isLoading: authLoading, company } = useAuthContext();
  
  // Usar 'bloco' se disponível, senão usar 'pilar' (para pilares single-bloco)
  const blockSlug = bloco || pilar || '';

  // Estados locais
  const [mostrarIntro, setMostrarIntro] = useState(true);
  const [perguntaAtualIndex, setPerguntaAtualIndex] = useState<number | null>(null);
  const [mostrarMateriais, setMostrarMateriais] = useState(false);
  const [mostrarCelebracao, setMostrarCelebracao] = useState(false);
  const [localAnswers, setLocalAnswers] = useState<Record<string, any>>({});
  const [initialized, setInitialized] = useState(false);
  const [mostrarMilestoneBloco, setMostrarMilestoneBloco] = useState<ThematicBlock | null>(null);
  const [ultimoBlocoTematicoCompleto, setUltimoBlocoTematicoCompleto] = useState<string | null>(null);

  // Fila de autosave: questionId -> último valor digitado ainda não gravado.
  // Coalescer por pergunta (last write wins) evita a enxurrada de mutações que
  // corria em paralelo e podia gravar fora de ordem.
  const pendingSavesRef = useRef<Map<string, { value: Json; rawScore?: number }>>(new Map());
  const autosaveTimerRef = useRef<number | null>(null);

  // Posição já persistida, para não reescrever a mesma linha a cada resposta.
  const lastPersistedPositionRef = useRef<string | null>(null);

  // Auto-advance timer (uma seleção em perguntas single-select vai para a próxima)
  const autoAdvanceRef = useRef<number | null>(null);
  const avancarRef = useRef<() => void>(() => {});

  // Hooks de dados
  const { data: allBlocks } = useDiagnosticBlocks();
  const { block, blockIndex, nextBlock, prevBlock, totalBlocks, isLoading: blockLoading } = useBlock(blockSlug);
  const { session, getOrCreateSession, updatePosition, completeSession, isReady: sessionReady } = useUserDiagnosticSession();
  const { answersMap, saveAnswer, isLoading: answersLoading, isReady: answersReady, isSaving } = useDiagnosticAnswers(session?.id || null);

  // Refs espelhando o que os callbacks de unmount/visibilitychange precisam ler
  // sem virar dependência (e sem recriar os listeners a cada render).
  const saveAnswerRef = useRef(saveAnswer);
  const updatePositionRef = useRef(updatePosition);
  const sessionIdRef = useRef<string | null>(null);
  useEffect(() => { saveAnswerRef.current = saveAnswer; }, [saveAnswer]);
  useEffect(() => { updatePositionRef.current = updatePosition; }, [updatePosition]);
  useEffect(() => { sessionIdRef.current = session?.id ?? null; }, [session?.id]);
  const { statusMap: materialStatuses, markUploaded, markNotAvailable: persistMarkNotAvailable, unmark: persistUnmark } = useMaterialStatuses(session?.id || null);

  // Reset quando muda de pilar
  useEffect(() => {
    setInitialized(false);
    setPerguntaAtualIndex(null);
    lastPersistedPositionRef.current = null;
    setMostrarMateriais(false);
    setMostrarCelebracao(false);
    // Mostrar intro apenas se não há respostas anteriores neste bloco
    setMostrarIntro(true);
  }, [pilar, blockSlug]);

  // Garantir sessão existe
  useEffect(() => {
    if (company && !session && !getOrCreateSession.isPending) {
      getOrCreateSession.mutate();
    }
  }, [company, session, getOrCreateSession]);

  // Sincronizar respostas do banco para estado local
  useEffect(() => {
    if (!answersMap || Object.keys(answersMap).length === 0) return;

    // Importante: NÃO sobrescrever valores já digitados no client.
    // O hook de respostas faz refetch a cada save (invalidateQueries), e
    // respostas antigas podem chegar depois, “cortando” o texto no input.
    // IMPORTANTE: só atualize o state se houver alguma mudança real.
    // Se `answersMap` trocar de identidade a cada render (mesmo com mesmo conteúdo),
    // retornar sempre um novo objeto aqui causa “Maximum update depth exceeded”.
    setLocalAnswers((prev) => {
      let changed = false;
      const next = { ...prev };

      for (const [key, val] of Object.entries(answersMap)) {
        // O hook pode incluir chaves com `undefined` (não respondidas) e/ou
        // recriar o objeto `answersMap` a cada render. Se tratarmos `undefined`
        // como valor válido, caímos em loop de setState.
        if (val === undefined) continue;

        // Queremos preencher apenas quando a chave NÃO existe no state local,
        // sem confundir "chave ausente" com "chave presente com undefined".
        if (!Object.prototype.hasOwnProperty.call(next, key)) {
          next[key] = val;
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [answersMap]);

  // Grava agora tudo o que estiver na fila. Se a sessão ainda não existe, a
  // fila é preservada — o efeito abaixo reprocessa assim que ela aparece, em
  // vez de descartar a resposta do usuário.
  const flushPendingAnswers = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (pendingSavesRef.current.size === 0) return;
    if (!sessionIdRef.current) return;

    const entries = Array.from(pendingSavesRef.current.entries());
    pendingSavesRef.current.clear();
    for (const [questionId, { value, rawScore }] of entries) {
      saveAnswerRef.current.mutate({ questionId, value, rawScore });
    }
  }, []);

  const queueAnswerSave = useCallback(
    (questionId: string, value: Json, rawScore: number | undefined, imediato: boolean) => {
      pendingSavesRef.current.set(questionId, { value, rawScore });

      if (imediato) {
        flushPendingAnswers();
        return;
      }

      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        autosaveTimerRef.current = null;
        flushPendingAnswers();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [flushPendingAnswers]
  );

  // Registra no banco até onde o usuário chegou. Deduplica para não reescrever
  // a sessão a cada resposta na mesma pergunta.
  const persistPosition = useCallback((blockId: string, questionIndex: number) => {
    if (!sessionIdRef.current) return;
    const key = `${blockId}:${questionIndex}`;
    if (lastPersistedPositionRef.current === key) return;
    lastPersistedPositionRef.current = key;
    updatePositionRef.current.mutate({ blockId, questionIndex });
  }, []);

  // A sessão chegou depois das primeiras respostas: grava o que ficou na fila.
  useEffect(() => {
    if (session?.id && pendingSavesRef.current.size > 0) {
      flushPendingAnswers();
    }
  }, [session?.id, flushPendingAnswers]);

  // Saída da página sem clicar em "Sair": aba escondida, app em background,
  // navegação do browser ou unmount da rota. Sem isso o último valor digitado
  // morria dentro do debounce.
  useEffect(() => {
    const flushOnHide = () => {
      if (document.visibilityState === 'hidden') flushPendingAnswers();
    };
    document.addEventListener('visibilitychange', flushOnHide);
    window.addEventListener('pagehide', flushPendingAnswers);
    return () => {
      document.removeEventListener('visibilitychange', flushOnHide);
      window.removeEventListener('pagehide', flushPendingAnswers);
      flushPendingAnswers();
    };
  }, [flushPendingAnswers]);

  // Inicializar posição baseada na sessão e respostas existentes
  useEffect(() => {
    if (initialized || !block || answersLoading) return;

    // Só inicializa com a foto completa. `answersLoading` sozinho não serve:
    // enquanto a sessão não resolve, a query de respostas fica desabilitada e
    // reporta isLoading === false — inicializar aí congela o formulário na
    // pergunta 1, com a intro de novo, mesmo tendo respostas no banco
    // (`initialized` nunca mais deixa o efeito rodar).
    if (!sessionReady) return;
    if (session?.id && !answersReady) return;

    const perguntas = block.questions || [];
    
    // Verificar se estamos no bloco certo da sessão
    const isCurrentBlock = session?.current_block_id === block.id;
    
    // Verificar se há alguma resposta neste bloco
    const hasAnswersInBlock = perguntas.some(p => answersMap[p.id] !== undefined);
    
    // Se há respostas neste bloco ou é modo visualização, pular a intro
    if (hasAnswersInBlock || isViewOnly) {
      setMostrarIntro(false);
    }
    
    if (isCurrentBlock && session?.current_question_index !== null && session?.current_question_index !== undefined) {
      // Retomar de onde parou neste bloco
      setPerguntaAtualIndex(Math.min(session.current_question_index, perguntas.length - 1));
    } else {
      // Encontrar primeira pergunta não respondida neste bloco
      const firstUnanswered = perguntas.findIndex(p => answersMap[p.id] === undefined);
      setPerguntaAtualIndex(firstUnanswered >= 0 ? firstUnanswered : 0);
    }
    
    setInitialized(true);
  }, [block, session, answersMap, answersLoading, answersReady, sessionReady, initialized, isViewOnly]);

  // Dados derivados (sempre calculados, independente do estado de loading)
  const perguntas = block?.questions || [];
  const perguntaAtual = perguntaAtualIndex !== null ? perguntas[perguntaAtualIndex] : null;
  const totalPerguntas = perguntas.length;

  // Calcular número da pergunta global - DEVE estar antes dos early returns
  const numeroPerguntaGlobal = useMemo(() => {
    if (!allBlocks || perguntaAtualIndex === null) return 1;
    let count = 0;
    for (let i = 0; i < blockIndex; i++) {
      count += allBlocks[i].questions.length;
    }
    return count + perguntaAtualIndex + 1;
  }, [allBlocks, blockIndex, perguntaAtualIndex]);

  const totalPerguntasGlobal = useMemo(() => {
    if (!allBlocks) return totalPerguntas;
    return allBlocks.reduce((sum, b) => sum + b.questions.length, 0);
  }, [allBlocks, totalPerguntas]);

  // Navegação por pilar - todos os pilares são single-bloco agora
  // Marketing não é mais multi-bloco (era mkt_*, agora é apenas 'marketing')
  const isMarketingPilar = false; // Marketing agora é single-bloco igual aos outros
  const marketingBlocks: typeof allBlocks = []; // Não há mais blocos separados de marketing

  const pilarNav = useMemo(() => {
    return {
      blocks: allBlocks || [],
      index: blockIndex,
      total: totalBlocks,
      next: nextBlock,
      prev: prevBlock,
    };
  }, [allBlocks, blockIndex, totalBlocks, nextBlock, prevBlock]);

  // Calcular progresso do bloco atual
  const progressoBloco = useMemo(() => {
    if (totalPerguntas === 0) return 0;
    const respondidas = perguntas.filter(p => localAnswers[p.id] !== undefined).length;
    return Math.round((respondidas / totalPerguntas) * 100);
  }, [perguntas, localAnswers, totalPerguntas]);

  // Agrupar perguntas em blocos temáticos baseado em config.category
  const blocosTematicosDoPilar = useMemo((): ThematicBlock[] => {
    if (!perguntas || perguntas.length === 0) return [];
    
    const blocosMap = new Map<string, ThematicBlock>();
    
    perguntas.forEach((p, idx) => {
      const config = p.config as Record<string, any> | null;
      const category = config?.category || 'geral';
      const blockName = config?.block_name || 'Geral';
      
      if (!blocosMap.has(category)) {
        blocosMap.set(category, {
          id: `thematic_${category}`,
          name: blockName,
          category,
          questionIds: [],
          firstOrderIndex: idx,
        });
      }
      blocosMap.get(category)!.questionIds.push(p.id);
    });
    
    // Ordenar por primeira pergunta
    return Array.from(blocosMap.values()).sort((a, b) => a.firstOrderIndex - b.firstOrderIndex);
  }, [perguntas]);

  // Determinar bloco temático atual
  const blocoTematicoAtual = useMemo(() => {
    if (!perguntaAtual) return null;
    const config = perguntaAtual.config as Record<string, any> | null;
    const category = config?.category || 'geral';
    return blocosTematicosDoPilar.find(b => b.category === category) || null;
  }, [perguntaAtual, blocosTematicosDoPilar]);

  // Índice do bloco temático atual
  const blocoTematicoAtualIndex = useMemo(() => {
    if (!blocoTematicoAtual) return 0;
    return blocosTematicosDoPilar.findIndex(b => b.id === blocoTematicoAtual.id);
  }, [blocoTematicoAtual, blocosTematicosDoPilar]);

  // Verificar quais blocos temáticos estão completos
  const blocosTematicoCompletos = useMemo(() => {
    return new Set(
      blocosTematicosDoPilar
        .filter(bloco => bloco.questionIds.every(qId => localAnswers[qId] !== undefined))
        .map(b => b.id)
    );
  }, [blocosTematicosDoPilar, localAnswers]);

  // Handlers
  const scheduleAutoAdvance = useCallback(() => {
    if (autoAdvanceRef.current !== null) {
      window.clearTimeout(autoAdvanceRef.current);
    }
    autoAdvanceRef.current = window.setTimeout(() => {
      autoAdvanceRef.current = null;
      avancarRef.current();
    }, 400);
  }, []);

  const handleResposta = useCallback((value: any) => {
    if (!perguntaAtual || isViewOnly) return;

    setLocalAnswers(prev => ({
      ...prev,
      [perguntaAtual.id]: value
    }));

    const mapped = mapInputType(perguntaAtual.input_type);
    const imediato = TIPOS_RESPOSTA_IMEDIATA.has(mapped);
    const rawScore = typeof value === 'number' ? value : undefined;

    // Toda resposta vai para a fila — inclusive antes da sessão existir, caso
    // em que o flush acontece assim que ela é criada.
    queueAnswerSave(perguntaAtual.id, value as Json, rawScore, imediato);

    // Cada resposta concluída também registra o avanço na sessão, e não só o
    // clique em "Continuar": quem responde e sai volta onde parou.
    if (block && perguntaAtualIndex !== null) {
      persistPosition(block.id, perguntaAtualIndex);
    }

    // Auto-advance em perguntas single-select (escala, escolha_unica, sim_nao)
    if (imediato) scheduleAutoAdvance();
  }, [perguntaAtual, isViewOnly, queueAnswerSave, scheduleAutoAdvance, block, perguntaAtualIndex, persistPosition]);

  const podeAvancar = useCallback(() => {
    // Em modo visualização, sempre pode navegar
    if (isViewOnly) return true;
    if (!perguntaAtual) return false;
    if (!perguntaAtual.is_required) return true;
    const resposta = localAnswers[perguntaAtual.id];
    return resposta !== undefined && resposta !== null && resposta !== "";
  }, [perguntaAtual, localAnswers, isViewOnly]);

  const avancar = useCallback(() => {
    if (perguntaAtualIndex === null) return;
    if (!podeAvancar()) return;

    // Em modo visualização, apenas navega entre perguntas sem salvar
    if (isViewOnly) {
      if (perguntaAtualIndex >= totalPerguntas - 1) {
        // Última pergunta: voltar para a lista de pilares
        navigate('/vanguard/diagnostico');
      } else {
        setPerguntaAtualIndex(perguntaAtualIndex + 1);
      }
      return;
    }

    // Garante que o texto atual seja persistido antes de navegar
    flushPendingAnswers();

    // Verificar se a próxima pergunta muda de bloco temático
    const nextIndex = perguntaAtualIndex + 1;
    const currentCategory = (perguntaAtual?.config as Record<string, any>)?.category || 'geral';
    const nextQuestion = perguntas[nextIndex];
    const nextCategory = nextQuestion ? ((nextQuestion.config as Record<string, any>)?.category || 'geral') : null;
    
    // Se mudou de categoria e não é o último bloco temático, mostrar milestone
    if (nextQuestion && nextCategory !== currentCategory && blocoTematicoAtual) {
      // Verificar se o bloco atual está realmente completo
      const currentBlockComplete = blocoTematicoAtual.questionIds.every(
        qId => localAnswers[qId] !== undefined || qId === perguntaAtual?.id
      );
      
      if (currentBlockComplete && ultimoBlocoTematicoCompleto !== blocoTematicoAtual.id) {
        setUltimoBlocoTematicoCompleto(blocoTematicoAtual.id);
        setMostrarMilestoneBloco(blocoTematicoAtual);
        // Avança para próxima pergunta em background
        setPerguntaAtualIndex(nextIndex);
        if (block) persistPosition(block.id, nextIndex);
        return;
      }
    }

    // Se é a última pergunta do bloco -> mostrar materiais
    if (perguntaAtualIndex >= totalPerguntas - 1) {
      // Mostrar milestone do último bloco temático se ainda não foi mostrado
      if (blocoTematicoAtual && ultimoBlocoTematicoCompleto !== blocoTematicoAtual.id) {
        setUltimoBlocoTematicoCompleto(blocoTematicoAtual.id);
        setMostrarMilestoneBloco(blocoTematicoAtual);
        return;
      }
      
      // Materiais são opcionais por pilar
      const materiaisDoPilar = getMateriaisPorPilar(pilar || "");
      if (materiaisDoPilar.length > 0) setMostrarMateriais(true);
      else setMostrarCelebracao(true);
    } else {
      setPerguntaAtualIndex(nextIndex);
      // Atualizar posição no banco
      if (block) persistPosition(block.id, nextIndex);
    }
  }, [perguntaAtualIndex, podeAvancar, totalPerguntas, block, persistPosition, flushPendingAnswers, pilar, navigate, pilarNav.next, perguntaAtual, perguntas, blocoTematicoAtual, localAnswers, ultimoBlocoTematicoCompleto, isViewOnly]);

  // Mantém ref do avancar mais recente (para o auto-advance via setTimeout)
  useEffect(() => {
    avancarRef.current = avancar;
  }, [avancar]);

  // Limpa timer pendente ao trocar de pergunta ou desmontar
  useEffect(() => {
    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [perguntaAtualIndex]);

  const voltar = useCallback(() => {
    if (perguntaAtualIndex === null) return;
    flushPendingAnswers();
    if (perguntaAtualIndex > 0) {
      const prevIndex = perguntaAtualIndex - 1;
      setPerguntaAtualIndex(prevIndex);
      if (block) persistPosition(block.id, prevIndex);
    } else if (isMarketingPilar && pilarNav.prev) {
      navigate(`/vanguard/diagnostico/${pilar}/${pilarNav.prev.slug}`);
    } else {
      // Voltar para a lista de blocos do pilar
      navigate(`/vanguard/diagnostico/${pilar}`);
    }
  }, [perguntaAtualIndex, navigate, pilar, isMarketingPilar, pilarNav.prev, block, persistPosition, flushPendingAnswers]);

  const pularPergunta = useCallback(() => {
    if (!perguntaAtual?.is_required) {
      avancar();
    }
  }, [perguntaAtual, avancar]);

  // Upload de material concluído
  const handleMaterialUploadSuccess = useCallback((materialId: string, fileUrl: string) => {
    markUploaded(materialId, fileUrl);
  }, [markUploaded]);

  const handleMarkNotAvailable = useCallback((materialId: string) => {
    persistMarkNotAvailable(materialId);
  }, [persistMarkNotAvailable]);

  const handleUnmarkNotAvailable = useCallback((materialId: string) => {
    persistUnmark(materialId);
  }, [persistUnmark]);

  // Continuar após marcar materiais
  const handleContinueFromMateriais = useCallback(() => {
    setMostrarMateriais(false);
    setMostrarCelebracao(true);
  }, []);

  // Handler para fechar milestone de bloco temático
  const handleMilestoneComplete = useCallback(() => {
    setMostrarMilestoneBloco(null);
  }, []);

  const continuarParaProximoBloco = useCallback(async () => {
    flushPendingAnswers();
    setMostrarCelebracao(false);
    
    // Verificar se é o último pilar
    const isLastPillar = blockIndex >= totalBlocks - 1;
    
    if (isLastPillar) {
      // Calcular score real baseado na média das respostas Likert
      try {
        let calculatedScore = 0;
        let maturityLabel = 'pendente';
        
        if (session?.id) {
          const { data: scoreData } = await supabase
            .schema('vanguard')
            .from('diagnostic_answers')
            .select('raw_score')
            .eq('session_id', session.id)
            .not('raw_score', 'is', null);
          
          if (scoreData && scoreData.length > 0) {
            const avg = scoreData.reduce((sum, a) => sum + Number(a.raw_score), 0) / scoreData.length;
            // Converter média 1-5 para percentual 0-100
            calculatedScore = Math.round(((avg - 1) / 4) * 100 * 10) / 10;
            
            if (calculatedScore >= 80) maturityLabel = 'otimizado';
            else if (calculatedScore >= 60) maturityLabel = 'gerenciado';
            else if (calculatedScore >= 40) maturityLabel = 'definido';
            else if (calculatedScore >= 20) maturityLabel = 'repetível';
            else maturityLabel = 'inicial';
          }
        }
        
        await completeSession.mutateAsync({ 
          overallScore: calculatedScore,
          maturityLevel: maturityLabel
        });
      } catch (error) {
        captureError(error, { source: 'DiagnosticoPilarIntegrado', operation: 'completeSession' });
      }
      navigate('/vanguard/agendar-devolutiva');
      return;
    }
    
    if (isMarketingPilar) {
      if (pilarNav.next && (pilarNav.next.slug || "").startsWith("mkt_")) {
        navigate(`/vanguard/diagnostico/${pilar}/${pilarNav.next.slug}`);
      } else {
        navigate(`/vanguard/diagnostico`);
      }
      return;
    }

    if (nextBlock) {
      navigate(`/vanguard/diagnostico/${pilar}/${nextBlock.slug}`);
    } else {
      // Voltar para a lista de blocos do pilar
      navigate(`/vanguard/diagnostico/${pilar}`);
    }
  }, [nextBlock, navigate, flushPendingAnswers, pilar, isMarketingPilar, pilarNav.next, blockIndex, totalBlocks, completeSession]);

  const sair = useCallback(() => {
    flushPendingAnswers();
    navigate(`/vanguard/diagnostico`);
  }, [navigate, flushPendingAnswers, pilar]);

  // Keyboard navigation — listener global para que o usuário não precise clicar antes
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Ignorar se o target for um input de texto ou textarea
    const target = e.target as HTMLElement | null;
    const isTypingElement = !!target && (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable
    );

    // Para inputs de texto, só capturar Ctrl+Enter para avançar
    if (isTypingElement) {
      if (e.key === "Enter" && e.ctrlKey && podeAvancar()) {
        e.preventDefault();
        avancar();
      }
      return; // Não processar outras teclas quando estiver digitando
    }

    if (e.key === "Enter" && podeAvancar()) {
      avancar();
    }
    if (e.key === "ArrowRight" && podeAvancar()) {
      avancar();
    }
    if (e.key === "ArrowLeft") {
      voltar();
    }
    // Atalhos numéricos para perguntas single-select
    if (!perguntaAtual) return;
    const mapped = mapInputType(perguntaAtual.input_type);
    const num = parseInt(e.key);
    if (!Number.isFinite(num)) return;

    if (mapped === "escala" && num >= 1 && num <= 5) {
      handleResposta(num);
    } else if (mapped === "sim_nao" && (num === 1 || num === 2)) {
      handleResposta(num === 1);
    } else if (mapped === "escolha_unica") {
      const cfg = perguntaAtual.config as Record<string, any> | null;
      const opcoes: any[] = cfg?.opcoes || cfg?.options || [];
      if (num >= 1 && num <= opcoes.length) {
        const opcao = opcoes[num - 1];
        const valor = typeof opcao === "string" ? opcao : (opcao?.valor ?? opcao?.value ?? opcao?.label);
        if (valor !== undefined) handleResposta(valor);
      }
    }
  }, [podeAvancar, avancar, voltar, perguntaAtual, handleResposta]);

  // Listener global para que as teclas funcionem sem o usuário precisar clicar antes
  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Handler para iniciar após intro - DEVE vir antes dos early returns
  const handleStartAfterIntro = useCallback(() => {
    setMostrarIntro(false);
  }, []);

  // Determinar quais blocos usar para o progresso
  // - Marketing: usa todos os sub-blocos mkt_*
  // - Outros pilares: usa apenas o bloco atual (single-block)
  // DEVE vir antes dos early returns pois é um hook
  const blocosParaProgresso = useMemo(() => {
    if (isMarketingPilar) {
      return marketingBlocks;
    }
    // Para pilares single-block, retorna apenas o bloco atual
    return block ? [block] : [];
  }, [isMarketingPilar, marketingBlocks, block]);

  // Adaptar blocos temáticos para BlockProgress - DEVE vir antes dos early returns
  const blocosAdaptados = useMemo(() => {
    const perguntasArr = block?.questions || [];
    
    // Se tem blocos temáticos (mais de 1), usar esses
    if (blocosTematicosDoPilar.length > 1) {
      return blocosTematicosDoPilar.map(b => ({
        id: b.id,
        titulo: b.name,
        perguntas: b.questionIds.map(qId => {
          const q = perguntasArr.find(p => p.id === qId);
          return q ? {
            id: q.id,
            texto: q.text,
            tipo: mapInputType(q.input_type) as any,
            obrigatoria: q.is_required,
          } : null;
        }).filter(Boolean),
      }));
    }
    
    // Marketing multi-bloco
    if (isMarketingPilar) {
      return marketingBlocks.map(b => ({
        id: b.id,
        titulo: b.name,
        perguntas: (b.questions || []).map(q => ({
          id: q.id,
          texto: q.text,
          tipo: mapInputType(q.input_type) as any,
          obrigatoria: q.is_required,
        })),
      }));
    }
    
    // Fallback: bloco único
    return block ? [{
      id: block.id,
      titulo: block.name,
      perguntas: (block.questions || []).map(q => ({
        id: q.id,
        texto: q.text,
        tipo: mapInputType(q.input_type) as any,
        obrigatoria: q.is_required,
      })),
    }] : [];
  }, [blocosTematicosDoPilar, isMarketingPilar, marketingBlocks, block]);

  // Blocos completos - DEVE vir antes dos early returns
  const blocosCompletos = useMemo(() => {
    if (blocosTematicosDoPilar.length > 1) {
      return blocosTematicoCompletos;
    }
    
    if (isMarketingPilar) {
      return new Set(
        marketingBlocks
          .filter(b => (b.questions || []).length > 0 && (b.questions || []).every(q => localAnswers[q.id] !== undefined))
          .map(b => b.id)
      );
    }
    
    // Fallback
    const perguntasArr = block?.questions || [];
    const allComplete = perguntasArr.length > 0 && perguntasArr.every(p => localAnswers[p.id] !== undefined);
    return allComplete && block ? new Set([block.id]) : new Set<string>();
  }, [blocosTematicosDoPilar, blocosTematicoCompletos, isMarketingPilar, marketingBlocks, localAnswers, block]);

  // Índice do bloco atual para BlockProgress - DEVE vir antes dos early returns
  const blocoAtualIndexParaProgress = useMemo(() => {
    if (blocosTematicosDoPilar.length > 1) {
      return blocoTematicoAtualIndex;
    }
    if (isMarketingPilar) {
      return pilarNav.index;
    }
    return 0;
  }, [blocosTematicosDoPilar.length, blocoTematicoAtualIndex, isMarketingPilar, pilarNav.index]);

  // Loading/guard clauses DEVEM vir depois de TODOS os hooks (useMemo/useCallback/etc)
  if (authLoading || blockLoading || perguntaAtualIndex === null) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6 p-4">
        <SkeletonLines lines={2} label="Carregando diagnóstico" />
        <SkeletonCards count={1} columns={1} cardClassName="h-64" />
        <SkeletonRows rows={3} rowClassName="h-10" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!pilar || !block) {
    return <Navigate to="/vanguard/diagnostico" replace />;
  }

  if (!company) {
    return <Navigate to="/vanguard/diagnostico" replace />;
  }

  // Render intro
  if (mostrarIntro) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] overflow-y-auto">
        <BlockIntro
          blockSlug={block.slug}
          blockName={block.name}
          blockDescription={block.description}
          blockIndex={blockIndex}
          totalBlocks={totalBlocks}
          totalQuestions={totalPerguntas}
          estimatedMinutes={Math.ceil(totalPerguntas * 0.5)}
          onStart={handleStartAfterIntro}
        />
      </div>
    );
  }

  // Render materiais de validação
  if (mostrarMateriais) {
    // Materiais são definidos por PILAR (marketing, vendas, etc.), não por slug de sub-bloco (mkt_*).
    const materiaisDoBloco = getMateriaisPorPilar(pilar);
    return (
      <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center p-4 py-12">
        <MateriaisSection
          materiais={materiaisDoBloco}
          materialStatuses={materialStatuses}
          sessionId={session?.id || ''}
          companyId={company?.id || ''}
          onUploadSuccess={handleMaterialUploadSuccess}
          onMarkNotAvailable={handleMarkNotAvailable}
          onUnmarkNotAvailable={handleUnmarkNotAvailable}
          onContinue={handleContinueFromMateriais}
        />
      </div>
    );
  }

  // Render celebração de pilar completo
  if (mostrarCelebracao) {
    const isLastPillar = blockIndex >= totalBlocks - 1;
    return (
      <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center p-4 overflow-y-auto">
        <PillarCompletion
          pillarName={block.name}
          pillarNumber={blockIndex + 1}
          totalPillars={totalBlocks}
          totalQuestions={totalPerguntas}
          onContinue={continuarParaProximoBloco}
          isLastPillar={isLastPillar}
        />
      </div>
    );
  }

  // Adaptar pergunta para componente
  const config = perguntaAtual?.config as Record<string, any> | null;
  const perguntaAdaptada = perguntaAtual ? {
    id: perguntaAtual.id,
    texto: perguntaAtual.text,
    tipo: mapInputType(perguntaAtual.input_type) as any,
    obrigatoria: perguntaAtual.is_required,
    ajuda: perguntaAtual.description || undefined,
    placeholder: config?.placeholder,
    opcoes: config?.opcoes || config?.options, // Suporta ambos: português e inglês
    sufixo: config?.sufixo || config?.suffix,
  } : null;


  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Milestone de bloco temático */}
      {mostrarMilestoneBloco && (
        <ThematicBlockMilestone
          blockName={mostrarMilestoneBloco.name}
          blockNumber={blocosTematicosDoPilar.findIndex(b => b.id === mostrarMilestoneBloco.id) + 1}
          totalBlocks={blocosTematicosDoPilar.length}
          onComplete={handleMilestoneComplete}
        />
      )}

      {/* Header fixo */}
      <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-lg border-b border-border">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={sair}
              className="gap-2"
            >
              <X className="w-4 h-4" />
              Sair
            </Button>

            <div className="text-center">
              <div className="flex items-center justify-center gap-2">
                <h1 className="text-sm font-semibold">{block.name}</h1>
                {isViewOnly && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
                    <Eye className="w-3 h-3" />
                    Somente leitura
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {blocosTematicosDoPilar.length > 1
                  ? `${blocoTematicoAtual?.name || 'Bloco'} (${blocoTematicoAtualIndex + 1}/${blocosTematicosDoPilar.length})`
                  : isMarketingPilar
                    ? `Bloco ${pilarNav.index + 1} de ${pilarNav.total}`
                    : `Pilar ${blockIndex + 1} de ${totalBlocks}`}
              </p>
            </div>

            <div className="w-20" />
          </div>

          {/* Barra de progresso geral */}
          <div className="relative h-2 bg-secondary rounded-full overflow-hidden">
            <motion.div
              className="absolute inset-y-0 left-0 bg-[#93000E] rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progressoBloco}%` }}
              transition={{ type: "spring", stiffness: 100, damping: 20 }}
            />
          </div>
          <div className="flex justify-between mt-1 text-xs text-muted-foreground">
            <span>{progressoBloco}% completo</span>
            {!isViewOnly && (
              <span className="flex items-center gap-1">
                {isSaving ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Salvando…
                  </>
                ) : (
                  <>
                    <Check className="w-3 h-3" />
                    Salvo automaticamente
                  </>
                )}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        {/* Progress de blocos temáticos */}
        <div className="mb-8 w-full max-w-xl">
          <BlockProgress
            blocos={blocosAdaptados}
            blocoAtualIndex={blocoAtualIndexParaProgress}
            blocosCompletos={blocosCompletos}
          />
        </div>

        {/* Resumo de documentos em modo visualização */}
        {isViewOnly && (
          <MateriaisResumo
            materiais={getMateriaisPorPilar(pilar)}
            materialStatuses={materialStatuses}
          />
        )}

        {/* Pergunta atual */}
        <AnimatePresence mode="wait">
          {perguntaAdaptada && (
            <QuestionCard
              key={perguntaAdaptada.id}
              pergunta={perguntaAdaptada}
              numero={perguntaAtualIndex + 1}
              total={totalPerguntas}
              value={localAnswers[perguntaAdaptada.id]}
              onChange={handleResposta}
              isActive={!isViewOnly}
            />
          )}
        </AnimatePresence>
      </main>

      {/* Footer com navegação */}
      <footer className="sticky bottom-0 bg-background/80 backdrop-blur-lg border-t border-border">
        <div className="max-w-xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={voltar}
              className="gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar
            </Button>

            <div className="flex items-center gap-2">
              {!isViewOnly && perguntaAtual && !perguntaAtual.is_required && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={pularPergunta}
                  className="gap-2 text-muted-foreground"
                >
                  Pular
                  <SkipForward className="w-4 h-4" />
                </Button>
              )}

              <Button
                onClick={avancar}
                disabled={!podeAvancar()}
                variant={isViewOnly ? "outline" : "default"}
                className={cn(
                  "gap-2 min-w-[120px]",
                  !isViewOnly && "bg-[#93000E] hover:bg-[#93000E]/90 text-white"
                )}
              >
                {isViewOnly
                  ? (perguntaAtualIndex >= totalPerguntas - 1 ? "Voltar ao Insight 360°" : "Próxima")
                  : (perguntaAtualIndex >= totalPerguntas - 1 
                      ? nextBlock
                        ? ((pilar === "marketing" && block.slug.startsWith("mkt_") && nextBlock.slug.startsWith("mkt_"))
                            ? "Próximo Bloco"
                            : "Próximo Pilar")
                        : "Finalizar"
                      : "Continuar")
                }
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Dica de teclado */}
          <p className="text-center text-sm text-muted-foreground mt-3">
            {perguntaAdaptada?.tipo === "escala" && (
              <>Use <kbd className="px-1.5 py-0.5 bg-muted rounded text-sm">1-5</kbd> do teclado para responder</>
            )}
            {perguntaAdaptada?.tipo === "sim_nao" && (
              <>Use <kbd className="px-1.5 py-0.5 bg-muted rounded text-sm">1</kbd> para Sim ou <kbd className="px-1.5 py-0.5 bg-muted rounded text-sm">2</kbd> para Não</>
            )}
            {perguntaAdaptada?.tipo === "escolha_unica" && (
              <>Use os números <kbd className="px-1.5 py-0.5 bg-muted rounded text-sm">1-{(perguntaAdaptada?.opcoes || []).length}</kbd> do teclado para escolher</>
            )}
            {perguntaAdaptada && !["escala", "sim_nao", "escolha_unica"].includes(perguntaAdaptada.tipo as string) && (
              <>Pressione <kbd className="px-1.5 py-0.5 bg-muted rounded text-sm">Enter</kbd> para avançar</>
            )}
          </p>
        </div>
      </footer>
    </div>
  );
};

export default DiagnosticoPilarIntegrado;
