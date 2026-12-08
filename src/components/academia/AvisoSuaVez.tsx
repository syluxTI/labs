import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import academiaSimbolo from "@/assets/academia/academia-simbolo.png";
import academiaSimboloBranca from "@/assets/academia/academia-simbolo-branca.png";

const SUAVE = [0.16, 1, 0.3, 1] as [number, number, number, number];
const ACELERA = [0.55, 0, 1, 0.45] as [number, number, number, number];
const DESACELERA = [0, 0.55, 0.45, 1] as [number, number, number, number];

const INICIO_VIRADA_S = 0.7;
const META_VIRADA_S = 0.55;
const FIM_VIRADA_MS = (INICIO_VIRADA_S + META_VIRADA_S * 2) * 1000;
const DURACAO_MS = 3000;
const DURACAO_SEM_MOVIMENTO_MS = 1500;
const PALAVRAS = ["Agora", "é", "sua", "vez"];

interface AvisoSuaVezProps {
  onFim: () => void;
}

export function AvisoSuaVez({ onFim }: AvisoSuaVezProps) {
  const semMovimento = !!useReducedMotion();
  const [aberto, setAberto] = useState(semMovimento);

  useEffect(() => {
    const fim = window.setTimeout(onFim, semMovimento ? DURACAO_SEM_MOVIMENTO_MS : DURACAO_MS);
    const virada = window.setTimeout(() => setAberto(true), semMovimento ? 0 : FIM_VIRADA_MS);
    return () => {
      window.clearTimeout(fim);
      window.clearTimeout(virada);
    };
  }, [onFim, semMovimento]);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-20 cursor-pointer select-none overflow-hidden bg-background sm:rounded-lg"
      style={{ perspective: 1800, perspectiveOrigin: "50% 50%" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5, ease: "easeInOut" } }}
      transition={{ duration: 0.25 }}
      onClick={onFim}
    >
      {aberto ? (
        <PaginaVerde semMovimento={semMovimento} />
      ) : (
        <Virada />
      )}
    </motion.div>
  );
}

function Virada() {
  const t1 = INICIO_VIRADA_S;
  const t2 = INICIO_VIRADA_S + META_VIRADA_S;
  return (
    <>
      <div className="absolute inset-y-0 left-0 w-1/2 overflow-hidden bg-brl-primary">
        <motion.div
          aria-hidden
          className="absolute inset-0 bg-black"
          initial={{ opacity: 0.5 }}
          animate={{ opacity: 0 }}
          transition={{ duration: META_VIRADA_S, delay: t1, ease: ACELERA }}
        />
      </div>

      <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden bg-background">
        <div className="absolute inset-y-0 left-[-100%] w-[200%]">
          <PaginaLogo />
        </div>
        <motion.div
          aria-hidden
          className="absolute inset-0 bg-black"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.45 }}
          transition={{ duration: META_VIRADA_S, delay: t2, ease: DESACELERA }}
        />
      </div>

      <motion.div
        className="absolute inset-y-0 left-0 w-1/2 overflow-hidden bg-background"
        style={{ transformOrigin: "100% 50%", backfaceVisibility: "hidden" }}
        initial={{ rotateY: 0 }}
        animate={{ rotateY: 90 }}
        transition={{ duration: META_VIRADA_S, delay: t1, ease: ACELERA }}
      >
        <motion.div
          className="absolute inset-y-0 left-0 w-[200%]"
          initial={{ filter: "blur(0px)" }}
          animate={{ filter: "blur(4px)" }}
          transition={{ duration: META_VIRADA_S, delay: t1, ease: ACELERA }}
        >
          <PaginaLogo />
        </motion.div>
        <motion.div
          aria-hidden
          className="absolute inset-0 bg-black"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.4 }}
          transition={{ duration: META_VIRADA_S, delay: t1, ease: ACELERA }}
        />
        <BordaLuminosa lado="esquerda" delay={t1} />
      </motion.div>

      <motion.div
        className="absolute inset-y-0 right-0 w-1/2 overflow-hidden bg-brl-primary"
        style={{ transformOrigin: "0% 50%", backfaceVisibility: "hidden" }}
        initial={{ rotateY: -90 }}
        animate={{ rotateY: 0 }}
        transition={{ duration: META_VIRADA_S, delay: t2, ease: DESACELERA }}
      >
        <motion.div
          aria-hidden
          className="absolute inset-0 bg-black"
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 0 }}
          transition={{ duration: META_VIRADA_S, delay: t2, ease: DESACELERA }}
        />
        <BordaLuminosa lado="direita" delay={t2} />
      </motion.div>
    </>
  );
}

function BordaLuminosa({ lado, delay }: { lado: "esquerda" | "direita"; delay: number }) {
  const esquerda = lado === "esquerda";
  const entra = esquerda ? [0, 1] : [1, 0];
  return (
    <motion.div
      aria-hidden
      className={esquerda ? "pointer-events-none absolute inset-y-0 left-0 w-16" : "pointer-events-none absolute inset-y-0 right-0 w-16"}
      initial={{ opacity: entra[0] * 0.9 }}
      animate={{ opacity: entra[1] * 0.9 }}
      transition={{ duration: META_VIRADA_S, delay, ease: esquerda ? ACELERA : DESACELERA }}
    >
      <div
        className="absolute inset-0 blur-md"
        style={{
          background: esquerda
            ? "linear-gradient(90deg, hsl(0 0% 100% / 0.95), hsl(0 0% 100% / 0))"
            : "linear-gradient(270deg, hsl(0 0% 100% / 0.95), hsl(0 0% 100% / 0))",
        }}
      />
      <div
        className="absolute inset-y-0 w-3 blur-sm"
        style={{
          [esquerda ? "left" : "right"]: 0,
          background: esquerda
            ? "linear-gradient(90deg, hsl(190 95% 70% / 0.7), hsl(320 90% 75% / 0.5), transparent)"
            : "linear-gradient(270deg, hsl(190 95% 70% / 0.7), hsl(320 90% 75% / 0.5), transparent)",
        }}
      />
    </motion.div>
  );
}

function PaginaLogo() {
  return (
    <motion.div
      className="flex h-full w-full items-center justify-center"
      initial={{ opacity: 0, scale: 0.9, filter: "blur(14px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      transition={{ duration: 0.7, ease: SUAVE }}
    >
      <img src={academiaSimbolo} alt="" className="h-auto w-[44vmin] max-w-[260px] object-contain dark:hidden" />
      <img src={academiaSimboloBranca} alt="" className="hidden h-auto w-[44vmin] max-w-[260px] object-contain dark:block" />
    </motion.div>
  );
}

function PaginaVerde({ semMovimento }: { semMovimento: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-brl-primary px-6 text-center text-white">
      <p className="flex flex-wrap justify-center gap-x-[0.28em] text-3xl font-semibold tracking-tight sm:text-5xl">
        {PALAVRAS.map((palavra, i) => (
          <motion.span
            key={palavra + i}
            className="inline-block"
            initial={semMovimento ? false : { opacity: 0, y: 56, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.8, delay: 0.1 + i * 0.07, ease: SUAVE }}
          >
            {palavra}
          </motion.span>
        ))}
      </p>
      <motion.p
        className="text-sm text-white/80 sm:text-base"
        initial={semMovimento ? false : { opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.45, ease: SUAVE }}
      >
        Responda para seguir a aula
      </motion.p>
    </div>
  );
}
