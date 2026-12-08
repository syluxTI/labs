import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { animate, motion, useAnimation, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { MapPin, Package, Sparkles, Star, Target } from "lucide-react";
import { getMatchDisplayName } from "@/components/match/display-name";
import type { DeckEntry } from "../lib/deck";
import { CompanyAvatar } from "./ui";
import { cardNameFontSize, formatBRL } from "../lib/format";
import { useMatchNav } from "../lib/nav";
import { useIsMobile } from "@/hooks/use-mobile";

// Pilha de cartões estilo Tinder. O cartão do topo arrasta na horizontal:
// direita = Dar Match, esquerda = Pular. Toque abre os detalhes. Os botões da
// tela chamam o mesmo gesto via ref (swipe("left" | "right")). O cartão
// devolvido pelo "Voltar" (enterId) entra pela esquerda, de onde saiu.

export type SwipeDirection = "left" | "right";

export interface SwipeDeckHandle {
  swipe: (dir: SwipeDirection) => void;
}

const SWIPE_DISTANCE = 110;
// Peteleco: rápido o bastante, com um mínimo de distância no mesmo sentido
// (para um toque com o dedo tremendo não virar swipe).
const FLICK_VELOCITY = 450;
const FLICK_MIN_DISTANCE = 40;
/** Quanto o dedo pode andar e ainda contar como toque (abrir o perfil). */
const TAP_SLOP = 10;

interface Props {
  entries: DeckEntry[];
  onSwipe: (entry: DeckEntry, dir: SwipeDirection) => void;
  onOpen: (entry: DeckEntry) => void;
  /** company_id do cartão que acabou de voltar (anima a entrada). */
  enterId?: string | null;
}

export const SwipeDeck = forwardRef<SwipeDeckHandle, Props>(function SwipeDeck(
  { entries, onSwipe, onOpen, enterId },
  ref,
) {
  const top = entries[0];
  const controls = useAnimation();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 0, 260], [-16, 0, 16]);
  const matchOpacity = useTransform(x, [20, SWIPE_DISTANCE], [0, 1]);
  const passOpacity = useTransform(x, [-SWIPE_DISTANCE, -20], [1, 0]);
  // O framer dispara onTap também no fim de um arrasto (o dedo solta em cima
  // do cartão, que foi junto com ele): cada swipe abria o perfil e, no Dar
  // Match, a navegação cortava a animação antes de o match ser enviado.
  // Só é toque se o dedo quase não andou entre apertar e soltar.
  const tapStart = useRef<{ x: number; y: number } | null>(null);
  function handleTap(entry: DeckEntry, point: { x: number; y: number }) {
    const start = tapStart.current;
    tapStart.current = null;
    if (!start || Math.hypot(point.x - start.x, point.y - start.y) > TAP_SLOP) return;
    onOpen(entry);
  }

  async function fly(dir: SwipeDirection) {
    if (!top) return;
    navigator.vibrate?.(15);
    await controls.start({
      x: dir === "right" ? 520 : -520,
      opacity: 0,
      transition: { duration: 0.22, ease: "easeIn" },
    });
    onSwipe(top, dir);
    x.set(0);
    controls.set({ x: 0, opacity: 1 });
  }

  useImperativeHandle(ref, () => ({ swipe: fly }));

  // Layout effect: posiciona fora da tela antes da pintura (sem "piscar" no centro).
  const topId = top?.profile.company_id;
  useLayoutEffect(() => {
    if (!topId || topId !== enterId) return;
    x.set(-480);
    const anim = animate(x, 0, { type: "spring", stiffness: 260, damping: 26 });
    return () => anim.stop();
  }, [topId, enterId, x]);

  function onDragEnd(_: unknown, info: PanInfo) {
    const { x: dx } = info.offset;
    const flick =
      Math.abs(info.velocity.x) > FLICK_VELOCITY &&
      Math.abs(dx) > FLICK_MIN_DISTANCE &&
      Math.sign(info.velocity.x) === Math.sign(dx);
    if (dx > SWIPE_DISTANCE || (flick && dx > 0)) fly("right");
    else if (dx < -SWIPE_DISTANCE || (flick && dx < 0)) fly("left");
    else controls.start({ x: 0, transition: { type: "spring", stiffness: 320, damping: 26 } });
  }

  const stack = entries.slice(0, 3);
  return (
    <div className="relative h-full w-full">
      {stack
        .map((entry, i) => {
          const isTop = i === 0;
          if (!isTop) {
            return (
              <div
                key={entry.profile.company_id}
                className="absolute inset-0"
                style={{ transform: `translateY(${i * 10}px) scale(${1 - i * 0.04})`, zIndex: 10 - i }}
                aria-hidden
              >
                <DeckCard entry={entry} />
              </div>
            );
          }
          return (
            <motion.div
              key={entry.profile.company_id}
              data-company={entry.profile.company_id}
              className="absolute inset-0 touch-pan-y"
              style={{ x, rotate, zIndex: 20 }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.9}
              onDragEnd={onDragEnd}
              onTapStart={(_, info) => {
                tapStart.current = info.point;
              }}
              onTap={(_, info) => handleTap(entry, info.point)}
              animate={controls}
            >
              <DeckCard entry={entry} />
              <motion.div
                style={{ opacity: matchOpacity }}
                className="pointer-events-none absolute left-5 top-6 -rotate-12 rounded-xl border-[3px] border-[#2e9e5e] px-3 py-1 text-2xl font-extrabold tracking-wide text-[#2e9e5e]"
              >
                MATCH
              </motion.div>
              <motion.div
                style={{ opacity: passOpacity }}
                className="pointer-events-none absolute right-5 top-6 rotate-12 rounded-xl border-[3px] border-[#8a8f98] px-3 py-1 text-2xl font-extrabold tracking-wide text-[#8a8f98]"
              >
                PULAR
              </motion.div>
            </motion.div>
          );
        })
        .reverse()}
    </div>
  );
});

/** O cartão em si (também usado na pré-visualização do próprio perfil). */
export function DeckCard({
  entry,
}: {
  entry: Pick<DeckEntry, "profile" | "isFeatured" | "likedYou"> & Partial<Pick<DeckEntry, "isNewForYou">>;
}) {
  const { platform } = useMatchNav();
  const isMobile = useIsMobile();
  const p = entry.profile;
  const name = getMatchDisplayName(p);
  const meta = [p.industry?.name ?? p.company?.segment, p.place_ra].filter(Boolean).join(" · ");
  const products = p.products.filter((pr) => pr.status === "active").slice(0, 3);
  const cover = p.banner_image_url ?? p.products.find((pr) => pr.images[0])?.images[0]?.url ?? null;

  return (
    // O cartão é um container de altura: em celulares baixos (≈ 360×640) a
    // capa encolhe e o pitch vai para 2 linhas; abaixo disso os produtos saem
    // do cartão (seguem no perfil). Assim o texto nunca é cortado nem espremido.
    <article className="flex h-full w-full select-none flex-col overflow-hidden rounded-[26px] bg-white shadow-[0_10px_30px_rgba(24,56,112,0.16)] [container-type:size]">
      {/* A capa ocupa o espaço que sobrar; o texto abaixo tem sempre a altura natural. */}
      <div className="relative min-h-[112px] flex-1 [@container(max-height:460px)]:min-h-[84px]">
        {cover ? (
          <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(135deg, var(--match-navy) 0%, #3f74c9 100%)" }}
          />
        )}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent" />
        <div className="absolute left-4 right-4 top-4 flex flex-wrap gap-2">
          {entry.isNewForYou ? (
            <span className="flex items-center gap-1 rounded-full bg-[var(--match-navy)] px-2.5 py-1 text-[11px] font-bold text-white shadow">
              <Target className="h-3.5 w-3.5" /> Do seu interesse
            </span>
          ) : null}
          {entry.likedYou ? (
            <span className="flex items-center gap-1 rounded-full bg-[#2e9e5e] px-2.5 py-1 text-[11px] font-bold text-white shadow">
              <Sparkles className="h-3.5 w-3.5" /> Deu match em você
            </span>
          ) : null}
          {entry.isFeatured ? (
            <span className="flex items-center gap-1 rounded-full bg-[#ffd166] px-2.5 py-1 text-[11px] font-bold text-[#5a4300] shadow">
              <Star className="h-3.5 w-3.5" /> Destaque
            </span>
          ) : null}
        </div>
        <div className="absolute -bottom-9 left-4">
          <CompanyAvatar
            src={p.featured_image_url ?? p.company?.logo_url}
            name={name}
            size={76}
            className="border-4 border-white shadow-md"
          />
        </div>
      </div>

      <div className="shrink-0 px-5 pb-5 pt-11">
        <h2
          className="line-clamp-2 break-words font-bold leading-tight text-[var(--match-grey-shadow)]"
          style={{ fontSize: cardNameFontSize(name) }}
          title={name}
        >
          {name}
        </h2>
        {meta ? (
          <p className="mt-1 flex items-center gap-1 text-[13px] leading-snug text-[var(--match-grey-medium)]">
            {p.place_ra ? <MapPin className="h-3.5 w-3.5 shrink-0" /> : null}
            <span className="truncate">{meta}</span>
          </p>
        ) : null}
        {p.pitch ? (
          <p className="mt-3 line-clamp-3 text-[15px] leading-snug text-[var(--match-grey-shadow)] [@container(max-height:460px)]:line-clamp-2">
            {p.pitch}
          </p>
        ) : null}

        {products.length > 0 ? (
          <div className="mt-4 [@container(max-height:380px)]:hidden">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">
              Produtos e serviços
            </p>
            <div className="grid grid-cols-3 gap-2">
              {products.map((pr) => (
                <div key={pr.id} className="min-w-0">
                  <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-[var(--match-page-bg)]">
                    {pr.images[0] ? (
                      <img src={pr.images[0].url} alt="" className="h-full w-full object-cover" draggable={false} />
                    ) : (
                      <Package className="h-6 w-6 text-[#b0b4bb]" />
                    )}
                  </div>
                  <p className="mt-1 truncate text-[12px] font-medium text-[var(--match-grey-shadow)]">{pr.name}</p>
                  {pr.price != null ? (
                    <p className="truncate text-[11px] text-[var(--match-grey-medium)]">{formatBRL(pr.price)}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-center text-xs text-[var(--match-grey-medium)]">
            {platform === "web" && !isMobile ? "Clique para ver o perfil" : "Toque para ver o perfil"}
          </p>
        )}
      </div>
    </article>
  );
}
