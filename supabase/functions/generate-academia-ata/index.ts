/**
 * generate-academia-ata
 *
 * Rascunha a ata da devolutiva a partir da transcrição.
 *
 * O FORMATO É O DO VANGUARD, NÃO O DO CORE — e essa foi a única decisão de
 * produto aqui. A ata do CORE tem sete seções de consultoria quinzenal
 * (revisão da quinzena, análise de indicadores, diagnóstico de desvios) que não
 * existem numa devolutiva de aluno. O molde do Vanguard — participantes,
 * resumo, próximos passos — é o que descreve uma conversa de uma hora sobre um
 * plano de estudo.
 *
 * Nasce SEMPRE como rascunho. O professor lê antes de o aluno ver: é texto de
 * IA sobre o negócio dele, e a regra da casa (Vanguard e CORE) é a mesma.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/anthropic-tool.ts";

const FN = "generate-academia-ata";
const log = createLogger(FN);

const MODELO = "claude-sonnet-4-6";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const FERRAMENTA = {
  name: "registrar_ata",
  description: "Registra a ata da devolutiva do diagnóstico.",
  input_schema: {
    type: "object",
    properties: {
      participantes: {
        type: "array",
        items: { type: "string" },
        description: "Nomes de quem falou na reunião.",
      },
      resumo: {
        type: "string",
        description:
          "Um parágrafo de 80 a 110 palavras sobre o que foi discutido e decidido. " +
          "Escreva para o ALUNO ler, na segunda pessoa quando couber.",
      },
      areas_prioritarias: {
        type: "array",
        items: { type: "string" },
        description: "As áreas que o consultor indicou priorizar, na ordem citada.",
      },
      proximos_passos: {
        type: "array",
        items: {
          type: "object",
          properties: {
            acao: { type: "string" },
            prazo: { type: "string", description: "Prazo citado, ou vazio se não houver." },
          },
          required: ["acao"],
        },
        description: "Compromissos combinados. Só o que foi realmente dito.",
      },
    },
    required: ["participantes", "resumo", "proximos_passos"],
  },
} as const;

const SISTEMA = [
  "Você escreve a ata de uma devolutiva da Academia Empresarial do Gestor: a reunião de 1 hora",
  "em que um consultor apresenta ao aluno o plano de estudo e desenvolvimento dele",
  "para os próximos 6 meses, a partir do diagnóstico que ele preencheu.",
  "",
  "Regras:",
  "- Escreva SÓ o que está na transcrição. Não complete lacuna com o que costuma",
  "  acontecer numa devolutiva — ata inventada é pior que ata curta.",
  "- Se algo não foi tratado, deixe a lista vazia em vez de encher.",
  "- Português do Brasil, direto, sem jargão de consultoria.",
].join("\n");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") ?? "";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    if (auth !== `Bearer ${serviceKey}`) {
      const { data: u } = await admin.auth.getUser(auth.replace("Bearer ", ""));
      if (!u?.user) return json({ error: "Unauthorized" }, 401);
      const { data: staff } = await admin.rpc("is_internal_staff", { _user_id: u.user.id });
      if (staff !== true) return json({ error: "Apenas a equipe" }, 403);
    }

    const { meeting_id, force } = await req.json().catch(() => ({}));
    if (!meeting_id) return json({ error: "meeting_id é obrigatório" }, 400);

    const { data: meeting, error } = await admin
      .schema("academia").from("meetings")
      .select("id, transcript, ata, ata_status, session_date, matricula_id")
      .eq("id", meeting_id)
      .single();
    if (error || !meeting) return json({ error: "Reunião não encontrada" }, 404);

    if (!meeting.transcript) {
      return json({ error: "Sem transcrição para gerar a ata" }, 409);
    }

    // Nunca sobrescreve ata já aprovada: o professor revisou, e regerar
    // apagaria a edição dele. `force` só vale para rascunho.
    if (meeting.ata_status === "approved") {
      return json({ skipped: true, motivo: "ata_ja_aprovada" });
    }
    if (meeting.ata && meeting.ata_status === "draft" && !force) {
      return json({ skipped: true, motivo: "rascunho_existente" });
    }

    await admin.schema("academia").from("meetings")
      .update({ ata_status: "generating" }).eq("id", meeting_id);

    const r = await callAnthropicTool(
      Deno.env.get("ANTHROPIC_API_KEY")!,
      MODELO,
      "ata_devolutiva",
      SISTEMA,
      `Transcrição da devolutiva:\n\n${meeting.transcript}`,
      FERRAMENTA,
      3000,
    );

    if (!r.ok) {
      log.error("anthropic_falhou", { meetingId: meeting_id, phase: r.phase, status: r.status });
      await admin.schema("academia").from("meetings")
        .update({ ata_status: "failed" }).eq("id", meeting_id);
      return json({ error: "Falha ao gerar a ata", detalhe: r.body.slice(0, 300) }, 502);
    }

    const ata = r.input;
    await admin.schema("academia").from("meetings")
      .update({
        ata,
        // Guarda o texto original da IA: é o que permite ver depois o que o
        // professor mudou.
        ata_original: ata,
        ata_status: "draft",
        ata_generated_at: new Date().toISOString(),
      })
      .eq("id", meeting_id);

    log.info("ata_rascunhada", { meetingId: meeting_id });
    return json({ ok: true, status: "draft" });
  } catch (err) {
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  }
});
