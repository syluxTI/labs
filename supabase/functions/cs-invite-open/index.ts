import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// cs-invite-open: endpoint público (GET) pra onde o botão do email de convite
// aponta. Marca opened_at na primeira vez que o cliente clica (rastreio de
// abertura) e redireciona pra aba de cadastro do /login.
//
// Não cria conta nem libera nada — o cliente se registra normalmente em
// /login?signup=1. Caveat: scanners corporativos de email às vezes pré-carregam
// links, podendo marcar opened_at antes do clique humano de fato.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUBLIC_APP_URL = (
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br"
).replace(/\/$/, "");

function redirect(path: string): Response {
  return new Response(null, {
    status: 302,
    headers: { Location: `${PUBLIC_APP_URL}${path}` },
  });
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token");
    if (!token) return redirect("/login");

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: invite } = await admin
      .from("client_invites")
      .select("id, opened_at")
      .eq("token", token)
      .maybeSingle();

    if (!invite) return redirect("/login");

    // Preserva o primeiro clique — só marca se ainda estava pendente.
    if (!invite.opened_at) {
      await admin
        .from("client_invites")
        .update({ opened_at: new Date().toISOString() })
        .eq("id", invite.id);
    }

    return redirect("/login?signup=1");
  } catch (err) {
    console.error("cs-invite-open exception", err);
    return redirect("/login?signup=1");
  }
});
