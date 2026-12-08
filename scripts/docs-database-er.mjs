// Gera docs/banco-de-dados/modelo-entidade-relacionamento.pdf: DER (conceitual e lógico) e
// MER (dicionário de dados) do banco Supabase, a partir do catálogo do Postgres e das
// descrições escritas em docs/banco-de-dados/fonte/descricoes.json.
//
// Uso:   npm run docs:db                  (usa o catálogo já extraído em fonte/schema.json)
//        npm run docs:db -- --refresh     (re-extrai o catálogo do banco LOCAL antes; requer
//                                          `npm run supabase:start` com as migrations aplicadas)
// Requer Google Chrome/Chromium (ou CHROME_PATH) e, para o sumário paginado, `pdftotext`
// (poppler-utils). Sem pdftotext o PDF sai sem números de página no sumário/índice.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs", "banco-de-dados");
const SRC_DIR = path.join(OUT_DIR, "fonte");
const SCHEMA_JSON = path.join(SRC_DIR, "schema.json");
const DESC_JSON = path.join(SRC_DIR, "descricoes.json");
const PDF_OUT = path.join(OUT_DIR, "modelo-entidade-relacionamento.pdf");
const MERMAID_JS = require.resolve("mermaid/dist/mermaid.min.js");

// Ordem de apresentação: o núcleo compartilhado primeiro, depois os produtos.
const SCHEMA_ORDER = ["shared", "public", "vanguard", "core", "academia", "maestro", "match", "atlas", "salus", "leads"];

// ---------------------------------------------------------------------------
// Extração do catálogo (somente leitura) do banco local
// ---------------------------------------------------------------------------
function extractCatalog() {
  const config = fs.readFileSync(path.join(ROOT, "supabase/config.toml"), "utf8");
  const projectId = config.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
  const schemas = [...(config.match(/^schemas\s*=\s*\[([\s\S]*?)\]/m)?.[1] ?? "").matchAll(/"([a-zA-Z0-9_]+)"/g)].map((m) => m[1]);
  if (!projectId || schemas.length === 0) throw new Error("project_id/schemas não encontrados em supabase/config.toml");
  const list = schemas.map((s) => `'${s}'`).join(",");
  const sql = `
WITH tbl AS (
  SELECT c.oid, n.nspname s, c.relname t, c.relkind k, obj_description(c.oid,'pg_class') descr, c.relrowsecurity rls
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname IN (${list}) AND c.relkind IN ('r','p','v','m')
)
SELECT jsonb_build_object(
 'migration',(SELECT max(version) FROM supabase_migrations.schema_migrations),
 'schemas',to_jsonb(ARRAY[${list}]),
 'tables',(SELECT jsonb_agg(jsonb_build_object(
    'schema',t.s,'name',t.t,'kind',t.k,'description',t.descr,'rls',t.rls,
    'viewDef', CASE WHEN t.k IN ('v','m') THEN pg_get_viewdef(t.oid) END,
    'columns',(SELECT jsonb_agg(jsonb_build_object(
        'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'nullable',NOT a.attnotnull,
        'default',pg_get_expr(d.adbin,d.adrelid),'comment',col_description(t.oid,a.attnum),
        'pk',EXISTS(SELECT 1 FROM pg_constraint k WHERE k.conrelid=t.oid AND k.contype='p' AND a.attnum=ANY(k.conkey))
      ) ORDER BY a.attnum)
      FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
      WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped),
    'uniques',(SELECT jsonb_agg((SELECT jsonb_agg(a.attname ORDER BY x.o) FROM unnest(k.conkey) WITH ORDINALITY x(n,o) JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=x.n))
      FROM pg_constraint k WHERE k.conrelid=t.oid AND k.contype='u'),
    'uniqueIndexes',(SELECT jsonb_agg(pg_get_indexdef(i.indexrelid)) FROM pg_index i WHERE i.indrelid=t.oid AND i.indisunique AND NOT i.indisprimary
        AND NOT EXISTS(SELECT 1 FROM pg_constraint k WHERE k.conindid=i.indexrelid)),
    'checks',(SELECT jsonb_agg(pg_get_constraintdef(k.oid)) FROM pg_constraint k WHERE k.conrelid=t.oid AND k.contype='c')
  ) ORDER BY t.s,t.t) FROM tbl t),
 'fks',(SELECT jsonb_agg(jsonb_build_object(
    'name',f.conname,'sourceSchema',sn.nspname,'sourceTable',s.relname,
    'sourceColumns',(SELECT jsonb_agg(a.attname ORDER BY x.o) FROM unnest(f.conkey) WITH ORDINALITY x(n,o) JOIN pg_attribute a ON a.attrelid=f.conrelid AND a.attnum=x.n),
    'sourceOptional',(SELECT bool_or(NOT a.attnotnull) FROM unnest(f.conkey) x(n) JOIN pg_attribute a ON a.attrelid=f.conrelid AND a.attnum=x.n),
    'oneToOne',EXISTS(SELECT 1 FROM pg_constraint u WHERE u.conrelid=f.conrelid AND u.contype IN ('p','u') AND u.conkey::int[] @> f.conkey::int[] AND u.conkey::int[] <@ f.conkey::int[])
       OR EXISTS(SELECT 1 FROM pg_index i WHERE i.indrelid=f.conrelid AND i.indisunique AND i.indpred IS NULL AND i.indkey::int2[]::int[] @> f.conkey::int[] AND i.indkey::int2[]::int[] <@ f.conkey::int[]),
    'targetSchema',tn.nspname,'targetTable',tg.relname,
    'targetColumns',(SELECT jsonb_agg(a.attname ORDER BY x.o) FROM unnest(f.confkey) WITH ORDINALITY x(n,o) JOIN pg_attribute a ON a.attrelid=f.confrelid AND a.attnum=x.n),
    'onDelete',f.confdeltype
  ) ORDER BY sn.nspname,s.relname,f.conname)
  FROM pg_constraint f JOIN pg_class s ON s.oid=f.conrelid JOIN pg_namespace sn ON sn.oid=s.relnamespace
  JOIN pg_class tg ON tg.oid=f.confrelid JOIN pg_namespace tn ON tn.oid=tg.relnamespace
  WHERE f.contype='f' AND sn.nspname IN (${list})),
 'enums',(SELECT jsonb_agg(jsonb_build_object('schema',n.nspname,'name',t.typname,
    'values',(SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)) ORDER BY n.nspname,t.typname)
  FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typtype='e' AND n.nspname IN (${list}))
)::text;`;
  const raw = execFileSync("docker", ["exec", "-i", `supabase_db_${projectId}`, "psql", "-U", "postgres", "-d", "postgres", "-XAt"], {
    input: sql,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  }).trim();
  const catalog = JSON.parse(raw);
  fs.mkdirSync(SRC_DIR, { recursive: true });
  fs.writeFileSync(SCHEMA_JSON, `${JSON.stringify(catalog, null, 1)}\n`);
  console.log(`Catálogo extraído: ${catalog.tables.length} relações, ${catalog.fks.length} FKs (migration ${catalog.migration}).`);
}

if (process.argv.includes("--refresh")) extractCatalog();
if (!fs.existsSync(SCHEMA_JSON)) {
  console.error(`Catálogo não encontrado em ${path.relative(ROOT, SCHEMA_JSON)}. Rode com --refresh (stack local no ar).`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Modelo em memória
// ---------------------------------------------------------------------------
const catalog = JSON.parse(fs.readFileSync(SCHEMA_JSON, "utf8"));
const desc = fs.existsSync(DESC_JSON) ? JSON.parse(fs.readFileSync(DESC_JSON, "utf8")) : { schemas: {}, tabelas: {} };
desc.schemas ??= {};
desc.tabelas ??= {};

const schemas = SCHEMA_ORDER.filter((s) => catalog.schemas.includes(s)).concat(catalog.schemas.filter((s) => !SCHEMA_ORDER.includes(s)));
const fqn = (s, t) => `${s}.${t}`;
const tables = new Map(catalog.tables.map((t) => [fqn(t.schema, t.name), t]));
const fks = catalog.fks ?? [];
const enums = catalog.enums ?? [];
const fksFrom = new Map();
const fksTo = new Map();
for (const f of fks) {
  const src = fqn(f.sourceSchema, f.sourceTable);
  const dst = fqn(f.targetSchema, f.targetTable);
  if (!fksFrom.has(src)) fksFrom.set(src, []);
  if (!fksTo.has(dst)) fksTo.set(dst, []);
  fksFrom.get(src).push(f);
  fksTo.get(dst).push(f);
}
const fkOfColumn = (key, col) => (fksFrom.get(key) ?? []).find((f) => f.sourceColumns.includes(col));
const tablesOf = (schema) => catalog.tables.filter((t) => t.schema === schema);
const isView = (t) => t.kind === "v" || t.kind === "m";
const schemaInfo = (s) => desc.schemas[s] ?? {};
const productOf = (s) => schemaInfo(s).produto ?? s;

// Domínios: os definidos nas descrições; tabelas não atribuídas caem em "Outras tabelas".
const domainsBySchema = new Map();
const domainOfTable = new Map();
const warnings = [];
for (const s of schemas) {
  const own = new Set(tablesOf(s).map((t) => t.name));
  const domains = [];
  for (const d of schemaInfo(s).dominios ?? []) {
    const list = (d.tabelas ?? []).map((n) => n.replace(new RegExp(`^${s}\\.`), "")).filter((n) => {
      if (!own.has(n)) warnings.push(`domínio "${d.nome}" cita ${s}.${n}, que não existe no catálogo`);
      if (domainOfTable.has(fqn(s, n))) warnings.push(`${s}.${n} aparece em mais de um domínio`);
      return own.has(n) && !domainOfTable.has(fqn(s, n));
    });
    if (list.length === 0) continue;
    const domain = { schema: s, nome: d.nome, descricao: d.descricao ?? "", tabelas: list };
    list.forEach((n) => domainOfTable.set(fqn(s, n), domain));
    domains.push(domain);
  }
  const rest = [...own].filter((n) => !domainOfTable.has(fqn(s, n))).sort();
  if (rest.length) {
    if (schemaInfo(s).dominios) warnings.push(`${s}: ${rest.length} tabela(s) sem domínio: ${rest.join(", ")}`);
    for (let i = 0; i < rest.length; i += 12) {
      const domain = { schema: s, nome: rest.length > 12 ? `Outras tabelas (${i / 12 + 1})` : "Outras tabelas", descricao: "", tabelas: rest.slice(i, i + 12) };
      domain.tabelas.forEach((n) => domainOfTable.set(fqn(s, n), domain));
      domains.push(domain);
    }
  }
  domainsBySchema.set(s, domains);
}
for (const key of catalog.tables.map((t) => fqn(t.schema, t.name))) if (!desc.tabelas[key]) warnings.push(`sem descrição: ${key}`);
for (const key of Object.keys(desc.tabelas)) if (!tables.has(key)) warnings.push(`descrição de tabela inexistente no catálogo: ${key}`);

// ---------------------------------------------------------------------------
// Utilitários de texto
// ---------------------------------------------------------------------------
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Identificadores soltos no texto (snake_case ou schema.tabela) viram <code>, como se estivessem entre crases.
const IDENT = /\b((?:auth|shared|public|vanguard|core|academia|maestro|match|atlas|salus|leads)\.[a-z_][a-z0-9_]*(?:\.[a-z_][a-z0-9_]*)?(?:\(\))?|[a-z][a-z0-9]*(?:_[a-z0-9*]+)+(?:\(\))?)/g;
const inline = (v) => esc(v)
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .split(/(`[^`]+`)/)
  .map((seg) => (seg.startsWith("`") && seg.endsWith("`") && seg.length > 1 ? `<code>${seg.slice(1, -1)}</code>` : seg.replace(IDENT, "<code>$1</code>")))
  .join("");
const paras = (v, cls = "") => String(v ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p${cls ? ` class="${cls}"` : ""}>${inline(p).replace(/\n/g, "<br>")}</p>`).join("\n");
const slug = (v) => String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const tableId = (key) => `t-${slug(key)}`;
const firstSentence = (v) => {
  const text = String(v ?? "").split(/\n/)[0].trim();
  const m = text.match(/^(.+?[.!?])(\s|$)/);
  return m ? m[1] : text;
};
const shortType = (type) => type
  .replace(/timestamp(\(\d\))? with time zone/, "timestamptz")
  .replace(/timestamp(\(\d\))? without time zone/, "timestamp")
  .replace(/character varying/, "varchar")
  .replace(/double precision/, "float8")
  .replace(/^[a-z_]+\./, "");
const cleanSql = (v) => String(v).replace(/::(text|character varying|integer|numeric|jsonb|uuid|timestamp with time zone)(\[\])?/g, "");
const ON_DELETE = { a: "", r: "ON DELETE RESTRICT", c: "ON DELETE CASCADE", n: "ON DELETE SET NULL", d: "ON DELETE SET DEFAULT" };
const ON_DELETE_TXT = { a: "", r: "exclusão bloqueada enquanto houver referência", c: "excluído em cascata", n: "referência anulada ao excluir", d: "volta ao padrão ao excluir" };

function columnDescription(key, c) {
  const d = desc.tabelas[key]?.colunas?.[c.name];
  if (d) return d;
  if (c.comment) return c.comment;
  if (c.name === "id" && c.pk) return "Identificador único do registro (chave primária).";
  if (c.name === "created_at") return "Data e hora de criação do registro.";
  if (c.name === "updated_at") return "Data e hora da última atualização do registro.";
  const fk = fkOfColumn(key, c.name);
  if (fk) return `Referência a ${fqn(fk.targetSchema, fk.targetTable)}.`;
  return "";
}

function isUniqueColumn(t, col) {
  return (t.uniques ?? []).some((u) => u.length === 1 && u[0] === col)
    || (t.uniqueIndexes ?? []).some((i) => !/ WHERE /i.test(i) && new RegExp(`\\(${col}\\)$`).test(i.replace(/"/g, "")));
}

// ---------------------------------------------------------------------------
// Diagramas (Mermaid, pré-renderizados para SVG e embutidos no HTML)
// ---------------------------------------------------------------------------
const diagrams = [];
const alias = (key) => key.replace(/[^a-zA-Z0-9_]/g, "_");
const mmdType = (type) => shortType(type).replace(/\(.*?\)/g, "").replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_[\]]/g, "") || "x";
const DESCRIPTIVE = /^(name|nome|title|titulo|status|type|tipo|slug|email|stage|phase|fase|kind|role|code|codigo|label|key)$/;

function erEntity(key, { external = false } = {}) {
  const t = tables.get(key);
  const lines = [`  ${alias(key)}["${key}"]${external ? ":::ext" : ""} {`];
  if (t) {
    const keyCols = t.columns.filter((c) => c.pk || fkOfColumn(key, c.name));
    const cols = external ? t.columns.filter((c) => c.pk) : keyCols.concat(t.columns.filter((c) => !keyCols.includes(c) && (DESCRIPTIVE.test(c.name) || /status$/.test(c.name))).slice(0, 3));
    for (const c of cols.length ? cols : t.columns.slice(0, 1)) {
      const tags = [c.pk ? "PK" : "", fkOfColumn(key, c.name) && !external ? "FK" : "", !c.pk && isUniqueColumn(t, c.name) ? "UK" : ""].filter(Boolean).join(", ");
      lines.push(`    ${mmdType(c.type)} ${c.name.replace(/[^a-zA-Z0-9_]/g, "_")}${tags ? ` ${tags}` : ""}`);
    }
  } else {
    lines.push("    uuid id PK");
  }
  lines.push("  }");
  return lines.join("\n");
}

function erRelations(keys, scope) {
  // Uma linha por par (origem, destino), agrupando as colunas de FK no rótulo.
  const pairs = new Map();
  for (const key of keys) {
    for (const f of fksFrom.get(key) ?? []) {
      const target = fqn(f.targetSchema, f.targetTable);
      if (scope && !scope(target)) continue;
      const pk = `${key}>${target}`;
      if (!pairs.has(pk)) pairs.set(pk, { source: key, target, cols: [], optional: true, oneToOne: true });
      const p = pairs.get(pk);
      p.cols.push(f.sourceColumns.join("+"));
      p.optional &&= f.sourceOptional;
      p.oneToOne &&= f.oneToOne;
    }
  }
  return [...pairs.values()].map((p) => {
    const label = p.cols.length > 3 ? `${p.cols.slice(0, 3).join(", ")} +${p.cols.length - 3}` : p.cols.join(", ");
    return `  ${alias(p.target)} ${p.optional ? "|o" : "||"}--${p.oneToOne ? "o|" : "o{"} ${alias(p.source)} : "${label}"`;
  });
}

function domainDiagram(domain) {
  const keys = domain.tabelas.map((n) => fqn(domain.schema, n));
  const inside = new Set(keys);
  const externals = new Set();
  for (const key of keys) for (const f of fksFrom.get(key) ?? []) {
    const target = fqn(f.targetSchema, f.targetTable);
    if (!inside.has(target)) externals.add(target);
  }
  const code = ["erDiagram", ...keys.map((k) => erEntity(k)), ...[...externals].sort().map((k) => erEntity(k, { external: true })), ...erRelations(keys), "  classDef ext fill:#eef0f3,stroke:#9aa3ae,color:#5b6470"].join("\n");
  return { kind: "er", code, size: keys.length + externals.size };
}

function conceptualDiagram(schema) {
  const model = schemaInfo(schema).conceitual;
  if (!model?.entidades?.length) return null;
  const ids = new Map(model.entidades.map((e, i) => [e.id, `e${i}`]));
  const lines = ["flowchart LR"];
  for (const e of model.entidades) {
    const foreign = e.tabela && !e.tabela.startsWith(`${schema}.`);
    lines.push(`  ${ids.get(e.id)}["${esc(e.nome)}${e.tabela ? `<br/><span class='tbl'>${esc(e.tabela)}</span>` : ""}"]:::${foreign ? "entx" : "ent"}`);
  }
  (model.relacionamentos ?? []).forEach((r, i) => {
    if (!ids.has(r.de) || !ids.has(r.para)) {
      warnings.push(`conceitual ${schema}: relacionamento com entidade inexistente (${r.de} → ${r.para})`);
      return;
    }
    lines.push(`  r${i}{"${esc(r.verbo)}"}:::rel`);
    lines.push(`  ${ids.get(r.de)} ---|"${esc(r.card_de ?? "1")}"| r${i} ---|"${esc(r.card_para ?? "N")}"| ${ids.get(r.para)}`);
  });
  lines.push("  classDef ent fill:#fff4ee,stroke:#da622f,stroke-width:1.5px,color:#20242c");
  lines.push("  classDef entx fill:#eef0f3,stroke:#7b8591,stroke-width:1.2px,stroke-dasharray:4 3,color:#20242c");
  lines.push("  classDef rel fill:#ffffff,stroke:#20242c,stroke-width:1.2px,color:#20242c");
  return { kind: "flow", code: lines.join("\n") };
}

function schemaMapDiagram() {
  const lines = ["flowchart LR"];
  const counts = new Map();
  for (const f of fks) {
    if (f.sourceSchema === f.targetSchema) continue;
    const k = `${f.sourceSchema}>${f.targetSchema}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const used = new Set([...counts.keys()].flatMap((k) => k.split(">")));
  for (const s of schemas) {
    const n = tablesOf(s).filter((t) => !isView(t)).length;
    lines.push(`  ${s}["<b>${s}</b><br/>${esc(productOf(s))}<br/><span class='tbl'>${n} tabelas</span>"]:::${s === "shared" ? "core" : "prod"}`);
  }
  for (const s of used) if (!schemas.includes(s)) lines.push(`  ${s}["<b>${s}</b><br/><span class='tbl'>Supabase</span>"]:::ext`);
  for (const [k, n] of [...counts.entries()].sort()) {
    const [a, b] = k.split(">");
    lines.push(`  ${a} -->|"${n} FK${n > 1 ? "s" : ""}"| ${b}`);
  }
  lines.push("  classDef core fill:#fff4ee,stroke:#da622f,stroke-width:2px,color:#20242c");
  lines.push("  classDef prod fill:#ffffff,stroke:#20242c,stroke-width:1.2px,color:#20242c");
  lines.push("  classDef ext fill:#eef0f3,stroke:#7b8591,stroke-dasharray:4 3,color:#20242c");
  return { kind: "flow", code: lines.join("\n") };
}

const legendDiagram = {
  kind: "er",
  fixed: "TB",
  code: [
    "erDiagram",
    '  EMPRESA["shared.companies"] {',
    "    uuid id PK",
    "    text name",
    "  }",
    '  SESSAO["schema.sessoes"] {',
    "    uuid id PK",
    "    uuid company_id FK",
    "    uuid consultant_id FK",
    "  }",
    '  PERFIL["shared.profiles"]:::ext {',
    "    uuid id PK",
    "  }",
    '  CONFIG["schema.config_empresa"] {',
    "    uuid company_id PK, FK",
    "  }",
    '  EMPRESA ||--o{ SESSAO : "company_id"',
    '  PERFIL |o--o{ SESSAO : "consultant_id"',
    '  EMPRESA ||--o| CONFIG : "company_id"',
    "  classDef ext fill:#eef0f3,stroke:#9aa3ae,color:#5b6470",
  ].join("\n"),
};

const MM = 3.7795; // px por mm a 96 dpi
const AREAS = {
  landscape: { w: 273 * MM, h: 158 * MM },
  portrait: { w: 178 * MM, h: 228 * MM },
};

function registerDiagram(spec, opts = {}) {
  const d = { id: `dg${diagrams.length}`, ...spec, ...opts };
  diagrams.push(d);
  return d;
}

async function renderDiagrams(browser) {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:'Noto Sans',sans-serif}</style></head><body></body></html>`);
  await page.addScriptTag({ path: MERMAID_JS });
  await page.evaluate(() => {
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: "loose",
      theme: "base",
      fontFamily: "Noto Sans, sans-serif",
      themeVariables: {
        fontFamily: "Noto Sans, sans-serif",
        fontSize: "13px",
        primaryColor: "#fff4ee",
        primaryBorderColor: "#da622f",
        primaryTextColor: "#20242c",
        lineColor: "#59616c",
        textColor: "#20242c",
        attributeBackgroundColorOdd: "#ffffff",
        attributeBackgroundColorEven: "#f7f8fa",
        edgeLabelBackground: "#ffffff",
      },
      er: { useMaxWidth: false, entityPadding: 12, minEntityWidth: 120 },
      flowchart: { useMaxWidth: false, htmlLabels: true, curve: "basis", nodeSpacing: 30, rankSpacing: 45 },
      maxTextSize: 500000,
      maxEdges: 2000,
    });
  });
  for (const d of diagrams) {
    const variants = d.kind === "er" ? (d.fixed ? [d.fixed] : ["TB", "LR"]) : d.kind === "flow" && !d.fixed ? ["LR", "TB"] : [null];
    let best = null;
    for (const dir of variants) {
      const code = dir == null ? d.code
        : d.kind === "er" ? d.code.replace(/^erDiagram/, `erDiagram\n  direction ${dir}`)
          : d.code.replace(/^flowchart \w+/, `flowchart ${dir}`);
      const r = await page.evaluate(async ({ id, code }) => {
        try {
          const { svg } = await window.mermaid.render(id, code);
          const host = document.createElement("div");
          host.innerHTML = svg;
          const vb = host.querySelector("svg").viewBox.baseVal;
          return { svg, w: vb.width, h: vb.height };
        } catch (e) {
          document.getElementById(`d${id}`)?.remove();
          return { error: String(e?.message ?? e) };
        }
      }, { id: `${d.id}${dir ?? ""}`, code });
      if (r.error) {
        warnings.push(`diagrama ${d.id} (${d.title ?? ""}) falhou: ${r.error.split("\n")[0]}`);
        continue;
      }
      for (const orientation of d.inline ? ["inline"] : ["landscape", "portrait"]) {
        const area = d.inline ? { w: d.inline.w * MM, h: d.inline.h * MM } : AREAS[orientation];
        const scale = Math.min(area.w / r.w, area.h / r.h, d.maxScale ?? 1.25);
        // Leve preferência pelo formato paisagem, que comporta melhor os diagramas largos.
        const score = scale * (orientation === "landscape" ? 1.08 : 1);
        if (!best || score > best.score) best = { ...r, scale, score, orientation };
      }
    }
    if (!best) {
      d.svg = `<div class="diagram-error">Não foi possível renderizar este diagrama.</div>`;
      d.orientation = "landscape";
      continue;
    }
    const w = (best.w * best.scale).toFixed(1);
    const h = (best.h * best.scale).toFixed(1);
    d.orientation = best.orientation;
    d.scale = best.scale;
    d.svg = best.svg.replace(/<svg([^>]*)>/, (_, attrs) => `<svg${attrs.replace(/\s(width|height|style)="[^"]*"/g, "")} width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet">`);
  }
  await page.close();
}

// ---------------------------------------------------------------------------
// Documento: títulos numerados, sumário e marcadores de página
// ---------------------------------------------------------------------------
const toc = [];
const counters = [0, 0, 0];
let appendix = false;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// level 1 = capítulo (h2), 2 = seção (h3), 3 = subseção (h4)
function heading(level, title, { id, inToc = true, sub = "", cls = "" } = {}) {
  counters[level - 1]++;
  for (let i = level; i < counters.length; i++) counters[i] = 0;
  const parts = counters.slice(0, level).map((n, i) => (i === 0 && appendix ? LETTERS[n - 1] : String(n)));
  const num = parts.join(".");
  const hid = id ?? `s-${num.replace(/\./g, "-")}`;
  const entry = { id: hid, level, num, title, inToc };
  toc.push(entry);
  const tag = `h${level + 1}`;
  return `<${tag} id="${hid}"${cls ? ` class="${cls}"` : ""}>${marker(hid)}<span class="num">${appendix && level === 1 ? `Apêndice ${num}` : num}</span> ${esc(title)}${sub ? ` <span class="sub">${sub}</span>` : ""}</${tag}>`;
}
function part(roman, title, intro) {
  const hid = `parte-${roman.toLowerCase()}`;
  toc.push({ id: hid, level: 0, num: `Parte ${roman}`, title, inToc: true });
  return `<section class="part"><h1 id="${hid}">${marker(hid)}<span class="kicker">Parte ${roman}</span>${esc(title)}</h1>${intro}</section>`;
}

let pageOf = null; // id → página (preenchido após a 1ª passada)
let markers = true;
function marker(id) {
  return markers ? `<span class="mk">QZ${id}ZQ</span>` : "";
}
const pageRef = (id) => (pageOf?.[id] ? String(pageOf[id]) : "");
// Na 1ª passada o número de página ainda não existe: o marcador "000" reserva a largura.
const pageLink = (id, label) => `<a href="#${id}">${label} (p.&nbsp;${pageOf ? pageOf[id] ?? "?" : "000"})</a>`;

// O título da figura fica dentro da página do diagrama, para não ficar órfão na página anterior.
function diagramBlock(d, { head = "", caption }) {
  if (d.inline) return `<figure class="inline-diagram">${d.svg}${caption ? `<figcaption>${caption}</figcaption>` : ""}</figure>`;
  return `<section class="diagram-page ${d.orientation}" id="${d.anchor}">
    <div class="diagram-head">${head}</div>
    <div class="diagram-body">${d.svg}</div>
    <div class="diagram-caption">${marker(d.anchor)}${caption ?? ""}</div>
  </section>`;
}

// ---------------------------------------------------------------------------
// Conteúdo
// ---------------------------------------------------------------------------
const gitCommit = (() => {
  try { return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "—"; }
})();
const today = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(new Date());
const realTables = catalog.tables.filter((t) => !isView(t));
const views = catalog.tables.filter(isView);
const rlsCount = realTables.filter((t) => t.rls).length;
const crossFks = fks.filter((f) => f.sourceSchema !== f.targetSchema);
const authFks = fks.filter((f) => f.targetSchema === "auth");
const totalColumns = catalog.tables.reduce((n, t) => n + t.columns.length, 0);

// Diagramas registrados antes da renderização (a ordem define os ids).
const legend = registerDiagram(legendDiagram, { inline: { w: 150, h: 70 }, maxScale: 1 });
const schemaMap = registerDiagram(schemaMapDiagram(), { anchor: "dg-mapa", title: "Mapa dos schemas e das referências entre eles" });
const conceptual = new Map();
for (const s of schemas) {
  const spec = conceptualDiagram(s);
  if (spec) conceptual.set(s, registerDiagram(spec, { anchor: `dg-conc-${s}`, title: `${s} — ${productOf(s)}` }));
}
const logical = new Map();
for (const s of schemas) for (const dom of domainsBySchema.get(s)) {
  logical.set(dom, registerDiagram(domainDiagram(dom), { anchor: `dg-${s}-${slug(dom.nome)}`, title: `${s} · ${dom.nome}` }));
}

function buildBody() {
  toc.length = 0;
  counters.fill(0);
  appendix = false;
  const out = [];

  // Capa
  out.push(`<section class="cover">
    <div class="cover-band"></div>
    <div class="cover-inner">
      <div class="cover-kicker">BRL Labs · Documentação técnica</div>
      <h1 class="cover-title">Banco de Dados da Plataforma</h1>
      <div class="cover-subtitle">Modelo Entidade-Relacionamento (MER) e<br>Diagramas Entidade-Relacionamento (DER)</div>
      <div class="cover-stats">
        <div><b>${schemas.length}</b><span>schemas</span></div>
        <div><b>${realTables.length}</b><span>tabelas</span></div>
        <div><b>${views.length}</b><span>views</span></div>
        <div><b>${fks.length}</b><span>chaves estrangeiras</span></div>
        <div><b>${totalColumns}</b><span>atributos</span></div>
      </div>
      <table class="cover-meta">
        <tr><th>Público</th><td>Equipe técnica, gestores e analistas que precisam entender os dados da plataforma</td></tr>
        <tr><th>Gerado em</th><td>${today}</td></tr>
        <tr><th>Estado do schema</th><td>migration <code>${esc(catalog.migration)}</code> · commit <code>${esc(gitCommit)}</code></td></tr>
        <tr><th>Fonte</th><td>catálogo PostgreSQL da stack Supabase local + leitura de migrations, frontend e edge functions</td></tr>
      </table>
    </div>
  </section>`);

  // Sumário
  out.push(`<section class="toc"><h1 class="toc-title">Sumário</h1><div class="toc-list">@@TOC@@</div></section>`);

  // ---------------- Parte I
  out.push(part("I", "Visão geral", `<p class="part-intro">Objetivo do documento, conceitos de modelagem usados, como ler os diagramas, convenções do banco e o mapa dos schemas.</p>`));

  out.push(heading(1, "Introdução"));
  out.push(heading(2, "Objetivo e público"));
  out.push(`<p>Este documento descreve o banco de dados da plataforma <strong>BRL Labs</strong>, um único projeto Supabase (PostgreSQL) que atende vários produtos: Vanguard, CORE, Academia, MaestroIA, Match, Atlas, Salus e a captação de leads. O documento explica <strong>quais dados a plataforma guarda, o que cada tabela representa e como as tabelas se relacionam</strong>.</p>
  <p>Ele atende dois públicos. A <strong>equipe técnica</strong> encontra o dicionário completo: tipos, chaves, restrições e cardinalidades. <strong>Gestores e analistas</strong> encontram, em cada schema e em cada tabela, uma explicação em linguagem de negócio e diagramas conceituais com as entidades principais.</p>`);

  out.push(heading(2, "Fonte e atualização"));
  out.push(`<p>A estrutura (tabelas, colunas, tipos, chaves, restrições e enums) foi extraída automaticamente do catálogo do PostgreSQL da stack Supabase <strong>local</strong>, com todas as migrations do repositório aplicadas até <code>${esc(catalog.migration)}</code>. Ela reflete o schema definido em <code>supabase/migrations/</code>. Não consulta nem expõe dados de produção. Se alguma alteração tiver sido aplicada direto em produção sem migration, ela não aparece aqui.</p>
  <p>As explicações de negócio vêm da leitura das migrations (comentários e contexto de criação), do uso de cada tabela no frontend (<code>src/</code>) e nas edge functions (<code>supabase/functions/</code>). Afirmações deduzidas sem confirmação direta estão marcadas com <em>(inferido)</em>.</p>
  <p>Para regenerar o PDF depois de novas migrations: <code>npm run supabase:start</code> e <code>npm run docs:db -- --refresh</code>. As explicações ficam em <code>docs/banco-de-dados/fonte/descricoes.json</code>. Tabelas novas aparecem sem descrição até esse arquivo ser atualizado, e o gerador lista quais faltam.</p>`);

  out.push(heading(2, "MER e DER: conceitos usados"));
  out.push(`<p>O <strong>Modelo Entidade-Relacionamento (MER)</strong> descreve as <em>entidades</em> sobre as quais o negócio guarda informação, os <em>atributos</em> de cada uma e os <em>relacionamentos</em> entre elas, com cardinalidades e regras. O <strong>Diagrama Entidade-Relacionamento (DER)</strong> é a representação gráfica desse modelo. O documento está organizado assim:</p>
  <ul>
    <li><strong>Parte II: DER.</strong> Dois níveis de diagrama. O <em>conceitual</em>, em notação de Chen, mostra por schema as entidades de negócio mais importantes e como se relacionam, sem detalhes técnicos. O <em>lógico</em>, em notação pé de galinha (<em>crow's foot</em>), mostra por domínio funcional as tabelas reais, suas chaves e a cardinalidade de cada chave estrangeira.</li>
    <li><strong>Parte III: MER.</strong> O modelo completo em forma de dicionário de dados. Para cada schema, um resumo e seus domínios. Para cada tabela, o que ela representa, quando é criada e alterada, todos os atributos com tipo, obrigatoriedade, chave e significado, as restrições e os relacionamentos com outras tabelas.</li>
  </ul>
  <table class="kv">
    <tr><th>Entidade</th><td>Algo sobre o qual o sistema guarda dados (empresa, diagnóstico, sessão). No banco, cada entidade é uma <strong>tabela</strong> e cada ocorrência é uma <strong>linha</strong>.</td></tr>
    <tr><th>Atributo</th><td>Uma característica da entidade. No banco, uma <strong>coluna</strong>, com tipo (texto, número, data, <code>jsonb</code>...) e obrigatoriedade (aceita nulo ou não).</td></tr>
    <tr><th>Chave primária (PK)</th><td>Atributo(s) que identificam cada linha de forma única. Na maioria das tabelas é <code>id uuid</code>.</td></tr>
    <tr><th>Chave estrangeira (FK)</th><td>Atributo que aponta para a PK de outra tabela e materializa um relacionamento (ex.: <code>company_id</code> → <code>shared.companies.id</code>).</td></tr>
    <tr><th>Chave única (UK)</th><td>Restrição que impede valores repetidos (ex.: um e-mail por usuário, uma resposta por pergunta por sessão).</td></tr>
    <tr><th>Cardinalidade</th><td>Quantas ocorrências de uma entidade se ligam a uma ocorrência da outra: <strong>1:1</strong>, <strong>1:N</strong> ou <strong>N:N</strong>. Relacionamentos N:N são implementados com uma <em>tabela associativa</em> que tem duas FKs.</td></tr>
  </table>`);

  out.push(heading(2, "Como ler os diagramas"));
  out.push(`<h5 class="plain">DER conceitual (notação de Chen)</h5>
  <p><strong>Retângulos</strong> são entidades. O nome de negócio aparece em destaque e a tabela correspondente logo abaixo. <strong>Losangos</strong> são relacionamentos, com um verbo que se lê da esquerda para a direita (ex.: <em>Empresa — realiza — Diagnóstico</em>). Os números <strong>1</strong> e <strong>N</strong> nas linhas são as cardinalidades. Entidades com borda tracejada e fundo cinza pertencem a outro schema e aparecem para dar contexto.</p>
  <h5 class="plain">DER lógico (notação pé de galinha)</h5>
  <p>Cada caixa é uma tabela, com o nome qualificado <code>schema.tabela</code> no topo e, nas linhas, <em>tipo</em>, <em>atributo</em> e papel de chave (<code>PK</code>, <code>FK</code>, <code>UK</code>). Para manter os diagramas legíveis, cada caixa mostra as chaves e até três atributos descritivos (nome, status, tipo...). A lista completa de atributos está na Parte III. Caixas cinza são tabelas de <strong>outro domínio ou schema</strong>, referenciadas pelas tabelas do domínio. O rótulo de cada linha indica a(s) coluna(s) de FK.</p>
  <table class="symbols">
    <tr><th>Símbolo na ponta da linha</th><th>Significado</th><th>Como é derivado do banco</th></tr>
    <tr><td><span class="sym">──┤├</span> (duas barras)</td><td>exatamente um</td><td>lado da tabela referenciada quando a FK é <code>NOT NULL</code></td></tr>
    <tr><td><span class="sym">──○┤</span> (círculo + barra)</td><td>zero ou um</td><td>lado referenciado quando a FK aceita nulo; ou lado da tabela filha quando a FK é única (1:1)</td></tr>
    <tr><td><span class="sym">──○&lt;</span> (círculo + pé de galinha)</td><td>zero ou muitos</td><td>lado da tabela filha quando a FK não é única (1:N)</td></tr>
  </table>
  <p class="small">Exemplo: cada sessão pertence obrigatoriamente a uma empresa (<code>company_id NOT NULL</code>) e uma empresa pode ter muitas sessões. O consultor é opcional (FK que aceita nulo). A configuração é 1:1 com a empresa porque a FK também é a PK.</p>`);
  out.push(diagramBlock(legend, { caption: "Figura de exemplo: leitura das cardinalidades no DER lógico." }));

  out.push(heading(2, "Convenções do banco de dados"));
  out.push(`<ul class="spaced">
    <li><strong>Um schema por produto.</strong> <code>shared</code> guarda o que é comum (empresas, perfis, papéis, acesso a produtos). <code>public</code> guarda o legado do Vanguard Core e views de compatibilidade. Cada produto novo tem um schema próprio. Pela regra de arquitetura, produtos podem referenciar <code>shared</code>, mas não uns aos outros (ver <code>docs/architecture/database.md</code> e o Apêndice A).</li>
    <li><strong>Identidade.</strong> Usuários vêm do Supabase Auth (<code>auth.users</code>), fora dos schemas documentados. ${authFks.length} chaves estrangeiras apontam para <code>auth.users</code>. O perfil de cada usuário fica em <code>shared.profiles</code>.</li>
    <li><strong>Chaves.</strong> Quase todas as tabelas usam <code>id uuid</code> com <code>gen_random_uuid()</code>. Tabelas associativas e de configuração podem usar chave composta ou a própria FK como PK (relação 1:1).</li>
    <li><strong>Auditoria de linha.</strong> <code>created_at</code> e <code>updated_at</code> (<code>timestamptz</code>, preenchidos com <code>now()</code> e mantidos por triggers) registram criação e última alteração. Colunas como <code>created_by</code>, <code>updated_by</code> e <code>approved_by</code> guardam quem fez a ação.</li>
    <li><strong>Segurança em nível de linha (RLS).</strong> ${rlsCount} das ${realTables.length} tabelas têm RLS ativo. As políticas usam funções auxiliares (<code>has_role()</code>, <code>is_internal_staff()</code>, <code>shared.has_product_access()</code>, <code>has_access()</code> de cada produto) para limitar cada usuário às empresas e dados que lhe cabem.</li>
    <li><strong>Dados semiestruturados.</strong> Colunas <code>jsonb</code> guardam respostas de formulários, configurações, saídas de IA e snapshots. A estrutura interna delas é explicada na descrição do atributo quando relevante.</li>
    <li><strong>Domínios de valores.</strong> Listas fechadas de valores são implementadas como <em>enums</em> do PostgreSQL (Apêndice B) ou como restrições <code>CHECK</code>, mostradas em cada tabela.</li>
    <li><strong>Exclusões.</strong> O comportamento ao excluir a linha referenciada (<code>CASCADE</code>, <code>SET NULL</code>, <code>RESTRICT</code>) aparece em cada relacionamento na Parte III.</li>
  </ul>`);

  out.push(heading(1, "Arquitetura de dados"));
  out.push(heading(2, "Schemas e produtos"));
  out.push(`<p>O banco tem ${schemas.length} schemas expostos pela API do Supabase, com ${realTables.length} tabelas, ${views.length} views e ${fks.length} chaves estrangeiras. A tabela abaixo resume cada schema. O capítulo de cada um na Parte III traz os detalhes.</p>`);
  out.push(`<table class="grid schemas"><thead><tr><th>Schema</th><th>Produto</th><th class="r">Tabelas</th><th class="r">Views</th><th class="r">FKs</th><th>Conteúdo</th></tr></thead><tbody>
  ${schemas.map((s) => {
    const ts = tablesOf(s);
    const nFk = fks.filter((f) => f.sourceSchema === s).length;
    return `<tr><td><a href="#cap-${s}"><code>${s}</code></a></td><td>${esc(productOf(s))}</td><td class="r">${ts.filter((t) => !isView(t)).length}</td><td class="r">${ts.filter(isView).length}</td><td class="r">${nFk}</td><td>${inline(firstSentence(schemaInfo(s).resumo ?? ""))}</td></tr>`;
  }).join("\n")}
  </tbody></table>`);
  out.push(`<p>A seção seguinte mostra os schemas e as chaves estrangeiras que cruzam de um schema para outro. As FKs internas de cada schema aparecem no DER lógico (capítulo 4).</p>`);
  out.push(diagramBlock(schemaMap, { head: heading(2, "Mapa dos schemas", { id: "h-dg-mapa" }), caption: "Setas: tabela de origem → tabela referenciada; o número é a quantidade de FKs naquela direção. <code>shared</code> (destacado) é o núcleo comum da plataforma; <code>auth</code> é o schema do Supabase Auth (usuários)." }));

  // ---------------- Parte II
  out.push(part("II", "Diagramas Entidade-Relacionamento (DER)", `<p class="part-intro">O capítulo 3 traz o DER conceitual de cada schema, com as entidades de negócio principais. O capítulo 4 traz o DER lógico, um diagrama por domínio funcional com as tabelas, chaves e cardinalidades reais.</p>`));

  out.push(heading(1, "DER conceitual"));
  out.push(`<p>Um diagrama por schema, em notação de Chen, com as entidades mais importantes para o negócio e os relacionamentos entre elas. O nível conceitual omite atributos e tabelas auxiliares (logs, filas, configurações) para que o modelo seja legível por quem não é da área técnica. Cada entidade indica a tabela que a implementa.</p>`);
  for (const s of schemas) {
    const d = conceptual.get(s);
    if (!d) continue;
    out.push(diagramBlock(d, { head: heading(2, `${s} — ${productOf(s)}`, { id: `h-${d.anchor}` }), caption: `${inline(firstSentence(schemaInfo(s).resumo ?? ""))}<br>Retângulos: entidades · losangos: relacionamentos · 1/N: cardinalidade · tracejado: entidade de outro schema · ${pageLink(`cap-${s}`, `capítulo do schema ${s}`)}.` }));
  }

  out.push(heading(1, "DER lógico"));
  out.push(`<p>Um diagrama por domínio funcional de cada schema. Os domínios agrupam tabelas que trabalham juntas, com no máximo cerca de doze tabelas por diagrama. Todas as chaves estrangeiras declaradas no banco aparecem, inclusive as que apontam para tabelas de outros domínios ou schemas (caixas cinza). Quando uma tabela tem várias FKs para a mesma tabela, elas viram uma única linha com as colunas listadas no rótulo.</p>`);
  out.push(`<table class="grid compact"><thead><tr><th>Schema</th><th>Domínio</th><th class="r">Tabelas</th><th>Diagrama</th><th>Dicionário (MER)</th></tr></thead><tbody>
  ${schemas.flatMap((s) => domainsBySchema.get(s).map((dom, i) => {
    const d = logical.get(dom);
    return `<tr><td>${i === 0 ? `<code>${s}</code>` : ""}</td><td>${esc(dom.nome)}</td><td class="r">${dom.tabelas.length}</td><td>${pageLink(d.anchor, "diagrama")}</td><td>${pageLink(`mer-${s}-${slug(dom.nome)}`, "tabelas")}</td></tr>`;
  })).join("\n")}</tbody></table>`);
  for (const s of schemas) {
    domainsBySchema.get(s).forEach((dom, i) => {
      const d = logical.get(dom);
      const schemaHead = i === 0 ? heading(2, `${s} — ${productOf(s)}`, { id: `h-der-${s}`, cls: "in-diagram" }) : "";
      out.push(diagramBlock(d, { head: schemaHead + heading(3, `${s} · ${dom.nome}`, { id: `h-${d.anchor}` }), caption: `${dom.tabelas.length} tabela(s) do domínio · caixas cinza: tabelas de outros domínios/schemas · rótulos: colunas de FK · descrição das tabelas: ${pageLink(`mer-${s}-${slug(dom.nome)}`, "Parte III")}.` }));
    });
  }

  // ---------------- Parte III
  out.push(part("III", "Modelo Entidade-Relacionamento (MER)", `<p class="part-intro">O modelo completo como dicionário de dados. Um capítulo por schema, organizado por domínio funcional. Para cada tabela: o que representa, quando é criada e alterada, todos os atributos, as restrições e os relacionamentos.</p>`));

  for (const s of schemas) {
    const info = schemaInfo(s);
    out.push(heading(1, `Schema ${s}`, { id: `cap-${s}`, sub: esc(productOf(s)) }));
    out.push(heading(2, "Visão geral"));
    out.push(paras(info.resumo ?? "Sem descrição disponível."));
    const ts = tablesOf(s);
    out.push(`<table class="grid compact"><thead><tr><th>Domínio</th><th>Tabelas</th></tr></thead><tbody>
      ${domainsBySchema.get(s).map((dom) => `<tr><td><a href="#mer-${s}-${slug(dom.nome)}">${esc(dom.nome)}</a></td><td>${dom.tabelas.map((n) => `<a href="#${tableId(fqn(s, n))}"><code>${n}</code></a>`).join(", ")}</td></tr>`).join("\n")}
    </tbody></table>
    <p class="small">${ts.filter((t) => !isView(t)).length} tabelas · ${ts.filter(isView).length} views · ${fks.filter((f) => f.sourceSchema === s).length} FKs declaradas neste schema · ${fks.filter((f) => f.targetSchema === s && f.sourceSchema !== s).length} FKs de outros schemas apontando para cá.${conceptual.get(s) ? ` DER conceitual: ${pageLink(conceptual.get(s).anchor, "Figura")}.` : ""}</p>`);

    for (const dom of domainsBySchema.get(s)) {
      const d = logical.get(dom);
      out.push(heading(2, dom.nome, { id: `mer-${s}-${slug(dom.nome)}` }));
      if (dom.descricao) out.push(paras(dom.descricao));
      out.push(`<p class="small">DER lógico deste domínio: ${pageLink(d.anchor, "diagrama")}.</p>`);
      for (const n of dom.tabelas) out.push(tableEntry(fqn(s, n)));
    }
  }

  // ---------------- Apêndices
  appendix = true;
  counters[0] = 0;
  out.push(`<section class="part appendix-part"><h1 id="apendices">${marker("apendices")}<span class="kicker">Apêndices</span>Referências de apoio</h1><p class="part-intro">Referências entre schemas, tipos enumerados e índice alfabético de tabelas.</p></section>`);
  toc.push({ id: "apendices", level: 0, num: "", title: "Apêndices", inToc: true });

  out.push(heading(1, "Referências entre schemas"));
  out.push(`<p>Chaves estrangeiras cuja tabela de origem e tabela referenciada estão em schemas diferentes. Pela regra de arquitetura, produtos referenciam <code>shared</code> (e <code>auth.users</code>). Referências entre schemas de produtos diferentes são exceções e estão destacadas.</p>`);
  const crossGroups = new Map();
  for (const f of crossFks) {
    const k = `${f.sourceSchema} → ${f.targetSchema}`;
    if (!crossGroups.has(k)) crossGroups.set(k, []);
    crossGroups.get(k).push(f);
  }
  const allowed = (f) => ["shared", "auth"].includes(f.targetSchema) || f.sourceSchema === "public";
  out.push(`<table class="grid compact fixed xref"><thead><tr><th>Direção</th><th class="r">FKs</th><th>Tabela de origem (colunas) → tabela referenciada</th></tr></thead><tbody>
  ${[...crossGroups.entries()].sort().map(([k, list]) => `<tr${list.some((f) => !allowed(f)) ? ' class="warn"' : ""}><td><code>${k}</code></td><td class="r">${list.length}</td><td>${
    k.endsWith("→ auth") ? summarizeAuth(list) : list.map((f) => `<code>${f.sourceTable}</code> (${f.sourceColumns.join(", ")}) → <code>${f.targetTable}</code>`).join("; ")
  }</td></tr>`).join("\n")}
  </tbody></table>`);

  out.push(heading(1, "Tipos enumerados"));
  out.push(`<p>Enums do PostgreSQL definidos nos schemas documentados, com os valores na ordem declarada e as colunas que os usam.</p>`);
  out.push(`<table class="grid compact fixed enums"><thead><tr><th>Enum</th><th>Valores</th><th>Usado em</th></tr></thead><tbody>
  ${enums.map((e) => {
    // format_type() só qualifica tipos fora do search_path: tipos de public vêm sem schema.
    const matches = (type) => {
      const base = type.replace(/\[\]$/, "");
      return base.includes(".") ? base === `${e.schema}.${e.name}` : e.schema === "public" && base === e.name;
    };
    const users = catalog.tables.flatMap((t) => t.columns.filter((c) => matches(c.type)).map((c) => `<a href="#${tableId(fqn(t.schema, t.name))}"><code>${t.schema}.${t.name}.${c.name}</code></a>`));
    return `<tr><td><code>${e.schema}.${e.name}</code></td><td>${(e.values ?? []).map((v) => `<code>${esc(v)}</code>`).join(" ")}</td><td>${users.join("<br>") || "—"}</td></tr>`;
  }).join("\n")}
  </tbody></table>`);

  out.push(heading(1, "Índice de tabelas"));
  out.push(`<div class="index">${[...catalog.tables].sort((a, b) => a.name.localeCompare(b.name) || a.schema.localeCompare(b.schema)).map((t) => {
    const key = fqn(t.schema, t.name);
    const id = tableId(key);
    return `<div class="ix"><a href="#${id}"><code>${t.name}</code></a> <span class="ix-s">${t.schema}${isView(t) ? " · view" : ""}</span><span class="ix-n">${esc(desc.tabelas[key]?.nome_negocio ?? "")}</span><span class="ix-p">${pageRef(id)}</span></div>`;
  }).join("\n")}</div>`);

  return out.join("\n");
}

function summarizeAuth(list) {
  const bySchemaTable = new Map();
  for (const f of list) {
    const k = f.sourceTable;
    bySchemaTable.set(k, [...(bySchemaTable.get(k) ?? []), f.sourceColumns.join(", ")]);
  }
  return `<span class="small">${[...bySchemaTable.entries()].map(([t, cols]) => `<code>${t}</code> (${cols.join(", ")})`).join("; ")} → <code>users</code></span>`;
}

function tableEntry(key) {
  const t = tables.get(key);
  const d = desc.tabelas[key] ?? {};
  const id = tableId(key);
  const out = [];
  const kind = isView(t) ? (t.kind === "m" ? "view materializada" : "view") : "tabela";
  const pkCols = t.columns.filter((c) => c.pk).map((c) => c.name);
  out.push(`<section class="entity">`);
  out.push(heading(3, key, { id, inToc: false, sub: d.nome_negocio ? `— ${esc(d.nome_negocio)}` : "", cls: "entity-title" }));
  out.push(`<div class="badges"><span class="badge">${kind}</span>${!isView(t) ? `<span class="badge ${t.rls ? "ok" : "warn"}">RLS ${t.rls ? "ativo" : "inativo"}</span>` : ""}<span class="badge">${t.columns.length} atributos</span>${pkCols.length ? `<span class="badge">PK: ${pkCols.join(", ")}</span>` : ""}</div>`);
  if (d.resumo) out.push(`<p class="lead">${inline(d.resumo)}</p>`);
  if (d.descricao) out.push(paras(d.descricao));
  if (!d.resumo && !d.descricao) out.push(`<p class="muted">${t.description ? inline(t.description) : "Sem descrição de negócio cadastrada."}</p>`);

  out.push(`<table class="attrs"><thead><tr><th>Atributo</th><th>Tipo</th><th class="c">Nulo</th><th class="c">Chave</th><th>Descrição</th></tr></thead><tbody>`);
  for (const c of t.columns) {
    const fk = fkOfColumn(key, c.name);
    const keys = [c.pk ? "PK" : "", fk ? "FK" : "", !c.pk && isUniqueColumn(t, c.name) ? "UK" : ""].filter(Boolean).join(" ");
    const def = c.default && !/^gen_random_uuid\(\)$/.test(c.default) ? `<span class="def">padrão: <code>${esc(cleanSql(c.default).slice(0, 80))}</code></span>` : "";
    const ref = fk ? `<span class="ref">→ <a href="#${tableId(fqn(fk.targetSchema, fk.targetTable))}">${fqn(fk.targetSchema, fk.targetTable)}</a></span>` : "";
    out.push(`<tr><td class="an">${esc(c.name)}</td><td class="at">${esc(shortType(c.type))}</td><td class="c">${c.nullable ? "sim" : "não"}</td><td class="c k">${keys}</td><td>${inline(columnDescription(key, c))}${ref}${def}</td></tr>`);
  }
  out.push(`</tbody></table>`);

  const from = fksFrom.get(key) ?? [];
  const to = fksTo.get(key) ?? [];
  if (from.length || to.length) {
    out.push(`<div class="rels"><div class="rels-title">Relacionamentos</div><ul>`);
    for (const f of from) {
      const target = fqn(f.targetSchema, f.targetTable);
      const card = f.oneToOne ? "1:1" : "N:1";
      out.push(`<li><span class="card">${card}</span> referencia <a href="#${tableId(target)}"><code>${target}</code></a> por <code>${f.sourceColumns.join(", ")}</code> · ${f.sourceOptional ? "opcional" : "obrigatório"}${ON_DELETE_TXT[f.onDelete] ? ` · ${ON_DELETE_TXT[f.onDelete]} (<code>${ON_DELETE[f.onDelete]}</code>)` : ""}</li>`);
    }
    for (const f of to) {
      const source = fqn(f.sourceSchema, f.sourceTable);
      const card = f.oneToOne ? "1:1" : "1:N";
      out.push(`<li><span class="card in">${card}</span> é referenciada por <a href="#${tableId(source)}"><code>${source}</code></a>.<code>${f.sourceColumns.join(", ")}</code></li>`);
    }
    out.push(`</ul></div>`);
  }

  const cons = [];
  for (const u of t.uniques ?? []) cons.push(`<code>UNIQUE (${u.join(", ")})</code>`);
  for (const i of t.uniqueIndexes ?? []) cons.push(`<code>${esc(i.replace(/^CREATE UNIQUE INDEX (\S+) ON \S+ USING btree /, "UNIQUE INDEX $1 "))}</code>`);
  for (const c of t.checks ?? []) cons.push(`<code>${esc(cleanSql(c))}</code>`);
  if (cons.length) out.push(`<div class="cons"><div class="rels-title">Restrições</div>${cons.map((c) => `<div>${c}</div>`).join("")}</div>`);
  if (t.viewDef) out.push(`<div class="cons"><div class="rels-title">Definição da view</div><pre>${esc(t.viewDef.trim().slice(0, 1500))}${t.viewDef.length > 1500 ? "\n…" : ""}</pre></div>`);
  out.push(`</section>`);
  return out.join("\n");
}

function renderToc() {
  return toc.filter((e) => e.inToc).map((e) => {
    const cls = e.level === 0 ? "toc-part" : `toc-l${e.level}`;
    return `<a class="toc-row ${cls}" href="#${e.id}"><span class="toc-num">${esc(e.num)}</span><span class="toc-t">${esc(e.title)}</span><span class="toc-dots"></span><span class="toc-p">${pageRef(e.id)}</span></a>`;
  }).join("\n");
}

// ---------------------------------------------------------------------------
// HTML + CSS
// ---------------------------------------------------------------------------
const CSS = `
@page { size: A4; margin: 17mm 16mm 18mm 16mm; }
@page landscape { size: A4 landscape; margin: 12mm 12mm 14mm 12mm; }
@page portraitdg { size: A4; margin: 17mm 16mm 18mm 16mm; }
@page cover { size: A4; margin: 0; }
:root { --ink: #20242c; --muted: #5b6470; --line: #d9dde3; --soft: #f5f6f8; --accent: #da622f; --accent-soft: #fff4ee; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { font-family: 'Noto Sans', 'DejaVu Sans', sans-serif; font-size: 9.4pt; line-height: 1.5; color: var(--ink); }
code, pre, .an, .at { font-family: 'Noto Sans Mono', 'DejaVu Sans Mono', monospace; }
code { font-size: 0.88em; background: var(--soft); padding: 0 0.25em; border-radius: 2px; }
a { color: inherit; text-decoration: none; }
p { margin: 0 0 0.6em; }
ul { margin: 0 0 0.8em; padding-left: 1.2em; }
ul.spaced li { margin-bottom: 0.45em; }
.small { font-size: 8.2pt; color: var(--muted); }
.muted { color: var(--muted); font-style: italic; }
.mk { position: absolute; font-size: 3px; color: #fff; line-height: 1; white-space: nowrap; text-transform: none; letter-spacing: 0; }

/* capa */
.cover { page: cover; height: 297mm; position: relative; overflow: hidden; break-after: page; }
.cover-band { position: absolute; left: 0; top: 0; bottom: 0; width: 14mm; background: var(--accent); }
.cover-inner { position: absolute; left: 34mm; right: 22mm; top: 62mm; }
.cover-kicker { font-size: 10pt; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent); font-weight: 700; }
.cover-title { font-size: 30pt; line-height: 1.15; margin: 6mm 0 4mm; font-weight: 700; }
.cover-subtitle { font-size: 14pt; color: var(--muted); line-height: 1.4; }
.cover-stats { display: flex; gap: 9mm; margin: 22mm 0 16mm; padding: 7mm 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.cover-stats div { display: flex; flex-direction: column; }
.cover-stats b { font-size: 20pt; line-height: 1.1; }
.cover-stats span { font-size: 8pt; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
.cover-meta { border-collapse: collapse; font-size: 8.8pt; }
.cover-meta th { text-align: left; color: var(--muted); font-weight: 600; padding: 1.2mm 6mm 1.2mm 0; vertical-align: top; white-space: nowrap; }
.cover-meta td { padding: 1.2mm 0; }

/* sumário */
.toc { break-after: page; }
.toc-title { font-size: 20pt; margin: 0 0 6mm; }
.toc-row { display: flex; align-items: baseline; gap: 2mm; padding: 0.55mm 0; }
.toc-num { flex: none; min-width: 11mm; color: var(--muted); }
.toc-t { flex: none; max-width: 140mm; }
.toc-dots { flex: 1; border-bottom: 1px dotted #b7bdc6; transform: translateY(-1mm); min-width: 4mm; }
.toc-p { flex: none; min-width: 8mm; text-align: right; font-variant-numeric: tabular-nums; }
.toc-part { font-weight: 700; margin-top: 3.5mm; font-size: 10.2pt; }
.toc-part .toc-num { color: var(--accent); min-width: 20mm; }
.toc-l1 { font-weight: 600; margin-top: 1.2mm; }
.toc-l2 { padding-left: 8mm; font-size: 8.8pt; }
.toc-l3 { padding-left: 16mm; font-size: 8.3pt; color: #3a404a; }

/* partes e títulos */
.part { break-before: page; break-after: page; padding-top: 70mm; }
.part h1 { font-size: 26pt; line-height: 1.2; margin: 0 0 6mm; }
.part .kicker { display: block; font-size: 11pt; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent); margin-bottom: 3mm; }
.part-intro { font-size: 11pt; color: var(--muted); max-width: 140mm; }
h2 { font-size: 17pt; margin: 0 0 4mm; padding-bottom: 2mm; border-bottom: 2px solid var(--accent); break-before: page; break-after: avoid; }
h2 .sub { font-size: 11pt; color: var(--muted); font-weight: 400; margin-left: 2mm; }
h3 { font-size: 12.5pt; margin: 6mm 0 2.5mm; break-after: avoid; }
h4 { font-size: 10.5pt; margin: 5mm 0 2mm; break-after: avoid; }
h4.tight { margin: 4mm 0 1mm; color: var(--muted); font-weight: 600; font-size: 9.5pt; }
h5.plain { font-size: 9.6pt; margin: 4mm 0 1.5mm; }
.num { color: var(--accent); font-variant-numeric: tabular-nums; margin-right: 1.5mm; }

/* tabelas genéricas */
table { border-collapse: collapse; width: 100%; margin: 2mm 0 4mm; }
table.grid th, table.grid td, table.symbols th, table.symbols td { border-bottom: 1px solid var(--line); padding: 1.6mm 2mm; text-align: left; vertical-align: top; }
table.grid thead th, table.symbols th { background: var(--soft); font-size: 8.2pt; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
table.grid.compact td, table.grid.compact th { padding: 1.1mm 1.8mm; font-size: 8.4pt; }
table.grid tr.warn td { background: #fff7e6; }
table.schemas td:nth-child(1) { white-space: nowrap; }
table.fixed { table-layout: fixed; }
table.xref th:nth-child(1) { width: 34mm; } table.xref th:nth-child(2) { width: 12mm; }
table.enums th:nth-child(1) { width: 44mm; } table.enums th:nth-child(3) { width: 62mm; }
table.enums td:nth-child(2) code { display: inline-block; margin: 0 0.6mm 0.6mm 0; }
table.schemas td:nth-child(2) { width: 32mm; }
th.r, td.r { text-align: right !important; font-variant-numeric: tabular-nums; }
table.kv th { text-align: left; width: 38mm; vertical-align: top; padding: 1.6mm 3mm 1.6mm 0; border-bottom: 1px solid var(--line); }
table.kv td { padding: 1.6mm 0; border-bottom: 1px solid var(--line); }
.sym { font-family: 'Noto Sans Mono', monospace; white-space: nowrap; }
tr { break-inside: avoid; }
thead { display: table-header-group; }

/* diagramas */
.diagram-page { break-before: page; break-after: page; display: flex; flex-direction: column; }
.diagram-page.landscape { page: landscape; height: 183mm; }
.diagram-page.portrait { page: portraitdg; height: 261mm; }
.diagram-head { padding-bottom: 1.5mm; border-bottom: 1px solid var(--line); margin-bottom: 3mm; flex: none; }
.diagram-head h3, .diagram-head h4 { margin: 0; font-size: 11.5pt; }
.diagram-head h3.in-diagram { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-bottom: 0.8mm; }
.diagram-body { flex: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.diagram-body svg { display: block; flex: none; }
.diagram-caption { flex: none; font-size: 7.8pt; color: var(--muted); border-top: 1px solid var(--line); padding-top: 1.5mm; margin-top: 2mm; }
.diagram-error { color: #b42318; }
figure.inline-diagram { margin: 3mm 0 4mm; text-align: center; break-inside: avoid; }
figure.inline-diagram svg { display: inline-block; }
figcaption { font-size: 7.8pt; color: var(--muted); margin-top: 1mm; }
svg .tbl, .tbl { font-size: 10px; color: #6b7480; font-family: 'Noto Sans Mono', monospace; }

/* entidades do MER */
.entity { margin: 0 0 7mm; padding-top: 1mm; }
h4.entity-title { font-size: 10.6pt; margin: 6mm 0 1.2mm; padding: 1.8mm 2.5mm; background: var(--soft); border-left: 3px solid var(--accent); break-after: avoid; }
h4.entity-title .sub { font-weight: 400; color: var(--muted); font-family: 'Noto Sans', sans-serif; }
.badges { margin: 0 0 2mm; break-after: avoid; }
.badge { display: inline-block; font-size: 7.2pt; padding: 0.2mm 1.8mm; border: 1px solid var(--line); border-radius: 8px; margin-right: 1.2mm; color: var(--muted); }
.badge.ok { border-color: #a6d4b5; color: #1f7a3d; }
.badge.warn { border-color: #f0c27a; color: #9a5b00; }
.lead { font-weight: 600; }
table.attrs { font-size: 7.9pt; margin: 2mm 0 2.5mm; table-layout: fixed; }
table.attrs td, table.grid td, table.kv td { overflow-wrap: anywhere; }
table.attrs th { background: #eef0f3; text-align: left; padding: 1.1mm 1.6mm; font-size: 7.2pt; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
table.attrs td { padding: 1mm 1.6mm; border-bottom: 1px solid #e8ebef; vertical-align: top; }
table.attrs tbody tr:nth-child(even) td { background: #fafbfc; }
table.attrs .an { font-weight: 600; white-space: nowrap; font-size: 7.6pt; }
table.attrs .at { color: #4a5260; font-size: 7.3pt; white-space: nowrap; }
table.attrs th:nth-child(1), table.attrs td:nth-child(1) { width: 36mm; white-space: normal; }
table.attrs th:nth-child(2), table.attrs td:nth-child(2) { width: 26mm; white-space: normal; }
table.attrs th:nth-child(3), table.attrs td:nth-child(3) { width: 10mm; }
table.attrs th:nth-child(4), table.attrs td:nth-child(4) { width: 14mm; }
th.c, td.c { text-align: center !important; }
td.k { font-weight: 700; color: var(--accent); font-size: 7pt; }
.ref, .def { display: block; font-size: 7.1pt; color: var(--muted); }
.ref a { text-decoration: underline; text-decoration-color: #c9ced6; }
.rels, .cons { font-size: 7.9pt; margin: 1.5mm 0; }
.rels ul { margin: 0.5mm 0 0; padding-left: 0; list-style: none; }
.rels li { margin: 0.4mm 0; break-inside: avoid; }
.rels-title { font-weight: 700; font-size: 7.4pt; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); margin-bottom: 0.6mm; }
.card { display: inline-block; min-width: 9mm; text-align: center; font-weight: 700; font-size: 7pt; color: #fff; background: var(--ink); border-radius: 2px; margin-right: 1.2mm; }
.card.in { background: #8a929d; }
.cons div { margin: 0.4mm 0; overflow-wrap: anywhere; }
.cons code { font-size: 7.2pt; background: none; padding: 0; }
.cons pre { font-size: 6.8pt; background: var(--soft); padding: 2mm; white-space: pre-wrap; word-break: break-word; margin: 0.5mm 0; }

/* índice */
.index { column-count: 2; column-gap: 8mm; font-size: 7.8pt; }
.ix { display: flex; gap: 1.5mm; align-items: baseline; break-inside: avoid; padding: 0.3mm 0; border-bottom: 1px dotted #e1e4e8; }
.ix code { background: none; padding: 0; font-weight: 600; }
.ix-s { color: var(--muted); font-size: 7pt; flex: none; }
.ix-n { flex: 1; color: #3a404a; font-size: 7.2pt; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ix-p { flex: none; min-width: 6mm; text-align: right; }
`;

const FOOTER = `<div style="width:100%;font-family:'Noto Sans',sans-serif;font-size:7pt;color:#8a929d;padding:0 12mm;display:flex;justify-content:space-between;">
  <span>BRL Labs · Banco de dados · MER e DER</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;

function buildHtml() {
  const body = buildBody();
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Banco de Dados BRL Labs — MER e DER</title><style>${CSS}</style></head><body>${body.replace("@@TOC@@", renderToc())}</body></html>`;
}

async function printPdf(browser, html, file) {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: file,
    preferCSSPageSize: true,
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate: FOOTER,
    outline: true,
    tagged: true,
  });
  await page.close();
}

function findChrome() {
  const candidates = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].filter(Boolean);
  return candidates.find((c) => fs.existsSync(c));
}

function readPageMarkers(file) {
  try {
    const text = execFileSync("pdftotext", ["-enc", "UTF-8", file, "-"], { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
    const map = {};
    text.split("\f").forEach((pageText, i) => {
      for (const m of pageText.replace(/\s+/g, "").matchAll(/QZ(.+?)ZQ/g)) map[m[1]] ??= i + 1;
    });
    return map;
  } catch {
    console.warn("pdftotext indisponível: o sumário sai sem números de página.");
    return null;
  }
}

// O rodapé do Chrome sai em todas as páginas; a capa é impressa à parte, sem rodapé, e
// substitui a 1ª página. As demais páginas (links, marcadores) não mudam.
async function replaceCover(browser) {
  const page = await browser.newPage();
  const cover = buildBody().match(/<section class="cover">[\s\S]*?<\/section>/)[0];
  await page.setContent(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${cover}</body></html>`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const coverBytes = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  await page.close();
  const doc = await PDFDocument.load(fs.readFileSync(PDF_OUT));
  const [coverPage] = await doc.copyPages(await PDFDocument.load(coverBytes), [0]);
  doc.removePage(0);
  doc.insertPage(0, coverPage);
  doc.setTitle("Banco de Dados da Plataforma BRL Labs — MER e DER");
  doc.setAuthor("BRL Labs");
  doc.setSubject("Modelo Entidade-Relacionamento (MER) e Diagramas Entidade-Relacionamento (DER) do banco Supabase");
  doc.setLanguage("pt-BR");
  fs.writeFileSync(PDF_OUT, await doc.save());
}

// ---------------------------------------------------------------------------
const executablePath = findChrome();
if (!executablePath) {
  console.error("Chrome/Chromium não encontrado. Instale o Google Chrome ou defina CHROME_PATH.");
  process.exit(1);
}
const browser = await chromium.launch({ executablePath, headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"] });
try {
  console.log(`Renderizando ${diagrams.length} diagramas...`);
  await renderDiagrams(browser);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmp = path.join(os.tmpdir(), `der-pass1-${process.pid}.pdf`);
  console.log("1ª passada (paginação)...");
  await printPdf(browser, buildHtml(), tmp);
  pageOf = readPageMarkers(tmp);
  fs.rmSync(tmp, { force: true });
  if (pageOf) {
    const missing = toc.filter((e) => !pageOf[e.id]).length;
    if (missing) warnings.push(`${missing} título(s) sem página identificada no sumário: ${toc.filter((e) => !pageOf[e.id]).map((e) => e.id).slice(0, 12).join(", ")}`);
  }
  markers = false;
  console.log("2ª passada (PDF final)...");
  await printPdf(browser, buildHtml(), PDF_OUT);
  await replaceCover(browser);
} finally {
  await browser.close();
}
if (warnings.length) {
  console.warn(`\n${warnings.length} aviso(s):`);
  for (const w of warnings.slice(0, 80)) console.warn(`  - ${w}`);
  if (warnings.length > 80) console.warn(`  ... e mais ${warnings.length - 80}`);
}
console.log(`\nPDF gerado em ${path.relative(ROOT, PDF_OUT)}`);
