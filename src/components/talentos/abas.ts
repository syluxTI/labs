import type { AbaEmPilula } from "@/components/talentos/ds";

export const ABAS_DO_TALENTOS: AbaEmPilula[] = [
  { id: "visao-geral", rotulo: "Visão geral", to: "/talentos", fim: true },
  { id: "vagas", rotulo: "Vagas", to: "/talentos/vagas" },
  { id: "candidatos", rotulo: "Candidatos", to: "/talentos/candidatos" },
  { id: "garantia", rotulo: "Garantia", to: "/talentos/garantia" },
  { id: "consultoras", rotulo: "Consultoras", to: "/talentos/consultoras" },
  { id: "indicadores", rotulo: "Indicadores", to: "/talentos/indicadores" },
  { id: "roteiros", rotulo: "Roteiros", to: "/talentos/roteiros" },
  { id: "metodo", rotulo: "Método", to: "/talentos/metodo" },
  { id: "parametros", rotulo: "Parâmetros", to: "/talentos/parametros" },
];
