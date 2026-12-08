import { describe, expect, it } from "vitest";
import {
  ATTENDANCE_PROMPT_DELAY_MINUTES,
  TRANSCRIPT_LATE_THRESHOLD_HOURS,
  attendanceUiState,
  meetingEndDate,
  type MeetingAttendanceInput,
} from "../meeting-attendance";

const base: MeetingAttendanceInput = {
  kind: "entrevista_dono",
  status: "scheduled",
  session_date: "2026-07-15",
  end_time: "10:00:00",
  transcript_status: null,
  attendance_answer: null,
};

// Fim da reunião: 2026-07-15T10:00 local.
const end = meetingEndDate(base);
const minutesAfterEnd = (min: number) => new Date(end.getTime() + min * 60_000);
const hoursAfterEnd = (h: number) => minutesAfterEnd(h * 60);

describe("attendanceUiState — pergunta 'ask'", () => {
  it("não pergunta antes do prazo pós-fim", () => {
    expect(
      attendanceUiState(base, minutesAfterEnd(ATTENDANCE_PROMPT_DELAY_MINUTES - 1)),
    ).toBeNull();
  });

  it("pergunta exatamente no prazo e depois dele", () => {
    expect(
      attendanceUiState(base, minutesAfterEnd(ATTENDANCE_PROMPT_DELAY_MINUTES)),
    ).toBe("ask");
    expect(attendanceUiState(base, hoursAfterEnd(5))).toBe("ask");
  });

  it("pergunta para entrevista de líder também", () => {
    expect(
      attendanceUiState({ ...base, kind: "entrevista_lider" }, hoursAfterEnd(2)),
    ).toBe("ask");
  });

  it("não pergunta para kinds que não são entrevista", () => {
    for (const kind of ["reuniao_quinzenal", "devolutiva", "consolidacao", "other"]) {
      expect(attendanceUiState({ ...base, kind }, hoursAfterEnd(2))).toBeNull();
    }
  });

  it("não pergunta se a transcrição já chegou", () => {
    expect(
      attendanceUiState({ ...base, transcript_status: "ready" }, hoursAfterEnd(2)),
    ).toBeNull();
  });

  it("pergunta com transcript_status null/processing/not_available/failed", () => {
    for (const transcript_status of [null, "processing", "not_available", "failed"]) {
      expect(
        attendanceUiState({ ...base, transcript_status }, hoursAfterEnd(2)),
      ).toBe("ask");
    }
  });

  it("não pergunta para reunião cancelada ou concluída", () => {
    expect(attendanceUiState({ ...base, status: "cancelled" }, hoursAfterEnd(2))).toBeNull();
    expect(attendanceUiState({ ...base, status: "completed" }, hoursAfterEnd(2))).toBeNull();
  });

  it("pergunta também quando status é confirmed", () => {
    expect(attendanceUiState({ ...base, status: "confirmed" }, hoursAfterEnd(2))).toBe("ask");
  });

  it("funciona na virada do dia (end_time tardio + now no dia seguinte)", () => {
    const late = { ...base, end_time: "23:30:00" };
    const lateEnd = meetingEndDate(late);
    expect(
      attendanceUiState(late, new Date(lateEnd.getTime() + 61 * 60_000)),
    ).toBe("ask");
  });
});

describe("attendanceUiState — compareceu", () => {
  const attended = { ...base, attendance_answer: "attended" };

  it("aguardando transcrição antes de 24h do fim", () => {
    expect(attendanceUiState(attended, hoursAfterEnd(2))).toBe("awaiting_transcript");
    expect(
      attendanceUiState(attended, hoursAfterEnd(TRANSCRIPT_LATE_THRESHOLD_HOURS - 1)),
    ).toBe("awaiting_transcript");
  });

  it("transcrição atrasada a partir de 24h do fim", () => {
    expect(
      attendanceUiState(attended, hoursAfterEnd(TRANSCRIPT_LATE_THRESHOLD_HOURS)),
    ).toBe("transcript_late");
    expect(attendanceUiState(attended, hoursAfterEnd(72))).toBe("transcript_late");
  });

  it("badge some quando a transcrição chega", () => {
    expect(
      attendanceUiState({ ...attended, transcript_status: "ready" }, hoursAfterEnd(48)),
    ).toBeNull();
  });
});

describe("attendanceUiState — não compareceu", () => {
  it("no_show pela resposta, independente de tempo", () => {
    const m = { ...base, attendance_answer: "no_show", status: "no_show" };
    expect(attendanceUiState(m, minutesAfterEnd(-120))).toBe("no_show");
    expect(attendanceUiState(m, hoursAfterEnd(100))).toBe("no_show");
  });

  it("no_show só pelo status (dados mexidos à mão) ainda destaca", () => {
    expect(attendanceUiState({ ...base, status: "no_show" }, hoursAfterEnd(0))).toBe(
      "no_show",
    );
  });

  it("no_show ganha mesmo com transcrição ready (inconsistência)", () => {
    expect(
      attendanceUiState(
        { ...base, attendance_answer: "no_show", transcript_status: "ready" },
        hoursAfterEnd(2),
      ),
    ).toBe("no_show");
  });
});
