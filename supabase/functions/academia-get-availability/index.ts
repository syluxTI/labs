/**
 * academia-get-availability
 *
 * Horários livres para o aluno marcar a devolutiva.
 *
 * Duas regras que o servidor impõe, e não confia ao browser:
 *
 *   1. Só quem CONCLUIU o diagnóstico pode marcar. A tela também checa, mas a
 *      tela é do cliente.
 *   2. RN01 — a devolutiva é pelo menos 3 dias depois do diagnóstico. A data
 *      mínima vem de `academia.data_minima_devolutiva()`, calculada sobre o
 *      `completed_at` gravado no banco; quem mexer no relógio da própria
 *      máquina não ganha horário mais cedo.
 *
 * E os horários oferecidos são os do especialista DA DOR do aluno: a área em que
 * ele foi pior no diagnóstico escolhe o professor, e só depois o rodízio reparte
 * a carga entre quem cobre aquela área.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { areaDaDor, professorDaVez, slotsDoProfessor } from "../_shared/academia-pool.ts";

/** Quantos dias à frente ofertar, a partir da data mínima. */
const JANELA_DIAS = 30;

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
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const { data: userRes, error: userErr } = await admin.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (userErr || !userRes.user) return json({ error: "Invalid token" }, 401);

    // A data mínima é calculada no contexto do PRÓPRIO aluno
    // (`my_matricula_id()` lê `auth.uid()`), então aqui vai o token dele, não o
    // service-role.
    const comoAluno = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: authHeader } },
      },
    );

    const { data: dataMinima, error: minErr } = await comoAluno
      .schema("academia")
      .rpc("data_minima_devolutiva");
    if (minErr) throw minErr;

    // NULL = diagnóstico não concluído. Não é erro: é o estado normal de quem
    // ainda não chegou lá, e a tela mostra o convite para o diagnóstico.
    if (!dataMinima) {
      return json({ slots: [], motivo: "diagnostico_pendente" });
    }

    const inicio = new Date(`${dataMinima}T12:00:00-03:00`);
    const fim = new Date(inicio);
    fim.setDate(fim.getDate() + JANELA_DIAS);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    // Se a data mínima já passou (aluno demorou para marcar), a oferta começa
    // de hoje — não faz sentido esconder horários por uma regra que já foi
    // cumprida.
    const hoje = fmt(new Date());
    const de = dataMinima > hoje ? dataMinima : hoje;

    // A DOR ESCOLHE O ESPECIALISTA. A matrícula é resolvida com o service-role
    // porque `area_da_dor` recebe o id explicitamente — e é a mesma matrícula
    // ativa que a confirmação vai usar.
    const { data: matricula } = await admin
      .schema("academia")
      .from("matriculas")
      .select("id")
      .eq("user_id", userRes.user.id)
      .eq("status", "ativa")
      .maybeSingle();

    // Sem matrícula ativa não deveria haver data mínima; se houver, tratar como
    // área desconhecida é melhor do que 500 — o pool inteiro volta a valer.
    const dor = matricula ? await areaDaDor(admin, matricula.id) : null;
    const area = dor?.area ?? null;

    // A FILA MANDA, DENTRO DA ÁREA: o aluno vê a agenda do professor DA VEZ
    // entre os que cobrem a dor dele, e só dela — não o agregado do pool.
    // Consequência aceita: especialista da vez cheio significa nenhum horário
    // oferecido, mesmo que outro esteja livre. Em troca, o revezamento é exato
    // em vez de aproximado, e a conversa é com quem entende do assunto.
    const professor = await professorDaVez(admin, area);
    if (!professor) {
      // Duas causas diferentes, e a tela precisa separá-las: ninguém cobre a
      // área (a equipe resolve cadastrando a especialidade) ou o pool está
      // vazio/sem Google Calendar (a equipe resolve no painel do pool). As duas
      // travam o produto em silêncio, então o log grita nas duas.
      const semEspecialista = !!area && area !== "geral";
      console.warn(
        semEspecialista ? "academia_sem_professor_da_area" : "academia_sem_professor_elegivel",
        { area },
      );
      return json({
        slots: [],
        data_minima: dataMinima,
        area,
        motivo: semEspecialista ? "sem_professor_da_area" : undefined,
      });
    }

    const slots = await slotsDoProfessor(admin, professor, de, fmt(fim));
    // `area` vai junto para a tela poder dizer de que assunto a conversa vai
    // tratar. O NOME do professor continua escondido até a confirmação: mostrar
    // antes criaria a expectativa de escolher a pessoa.
    return json({ slots, data_minima: dataMinima, area });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  }
});
