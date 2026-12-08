import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { getWorkspaceAccessToken } from "../_shared/google-workspace.ts";

function envFingerprint(name: string) {
  const v = Deno.env.get(name);
  if (!v) return { name, present: false };
  return {
    name,
    present: true,
    length: v.length,
    head: v.slice(0, 4),
    tail: v.slice(-4),
    has_whitespace_edges: v !== v.trim(),
    has_newline: v.includes("\n") || v.includes("\r"),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body, null, 2), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const payload = (await req.json().catch(() => ({}))) as { meeting_id?: string; cycle_id?: string; mode?: string };
    if (payload.mode === "fingerprint") {
      return json({
        client_id: envFingerprint("GOOGLE_CLIENT_ID"),
        client_secret: envFingerprint("GOOGLE_CLIENT_SECRET"),
        workspace_refresh_token: envFingerprint("GOOGLE_WORKSPACE_REFRESH_TOKEN"),
      });
    }

    if (payload.mode === "whoami") {
      const accessToken = await getWorkspaceAccessToken();
      const calResp = await fetch(
        "https://www.googleapis.com/calendar/v3/calendars/primary",
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const calBody = await calResp.json().catch(() => ({}));
      const infoResp = await fetch(
        `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${accessToken}`,
      );
      const infoBody = await infoResp.json().catch(() => ({}));
      return json({
        calendar_http_status: calResp.status,
        organizer_account: (calBody as { id?: string }).id ?? null,
        calendar_timezone: (calBody as { timeZone?: string }).timeZone ?? null,
        scopes: (infoBody as { scope?: string }).scope ?? null,
        calendar_error: calResp.ok ? null : calBody,
      });
    }

    if (payload.mode === "trigger_perfil_ideal") {
      if (!payload.cycle_id) return json({ error: "cycle_id is required" }, 400);
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const resp = await fetch(`${supabaseUrl}/functions/v1/core-generate-perfil-ideal`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ cycle_id: payload.cycle_id }),
      });
      const text = await resp.text();
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { /* keep text */ }
      return json({ http_status: resp.status, body: body ?? text });
    }

    // trigger_derive_signals roda por cycle_id, não meeting_id — checa antes
    // da exigência de meeting_id que os outros modes precisam.
    if (payload.mode === "trigger_derive_signals") {
      const cycleId = (payload as { cycle_id?: string }).cycle_id;
      if (!cycleId) return json({ error: "cycle_id is required" }, 400);
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const resp = await fetch(`${supabaseUrl}/functions/v1/core-derive-signals`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ cycle_id: cycleId }),
      });
      const text = await resp.text();
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { /* keep text */ }
      return json({ http_status: resp.status, body: body ?? text });
    }

    const meeting_id = payload.meeting_id;
    if (!meeting_id) return json({ error: "meeting_id is required" }, 400);

    // Read-only deep probe: for a meeting_code, list every conference record
    // AND each record's transcripts + recordings state. Lets us confirm
    // whether Google actually generated a Meet transcript for a meeting held
    // in OUR space (vs the cron's records[length-1] picking the wrong record).
    if (payload.mode === "probe_full") {
      const admin = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      const { data: meeting } = await admin
        .schema("core")
        .from("meetings")
        .select("id, meeting_code")
        .eq("id", meeting_id)
        .maybeSingle();
      if (!meeting) return json({ error: "meeting not found" }, 404);
      if (!meeting.meeting_code) return json({ error: "no meeting_code" }, 200);

      const accessToken = await getWorkspaceAccessToken();
      const auth = { Authorization: `Bearer ${accessToken}` };
      const confResp = await fetch(
        `https://meet.googleapis.com/v2/conferenceRecords?filter=space.meeting_code="${meeting.meeting_code}"`,
        { headers: auth },
      );
      const confData = await confResp.json();
      const records = (confData.conferenceRecords ?? []) as Array<
        { name: string; startTime?: string; endTime?: string }
      >;
      const detailed = [];
      for (const rec of records) {
        const tResp = await fetch(
          `https://meet.googleapis.com/v2/${rec.name}/transcripts`,
          { headers: auth },
        );
        const tData = await tResp.json().catch(() => ({}));
        const rResp = await fetch(
          `https://meet.googleapis.com/v2/${rec.name}/recordings`,
          { headers: auth },
        );
        const rData = await rResp.json().catch(() => ({}));
        detailed.push({
          name: rec.name,
          startTime: rec.startTime,
          endTime: rec.endTime,
          duration_s: rec.startTime && rec.endTime
            ? Math.round(
              (new Date(rec.endTime).getTime() - new Date(rec.startTime).getTime()) / 1000,
            )
            : null,
          transcripts: (tData.transcripts ?? []).map((t: { name: string; state?: string }) => ({
            name: t.name,
            state: t.state,
          })),
          recordings: (rData.recordings ?? []).map((r: { state?: string }) => ({ state: r.state })),
        });
      }
      return json({
        meeting_code: meeting.meeting_code,
        record_count: records.length,
        cron_would_pick: records.length ? records[records.length - 1].name : null,
        records: detailed,
      });
    }

    if (payload.mode === "trigger_create_meeting") {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const resp = await fetch(`${supabaseUrl}/functions/v1/core-create-meeting`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ meeting_id }),
      });
      const text = await resp.text();
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { /* keep text */ }
      return json({ http_status: resp.status, body: body ?? text });
    }

    if (payload.mode === "trigger_extract") {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const resp = await fetch(`${supabaseUrl}/functions/v1/core-extract-interview`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ meeting_id }),
      });
      const text = await resp.text();
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { /* keep text */ }
      return json({ http_status: resp.status, body: body ?? text });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: meeting } = await admin
      .schema("core")
      .from("meetings")
      .select("id, meeting_code")
      .eq("id", meeting_id)
      .maybeSingle();
    if (!meeting) return json({ error: "meeting not found" }, 404);

    const accessToken = await getWorkspaceAccessToken();
    const filterUrl = `https://meet.googleapis.com/v2/conferenceRecords?filter=space.meeting_code="${meeting.meeting_code}"`;
    const resp = await fetch(filterUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const bodyText = await resp.text();
    let bodyJson: unknown = null;
    try { bodyJson = JSON.parse(bodyText); } catch { /* keep text */ }

    return json({
      meeting_code: meeting.meeting_code,
      http_status: resp.status,
      body: bodyJson ?? bodyText,
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
