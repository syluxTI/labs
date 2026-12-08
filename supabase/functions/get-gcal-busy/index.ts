/**
 * get-gcal-busy — AUTHENTICATED (verify_jwt=false; bearer verificado in-function).
 *
 * Expõe pro frontend as "busy ranges" do Google Calendar pessoal de um
 * conjunto de usuários, pra que a agregação de disponibilidade do Vanguard
 * (`useAggregatedAvailability`) consiga esconder slots em que o consultor
 * está ocupado. O frontend não pode ler `staff_profiles.google_refresh_token`
 * (segredo server-side), então essa função fina embrulha `fetchGCalBusyMap`.
 *
 * Retorna só o par {start,end} de cada evento Busy — nunca título/descrição.
 * Eventos marcados como "Livre" (transparency=transparent) já são ignorados
 * por `fetchGCalBusyMap`.
 *
 * Autorização (pra não virar oráculo de free/busy sobre qualquer interno):
 *   - staff interno (`is_internal_staff`) → pode consultar qualquer user_id.
 *   - cliente → só user_ids que sejam `consultant` (mesmo conjunto que o
 *     frontend já enxerga via `shared.user_roles_v2`). Qualquer id fora
 *     disso → 403.
 *
 * Payload: { user_ids: string[], from_iso: string, to_iso: string }
 * Retorno: { busy: { [user_id]: Array<{ start: string; end: string }> } }
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchGCalBusyMap } from "../_shared/gcal-busy.ts";

interface BusyPayload {
  user_ids: string[];
  from_iso: string;
  to_iso: string;
}

// Limita o fan-out (uma chamada GCal por usuário). O Vanguard tem poucos
// consultores; 50 é folga suficiente sem virar um scan caro.
const MAX_USER_IDS = 50;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) {
      return jsonResponse({ error: "Invalid token" }, 401);
    }
    const callerId = userRes.user.id;

    const payload = (await req.json().catch(() => ({}))) as Partial<BusyPayload>;
    const { user_ids, from_iso, to_iso } = payload;
    if (!Array.isArray(user_ids) || user_ids.length === 0) {
      return jsonResponse({ error: "user_ids (array não-vazio) é obrigatório." }, 400);
    }
    if (!from_iso || !to_iso) {
      return jsonResponse({ error: "from_iso e to_iso são obrigatórios." }, 400);
    }
    const requestedIds = Array.from(new Set(user_ids.filter((id) => typeof id === "string")));
    if (requestedIds.length > MAX_USER_IDS) {
      return jsonResponse({ error: `Máximo de ${MAX_USER_IDS} user_ids por chamada.` }, 400);
    }

    // Autorização: staff vê qualquer um; cliente só consultores.
    const { data: isStaff } = await admin.rpc("is_internal_staff", { _user_id: callerId });
    if (isStaff !== true) {
      const { data: consultantRoles } = await admin
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", "consultant")
        .in("user_id", requestedIds);
      const allowed = new Set((consultantRoles ?? []).map((r) => r.user_id as string));
      const disallowed = requestedIds.filter((id) => !allowed.has(id));
      if (disallowed.length > 0) {
        return jsonResponse(
          { error: "Você só pode consultar a disponibilidade de consultores." },
          403,
        );
      }
    }

    const busyMap = await fetchGCalBusyMap(admin, requestedIds, from_iso, to_iso);
    return jsonResponse({ busy: Object.fromEntries(busyMap) });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
