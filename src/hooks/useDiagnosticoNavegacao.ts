import { useCallback, useEffect, useRef } from "react";

/**
 * Auto-avanço e atalhos de teclado ao responder um diagnóstico.
 *
 * Extraído de `src/pages/DiagnosticoPilarIntegrado.tsx` (Insight 360 do
 * Vanguard), onde o comportamento nasceu, para a Academia usar exatamente o
 * mesmo — e não uma segunda implementação que diverge com o tempo.
 *
 * O que ele dá, e por quê:
 *
 * - **Auto-avanço só em pergunta de escolha única** (escala, escolha_unica,
 *   sim_nao). Em texto, número ou múltipla escolha o avanço automático roubaria
 *   a pergunta da pessoa no meio da digitação.
 * - **400 ms de espera** antes de avançar: sem esse respiro a opção escolhida
 *   some antes de ser vista, e a tela parece ter pulado sozinha. Com ele, dá
 *   para ver o que foi marcado.
 * - **Números 1–9 escolhem a opção**, que é o que torna 40 perguntas de escala
 *   suportáveis: responde-se sem tirar a mão do teclado.
 * - **Enter / seta direita avançam, seta esquerda volta.**
 *
 * A escuta é no `document`, e não num elemento focado: sem isso o usuário
 * precisaria clicar na tela antes de os atalhos funcionarem, o que ninguém
 * descobre sozinho.
 */

export type TipoNavegacao =
  | "escala"
  | "escolha_unica"
  | "sim_nao"
  | "escolha_multipla"
  | "texto"
  | "outro";

/** Tipos em que responder já avança sozinho. */
export function avancaSozinho(tipo: string): boolean {
  return tipo === "escala" || tipo === "escolha_unica" || tipo === "sim_nao";
}

/**
 * Traduz uma tecla numérica na resposta correspondente.
 *
 * Devolve `undefined` quando a tecla não significa nada para aquela pergunta —
 * quem chama não deve gravar resposta nenhuma nesse caso. Separado do hook para
 * ser testável sem montar componente.
 */
export function respostaPorTecla(
  tecla: string,
  tipo: string,
  opcoes: unknown[] = [],
): unknown | undefined {
  const num = Number.parseInt(tecla, 10);
  if (!Number.isFinite(num)) return undefined;

  if (tipo === "escala") {
    return num >= 1 && num <= 5 ? num : undefined;
  }
  if (tipo === "sim_nao") {
    // 1 = sim, 2 = não. A ordem espelha a dos botões na tela.
    if (num === 1) return true;
    if (num === 2) return false;
    return undefined;
  }
  if (tipo === "escolha_unica") {
    if (num < 1 || num > opcoes.length) return undefined;
    const opcao = opcoes[num - 1] as Record<string, unknown> | string;
    if (typeof opcao === "string") return opcao;
    return opcao?.valor ?? opcao?.value ?? opcao?.label;
  }
  return undefined;
}

export interface EstadoNavegacao {
  /** Tipo já normalizado (`mapInputType`) da pergunta na tela, ou null se não há. */
  tipoAtual: string | null;
  /** Opções da pergunta atual, quando for escolha única. */
  opcoesAtuais?: unknown[];
  podeAvancar: () => boolean;
  avancar: () => void;
  voltar: () => void;
  /** Grava a resposta. O hook chama para os atalhos numéricos. */
  responder: (valor: unknown) => void;
  /** Desliga tudo (modo leitura, tela de conclusão, sem pergunta na tela). */
  desabilitado?: boolean;
}

const ESPERA_AUTO_AVANCO_MS = 400;

/**
 * Recebe uma FUNÇÃO que devolve o estado atual, e não o estado.
 *
 * Passar o objeto pronto parece equivalente e não é: a página da Academia
 * define os handlers depois de vários early returns, então ela publica o estado
 * numa ref e o objeto teria que ser montado lendo essa ref DURANTE o render —
 * capturando o valor do render anterior. Na primeira interação depois do mount
 * isso significa `tipoAtual === null`, e o auto-avanço simplesmente não
 * dispara (bug real, visto no browser: o teclado avançava e o clique não).
 * Com um getter, o estado é lido no instante do evento e sempre está atual.
 *
 * De quebra, o listener é registrado uma única vez: se dependesse de
 * `avancar`/`responder` — que mudam a cada render — ele seria removido e
 * re-registrado a cada pergunta.
 */
export function useDiagnosticoNavegacao(obterEstado: () => EstadoNavegacao) {
  const obterRef = useRef(obterEstado);
  obterRef.current = obterEstado;

  const timerRef = useRef<number | null>(null);

  const cancelarAutoAvanco = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const agendarAutoAvanco = useCallback(() => {
    cancelarAutoAvanco();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      obterRef.current().avancar();
    }, ESPERA_AUTO_AVANCO_MS);
  }, [cancelarAutoAvanco]);

  // Desmontar cancela o avanço pendente: sem isso, sair da tela no meio dos
  // 400 ms dispararia `avancar` num componente que já não existe.
  useEffect(() => cancelarAutoAvanco, [cancelarAutoAvanco]);

  /** Use no lugar de `responder` para ganhar o auto-avanço. */
  const responderComAvanco = useCallback(
    (valor: unknown) => {
      const { responder, tipoAtual } = obterRef.current();
      responder(valor);
      if (tipoAtual && avancaSozinho(tipoAtual)) agendarAutoAvanco();
    },
    [agendarAutoAvanco],
  );

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const atual = obterRef.current();
      if (atual.desabilitado) return;

      const alvo = e.target as HTMLElement | null;
      const digitando =
        !!alvo &&
        (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA" || alvo.isContentEditable);

      // Digitando, só Ctrl+Enter avança — senão um "3" no meio de uma resposta
      // aberta viraria comando de navegação.
      if (digitando) {
        if (e.key === "Enter" && e.ctrlKey && atual.podeAvancar()) {
          e.preventDefault();
          cancelarAutoAvanco();
          atual.avancar();
        }
        return;
      }

      if ((e.key === "Enter" || e.key === "ArrowRight") && atual.podeAvancar()) {
        e.preventDefault();
        cancelarAutoAvanco();
        atual.avancar();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        cancelarAutoAvanco();
        atual.voltar();
        return;
      }

      if (!atual.tipoAtual) return;
      const valor = respostaPorTecla(e.key, atual.tipoAtual, atual.opcoesAtuais ?? []);
      if (valor === undefined) return;
      e.preventDefault();
      responderComAvanco(valor);
    };

    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [cancelarAutoAvanco, responderComAvanco]);

  return { responderComAvanco, cancelarAutoAvanco };
}
