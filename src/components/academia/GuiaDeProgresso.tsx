import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Lock, Play, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/academia/plural";
import {
  disciplinaEmCurso,
  distribuir,
  emLinhas,
  montarCaminho,
  quantosCabem,
  type EstadoNo,
  type ModuloDoGuia,
  type NoDoCaminho,
} from "@/lib/academia/guia-progresso";

/**
 * O caminho do aluno dentro da faixa do topo — no dialeto do Duolingo, deitado.
 *
 * POR QUE EXISTE: a faixa dizia "0 de 6 aulas" e parava aí. Um número sem forma
 * não devolve esforço nenhum, e a produção mostra o custo disso: sete
 * matrículas ativas e zero aulas concluídas. Aqui o aluno vê o que já andou, o
 * que falta, e onde o percurso termina.
 *
 * Mostra SÓ a disciplina em curso. Despejar seis meses de vídeo de uma vez é
 * exatamente o que desanima — as outras disciplinas aparecem como portas
 * fechadas, sem o conteúdo delas.
 */

/** Passo de um nó: o diâmetro mais o traço até o próximo. */
const PASSO = 56;

interface DisciplinaDoGuia {
  id: string;
  title: string;
  modulos: { id: string; title: string; aulas: { id: string; title: string }[] }[];
}

export interface GuiaDeProgressoProps {
  disciplinas: DisciplinaDoGuia[] | undefined;
  concluidas: Set<string>;
  aulaAtualId: string | null;
  aulaLiberada: (id: string) => boolean;
  moduloVencido: (id: string) => boolean;
  disciplinaLiberada: (id: string) => boolean;
  motivo: (id: string) => string | null;
  onAbrirAula: (id: string) => void;
  /** A prova que fecha a disciplina, quando existe uma publicada. */
  provaDaDisciplina: (disciplinaId: string) => { id: string; title: string } | null;
  aprovadoEm: (avaliacaoId: string) => boolean;
  onAbrirProva: (prova: { id: string; title: string }) => void;
}

export function GuiaDeProgresso({
  disciplinas,
  concluidas,
  aulaAtualId,
  aulaLiberada,
  moduloVencido,
  disciplinaLiberada,
  motivo,
  onAbrirAula,
  provaDaDisciplina,
  aprovadoEm,
  onAbrirProva,
}: GuiaDeProgressoProps) {
  const semMovimento = useReducedMotion();
  const atual = disciplinaEmCurso(disciplinas, aulaAtualId, disciplinaLiberada);
  const modulos = montarCaminho(atual, {
    concluidas,
    aulaAtualId,
    aulaLiberada,
    moduloVencido,
  });

  const prova = atual ? provaDaDisciplina(atual.id) : null;
  // O portão abre quando TODOS os módulos venceram — a mesma conta que a trilha
  // faz para liberar o botão da prova.
  const provaLiberada = modulos.length > 0 && modulos.every((m) => m.concluido);
  const outras = (disciplinas ?? []).filter((d) => d.id !== atual?.id);

  if (!atual) return null;

  return (
    <div className="space-y-5 px-5 pb-5 text-left">
      {modulos.map((modulo, i) => (
        <ModuloNoCaminho
          key={modulo.id}
          modulo={modulo}
          semMovimento={Boolean(semMovimento)}
          onAbrirAula={onAbrirAula}
          // O nó da prova fecha o ÚLTIMO módulo: é ali que o caminho termina.
          fecho={
            i === modulos.length - 1 && prova ? (
              <NoDaProva
                prova={prova}
                liberada={provaLiberada}
                aprovada={aprovadoEm(prova.id)}
                onAbrir={() => onAbrirProva(prova)}
              />
            ) : null
          }
        />
      ))}

      {/* As outras disciplinas: só a porta, nunca o que tem dentro. Listar os
          módulos delas devolveria a parede que este guia existe para evitar. */}
      {outras.length > 0 && (
        <div className="space-y-1.5 border-t border-white/15 pt-4">
          {outras.map((d) => {
            const aberta = disciplinaLiberada(d.id);
            return (
              <div key={d.id} className="flex items-center gap-2 text-sm">
                {aberta ? (
                  <Play className="h-3.5 w-3.5 shrink-0 fill-current text-white/60" aria-hidden />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-white/50" aria-hidden />
                )}
                <span className={aberta ? "text-white/85" : "text-white/60"}>{d.title}</span>
                {!aberta && (
                  <span className="truncate text-xs text-white/45">
                    {motivo(d.id) ?? "Conclua a disciplina anterior"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
 * Um módulo do caminho
 * ========================================================================== */

function ModuloNoCaminho({
  modulo,
  semMovimento,
  onAbrirAula,
  fecho,
}: {
  modulo: ModuloDoGuia;
  semMovimento: boolean;
  onAbrirAula: (id: string) => void;
  fecho: React.ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  // Começa em zero de propósito: é o que a conta pura trata com piso de 1 nó
  // por linha, para o primeiro quadro não abrir a faixa em branco.
  const [largura, setLargura] = useState(0);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const observer = new ResizeObserver(([entrada]) => {
      setLargura(entrada.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const itens: (NoDoCaminho | "fecho")[] = fecho ? [...modulo.nos, "fecho"] : modulo.nos;
  const linhas = emLinhas(itens, distribuir(itens.length, quantosCabem(largura, PASSO)));

  return (
    <section>
      <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
          {modulo.titulo}
        </span>
        {modulo.concluido ? (
          // A GRAMÁTICA do `SeloConquista` — entrada em spring, girando do nada
          // até o repouso —, mas não o componente: ele desenha um disco de 64px
          // em verde escuro, que dentro de uma pílula de 20px sobre a própria
          // faixa verde some e ainda estoura o cabeçalho. Aqui a conquista é
          // sólida e branca, que é o que se destaca sobre a faixa.
          <motion.span
            className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brl-band"
            initial={semMovimento ? false : { scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 150, damping: 15, delay: 0.15 }}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
            Concluído
          </motion.span>
        ) : (
          <span className="text-[11px] font-medium text-white/50">
            {modulo.feitas} de {plural(modulo.total, "aula", "aulas")}
          </span>
        )}
      </header>

      <div ref={caixa}>
        {linhas.map((linha, iLinha) => (
          <div
            key={iLinha}
            className={cn(
              "flex items-center",
              // A linha ÍMPAR volta ao contrário — é o que mantém o caminho
              // contínuo. Todas indo para a direita, o traçado saltaria do fim
              // de uma para o começo da outra.
              iLinha % 2 === 1 && "flex-row-reverse",
            )}
          >
            {linha.map((item, iItem) => (
              <div key={item === "fecho" ? "fecho" : item.aulaId} className="flex items-center">
                {iItem > 0 && (
                  <Traco
                    ordem={item === "fecho" ? 999 : item.ordem}
                    aceso={item === "fecho" ? false : item.estado === "concluida"}
                    semMovimento={semMovimento}
                  />
                )}
                {item === "fecho" ? (
                  fecho
                ) : (
                  <No no={item} semMovimento={semMovimento} onAbrir={() => onAbrirAula(item.aulaId)} />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ==========================================================================
 * As peças
 * ========================================================================== */

/** O traço entre dois nós. Cresce da esquerda quando a aula anterior foi feita. */
function Traco({
  ordem,
  aceso,
  semMovimento,
}: {
  ordem: number;
  aceso: boolean;
  semMovimento: boolean;
}) {
  return (
    <span aria-hidden className="relative mx-0.5 h-0.5 w-5 overflow-hidden rounded-full bg-white/20">
      {aceso && (
        <motion.span
          className="absolute inset-0 origin-left rounded-full bg-white"
          initial={semMovimento ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.35, delay: semMovimento ? 0 : ordem * 0.06, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
    </span>
  );
}

const ROTULO: Record<EstadoNo, string> = {
  concluida: "concluída",
  atual: "onde você está",
  aberta: "liberada",
  trancada: "trancada",
};

function No({
  no,
  semMovimento,
  onAbrir,
}: {
  no: NoDoCaminho;
  semMovimento: boolean;
  onAbrir: () => void;
}) {
  const trancada = no.estado === "trancada";

  return (
    <motion.button
      type="button"
      disabled={trancada}
      onClick={onAbrir}
      title={`${no.titulo} — ${ROTULO[no.estado]}`}
      aria-label={`${no.titulo} — ${ROTULO[no.estado]}`}
      aria-current={no.estado === "atual" ? "step" : undefined}
      className={cn(
        "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
        no.estado === "concluida" && "border-white bg-white text-brl-band",
        no.estado === "atual" && "border-white bg-white/20 text-white",
        no.estado === "aberta" && "border-white/45 text-white/70 hover:border-white hover:text-white",
        trancada && "cursor-not-allowed border-white/20 text-white/35",
      )}
      // O preenchimento em cascata: cada nó entra um pouco depois do anterior,
      // e o caminho parece se completar sozinho ao abrir.
      initial={semMovimento ? false : { scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{
        duration: 0.3,
        delay: semMovimento ? 0 : no.ordem * 0.06,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {no.estado === "concluida" ? (
        <Check className="h-4 w-4" />
      ) : trancada ? (
        <Lock className="h-3.5 w-3.5" />
      ) : (
        <Play className="h-3.5 w-3.5 fill-current" />
      )}

      {/* O anel que pulsa marca onde o aluno está. Fica FORA do círculo, para
          não mexer no tamanho do nó e desalinhar a fileira. */}
      {no.estado === "atual" && !semMovimento && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute -inset-1 rounded-full border-2 border-white/70"
          animate={{ opacity: [0.7, 0, 0.7], scale: [1, 1.25, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
    </motion.button>
  );
}

/**
 * O portão que fecha a disciplina.
 *
 * Maior que os outros de propósito: é para onde o caminho leva, e um nó do
 * mesmo tamanho não diria que ali tem um portão.
 */
function NoDaProva({
  prova,
  liberada,
  aprovada,
  onAbrir,
}: {
  prova: { id: string; title: string };
  liberada: boolean;
  aprovada: boolean;
  onAbrir: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!liberada && !aprovada}
      onClick={onAbrir}
      title={`${prova.title}${aprovada ? " — aprovado" : liberada ? "" : " — conclua os módulos antes"}`}
      aria-label={`${prova.title}${aprovada ? " — aprovado" : liberada ? "" : " — conclua os módulos antes"}`}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
        aprovada && "border-white bg-white text-brl-band",
        !aprovada && liberada && "border-white bg-white/20 text-white hover:bg-white/30",
        !aprovada && !liberada && "cursor-not-allowed border-white/20 text-white/35",
      )}
    >
      <Trophy className="h-5 w-5" />
    </button>
  );
}
