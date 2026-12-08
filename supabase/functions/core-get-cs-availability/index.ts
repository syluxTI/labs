/**
 * core-get-cs-availability
 *
 * Retorna slots disponíveis pra booking da entrevista do dono (pool) e pro
 * reagendamento interno (agenda de um host específico).
 *
 * Modos:
 *   - HOST (host_user_id fornecido, só staff): agenda de UMA pessoa —
 *     `compute_host_availability` + GCal dela. É o modo certo pra reagendar
 *     qualquer reunião cujo host NÃO é redistribuído (entrevista de líder,
 *     quinzenal, devolutiva…), porque o slot ofertado tem que ser da agenda
 *     de quem vai conduzir a reunião. Tem precedência sobre os outros modos.
 *   - STRICT (engagement_id fornecido): fan-out pelas consultoras ativas do
 *     pool (core.cs_pool + is_active_core) com filtro GCal, mais o filtro
 *     pelo consultor do ciclo (se ocupado no GCal, o slot some). O host em
 *     si só é escolhido no booking, por rodízio (pickNextCSForSlot).
 *   - POOL (sem engagement_id, só staff): mesmo fan-out, sem ciclo/consultor
 *     vinculado. Usado pra browse global por admin/staff.
 *
 * Antecedência mínima (24h, `booking-rules.ts`): aplicada a todos nos modos
 * HOST/POOL (reagendamento) e no STRICT da entrevista; no STRICT da
 * devolutiva só o cliente tem o corte.
 *
 * Authorization: caller precisa ser `is_internal_staff()` OU o dono do
 * engagement. Sem engagement_id, só staff. `host_user_id` é staff-only —
 * expõe a agenda de outra pessoa.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchHostSlots, fetchPoolSlots } from "../_shared/cs-pool.ts";
import { resolveActiveCycleConsultantIdByEngagement } from "../_shared/cycle-consultant.ts";
import { isSlotWithinLeadTime } from "../_shared/booking-rules.ts";

interface AvailabilityPayload {
  engagement_id?: string;
  /**
   * Staff-only. Quando setado, devolve a agenda DESSE host em vez do pool.
   * Usado pelo reagendamento das reuniões que mantêm o host original.
   */
  host_user_id?: string;
  /** Optional override; defaults to 21 days from today. */
  days?: number;
  /**
   * Qual roster consultar no modo STRICT: `"entrevista"` (padrão) usa o pool
   * de CS; `"devolutiva"` usa a lista do Diagnóstico
   * (`core.diagnostico_pool`). Nos dois casos é disponibilidade agregada de
   * um time, não a agenda de uma pessoa — por isso segue acessível ao dono
   * do engagement, ao contrário de `host_user_id`.
   */
  purpose?: "entrevista" | "devolutiva";
}

/** Remove os slots que começam a menos de 24h de agora. */
function withoutLeadTimeSlots<T extends { available_date: string; start_time: string }>(
  slots: T[],
): T[] {
  const nowMs = Date.now();
  return slots.filter(
    (s) => !isSlotWithinLeadTime(s.available_date, s.start_time, nowMs),
  );
}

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

    const payload = (await req.json().catch(() => ({}))) as AvailabilityPayload;
    const days = Math.min(Math.max(payload.days ?? 21, 1), 60);

    const { data: isStaff } = await admin.rpc("is_internal_staff", { _user_id: callerId });
    if (isStaff !== true) {
      // Ver a agenda de outra pessoa é privilégio de staff.
      if (payload.host_user_id) {
        return jsonResponse({ error: "Acesso negado." }, 403);
      }
      // Non-staff callers must scope to an engagement they own.
      if (!payload.engagement_id) {
        return jsonResponse({ error: "engagement_id é obrigatório." }, 400);
      }
      const { data: eng } = await admin
        .schema("core")
        .from("engagements")
        .select("owner_user_id")
        .eq("id", payload.engagement_id)
        .maybeSingle();
      if (!eng || eng.owner_user_id !== callerId) {
        return jsonResponse({ error: "Acesso negado." }, 403);
      }
    }

    const from = new Date();
    const until = new Date();
    until.setDate(until.getDate() + days);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    if (payload.host_user_id) {
      // Modo HOST — agenda de uma pessoa só. Precedência sobre STRICT/POOL:
      // quando o chamador já sabe quem vai conduzir a reunião, o pool de
      // entrevista do dono é a agenda errada.
      //
      // Sem filtro pelo consultor do ciclo de propósito: na entrevista de
      // líder o host é o CS e o consultor NÃO é convidado no Google
      // (ver core-create-meeting), então a ocupação dele não pode apagar
      // slot do CS — era exatamente o bug que este modo corrige.
      const slots = await fetchHostSlots(
        admin,
        payload.host_user_id,
        fmt(from),
        fmt(until),
      );
      // Modo usado pelo reagendamento: data mínima now() + 24h, staff incluso.
      return jsonResponse({ slots: withoutLeadTimeSlots(slots) });
    }

    if (payload.engagement_id) {
      // Modo STRICT — fan-out pelo pool de consultoras. O consultor do ciclo
      // ativo do engagement também filtra: se ele está ocupado no GCal, o
      // slot some.
      const cycleConsultantId = await resolveActiveCycleConsultantIdByEngagement(
        admin,
        payload.engagement_id,
      );
      // Devolutiva consulta a lista do DIAGNÓSTICO; entrevista consulta o
      // pool de CS. São times distintos, não um recorte do outro.
      const slots = await fetchPoolSlots(admin, fmt(from), fmt(until), {
        applyGCalFilter: true,
        cycleConsultantId,
        pool: payload.purpose === "devolutiva"
          ? "compute_diagnostico_pool_availability"
          : "compute_cs_pool_availability",
      });
      // Entrevista do dono: ≥24h de antecedência para todos (staff incluso).
      // Devolutiva: só o cliente tem o corte; staff browsando em nome dele vê
      // tudo. As edges de booking re-validam.
      const visible = payload.purpose !== "devolutiva" || isStaff !== true
        ? withoutLeadTimeSlots(slots)
        : slots;
      return jsonResponse({ slots: visible });
    }

    // Modo POOL (staff sem engagement) — browse global, sem ciclo/consultor
    // vinculado, então não há `cycleConsultantId` pra filtrar. Mantém o
    // fan-out por todos os CS + filtro GCal de cada host.
    const slots = await fetchPoolSlots(admin, fmt(from), fmt(until), {
      applyGCalFilter: true,
    });
    // Consumido pelo reagendamento da entrevista do dono (pool): mesma regra
    // de ≥24h do modo HOST.
    return jsonResponse({ slots: withoutLeadTimeSlots(slots) });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
