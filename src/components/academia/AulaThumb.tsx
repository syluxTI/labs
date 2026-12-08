import { useEffect, useState } from "react";
import { Check, Lock, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { imagemDaAula } from "@/lib/academia/capa-aula";
import type { EstadoAula } from "@/lib/academia/estado-aula";

/**
 * Miniatura de uma videoaula.
 *
 * A tela da trilha tinha `thumbnail_url` e `duration` no banco e não usava
 * nenhum dos dois — era por isso que a lista parecia uma lista de tarefas.
 *
 * A queda em três níveis não é zelo excessivo: a URL da thumb do Panda é
 * CONSTRUÍDA a partir do id do vídeo, então um vídeo removido lá devolve 404 e
 * o navegador desenharia o ícone de imagem quebrada — em cima do conteúdo pago.
 * Hoje nada no projeto trata `onError` de imagem (as trilhas do Vanguard também
 * não), então isso é novo aqui.
 *
 *   1. `thumbnailUrl` da linha;
 *   2. derivada do `panda_video_url`, quando a primeira for nula;
 *   3. bloco neutro com play, quando a imagem falhar ao carregar.
 */
interface AulaThumbProps {
  titulo: string;
  thumbnailUrl?: string | null;
  /** URL do player; usada para derivar a miniatura quando não houver uma. */
  pandaVideoUrl?: string | null;
  duracao?: string | null;
  estado: EstadoAula;
  /** `heroi` = cartão de destaque; `linha` = miniatura da lista. */
  tamanho?: "heroi" | "linha";
  className?: string;
}

/**
 * A queda de três níveis vive em `lib/academia/capa-aula`, e não mais aqui: o
 * player da aula passou a precisar da MESMA imagem, e duas cópias da regra
 * divergiriam na primeira correção — capa aparecendo na lista e não no player.
 */
const derivarThumb = (thumbnailUrl?: string | null, pandaVideoUrl?: string | null) =>
  imagemDaAula({ thumbnail_url: thumbnailUrl, panda_video_url: pandaVideoUrl });

export function AulaThumb({
  titulo,
  thumbnailUrl,
  pandaVideoUrl,
  duracao,
  estado,
  tamanho = "linha",
  className,
}: AulaThumbProps) {
  const src = derivarThumb(thumbnailUrl, pandaVideoUrl);
  const [quebrou, setQuebrou] = useState(false);

  // Trocar de aula reaproveita o componente; sem isto, uma thumb que falhou
  // deixaria a próxima em fallback para sempre.
  useEffect(() => setQuebrou(false), [src]);

  const heroi = tamanho === "heroi";
  const bloqueada = estado === "bloqueada";
  const concluida = estado === "concluida";

  return (
    <div
      className={cn(
        "relative shrink-0",
        // O herói cresce com a tela: numa página que agora ocupa toda a
        // largura, uma miniatura de 16rem ficava perdida no meio do cartão.
        heroi ? "aspect-video w-full sm:w-72 lg:w-80 2xl:w-96" : "aspect-video w-20",
        className,
      )}
    >
      {/* Brilho no hover, atrás da miniatura.
          Precisa viver FORA do bloco `overflow-hidden` abaixo — dentro dele a
          borda recortaria justamente o que deve transbordar. E vem como PRIMEIRO
          filho em vez de `-z-10`: assim a miniatura pinta por cima pela ordem
          natural do DOM, sem depender de z-index, que dentro de um painel de
          vidro entra em briga de contexto de empilhamento e some.
          Aula bloqueada não brilha: o cadeado diz "não dá para entrar", e um
          halo diria o contrário. */}
      {!bloqueada && (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute rounded-xl bg-brl-primary/40 opacity-0 blur-xl transition-opacity duration-300 group-hover:opacity-100",
            heroi ? "-inset-3" : "-inset-2",
          )}
        />
      )}

      {/* O sol da aula atual.
          Duas camadas atrás da miniatura, e as duas são caixas PARADAS: o que
          se move é o ângulo do gradiente cônico (`--brl-sol-angulo`, em
          index.css), então a luz corre pela borda sem que a silhueta mude. A
          primeira versão girava o próprio elemento, e como ele é um retângulo
          o que aparecia era um retângulo rodando — não um brilho em volta do
          vídeo.
          As duas vivem FORA do bloco `overflow-hidden` abaixo: é isso que
          deixa o brilho transbordar sem tocar no formato do vídeo, que a
          miniatura pinta por cima pela ordem natural do DOM. */}
      {estado === "atual" && (
        <>
          <div
            aria-hidden
            className={cn(
              // O anel precisa ser mais GROSSO que o desfoque: com 8px de
              // anel e 12px de blur, a luz se apagava antes de aparecer — o
              // grosso do gradiente fica atrás da miniatura opaca, e o pouco
              // que sobra vira um verde chapado que não denuncia o movimento.
              "academia-sol pointer-events-none absolute rounded-xl opacity-90 blur-[6px]",
              heroi ? "-inset-[7px]" : "-inset-[5px]",
            )}
          />
          <div
            aria-hidden
            className={cn(
              "academia-sol-halo pointer-events-none absolute rounded-xl bg-brl-primary/50 blur-2xl",
              heroi ? "-inset-5" : "-inset-3",
            )}
          />
        </>
      )}

      <div className="relative h-full w-full overflow-hidden rounded-lg bg-muted">
        {src && !quebrou ? (
          <img
            src={src}
            alt={titulo}
            loading="lazy"
            onError={() => setQuebrou(true)}
            className={cn(
              "h-full w-full object-cover transition-transform duration-300",
              bloqueada ? "grayscale" : "group-hover:scale-[1.04]",
            )}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brl-primary/20 to-brl-primary/5">
            <Play className={cn("text-brl-primary/40", heroi ? "h-10 w-10" : "h-4 w-4")} />
          </div>
        )}

        {/* Véu + ícone: é o que faz o estado ser legível na imagem, sem depender
            da legenda de texto ao lado. */}
        {bloqueada ? (
          <span className="absolute inset-0 flex items-center justify-center bg-black/55">
            <Lock className={cn("text-white", heroi ? "h-6 w-6" : "h-4 w-4")} />
          </span>
        ) : concluida ? (
          <span className="absolute inset-0 flex items-center justify-center bg-black/25">
            <span
              className={cn(
                "flex items-center justify-center rounded-full bg-white/90 text-brl-primary",
                heroi ? "h-10 w-10" : "h-5 w-5",
              )}
            >
              <Check className={heroi ? "h-5 w-5" : "h-3 w-3"} strokeWidth={3} />
            </span>
          </span>
        ) : (
          <span
            className={cn(
              "absolute inset-0 flex items-center justify-center transition-colors",
              heroi ? "bg-black/10 group-hover:bg-black/25" : "bg-black/0 group-hover:bg-black/20",
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center rounded-full bg-white/90 text-brl-primary transition-opacity",
                heroi ? "h-12 w-12 opacity-90" : "h-6 w-6 opacity-0 group-hover:opacity-100",
              )}
            >
              <Play className={cn("ml-0.5 fill-current", heroi ? "h-5 w-5" : "h-3 w-3")} />
            </span>
          </span>
        )}

        {/* Selo com o play junto do número: sozinho, "12:30" lê como HORA.
            Com o triângulo antes, é a mesma convenção do YouTube e de qualquer
            player — o aluno reconhece sem ler. */}
        {duracao && !bloqueada && (
          <span className="absolute bottom-1 right-1 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
            <Play className="h-2.5 w-2.5 fill-current" aria-hidden />
            {duracao}
          </span>
        )}
      </div>
    </div>
  );
}
