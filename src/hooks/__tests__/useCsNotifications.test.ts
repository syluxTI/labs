import { describe, it, expect } from "vitest";
import { mapJourneyStatus } from "@/hooks/useCsNotifications";

describe("mapJourneyStatus", () => {
  it("mapeia devolutiva liberada", () => {
    expect(mapJourneyStatus("devolutiva_completed")?.type).toBe("devolutiva_aprovada");
    expect(mapJourneyStatus("action_plan_kr1_doing")?.type).toBe("devolutiva_aprovada");
  });

  it("mapeia Insight 360 concluído", () => {
    expect(mapJourneyStatus("responding_devolutiva")?.type).toBe("insight360");
  });

  it("mapeia reunião marcada (devolutiva, KR e final)", () => {
    expect(mapJourneyStatus("devolutiva_scheduled")?.type).toBe("reuniao_marcada");
    expect(mapJourneyStatus("meeting_kr3_scheduled")?.type).toBe("reuniao_marcada");
    expect(mapJourneyStatus("final_meeting_scheduled")?.type).toBe("reuniao_marcada");
  });

  it("mapeia risco de churn", () => {
    expect(mapJourneyStatus("churn_risk")?.type).toBe("risco_churn");
  });

  it("mapeia janela de KR vencida (precisa agendar)", () => {
    expect(mapJourneyStatus("meeting_kr2_pending_schedule")?.type).toBe("kr_agendar");
    expect(mapJourneyStatus("final_meeting_pending_schedule")?.type).toBe("kr_agendar");
  });

  it("ignora status não-acionáveis e KRs que não são o 1º", () => {
    expect(mapJourneyStatus("action_plan_kr2_doing")).toBeNull();
    expect(mapJourneyStatus("onboarding")).toBeNull();
    expect(mapJourneyStatus(undefined)).toBeNull();
    expect(mapJourneyStatus("qualquer_coisa")).toBeNull();
  });
});
