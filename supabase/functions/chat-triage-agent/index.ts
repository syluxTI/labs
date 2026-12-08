import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "chat-triage-agent";
const log = createLogger(FN);

const SYSTEM_PROMPT = `You are a CS assistant for BRL Vanguard, a business consulting platform.

Given a client's chat message and recent conversation context, do TWO things:

1. SUGGEST A REPLY: Write a professional, helpful reply in Brazilian Portuguese (2-3 sentences) that the CS can send. Be warm but concise.

2. CLASSIFY the question:
   - TECHNICAL: requires consulting expertise (diagnostic methodology, financial/sales/marketing strategy, maturity interpretation, implementation guidance, pillar best practices)
   - OPERATIONAL: CS can handle alone (scheduling, document uploads, navigation, account issues, status updates)

If technical, identify the business pillar: pessoas, financeiro, vendas, processos, or marketing.

Respond JSON only:
{
  "suggested_reply": string,
  "is_technical": boolean,
  "pillar": string | null,
  "confidence": number (0-1),
  "recommend_consultant": boolean
}`;

interface TriageResult {
  suggested_reply: string;
  is_technical: boolean;
  pillar: string | null;
  confidence: number;
  recommend_consultant: boolean;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");

    if (!anthropicKey) {
      return new Response(
        JSON.stringify({ error: "ANTHROPIC_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // --- Auth: verify caller is staff ---
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Invalid authentication" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: roles } = await adminClient
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", user.id)
      .eq("product", "vanguard")
      .in("role", ["admin", "consultant", "cs"]);

    if (!roles || roles.length === 0) {
      return new Response(
        JSON.stringify({ error: "Insufficient permissions — staff role required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // --- Parse request ---
    const { message_id, company_id } = await req.json();
    if (!message_id || !company_id) {
      return new Response(
        JSON.stringify({ error: "message_id and company_id are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // --- Dedup: check if suggestion already exists for this message ---
    const { data: existing } = await adminClient
      .from("chat_ai_suggestions")
      .select("*")
      .eq("trigger_message_id", message_id)
      .maybeSingle();

    if (existing) {
      // Fetch consultant name if recommended
      let consultant_name: string | null = null;
      if (existing.recommended_consultant_id) {
        const { data: profile } = await adminClient
          .from("profiles")
          .select("full_name")
          .eq("id", existing.recommended_consultant_id)
          .single();
        consultant_name = profile?.full_name || null;
      }

      log.info("Returning cached suggestion", { message_id });
      return new Response(
        JSON.stringify({ ...existing, consultant_name }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // --- Fetch trigger message ---
    const { data: triggerMsg, error: msgError } = await adminClient
      .from("chat_messages")
      .select("*")
      .eq("id", message_id)
      .single();

    if (msgError || !triggerMsg) {
      return new Response(
        JSON.stringify({ error: "Message not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // --- Fetch last 10 messages for context ---
    const { data: recentMsgs } = await adminClient
      .from("chat_messages")
      .select("content, sender_type, created_at")
      .eq("company_id", company_id)
      .order("created_at", { ascending: false })
      .limit(10);

    const contextMessages = (recentMsgs || [])
      .reverse()
      .map((m: any) => `[${m.sender_type === "client" ? "Cliente" : "CS"}]: ${m.content || "(arquivo)"}`)
      .join("\n");

    // --- Fetch consultant assigned to this company (carteira) ---
    const { data: teamMember } = await adminClient
      .from("company_team_members")
      .select("user_id, role")
      .eq("company_id", company_id)
      .eq("role", "consultant")
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();

    const consultantId: string | null = teamMember?.user_id || null;
    let consultantName: string | null = null;

    if (consultantId) {
      const { data: profile } = await adminClient
        .from("profiles")
        .select("full_name")
        .eq("id", consultantId)
        .single();
      consultantName = profile?.full_name || null;
    }

    // --- Check if consultant is already in chat_participants ---
    let alreadyHasConsultant = false;
    if (consultantId) {
      const { data: participant } = await adminClient
        .from("chat_participants")
        .select("id")
        .eq("company_id", company_id)
        .eq("user_id", consultantId)
        .is("left_at", null)
        .maybeSingle();

      alreadyHasConsultant = !!participant;
    }

    // --- Call Anthropic API ---
    const userMessage = `Contexto da conversa recente:\n${contextMessages}\n\nMensagem do cliente para classificar:\n"${triggerMsg.content}"`;

    log.info("Calling Anthropic API", { message_id, company_id });

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 512,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!apiResponse.ok) {
      const errBody = await apiResponse.text();
      log.error("Anthropic API error", { status: apiResponse.status, body: errBody });
      throw new Error(`Anthropic API returned ${apiResponse.status}`);
    }

    const apiData = await apiResponse.json();
    const rawText = apiData.content?.[0]?.text || "{}";

    // Parse JSON from response (handle markdown code blocks)
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Could not parse JSON from API response");
    }

    const triage: TriageResult = JSON.parse(jsonMatch[0]);

    // If technical and consultant exists but not in chat, recommend adding
    const shouldRecommend =
      triage.is_technical &&
      !!consultantId &&
      !alreadyHasConsultant &&
      triage.confidence >= 0.7;

    // --- Store suggestion ---
    const { data: suggestion, error: insertError } = await adminClient
      .from("chat_ai_suggestions")
      .insert({
        company_id,
        trigger_message_id: message_id,
        is_technical: triage.is_technical,
        detected_pillar: triage.pillar,
        confidence: triage.confidence,
        suggested_reply: triage.suggested_reply,
        recommend_consultant: shouldRecommend,
        recommended_consultant_id: shouldRecommend ? consultantId : null,
      })
      .select()
      .single();

    if (insertError) {
      log.error("Failed to store suggestion", { error: insertError.message });
      throw insertError;
    }

    log.info("Suggestion created", {
      message_id,
      is_technical: triage.is_technical,
      pillar: triage.pillar,
      recommend_consultant: shouldRecommend,
    });

    return new Response(
      JSON.stringify({
        ...suggestion,
        consultant_name: shouldRecommend ? consultantName : null,
        already_has_consultant: alreadyHasConsultant,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("Unhandled error", { error: String(error) });
    captureError(error, { fn: FN });
    await flush();
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
