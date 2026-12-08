import { Children, useMemo, type ReactNode } from "react";
import { GlossaryTerm } from "./GlossaryTerm";
import { useGlossarioContext, normalizeTermo } from "@/contexts/GlossarioContext";

interface GlossaryTextProps {
  /**
   * Texto puro a ser exibido. Aceita SOMENTE string — nunca JSX — para que o
   * auto-matcher jamais quebre a árvore React. Para casos com JSX, use
   * <GlossaryTerm> manualmente.
   */
  children: string;
  className?: string;
}

/**
 * Renderiza um texto e envolve automaticamente cada ocorrência de um termo
 * conhecido do glossário com <GlossaryTerm>. Marca todas as ocorrências.
 *
 * Evite usar dentro de tabelas/listas de altíssima densidade (centenas de
 * células repetindo o mesmo termo) — ali prefira marcação pontual.
 */
export function GlossaryText({ children, className }: GlossaryTextProps) {
  const { regex, lookup } = useGlossarioContext();

  const parts = useMemo<ReactNode[]>(() => {
    if (!regex || !children || typeof children !== "string") return [children];

    const out: ReactNode[] = [];
    let last = 0;
    let key = 0;
    // RegExp com flag /g é stateful; resetar antes de usar.
    const re = new RegExp(regex.source, regex.flags);
    let m: RegExpExecArray | null;

    while ((m = re.exec(children)) !== null) {
      const matched = m[1] ?? m[0];
      const start = m.index + m[0].indexOf(matched);
      const def = lookup.get(normalizeTermo(matched));

      // Sem definição (não deveria acontecer) → segue sem marcar; evita loop
      // infinito em match de largura zero.
      if (!def) {
        if (re.lastIndex === m.index) re.lastIndex++;
        continue;
      }

      if (start > last) out.push(children.slice(last, start));
      out.push(
        <GlossaryTerm
          key={`gt-${key++}-${start}`}
          termo={matched}
          definicao={def.definicao}
        />,
      );
      last = start + matched.length;
      if (re.lastIndex <= m.index) re.lastIndex = last;
    }

    if (last < children.length) out.push(children.slice(last));
    return out;
  }, [children, regex, lookup]);

  return <span className={className}>{parts}</span>;
}

/**
 * Variante "automática" para uso dentro dos componentes base do design system
 * (CardTitle, DialogDescription, etc.). Aceita children de qualquer tipo:
 * apenas filhos que são strings puras passam pelo glossário; JSX, números e
 * tudo mais é renderizado intocado. Fora de um GlossarioProvider (portais de
 * staff) não há regex no contexto e o conteúdo sai exatamente como entrou.
 *
 * Nunca usar dentro de elementos interativos (botões, triggers) — o marcador
 * do glossário é um <button> e não pode ser aninhado em outro.
 */
export function GlossaryAuto({ children }: { children?: ReactNode }) {
  const { regex } = useGlossarioContext();
  if (!regex) return <>{children}</>;
  return (
    <>
      {Children.map(children, (child) =>
        typeof child === "string" ? <GlossaryText>{child}</GlossaryText> : child,
      )}
    </>
  );
}
