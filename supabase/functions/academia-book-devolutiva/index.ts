/**
 * academia-book-devolutiva
 *
 * O aluno confirma o horário da devolutiva.
 *
 * Tudo que a tela checou é checado de novo aqui, porque o cliente é parte
 * hostil: diagnóstico concluído, os 3 dias da RN01, e o horário realmente livre
 * no instante da confirmação — a lista que o aluno viu é uma foto, e entre ver e
 * clicar cabe outro aluno.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { areaDaDor, professorDaVez, professorLivreNoSlot } from "../_shared/academia-pool.ts";

interface Payload {
  session_date?: string;
  start_time?: string;
  end_time?: string;
}

function json(body: unknown, status = 200) {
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
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const { data: userRes, error: userErr } = await admin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (userErr || !userRes.user) return json({ error: "Invalid token" }, 401);
    const callerId = userRes.user.id;

    const { session_date, start_time, end_time } = (await req.json().catch(() => ({}))) as Payload;
    if (!session_date || !start_time || !end_time) {
      return json({ error: "session_date, start_time e end_time são obrigatórios." }, 400);
    }

    const comoAluno = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: authHeader } },
    });

    const { data: dataMinima, error: minErr } = await comoAluno
      .schema("academia")
      .rpc("data_minima_devolutiva");
    if (minErr) throw minErr;
    if (!dataMinima) {
      return json({ error: "Conclua o diagnóstico antes de marcar a devolutiva." }, 409);
    }
    if (session_date < (dataMinima as string)) {
      return json(
        { error: "A devolutiva acontece pelo menos 3 dias depois do diagnóstico." },
        409,
      );
    }

    const { data: matricula } = await admin
      .schema("academia")
      .from("matriculas")
      .select("id, user_id, company_id")
      .eq("user_id", callerId)
      .eq("status", "ativa")
      .maybeSingle();
    if (!matricula) return json({ error: "Matrícula ativa não encontrada." }, 403);

    // O índice único `academia_meetings_devolutiva_ativa_uniq` também garante
    // isto, mas checar antes devolve uma mensagem que faz sentido para o aluno
    // em vez de um 23505 traduzido como "horário ocupado".
    const { data: jaTem } = await admin
      .schema("academia")
      .from("meetings")
      .select("id")
      .eq("matricula_id", matricula.id)
      .eq("kind", "devolutiva")
      .in("status", ["scheduled", "confirmed"])
      .maybeSingle();
    if (jaTem) {
      return json({ error: "Você já tem uma devolutiva marcada." }, 409);
    }

    // A ÁREA DA DOR E A VEZ SÃO RECOMPUTADAS AQUI, e não herdadas da listagem.
    //
    // Entre o aluno ver os horários e confirmar, outro aluno pode ter marcado —
    // e a vez já passou para o próximo professor. Confiar no que foi listado
    // furaria o rodízio exatamente no caso que ele existe para cobrir. A área
    // vem junto pelo mesmo motivo: o diagnóstico pode ter sido refeito no meio,
    // e marcar com o especialista da dor antiga seria pior do que pedir outro
    // horário.
    const dor = await areaDaDor(admin, matricula.id);
    const area = dor?.area ?? null;

    const professor = await professorDaVez(admin, area);
    if (!professor) {
      // Sem fallback para um professor de outra área, de propósito: é a regra
      // estrita da entrega. Escolher alguém fora do pool, além disso, anularia o
      // switch "atende reuniões da Academia" do admin e marcaria com quem talvez
      // nem esteja disponível.
      console.warn("academia_sem_host_para_slot", { session_date, start_time, area });
      return json(
        area && area !== "geral"
          ? {
              error:
                "Não temos um consultor dessa área com agenda aberta agora. " +
                "Fale com a equipe pelo suporte para encaixar um horário.",
            }
          : { error: "Esse horário não está mais disponível. Escolha outro." },
        409,
      );
    }

    // O horário que o aluno escolheu era do professor da listagem. Se a vez
    // passou, o novo professor da vez pode não estar livre nele — e aí a resposta
    // honesta é pedir outro horário, não marcar com quem não é da vez.
    if (!(await professorLivreNoSlot(admin, professor, session_date, start_time, end_time))) {
      console.warn("academia_vez_mudou_no_meio", { session_date, start_time, professor });
      return json({ error: "Esse horário não está mais disponível. Escolha outro." }, 409);
    }

    let empresa = "sua empresa";
    if (matricula.company_id) {
      const { data: c } = await admin
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", matricula.company_id)
        .maybeSingle();
      if (c?.name) empresa = c.name;
    }

    // Um candidato só: com a fila mandando, não existe "próximo da lista" para
    // este horário — a vez é de uma pessoa. Um 23505 aqui significa corrida
    // perdida, e a resposta é a mesma de horário indisponível.
    let reuniao: { id: string } | null = null;
    let hostId: string | null = null;
    for (const candidato of [professor]) {
      const { data: inserida, error: insErr } = await admin
        .schema("academia")
        .from("meetings")
        .insert({
          matricula_id: matricula.id,
          user_id: matricula.user_id,
          company_id: matricula.company_id,
          kind: "devolutiva",
          title: `Devolutiva do diagnóstico — ${empresa}`,
          consultant_user_id: candidato,
          // Congela a dor que escolheu este professor. Sem isto, "por que esta
          // reunião foi para esta pessoa" só seria respondível recalculando — e
          // o diagnóstico pode ser refeito depois.
          area_dor: area,
          session_date,
          start_time,
          end_time,
          scheduled_by: callerId,
          status: "scheduled",
        })
        .select("id")
        .single();

      if (!insErr && inserida) {
        reuniao = inserida;
        hostId = candidato;
        break;
      }
      // `slot_blocked` vem do trigger: o professor bloqueou a agenda depois que
      // a disponibilidade foi calculada. Com um candidato só, os dois casos
      // caem no mesmo lugar — a mensagem de horário indisponível, abaixo.
      if (insErr?.code !== "23505" && insErr?.message !== "slot_blocked") {
        return json({ error: insErr?.message ?? "erro ao marcar" }, 500);
      }
    }

    if (!reuniao || !hostId) {
      return json({ error: "Esse horário não está mais disponível. Escolha outro." }, 409);
    }

    // O evento no Google é criado por outra função. Falhar aqui NÃO desmarca a
    // reunião: ela existe, o horário está reservado, e o link pode ser gerado
    // de novo. Perder a reserva por causa do Google seria pior.
    let linkOk = true;
    try {
      const resp = await fetch(`${url}/functions/v1/academia-create-meeting`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!}`,
        },
        body: JSON.stringify({ meeting_id: reuniao.id }),
      });
      linkOk = resp.ok;
    } catch (_e) {
      linkOk = false;
    }

    const { data: host } = await admin
      .schema("public")
      .from("profiles")
      .select("full_name")
      .eq("id", hostId)
      .maybeSingle();

    return json({
      meeting_id: reuniao.id,
      host_name: host?.full_name ?? "Consultor BRL",
      link_pendente: !linkOk,
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  }
});
