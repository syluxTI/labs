import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  PALCO_PADRAO,
  alternarFoco,
  emFoco,
  gravarPalco,
  lerPalco,
  type Palco,
} from "@/lib/academia/palco";

/**
 * Quem está com as laterais na tela — e o botão que recolhe as duas.
 *
 * POR QUE CONTEXTO: as duas laterais moram em componentes diferentes. A
 * navegação do produto é do shell (`AcademiaLayout`); o índice do curso é da
 * trilha (`AcademiaTrilha`). O botão de foco, que fica no vídeo, precisa mexer
 * nas duas — e a aula precisa SABER que as duas estão recolhidas para entrar em
 * teatro. Passar isso por props atravessaria layout → página → painel da aula,
 * três níveis, para um estado que nenhum deles é dono.
 *
 * A lógica em si — o que é foco, o que é teatro, o que vai para o storage —
 * está em `lib/academia/palco.ts`, com teste. Aqui fica só a ligação com o
 * React.
 */

interface PalcoContexto extends Palco {
  /** Recolhe ou devolve a navegação do produto. */
  alternarNav: () => void;
  mostrarNav: () => void;
  /** Recolhe ou devolve o índice do curso. */
  definirIndice: (valor: boolean) => void;
  /** As duas recolhidas. */
  foco: boolean;
  /** Recolhe as duas — ou devolve as duas, se já estiver em foco. */
  alternarFoco: () => void;
}

const Contexto = createContext<PalcoContexto | null>(null);

/**
 * Fora do provider o palco é a tela completa, e os controles não fazem nada.
 *
 * Lançar erro aqui transformaria uma preferência de tela em dependência dura:
 * montar a trilha num teste, ou a sidebar num Storybook, quebraria por causa de
 * um botão de esconder. É a mesma escolha que `useTransicaoAcademia` faz.
 */
export function usePalcoAcademia(): PalcoContexto {
  return (
    useContext(Contexto) ?? {
      ...PALCO_PADRAO,
      foco: false,
      alternarNav: () => {},
      mostrarNav: () => {},
      definirIndice: () => {},
      alternarFoco: () => {},
    }
  );
}

export function PalcoAcademiaProvider({ children }: { children: ReactNode }) {
  // Lê do storage na PRIMEIRA renderização, e não num efeito: lido depois, a
  // tela pintaria uma vez com as laterais abertas e as recolheria em seguida —
  // um salto visível justamente para quem escolheu não vê-las.
  const [palco, setPalco] = useState<Palco>(() => {
    if (typeof window === "undefined") return PALCO_PADRAO;
    try {
      return lerPalco((chave) => window.localStorage.getItem(chave));
    } catch {
      // Storage bloqueado (navegação privada, política de terceiros) não pode
      // derrubar a Academia inteira.
      return PALCO_PADRAO;
    }
  });

  useEffect(() => {
    try {
      gravarPalco(palco, (chave, valor) => window.localStorage.setItem(chave, valor));
    } catch {
      /* preferência de tela não vale um erro na tela */
    }
  }, [palco]);

  const alternarNav = useCallback(
    () => setPalco((p) => ({ ...p, navVisivel: !p.navVisivel })),
    [],
  );
  const mostrarNav = useCallback(() => setPalco((p) => ({ ...p, navVisivel: true })), []);
  const definirIndice = useCallback(
    (valor: boolean) => setPalco((p) => ({ ...p, indiceAberto: valor })),
    [],
  );
  const trocarFoco = useCallback(() => setPalco(alternarFoco), []);

  return (
    <Contexto.Provider
      value={{
        ...palco,
        foco: emFoco(palco),
        alternarNav,
        mostrarNav,
        definirIndice,
        alternarFoco: trocarFoco,
      }}
    >
      {children}
    </Contexto.Provider>
  );
}
