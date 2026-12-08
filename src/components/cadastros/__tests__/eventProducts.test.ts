import { describe, expect, it } from "vitest";
import {
  ACCESS_WITHOUT_EVENT,
  NO_ACCESS,
  initialSelection,
  selectionChanges,
  type EventProductsMember,
} from "../eventProducts";

const member = (over: Partial<EventProductsMember> = {}): EventProductsMember => ({
  user_id: "u1",
  email: "cliente@teste.com",
  events: { atlas: null, salus: null, maestro: null },
  access: { atlas: false, salus: false, maestro: false },
  maestro_pago: false,
  ...over,
});

describe("initialSelection", () => {
  it("usa o evento inscrito quando há inscrição", () => {
    const m = member({
      events: { atlas: "ev-a", salus: null, maestro: null },
      access: { atlas: true, salus: false, maestro: false },
    });
    expect(initialSelection(m)).toEqual({ atlas: "ev-a", salus: NO_ACCESS, maestro: NO_ACCESS });
  });

  it("marca acesso sem evento quando tem o produto mas não a inscrição", () => {
    const m = member({ access: { atlas: false, salus: true, maestro: false } });
    expect(initialSelection(m).salus).toBe(ACCESS_WITHOUT_EVENT);
  });
});

describe("selectionChanges", () => {
  const initial = { atlas: "ev-a", salus: ACCESS_WITHOUT_EVENT, maestro: NO_ACCESS };

  it("não gera mudança quando nada foi alterado", () => {
    expect(selectionChanges(initial, { ...initial })).toEqual([]);
  });

  it("move de evento, remove e libera — em ordem fixa de produto", () => {
    expect(
      selectionChanges(initial, { atlas: NO_ACCESS, salus: "ev-s", maestro: "ev-m" }),
    ).toEqual([
      { product: "atlas", eventId: null },
      { product: "salus", eventId: "ev-s" },
      { product: "maestro", eventId: "ev-m" },
    ]);
  });

  it("nunca envia o estado 'acesso sem evento' como escolha", () => {
    expect(
      selectionChanges(
        { atlas: NO_ACCESS, salus: NO_ACCESS, maestro: NO_ACCESS },
        { atlas: ACCESS_WITHOUT_EVENT, salus: NO_ACCESS, maestro: NO_ACCESS },
      ),
    ).toEqual([]);
  });
});
