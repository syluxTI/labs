/**
 * Importa as avaliações que o professor entrega em HTML para dentro da
 * Academia.
 *
 *   npx tsx scripts/importar-atividades.ts <pasta> --modulo "Gestão Financeira" [--aplicar]
 *
 * Sem `--aplicar` ele só mostra o que faria (ensaio). É proposital: escreve em
 * PRODUÇÃO, e ler o resumo antes é mais barato que desfazer depois.
 *
 * As atividades entram DESPUBLICADAS e SEM AULA, presas ao módulo. Quem decide
 * a qual vídeo cada uma pertence é o time de conteúdo, no painel do admin — os
 * vídeos se chamam "1 - Finanças", "2 - Finanças"…, e adivinhar pela ordem
 * penduraria a avaliação errada na aula errada.
 *
 * O parser de verdade vive em `src/lib/academia/importar-atividade-html.ts`,
 * com testes sobre as questões reais. Aqui fica só o que fala com o banco.
 */
import "dotenv/config";
import { readFileSync, readdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { importarAtividadeHtml } from "../src/lib/academia/importar-atividade-html";

const URL = process.env.SUPABASE_URL ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function argumento(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const pasta = process.argv[2];
  const nomeModulo = argumento("modulo");
  const aplicar = process.argv.includes("--aplicar");

  if (!pasta || !nomeModulo) {
    console.error(
      'uso: npx tsx scripts/importar-atividades.ts <pasta> --modulo "Nome do módulo" [--aplicar]',
    );
    process.exit(1);
  }

  const arquivos = readdirSync(pasta)
    .filter((f) => f.endsWith(".html"))
    .sort();
  if (arquivos.length === 0) {
    console.error(`Nenhum .html em ${pasta}`);
    process.exit(1);
  }

  const atividades = arquivos.map((f) => ({
    arquivo: f,
    ...importarAtividadeHtml(readFileSync(`${pasta}/${f}`, "utf8")),
  }));

  console.log(`\n${atividades.length} atividade(s) lidas de ${pasta}:\n`);
  for (const a of atividades) {
    const tipos = a.questoes.reduce<Record<string, number>>(
      (acc, q) => ({ ...acc, [q.input_type]: (acc[q.input_type] ?? 0) + 1 }),
      {},
    );
    console.log(`  • ${a.title}`);
    console.log(
      `    ${a.questoes.length} questões (${Object.entries(tipos)
        .map(([t, n]) => `${n} ${t}`)
        .join(", ")}) · ${a.questoes.filter((q) => q.config.calcSteps).length} com passo a passo`,
    );
  }

  if (!aplicar) {
    console.log("\nEnsaio. Nada foi escrito. Rode de novo com --aplicar para valer.\n");
    return;
  }

  if (!SERVICE_KEY) {
    console.error("\nFalta SUPABASE_SERVICE_ROLE_KEY no ambiente.");
    process.exit(1);
  }

  // `db: { schema }` porque tudo da Academia vive fora do schema público.
  const db = createClient(URL, SERVICE_KEY, { db: { schema: "academia" } });

  const { data: modulos, error: erroModulo } = await db
    .from("modulos")
    .select("id, title")
    .eq("title", nomeModulo);
  if (erroModulo) throw erroModulo;
  if (!modulos?.length) {
    console.error(`Módulo "${nomeModulo}" não existe.`);
    process.exit(1);
  }
  const moduloId = modulos[0].id;

  for (const a of atividades) {
    // Idempotente pelo título: rodar duas vezes não cria a atividade em
    // duplicata, e uma importação interrompida no meio pode ser repetida.
    const { data: existente } = await db
      .from("avaliacoes")
      .select("id")
      .eq("title", a.title)
      .eq("kind", "atividade")
      .maybeSingle();

    if (existente) {
      console.log(`  = "${a.title}" já existe — pulando.`);
      continue;
    }

    const { data: criada, error: erroAv } = await db
      .from("avaliacoes")
      .insert({
        scope: "modulo",
        kind: "atividade",
        modulo_id: moduloId,
        title: a.title,
        description: a.description,
        // Sem nota de corte: a atividade é estudo, não filtro. Quem decide
        // exigir aprovação é o admin, depois, se quiser.
        passing_score: null,
        show_feedback: "after_submit",
        is_published: false,
      })
      .select("id")
      .single();
    if (erroAv) throw erroAv;

    const { error: erroQ } = await db.from("questoes").insert(
      a.questoes.map((q) => ({
        avaliacao_id: criada.id,
        text: q.text,
        description: q.description,
        input_type: q.input_type,
        config: q.config,
        points: q.points,
        order_index: q.order_index,
      })),
    );
    if (erroQ) throw erroQ;

    console.log(`  + "${a.title}" — ${a.questoes.length} questões`);
  }

  console.log(
    "\nPronto. As atividades estão no módulo, despublicadas e sem aula:\n" +
      "abra o painel de conteúdo do admin para amarrar cada uma à sua aula.\n",
  );
}

main().catch((e) => {
  console.error("ERRO:", e.message ?? e);
  process.exit(1);
});
