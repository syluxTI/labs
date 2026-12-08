/**
 * Design system da VISÃO DO CLIENTE no CORE.
 *
 * As peças com que o Mapa do CORE, o Plano de execução e o Termo se montam —
 * sempre as mesmas, para que o dono reconheça a tela antes de lê-la:
 *
 *   CabecalhoDaPagina   título da tela + uma frase do que se faz nela
 *   Secao               bloco da página: título, apoio e um atalho opcional
 *   Cartao              a superfície padrão (borda fina, sombra quase nula)
 *   Metrica             número grande com rótulo — o "quanto"
 *   BarraDeProgresso    progresso com semântica de progressbar
 *   Etiqueta / Ponto    status curto, sempre com um dos seis tons
 *   IconeEmCaixa        ícone num quadrado suave — identidade da linha/cartão
 *   EstadoVazio         "ainda não há nada aqui", com o próximo passo
 *   Iniciais            avatar de iniciais (pessoa ou empresa)
 *   LinkSeta            atalho discreto ("Ver tudo →")
 *   LogoCore            a marca certa para o tema (letras claras/escuras)
 *
 * Princípios: uma ideia por cartão; texto em frase, não em CAIXA ALTA; o
 * amarelo CORE é preenchimento (ação, item ativo, progresso) e quase nunca
 * texto; contraste AA nos dois temas. As cores vêm só dos tokens de
 * `.core-cliente` (index.css), então tudo aqui funciona no claro e no escuro
 * sem `dark:` espalhado.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { Tom } from "@/lib/core/tema-do-cliente";
import { cn } from "@/lib/utils";
import logoLetrasClaras from "@/assets/core-product-logo-sidebar.png";
import logoLetrasEscuras from "@/assets/core-product-logo.png";

// Classes literais: o Tailwind não enxerga `bg-core-${tom}` montado em runtime.
const TOM_ETIQUETA: Record<Tom, string> = {
  neutro: "bg-muted text-muted-foreground",
  marca: "bg-core-brand-soft text-core-brand-ink",
  sucesso: "bg-core-success-soft text-core-success",
  alerta: "bg-core-warning-soft text-core-warning",
  perigo: "bg-core-danger-soft text-core-danger",
  info: "bg-core-info-soft text-core-info",
};

const TOM_PONTO: Record<Tom, string> = {
  neutro: "bg-muted-foreground/50",
  marca: "bg-core-brand",
  sucesso: "bg-core-success",
  alerta: "bg-core-warning",
  perigo: "bg-core-danger",
  info: "bg-core-info",
};

const TOM_BARRA: Record<Tom, string> = {
  neutro: "bg-muted-foreground/40",
  marca: "bg-core-brand",
  sucesso: "bg-core-success",
  alerta: "bg-core-warning",
  perigo: "bg-core-danger",
  info: "bg-core-info",
};

// ───────────────────────────── Estrutura ─────────────────────────────

export function CabecalhoDaPagina({
  sobretitulo,
  titulo,
  descricao,
  acoes,
  children,
  className,
}: {
  /** Linha curta acima do título (ex.: "Primeiro passo"). */
  sobretitulo?: ReactNode;
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Botões ou etiquetas à direita. */
  acoes?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-8 gap-y-4",
        className,
      )}
    >
      <div className="min-w-0 max-w-3xl">
        {sobretitulo ? (
          <p className="mb-2 text-sm font-medium text-core-brand-ink">
            {sobretitulo}
          </p>
        ) : null}
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight md:text-[32px]">
          {titulo}
        </h1>
        {descricao ? (
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
            {descricao}
          </p>
        ) : null}
        {children}
      </div>
      {acoes ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{acoes}</div>
      ) : null}
    </header>
  );
}

export function Secao({
  titulo,
  descricao,
  acao,
  children,
  className,
  "aria-label": ariaLabel,
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Atalho à direita do título — em geral um `LinkSeta`. */
  acao?: ReactNode;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <section aria-label={ariaLabel} className={cn("space-y-4", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">{titulo}</h2>
          {descricao ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{descricao}</p>
          ) : null}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

/** A superfície padrão. Estática: sem hover que sugira clique onde não há. */
export function Cartao({
  children,
  className,
  as: Elemento = "div",
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article" | "li";
  "aria-label"?: string;
}) {
  return (
    <Elemento
      aria-label={ariaLabel}
      className={cn(
        "rounded-2xl border border-border bg-card text-card-foreground shadow-core-sm",
        className,
      )}
    >
      {children}
    </Elemento>
  );
}

/** Cabeçalho interno de um cartão: ícone, título, apoio e ação. */
export function CabecalhoDoCartao({
  icone,
  tom = "marca",
  titulo,
  descricao,
  acao,
  className,
}: {
  icone?: LucideIcon;
  tom?: Tom;
  titulo: ReactNode;
  descricao?: ReactNode;
  acao?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-4 gap-y-2",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {icone ? <IconeEmCaixa icone={icone} tom={tom} /> : null}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-snug">{titulo}</h3>
          {descricao ? (
            <p className="mt-0.5 text-[13px] text-muted-foreground">{descricao}</p>
          ) : null}
        </div>
      </div>
      {acao}
    </div>
  );
}

// ───────────────────────────── Dados ─────────────────────────────

export function Metrica({
  rotulo,
  valor,
  complemento,
  dica,
  className,
}: {
  rotulo: ReactNode;
  valor: ReactNode;
  /** Parte menor colada ao valor ("/ 16", "%"). */
  complemento?: ReactNode;
  /** Linha de apoio abaixo ("Início em 3 de mar"). */
  dica?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-[13px] text-muted-foreground">{rotulo}</p>
      <p className="mt-1 text-[28px] font-semibold leading-none tracking-tight tabular-nums">
        {valor}
        {complemento ? (
          <span className="ml-1 text-base font-medium text-muted-foreground">
            {complemento}
          </span>
        ) : null}
      </p>
      {dica ? <p className="mt-2 text-xs text-muted-foreground">{dica}</p> : null}
    </div>
  );
}

export function BarraDeProgresso({
  valor,
  max = 100,
  tom = "marca",
  rotulo,
  className,
}: {
  valor: number;
  max?: number;
  tom?: Tom;
  /** O que o leitor de tela anuncia ("Progresso da jornada"). */
  rotulo: string;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (valor / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={Math.round(valor)}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn("h-2 overflow-hidden rounded-full bg-secondary", className)}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", TOM_BARRA[tom])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Ponto({ tom, className }: { tom: Tom; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-2 w-2 shrink-0 rounded-full", TOM_PONTO[tom], className)}
    />
  );
}

export function Etiqueta({
  tom = "neutro",
  ponto = false,
  icone: Icone,
  children,
  className,
}: {
  tom?: Tom;
  /** Bolinha colorida à esquerda — para status. */
  ponto?: boolean;
  icone?: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        TOM_ETIQUETA[tom],
        className,
      )}
    >
      {ponto ? <Ponto tom={tom} className="h-1.5 w-1.5" /> : null}
      {Icone ? <Icone className="h-3 w-3" aria-hidden /> : null}
      {children}
    </span>
  );
}

export function IconeEmCaixa({
  icone: Icone,
  tom = "marca",
  tamanho = "md",
  className,
}: {
  icone: LucideIcon;
  tom?: Tom;
  tamanho?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center",
        tamanho === "sm" && "h-8 w-8 rounded-lg [&>svg]:h-4 [&>svg]:w-4",
        tamanho === "md" && "h-10 w-10 rounded-xl [&>svg]:h-[18px] [&>svg]:w-[18px]",
        tamanho === "lg" && "h-12 w-12 rounded-2xl [&>svg]:h-6 [&>svg]:w-6",
        TOM_ETIQUETA[tom],
        className,
      )}
    >
      <Icone />
    </span>
  );
}

export function EstadoVazio({
  icone: Icone,
  titulo,
  children,
  acao,
  compacto = false,
  className,
}: {
  icone?: LucideIcon;
  titulo?: ReactNode;
  children?: ReactNode;
  acao?: ReactNode;
  /** Versão de uma linha, para dentro de um cartão. */
  compacto?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        compacto
          ? "gap-2 rounded-xl bg-core-subtle px-4 py-6"
          : "gap-3 rounded-2xl border border-dashed border-border px-6 py-12",
        className,
      )}
    >
      {Icone ? (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icone className="h-5 w-5" aria-hidden />
        </span>
      ) : null}
      {titulo ? <p className="text-[15px] font-medium">{titulo}</p> : null}
      {children ? (
        <div className="max-w-md text-sm leading-relaxed text-muted-foreground">
          {children}
        </div>
      ) : null}
      {acao ? <div className="pt-1">{acao}</div> : null}
    </div>
  );
}

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export function Iniciais({
  nome,
  tamanho = "md",
  quadrado = false,
  className,
}: {
  nome: string;
  tamanho?: "xs" | "sm" | "md";
  /** Empresa usa quadrado; pessoa, círculo. */
  quadrado?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-core-brand-soft font-semibold text-core-brand-ink",
        quadrado ? "rounded-lg" : "rounded-full",
        tamanho === "xs" && "h-5 w-5 text-[9px]",
        tamanho === "sm" && "h-8 w-8 text-[11px]",
        tamanho === "md" && "h-10 w-10 text-xs",
        className,
      )}
    >
      {iniciaisDe(nome)}
    </span>
  );
}

export function LinkSeta({
  to,
  children,
  className,
}: {
  to: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "group inline-flex shrink-0 items-center gap-1 rounded-md text-sm font-medium text-core-brand-ink",
        "hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {children}
      <ArrowRight
        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}

/**
 * A marca CORE com as letras certas para o tema: claras no escuro, grafite
 * no claro. A versão grafite tem fundo branco opaco — o `mix-blend-multiply`
 * o funde com o papel do tema claro.
 */
export function LogoCore({ className }: { className?: string }) {
  return (
    <>
      <img
        src={logoLetrasEscuras}
        alt="CORE"
        className={cn("w-auto object-contain mix-blend-multiply dark:hidden", className)}
      />
      <img
        src={logoLetrasClaras}
        alt="CORE"
        className={cn("hidden w-auto object-contain dark:block", className)}
      />
    </>
  );
}
