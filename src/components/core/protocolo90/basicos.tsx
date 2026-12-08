import { useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Check, Copy, type LucideIcon } from "lucide-react";
import type { Tom } from "@/lib/core/tema-do-cliente";
import { Cartao, Etiqueta } from "@/components/core/cliente/ds";
import { TOM_DO_ESTADO, type Estado, type Indicador, type Veredito } from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";

const TOM_ATIVO: Record<Tom, string> = {
  neutro: "bg-foreground text-background border-foreground",
  marca: "bg-core-brand text-primary-foreground border-core-brand",
  sucesso: "bg-core-success text-primary-foreground border-core-success",
  alerta: "bg-core-warning text-primary-foreground border-core-warning",
  perigo: "bg-core-danger text-primary-foreground border-core-danger",
  info: "bg-core-info text-primary-foreground border-core-info",
};

const COR_DO_TOM: Record<Tom, string> = {
  neutro: "bg-muted-foreground/50",
  marca: "bg-core-brand",
  sucesso: "bg-core-success",
  alerta: "bg-core-warning",
  perigo: "bg-core-danger",
  info: "bg-core-info",
};

export const FUNDO_DO_TOM: Record<Tom, string> = {
  neutro: "bg-muted text-muted-foreground",
  marca: "bg-core-brand text-primary-foreground",
  sucesso: "bg-core-success text-primary-foreground",
  alerta: "bg-core-warning text-primary-foreground",
  perigo: "bg-core-danger text-primary-foreground",
  info: "bg-core-info text-primary-foreground",
};

export const TEXTO_DO_TOM: Record<Tom, string> = {
  neutro: "text-foreground",
  marca: "text-core-brand-ink",
  sucesso: "text-core-success",
  alerta: "text-core-warning",
  perigo: "text-core-danger",
  info: "text-core-info",
};

export interface OpcaoDeChip<T extends string> {
  id: T;
  rotulo: string;
  icone?: LucideIcon;
  tom?: Tom;
}

export function Chips<T extends string>({
  rotulo,
  opcoes,
  valor,
  onChange,
  permiteLimpar = false,
  tamanho = "md",
  className,
}: {
  rotulo: string;
  opcoes: Array<OpcaoDeChip<T>>;
  valor: T | null;
  onChange: (v: T | null) => void;
  permiteLimpar?: boolean;
  tamanho?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className={cn("flex flex-wrap gap-1", className)}>
      {opcoes.map((o) => {
        const ativo = o.id === valor;
        const Icone = o.icone;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => onChange(ativo && permiteLimpar ? null : o.id)}
            className={cn(
              "inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              tamanho === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
              ativo ? TOM_ATIVO[o.tom ?? "marca"] : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
            )}
          >
            {Icone ? <Icone className={tamanho === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden /> : null}
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}

const CAMPO = "h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-[15px] font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function Rotulo({ htmlFor, children, className, tom }: { htmlFor?: string; children: ReactNode; className?: string; tom?: Tom }) {
  return (
    <label htmlFor={htmlFor} className={cn("block text-xs font-semibold text-muted-foreground", tom ? TEXTO_DO_TOM[tom] : null, className)}>
      {children}
    </label>
  );
}

export function CampoNumero({
  rotulo,
  valor,
  onChange,
  dica,
  tom,
  className,
  max,
  decimal = false,
}: {
  rotulo: ReactNode;
  valor: number;
  onChange: (v: number) => void;
  dica?: ReactNode;
  tom?: Tom;
  className?: string;
  max?: number;
  decimal?: boolean;
}) {
  const id = useId();
  return (
    <div className={cn("grid content-end gap-1", className)}>
      <Rotulo htmlFor={id} tom={tom}>
        {rotulo}
        {dica ? <span className="ml-1 font-normal text-muted-foreground/80">{dica}</span> : null}
      </Rotulo>
      <input
        id={id}
        type="number"
        inputMode={decimal ? "decimal" : "numeric"}
        min={0}
        max={max}
        step={decimal ? 0.1 : 1}
        value={valor === 0 ? "" : valor}
        placeholder="0"
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const n = decimal ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
          const v = Number.isFinite(n) ? Math.max(0, n) : 0;
          onChange(max != null ? Math.min(max, v) : v);
        }}
        className={cn(CAMPO, "font-mono font-bold tabular-nums")}
      />
    </div>
  );
}

export function CampoTexto({
  rotulo,
  valor,
  onChange,
  className,
  ...resto
}: { rotulo: ReactNode; valor: string; onChange: (v: string) => void; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className">) {
  const id = useId();
  return (
    <div className={cn("grid content-end gap-1", className)}>
      <Rotulo htmlFor={id}>{rotulo}</Rotulo>
      <input id={id} {...resto} value={valor} onChange={(e) => onChange(e.target.value)} className={CAMPO} />
    </div>
  );
}

export function CampoArea({
  rotulo,
  valor,
  onChange,
  className,
  ...resto
}: { rotulo: ReactNode; valor: string; onChange: (v: string) => void; className?: string } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "className">) {
  const id = useId();
  return (
    <div className={cn("grid gap-1", className)}>
      <Rotulo htmlFor={id}>{rotulo}</Rotulo>
      <textarea id={id} rows={3} {...resto} value={valor} onChange={(e) => onChange(e.target.value)} className={cn(CAMPO, "h-auto min-h-[76px] resize-y py-2 text-[14px]")} />
    </div>
  );
}

export function CampoSelecao({
  rotulo,
  valor,
  onChange,
  opcoes,
  className,
}: {
  rotulo: ReactNode;
  valor: string;
  onChange: (v: string) => void;
  opcoes: Array<{ valor: string; rotulo: string }>;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("grid content-end gap-1", className)}>
      <Rotulo htmlFor={id}>{rotulo}</Rotulo>
      <select id={id} value={valor} onChange={(e) => onChange(e.target.value)} className={CAMPO}>
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>{o.rotulo}</option>
        ))}
      </select>
    </div>
  );
}

export function Bloco({
  numero,
  titulo,
  dica,
  children,
  className,
}: {
  numero?: string;
  titulo: ReactNode;
  dica?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Cartao as="section" className={cn("space-y-3 p-4 sm:p-5", className)} aria-label={typeof titulo === "string" ? titulo : undefined}>
      <h3 className="text-[15px] font-semibold leading-tight">
        {numero ? <span className="mr-2 font-mono text-[12px] text-core-brand-ink">{numero}</span> : null}
        {titulo}
      </h3>
      {dica ? <p className="text-[13px] text-muted-foreground">{dica}</p> : null}
      {children}
    </Cartao>
  );
}

export function Campos({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]", className)}>{children}</div>;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-core-brand-ink", className)}>{children}</p>;
}

export function CabecalhoDaAba({ eyebrow, titulo, children }: { eyebrow: ReactNode; titulo: ReactNode; children?: ReactNode }) {
  return (
    <div className="max-w-3xl space-y-2">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-[22px] font-semibold leading-tight tracking-tight sm:text-[26px]">{titulo}</h2>
      {children ? <div className="text-[15px] leading-relaxed text-muted-foreground">{children}</div> : null}
    </div>
  );
}

export function Chamada({ tom = "marca", children, className }: { tom?: Tom; children: ReactNode; className?: string }) {
  const borda: Record<Tom, string> = {
    neutro: "border-muted-foreground/40 bg-core-subtle",
    marca: "border-core-brand bg-core-brand-soft",
    sucesso: "border-core-success bg-core-success-soft",
    alerta: "border-core-warning bg-core-warning-soft",
    perigo: "border-core-danger bg-core-danger-soft",
    info: "border-core-info bg-core-info-soft",
  };
  return <div className={cn("rounded-r-xl border-l-4 px-4 py-3 text-[14px] leading-relaxed", borda[tom], className)}>{children}</div>;
}

export function Posto({ children }: { children: ReactNode }) {
  return <span className="inline-block rounded-md bg-core-subtle px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider">{children}</span>;
}

export function Tabela({ children, minWidth = 560, rotulo }: { children: ReactNode; minWidth?: number; rotulo?: string }) {
  return (
    <Cartao className="overflow-x-auto p-0">
      <table aria-label={rotulo} className="w-full text-[13px]" style={{ minWidth }}>
        {children}
      </table>
    </Cartao>
  );
}

export function Th({ children, className, alinhar }: { children?: ReactNode; className?: string; alinhar?: "right" | "center" }) {
  return (
    <th className={cn("whitespace-nowrap bg-core-subtle px-3 py-2 text-left font-mono text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground", alinhar === "right" && "text-right", alinhar === "center" && "text-center", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className, alinhar, mono }: { children?: ReactNode; className?: string; alinhar?: "right" | "center"; mono?: boolean }) {
  return (
    <td className={cn("border-t border-border px-3 py-2 align-top", alinhar === "right" && "text-right", alinhar === "center" && "text-center", mono && "font-mono text-xs tabular-nums", className)}>
      {children}
    </td>
  );
}

export function Pilula({ estado, children }: { estado: Estado; children: ReactNode }) {
  return (
    <Etiqueta tom={TOM_DO_ESTADO[estado]} className="font-mono">
      {children}
    </Etiqueta>
  );
}

export function Kpi({
  ind,
  valor,
  estado,
  extra,
  delta,
}: {
  ind: Indicador;
  valor: number | null;
  estado: Estado;
  extra?: ReactNode;
  delta?: ReactNode;
}) {
  const largura = valor == null ? 0 : Math.max(0, Math.min(100, ind.menorMelhor ? Math.round((ind.verde / Math.max(valor, 1)) * 100) : valor));
  const marca = ind.menorMelhor ? 100 : ind.verde;
  const tom = TOM_DO_ESTADO[estado];
  return (
    <Cartao className="relative grid content-start gap-0.5 overflow-hidden p-3.5">
      <span className={cn("font-mono text-[1.55rem] font-bold leading-none tabular-nums", estado ? TEXTO_DO_TOM[tom] : "text-foreground")}>{valor == null ? "–" : `${valor}${ind.unidade}`}</span>
      <span className="mt-1 text-[13px] font-semibold leading-tight">{ind.rotulo}</span>
      <span className="font-mono text-[11px] text-muted-foreground">meta {ind.meta}</span>
      {extra ? <span className="font-mono text-[11px] text-muted-foreground">{extra}</span> : null}
      {delta}
      <span className="relative mt-1.5 h-1 rounded-full bg-secondary" aria-hidden>
        <span className={cn("absolute inset-y-0 left-0 rounded-full", estado ? COR_DO_TOM[tom] : "bg-muted-foreground/50")} style={{ width: `${largura}%` }} />
        <span className="absolute -top-[3px] h-[10px] w-[2px] bg-foreground/50" style={{ left: `${Math.min(marca, 99)}%` }} />
      </span>
    </Cartao>
  );
}

export function CartaoDeVeredito({ v, apoio, compacto = false }: { v: Veredito; apoio?: ReactNode; compacto?: boolean }) {
  const fundo: Record<Tom, string> = {
    neutro: "bg-core-subtle",
    marca: "bg-core-brand-soft",
    sucesso: "bg-core-success-soft",
    alerta: "bg-core-warning-soft",
    perigo: "bg-core-danger-soft",
    info: "bg-core-info-soft",
  };
  return (
    <div className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-2xl", fundo[v.tom], compacto ? "p-3" : "p-5")}>
      <span className={cn("flex shrink-0 items-center justify-center rounded-full font-mono font-bold tabular-nums", FUNDO_DO_TOM[v.tom], compacto ? "h-11 w-11 text-[13px]" : "h-14 w-14 text-base")} aria-hidden>
        {v.naMeta}/{v.medidos}
      </span>
      <div className="min-w-0">
        <p className={cn("font-semibold leading-tight", compacto ? "text-[15px]" : "text-xl")}>{v.rotulo}</p>
        {apoio ? <p className={cn("text-muted-foreground", compacto ? "text-xs" : "text-sm")}>{apoio}</p> : null}
      </div>
    </div>
  );
}

export function Barras({
  linhas,
  tom = "marca",
  unidade = "",
  rotulo,
}: {
  linhas: Array<[string, number]>;
  tom?: Tom;
  unidade?: string;
  rotulo: string;
}) {
  const max = Math.max(1, ...linhas.map((l) => l[1]));
  if (linhas.length === 0) return <p className="text-sm text-muted-foreground">Nada registrado.</p>;
  return (
    <ul aria-label={rotulo} className="space-y-2">
      {linhas.map(([nome, v]) => (
        <li key={nome} className="grid grid-cols-[minmax(110px,170px)_minmax(0,1fr)_44px] items-center gap-x-3 text-[13px]">
          <span className="truncate" title={nome}>{nome}</span>
          <span className="h-3.5 overflow-hidden rounded bg-secondary" aria-hidden>
            <span className={cn("block h-full", COR_DO_TOM[tom])} style={{ width: `${Math.round((v / max) * 100)}%` }} />
          </span>
          <span className="text-right font-mono text-xs font-bold tabular-nums">{v}{unidade}</span>
        </li>
      ))}
    </ul>
  );
}

export function Funil({ etapas }: { etapas: Array<[string, number]> }) {
  const max = Math.max(1, ...etapas.map((e) => e[1]));
  return (
    <ol aria-label="Funil" className="space-y-2">
      {etapas.map(([nome, v], i) => {
        const anterior = i > 0 ? etapas[i - 1][1] : 0;
        const conv = i > 0 && anterior ? `${Math.round((v / anterior) * 100)}%` : "";
        return (
          <li key={nome} className="grid grid-cols-[minmax(96px,130px)_minmax(0,1fr)_92px] items-center gap-x-3 text-[13px]">
            <span className="truncate">{nome}</span>
            <span className="h-[22px] overflow-hidden rounded bg-secondary" aria-hidden>
              <span className="block h-full rounded bg-core-brand" style={{ width: `${Math.round((v / max) * 100)}%` }} />
            </span>
            <span className="text-right font-mono text-xs font-bold tabular-nums">
              {v}
              {conv ? <span className="ml-1 font-normal text-muted-foreground">· {conv}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function BotaoCopiar({ texto, rotulo = "Copiar", className, variante = "chip" }: { texto: string; rotulo?: string; className?: string; variante?: "chip" | "botao" }) {
  const [feito, setFeito] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = texto;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        void 0;
      }
      ta.remove();
    }
    setFeito(true);
    setTimeout(() => setFeito(false), 1400);
  }
  return (
    <button
      type="button"
      onClick={copiar}
      className={cn(
        "inline-flex items-center gap-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        variante === "chip"
          ? "h-7 rounded-full border border-border bg-card px-2.5 text-xs text-muted-foreground hover:text-foreground"
          : "h-10 rounded-xl bg-core-brand px-4 text-sm text-primary-foreground hover:brightness-95",
        className,
      )}
    >
      {feito ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      {feito ? "Copiado" : rotulo}
    </button>
  );
}

export function Anel90({ className, valor = 75 }: { className?: string; valor?: number }) {
  const r = 19;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(1, Math.max(0, valor / 100)));
  return (
    <svg viewBox="0 0 46 46" className={className} aria-hidden>
      <circle cx="23" cy="23" r={r} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="5" />
      <circle cx="23" cy="23" r={r} fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round" transform="rotate(-90 23 23)" />
      <text x="23" y="27" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor" fontFamily="ui-monospace, monospace">90</text>
    </svg>
  );
}

export function Negrito({ texto }: { texto: string }) {
  const partes = texto.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {partes.map((p, i) => (i % 2 === 1 ? <b key={i} className="font-semibold text-foreground">{p}</b> : <span key={i}>{p}</span>))}
    </>
  );
}
