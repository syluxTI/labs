/**
 * delete-user
 *
 * Exclusão definitiva de contas. Dois escopos, escolhidos pelo chamador:
 *
 *  - `scope: "client"` (default) — cliente/evento: remove papéis, onboarding,
 *    vínculos, notas/tarefas que criou, perfil e o usuário do auth; se a
 *    empresa ficar sem ninguém, apaga a empresa órfã.
 *  - `scope: "staff"` — membro da equipe interna (Hub › Usuários › Equipe):
 *    chama `public.offboard_staff_user` com quem herda (`successorId`), que
 *    barra o que impede a saída (último admin, reuniões futuras não
 *    transferidas, matrícula na Academia, dono(a) de engajamento CORE,
 *    responsabilidades sem herdeiro), passa para quem herda o que é da
 *    empresa — carteiras, reuniões do Vanguard, chat, CORE, Academia, tarefas
 *    abertas — e apaga o que é pessoal (gestor(a) da consultoria, pools,
 *    especialidades, bloqueios de agenda, cronograma de CS, Match), papéis e
 *    vínculos. Depois apaga o usuário do auth (perfil e o resto em cascata).
 *
 * Os escopos não se cruzam: um membro da equipe no escopo "client" (e
 * vice-versa) volta como erro, para a lixeira da aba errada não apagar a
 * pessoa errada. Ninguém exclui a própria conta.
 *
 * Payload: { userIds: string[] (1-50), scope?: "client" | "staff", successorId?: string }
 * Auth: admin.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "delete-user";
const log = createLogger(FN);

type Scope = "client" | "staff";

interface Resultado {
  id: string;
  success: boolean;
  error?: string;
  /** Só no escopo staff: o que passou para quem herda e o que saiu (ver offboard_staff_user). */
  resumo?: Record<string, number | boolean | string>;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Mensagem legível para a UI a partir de um erro do Postgres/PostgREST. */
function mensagemDeErro(err: { code?: string; message?: string; details?: string } | null): string {
  if (!err) return "Erro desconhecido";
  // RAISE EXCEPTION da função: a mensagem já é para gente.
  if (err.code === "P0001" && err.message) return err.message;
  if (err.code === "23503") {
    return `Ainda há registros ligados a esta conta (${err.details ?? err.message ?? "FK"}). Avise o TI.`;
  }
  return err.message || "Erro desconhecido";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Não autorizado" }, 401);

    // Use anon client with user's auth header for proper token validation
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    let callerId: string | null = null;
    try {
      const { data: claimsData, error: claimsError } = await supabaseAuth.auth.getClaims(token);
      if (!claimsError && claimsData?.claims?.sub) {
        callerId = claimsData.claims.sub as string;
      }
    } catch (_e) { /* ignore claim parsing errors */ }

    if (!callerId) {
      const { data: { user: caller }, error: authError } = await supabaseAuth.auth.getUser(token);
      if (authError || !caller) {
        log.error("auth_failed", { error: String(authError) });
        return json({ error: "Token inválido" }, 401);
      }
      callerId = caller.id;
    }

    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", { _user_id: callerId, _role: "admin" });
    if (!isAdmin) return json({ error: "Acesso negado" }, 403);

    const body = await req.json().catch(() => ({}));
    const userIds = body?.userIds;
    const scope: Scope = body?.scope === "staff" ? "staff" : "client";
    const successorId: string | null = typeof body?.successorId === "string" ? body.successorId : null;

    // Input validation
    if (!Array.isArray(userIds) || userIds.length === 0 || userIds.length > 50) {
      return json({ error: "Lista de usuários inválida (1-50)" }, 400);
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    for (const id of userIds) {
      if (typeof id !== "string" || !uuidRegex.test(id)) {
        return json({ error: "ID de usuário inválido na lista" }, 400);
      }
    }
    if (successorId && !uuidRegex.test(successorId)) {
      return json({ error: "Quem herda: ID inválido" }, 400);
    }

    const results: Resultado[] = [];

    for (const userId of userIds as string[]) {
      if (userId === callerId) {
        results.push({ id: userId, success: false, error: "Você não pode excluir a própria conta." });
        continue;
      }

      // Escopo errado → não toca. (Quem já perdeu os papéis num retry passa
      // pelo escopo staff: a função é idempotente.)
      const { data: isStaff } = await supabaseAdmin.rpc("is_internal_staff", { _user_id: userId });
      if (scope === "client" && isStaff === true) {
        results.push({
          id: userId,
          success: false,
          error: "Esta conta é da equipe interna — exclua pela aba Equipe.",
        });
        continue;
      }

      try {
        if (scope === "staff") {
          results.push(await excluirMembroDaEquipe(supabaseAdmin, userId, successorId));
        } else {
          results.push(await excluirCliente(supabaseAdmin, userId));
        }
      } catch (err) {
        log.error("delete_failed", { userId, scope, error: String(err) });
        results.push({ id: userId, success: false, error: "Erro ao processar remoção" });
      }
    }

    log.info("success", { count: userIds.length, scope, durationMs: performance.now() - t0 });
    return json({ results });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Erro interno. Tente novamente." }, 500);
  }
});

// deno-lint-ignore no-explicit-any
type Admin = ReturnType<typeof createClient<any>>;

/**
 * Tira do caminho tudo o que faria o `auth.admin.deleteUser` falhar com 23503:
 * `public.purge_user_references` percorre as FKs NO ACTION/RESTRICT para
 * auth.users / shared.profiles (anula coluna nullable, apaga linha NOT NULL —
 * recursivo, ex.: matrícula da Academia e suas tentativas) e devolve o resumo.
 *
 * Se a função ainda não existe no banco (migração não aplicada), cai na lista
 * fixa do que bloqueava em 11/2026, para a exclusão não depender do deploy
 * da migração.
 */
async function limparReferencias(
  supabaseAdmin: Admin,
  userId: string,
): Promise<Record<string, number>> {
  const { data, error } = await supabaseAdmin.rpc("purge_user_references", { p_user_id: userId });
  if (!error) return (data ?? {}) as Record<string, number>;

  const funcaoAusente = error.code === "PGRST202" || error.code === "42883";
  if (!funcaoAusente) throw error;
  log.warn("purge_rpc_missing_fallback", { userId });

  const resumo: Record<string, number> = {};
  const passos: Array<[string, string, string, "delete" | "null"]> = [
    ["academia", "atividade_log", "user_id", "delete"],
    ["academia", "aula_completions", "user_id", "delete"],
    ["academia", "aula_video_progress", "user_id", "delete"],
    ["academia", "boas_vindas_progresso", "user_id", "delete"],
    ["academia", "diagnostico_sessoes", "user_id", "delete"],
    ["academia", "tentativas", "user_id", "delete"],
    ["academia", "matriculas", "user_id", "delete"],
    ["academia", "meetings", "user_id", "delete"],
    ["academia", "meetings", "consultant_user_id", "null"],
    ["core", "booking_tokens", "host_user_id", "null"],
    ["core", "engagement_participants", "user_id", "delete"],
    ["core", "nps_responses", "respondent_user_id", "delete"],
    ["core", "meetings", "consultant_user_id", "null"],
    ["public", "consulting_sessions", "consultant_id", "null"],
  ];
  for (const [schema, tabela, coluna, acao] of passos) {
    const q = supabaseAdmin.schema(schema).from(tabela);
    const { count, error: e } = acao === "delete"
      ? await q.delete({ count: "exact" }).eq(coluna, userId)
      : await q.update({ [coluna]: null }, { count: "exact" }).eq(coluna, userId);
    if (e) {
      log.warn("purge_fallback_step_failed", { userId, tabela, coluna, error: e.message });
      continue;
    }
    if (count) resumo[`${schema}.${tabela}.${coluna}`] = count;
  }
  return resumo;
}

/** Mensagem legível quando o auth recusa apagar o usuário. */
function mensagemDoAuth(err: { message?: string; status?: number } | null): string {
  const m = err?.message ?? "";
  if (/foreign key|23503|violates/i.test(m)) {
    return `Ainda há registros ligados a esta conta e o banco recusou apagar (${m}). Avise o TI.`;
  }
  return m ? `Falha ao remover usuário: ${m}` : "Falha ao remover usuário";
}

/** Fluxo original (cliente/evento). */
async function excluirCliente(supabaseAdmin: Admin, userId: string): Promise<Resultado> {
  // Get user's company before deleting profile
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("company_id")
    .eq("id", userId)
    .maybeSingle();
  const companyId = profile?.company_id;

  await supabaseAdmin.schema("shared").from("user_roles_v2").delete().eq("user_id", userId);
  await supabaseAdmin.schema("vanguard").from("user_onboarding").delete().eq("user_id", userId);
  await supabaseAdmin.from("company_team_members").delete().eq("user_id", userId);
  await supabaseAdmin.from("company_notes").delete().eq("created_by", userId);
  await supabaseAdmin.from("company_tasks").delete().eq("created_by", userId);
  await supabaseAdmin.from("profiles").delete().eq("id", userId);

  // O que sobrou apontando para a conta sem cascade (matrícula na Academia,
  // participação em engajamento CORE, resposta de NPS…) derrubava o
  // deleteUser com 23503 e a UI mostrava só "Falha ao remover usuário".
  let limpeza: Record<string, number> = {};
  try {
    limpeza = await limparReferencias(supabaseAdmin, userId);
  } catch (err) {
    log.error("purge_failed", { userId, error: String(err) });
    return {
      id: userId,
      success: false,
      error: `Não foi possível limpar os registros ligados à conta: ${(err as { message?: string })?.message ?? String(err)}`,
    };
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (error) log.error("auth_delete_failed", { userId, error: String(error), limpeza });

  // Delete orphaned company if no other users are linked to it
  // (pertença em users_companies — Fase 3 TI-390; a linha do usuário
  // deletado já caiu via FK ON DELETE CASCADE).
  if (companyId) {
    const { count } = await supabaseAdmin
      .schema("shared")
      .from("users_companies")
      .select("user_id", { count: "exact", head: true })
      .eq("company_id", companyId);
    if (count === 0) {
      await supabaseAdmin.from("companies").delete().eq("id", companyId);
      log.info("orphaned_company_deleted", { companyId });
    }
  }

  return {
    id: userId,
    success: !error,
    error: error ? mensagemDoAuth(error) : undefined,
    resumo: Object.keys(limpeza).length ? limpeza : undefined,
  };
}

/**
 * Equipe interna: a função SQL faz as checagens, a herança e a limpeza numa
 * transação; só então o usuário sai do auth. Se o auth falhar, o acesso já
 * caiu (sem papel nenhum) e um novo clique na lixeira termina o serviço.
 */
async function excluirMembroDaEquipe(
  supabaseAdmin: Admin,
  userId: string,
  successorId: string | null,
): Promise<Resultado> {
  const { data: resumo, error: rpcError } = await supabaseAdmin.rpc("offboard_staff_user", {
    p_user_id: userId,
    p_successor_id: successorId,
  });
  if (rpcError) {
    log.warn("offboard_blocked", { userId, code: rpcError.code, message: rpcError.message });
    return { id: userId, success: false, error: mensagemDeErro(rpcError) };
  }

  // A herança já passou o que é da empresa para quem herda; o que sobrou
  // apontando para a pessoa sem cascade (histórico de reuniões, NPS…) sai
  // aqui para o deleteUser não cair em 23503.
  try {
    await limparReferencias(supabaseAdmin, userId);
  } catch (err) {
    log.error("purge_failed", { userId, error: String(err) });
  }

  const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (authError) {
    log.error("auth_delete_failed", { userId, error: String(authError) });
    return {
      id: userId,
      success: false,
      error: `As responsabilidades e o acesso foram removidos, mas o login não foi apagado (${authError.message}). Clique de novo para concluir.`,
      resumo: resumo as Record<string, number | boolean | string>,
    };
  }

  // Sem usuário no auth, o perfil pode não existir mais — mas se o auth já
  // tinha sumido antes (conta fantasma), garante que o perfil não fica.
  await supabaseAdmin.schema("shared").from("profiles").delete().eq("id", userId);

  log.info("staff_removed", { userId, resumo });
  return { id: userId, success: true, resumo: resumo as Record<string, number | boolean | string> };
}
