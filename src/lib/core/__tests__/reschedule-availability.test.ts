import { describe, it, expect } from "vitest";
import {
  availabilityHostForMeeting,
  HOST_REDISTRIBUTED_KINDS,
} from "../reschedule-availability";

const CS = "juliano-uuid";

describe("availabilityHostForMeeting", () => {
  it("entrevista de líder pergunta pela agenda do host, não pelo pool", () => {
    // O bug do PR #183: com null aqui a tela buscava o pool das consultoras
    // e escondia horário livre do CS porque uma consultora estava ocupada.
    expect(
      availabilityHostForMeeting({
        kind: "entrevista_lider",
        consultant_user_id: CS,
      }),
    ).toBe(CS);
  });

  it.each(["reuniao_quinzenal", "devolutiva", "consolidacao", "other"])(
    "%s também mantém o host — só o dono redistribui",
    (kind) => {
      expect(availabilityHostForMeeting({ kind, consultant_user_id: CS })).toBe(CS);
    },
  );

  it("entrevista do dono usa o pool, porque o host é redistribuído por carga", () => {
    expect(
      availabilityHostForMeeting({
        kind: "entrevista_dono",
        consultant_user_id: "luiza-uuid",
      }),
    ).toBeNull();
  });

  it("sem reunião carregada não há host — cai no pool (a tela segura a query)", () => {
    expect(availabilityHostForMeeting(null)).toBeNull();
    expect(availabilityHostForMeeting(undefined)).toBeNull();
  });

  it("reunião sem host definido não inventa um id", () => {
    expect(
      availabilityHostForMeeting({
        kind: "entrevista_lider",
        consultant_user_id: null,
      }),
    ).toBeNull();
  });

  it("entrevista_dono é o único kind que redistribui", () => {
    // Guarda contra alguém adicionar um kind aqui sem mexer no backend:
    // `core-reschedule-meeting` só chama pickNextCSForSlot pro dono.
    expect([...HOST_REDISTRIBUTED_KINDS]).toEqual(["entrevista_dono"]);
  });
});
