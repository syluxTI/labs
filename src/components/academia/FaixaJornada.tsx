import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Cabeçalho das telas do aluno: um bloco verde com título, progresso e uma ação.
 *
 * Existe como componente porque as quatro telas da jornada (boas-vindas,
 * diagnóstico, trilha e o índice do curso) precisam do MESMO bloco. Repetir o
 * markup faria as quatro divergirem no primeiro ajuste de padding.
 *
 * Usa `brl-band` e não `brl-primary`: no tema escuro o primary clareia para
 * 42%, e o texto de apoio branco em cima disso cai para ~3,4:1 de contraste. A
 * faixa é superfície, então fica escura nos dois temas — ver o token em
 * `index.css`.
 *
 * O desenho é centrado e a barra é sangrada até as bordas do cartão. A versão
 * anterior alinhava o título à esquerda e limitava a barra a `max-w-sm`, o que
 * deixava metade da faixa vazia e a barra parecendo um pedaço solto no meio.
 */
interface FaixaJornadaProps {
  titulo: string;
  /** Linha de apoio abaixo do título: "2 de 5 aulas". */
  resumo?: string;
  /** 0–100. Omitido, a barra não aparece. */
  percentual?: number;
  /** Botão ou selo abaixo do título. Use variante clara — verde sobre verde some. */
  acao?: React.ReactNode;
  /**
   * Conteúdo que abre abaixo do resumo.
   *
   * OPCIONAL de propósito: quatro telas usam esta faixa (trilha, diagnóstico,
   * reuniões e suporte) e só a trilha tem o que expandir. Sem `detalhe` a faixa
   * não vira botão nem ganha gatilho — as outras três seguem exatamente como
   * eram.
   */
  detalhe?: React.ReactNode;
  /** Rótulo do gatilho. */
  detalheRotulo?: string;
  className?: string;
}

export function FaixaJornada({
  titulo,
  resumo,
  percentual,
  acao,
  detalhe,
  detalheRotulo = "Ver meu progresso",
  className,
}: FaixaJornadaProps) {
  const semMovimento = useReducedMotion();
  // Nasce SEMPRE fechada, em toda visita. A faixa é resumo; quem quer o detalhe
  // abre. E a animação de preenchimento do caminho só tem graça disparada por
  // um gesto — a cada carregamento de página ela viraria ruído.
  const [aberto, setAberto] = useState(false);

  return (
    // `overflow-hidden` é o que permite a barra encostar nas bordas sem
    // escapar do arredondamento do cartão.
    <header
      className={cn(
        "overflow-hidden rounded-xl bg-brl-band text-brl-band-foreground",
        className,
      )}
    >
      <div className="flex flex-col items-center gap-3 px-5 py-5 text-center">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold md:text-2xl">{titulo}</h1>
          {resumo && <p className="text-sm text-white/70">{resumo}</p>}
        </div>
        {acao}

        {detalhe && (
          <button
            type="button"
            onClick={() => setAberto((v) => !v)}
            aria-expanded={aberto}
            // `py-2` no celular: medido, o chip tinha 24px de altura. Ele é o
            // único caminho para o progresso, e num polegar 24px é aposta.
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-medium text-white/85 transition-colors hover:bg-white/20 hover:text-white sm:py-1"
          >
            {aberto ? "Esconder o progresso" : detalheRotulo}
            <motion.span
              animate={{ rotate: aberto ? 180 : 0 }}
              transition={{ duration: semMovimento ? 0 : 0.25, ease: "easeOut" }}
              className="inline-flex"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </motion.span>
          </button>
        )}
      </div>

      {/* `height: "auto"` mede o conteúdo real a cada quadro — é o mesmo
          dialeto dos painéis de disciplina e módulo da trilha. A opacidade
          entra depois da altura para o caminho não aparecer amassado. */}
      <AnimatePresence initial={false}>
        {detalhe && aberto && (
          <motion.div
            key="detalhe"
            initial={semMovimento ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={semMovimento ? undefined : { height: 0, opacity: 0 }}
            transition={{
              height: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
              opacity: { duration: 0.25, delay: 0.1 },
            }}
            className="overflow-hidden"
          >
            {detalhe}
          </motion.div>
        )}
      </AnimatePresence>

      {percentual !== undefined && (
        <div
          className="relative h-2 w-full bg-white/15"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percentual)}
          aria-label={`Progresso: ${Math.round(percentual)}%`}
        >
          <motion.div
            className="relative h-full overflow-hidden bg-white"
            initial={semMovimento ? false : { width: 0 }}
            animate={{ width: `${Math.min(100, Math.max(0, percentual))}%` }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* O brilho que percorre a parte preenchida. É o único movimento
                perpétuo da Academia, e existe porque foi pedido: a barra
                "viva" diz que o curso está em andamento. Fica discreto de
                propósito — `repeatDelay` dá respiro entre as passagens, senão
                vira estroboscópio na periferia da visão de quem está lendo. */}
            {!semMovimento && percentual > 0 && (
              <motion.span
                aria-hidden
                className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-brl-band/40 to-transparent"
                initial={{ x: "-100%" }}
                animate={{ x: "400%" }}
                transition={{
                  duration: 1.8,
                  repeat: Infinity,
                  repeatDelay: 1.4,
                  ease: "easeInOut",
                }}
              />
            )}
          </motion.div>
        </div>
      )}
    </header>
  );
}
