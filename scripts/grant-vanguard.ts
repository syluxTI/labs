/**
 * Libera o acesso ao Vanguard para um usuário, pelo email.
 *
 *   npx tsx scripts/grant-vanguard.ts <email> [--empresa <uuid>] [--aplicar]
 *
 * Sem `--aplicar` é ensaio: mostra o que faria e não escreve nada. É proposital
 * — escreve em PRODUÇÃO, e ler o resumo antes é mais barato que desfazer depois.
 *
 * POR QUE NÃO CHAMA A RPC CANÔNICA `grant_company_product`:
 * o guard dela é `shared.has_any_role_v2(auth.uid(), 'vanguard', ...)` e numa
 * conexão service_role `auth.uid()` é NULL — a RPC levantaria "Only admin,
 * director, or CS can grant product access" sempre. Então este script replica
 * o ramo `p_product = 'vanguard'` dela (migração
 * 20260730150000_entitlements_fase2_company_entitlements.sql:771-870):
 *   1. entitlement da empresa em shared.company_entitlements;
 *   2. papel `client` em shared.user_roles_v2 para quem não tem papel;
 *   3. is_active da empresa em public.companies.
 *
 * Se você tem sessão de admin no navegador, o caminho de MENOS risco continua
 * sendo /hub → aba Cadastros → Liberar: é a mesma RPC, sem chance de drift
 * entre este script e o corpo dela.
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const PRODUTO = "vanguard";
const PLAN_ID = "vanguard:standard";

function argumento(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = process.argv[2];
  const empresaArg = argumento("empresa");
  const aplicar = process.argv.includes("--aplicar");

  if (!email || email.startsWith("--")) {
    console.error("uso: npx tsx scripts/grant-vanguard.ts <email> [--empresa <uuid>] [--aplicar]");
    process.exit(1);
  }
  if (!SERVICE_KEY) {
    console.error("\nFalta SUPABASE_SERVICE_ROLE_KEY no ambiente.");
    console.error("Dashboard → Project Settings → API → service_role.");
    process.exit(1);
  }

  const db = createClient(URL, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ---- 1. usuário -------------------------------------------------------
  const { data: perfil, error: erroPerfil } = await db
    .schema("shared")
    .from("profiles")
    .select("id, email, full_name, is_active")
    .ilike("email", email)
    .maybeSingle();

  if (erroPerfil) throw erroPerfil;
  if (!perfil) {
    console.error(`\nNenhum perfil com o email ${email}.`);
    process.exit(1);
  }

  console.log(`\nUsuária: ${perfil.full_name ?? "(sem nome)"} <${perfil.email}>`);
  console.log(`  id .......... ${perfil.id}`);
  console.log(`  is_active ... ${perfil.is_active}`);

  // ---- 2. empresa -------------------------------------------------------
  const { data: vinculos, error: erroVinculos } = await db
    .schema("shared")
    .from("users_companies")
    .select("company_id")
    .eq("user_id", perfil.id);
  if (erroVinculos) throw erroVinculos;

  // Fase 3 TI-390 (20260730160000): shared.profiles.company_id foi removida —
  // a pertença vive só em shared.users_companies.
  const candidatas = new Set<string>(vinculos?.map((v) => v.company_id) ?? []);

  let companyId = empresaArg;
  if (!companyId) {
    if (candidatas.size === 0) {
      console.error("\nEla não está vinculada a nenhuma empresa (shared.users_companies vazio).");
      console.error("O acesso ao Vanguard é POR EMPRESA — vincule-a primeiro, ou passe --empresa <uuid>.");
      process.exit(1);
    }
    if (candidatas.size > 1) {
      // Um uuid nu não dá pra escolher: mostra nome e se já tem Vanguard.
      const ids = [...candidatas];
      const { data: nomes } = await db
        .schema("shared")
        .from("companies")
        .select("id, name")
        .in("id", ids);
      const { data: ents } = await db
        .schema("shared")
        .from("company_entitlements")
        .select("company_id, product, status")
        .in("company_id", ids)
        .eq("product", PRODUTO);

      console.error(`\nEla está em ${ids.length} empresas. Escolha uma com --empresa <uuid>:\n`);
      for (const id of ids) {
        const nome = nomes?.find((c) => c.id === id)?.name ?? "(sem nome)";
        const ent = ents?.find((e) => e.company_id === id);
        console.error(`  ${id}`);
        console.error(`    nome ..... ${nome}`);
        console.error(`    vanguard . ${ent ? ent.status : "(sem entitlement)"}`);
      }
      process.exit(1);
    }
    companyId = [...candidatas][0];
  }

  const { data: empresa, error: erroEmpresa } = await db
    .schema("shared")
    .from("companies")
    .select("id, name")
    .eq("id", companyId)
    .maybeSingle();
  if (erroEmpresa) throw erroEmpresa;
  if (!empresa) {
    console.error(`\nEmpresa ${companyId} não existe.`);
    process.exit(1);
  }

  const ehMembro = candidatas.has(companyId);
  console.log(`\nEmpresa: ${empresa.name}`);
  console.log(`  id .......... ${empresa.id}`);
  console.log(`  ela é membro. ${ehMembro ? "sim" : "NÃO — será vinculada"}`);

  // ---- 3. estado atual --------------------------------------------------
  const { data: papel } = await db
    .schema("shared")
    .from("user_roles_v2")
    .select("role")
    .eq("user_id", perfil.id)
    .eq("product", PRODUTO)
    .maybeSingle();

  const { data: entitlement } = await db
    .schema("shared")
    .from("company_entitlements")
    .select("status, plan_id")
    .eq("company_id", companyId)
    .eq("product", PRODUTO)
    .maybeSingle();

  console.log("\nEstado atual:");
  console.log(`  papel vanguard ......... ${papel?.role ?? "(nenhum)"}`);
  console.log(
    `  entitlement da empresa . ${entitlement ? `${entitlement.status} (${entitlement.plan_id})` : "(nenhum)"}`,
  );

  const precisaVinculo = !ehMembro;
  const precisaEntitlement = !entitlement || !["active", "trialing"].includes(entitlement.status);
  const precisaPapel = !papel;

  if (!precisaVinculo && !precisaEntitlement && !precisaPapel) {
    console.log("\nNada a fazer — ela já tem acesso ao Vanguard.");
    return;
  }

  console.log("\nAções:");
  if (precisaVinculo) console.log("  - vincular em shared.users_companies");
  if (precisaEntitlement) console.log(`  - entitlement ${PRODUTO} 'active' para a empresa`);
  if (precisaPapel) console.log("  - papel 'client' em shared.user_roles_v2");

  if (!aplicar) {
    console.log("\n(ensaio — rode de novo com --aplicar para escrever)");
    return;
  }

  // ---- 4. aplica --------------------------------------------------------
  if (precisaVinculo) {
    const { error } = await db
      .schema("shared")
      .from("users_companies")
      .upsert({ company_id: companyId, user_id: perfil.id }, { onConflict: "company_id,user_id" });
    if (error) throw error;
    console.log("  vínculo ...... ok");
  }

  if (precisaEntitlement) {
    const { error } = await db
      .schema("shared")
      .from("company_entitlements")
      .upsert(
        {
          company_id: companyId,
          product: PRODUTO,
          plan_id: PLAN_ID,
          status: "active",
          started_at: new Date().toISOString(),
        },
        { onConflict: "company_id,product" },
      );
    if (error) throw error;
    console.log("  entitlement .. ok");
  }

  if (precisaPapel) {
    const { error } = await db
      .schema("shared")
      .from("user_roles_v2")
      .insert({ user_id: perfil.id, product: PRODUTO, role: "client" });
    if (error) throw error;
    console.log("  papel ........ ok");
  }

  // Espelha o efeito colateral da RPC: empresa com vanguard fica ativa.
  const { error: erroEmpresaUpdate } = await db
    .from("companies")
    .update({ is_active: true })
    .eq("id", companyId);
  if (erroEmpresaUpdate) throw erroEmpresaUpdate;
  console.log("  empresa ...... is_active=true");

  console.log("\nPronto. Peça para ela sair e entrar de novo — o papel e a lista");
  console.log("de produtos ficam 5 min em cache no React Query (staleTime).");
}

main().catch((erro) => {
  console.error("\nFalhou:", erro?.message ?? erro);
  process.exit(1);
});
