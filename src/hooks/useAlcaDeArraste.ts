import { useEffect, useState, type DragEvent } from "react";

/**
 * Card arrastável (drag & drop nativo) com o texto selecionável. Com o card
 * inteiro `draggable`, clicar e arrastar sobre o texto puxava o card em vez de
 * selecionar — não dava para copiar a descrição da tarefa. Agora o card só
 * vira `draggable` enquanto o ponteiro está pressionado na alça (o ícone de
 * pegar); no resto, o texto seleciona normalmente.
 */
export function useAlcaDeArraste(ativo: boolean) {
  const [armado, setArmado] = useState(false);

  // Soltar o botão sem arrastar desarma (depois de um arraste, o dragend desarma).
  useEffect(() => {
    if (!armado) return;
    const desarmar = () => setArmado(false);
    window.addEventListener("pointerup", desarmar);
    return () => window.removeEventListener("pointerup", desarmar);
  }, [armado]);

  return {
    /** Vai no `draggable` do card. */
    draggable: ativo && armado,
    /** Props da alça. */
    alcaProps: {
      onPointerDown: () => {
        if (ativo) setArmado(true);
      },
    },
    /** Vai no `onDragEnd` do card. */
    desarmar: () => setArmado(false),
  };
}

/**
 * O arraste é do próprio card? Arrastar um TEXTO selecionado também dispara
 * `dragstart`, que sobe até o card — sem este filtro, soltar o texto em outra
 * coluna moveria a tarefa.
 */
export function arrasteDoCard(e: DragEvent<HTMLElement>): boolean {
  return e.target === e.currentTarget;
}
