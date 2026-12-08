/**
 * Imports the Trilhas course ebooks (PDFs under temp/materials/) into the
 * `vanguard-course-materials` storage bucket and creates the matching
 * vanguard.trilha_materiais rows, associating each PDF with the correct class.
 *
 * The reference for "which material belongs to which class" is the AlpaClass
 * content — which is already imported into vanguard.trilha_modulos (title =
 * "Content | Module", e.g. "Finanças | Módulo 1 — Fundamentos"). The synced rows
 * carry no alpaclass_* ids, so association is by MODULE TITLE: each PDF's course
 * folder + module/aula number is matched against the module title.
 *
 * All ebooks attach at the MODULE level (aula_id null). Gestão/Planejamento
 * ebooks list together under their single module.
 *
 * ALWAYS run --dry-run first and eyeball the mapping before committing.
 *
 * Usage:
 *   npx tsx scripts/import-alpaclass-materials.ts --dry-run     # print mapping, no writes
 *   npx tsx scripts/import-alpaclass-materials.ts --commit      # upload + insert rows
 *
 * Required env (in .env, or inline):
 *   SUPABASE_URL                 prod project URL
 *   SUPABASE_SERVICE_ROLE_KEY    prod service role key (bypasses RLS)
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { readdirSync, statSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { slugify, resolveMaterialTarget } from "../src/lib/trilha-materiais-mapping";

// ── Config ───────────────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL as string;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
const MATERIALS_ROOT = "temp/materials/Novos ebooks alpha class";
const BUCKET = "vanguard-course-materials";
const dryRun = !process.argv.includes("--commit");

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SERVICE_KEY, {
  db: { schema: "vanguard" },
  auth: { autoRefreshToken: false, persistSession: false },
});

// The material→class resolution rules live in src/lib/trilha-materiais-mapping.ts
// (pure + unit-tested). This script does the I/O around them.

interface LocalPdf { absPath: string; relPath: string; topFolder: string; subFolder: string; fileName: string }

function collectPdfs(): LocalPdf[] {
  const out: LocalPdf[] = [];
  for (const top of readdirSync(MATERIALS_ROOT).filter((d) => statSync(join(MATERIALS_ROOT, d)).isDirectory())) {
    const walk = (dir: string, sub: string) => {
      for (const entry of readdirSync(dir)) {
        const abs = join(dir, entry);
        if (statSync(abs).isDirectory()) walk(abs, sub || entry);
        else if (entry.toLowerCase().endsWith(".pdf"))
          out.push({ absPath: abs, relPath: abs.slice(MATERIALS_ROOT.length + 1), topFolder: top, subFolder: sub, fileName: entry });
      }
    };
    walk(join(MATERIALS_ROOT, top), "");
  }
  return out;
}

// ── Resolution ───────────────────────────────────────────────────────────────
interface Resolution {
  pdf: LocalPdf;
  status: "ok" | "skip" | "unmatched";
  reason?: string;
  moduleTitle?: string;
  moduloId?: string;
  materialTitle?: string;
  sortOrder?: number;
}

async function main() {
  console.log(dryRun ? "=== DRY RUN (no writes) ===" : "=== COMMIT (uploading + inserting) ===");

  const pdfs = collectPdfs();
  console.log(`Found ${pdfs.length} local PDFs under ${MATERIALS_ROOT}\n`);

  // Synced classes (the AlpaClass content), matched by title.
  const { data: modulos, error } = await sb.from("trilha_modulos").select("id, title");
  if (error) throw error;
  const idByTitle = new Map<string, string>((modulos ?? []).map((m: any) => [m.title as string, m.id as string]));
  const moduleTitles = [...idByTitle.keys()];

  const resolutions: Resolution[] = pdfs.map((pdf) => {
    const t = resolveMaterialTarget(pdf, moduleTitles);
    if (t.status !== "ok") return { pdf, status: t.status, reason: t.reason };
    return {
      pdf, status: "ok",
      moduleTitle: t.moduleTitle, moduloId: idByTitle.get(t.moduleTitle!),
      materialTitle: t.materialTitle, sortOrder: t.sortOrder,
    };
  });

  // Report
  console.log("── Resolved mapping ──");
  for (const r of resolutions) {
    if (r.status === "ok")
      console.log(`[OK]   ${r.pdf.relPath}\n         → ${r.moduleTitle}   ("${r.materialTitle}", ord ${r.sortOrder})`);
    else
      console.log(`[${r.status === "skip" ? "SKIP" : "??"}] ${r.pdf.relPath}\n         ${r.reason}`);
  }
  const ok = resolutions.filter((r) => r.status === "ok");
  const skip = resolutions.filter((r) => r.status === "skip");
  const bad = resolutions.filter((r) => r.status === "unmatched");
  console.log(`\n${ok.length} resolved · ${skip.length} skipped · ${bad.length} unmatched.`);

  if (dryRun) {
    console.log("\nDry run — nothing written. Re-run with --commit once the mapping looks right.");
    return;
  }
  if (bad.length > 0) {
    console.log("\nRefusing to commit while there are unmatched PDFs. Fix the rules and retry.");
    process.exit(1);
  }

  // Upload + insert (idempotent by file_path)
  let uploaded = 0, inserted = 0, updated = 0;
  for (const r of ok) {
    const path = `${r.moduloId}/${slugify(r.materialTitle!)}.pdf`;
    const bytes = readFileSync(r.pdf.absPath);

    const { error: upErr } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: true });
    if (upErr) { console.error(`  UPLOAD FAIL ${r.pdf.fileName}: ${upErr.message}`); continue; }
    uploaded++;

    const row = {
      modulo_id: r.moduloId,
      aula_id: null,
      title: r.materialTitle,
      file_path: path,
      file_name: r.pdf.fileName,
      file_size: bytes.byteLength,
      mime_type: "application/pdf",
      sort_order: r.sortOrder ?? 0,
    };
    const { data: existing } = await sb.from("trilha_materiais").select("id").eq("file_path", path).maybeSingle();
    if (existing) {
      const { error: e } = await sb.from("trilha_materiais").update(row).eq("id", existing.id);
      if (e) { console.error(`  UPDATE FAIL ${r.pdf.fileName}: ${e.message}`); continue; }
      updated++; console.log(`  UPDATED  ${path}`);
    } else {
      const { error: e } = await sb.from("trilha_materiais").insert(row);
      if (e) { console.error(`  INSERT FAIL ${r.pdf.fileName}: ${e.message}`); continue; }
      inserted++; console.log(`  INSERTED ${path}`);
    }
  }
  console.log(`\n=== DONE ===\n  Uploaded: ${uploaded}\n  Inserted: ${inserted}\n  Updated:  ${updated}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
