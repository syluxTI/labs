import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { matchUsersOfCompanies, pushToUsers } from "../_shared/match-push.ts";

// match-dm-notify — push "nova mensagem" do BRL Match (PWA /m).
//
// Chamado pelo app de quem ENVIOU, logo depois de gravar a mensagem em
// match.dm_messages. Confere que quem chama participa da conversa (por uma das
// empresas dela) e avisa os usuários da OUTRA empresa que têm acesso ao Match
// e não desligaram o push de mensagens. Melhor esforço: falhar aqui nunca
// desfaz a mensagem.
//
// Body: { thread_id: string }

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function preview(body: string | null, type: string | null): string {
  const text = (body ?? "").trim();
  if (text) return text.length > 120 ? `${text.slice(0, 117)}…` : text;
  if ((type ?? "").startsWith("audio/")) return "🎙️ Mensagem de áudio";
  if ((type ?? "").startsWith("image/")) return "📷 Foto";
  return "Nova mensagem";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    if (!token) return json({ error: "Missing authorization" }, 401);

    const {
      data: { user },
      error: authError,
    } = await createClient(SUPABASE_URL, SUPABASE_ANON_KEY).auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    const { thread_id } = (await req.json()) as { thread_id?: string };
    if (!thread_id) return json({ error: "thread_id is required" }, 400);

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const match = admin.schema("match");

    const { data: thread } = await match
      .from("dm_threads")
      .select("id, company_a_id, company_b_id")
      .eq("id", thread_id)
      .maybeSingle();
    if (!thread) return json({ error: "Conversa não encontrada" }, 404);

    const { data: memberships } = await admin
      .schema("shared")
      .from("users_companies")
      .select("company_id")
      .eq("user_id", user.id)
      .in("company_id", [thread.company_a_id, thread.company_b_id]);
    const mine = (memberships ?? []).map((m: { company_id: string }) => m.company_id);
    if (mine.length === 0) return json({ error: "forbidden" }, 403);

    // Última mensagem desta pessoa na conversa — é a que acabou de ser enviada.
    const { data: last } = await match
      .from("dm_messages")
      .select("sender_company_id, body, attachment_type")
      .eq("thread_id", thread_id)
      .eq("sender_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!last) return json({ error: "Mensagem não encontrada" }, 404);

    const senderCompanyId = last.sender_company_id as string;
    const partnerCompanyId =
      senderCompanyId === thread.company_a_id ? thread.company_b_id : thread.company_a_id;

    const { data: senderProfile } = await match
      .from("profiles")
      .select("display_name")
      .eq("company_id", senderCompanyId)
      .maybeSingle();
    const { data: senderCompany } = await admin
      .schema("shared")
      .from("companies")
      .select("name, trading_name")
      .eq("id", senderCompanyId)
      .maybeSingle();
    const senderLabel =
      senderProfile?.display_name ||
      senderCompany?.trading_name ||
      senderCompany?.name ||
      "Nova mensagem";

    const recipients = await matchUsersOfCompanies(admin, [partnerCompanyId], user.id);
    const push = await pushToUsers(admin, recipients, "messages", {
      title: senderLabel,
      body: preview(last.body, last.attachment_type),
      url: `/m/conversas/${thread_id}`,
      tag: `dm-${thread_id}`,
    });

    return json({ success: true, push });
  } catch (err) {
    console.error("match-dm-notify exception", err);
    return json({ error: (err as Error).message }, 500);
  }
});
