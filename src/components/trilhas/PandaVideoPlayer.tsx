import { useEffect, useMemo, useRef, useState } from "react";
import { Lock, Play } from "lucide-react";
import { pandaEmbedSemRetomada } from "@/lib/panda-video";

/** Progresso extraído do postMessage do player do Panda. */
export interface VideoProgressEvent {
  aulaId: string;
  /** 0–100, já normalizado. */
  percent: number;
  /** Posição em segundos, para retomar de onde parou. */
  positionSeconds: number;
  reached50: boolean;
  reached100: boolean;
}

interface PandaVideoPlayerProps {
  /**
   * URL de embed do Panda. O player a normaliza com `saveProgress=false`
   * (ver `pandaEmbedSemRetomada`): toda aula abre do início, nunca na posição
   * que o Panda guardou da última sessão.
   */
  url: string;
  title?: string;
  locked?: boolean;
  aulaId?: string;
  /**
   * Onde gravar o progresso. Injetado em vez de resolvido aqui dentro porque o
   * player é usado por produtos com backends diferentes: o Vanguard grava por
   * upsert direto em `vanguard.trilha_aula_video_progress`, a Academia por RPC
   * em `academia.upsert_video_progress` (que valida o bloqueio sequencial no
   * servidor). Sem a injeção, um dos dois gravaria no schema do outro em
   * silêncio.
   */
  onProgress?: (event: VideoProgressEvent) => void;
  /**
   * Cada mensagem do player, SEM o throttle de `onProgress`.
   *
   * Existe para o gatilho por minutagem das Perguntas. `onProgress` só chega a
   * cada 5s porque cada chamada dele é uma escrita no banco; usar o mesmo
   * evento para disparar a pergunta atrasaria a interrupção em até cinco
   * segundos — tempo suficiente para o aluno já ter ouvido a resposta que a
   * pergunta ia cobrar. Este aqui não escreve nada e chega a cada quadro de
   * progresso que o Panda manda (~1/s).
   */
  onTempo?: (ponto: { percent: number; positionSeconds: number }) => void;
  /**
   * Pausa o vídeo quando vira `true`. Existe para o exercício que abre no meio
   * da aula: sem isso o vídeo segue tocando atrás do diálogo e o aluno responde
   * ouvindo a aula continuar.
   *
   * Não retoma sozinho ao voltar para `false`. Áudio que volta sozinho depois
   * de um diálogo assusta, e o aluno pode ter fechado o exercício justamente
   * para reler algo antes de continuar — o play é dele.
   */
  pausado?: boolean;
  /**
   * Imagem mostrada por cima do player até a aula começar.
   *
   * O player do Panda traz o pôster dele, que costuma ser um quadro escuro —
   * era isso que deixava a tela da aula sem capa mesmo com uma capa definida no
   * módulo. A imagem entra como CAMADA por cima do `<iframe>`, e não trocando o
   * `src`: reparentar ou recarregar o iframe perderia a posição do vídeo e a
   * janela flutuante do `MiniPlayerDock` depende dele nunca remontar.
   *
   * Sem valor, nada muda: o player aparece como sempre apareceu.
   */
  poster?: string | null;
}

const UPSERT_THROTTLE_MS = 5000;
const MILESTONE_50 = 50;
const MILESTONE_100 = 95;

/**
 * Tira `currentTime`/`duration` de uma mensagem do player.
 *
 * O formato real do Panda (capturado do player em 18/08/2026) tem DUAS famílias
 * de mensagem, e nenhuma das duas casava com a leitura anterior:
 *
 *   { message: "panda_progress", video: "...", currentTime: 12.3 }
 *   { message: "panda_allData",  playerData: { currentTime: 12.3, duration: 72.7, ... } }
 *
 * A primeira NÃO traz `duration`; a segunda traz os dois, porém aninhados em
 * `playerData`. A versão anterior exigia `currentTime` E `duration` no mesmo
 * objeto e nunca olhava `playerData` — então descartava as duas famílias e o
 * progresso ficava parado em zero, no Vanguard e na Academia.
 *
 * Daí devolver os campos separados e deixar quem chama guardar a duração: ela
 * chega uma vez, no `panda_allData`, e vale para todos os `panda_progress`
 * seguintes.
 */
export function extrairTemposDoPlayer(
  data: unknown,
): { current: number | null; duration: number | null } | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, any>;

  // `d.message` entra na lista porque em alguns players ele é um OBJETO com os
  // tempos; no Panda é a string do nome do evento, e aí simplesmente não casa.
  const fontes = [d, d.playerData, d.message, d.detail].filter(
    (v) => v && typeof v === "object",
  ) as Record<string, any>[];

  let current: number | null = null;
  let duration: number | null = null;
  for (const f of fontes) {
    const c = Number(f.currentTime);
    const t = Number(f.duration);
    if (current === null && Number.isFinite(c) && c >= 0) current = c;
    // `duration: 0` aparece no primeiro `panda_allData`, antes de o vídeo
    // carregar os metadados — não serve como divisor.
    if (duration === null && Number.isFinite(t) && t > 0) duration = t;
  }

  if (current === null && duration === null) return null;
  return { current, duration };
}

/**
 * Comando de pausa do player, confirmado no player real em 18/08/2026: dos
 * seis formatos testados (`"pause"`, `{message:"panda_pause"}`, `{action}`,
 * `{command}`, o JSON em string) só `{ type: "pause" }` faz efeito. O de tocar
 * é o simétrico, `{ type: "play" }`.
 */
const COMANDO_PAUSAR = { type: "pause" } as const;
const COMANDO_TOCAR = { type: "play" } as const;

export function PandaVideoPlayer({
  url,
  title,
  locked,
  aulaId,
  onProgress,
  onTempo,
  pausado,
  poster,
}: PandaVideoPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // A capa some no primeiro play e não volta. Trocar de aula remonta o
  // componente com outra `url`, então a chave do estado é a própria url.
  const [capaVisivel, setCapaVisivel] = useState(true);
  // Último tempo visto, para distinguir vídeo ANDANDO de player parado numa
  // posição. Zerado junto com a capa ao trocar de aula, senão o tempo da aula
  // anterior serviria de referência para a próxima.
  const ultimoTempoRef = useRef<number | null>(null);
  useEffect(() => {
    setCapaVisivel(true);
    ultimoTempoRef.current = null;
  }, [url]);

  // O `src` real do iframe: a URL cadastrada + `saveProgress=false`. Ver
  // `pandaEmbedSemRetomada` — é o que faz o vídeo sempre começar do zero.
  const urlDoPlayer = useMemo(() => pandaEmbedSemRetomada(url), [url]);

  // Origem exata em vez de "*": o comando não precisa ser legível por qualquer
  // iframe que o aluno tenha aberto.
  const origemDoPlayer = useMemo(() => {
    try {
      return new URL(url).origin;
    } catch {
      return "*";
    }
  }, [url]);

  useEffect(() => {
    if (!pausado) return;
    iframeRef.current?.contentWindow?.postMessage(COMANDO_PAUSAR, origemDoPlayer);
  }, [pausado, origemDoPlayer]);
  const lastUpsertRef = useRef<number>(0);
  const duracaoRef = useRef<number | null>(null);
  const reached50Ref = useRef<boolean>(false);
  const reached100Ref = useRef<boolean>(false);
  // O handler é registrado uma vez por aula; guardar o callback numa ref evita
  // re-registrar o listener a cada render do pai (que recriaria a closure e
  // zeraria o throttle e os marcos).
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onTempoRef = useRef(onTempo);
  onTempoRef.current = onTempo;

  useEffect(() => {
    if (!aulaId || locked) return;

    reached50Ref.current = false;
    reached100Ref.current = false;
    lastUpsertRef.current = 0;
    duracaoRef.current = null;

    const handler = (event: MessageEvent) => {
      const tempos = extrairTemposDoPlayer(event.data);
      if (!tempos) return;

      // A duração chega uma vez (no `panda_allData`) e vale para o resto da
      // sessão; sem guardá-la, todo `panda_progress` seria descartado.
      if (tempos.duration) duracaoRef.current = tempos.duration;
      const duracao = duracaoRef.current;
      if (!duracao || tempos.current === null) return;

      const percent = Math.max(0, Math.min(100, (tempos.current / duracao) * 100));
      const justHit50 = !reached50Ref.current && percent >= MILESTONE_50;
      const justHit100 = !reached100Ref.current && percent >= MILESTONE_100;
      if (justHit50) reached50Ref.current = true;
      if (justHit100) reached100Ref.current = true;

      // Some com a capa quando o vídeo REALMENTE ANDA, mesmo que o play não
      // tenha vindo do nosso botão — o aluno pode ter usado o play de dentro do
      // player.
      //
      // A condição é o tempo AVANÇAR, e não ser maior que zero. `currentTime >
      // 0` parecia bastar e não bastava: o player manda `panda_allData`
      // periodicamente mesmo PARADO, e numa aula já começada ele abre na
      // posição salva. Nos dois casos a capa sumia sozinha depois de alguns
      // segundos, sem ninguém dar play — foi exatamente o relato.
      //
      // A folga de 0,2s é contra arredondamento: parado, as mensagens repetem o
      // mesmo tempo; tocando, ele anda bem mais que isso entre duas.
      const anterior = ultimoTempoRef.current;
      ultimoTempoRef.current = tempos.current;
      if (anterior !== null && tempos.current > anterior + 0.2) setCapaVisivel(false);

      // Antes do throttle, de propósito: quem escuta aqui não grava nada.
      onTempoRef.current?.({ percent, positionSeconds: tempos.current });

      const now = Date.now();
      const elapsed = now - lastUpsertRef.current;
      const shouldFlush = justHit50 || justHit100 || elapsed > UPSERT_THROTTLE_MS;
      if (!shouldFlush) return;

      lastUpsertRef.current = now;
      onProgressRef.current?.({
        aulaId,
        percent,
        positionSeconds: Math.round(tempos.current),
        reached50: reached50Ref.current,
        reached100: reached100Ref.current,
      });
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [aulaId, locked]);

  if (locked) {
    return (
      <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black flex flex-col items-center justify-center text-white gap-3 px-6 text-center">
        <div className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <p className="text-sm font-medium">Aula bloqueada</p>
        <p className="text-xs text-white/70 max-w-xs">
          Conclua as Atividades das aulas anteriores para assistir esta.
        </p>
      </div>
    );
  }

  const tocar = () => {
    // Esconde ANTES de mandar o comando: a camada cobre o player inteiro, e se
    // o `postMessage` não pegar (player ainda carregando), o aluno precisa
    // alcançar o play de dentro do próprio player.
    setCapaVisivel(false);
    iframeRef.current?.contentWindow?.postMessage(COMANDO_TOCAR, origemDoPlayer);
  };

  return (
    <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black">
      <iframe
        ref={iframeRef}
        src={urlDoPlayer}
        title={title || "Video"}
        className="absolute inset-0 w-full h-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />

      {poster && capaVisivel && (
        <button
          type="button"
          onClick={tocar}
          aria-label={`Assistir${title ? ` ${title}` : ""}`}
          className="group absolute inset-0 h-full w-full cursor-pointer"
        >
          <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
          {/* Véu escuro por baixo do botão: a capa é uma arte com texto, e o
              play branco sobre a parte clara dela sumiria. */}
          <span className="absolute inset-0 bg-black/25 transition-colors group-hover:bg-black/35" />
          <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-lg transition-transform group-hover:scale-105">
            <Play className="ml-1 h-7 w-7 fill-current text-brl-primary" />
          </span>
        </button>
      )}
    </div>
  );
}
