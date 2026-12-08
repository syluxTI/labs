import { Suspense, lazy } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import type { SparklineProps } from "./SparklineChart";

// O Sparkline era um dos dois caminhos pelos quais o `recharts` (110 KB gzip)
// entrava no grafo estático do entry — o outro é o ClientGrowthChart.
// KpiCard → Sparkline → recharts, e o KpiCard é renderizado pelo HubPage, que o
// App.tsx importa de forma eager. Com o wrapper lazy o chunk do recharts sai
// do `modulepreload` da primeira visita e só é buscado quando um KPI com
// série aparece na tela.
const SparklineChart = lazy(() =>
  import("./SparklineChart").then((m) => ({ default: m.SparklineChart })),
);

export function Sparkline(props: SparklineProps) {
  return (
    <Suspense
      fallback={
        <Skeleton
          className="w-full rounded"
          style={{ height: props.height ?? 40 }}
          aria-label="Carregando gráfico"
        />
      }
    >
      <SparklineChart {...props} />
    </Suspense>
  );
}
