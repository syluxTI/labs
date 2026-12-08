/**
 * Montagem determinística do Relatório de Evolução (Execução Guiada · Controle).
 *
 * Tudo que é NÚMERO no `RelatorioEvolucaoReport` sai daqui, do banco, nunca
 * da IA (mesmo desenho do generate-core-relatorio-final): a tabela de KPIs
 * por pilar (ficha + última medição + tendência), os contadores de ação do
 * Plano de 16 Semanas e o período coberto. A IA escreve só a prosa.
 *
 * Espelhos comentados dos contratos do front:
 * - `RelatorioEvolucaoReport` em src/types/core/ai-reports.ts (kpis são
 *   STRINGS, contadores são numbers; o PDF renderiza tudo sem fallback).
 * - Derivação de atraso do CoreDashboardOverview: semana corrente derivada
 *   de cycle.started_at, atrasada = semana anterior sem done/cancelled.
 * - Match medição↔KPI do RelatorioEvolucaoPage: pilar + nome lower/trim.
 */

export const PLANO_WEEKS = 16;

export interface MedicaoKpi {
  pilar: string;
  kpi_name: string;
  value: number;
  target_value: number | null;
  unit: string | null;
  measured_at: string;
}

export interface FichaKpi {
  name?: string;
  baseline?: string;
  target?: string;
  unit?: string;
}

export interface AcaoPlano {
  pilar: string | null;
  week_number: number;
  status: string;
}

export interface KpiLinha {
  nome: string;
  baseline: string;
  valor_atual: string;
  alvo: string;
  tendencia: "positiva" | "estavel" | "negativa";
}

const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();

function formatarValor(v: number, unit: string | null | undefined): string {
  const n = Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  return unit ? `${n} ${unit}` : n;
}

/**
 * Tendência da série de medições de UM kpi, na direção da meta: melhorar é
 * se APROXIMAR do alvo (cobre KPIs de subir e de descer). Sem alvo ou com
 * menos de 2 medições, "estavel" (não dá pra afirmar direção).
 */
export function tendenciaDaSerie(
  medicoes: Array<Pick<MedicaoKpi, "value" | "target_value" | "measured_at">>,
): KpiLinha["tendencia"] {
  if (medicoes.length < 2) return "estavel";
  const ordenadas = [...medicoes].sort((a, b) =>
    a.measured_at.localeCompare(b.measured_at),
  );
  const prev = ordenadas[ordenadas.length - 2];
  const last = ordenadas[ordenadas.length - 1];
  const alvo = last.target_value ?? prev.target_value;
  if (alvo == null) return "estavel";
  const distPrev = Math.abs(prev.value - alvo);
  const distLast = Math.abs(last.value - alvo);
  if (distLast < distPrev) return "positiva";
  if (distLast > distPrev) return "negativa";
  return "estavel";
}

/**
 * Linhas de KPI de um pilar: a ficha (artifact `kpis`) dá nome/baseline/alvo;
 * a última medição de `kpi_measurements` dá o valor atual (match por nome
 * lower/trim, o contrato existente do RelatorioEvolucaoPage). Ficha vazia e
 * sem medição, sem linha.
 */
export function montarKpisDoPilar(
  fichas: FichaKpi[],
  medicoes: MedicaoKpi[],
  pilar: string,
): KpiLinha[] {
  const doPilar = medicoes.filter((m) => m.pilar === pilar);
  return fichas
    .filter((f) => norm(f.name).length > 0)
    .map((f) => {
      const serie = doPilar.filter((m) => norm(m.kpi_name) === norm(f.name));
      const ultima = serie.length
        ? [...serie].sort((a, b) => a.measured_at.localeCompare(b.measured_at))[
            serie.length - 1
          ]
        : null;
      return {
        nome: String(f.name),
        baseline: f.baseline ? String(f.baseline) : "sem baseline",
        valor_atual: ultima
          ? formatarValor(ultima.value, ultima.unit ?? f.unit)
          : "sem medição",
        alvo: f.target ? String(f.target) : "sem meta",
        tendencia: tendenciaDaSerie(serie),
      };
    });
}

/** Semana corrente do ciclo (1..16), derivada de started_at — mesmo cálculo do dashboard. */
export function semanaDoCiclo(startedAt: string | null, hoje: Date): number {
  if (!startedAt) return 1;
  const inicio = new Date(startedAt);
  const semanas = Math.floor(
    (hoje.getTime() - inicio.getTime()) / (7 * 24 * 60 * 60 * 1000),
  );
  return Math.min(Math.max(semanas + 1, 1), PLANO_WEEKS);
}

/**
 * Contadores de ação do pilar para o relatório. Canceladas ficam fora do
 * denominador; atrasada = semana já passada sem conclusão (derivado, não é
 * status do banco).
 */
export function contarAcoes(
  acoes: AcaoPlano[],
  pilar: string,
  semanaAtual: number,
): { concluidas: number; pendentes: number; atrasadas: number } {
  const doPilar = acoes.filter(
    (a) => a.pilar === pilar && a.status !== "cancelled",
  );
  const concluidas = doPilar.filter((a) => a.status === "done").length;
  const atrasadas = doPilar.filter(
    (a) => a.status !== "done" && a.week_number < semanaAtual,
  ).length;
  const pendentes = doPilar.length - concluidas - atrasadas;
  return { concluidas, pendentes, atrasadas };
}

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/** "Setembro/2026" */
export function mesReferencia(hoje: Date): string {
  return `${MESES[hoje.getMonth()]}/${hoje.getFullYear()}`;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Período coberto: do relatório anterior (generated_at) até hoje; sem
 * anterior, do 1º dia do mês corrente até hoje.
 */
export function periodoDoRelatorio(
  anteriorGeneratedAt: string | null,
  hoje: Date,
): { inicio: string; fim: string } {
  const inicio = anteriorGeneratedAt
    ? new Date(anteriorGeneratedAt)
    : new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  return { inicio: iso(inicio), fim: iso(hoje) };
}
