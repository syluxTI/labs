import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "seed-test-answers";
const log = createLogger(FN);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Auth check: require admin role
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claims?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Invalid token" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerId = claims.claims.sub as string;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: callerId, _role: "admin" });
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Forbidden - admin only" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get the test session
    const sessionId = "adf8b5cf-d6a7-4f70-86f4-c80f165f58cc";

    // Get all questions
    const { data: questions, error: questionsError } = await supabase
      .schema('vanguard')
      .from("diagnostic_questions")
      .select(`
        id,
        input_type,
        config,
        block_id,
        diagnostic_blocks!inner(
          slug,
          order_index,
          diagnostic_id
        )
      `)
      .eq("is_active", true)
      .eq("diagnostic_blocks.diagnostic_id", "a0000000-0000-0000-0000-000000000001")
      .eq("diagnostic_blocks.is_active", true);

    if (questionsError) {
      log.error("fetch_questions_failed", { error: String(questionsError) });
      return new Response(
        JSON.stringify({ success: false, error: "Erro ao buscar perguntas." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
      );
    }

    // Get already answered questions
    const { data: existingAnswers, error: answersError } = await supabase
      .schema('vanguard')
      .from("diagnostic_answers")
      .select("question_id")
      .eq("session_id", sessionId);

    if (answersError) {
      log.error("fetch_existing_answers_failed", { error: String(answersError) });
      return new Response(
        JSON.stringify({ success: false, error: "Erro ao buscar respostas existentes." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
      );
    }

    const answeredQuestionIds = new Set(existingAnswers?.map(a => a.question_id) || []);

    // Prepare answers for unanswered questions
    const answersToInsert = [];
    
    for (const question of questions || []) {
      if (answeredQuestionIds.has(question.id)) {
        continue;
      }

      let value: any;
      let rawScore: number | null = null;

      const inputType = question.input_type;
      const config = question.config as any;

      switch (inputType) {
        case "likert":
          rawScore = Math.floor(Math.random() * 3) + 3;
          value = rawScore;
          break;
        case "single_choice": {
          const options = config?.options || [];
          if (options.length > 0) {
            const randomIndex = Math.min(Math.floor(Math.random() * options.length), options.length - 1);
            value = options[randomIndex];
          } else {
            value = "Opção selecionada";
          }
          break;
        }
        case "multiple_choice": {
          const multiOptions = config?.options || [];
          if (multiOptions.length > 0) {
            const numSelections = Math.min(Math.floor(Math.random() * 3) + 1, multiOptions.length);
            const shuffled = [...multiOptions].sort(() => Math.random() - 0.5);
            value = shuffled.slice(0, numSelections);
          } else {
            value = ["Opção 1"];
          }
          break;
        }
        case "number":
          value = Math.floor(Math.random() * 100) + 10;
          break;
        case "currency":
          value = Math.floor(Math.random() * 500000) + 50000;
          break;
        case "percentage":
          value = Math.floor(Math.random() * 80) + 10;
          break;
        case "text":
        case "textarea":
          value = "Resposta de teste para validação do sistema.";
          break;
        case "yes_no":
          value = Math.random() > 0.3 ? "Sim" : "Não";
          break;
        case "yes_no_explain":
          value = { answer: Math.random() > 0.3 ? "Sim" : "Não", explanation: "Explicação de teste para validação." };
          break;
        case "scale":
          rawScore = Math.floor(Math.random() * 3) + 3;
          value = rawScore;
          break;
        case "list":
          value = ["Item 1", "Item 2", "Item 3"];
          break;
        case "funnel_stages":
          value = [
            { name: "Prospecção", percentage: 100 },
            { name: "Qualificação", percentage: 70 },
            { name: "Proposta", percentage: 40 },
            { name: "Negociação", percentage: 25 },
            { name: "Fechamento", percentage: 15 },
          ];
          break;
        case "journey_stages":
          value = [
            { name: "Atração", description: "Captação de leads" },
            { name: "Conversão", description: "Transformação em clientes" },
            { name: "Entrega", description: "Prestação do serviço" },
            { name: "Retenção", description: "Fidelização" },
          ];
          break;
        case "tools_by_area":
          value = { "Vendas": ["CRM", "WhatsApp Business"], "Marketing": ["RD Station", "Google Analytics"], "Financeiro": ["Excel", "Sistema ERP"] };
          break;
        case "area_mapping":
          value = { areas: ["Comercial", "Operações", "Administrativo", "Marketing"] };
          break;
        default:
          value = "Resposta padrão";
      }

      answersToInsert.push({
        session_id: sessionId,
        question_id: question.id,
        value: value,
        raw_score: rawScore,
        answered_at: new Date().toISOString(),
      });
    }

    // Insert answers in batches of 50
    const batchSize = 50;
    let insertedCount = 0;

    for (let i = 0; i < answersToInsert.length; i += batchSize) {
      const batch = answersToInsert.slice(i, i + batchSize);
      const { error: insertError } = await supabase.schema('vanguard').from("diagnostic_answers").insert(batch);
      if (insertError) {
        log.error("insert_batch_failed", { batch: i / batchSize + 1, error: String(insertError) });
        return new Response(
          JSON.stringify({ success: false, error: "Erro ao inserir respostas." }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
        );
      }
      insertedCount += batch.length;
    }

    // Update session status to completed
    const { error: updateError } = await supabase
      .schema('vanguard')
      .from("diagnostic_sessions")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", sessionId);

    if (updateError) {
      log.error("update_session_status_failed", { error: String(updateError) });
    }

    // Update company diagnostic_completed_at — vive em vanguard.company_data
    // (BRL-317: timestamps do funil Vanguard fora de shared.companies).
    const { data: session } = await supabase
      .schema('vanguard')
      .from("diagnostic_sessions")
      .select("company_id")
      .eq("id", sessionId)
      .single();

    if (session?.company_id) {
      await supabase
        .schema("vanguard")
        .from("company_data")
        .upsert(
          { company_id: session.company_id, diagnostic_completed_at: new Date().toISOString() },
          { onConflict: "company_id" },
        );
    }

    log.info("success", { insertedCount, totalQuestions: questions?.length || 0, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({
        success: true,
        message: `Inserted ${insertedCount} answers for test account`,
        totalQuestions: questions?.length || 0,
        alreadyAnswered: answeredQuestionIds.size,
        newAnswers: insertedCount,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error: unknown) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ success: false, error: "Erro interno ao gerar respostas de teste." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});
