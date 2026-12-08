import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  alertButtonId,
  jidDigits,
  parseAlertButtonId,
  parseUazapiEvent,
  sameWhatsApp,
  secretEquals,
  typedAlertAction,
} from "./match-whatsapp.ts";

const ALERT = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b";

Deno.test("id do botão vai e volta com a ação e o aviso", () => {
  for (const action of ["match", "recomendar", "ignorar"] as const) {
    assertEquals(parseAlertButtonId(alertButtonId(action, ALERT)), { action, alertId: ALERT });
  }
  assertEquals(alertButtonId("match", ALERT), `brlmatch:m:${ALERT}`);
});

Deno.test("ids de outros sistemas ou malformados são ignorados", () => {
  assertEquals(parseAlertButtonId(`dw:abc:n1:0:1`), null);
  assertEquals(parseAlertButtonId(`brlmatch:x:${ALERT}`), null);
  assertEquals(parseAlertButtonId(`brlmatch:m:nao-e-uuid`), null);
  assertEquals(parseAlertButtonId(null), null);
});

Deno.test("resposta digitada: só as palavras dos botões", () => {
  assertEquals(typedAlertAction("Match"), "match");
  assertEquals(typedAlertAction(" *dar match* "), "match");
  assertEquals(typedAlertAction("RECOMENDAR!"), "recomendar");
  assertEquals(typedAlertAction("Ignorar."), "ignorar");
  assertEquals(typedAlertAction("quero match com vocês"), null);
  assertEquals(typedAlertAction("1"), null);
});

Deno.test("evento de clique da uazapi: número, id do botão e texto", () => {
  const jid = "556190000001@s.whatsapp.net";
  const msg = parseUazapiEvent({
    EventType: "messages",
    token: "t",
    message: { messageid: "M1", chatid: jid, sender_pn: jid, fromMe: false, isGroup: false, text: "Match", buttonOrListid: alertButtonId("match", ALERT) },
    chat: { wa_chatid: jid },
  });
  assertEquals(msg, { id: "M1", from: "556190000001", selectedId: `brlmatch:m:${ALERT}`, text: "Match", fromMe: false, isGroup: false });
  assertEquals(parseUazapiEvent({ EventType: "connection", data: {} }), null);
  assertEquals(parseUazapiEvent({ EventType: "messages_update", message: { id: "x" } }), null);
});

Deno.test("clique de lista no formato de conteúdo também é lido", () => {
  const msg = parseUazapiEvent({
    EventType: "messages",
    message: { id: "M2", chatid: "5561988887777@s.whatsapp.net", content: JSON.stringify({ selectedButtonId: "brlmatch:i:" + ALERT }) },
  });
  assertEquals(msg?.selectedId, `brlmatch:i:${ALERT}`);
});

Deno.test("JID de grupo ou LID não vira telefone", () => {
  assertEquals(jidDigits("120363401000159441@g.us"), null);
  assertEquals(jidDigits("123456789@lid"), null);
  assertEquals(jidDigits("5561900000001:12@s.whatsapp.net"), "5561900000001");
});

Deno.test("mesmo WhatsApp com ou sem o nono dígito", () => {
  assertEquals(sameWhatsApp("5561900000001", "+55 (61) 90000-0001"), true);
  assertEquals(sameWhatsApp("556100000001", "+5561900000001"), true);
  assertEquals(sameWhatsApp("5599911112222", "+5561900000001"), false);
  assertEquals(sameWhatsApp(null, "+5561900000001"), false);
});

Deno.test("segredo: igual só quando idêntico", () => {
  assertEquals(secretEquals("abc", "abc"), true);
  assertEquals(secretEquals("abc", "abd"), false);
  assertEquals(secretEquals("", ""), false);
  assertEquals(secretEquals(undefined, "abc"), false);
});
