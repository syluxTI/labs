// Gera Documentation/PDF/** a partir de Documentation/** (Markdown + openapi.yaml),
// preservando a mesma estrutura de pastas. Diagramas Mermaid são renderizados.
//
// Uso:   npm run docs:pdf                 (padrão: ./Documentation)
//        node scripts/docs-pdf.mjs <pasta>
// Requer Google Chrome/Chromium instalado. Caminho detectado automaticamente
// ou informado em CHROME_PATH (ex.: CHROME_PATH=/usr/bin/chromium npm run docs:pdf).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { Marked } from "marked";
import { gfmHeadingId } from "marked-gfm-heading-id";
import yaml from "js-yaml";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const DOC_ROOT = path.resolve(process.argv[2] ?? "Documentation");
const OUT_ROOT = path.join(DOC_ROOT, "PDF");
const MERMAID_JS = require.resolve("mermaid/dist/mermaid.min.js");

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ].filter(Boolean);
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) {
    console.error("Chrome/Chromium não encontrado. Instale o Google Chrome ou defina CHROME_PATH.");
    process.exit(1);
  }
  return found;
}

if (!fs.existsSync(DOC_ROOT)) {
  console.error(`Pasta não encontrada: ${DOC_ROOT}`);
  process.exit(1);
}

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function makeMarked() {
  const m = new Marked({ gfm: true, breaks: false });
  m.use(gfmHeadingId());
  m.use({
    renderer: {
      code({ text, lang }) {
        if (lang === "mermaid") return `<pre class="mermaid">${esc(text)}</pre>\n`;
        return `<pre><code>${esc(text)}</code></pre>\n`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        return `<a href="${esc(rewriteHref(href))}"${title ? ` title="${esc(title)}"` : ""}>${inner}</a>`;
      },
    },
  });
  return m;
}

// .md -> .pdf ; openapi.yaml / index.html -> openapi.pdf
function rewriteHref(href) {
  if (!href || /^(https?:|mailto:|#)/.test(href)) return href;
  const [p, anchor] = href.split("#");
  let np = p;
  if (/\.md$/i.test(p)) np = p.replace(/\.md$/i, ".pdf");
  else if (/(^|\/)openapi\.ya?ml$/i.test(p)) np = p.replace(/openapi\.ya?ml$/i, "openapi.pdf");
  else if (/(^|\/)api\/index\.html$/i.test(p) || /^index\.html$/i.test(p)) np = p.replace(/index\.html$/i, "openapi.pdf");
  else if (/(^|\/)api\/$/.test(p)) np = p + "openapi.pdf";
  else if (/(^|\/)[^/.]+\/$/.test(p)) np = p + "README.pdf";
  return anchor ? `${np}#${anchor}` : np;
}

const CSS = `
@page { size: A4; margin: 18mm 14mm 18mm 14mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: "Noto Sans", "Liberation Sans", "Noto Color Emoji", sans-serif; font-size: 10.2pt; line-height: 1.5; color: #1f2328; margin: 0; }
h1, h2, h3, h4 { font-weight: 700; line-height: 1.25; break-after: avoid; page-break-after: avoid; color: #0b2545; }
h1 { font-size: 21pt; border-bottom: 3px solid #0b2545; padding-bottom: 6px; margin: 0 0 14px; }
h2 { font-size: 15pt; border-bottom: 1px solid #d0d7de; padding-bottom: 4px; margin: 26px 0 10px; }
h3 { font-size: 12.5pt; margin: 20px 0 8px; }
h4 { font-size: 11pt; margin: 16px 0 6px; }
p, ul, ol { margin: 0 0 9px; }
ul, ol { padding-left: 22px; }
li { margin: 2px 0; }
a { color: #0550ae; text-decoration: none; }
code { font-family: "Liberation Mono", "DejaVu Sans Mono", monospace; font-size: 8.6pt; background: #eff1f3; padding: 1px 4px; border-radius: 4px; overflow-wrap: anywhere; }
pre { background: #f6f8fa; border: 1px solid #d0d7de; border-radius: 6px; padding: 9px 11px; white-space: pre-wrap; word-break: break-word; break-inside: avoid; }
pre code { background: none; padding: 0; font-size: 8.4pt; }
blockquote { margin: 0 0 12px; padding: 7px 12px; border-left: 4px solid #3b82f6; background: #eef4ff; color: #24292f; break-inside: avoid; }
blockquote p:last-child { margin-bottom: 0; }
table { border-collapse: collapse; width: 100%; margin: 6px 0 14px; font-size: 8.8pt; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 1px solid #d0d7de; padding: 5px 7px; vertical-align: top; text-align: left; word-break: normal; overflow-wrap: break-word; hyphens: manual; }
th { background: #0b2545; color: #fff; font-weight: 600; }
tr:nth-child(even) td { background: #f6f8fa; }
hr { border: 0; border-top: 1px solid #d0d7de; margin: 20px 0; }
pre.mermaid { background: #fff; border: 1px solid #d0d7de; text-align: center; white-space: pre; }
pre.mermaid svg { display: inline-block; }
.method { display: inline-block; font-weight: 700; color: #fff; background: #1f883d; border-radius: 4px; padding: 1px 7px; font-size: 9pt; margin-right: 6px; }
.method.get { background: #0969da; } .method.delete { background: #cf222e; } .method.put, .method.patch { background: #9a6700; }
.endpoint { border: 1px solid #d0d7de; border-radius: 8px; padding: 10px 14px; margin: 14px 0 18px; }
.endpoint h3 { margin-top: 0; font-family: "Liberation Mono", monospace; font-size: 11pt; word-break: break-all; }
.auth { background: #fff8c5; border: 1px solid #d4a72c; border-radius: 6px; padding: 5px 9px; margin: 6px 0 10px; font-size: 9pt; }
.muted { color: #57606a; }
td code, th code { overflow-wrap: break-word; }
.cover-meta { color: #57606a; font-size: 9pt; margin-bottom: 18px; }
`;

function pageHtml(title, bodyHtml) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${bodyHtml}</body></html>`;
}

// ───────────── OpenAPI → HTML ─────────────
function openapiHtml(spec, md) {
  const schemas = spec.components?.schemas ?? {};
  const resolve = (s) => {
    let guard = 0;
    while (s && s.$ref && guard++ < 20) s = schemas[s.$ref.split("/").pop()] ?? {};
    return s ?? {};
  };
  const refName = (s) => (s && s.$ref ? s.$ref.split("/").pop() : null);
  const inline = (t) => md.parseInline(String(t ?? ""));
  const typeOf = (s0) => {
    const s = resolve(s0);
    if (s.oneOf || s.anyOf) return (s.oneOf || s.anyOf).map(typeOf).join(" | ");
    if (s.type === "array") return `array&lt;${typeOf(s.items || {})}&gt;`;
    let t = s.type || (s.properties ? "object" : "any");
    if (s.format) t += ` (${esc(s.format)})`;
    if (s.nullable) t += " | null";
    return t;
  };
  const constraints = (s0) => {
    const s = resolve(s0);
    const c = [];
    if (s.enum) c.push("valores: " + s.enum.map((v) => `<code>${esc(JSON.stringify(v))}</code>`).join(", "));
    for (const [k, lbl] of [["minimum", "mín"], ["maximum", "máx"], ["minLength", "tam. mín"], ["maxLength", "tam. máx"], ["minItems", "itens mín"], ["maxItems", "itens máx"], ["pattern", "padrão"], ["default", "padrão"]])
      if (s[k] !== undefined) c.push(`${lbl}: <code>${esc(typeof s[k] === "object" ? JSON.stringify(s[k]) : s[k])}</code>`);
    if (s.example !== undefined) c.push(`ex.: <code>${esc(typeof s.example === "object" ? JSON.stringify(s.example) : s.example)}</code>`);
    return c.join(" · ");
  };
  // Achata o schema em linhas (campo, tipo, obrigatório, descrição)
  function rows(s0, prefix = "", depth = 0, seen = new Set()) {
    const out = [];
    const name = refName(s0);
    if (name) { if (seen.has(name) || depth > 5) return out; seen = new Set(seen).add(name); }
    const s = resolve(s0);
    const variants = s.oneOf || s.anyOf;
    if (variants && !s.properties) {
      variants.forEach((v, i) => {
        const vs = resolve(v);
        if (vs.properties || vs.allOf) {
          out.push({ field: `${prefix || "(corpo)"} — opção ${i + 1}`, type: typeOf(v), req: "", desc: inline(vs.description || v.description || "") });
          out.push(...rows(v, prefix, depth + 1, seen));
        }
      });
      return out;
    }
    if (s.allOf) { for (const part of s.allOf) out.push(...rows(part, prefix, depth + 1, seen)); }
    const props = s.properties || {};
    const req = new Set(s.required || []);
    for (const [k, p0] of Object.entries(props)) {
      const p = resolve(p0);
      const full = prefix ? `${prefix}.${k}` : k;
      const desc = [p0.description || p.description ? inline(p0.description || p.description) : "", constraints(p0)].filter(Boolean).join("<br>");
      out.push({ field: full, type: typeOf(p0), req: req.has(k) ? "sim" : "", desc });
      if (p.type === "array" && p.items) {
        const it = resolve(p.items);
        if (it.properties || it.oneOf || it.allOf) out.push(...rows(p.items, `${full}[]`, depth + 1, seen));
      } else if (p.properties || p.allOf || ((p.oneOf || p.anyOf) && (p.oneOf || p.anyOf).some((v) => resolve(v).properties))) {
        out.push(...rows(p0, full, depth + 1, seen));
      }
    }
    if (s.additionalProperties && typeof s.additionalProperties === "object") {
      out.push({ field: `${prefix ? prefix + "." : ""}{chave}`, type: typeOf(s.additionalProperties), req: "", desc: inline(s.additionalProperties.description || "") });
    }
    return out;
  }
  function schemaBlock(s0) {
    if (!s0) return "";
    const s = resolve(s0);
    const name = refName(s0);
    let html = "";
    if (name) html += `<p class="muted">Schema: <code>${esc(name)}</code></p>`;
    if (s.description && !s.properties && !s.oneOf) html += `<p>${inline(s.description)}</p>`;
    const r = rows(s0);
    if (r.length) {
      html += `<table><thead><tr><th style="width:28%">Campo</th><th style="width:17%">Tipo</th><th style="width:9%">Obrig.</th><th>Descrição</th></tr></thead><tbody>`;
      for (const x of r) html += `<tr><td><code>${esc(x.field)}</code></td><td>${x.type}</td><td>${x.req}</td><td>${x.desc}</td></tr>`;
      html += `</tbody></table>`;
    } else {
      html += `<p>Tipo: ${typeOf(s0)}${constraints(s0) ? " · " + constraints(s0) : ""}</p>`;
    }
    return html;
  }
  const slug = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

  // agrupa por tag
  const byTag = new Map((spec.tags || []).map((t) => [t.name, []]));
  for (const [p, ops] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(ops)) {
      if (!op || typeof op !== "object" || !["get", "post", "put", "patch", "delete"].includes(method)) continue;
      const tag = op.tags?.[0] || "Outros";
      if (!byTag.has(tag)) byTag.set(tag, []);
      byTag.get(tag).push({ p, method, op });
    }
  }

  let h = `<h1>${esc(spec.info.title)}</h1>`;
  h += `<div class="cover-meta">OpenAPI ${esc(spec.openapi)} · versão ${esc(spec.info.version)} · gerado a partir de <code>Documentation/core/api/openapi.yaml</code></div>`;
  h += md.parse(spec.info.description || "");
  h += `<h2 id="servidores">Servidores</h2><table><thead><tr><th>URL</th><th>Descrição</th></tr></thead><tbody>`;
  for (const s of spec.servers || []) h += `<tr><td><code>${esc(s.url)}</code></td><td>${esc(s.description || "")}</td></tr>`;
  h += `</tbody></table>`;
  h += `<h2 id="autenticacao">Autenticação</h2><table><thead><tr><th>Esquema</th><th>Tipo</th><th>Descrição</th></tr></thead><tbody>`;
  for (const [k, v] of Object.entries(spec.components?.securitySchemes || {}))
    h += `<tr><td><code>${esc(k)}</code></td><td>${esc(v.type)}${v.scheme ? " / " + esc(v.scheme) : ""}${v.in ? " / header <code>" + esc(v.name) + "</code>" : ""}</td><td>${inline(v.description || "")}</td></tr>`;
  h += `</tbody></table>`;

  // índice
  h += `<h2 id="indice">Índice de endpoints</h2><table><thead><tr><th style="width:22%">Grupo</th><th>Endpoint</th><th style="width:38%">Resumo</th></tr></thead><tbody>`;
  for (const [tag, eps] of byTag) {
    for (const e of eps) {
      h += `<tr><td>${esc(tag)}</td><td><a href="#${slug(e.method + "-" + e.p)}"><span class="method ${e.method}">${e.method.toUpperCase()}</span><code>${esc(e.p)}</code></a></td><td>${inline(e.op.summary || "")}</td></tr>`;
    }
  }
  h += `</tbody></table>`;

  for (const [tag, eps] of byTag) {
    if (!eps.length) continue;
    const t = (spec.tags || []).find((x) => x.name === tag);
    h += `<h2 id="tag-${slug(tag)}">${esc(tag)}</h2>`;
    if (t?.description) h += `<p>${inline(t.description)}</p>`;
    for (const { p, method, op } of eps) {
      h += `<div class="endpoint"><h3 id="${slug(method + "-" + p)}"><span class="method ${method}">${method.toUpperCase()}</span>${esc(p)}</h3>`;
      if (op.summary) h += `<p><strong>${inline(op.summary)}</strong></p>`;
      if (op.operationId) h += `<p class="muted">operationId: <code>${esc(op.operationId)}</code></p>`;
      const sec = (op.security || []).map((o) => Object.keys(o).join(" + ")).join(" ou ") || "nenhuma";
      h += `<div class="auth"><strong>Autenticação:</strong> ${esc(sec)}${op["x-auth-rule"] ? ` — ${inline(op["x-auth-rule"])}` : ""}</div>`;
      if (op.description) h += md.parse(op.description);
      if (op.parameters?.length) {
        h += `<h4>Parâmetros</h4><table><thead><tr><th>Nome</th><th>Em</th><th>Tipo</th><th>Obrig.</th><th>Descrição</th></tr></thead><tbody>`;
        for (const prm0 of op.parameters) {
          const prm = prm0.$ref ? resolve(prm0) : prm0;
          h += `<tr><td><code>${esc(prm.name)}</code></td><td>${esc(prm.in)}</td><td>${prm.schema ? typeOf(prm.schema) : ""}</td><td>${prm.required ? "sim" : ""}</td><td>${inline(prm.description || "")}${prm.schema && constraints(prm.schema) ? "<br>" + constraints(prm.schema) : ""}</td></tr>`;
        }
        h += `</tbody></table>`;
      }
      if (op.requestBody) {
        h += `<h4>Corpo da requisição${op.requestBody.required ? " (obrigatório)" : ""}</h4>`;
        if (op.requestBody.description) h += `<p>${inline(op.requestBody.description)}</p>`;
        for (const [ct, c] of Object.entries(op.requestBody.content || {})) {
          h += `<p class="muted">Content-Type: <code>${esc(ct)}</code></p>` + schemaBlock(c.schema);
        }
      }
      if (op.responses) {
        h += `<h4>Respostas</h4>`;
        for (const [code, r] of Object.entries(op.responses)) {
          h += `<p><strong><code>${esc(code)}</code></strong> — ${inline(r.description || "")}</p>`;
          for (const [, c] of Object.entries(r.content || {})) if (c.schema) h += schemaBlock(c.schema);
        }
      }
      h += `</div>`;
    }
  }
  return h;
}

// ───────────── main ─────────────
function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (full !== OUT_ROOT) out.push(...walk(full)); }
    else out.push(full);
  }
  return out;
}

const md = makeMarked();
const jobs = [];
for (const f of walk(DOC_ROOT)) {
  const rel = path.relative(DOC_ROOT, f);
  if (f.endsWith(".md")) {
    const src = fs.readFileSync(f, "utf8");
    const title = (src.match(/^#\s+(.+)$/m) || [, rel])[1].replace(/[`*]/g, "");
    jobs.push({ rel, out: rel.replace(/\.md$/, ".pdf"), title, html: pageHtml(title, md.parse(src)) });
  } else if (/openapi\.ya?ml$/.test(f)) {
    const spec = yaml.load(fs.readFileSync(f, "utf8"));
    jobs.push({ rel, out: rel.replace(/\.ya?ml$/, ".pdf"), title: spec.info.title, html: pageHtml(spec.info.title, openapiHtml(spec, md)) });
  }
}

const browser = await chromium.launch({ executablePath: findChrome(), headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"] });
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "docs-pdf-"));
for (const j of jobs) {
  const outPath = path.join(OUT_ROOT, j.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const htmlPath = path.join(tmpDir, j.out.replace(/[\/]/g, "__") + ".html");
  fs.writeFileSync(htmlPath, j.html);
  // Janela com a largura útil do A4 (210 mm − 2×14 mm de margem ≈ 688 px), para que os
  // cálculos de largura (diagramas) usem a mesma largura da página impressa.
  const page = await browser.newPage({ viewport: { width: 688, height: 1000 } });
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  const nMermaid = await page.$$eval("pre.mermaid", (els) => els.length);
  if (nMermaid) {
    await page.addScriptTag({ path: MERMAID_JS });
    await page.evaluate(async () => {
      window.mermaid.initialize({ startOnLoad: false, theme: "default", securityLevel: "loose", fontFamily: "Noto Sans, sans-serif", flowchart: { useMaxWidth: true }, er: { useMaxWidth: true }, sequence: { useMaxWidth: true } });
      const els = [...document.querySelectorAll("pre.mermaid")];
      els.forEach((e) => (e.dataset.src = e.textContent));
      await window.mermaid.run({ nodes: els });
      // Fluxogramas horizontais muito largos ficam ilegíveis em A4: redesenha na vertical.
      for (const e of els) {
        const svg = e.querySelector("svg");
        const vb = svg?.viewBox?.baseVal;
        const src = e.dataset.src;
        if (vb && vb.width / vb.height > 2.6 && /^\s*flowchart\s+LR/.test(src)) {
          e.removeAttribute("data-processed");
          e.innerHTML = "";
          e.textContent = src.replace(/^(\s*flowchart\s+)LR/, "$1TB");
          await window.mermaid.run({ nodes: [e] });
          e.dataset.rotated = "1";
        }
      }
    });
    // Tamanho final: nunca maior que o natural, que a largura útil nem que a altura máxima da página.
    await page.evaluate(() => {
      for (const e of document.querySelectorAll("pre.mermaid")) {
        const svg = e.querySelector("svg");
        const vb = svg?.viewBox?.baseVal;
        if (!vb || !vb.width || !vb.height) continue;
        const contW = e.clientWidth - 24;
        const maxH = e.dataset.rotated ? 560 : 820;
        const w = Math.min(contW, vb.width, maxH * (vb.width / vb.height));
        svg.removeAttribute("width");
        svg.removeAttribute("height");
        svg.style.maxWidth = "none";
        svg.style.width = w + "px";
        svg.style.height = w * (vb.height / vb.width) + "px";
      }
    });
    const rotated = await page.$$eval("pre.mermaid[data-rotated]", (els) => els.length);
    if (rotated) console.log(`    ${rotated} fluxograma(s) redesenhado(s) na vertical`);
    const failed = await page.$$eval("pre.mermaid", (els) => els.filter((e) => !e.querySelector("svg")).length);
    if (failed) throw new Error(`${j.rel}: ${failed} diagrama(s) Mermaid não renderizaram`);
  }
  // Em tabelas, código só quebra em pontos naturais (/ _ - .), nunca no meio da palavra.
  await page.evaluate(() => {
    for (const c of document.querySelectorAll("td code, th code")) {
      if (c.children.length) continue;
      const parts = c.textContent.split(/(?<=[\/_.\-])/);
      if (parts.length < 2) continue;
      c.textContent = "";
      parts.forEach((t, i) => { if (i) c.appendChild(document.createElement("wbr")); c.appendChild(document.createTextNode(t)); });
    }
  });
  await page.evaluateHandle("document.fonts.ready");
  const footer = `<div style="font-family:'Noto Sans',sans-serif;font-size:7.5px;color:#6e7781;width:100%;padding:0 14mm;display:flex;justify-content:space-between;"><span>BRL Labs · Documentação · ${esc(j.title)}</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`;
  await page.pdf({
    path: outPath, format: "A4", printBackground: true, displayHeaderFooter: true,
    headerTemplate: "<span></span>", footerTemplate: footer,
    margin: { top: "16mm", bottom: "18mm", left: "14mm", right: "14mm" },
    tagged: true, outline: true,
  });
  await page.close();
  console.log(`OK  ${j.rel}  →  PDF/${j.out}  (mermaid: ${nMermaid})`);
}
await browser.close();
fs.rmSync(tmpDir, { recursive: true, force: true });
