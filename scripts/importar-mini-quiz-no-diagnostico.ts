/**
 * Leva as perguntas do mini quiz do Vanguard para o diagnóstico da Academia.
 *
 *   npx tsx scripts/importar-mini-quiz-no-diagnostico.ts [--aplicar] [--publicar]
 *
 * Sem `--aplicar`, só mostra o que faria. Escreve no banco apontado por
 * SUPABASE_URL (produção, se não disser o contrário), então o ensaio é o
 * padrão de propósito.
 *
 * `--publicar` marca os blocos como publicados. Sem ele entram invisíveis, para
 * conferência antes de o aluno ver.
 *
 * Idempotente pelo `slug` do bloco (`mini-quiz-<pilar>`), que é UNIQUE: rodar
 * duas vezes não duplica nem repõe. Para reimportar de verdade, apague os
 * blocos antes — e só faça isso se ninguém tiver respondido, porque
 * `diagnostico_respostas` referencia as perguntas.
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { montarBlocosDoMiniQuiz } from "../src/lib/academia/importar-mini-quiz";

const URL = process.env.SUPABASE_URL ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function main() {
  const aplicar = process.argv.includes("--aplicar");
  const publicar = process.argv.includes("--publicar");
  const blocos = montarBlocosDoMiniQuiz();

  console.log(`\n${blocos.length} blocos, ${blocos.reduce((n, b) => n + b.perguntas.length, 0)} perguntas:\n`);
  for (const b of blocos) {
    console.log(`  • ${b.title} (${b.slug}) — ${b.perguntas.length} perguntas em escala`);
  }
  console.log(`\nDestino: ${URL}`);
  console.log(publicar ? "Entram PUBLICADOS." : "Entram despublicados (use --publicar para liberar).");

  if (!aplicar) {
    console.log("\nEnsaio. Nada foi escrito. Rode de novo com --aplicar para valer.\n");
    return;
  }
  if (!SERVICE_KEY) {
    console.error("\nFalta SUPABASE_SERVICE_ROLE_KEY no ambiente.");
    process.exit(1);
  }

  const db = createClient(URL, SERVICE_KEY, { db: { schema: "academia" } });

  for (const bloco of blocos) {
    const { data: existente } = await db
      .from("diagnostico_blocos")
      .select("id")
      .eq("slug", bloco.slug)
      .maybeSingle();

    if (existente) {
      console.log(`  = ${bloco.slug} já existe — pulando.`);
      continue;
    }

    const { data: criado, error: erroBloco } = await db
      .from("diagnostico_blocos")
      .insert({
        title: bloco.title,
        slug: bloco.slug,
        description: bloco.description,
        icon: bloco.icon,
        order_index: bloco.order_index,
        is_published: publicar,
      })
      .select("id")
      .single();
    if (erroBloco) throw erroBloco;

    const { error: erroPerguntas } = await db.from("diagnostico_perguntas").insert(
      bloco.perguntas.map((p) => ({
        bloco_id: criado.id,
        text: p.text,
        input_type: p.input_type,
        config: {},
        order_index: p.order_index,
        is_required: true,
      })),
    );
    if (erroPerguntas) throw erroPerguntas;

    console.log(`  + ${bloco.title} — ${bloco.perguntas.length} perguntas`);
  }

  console.log("\nPronto.\n");
}

main().catch((e) => {
  console.error("ERRO:", e.message ?? e);
  process.exit(1);
});
