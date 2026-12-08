/**
 * BRL-348 — badge de não-lidas na aba do navegador.
 *
 * Prefixa o `document.title` com `(N)` enquanto houver mensagens não lidas e
 * restaura o título original quando zera. Não existia util de título/favicon
 * no projeto; este é o mínimo pra sinalizar "tem mensagem nova" na aba.
 */
import { useEffect, useRef } from "react";

export function useUnreadTabBadge(count: number) {
  // Guarda o título "base" (sem prefixo) pra restaurar corretamente mesmo se
  // a contagem mudar várias vezes.
  const baseTitleRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const current = document.title;
    // Deriva o título base removendo um eventual prefixo "(N) " já aplicado.
    const stripped = current.replace(/^\(\d+\)\s*/, "");
    if (baseTitleRef.current === null || stripped !== "") {
      baseTitleRef.current = stripped || baseTitleRef.current || current;
    }
    const base = baseTitleRef.current ?? current;

    document.title = count > 0 ? `(${count}) ${base}` : base;

    return () => {
      // Ao desmontar, restaura o título base.
      if (baseTitleRef.current) document.title = baseTitleRef.current;
    };
  }, [count]);
}
