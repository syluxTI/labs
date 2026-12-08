import { useMemo } from "react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCompanySessions } from "./useConsulting";
import { buildCronogram, type CronogramMeeting } from "@/lib/cronogram";

export function useCronogramMeetings() {
  const { company } = useAuthContext();
  const { data: sessions, isLoading } = useCompanySessions();

  const meetings = useMemo<CronogramMeeting[]>(() => {
    const journeyStatus = (company as any)?.journey_status ?? "";
    return buildCronogram(sessions ?? [], journeyStatus);
  }, [sessions, company]);

  const completedCount = meetings.filter((m) => m.status === "concluido").length;

  return { meetings, isLoading, completedCount };
}
