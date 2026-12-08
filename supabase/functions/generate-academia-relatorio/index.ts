/**
 * generate-academia-relatorio
 *
 * Rascunha o relatório do diagnóstico da Academia a partir das notas.
 *
 * DIVISÃO DE TRABALHO, e ela é o ponto: as NOTAS vêm prontas do banco
 * (`academia.diagnostico_bloco_scores`, calculadas quando o aluno conclui) e a
 * classificação em faixas é conta fixa. A IA não soma, não calcula média e não
 * decide se 2,4 é "frágil" ou "crítico" — ela escreve a LEITURA daquilo. Deixar
 * número por conta do modelo é como dois relatórios do mesmo 2,4 saírem
 * diferentes, e o aluno que comparar com um colega vê incoerência.
 *
 * O molde é o da devolutiva do Vanguard (`generate-ai-report`), com o escopo
 * cortado para cinco seções — as outras oito de lá dependem de material que a
 * Academia não tem: várias pessoas respondendo, perguntas que se cruzam,
 * comparação entre a visão do dono e a do time.
 *
 * Nasce SEMPRE como rascunho. Quem libera é gente — mesma regra das atas.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicTool } from "../_shared/anthropic-tool.ts";

const FN = "generate-academia-relatorio";
const log = createLogger(FN);

const MODELO = "claude-sonnet-4-6";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * `overall_score` está em 0–100, e as notas por pilar em 1–5.
 *
 * A RPC `concluir_diagnostico` calcula a geral como
 * `((média das respostas − 1) / 4) × 100` — normalizada — enquanto
 * `diagnostico_bloco_scores.raw_score` guarda a média crua, de 1 a 5. Tratar as
 * duas como a mesma coisa colocou "78,5 de 5,0" na capa do primeiro relatório
 * gerado, classificou como "estruturado" quem o próprio banco chamava de
 * "gerenciado" — e, pior, mandou esse rótulo errado para a IA, que escreveu a
 * análise inteira em cima dele.
 *
 * O relatório fala em 1–5, porque é a escala que o aluno viu ao responder.
 */
function notaGeralEmCincoPontos(overallScore: number): number {
  return (overallScore / 100) * 4 + 1;
}

/** Mesma tabela de `src/types/academia-relatorio.ts` — classificação é conta. */
function nivelDaNota(nota: number): string {
  if (nota < 2) return "critico";
  if (nota < 3) return "fragil";
  if (nota < 4) return "em_desenvolvimento";
  return "estruturado";
}

/**
 * O que falta no relatório montado — `null` quando está inteiro.
 *
 * A ferramenta do Anthropic DECLARA os campos obrigatórios, mas declarar não é
 * garantir: o modelo pode devolver a seção vazia, ou a ferramenta pode mudar de
 * forma numa versão seguinte. Gravar o que veio sem conferir custou caro uma
 * vez — a fila de revisão do staff lia `relatorio.ranking_pilares.pilares` de
 * um objeto incompleto, lançava, e a ROTA INTEIRA virava "Algo deu errado".
 *
 * A tela agora aguenta o golpe, mas o lugar de não deixar lixo entrar é aqui:
 * sem relatório utilizável, a sessão fica `failed` e o botão "Gerar de novo"
 * continua à mão.
 *
 * Espelha `relatorioAcademiaSchema` de `src/types/academia-relatorio.ts` —
 * mesma duplicação consciente de `nivelDaNota` acima, porque o edge runtime não
 * compartilha código com o `src/`.
 */
function faltaNoRelatorio(r: Record<string, any>): string | null {
  const texto = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  const lista = (v: unknown) => Array.isArray(v) && v.length > 0;

  if (!r.capa || !texto(r.capa.empresa) || !texto(r.capa.aluno)) return "capa";
  if (typeof r.capa.nota_geral !== "number") return "capa.nota_geral";

  if (!r.resumo_executivo) return "resumo_executivo";
  if (!texto(r.resumo_executivo.titulo) || !texto(r.resumo_executivo.texto)) {
    return "resumo_executivo.texto";
  }
  if (!lista(r.resumo_executivo.pontos_chave)) return "resumo_executivo.pontos_chave";

  if (!r.ranking_pilares || !lista(r.ranking_pilares.pilares)) return "ranking_pilares.pilares";
  for (const p of r.ranking_pilares.pilares) {
    if (!texto(p?.nome) || typeof p?.nota !== "number") return "ranking_pilares.pilares";
  }
  if (!texto(r.ranking_pilares.insight)) return "ranking_pilares.insight";

  if (!r.pontos_criticos || !lista(r.pontos_criticos.pontos)) return "pontos_criticos.pontos";
  for (const p of r.pontos_criticos.pontos) {
    if (!texto(p?.titulo) || !texto(p?.descricao) || !texto(p?.recomendacao)) {
      return "pontos_criticos.pontos";
    }
  }

  if (!r.proximos_passos) return "proximos_passos";
  if (!texto(r.proximos_passos.texto)) return "proximos_passos.texto";
  if (!lista(r.proximos_passos.passos)) return "proximos_passos.passos";

  return null;
}

const FERRAMENTA = {
  name: "registrar_relatorio",
  description: "Registra o relatório do diagnóstico empresarial do aluno.",
  input_schema: {
    type: "object",
    properties: {
      resumo_executivo: {
        type: "object",
        properties: {
          titulo: { type: "string", description: "Curto e direto. Ex.: 'Onde a empresa está hoje'." },
          texto: {
            type: "string",
            description:
              "De 90 a 130 palavras, escritas PARA O DONO ler. Diga o que os números " +
              "mostram sobre a operação dele, sem jargão de consultoria e sem elogio " +
              "vazio. Se o quadro é ruim, diga que é ruim.",
          },
          pontos_chave: {
            type: "array",
            items: { type: "string" },
            description: "Três achados, uma frase cada. O mais grave primeiro.",
          },
        },
        required: ["titulo", "texto", "pontos_chave"],
      },
      leituras_por_pilar: {
        type: "array",
        description:
          "Uma leitura por pilar avaliado, na MESMA ordem que veio nas notas. " +
          "Não invente pilar que não está na lista e não repita a nota no texto.",
        items: {
          type: "object",
          properties: {
            nome: { type: "string" },
            leitura: {
              type: "string",
              description:
                "Uma ou duas frases sobre o que essa nota significa no dia a dia " +
                "da empresa — o efeito prático, não a definição do pilar.",
            },
          },
          required: ["nome", "leitura"],
        },
      },
      insight_ranking: {
        type: "string",
        description:
          "Uma frase sobre por onde começar, ligando o pilar mais frágil ao efeito " +
          "nos outros. É o que justifica a ordem do ranking.",
      },
      pontos_criticos: {
        type: "array",
        description: "De 2 a 3 pontos, sempre ancorados nos pilares de nota mais baixa.",
        items: {
          type: "object",
          properties: {
            titulo: { type: "string" },
            descricao: { type: "string", description: "Duas frases sobre o problema concreto." },
            recomendacao: {
              type: "string",
              description:
                "O primeiro passo, executável em semanas por uma empresa pequena. " +
                "Nada de 'contratar consultoria' ou 'implantar ERP'.",
            },
            pilar: { type: "string", description: "O pilar de onde o ponto vem." },
          },
          required: ["titulo", "descricao", "recomendacao", "pilar"],
        },
      },
      proximos_passos: {
        type: "object",
        properties: {
          titulo: { type: "string" },
          texto: {
            type: "string",
            description:
              "Duas ou três frases ligando o diagnóstico à devolutiva com o consultor " +
              "e ao começo da trilha.",
          },
          passos: {
            type: "array",
            items: { type: "string" },
            description:
              // NÃO peça para agendar a devolutiva: o aluno agenda logo depois
              // de concluir o diagnóstico, em outra tela. E não afirme se ela já
              // aconteceu — o PDF abre quando a equipe libera, que pode ser
              // antes ou depois da reunião (20260915120000).
              "De 2 a 4 passos práticos para as próximas semanas, na empresa dele. " +
              "Não peça para agendar nada e não diga se a devolutiva já aconteceu. " +
              "Comece pelo pilar mais frágil e termine ligando à trilha.",
          },
        },
        required: ["titulo", "texto", "passos"],
      },
    },
    required: [
      "resumo_executivo",
      "leituras_por_pilar",
      "insight_ranking",
      "pontos_criticos",
      "proximos_passos",
    ],
  },
};

const SISTEMA = `Você escreve o relatório de um diagnóstico empresarial da Academia
Empresarial do Gestor, da BRL Educação. Quem lê é o dono de uma empresa pequena
— faturamento abaixo de R$ 50 mil por mês, menos de cinco funcionários — que
acabou de responder 50 afirmações sobre a própria operação, numa escala de 1 a 5.

Regras:

1. As NOTAS já estão calculadas e vêm no pedido. Não recalcule, não some, não
   arredonde e não contradiga nenhuma. Você escreve a leitura delas.
2. Fale com o dono, não sobre ele. Segunda pessoa quando couber.
3. Sem jargão: nada de "maturidade organizacional", "framework", "sinergia".
   Escreva como quem conversa com quem toca a empresa todo dia.
4. Recomendação é o PRIMEIRO PASSO, executável em semanas por quem tem pouco
   time e pouco caixa. "Contratar um CFO" não é recomendação para este público.
5. Não invente dado que não está no pedido: faturamento, número de clientes,
   setor, nome de concorrente. Você só tem as notas por pilar.
6. Se a nota é baixa, diga com clareza. Suavizar o quadro para agradar é o
   oposto do que um diagnóstico serve.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") ?? "";
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { sessao_id, force } = await req.json().catch(() => ({}));
    if (!sessao_id) return json({ error: "sessao_id é obrigatório" }, 400);

    // Mesma porta da ata: chamada de serviço passa direto; pessoa precisa ser
    // staff. O aluno não gera o próprio relatório.
    if (auth !== `Bearer ${serviceKey}`) {
      const comoUsuario = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: auth } } },
      );
      const { data: u } = await comoUsuario.auth.getUser();
      if (!u?.user) return json({ error: "Unauthorized" }, 401);
      const { data: pode } = await comoUsuario
        .schema("academia")
        .rpc("pode_ver_relatorio", { p_sessao_id: sessao_id });
      if (pode !== true) {
        return json({ error: "Este relatório é do consultor que segue com o aluno" }, 403);
      }
    }

    const { data: sessao, error } = await admin
      .schema("academia").from("diagnostico_sessoes")
      .select("id, status, overall_score, relatorio, relatorio_status, matricula_id, user_id, company_id")
      .eq("id", sessao_id)
      .single();
    if (error || !sessao) return json({ error: "Sessão não encontrada" }, 404);

    if (sessao.status !== "concluido") {
      return json({ error: "O diagnóstico ainda não foi concluído" }, 409);
    }

    // Nunca sobrescreve relatório aprovado: alguém revisou, e regerar apagaria
    // a edição. `force` só vale para rascunho.
    if (sessao.relatorio_status === "approved") {
      return json({ skipped: true, motivo: "relatorio_ja_aprovado" });
    }
    if (sessao.relatorio && sessao.relatorio_status === "draft" && !force) {
      return json({ skipped: true, motivo: "rascunho_existente" });
    }

    const { data: scores } = await admin
      .schema("academia").from("diagnostico_bloco_scores")
      .select("raw_score, bloco_id")
      .eq("sessao_id", sessao_id);

    const { data: blocos } = await admin
      .schema("academia").from("diagnostico_blocos")
      .select("id, title, order_index");

    const porBloco = new Map((blocos ?? []).map((b) => [b.id, b]));

    // Do mais frágil para o mais estruturado: a ordem É a mensagem do relatório.
    const pilares = (scores ?? [])
      .map((s) => ({
        nome: porBloco.get(s.bloco_id)?.title ?? "Pilar",
        nota: Number(s.raw_score ?? 0),
      }))
      .sort((a, b) => a.nota - b.nota);

    if (pilares.length === 0) {
      return json({ error: "Sessão sem notas calculadas" }, 409);
    }

    const { data: perfil } = await admin
      .from("profiles").select("full_name").eq("id", sessao.user_id).maybeSingle();
    const { data: empresa } = await admin
      .from("companies").select("name").eq("id", sessao.company_id).maybeSingle();

    // Converte antes de qualquer uso: capa, prompt e classificação precisam
    // enxergar a MESMA escala das notas por pilar.
    const notaGeral = sessao.overall_score != null
      ? notaGeralEmCincoPontos(Number(sessao.overall_score))
      : pilares.reduce((soma, p) => soma + p.nota, 0) / pilares.length;

    await admin.schema("academia").from("diagnostico_sessoes")
      .update({ relatorio_status: "generating" }).eq("id", sessao_id);

    const pedido = [
      `Empresa: ${empresa?.name ?? "não informada"}`,
      `Aluno: ${perfil?.full_name ?? "não informado"}`,
      `Nota geral: ${notaGeral.toFixed(1)} de 5 (${nivelDaNota(notaGeral)})`,
      "",
      "Notas por pilar, do mais frágil ao mais estruturado:",
      ...pilares.map((p) => `- ${p.nome}: ${p.nota.toFixed(1)} (${nivelDaNota(p.nota)})`),
    ].join("\n");

    const r = await callAnthropicTool(
      Deno.env.get("ANTHROPIC_API_KEY")!,
      MODELO,
      "relatorio_diagnostico",
      SISTEMA,
      pedido,
      FERRAMENTA,
      3000,
    );

    if (!r.ok) {
      log.error("anthropic_falhou", { sessaoId: sessao_id, phase: r.phase, status: r.status });
      await admin.schema("academia").from("diagnostico_sessoes")
        .update({ relatorio_status: "failed" }).eq("id", sessao_id);
      return json({ error: "Falha ao gerar o relatório", detalhe: r.body.slice(0, 300) }, 502);
    }

    const escrito = r.input as Record<string, any>;
    const leituras = new Map<string, string>(
      (escrito.leituras_por_pilar ?? []).map((l: any) => [String(l.nome), String(l.leitura)]),
    );

    // A montagem final é NOSSA, não da IA: capa, notas e faixas saem do banco;
    // da IA vem só o texto. É isso que garante que o número no PDF é o número
    // que o aluno respondeu.
    const relatorio = {
      capa: {
        empresa: empresa?.name ?? "Sua empresa",
        aluno: perfil?.full_name ?? "Aluno",
        data: new Date().toLocaleDateString("pt-BR", {
          day: "2-digit", month: "long", year: "numeric",
        }),
        nota_geral: Number(notaGeral.toFixed(1)),
        nivel_geral: nivelDaNota(notaGeral),
      },
      resumo_executivo: escrito.resumo_executivo,
      ranking_pilares: {
        titulo: "Ranking dos pilares",
        pilares: pilares.map((p) => ({
          nome: p.nome,
          nota: Number(p.nota.toFixed(1)),
          nivel: nivelDaNota(p.nota),
          leitura: leituras.get(p.nome) ?? "",
        })),
        insight: escrito.insight_ranking,
      },
      pontos_criticos: {
        titulo: "O que trava a empresa hoje",
        pontos: escrito.pontos_criticos,
      },
      proximos_passos: escrito.proximos_passos,
    };

    const falta = faltaNoRelatorio(relatorio);
    if (falta) {
      log.error("relatorio_incompleto", { sessaoId: sessao_id, campo: falta });
      await admin.schema("academia").from("diagnostico_sessoes")
        .update({ relatorio_status: "failed" }).eq("id", sessao_id);
      return json({ error: "O relatório saiu incompleto", detalhe: falta }, 502);
    }

    await admin.schema("academia").from("diagnostico_sessoes")
      .update({
        relatorio,
        // O que a IA escreveu, intocado — é o que permite ver depois o que o
        // professor mudou.
        relatorio_original: relatorio,
        relatorio_status: "draft",
        relatorio_generated_at: new Date().toISOString(),
      })
      .eq("id", sessao_id);

    log.info("relatorio_rascunhado", { sessaoId: sessao_id, pilares: pilares.length });
    return json({ ok: true, status: "draft" });
  } catch (err) {
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  }
});
