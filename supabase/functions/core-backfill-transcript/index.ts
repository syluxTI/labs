// Publicada em produção sem estar no repo até a migração para o Railway; o
// código veio do download de produção (lógica igual, tipos recolocados).
//
// Correção de segurança: a versão de produção aceitava QUALQUER usuário logado
// (inclusive cliente) e com isso qualquer um sobrescrevia a transcrição de
// qualquer core.meetings. Agora o usuário logado precisa ser da equipe
// (is_internal_staff), como o comentário abaixo sempre disse.

/**
 * core-backfill-transcript
 *
 * One-off / on-demand backfill: reads meeting-transcript Google Docs (the
 * Meet "Anotações do Gemini" docs, which contain the verbatim transcript)
 * from a Workspace Drive that the `ti@` token can access, and writes their
 * text into existing `core.meetings` rows.
 *
 * Needed for interviews recorded OUTSIDE the platform's auto-pull path — i.e.
 * the transcript was saved as a Drive Doc (Gemini notes) instead of a Meet API
 * "Transcript" artifact, so `core-fetch-meeting-artifacts` returns
 * not_available. We read the Doc text directly and store it.
 *
 * Body:
 *   { items: [ { meeting_id: string, doc_ids: string[] } ] }
 *   - doc_ids: one or more Drive Doc ids; if several (e.g. an interview that
 *     was recorded in two sessions) they are concatenated in order.
 *
 * Auth: service-role key, CORE_POLL_CRON_SECRET, or the JWT of a staff user
 * (is_internal_staff); any other logged-in user gets 401.
 * The Drive read uses the shared Workspace token (getWorkspaceAccessToken);
 * the target Drive folder must be shared with that account.
 */ import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";
const FN = "core-backfill-transcript";
const log = createLogger(FN);
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json"
    }
  });
}
/** Export a Google Doc as plain text via the Drive API. */ async function exportDocText(docId: string, accessToken: string): Promise<string> {
  const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${docId}/export?mimeType=text/plain`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });
  if (!resp.ok) {
    throw new Error(`Drive export failed for ${docId}: ${resp.status} ${(await resp.text()).slice(0, 300)}`);
  }
  return await resp.text();
}
Deno.serve(async (req)=>{
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: corsHeaders
    });
  }
  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const cronSecret = Deno.env.get("CORE_POLL_CRON_SECRET");
    let authorized = !!token && (token === serviceRoleKey || !!cronSecret && token === cronSecret);
    // Also allow an authenticated user (staff triggering the backfill).
    if (!authorized && authHeader) {
      const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: {
          headers: {
            Authorization: authHeader
          }
        }
      });
      const { data: { user } } = await userClient.auth.getUser();
      if (user) {
        const adminCheck = createClient(Deno.env.get("SUPABASE_URL")!, serviceRoleKey!);
        const { data: ehStaff } = await adminCheck.rpc("is_internal_staff", { _user_id: user.id });
        authorized = ehStaff === true;
      }
    }
    if (!authorized) return json({
      error: "Unauthorized"
    }, 401);
    const body = await req.json().catch(()=>({}));
    const items = body.items;
    if (!Array.isArray(items) || items.length === 0) {
      return json({
        error: "Body must include a non-empty `items` array."
      }, 400);
    }
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceRoleKey!);
    const accessToken = await getWorkspaceAccessToken();
    const results: Array<Record<string, unknown>> = [];
    for (const item of items){
      try {
        if (!item.meeting_id || !Array.isArray(item.doc_ids) || item.doc_ids.length === 0) {
          throw new Error("each item needs meeting_id and a non-empty doc_ids[]");
        }
        const parts: string[] = [];
        for (const docId of item.doc_ids){
          parts.push(await exportDocText(docId, accessToken));
        }
        const transcript = parts.join("\n\n----- (gravação seguinte) -----\n\n").trim();
        if (!transcript) throw new Error("exported transcript is empty");
        // Don't overwrite a cancelled meeting; everything else is fair game.
        const { data, error } = await admin.schema("core").from("meetings").update({
          transcript,
          transcript_status: "ready",
          transcript_pulled_at: new Date().toISOString(),
          extraction_status: "pending"
        }).eq("id", item.meeting_id).neq("status", "cancelled").select("id");
        if (error) throw new Error(error.message);
        if (!data || data.length === 0) {
          throw new Error("meeting not found or is cancelled");
        }
        results.push({
          meeting_id: item.meeting_id,
          ok: true,
          transcript_len: transcript.length
        });
        log.info("backfilled", {
          meetingId: item.meeting_id,
          len: transcript.length
        });
      } catch (e) {
        results.push({
          meeting_id: item.meeting_id,
          ok: false,
          error: String(e)
        });
        log.error("backfill_item_failed", {
          meetingId: item.meeting_id,
          error: String(e)
        });
      }
    }
    return json({
      success: true,
      processed: results.length,
      results
    });
  } catch (e) {
    log.error("unhandled", {
      error: String(e)
    });
    return json({
      error: String(e)
    }, 500);
  }
});
