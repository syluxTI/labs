import { useRef, type KeyboardEvent } from "react";
import { Moon, Sun } from "lucide-react";
import { useTemaDoCliente } from "@/hooks/core/useTemaDoCliente";
import type { TemaDoCliente } from "@/lib/core/tema-do-cliente";
import { cn } from "@/lib/utils";

const OPCOES: Array<{ id: TemaDoCliente; rotulo: string; icone: typeof Sun }> = [
  { id: "claro", rotulo: "Claro", icone: Sun },
  { id: "escuro", rotulo: "Escuro", icone: Moon },
];

/**
 * Claro | Escuro, lado a lado — a escolha fica visível sem abrir menu.
 * É um radiogroup: Tab entra na opção marcada e as setas trocam de tema.
 */
export function SeletorDeTema({ className }: { className?: string }) {
  const controle = useTemaDoCliente();
  const botoes = useRef<Partial<Record<TemaDoCliente, HTMLButtonElement | null>>>({});
  if (!controle) return null;
  const { tema, setTema } = controle;

  function aoTeclar(e: KeyboardEvent<HTMLButtonElement>) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const outro: TemaDoCliente = tema === "claro" ? "escuro" : "claro";
    setTema(outro);
    botoes.current[outro]?.focus();
  }

  return (
    <div className={cn("space-y-2", className)}>
      <p id="core-tema-rotulo" className="px-1 text-xs font-medium text-sidebar-foreground">
        Aparência
      </p>
      <div
        role="radiogroup"
        aria-labelledby="core-tema-rotulo"
        className="grid grid-cols-2 gap-1 rounded-xl bg-sidebar-accent p-1"
      >
        {OPCOES.map(({ id, rotulo, icone: Icone }) => {
          const ativo = tema === id;
          return (
            <button
              key={id}
              ref={(el) => {
                botoes.current[id] = el;
              }}
              type="button"
              role="radio"
              aria-checked={ativo}
              tabIndex={ativo ? 0 : -1}
              onClick={() => setTema(id)}
              onKeyDown={aoTeclar}
              className={cn(
                "flex h-8 items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                ativo
                  ? "bg-card text-foreground shadow-core-sm"
                  : "text-sidebar-foreground hover:text-foreground",
              )}
            >
              <Icone className="h-3.5 w-3.5" aria-hidden />
              {rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}
