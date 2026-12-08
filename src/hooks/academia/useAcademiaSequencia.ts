import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { ACADEMIA_KEY, academiaRpc, academiaTable } from "./academiaDb";
import { semanaDe } from "@/lib/academia/sequencia";

/**
 * A sequência de dias de acesso do aluno.
 *
 * `registrar_acesso()` é ESCRITA disfarçada de leitura: ela grava o dia de hoje
 * e devolve o estado da sequência. Entra aqui como `useQuery` — o mesmo formato
 * que `useEnsureMatricula` já usa — porque a chamada é idempotente (o INSERT é
 * `ON CONFLICT DO NOTHING`), então repetir não tem efeito e o resultado é
 * exatamente o que as telas querem ler.
 *
 * O PONTO DELICADO É A VIRADA DO DIA. `useEnsureMatricula` usa
 * `staleTime: Infinity` e por isso NÃO roda de novo enquanto a aba viver — um
 * aluno que deixa a Academia aberta a noite toda nunca dispararia o registro do
 * dia seguinte, e a sequência quebraria por causa da aba aberta.
 *
 * A saída é o DIA entrar na chave do cache. Quando ele muda, a chave muda e o
 * React Query refaz a chamada sozinho. O dia do navegador serve só de GATILHO —
 * quem decide qual dia foi registrado é o Postgres, em America/Sao_Paulo. Um
 * aluno viajando com o relógio em outro fuso dispara a chamada na hora errada,
 * e o servidor grava o dia certo assim mesmo.
 */

export interface Sequencia {
  /** Já vem efetiva do servidor: zero quando a sequência foi quebrada. */
  streak_atual: number;
  streak_recorde: number;
  total_dias: number;
  /** O dia registrado, em America/Sao_Paulo. */
  dia: string;
  /** Preenchido só quando um marco novo foi atingido e ainda não foi comemorado. */
  marco: number | null;
}

export const SEQUENCIA_KEY = [ACADEMIA_KEY, "sequencia"];

/** O dia do navegador, revisto quando a aba volta ao foco. Gatilho, não verdade. */
function useDiaDoNavegador(): string {
  // `sv` é o truque para AAAA-MM-DD sem montar a string à mão e sem passar por
  // UTC (`toISOString` daria o dia errado depois das 21h no Brasil).
  const hoje = () => new Date().toLocaleDateString("sv");
  const [dia, setDia] = useState(hoje);

  useEffect(() => {
    const conferir = () => setDia((atual) => (hoje() === atual ? atual : hoje()));
    document.addEventListener("visibilitychange", conferir);
    window.addEventListener("focus", conferir);
    // O intervalo cobre a aba que fica aberta e visível na virada, sem foco
    // nenhum acontecendo — um minuto de atraso não muda nada para o aluno.
    const relogio = window.setInterval(conferir, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", conferir);
      window.removeEventListener("focus", conferir);
      window.clearInterval(relogio);
    };
  }, []);

  return dia;
}

/**
 * Registra o acesso de hoje e devolve a sequência.
 *
 * Monte UMA vez, no layout da Academia — assim conta entrar por qualquer tela,
 * e não só pela trilha. Staff não tem matrícula: a RPC devolve zero linhas e
 * este hook devolve `null`.
 */
export function useSequenciaDoAluno() {
  const { profile, isStaff } = useAuthContext();
  const dia = useDiaDoNavegador();

  return useQuery({
    queryKey: [...SEQUENCIA_KEY, dia],
    queryFn: async (): Promise<Sequencia | null> => {
      const { data, error } = await academiaRpc("registrar_acesso");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as Sequencia) ?? null;
    },
    enabled: !!profile?.id && !isStaff,
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * O aluno viu o pop-up do marco.
 *
 * Confirmar é um passo separado de propósito: se ele fechasse o navegador entre
 * atingir o marco e ver a comemoração, marcar junto com o registro faria a
 * conquista passar em branco para sempre.
 */
export function useMarcarMarcoVisto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (marco: number) => {
      const { error } = await academiaRpc("marcar_marco_visto", { p_marco: marco });
      if (error) throw error;
    },
    onSuccess: () => {
      // Limpa o marco do cache sem refazer a chamada: uma nova consulta a
      // `registrar_acesso` devolveria os mesmos números, e o pop-up já saiu.
      qc.setQueriesData<Sequencia | null>({ queryKey: SEQUENCIA_KEY }, (atual) =>
        atual ? { ...atual, marco: null } : atual,
      );
    },
  });
}

/**
 * Quais dias da semana corrente o aluno já entrou — a fita de marcações.
 *
 * A ÂNCORA É O DIA DO SERVIDOR, que `registrar_acesso` já devolveu. Montar a
 * semana com `new Date()` do browser deslocaria a fita inteira para quem
 * estivesse fora do horário de Brasília — e, depois das 21h, marcaria o dia
 * errado como "hoje" para todo mundo.
 *
 * Lê a tabela direto, sem RPC nova: a policy de `acessos_diarios` já limita o
 * aluno às próprias linhas, e o intervalo é de sete dias.
 */
export function useDiasDaSemana(ancora: string | undefined) {
  return useQuery({
    queryKey: [...SEQUENCIA_KEY, "semana", ancora],
    queryFn: async (): Promise<Set<string>> => {
      const semana = semanaDe(ancora!);
      if (semana.length === 0) return new Set();
      const { data, error } = await academiaTable("acessos_diarios")
        .select("dia")
        .gte("dia", semana[0])
        .lte("dia", semana[6]);
      if (error) throw error;
      return new Set((data ?? []).map((l: { dia: string }) => l.dia));
    },
    enabled: !!ancora,
    staleTime: Infinity,
  });
}
