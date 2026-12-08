// Extratores compartilhados do gerador de documentação de arquitetura.
// Ver scripts/docs-arquitetura.mjs.
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(process.env.DOCS_ROOT ?? ".");

export const read = (p) => {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return "";
  }
};
export const exists = (p) => fs.existsSync(p);
export const uniq = (a) => [...new Set(a)].sort();
export const lines = (s) => s.split(/\r?\n/);

export function walk(dir, test = () => true, out = []) {
  if (!exists(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (/^(node_modules|dist|coverage|\.git)$/.test(e.name)) continue;
      walk(p, test, out);
    } else if (test(p)) out.push(p);
  }
  return out;
}

export const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");
export const mdEsc = (s) =>
  String(s ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .replace(/</g, "&lt;");
export const code = (s) => (s ? "`" + String(s).replace(/`/g, "") + "`" : "—");
export const codeList = (arr, max = 0) => {
  if (!arr || !arr.length) return "—";
  const a = max && arr.length > max ? arr.slice(0, max) : arr;
  const extra = max && arr.length > max ? ` _+${arr.length - max}_` : "";
  return a.map((x) => code(x)).join(", ") + extra;
};

// ───────────────────────── comentário de cabeçalho ─────────────────────────
// O repo documenta no topo do arquivo (JSDoc ou bloco de //). É a melhor fonte
// de "pra que serve" que existe: foi escrita por quem fez o código.
export function headerDoc(src) {
  const s = src.replace(/^﻿/, "");
  const m = s.match(/^\s*\/\*\*?([\s\S]*?)\*\//);
  if (m) {
    return m[1]
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*\*\s?/, "").trimEnd())
      .join("\n")
      .trim();
  }
  const out = [];
  for (const l of lines(s)) {
    if (/^\s*$/.test(l) && !out.length) continue;
    if (/^\s*\/\//.test(l)) out.push(l.replace(/^\s*\/\/\s?/, ""));
    else break;
  }
  return out.join("\n").trim();
}

export function firstSentence(doc, limit = 260) {
  if (!doc) return "";
  const flat = doc.split(/\n\s*\n/)[0].replace(/\s*\n\s*/g, " ").trim();
  const dot = flat.search(/\.(\s|$)/);
  let s = dot > 40 ? flat.slice(0, dot + 1) : flat;
  if (s.length > limit) s = s.slice(0, limit - 1).replace(/\s+\S*$/, "") + "…";
  return s;
}

export function docAbove(src, index) {
  const before = src.slice(0, index);
  const m = before.match(/\/\*\*([\s\S]*?)\*\/\s*$/);
  if (m) {
    return m[1]
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*\*\s?/, "").trimEnd())
      .join("\n")
      .trim();
  }
  const ls = lines(before);
  const out = [];
  for (let i = ls.length - 1; i >= 0; i--) {
    const l = ls[i];
    if (/^\s*\/\//.test(l)) out.unshift(l.replace(/^\s*\/\/\s?/, ""));
    else if (/^\s*$/.test(l) && !out.length) continue;
    else break;
  }
  return out.join("\n").trim();
}

// ───────────────────────── extratores genéricos ─────────────────────────
export const all = (src, re, g = 1) => {
  const out = [];
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m;
  while ((m = r.exec(src))) if (m[g]) out.push(m[g]);
  return out;
};

export const RE = {
  env: /Deno\.env\.get\(\s*["'`]([A-Za-z0-9_]+)["'`]/g,
  viteEnv: /import\.meta\.env\.(VITE_[A-Z0-9_]+)/g,
  from: /\.from\(\s*["'`]([A-Za-z0-9_.]+)["'`]/g,
  rpc: /\.rpc\(\s*["'`]([A-Za-z0-9_]+)["'`]/g,
  schemaOpt: /schema:\s*["'`]([a-z_]+)["'`]/g,
  schemaCall: /\.schema\(\s*["'`]([a-z_]+)["'`]/g,
  invoke: /(?:functions\.invoke|invokeEdgeFunction)\s*(?:<[^>]*>)?\s*\(\s*["'`]([A-Za-z0-9_-]+)["'`]/g,
  shared: /_shared\/([A-Za-z0-9_\-/.]+?)(?:\.ts)?["']/g,
  fetchHost: /fetch\(\s*[`"']https?:\/\/([^/`"'\s${]+)/g,
  urlHost: /["'`]https?:\/\/([a-z0-9.-]+\.[a-z]{2,})[/"'`]/gi,
  anthropicModel: /["'`](claude-[a-z0-9.-]+)["'`]/g,
  storage: /storage\s*\.\s*from\(\s*["'`]([A-Za-z0-9_-]+)["'`]/g,
  exportFn: /export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/g,
  exportConst: /export\s+const\s+([A-Za-z0-9_]+)/g,
  exportIface: /export\s+interface\s+([A-Za-z0-9_]+)/g,
  exportType: /export\s+type\s+([A-Za-z0-9_]+)/g,
  hookCall: /\b(use[A-Z][A-Za-z0-9_]+)\s*\(/g,
  channel: /\.channel\(\s*["'`]([^"'`]+)["'`]/g,
};

export function clientsUsed(src) {
  const c = [];
  if (
    /from ["']@\/integrations\/supabase\/client["']/.test(src) ||
    /\bsupabase\s*\.\s*(from|rpc|auth|functions|storage|channel)/.test(src)
  )
    c.push("supabase · public+vanguard");
  for (const [v, s] of [
    ["coreClient", "core"],
    ["maestroClient", "maestro"],
    ["matchClient", "match"],
    ["salusClient", "salus"],
    ["atlasClient", "atlas"],
  ])
    if (new RegExp("\\b" + v + "\\b").test(src)) c.push(`${v} · ${s}`);
  return uniq(c);
}

// Campos de um corpo de `interface X { ... }` / `type X = { ... }`.
export function parseFields(block) {
  const out = [];
  let pendingDoc = "";
  let depth = 0;
  for (const raw of lines(block)) {
    const l = raw.trim();
    if (!l) continue;
    if (/^\/\*|^\*|^\/\//.test(l)) {
      pendingDoc += " " + l.replace(/^\/\*\*?|^\*\/|^\*|^\/\//g, "").replace(/\*\/$/, "").trim();
      continue;
    }
    const opens = (l.match(/\{/g) || []).length;
    const closes = (l.match(/\}/g) || []).length;
    const m = depth === 0 ? l.match(/^(?:readonly\s+)?["']?([A-Za-z0-9_]+)["']?(\?)?\s*:\s*(.+?);?,?\s*$/) : null;
    if (m) {
      out.push({
        name: m[1],
        optional: !!m[2],
        type: m[3].trim().replace(/[,;]$/, ""),
        doc: pendingDoc.replace(/\s+/g, " ").trim(),
      });
      pendingDoc = "";
    }
    depth += opens - closes;
    if (depth < 0) depth = 0;
  }
  return out;
}

// Bloco { ... } balanceado a partir de um índice.
export function braceBlock(src, startIdx) {
  const i = src.indexOf("{", startIdx);
  if (i < 0) return "";
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") {
      depth--;
      if (!depth) return src.slice(i + 1, j);
    }
  }
  return "";
}

export function namedTypeBlocks(src) {
  const out = {};
  const re = /(?:export\s+)?(?:interface|type)\s+([A-Za-z0-9_]+)\s*(?:=\s*)?\{/g;
  let m;
  while ((m = re.exec(src))) {
    const body = braceBlock(src, m.index + m[0].length - 1);
    if (body) out[m[1]] = body;
  }
  return out;
}

// Chaves de primeiro nível de um objeto literal (corpo já sem as chaves
// externas). Máquina de estados de propósito: ler a chave, PULAR o valor até a
// vírgula do nível zero. Sem isso, um valor com ternário (`x ? {…} : null`)
// contribui "null" como se fosse chave, e `a: b` contribui "b".
export function topLevelKeys(body) {
  const out = [];
  let depth = 0;
  let inStr = null;
  let token = "";
  let mode = "key"; // "key" | "value"
  const flushShorthand = () => {
    const k = token.trim().replace(/^\.\.\./, "");
    if (/^[A-Za-z0-9_]+$/.test(k)) out.push(k);
    token = "";
  };
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inStr) {
      if (ch === inStr && body[i - 1] !== "\\") inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inStr = ch;
      continue;
    }
    if (ch === "{" || ch === "[" || ch === "(") {
      depth++;
      continue;
    }
    if (ch === "}" || ch === "]" || ch === ")") {
      depth--;
      continue;
    }
    if (depth > 0) continue;
    if (ch === ",") {
      if (mode === "key") flushShorthand();
      token = "";
      mode = "key";
      continue;
    }
    if (mode === "key" && ch === ":") {
      const k = token.trim();
      if (/^[A-Za-z0-9_]+$/.test(k)) out.push(k);
      token = "";
      mode = "value";
      continue;
    }
    if (mode === "key") token += ch;
  }
  if (mode === "key") flushShorthand();
  return uniq(out);
}
