import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SL, type Situacao } from "@/lib/academia/demonstracoes/engine";

export const Pill = ({ st, children }: { st: Situacao; children?: ReactNode }) => (
  <span className={`pill s-${st}`}>{children ?? SL[st]}</span>
);

interface DialogoProps {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  subtitulo?: string;
  largo?: boolean;
  children: ReactNode;
}

export function Dialogo({ aberto, aoFechar, titulo, subtitulo, largo, children }: DialogoProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    else if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      className={"dlg" + (largo ? " wide" : "")}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
    >
      <div className="dlg-h">
        <div>
          <h2 id={id}>{titulo}</h2>
          {subtitulo && <p>{subtitulo}</p>}
        </div>
        <button className="x" type="button" aria-label="Fechar" onClick={aoFechar}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

interface BotaoConfirmavelProps {
  children: ReactNode;
  aoConfirmar: () => void;
  aoArmar?: () => void;
  disabled?: boolean;
  className?: string;
}

export function BotaoConfirmavel({
  children,
  aoConfirmar,
  aoArmar,
  disabled,
  className = "btn",
}: BotaoConfirmavelProps) {
  const [armado, setArmado] = useState(false);

  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 5000);
    return () => clearTimeout(t);
  }, [armado]);

  return (
    <button
      type="button"
      className={className + (armado ? " danger" : "")}
      disabled={disabled}
      onClick={() => {
        if (!armado) {
          setArmado(true);
          aoArmar?.();
        } else {
          setArmado(false);
          aoConfirmar();
        }
      }}
    >
      {armado ? "Clique de novo para confirmar" : children}
    </button>
  );
}

export const Sh = ({
  eyebrow,
  titulo,
  children,
}: {
  eyebrow: string;
  titulo: string;
  children?: ReactNode;
}) => (
  <div className="sh">
    <div className="eyebrow">{eyebrow}</div>
    <h2>{titulo}</h2>
    {children && <p>{children}</p>}
  </div>
);
