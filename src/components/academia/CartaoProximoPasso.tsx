import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CalendarClock, ClipboardList, Award, Play, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OndaXmb } from "@/components/academia/OndaXmb";
import { AulaThumb } from "@/components/academia/AulaThumb";
import { percentualTrilha } from "@/lib/academia/trajetoria";
import { plural } from "@/lib/academia/plural";
import type { ProximoPasso } from "@/lib/academia/inicio-do-aluno";

/**
 * O cartão que responde "de onde eu continuo?".
 *
 * É a peça que a tela de Início empresta da EBAC: um bloco dominante, com UM
 * botão, no lugar de um menu de opções. A diferença é que lá o cartão sempre
 * aponta para uma aula — a plataforma é catálogo de cursos — e aqui a jornada
 * tem etapas, então o próximo passo é às vezes o diagnóstico, às vezes a
 * devolutiva, às vezes o certificado. Quem decide qual é `proximoPasso()`; este
 * arquivo só sabe desenhar cada um.
 *
 * O DESENHO É O DO CARTÃO "Diagnóstico concluído", e as regras dele vêm junto,
 * porque foram pagas com medição:
 *
 * - `pb-16`, não `py-6`. A onda compõe em `lighter`, ou seja SOMA as fitas onde
 *   se cruzam. Na faixa da Trilha o título caiu de 7,09:1 para 1,66:1 quando
 *   dividiu espaço com elas. O que resolve é o cartão crescer por baixo e a
 *   onda morar nesse vão.
 * - Texto de apoio em `text-white/90`, nunca `/75`. No pior cruzamento das
 *   fitas o rótulo do Diagnóstico caía para 3,87:1 — reprova nos 4,5:1.
 * - `bg-brl-band` e não `bg-brl-primary`: no tema escuro o primary clareia para
 *   42% e texto branco pequeno em cima cai para ~3,4:1.
 */

interface CartaoProximoPassoProps {
  passo: ProximoPasso;
  /** Aulas concluídas e total da trilha, para a barra. */
  concluidas: number;
  total: number;
}

interface Conteudo {
  /** A linha pequena acima do título — na EBAC é o rótulo "Curso". */
  etiqueta: string;
  titulo: string;
  corpo?: string;
  rotulo: string;
  rota: string;
  icone: typeof Play;
  /** A barra só aparece onde ela quer dizer alguma coisa. */
  mostrarProgresso: boolean;
}

function conteudoDoPasso(passo: ProximoPasso): Conteudo {
  switch (passo.tipo) {
    case "boas_vindas":
      return {
        etiqueta: "Comece por aqui",
        titulo: "Boas-vindas à Academia",
        corpo: "Assista aos vídeos de apresentação para liberar seu diagnóstico.",
        rotulo: "Assistir agora",
        rota: "/academia/boas-vindas",
        icone: Sparkles,
        mostrarProgresso: false,
      };
    case "diagnostico":
      return {
        etiqueta: "Seu próximo passo",
        titulo: "Responda seu diagnóstico",
        corpo: "É ele que monta a sua trilha — sem ele, o conteúdo não abre.",
        rotulo: "Responder agora",
        rota: "/academia/diagnostico",
        icone: ClipboardList,
        mostrarProgresso: false,
      };
    case "devolutiva":
      return passo.marcada
        ? {
            etiqueta: "Seu próximo passo",
            titulo: "Sua devolutiva está marcada",
            corpo: "Depois dela sua trilha de conteúdo abre.",
            rotulo: "Ver o horário",
            rota: "/academia/reunioes",
            icone: CalendarClock,
            mostrarProgresso: false,
          }
        : {
            etiqueta: "Seu próximo passo",
            titulo: "Marque sua devolutiva",
            corpo: "Escolha um horário com o consultor para receber seu plano de estudo.",
            rotulo: "Escolher horário",
            rota: "/academia/reunioes",
            icone: CalendarClock,
            mostrarProgresso: false,
          };
    case "aguardando_relatorio":
      return {
        etiqueta: "Quase lá",
        titulo: "Seu relatório está sendo finalizado",
        corpo:
          "O consultor está fechando o documento do seu diagnóstico. Assim que ele sair, sua trilha abre.",
        // Leva ao diagnóstico, onde o relatório aparece para baixar no momento
        // em que for liberado. Mandar para a trilha seria mandar para o cadeado.
        rotulo: "Ver meu diagnóstico",
        rota: "/academia/diagnostico",
        icone: ClipboardList,
        mostrarProgresso: false,
      };
    case "aula":
      return {
        etiqueta: passo.disciplina ?? "Trilha de conteúdo",
        titulo: passo.aula.title,
        // O caso dos 100%% apareceu com dado real: o aluno assiste o vídeo
        // inteiro e não marca a aula como concluída, então ela continua sendo a
        // "próxima". Dizer "você parou em 100%%" ali é uma frase sem sentido —
        // e some justamente com a única informação útil, que é o que falta
        // fazer.
        corpo:
          passo.percentAssistido >= 100
            ? "Você já assistiu esta aula inteira — falta marcar como concluída."
            : passo.percentAssistido > 0
              ? `Você parou em ${Math.round(passo.percentAssistido)}% desta aula.`
              : passo.modulo ?? undefined,
        rotulo:
          passo.percentAssistido >= 100
            ? "Abrir a aula"
            : passo.percentAssistido > 0
              ? "Continuar a aula"
              : "Assistir agora",
        rota: `/academia/trilha/${passo.aula.id}`,
        icone: Play,
        mostrarProgresso: true,
      };
    case "trilha_travada":
      return {
        etiqueta: "Trilha de conteúdo",
        titulo: "Falta uma prova para a próxima aula abrir",
        corpo: "Veja na trilha qual módulo está esperando por você.",
        rotulo: "Ver a trilha",
        rota: "/academia/trilha",
        icone: ArrowRight,
        mostrarProgresso: true,
      };
    case "trilha_concluida":
      return {
        etiqueta: "Trilha de conteúdo",
        titulo: "Você concluiu todas as aulas",
        corpo: "Falta a reunião de conclusão para o seu certificado sair.",
        rotulo: "Ver minhas reuniões",
        rota: "/academia/reunioes",
        icone: Award,
        mostrarProgresso: true,
      };
    case "trilha_sem_conteudo":
      return {
        etiqueta: "Trilha de conteúdo",
        titulo: "Sua trilha está sendo montada",
        corpo: "Assim que o conteúdo for publicado ele aparece aqui.",
        rotulo: "Falar com a equipe",
        rota: "/academia/suporte",
        icone: ArrowRight,
        mostrarProgresso: false,
      };
    case "concluida":
      return {
        etiqueta: "Programa concluído",
        titulo: "Parabéns, você chegou ao fim",
        corpo: "Seu certificado está disponível na tela de reuniões.",
        rotulo: "Ver meu certificado",
        rota: "/academia/reunioes",
        icone: Award,
        mostrarProgresso: true,
      };
  }
}

export function CartaoProximoPasso({ passo, concluidas, total }: CartaoProximoPassoProps) {
  const semMovimento = useReducedMotion();
  const c = conteudoDoPasso(passo);
  const Icone = c.icone;
  const percentual = percentualTrilha(concluidas, total);


  return (
    <div className="relative overflow-hidden rounded-xl bg-brl-band text-brl-band-foreground">
      {/* A onda. `pointer-events-none` para não roubar o clique do botão. */}
      <span aria-hidden className="pointer-events-none absolute inset-0">
        <span className="absolute inset-x-0 bottom-0 block h-1/3 bg-gradient-to-t from-white/[0.14] to-transparent" />
        <span className="absolute inset-0 block">
          <OndaXmb />
        </span>
      </span>

      {/* `relative` obrigatório: a camada da onda é posicionada, e elemento
          posicionado pinta por cima de irmão que não é. */}
      <div className="relative grid gap-8 px-6 pb-20 pt-8 md:grid-cols-[1fr_auto] md:items-center md:gap-10 md:px-10 md:pt-10">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-white/90">
            <Icone className="h-4 w-4" aria-hidden />
            {c.etiqueta}
          </p>
          <h2 className="mt-2 text-3xl font-semibold leading-tight md:text-4xl">{c.titulo}</h2>
          {c.corpo && <p className="mt-2.5 text-base text-white/90">{c.corpo}</p>}

          {c.mostrarProgresso && total > 0 && (
            <div className="mt-6 max-w-lg">
              <div className="flex items-baseline justify-between text-xs text-white/90">
                <span>{percentual}% concluído</span>
                {/* `plural` já traz o número junto — "12 aulas". Escrever
                    `{total} {plural(...)}` imprimiria o total duas vezes. */}
                <span>{concluidas} de {plural(total, "aula", "aulas")}</span>
              </div>
              <div
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/15"
                role="progressbar"
                aria-valuenow={percentual}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <motion.div
                  className="h-full rounded-full bg-white"
                  initial={semMovimento ? false : { width: 0 }}
                  animate={{ width: `${percentual}%` }}
                  transition={
                    semMovimento ? { duration: 0 } : { duration: 0.7, ease: [0.16, 1, 0.3, 1] }
                  }
                />
              </div>
            </div>
          )}

          <Button
            asChild
            size="lg"
            className="mt-7 h-12 px-7 text-base bg-white text-brl-primary shadow-sm hover:bg-white/90"
          >
            <Link to={c.rota}>
              {c.rotulo}
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
            </Link>
          </Button>
        </div>

        {/* A capa entra onde a EBAC põe a ilustração — e vem pelo `AulaThumb`,
            não por um `<img>` solto, por dois motivos: ele já conhece a queda
            (capa da equipe → frame do Panda → bloco neutro) e trata o `onError`.
            A URL da thumb do Panda é CONSTRUÍDA a partir do id do vídeo, então
            um vídeo apagado lá devolve 404 — e um `<img>` desenharia o ícone de
            imagem quebrada bem no meio do cartão de entrada.
            `thumbnail_url` já chega com a capa da equipe resolvida:
            `useAcademiaDisciplinas` aplica `capaDaAula` ao montar a linha.

            Escondida no celular: ali a coluna única empilha e a imagem
            empurraria o botão para baixo da dobra — que é exatamente o que este
            cartão existe para evitar. */}
        {passo.tipo === "aula" && (
          <AulaThumb
            titulo={passo.aula.title}
            thumbnailUrl={passo.aula.thumbnail_url}
            pandaVideoUrl={passo.aula.panda_video_url}
            duracao={passo.aula.duration}
            estado="disponivel"
            className="hidden w-72 shadow-lg ring-1 ring-white/20 md:block lg:w-96"
          />
        )}
      </div>
    </div>
  );
}
