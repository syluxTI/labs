import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { sendMatch } from "../_shared/match-send.ts";

// match-notify v9 — WhatsApp via uazapi (whatsapp_instances). Mantém:
//   - email via Resend
//   - CTA mailto: no email (dono → interessado)
//   - audit em match.interests.notify_email_status / notify_whatsapp_status
//   - {{wa_me_link}} disponível no template WhatsApp (CTA pro dono falar com sender)
// v9 (PWA /m):
//   - empresa remetente = `from_company_id` do corpo (empresa ativa na tela),
//     validada contra shared.users_companies; sem ele, cai na empresa mais
//     antiga do usuário (comportamento anterior);
//   - exige acesso ao Match (shared.has_product_access) de quem envia;
//   - destino precisa ter perfil publicado — exceto quando é a resposta a um
//     match que o destino já enviou;
//   - push para os usuários da empresa que recebeu (PWA).
// O match em si e os avisos ficam em _shared/match-send.ts (também usado pelo
// botão "Match" do aviso pelo WhatsApp, em match-whatsapp-webhook). O
// WhatsApp sai pela instância escolhida em Match › Configurações › WhatsApp.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
    ).auth.getUser(token);

    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const body = await req.json();
    const { to_company_id, listing_id, from_company_id } = body as {
      to_company_id?: string;
      listing_id?: string | null;
      from_company_id?: string | null;
    };

    if (!to_company_id) {
      return json({ error: "to_company_id is required" }, 400);
    }

    const { data: hasAccess } = await supabase
      .schema("shared")
      .rpc("has_product_access", { _user_id: user.id, _product: "match" });
    if (hasAccess !== true) {
      return json({ error: "Sua empresa não tem acesso ao BRL Match." }, 403);
    }

    let fromCompanyId: string;
    if (from_company_id) {
      const { data: membership } = await supabase
        .schema("shared")
        .from("users_companies")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("company_id", from_company_id)
        .maybeSingle();
      if (!membership) {
        return json({ error: "Você não faz parte desta empresa." }, 403);
      }
      fromCompanyId = from_company_id;
    } else {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id, full_name")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError || !profile?.company_id) {
        return json({ error: "User has no associated company" }, 403);
      }
      fromCompanyId = profile.company_id as string;
    }

    const result = await sendMatch(supabase, {
      fromCompanyId,
      toCompanyId: to_company_id,
      fromUserId: user.id,
      listingId: listing_id ?? null,
    });
    return json(result.body, result.status);
  } catch (err) {
    console.error("match-notify exception", err);
    return json({ error: (err as Error).message }, 500);
  }
});
