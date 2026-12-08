import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { maestroClient } from "@/integrations/supabase/maestro-client";

interface MonthPoint {
  month: string; // "Jan", "Fev", ...
  vanguard: number;
  maestro: number;
}

const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function monthLabel(d: Date): string {
  return MONTHS_PT[d.getMonth()];
}

function endOfMonth(year: number, month: number): Date {
  return new Date(year, month + 1, 0, 23, 59, 59, 999);
}

export function ClientGrowthChart() {
  const { data: companies, isLoading: loadingComp } = useQuery({
    queryKey: ["hub-growth-companies"],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("id, created_at, is_active");
      return data || [];
    },
  });

  const { data: maestro, isLoading: loadingMaestro } = useQuery({
    queryKey: ["hub-growth-maestro"],
    queryFn: async () => {
      const { data } = await maestroClient
        .from("paid_subscriptions")
        .select("user_id, granted_at");
      return data || [];
    },
  });

  const isLoading = loadingComp || loadingMaestro;

  const chartData = useMemo<MonthPoint[]>(() => {
    const now = new Date();
    const points: MonthPoint[] = [];
    for (let i = 5; i >= 0; i--) {
      const ref = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const eom = endOfMonth(ref.getFullYear(), ref.getMonth());
      const eomIso = eom.toISOString();
      const vanguardCount = (companies || []).filter(
        (c) =>
          (c.is_active === null || c.is_active === true) &&
          (c.created_at as string | null) &&
          (c.created_at as string) <= eomIso,
      ).length;
      const maestroCount = (maestro || []).filter(
        (m) => (m.granted_at as string | null) && (m.granted_at as string) <= eomIso,
      ).length;
      points.push({ month: monthLabel(ref), vanguard: vanguardCount, maestro: maestroCount });
    }
    return points;
  }, [companies, maestro]);

  if (isLoading) {
    return <Skeleton className="h-[200px] w-full bg-[#242424]" />;
  }

  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#2E2E2E" vertical={false} />
        <XAxis
          dataKey="month"
          stroke="#888"
          tick={{ fontSize: 11, fill: "#AAA" }}
          tickLine={false}
          axisLine={{ stroke: "#2E2E2E" }}
        />
        <YAxis
          stroke="#888"
          tick={{ fontSize: 11, fill: "#AAA" }}
          tickLine={false}
          axisLine={false}
          width={40}
        />
        <Tooltip
          contentStyle={{
            background: "#1C1C1C",
            border: "1px solid #2E2E2E",
            borderRadius: 6,
            fontSize: 12,
            color: "#E0E0E0",
          }}
          labelStyle={{ color: "#FFD633", fontWeight: 600 }}
        />
        <Line
          type="monotone"
          dataKey="vanguard"
          stroke="#C0392B"
          strokeWidth={2}
          name="Vanguard (clientes)"
          dot={{ r: 3, fill: "#C0392B" }}
          activeDot={{ r: 5 }}
        />
        <Line
          type="monotone"
          dataKey="maestro"
          stroke="#E63534"
          strokeWidth={2}
          name="Maestro (assinaturas)"
          dot={{ r: 3, fill: "#E63534" }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
