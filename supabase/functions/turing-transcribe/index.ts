// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v48, atualizada em 2026-04-15, verify_jwt = true) e nunca esteve no
// repo. O código veio do download de produção, que devolve o JS já sem tipos
// e com a formatação do bundler; só foram recolocadas anotações de tipo e os
// `!` das variáveis de ambiente, para o `deno check` passar. A lógica é a de
// produção, sem mudança.
//
// OPENAI_API_KEY não existe nos segredos de produção, então hoje a função
// responde 500 a toda chamada que passa do gateway. A checagem dessa chave vem
// ANTES da autenticação: num host sem a checagem de JWT do gateway, chamada
// sem token também recebe esse 500 (e não 401).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
const FN = "turing-transcribe";
const log = createLogger(FN);
Deno.serve(async (req)=>{
  if (req.method === "OPTIONS") return new Response(null, {
    headers: corsHeaders
  });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) {
      return new Response(JSON.stringify({
        error: "OPENAI_API_KEY not configured"
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({
        error: "Missing authorization header"
      }), {
        status: 401,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const admin = createClient(supabaseUrl!, serviceRoleKey!);
    const userClient = createClient(supabaseUrl!, anonKey!, {
      global: {
        headers: {
          Authorization: authHeader
        }
      }
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({
        error: "Invalid authentication"
      }), {
        status: 401,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const { audio_path, participant_id } = await req.json();
    if (!audio_path || !participant_id) {
      return new Response(JSON.stringify({
        error: "audio_path and participant_id required"
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const { data: participant } = await admin.from("turing_participants").select("id, client_user_id, routed_human_user_id").eq("id", participant_id).single();
    if (!participant) {
      return new Response(JSON.stringify({
        error: "Participant not found"
      }), {
        status: 404,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", user.id).limit(1).maybeSingle();
    const isStaff = roleRow && [
      "admin",
      "director",
      "consultant",
      "cs",
      "manager"
    ].includes(roleRow.role);
    if (participant.client_user_id !== user.id && participant.routed_human_user_id !== user.id && !isStaff) {
      return new Response(JSON.stringify({
        error: "Forbidden"
      }), {
        status: 403,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const { data: blob, error: dlErr } = await admin.storage.from("turing-audio").download(audio_path);
    if (dlErr || !blob) {
      log.error("Download failed", {
        error: dlErr?.message,
        path: audio_path
      });
      return new Response(JSON.stringify({
        error: "Audio not found",
        detail: dlErr?.message
      }), {
        status: 404,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const form = new FormData();
    const ext = audio_path.split(".").pop() || "webm";
    form.append("file", blob, `audio.${ext}`);
    form.append("model", "whisper-1");
    form.append("language", "pt");
    form.append("response_format", "text");
    const whisperRes = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`
      },
      body: form
    });
    if (!whisperRes.ok) {
      const errText = await whisperRes.text();
      log.error("Whisper error", {
        status: whisperRes.status,
        body: errText
      });
      return new Response(JSON.stringify({
        error: "Transcription failed",
        detail: errText
      }), {
        status: 502,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json"
        }
      });
    }
    const transcript = (await whisperRes.text()).trim();
    log.info("Transcription complete", {
      participant_id,
      chars: transcript.length
    });
    return new Response(JSON.stringify({
      transcript
    }), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json"
      }
    });
  } catch (error) {
    log.error("Unhandled error", {
      error: String(error)
    });
    captureError(error, {
      fn: FN
    });
    await flush();
    return new Response(JSON.stringify({
      error: "Internal server error"
    }), {
      status: 500,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json"
      }
    });
  }
});
