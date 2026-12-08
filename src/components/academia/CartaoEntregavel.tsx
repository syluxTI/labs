import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Download, Lock, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { temConteudo, type Entregavel } from "@/data/academia/entregaveis";
import type { Retangulo } from "./AreaPrincipal";

const SUAVE = [0.16, 1, 0.3, 1] as [number, number, number, number];

interface CartaoEntregavelProps {
  entregavel: Entregavel;
  indice: number;
  onAbrir: (entregavel: Entregavel, origem: Retangulo) => void;
  bloqueado?: boolean;
}

function legenda(entregavel: Entregavel, quantosAnexos: number) {
  const arquivos = `${quantosAnexos} ${quantosAnexos === 1 ? "arquivo" : "arquivos"}`;
  if (temConteudo(entregavel) && quantosAnexos > 0) return `Salvo na sua conta · ${arquivos}`;
  if (temConteudo(entregavel)) return "Preenchimento salvo na sua conta";
  if (quantosAnexos > 0) return arquivos;
  return "Ainda não liberado";
}

function rotulo(entregavel: Entregavel, bloqueado: boolean) {
  if (bloqueado) return "Bloqueado";
  if (temConteudo(entregavel)) return "Abrir e preencher";
  if (entregavel.anexos?.length) return "Baixar o modelo";
  return "Em breve";
}

export function CartaoEntregavel({
  entregavel,
  indice,
  onAbrir,
  bloqueado = false,
}: CartaoEntregavelProps) {
  const semMovimento = useReducedMotion();
  const [realcado, setRealcado] = useState(false);
  const caixa = useRef<HTMLElement>(null);

  const abrivel = temConteudo(entregavel) && !bloqueado;
  const anexos = bloqueado ? [] : (entregavel.anexos ?? []);
  const vazio = !temConteudo(entregavel) && anexos.length === 0;

  const abrir = () => {
    if (!abrivel || !caixa.current) return;
    const medida = caixa.current.getBoundingClientRect();
    onAbrir(entregavel, {
      top: medida.top,
      left: medida.left,
      width: medida.width,
      height: medida.height,
    });
  };

  const Icone = entregavel.icone;
  const corDoIcone = `hsl(${entregavel.matiz} 45% 40%)`;
  const fundoDoIcone = `hsl(${entregavel.matiz} 45% 50% / 0.14)`;

  return (
    <motion.article
      ref={caixa}
      data-entregavel={entregavel.id}
      data-bloqueado={bloqueado}
      data-abrivel={abrivel}
      onHoverStart={() => abrivel && setRealcado(true)}
      onHoverEnd={() => setRealcado(false)}
      initial={semMovimento ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={semMovimento || !abrivel ? undefined : { y: -5 }}
      transition={{
        duration: semMovimento ? 0 : 0.45,
        delay: semMovimento ? 0 : 0.08 + indice * 0.06,
        ease: SUAVE,
      }}
      className={cn(
        "group academia-vidro relative flex min-h-[232px] w-full flex-col overflow-hidden rounded-2xl p-6 text-left",
        "transition-shadow duration-300",
        bloqueado && "cursor-not-allowed",
      )}
    >
      {abrivel && (
        <button
          type="button"
          onClick={abrir}
          onFocus={() => setRealcado(true)}
          onBlur={() => setRealcado(false)}
          aria-label={`${entregavel.titulo}: abrir e preencher`}
          className="absolute inset-0 z-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--brl-primary))] focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        />
      )}

      {abrivel && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 -left-1/2 z-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/40 to-transparent opacity-0 transition-all duration-700 ease-out group-hover:left-[120%] group-hover:opacity-100 dark:via-white/10 motion-reduce:hidden"
        />
      )}

      <div
        className={cn(
          "pointer-events-none relative z-10 flex flex-1 flex-col",
          bloqueado && "opacity-40 blur-[1.5px] saturate-50",
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <motion.span
            className="flex h-14 w-14 items-center justify-center rounded-2xl dark:[filter:brightness(1.7)]"
            style={{ backgroundColor: fundoDoIcone, color: corDoIcone }}
            animate={
              semMovimento ? undefined : realcado ? { scale: 1.06, rotate: -3 } : { scale: 1, rotate: 0 }
            }
            transition={{ duration: 0.35, ease: SUAVE }}
          >
            <Icone className="h-7 w-7" strokeWidth={1.8} />
          </motion.span>

          {abrivel && (
            <motion.span
              className="text-muted-foreground/70"
              animate={
                semMovimento
                  ? undefined
                  : realcado
                    ? { x: 3, y: -3, color: "hsl(var(--brl-primary))" }
                    : { x: 0, y: 0 }
              }
              transition={{ duration: 0.3, ease: SUAVE }}
            >
              <ArrowUpRight className="h-5 w-5" strokeWidth={2} />
            </motion.span>
          )}
        </div>

        <div className="mt-6 flex-1">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            {entregavel.titulo}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {entregavel.resumo}
          </p>
        </div>
      </div>

      {abrivel && (
        <div className="relative z-10 mt-4 flex">
          <button
            type="button"
            onClick={(evento) => {
              evento.stopPropagation();
              abrir();
            }}
            onFocus={() => setRealcado(true)}
            onBlur={() => setRealcado(false)}
            aria-label={`${entregavel.titulo}: abrir link aqui mesmo`}
            className={cn(
              "group/abrir pointer-events-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold",
              "border border-[hsl(var(--academia-verde-claro-borda))] bg-[hsl(var(--academia-verde-claro))] text-[hsl(var(--academia-verde-claro-texto))]",
              "shadow-[0_2px_8px_-2px_hsl(var(--brl-primary)/0.35)]",
              "transition-all duration-300 ease-out",
              "hover:-translate-y-0.5 hover:border-[hsl(var(--brl-primary)/0.55)] hover:shadow-[0_10px_22px_-6px_hsl(var(--brl-primary)/0.5)]",
              "active:translate-y-0 active:shadow-[0_2px_8px_-2px_hsl(var(--brl-primary)/0.35)]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--brl-primary))] focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
            )}
          >
            Abrir link
            <Maximize2 className="h-3.5 w-3.5 transition-transform duration-300 ease-out group-hover/abrir:scale-110 motion-reduce:transition-none" />
          </button>
        </div>
      )}

      {anexos.length > 0 && (
        <ul className="relative z-10 mt-4 flex list-none flex-wrap gap-2 p-0">
          {anexos.map((anexo) => {
            const IconeAnexo = anexo.icone;
            return (
              <li key={anexo.arquivo}>
                <a
                  href={anexo.arquivo}
                  download
                  onClick={(evento) => evento.stopPropagation()}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/70 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-[hsl(var(--brl-primary)/0.5)] hover:text-[hsl(var(--brl-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--brl-primary))]"
                >
                  <IconeAnexo className="h-3.5 w-3.5" />
                  {anexo.rotulo}
                  <Download className="h-3 w-3 opacity-60" />
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <div className="pointer-events-none relative z-10 mt-5 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{legenda(entregavel, anexos.length)}</span>
        <span
          className={cn(
            "font-medium transition-colors duration-300",
            bloqueado || vazio
              ? "text-muted-foreground"
              : realcado
                ? "text-[hsl(var(--brl-primary))]"
                : "text-muted-foreground",
          )}
        >
          {rotulo(entregavel, bloqueado)}
        </span>
      </div>

      {bloqueado && (
        <span aria-hidden className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-border/70 bg-background/85 text-muted-foreground shadow-sm backdrop-blur-sm">
            <Lock className="h-7 w-7" strokeWidth={1.8} />
          </span>
        </span>
      )}
    </motion.article>
  );
}
