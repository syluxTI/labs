// onboarding-track
//
// Pixel de rastreio do e-mail de onboarding (fase 4): o e-mail com o magic
// link embute <img src=".../onboarding-track?l=<link_id>">; quando o cliente
// abre o e-mail, o client de e-mail busca a imagem e este endpoint enfileira
// a notificação `email_visualizado` para o time (fila
// automations.onboarding_notifications, enviada pelo cron da
// clicksign-extract-contract).
//
// `l` é o UUID da linha de onboarding_form_links — NÃO é o token secreto do
// magic link (que nunca aparece em URLs de imagem). Conhecer o UUID não dá
// acesso a nada: o pior que um UUID chutado faz é uma notificação falsa de
// "visualizou" (dedupe de 1 por link limita o ruído).
//
// SEMPRE responde o GIF 1x1 com 200, válido ou não — um pixel que retorna
// erro vira ícone quebrado no e-mail e vaza para fora quais UUIDs existem.
// Precisa de `[functions.onboarding-track] verify_jwt = false` no config.toml:
// o client de e-mail não manda JWT.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createLogger } from "../_shared/logger.ts";

const log = createLogger("onboarding-track");

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GIF 1x1 transparente.
const PIXEL = Uint8Array.from(
  atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"),
  (c) => c.charCodeAt(0),
);

function pixelResponse(): Response {
  return new Response(PIXEL, {
    status: 200,
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") {
    return pixelResponse();
  }

  const linkId = new URL(req.url).searchParams.get("l");
  if (!linkId || !UUID_RE.test(linkId)) {
    return pixelResponse();
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: inserted, error } = await admin.rpc(
    "enqueue_onboarding_notification",
    { p_event_type: "email_visualizado", p_link_id: linkId },
  );
  if (error) {
    log.warn("enqueue email_visualizado failed", {
      link_id: linkId,
      error: error.message.slice(0, 200),
    });
  } else if (inserted) {
    log.info("email visualizado", { link_id: linkId });
  }

  return pixelResponse();
});
