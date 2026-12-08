import { describe, expect, it } from "vitest";
import { extrairTemposDoPlayer } from "../PandaVideoPlayer";

/**
 * As mensagens abaixo foram CAPTURADAS do player do Panda em 18/08/2026,
 * carregando o embed de uma aula de verdade e escutando `postMessage`. Não são
 * inventadas: o bug que este teste tranca era exatamente uma leitura que
 * supunha um formato que o player nunca emitiu — `currentTime` e `duration`
 * lado a lado na raiz da mensagem.
 */
const PROGRESSO = {
  message: "panda_progress",
  video: "7877b2b5-5fb8-4f77-89f3-87aa7d8f977c",
  currentTime: 12.5,
  isMutedIndicator: false,
  isPreviousProgressLoaded: true,
};

const ALL_DATA = {
  message: "panda_allData",
  video: "7877b2b5-5fb8-4f77-89f3-87aa7d8f977c",
  playerData: { paused: false, currentTime: 12.5, duration: 72.705966, fullscreen: false },
};

/** O primeiro `panda_allData` chega antes dos metadados, com duração zero. */
const ALL_DATA_SEM_METADADOS = {
  message: "panda_allData",
  video: "7877b2b5-5fb8-4f77-89f3-87aa7d8f977c",
  playerData: { paused: true, currentTime: 0, duration: 0 },
};

describe("extrairTemposDoPlayer", () => {
  it("lê o tempo de `panda_progress`, que não traz duração", () => {
    expect(extrairTemposDoPlayer(PROGRESSO)).toEqual({ current: 12.5, duration: null });
  });

  it("lê os dois tempos de `panda_allData`, aninhados em playerData", () => {
    expect(extrairTemposDoPlayer(ALL_DATA)).toEqual({ current: 12.5, duration: 72.705966 });
  });

  it("descarta duração zero: ela chega antes dos metadados e não serve de divisor", () => {
    expect(extrairTemposDoPlayer(ALL_DATA_SEM_METADADOS)).toEqual({ current: 0, duration: null });
  });

  it("ignora mensagem sem tempo algum", () => {
    expect(extrairTemposDoPlayer({ type: "PANDA_READY" })).toBeNull();
    expect(extrairTemposDoPlayer("panda_play")).toBeNull();
    expect(extrairTemposDoPlayer(null)).toBeNull();
  });

  it("não confunde o nome do evento com um objeto de tempos", () => {
    // `message` é string no Panda; a leitura antiga tentava `d.message.currentTime`.
    expect(extrairTemposDoPlayer({ message: "panda_play" })).toBeNull();
  });

  it("aceita o formato aninhado em `detail`, usado por outros players", () => {
    expect(extrairTemposDoPlayer({ detail: { currentTime: 3, duration: 10 } })).toEqual({
      current: 3,
      duration: 10,
    });
  });
});
