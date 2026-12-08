import type { Estado, LancamentoCloser, LancamentoSdr } from "./engine";

const SDR: [string, string, number, number, number, number, number][] = [
  ["03", "Ana", 8, 74, 3, 3, 1],
  ["03", "Bruno", 10, 73, 3, 3, 0],
  ["04", "Ana", 7, 71, 2, 1, 0],
  ["04", "Bruno", 7, 72, 4, 3, 1],
  ["05", "Ana", 10, 73, 2, 2, 0],
  ["05", "Bruno", 9, 71, 2, 2, 0],
  ["06", "Ana", 7, 79, 3, 3, 0],
  ["06", "Bruno", 10, 79, 4, 4, 1],
  ["09", "Ana", 10, 90, 2, 1, 1],
  ["09", "Bruno", 11, 72, 4, 4, 0],
  ["10", "Ana", 9, 87, 3, 2, 0],
  ["10", "Bruno", 9, 81, 3, 3, 0],
  ["11", "Ana", 11, 77, 2, 1, 0],
  ["11", "Bruno", 8, 84, 3, 3, 1],
  ["12", "Ana", 9, 75, 3, 3, 0],
  ["12", "Bruno", 9, 71, 4, 4, 0],
  ["13", "Ana", 10, 80, 3, 2, 0],
  ["13", "Bruno", 10, 84, 2, 2, 0],
  ["16", "Ana", 9, 72, 2, 1, 0],
  ["16", "Bruno", 11, 84, 3, 2, 0],
  ["17", "Ana", 8, 70, 3, 2, 1],
  ["17", "Bruno", 6, 85, 2, 2, 0],
  ["18", "Ana", 7, 77, 3, 2, 0],
  ["18", "Bruno", 9, 72, 2, 1, 0],
  ["19", "Ana", 8, 74, 3, 2, 0],
  ["19", "Bruno", 8, 82, 2, 2, 1],
  ["23", "Ana", 7, 77, 4, 4, 1],
  ["23", "Bruno", 12, 88, 2, 1, 1],
];

const CLOSER: [string, string, number, number, number][] = [
  ["03", "Carla", 2, 1, 4500],
  ["03", "Diego", 3, 0, 0],
  ["04", "Carla", 3, 0, 0],
  ["04", "Diego", 3, 1, 3500],
  ["05", "Carla", 3, 0, 0],
  ["05", "Diego", 2, 1, 4000],
  ["06", "Carla", 3, 1, 4500],
  ["06", "Diego", 2, 1, 4000],
  ["09", "Carla", 2, 0, 0],
  ["09", "Diego", 2, 0, 0],
  ["10", "Carla", 2, 0, 0],
  ["10", "Diego", 3, 1, 3500],
  ["11", "Carla", 3, 0, 0],
  ["11", "Diego", 3, 1, 3500],
  ["12", "Carla", 2, 1, 4500],
  ["12", "Diego", 3, 1, 4000],
  ["13", "Carla", 2, 1, 4500],
  ["13", "Diego", 2, 0, 0],
  ["16", "Carla", 3, 0, 0],
  ["16", "Diego", 3, 1, 4000],
  ["17", "Carla", 3, 0, 0],
  ["17", "Diego", 2, 0, 0],
  ["18", "Carla", 2, 0, 0],
  ["18", "Diego", 2, 1, 4500],
  ["19", "Carla", 2, 0, 0],
  ["19", "Diego", 3, 1, 4500],
  ["23", "Carla", 3, 0, 0],
  ["23", "Diego", 3, 1, 3500],
];

const MES = "2026-11";

export function estadoDeExemplo(): Estado {
  const sdr: LancamentoSdr[] = SDR.map(
    ([dia, nome, leads, ligacoes, agendadas, comparecidas, vendas], i) => ({
      id: `s${i}`,
      data: `${MES}-${dia}`,
      sdr: nome,
      leads,
      ligacoes,
      agendadas,
      comparecidas,
      vendas,
    }),
  );

  const closer: LancamentoCloser[] = CLOSER.map(
    ([dia, nome, reunioes, vendas, faturamento], i) => ({
      id: `c${i}`,
      data: `${MES}-${dia}`,
      closer: nome,
      reunioes,
      vendas,
      faturamento,
    }),
  );

  return {
    cfg: {
      mes: MES,
      metaFaturamento: 100000,
      feriados: [`${MES}-02`, `${MES}-15`, `${MES}-20`],
      corte: `${MES}-23`,
      sdrs: [
        { id: "sdr1", nome: "Ana", meta: 30 },
        { id: "sdr2", nome: "Bruno", meta: 30 },
      ],
      closers: [
        { id: "cl1", nome: "Carla", meta: 50000 },
        { id: "cl2", nome: "Diego", meta: 50000 },
      ],
    },
    sdr,
    closer,
  };
}

export function estadoVazio(mes: string): Estado {
  return {
    cfg: {
      mes,
      metaFaturamento: 0,
      feriados: [],
      corte: `${mes}-01`,
      sdrs: [],
      closers: [],
    },
    sdr: [],
    closer: [],
  };
}
