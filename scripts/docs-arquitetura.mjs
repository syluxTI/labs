// Gera a documentação de arquitetura do BRLLABS A PARTIR DO CÓDIGO.
//
//   node scripts/docs-arquitetura.mjs        → Documentation/arquitetura/BRLLABS-Arquitetura.md
//   npm run docs:arquitetura                 → o .md + o PDF na raiz do projeto
//
// Por que gerado e não escrito à mão: são 216 edge functions, ~1.500 arquivos em
// src/ e 7 schemas no Postgres. Documento manual desse tamanho nasce
// desatualizado. Tudo que é fato verificável (assinatura, DTO, tabela
// consumida, env var, rota, quem chama) sai do próprio fonte. A narrativa
// (visão geral, fluxos) está escrita aqui embaixo, em NARRATIVA.
import fs from "node:fs";
import path from "node:path";
import {
  ROOT,
  read,
  exists,
  uniq,
  lines,
  walk,
  rel,
  mdEsc,
  code,
  codeList,
  headerDoc,
  firstSentence,
  docAbove,
  all,
  RE,
  clientsUsed,
  parseFields,
  braceBlock,
  namedTypeBlocks,
  topLevelKeys,
} from "./docs-arquitetura-lib.mjs";

const OUT_DIR = path.join(ROOT, "Documentation", "arquitetura");
const OUT_MD = path.join(OUT_DIR, "BRLLABS-Arquitetura.md");
const SRC = path.join(ROOT, "src");
const FUNCS = path.join(ROOT, "supabase", "functions");
const isTs = (p) => /\.tsx?$/.test(p) && !/\.d\.ts$/.test(p);
const isTest = (p) => /(^|\/)__tests__\//.test(rel(p)) || /\.(test|spec)\.tsx?$/.test(p);

// ═══════════════════════════ 1. config.toml ═══════════════════════════
function parseConfigToml() {
  const src = read(path.join(ROOT, "supabase", "config.toml"));
  const out = {};
  let cur = null;
  for (const l of lines(src)) {
    const sec = l.match(/^\s*\[functions\.([A-Za-z0-9_-]+)\]/);
    if (sec) {
      cur = sec[1];
      out[cur] = { verify_jwt: null, enabled: null };
      continue;
    }
    if (/^\s*\[/.test(l)) {
      cur = null;
      continue;
    }
    if (!cur) continue;
    const vj = l.match(/^\s*verify_jwt\s*=\s*(true|false)/);
    if (vj) out[cur].verify_jwt = vj[1] === "true";
    const en = l.match(/^\s*enabled\s*=\s*(true|false)/);
    if (en) out[cur].enabled = en[1] === "true";
  }
  return out;
}

// ═══════════════════ 2. índice de quem chama cada função ═══════════════════
// Duas detecções, porque uma só mente:
//   explicit → `functions.invoke("x")` / `invokeEdgeFunction("x")`
//   refs     → o nome da function aparece como string em código (fora de
//              comentário). Pega os wrappers locais (`invocar("x")` nos hooks
//              da Academia) e as chamadas via helper, que a primeira perde.
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

function buildInvokeIndex(files, knownNames = []) {
  const known = new Set(knownNames);
  const explicit = {};
  const refs = {};
  for (const f of files) {
    const raw = read(f);
    for (const fn of uniq(all(raw, RE.invoke))) (explicit[fn] ??= []).push(rel(f));
    if (!known.size) continue;
    const clean = stripComments(raw);
    const literals = new Set(all(clean, /["'`]([A-Za-z0-9_-]{3,80})["'`]/g));
    for (const lit of literals) if (known.has(lit)) (refs[lit] ??= []).push(rel(f));
  }
  return { explicit, refs };
}

// ═══════════════════════════ 3. edge functions ═══════════════════════════
function parseEdgeFunction(dir) {
  const name = path.basename(dir);
  const entry = ["index.ts", "index.tsx"].map((f) => path.join(dir, f)).find(exists);
  if (!entry) return null;
  const src = read(entry);
  // Muitas functions começam o JSDoc repetindo o próprio nome numa linha só
  // ("/** core-score-pilar\n *\n * Phase 4..."). Sem tirar isso, o resumo do
  // índice fica sendo o nome da função — informação zero.
  const doc = headerDoc(src)
    .replace(new RegExp("^" + name.replace(/[-]/g, "\\-") + "\\s*\\n+"), "")
    .trim();

  // DTO de entrada: interface Body/Payload/Input/RequestBody, ou zod, ou body.X
  const blocks = namedTypeBlocks(src);
  const dtoName = ["Body", "Payload", "RequestBody", "Input", "Req", "Request"].find((n) => blocks[n]);
  let requestFields = dtoName ? parseFields(blocks[dtoName]) : [];
  let requestSource = dtoName ? `interface ${dtoName}` : null;

  if (!requestFields.length) {
    // zod: primeiro z.object({...}) do arquivo
    const zi = src.search(/z\s*\.\s*object\s*\(/);
    if (zi >= 0) {
      const body = braceBlock(src, zi);
      const fields = [];
      for (const l of lines(body)) {
        const m = l.trim().match(/^([A-Za-z0-9_]+)\s*:\s*(z\..+?),?$/);
        if (m) fields.push({ name: m[1], optional: /optional\(\)|nullish\(\)|default\(/.test(m[2]), type: m[2].replace(/,$/, ""), doc: "" });
      }
      if (fields.length) {
        requestFields = fields;
        requestSource = "schema zod";
      }
    }
  }
  if (!requestFields.length) {
    // leitura direta: body.x / const { a, b } = await req.json()
    const direct = uniq(all(src, /\bbody\.([A-Za-z0-9_]+)/g));
    const destr = [];
    const dm = src.match(/const\s*\{([^}]+)\}\s*=\s*(?:await\s+)?(?:req\.json\(\)|payload|body)/);
    if (dm)
      for (const part of dm[1].split(","))
        if (/^[A-Za-z0-9_]+$/.test(part.trim())) destr.push(part.trim());
    const names = uniq([...direct, ...destr]);
    if (names.length) {
      // tipo inferido do cast no ponto de leitura: String(body.slug ?? "") → string
      const typeOf = (n) => {
        const cast = src.match(new RegExp("(String|Number|Boolean)\\(\\s*body\\." + n + "\\b"));
        if (cast) return cast[1].toLowerCase();
        const as = src.match(new RegExp("body\\." + n + "\\s+as\\s+([A-Za-z0-9_\\[\\]<>| ]+)"));
        if (as) return as[1].trim();
        if (new RegExp("body\\." + n + "\\s*\\?\\?\\s*\\[").test(src)) return "array";
        return "";
      };
      requestFields = names.map((n) => ({ name: n, optional: null, type: typeOf(n), doc: "" }));
      requestSource = "leitura direta do corpo";
    }
  }

  // Resposta: chaves de primeiro nível dos json({...}) e status usados
  const respKeys = [];
  const jre = /\bjson\s*\(\s*\{/g;
  let m;
  while ((m = jre.exec(src))) {
    const body = braceBlock(src, m.index + m[0].length - 1);
    if (body) respKeys.push(...topLevelKeys(body));
  }
  const jsonStr = /JSON\.stringify\s*\(\s*\{/g;
  while ((m = jsonStr.exec(src))) {
    const body = braceBlock(src, m.index + m[0].length - 1);
    if (body) respKeys.push(...topLevelKeys(body));
  }
  const statuses = uniq([
    ...all(src, /\bjson\s*\([^;]*?,\s*(\d{3})\s*\)/g),
    ...all(src, /status:\s*(\d{3})/g),
  ]).sort();

  // Métodos HTTP tratados explicitamente
  const methods = uniq(all(src, /req\.method\s*(?:===|!==|==)\s*["'`]([A-Z]+)["'`]/g));

  const tables = uniq(all(src, RE.from));
  const schemas = uniq([...all(src, RE.schemaOpt), ...all(src, RE.schemaCall)]);

  return {
    name,
    file: rel(entry),
    loc: lines(src).length,
    doc,
    summary: firstSentence(doc),
    requestSource,
    requestFields,
    respKeys: uniq(respKeys),
    statuses,
    methods: methods.filter((x) => x !== "OPTIONS"),
    handlesOptions: /OPTIONS/.test(src),
    tables,
    schemas,
    rpcs: uniq(all(src, RE.rpc)),
    storage: uniq(all(src, RE.storage)),
    envs: uniq(all(src, RE.env)),
    shared: uniq(all(src, RE.shared)).map((s) => s.replace(/\.ts$/, "")),
    invokes: uniq(all(src, RE.invoke)),
    hosts: uniq([...all(src, RE.fetchHost), ...all(src, RE.urlHost)]).filter(
      (h) => !/^(esm\.sh|deno\.land|jsr\.io|raw\.githubusercontent\.com|schemas?\.|www\.w3\.org|localhost)/.test(h),
    ),
    models: uniq(all(src, RE.anthropicModel)),
    usesAuthGetUser: /auth\.getUser\(/.test(src),
    usesServiceRole: /SUPABASE_SERVICE_ROLE_KEY/.test(src),
    cronSecret: /CRON_SECRET|cron[_-]?secret/i.test(src),
    hasZod: /\bz\s*\./.test(src),
  };
}

// ═══════════════════ 4. rotas (JSX <Route> aninhado) ═══════════════════
function parseRoutes(file) {
  const src = read(file);
  const out = [];
  const stack = [];
  const re = /<Route\b|<\/Route>/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[0] === "</Route>") {
      stack.pop();
      continue;
    }
    // atributos até o > que fecha a tag de abertura
    let i = m.index + m[0].length;
    let depth = 0;
    let attrs = "";
    let selfClosing = false;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth === 0) {
        selfClosing = src[i - 1] === "/";
        break;
      }
      attrs += ch;
    }
    const pathAttr = attrs.match(/\bpath=\{?["']([^"']+)["']/);
    const isIndex = /\bindex\b/.test(attrs);
    // Todos os componentes citados no element={...}: os de fora são shell/guard
    // (StaffShell, Suspense, ErrorBoundary…) e o primeiro que não é wrapper é a
    // tela de verdade. Sem isso metade das rotas aparece como "Suspense".
    const WRAPPERS = /^(Suspense|Sentry\.ErrorBoundary|StaffShell|HubShell|ProtectedRoute|RequireAuth|ClientShell|AdminShell|ConsultorShell|ErrorBoundary|Fragment|React\.Suspense|[A-Za-z]*Fallback|Skeleton|Loader[A-Za-z]*)$/;
    const comps = uniq([...(attrs.matchAll(/<\s*([A-Z][A-Za-z0-9_.]*)/g) || [])].map((m) => m[1]));
    const content = [...(attrs.matchAll(/<\s*([A-Z][A-Za-z0-9_.]*)/g) || [])].map((m) => m[1]).find((c) => !WRAPPERS.test(c));
    const SHELLS = /^(StaffShell|HubShell|ProtectedRoute|RequireAuth|ClientShell|AdminShell|ConsultorShell)$/;
    const guard = comps.filter((c) => SHELLS.test(c));
    const el = [content ? [null, content] : null].find(Boolean);
    const elWrapped = null;
    const seg = isIndex ? "" : pathAttr ? pathAttr[1] : "";
    const parent = stack.filter(Boolean).join("/");
    const full = ("/" + [parent, seg].filter(Boolean).join("/")).replace(/\/+/g, "/").replace(/\/\*$/, "/*");
    out.push({
      path: full === "" ? "/" : full,
      element: (el?.[1] ?? "").replace(/^Navigate$/, "Navigate (redirect)"),
      components: comps,
      guards: guard,
      index: isIndex,
      file: rel(file),
    });
    if (!selfClosing) stack.push(seg.replace(/\/\*$/, ""));
  }
  return out;
}

function importMap(file) {
  const src = read(file);
  const map = {};
  // imports preguiçosos: const X = lazy(() => import("...")) / lazyWithRetry(...)
  const lazyRe = /const\s+([A-Za-z0-9_]+)\s*=\s*lazy(?:WithRetry)?\s*\(\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']/g;
  let lm;
  while ((lm = lazyRe.exec(src))) map[lm[1]] = lm[2];
  const re = /import\s+(?:\{([^}]+)\}|([A-Za-z0-9_]+))\s+from\s+["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(src))) {
    const target = m[3];
    if (m[2]) map[m[2]] = target;
    if (m[1])
      for (const part of m[1].split(",")) {
        const nm = part.trim().split(/\s+as\s+/);
        const local = (nm[1] ?? nm[0]).trim();
        if (local) map[local] = target;
      }
  }
  return map;
}

// ═══════════════════ 5. schemas do Postgres (types gerados) ═══════════════════
// Os arquivos gerados pelo `supabase gen types` têm indentação rígida de 2
// espaços por nível — schema (2) → seção (4) → entidade (6) → Row/Args (8) →
// coluna (10). Usar a indentação é muito mais confiável do que contar chaves,
// porque `Relationships: [...]` é um array de objetos e desincroniza qualquer
// contador de `{`/`}`. Unions quebradas em várias linhas (`| "a"` / `| "b"`,
// que o gerador produz quando a linha fica longa) são juntadas antes.
function parseGeneratedTypes(file) {
  const src = read(file);
  if (!src) return null;

  const joined = [];
  for (const l of lines(src)) {
    const t = l.trim();
    if (joined.length && (t.startsWith("|") || t.startsWith("?") || /[|=]$/.test(joined[joined.length - 1].trim()) || /:$/.test(joined[joined.length - 1].trim()))) {
      if (t.startsWith("|") || /[|=:]$/.test(joined[joined.length - 1].trim())) {
        joined[joined.length - 1] = joined[joined.length - 1].replace(/\s+$/, "") + " " + t;
        continue;
      }
    }
    joined.push(l);
  }

  const schemas = {};
  const names = {};
  let inRoot = false;
  const BUCKET = { Tables: "tables", Views: "views", Functions: "functions", CompositeTypes: "composites" };
  // maestro/atlas/salus são escritos à mão e fazem `Row: AtlasEnrollmentEvent;`
  // em vez de inline — resolve o nome contra as interfaces do mesmo arquivo.
  const localTypes = namedTypeBlocks(src);
  const resolveRow = (typeName) => {
    const body = localTypes[typeName.replace(/[;,]$/, "").trim()];
    return body ? parseFields(body).map((f) => ({ name: f.name, type: f.type, optional: f.optional })) : null;
  };

  for (const raw of joined) {
    const t = raw.trim();
    if (!inRoot) {
      if (/^export\s+(?:type|interface)\s+[A-Za-z0-9_]*Database[A-Za-z0-9_]*\s*(?:=\s*)?\{/.test(t)) inRoot = true;
      continue;
    }
    if (!t || t.startsWith("//") || t.startsWith("/*") || t.startsWith("*")) continue;
    const level = Math.floor((raw.match(/^ */)?.[0].length ?? 0) / 2);
    if (/^[}\]]/.test(t)) continue;

    const open = t.match(/^"?([A-Za-z0-9_ ]+)"?\??:\s*\{$/);
    const leaf = open ? null : t.match(/^"?([A-Za-z0-9_ ]+)"?(\?)?:\s*(.+)$/);
    const key = (open?.[1] ?? leaf?.[1] ?? "").trim();
    if (!key) continue;
    names[level] = key;
    const schema = names[1];
    const section = names[2];
    const entity = names[3];
    const part = names[4];

    if (open) {
      if (level === 1) schemas[key] ??= { tables: {}, views: {}, functions: {}, enums: {}, composites: {} };
      if (level === 3 && schemas[schema]) {
        const bucket = BUCKET[section];
        if (bucket) schemas[schema][bucket][key] ??= bucket === "functions" ? { args: [], returns: "" } : { cols: [] };
      }
      if (level === 4 && section === "Functions" && key === "Returns" && schemas[schema]?.functions?.[entity])
        schemas[schema].functions[entity].returns = "objeto (ver tipos gerados)";
      continue;
    }

    const val = leaf[3].replace(/[,;]$/, "").trim();
    if (level === 3 && section === "Enums" && schemas[schema]) {
      schemas[schema].enums[key] = val;
      continue;
    }
    if (level === 4 && section === "Functions" && key === "Returns" && schemas[schema]?.functions?.[entity]) {
      schemas[schema].functions[entity].returns = val;
      continue;
    }
    // `Row: NomeDaInterface;` — schema escrito à mão
    if (level === 4 && key === "Row" && /^[A-Za-z0-9_]+[;,]?$/.test(val) && schemas[schema]) {
      const target = schemas[schema].tables[entity] ?? schemas[schema].views[entity];
      const cols = resolveRow(val);
      if (target && cols) target.cols.push(...cols);
      continue;
    }
    if (level === 5 && schemas[schema]) {
      if (part === "Row") {
        const t2 = schemas[schema].tables[entity] ?? schemas[schema].views[entity];
        if (t2) t2.cols.push({ name: key, type: val, optional: !!leaf[2] });
      } else if (part === "Args" && schemas[schema].functions[entity]) {
        schemas[schema].functions[entity].args.push({ name: key, type: val, optional: !!leaf[2] });
      } else if (part && schemas[schema].composites[entity]) {
        schemas[schema].composites[entity].cols.push({ name: key, type: val });
      }
      continue;
    }
  }
  return schemas;
}

// ═══════════════════ 6. inventário de um arquivo de src ═══════════════════
function parseSrcFile(f) {
  const src = read(f);
  const doc = headerDoc(src);
  const exportsFn = [];
  const re = /export\s+(?:async\s+)?(?:function|const)\s+([A-Za-z0-9_]+)/g;
  let m;
  while ((m = re.exec(src))) exportsFn.push({ name: m[1], doc: firstSentence(docAbove(src, m.index), 160) });
  const ifaces = uniq([...all(src, RE.exportIface), ...all(src, RE.exportType)]);
  const defExp = src.match(/export\s+default\s+(?:function\s+)?([A-Za-z0-9_]+)?/);
  const queryKeys = [];
  const qk = /queryKey:\s*\[([^\]]{0,200})\]/g;
  while ((m = qk.exec(src))) queryKeys.push("[" + m[1].replace(/\s+/g, " ").trim() + "]");
  return {
    file: rel(f),
    loc: lines(src).length,
    doc,
    summary: firstSentence(doc, 200),
    exports: exportsFn,
    ifaces,
    default: defExp?.[1] ?? null,
    clients: clientsUsed(src),
    tables: uniq(all(src, RE.from)),
    rpcs: uniq(all(src, RE.rpc)),
    invokes: uniq(all(src, RE.invoke)),
    storage: uniq(all(src, RE.storage)),
    channels: uniq(all(src, RE.channel)),
    queryKeys: uniq(queryKeys),
    hooks: uniq(all(src, RE.hookCall)).filter((h) => !/^use(State|Effect|Memo|Callback|Ref|Context|Reducer|Query|Mutation|QueryClient|Navigate|Params|Location|Form|Toast|Translation|SearchParams|LayoutEffect|Id|Transition|ImperativeHandle|SyncExternalStore|Deferred)/.test(h)),
    mutations: (src.match(/useMutation/g) || []).length,
    queries: (src.match(/useQuery|useInfiniteQuery/g) || []).length,
  };
}

// ═══════════════════════════ 7. montagem do markdown ═══════════════════════════
const B = []; // buffer
const w = (...s) => B.push(...s);
const h1 = (t) => w(`# ${t}`, "");
const h2 = (t) => w("", `## ${t}`, "");
const h3 = (t) => w("", `### ${t}`, "");
const h4 = (t) => w("", `#### ${t}`, "");
const plural = (n, sing, plur) => `${n} ${n === 1 ? sing : plur}`;
const table = (head, rows) => {
  if (!rows.length) return;
  w(`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`), "");
};

const cfg = parseConfigToml();
const srcFiles = walk(SRC, (p) => isTs(p) && !isTest(p));
const fnDirs = exists(FUNCS)
  ? fs.readdirSync(FUNCS, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== "_shared").map((e) => path.join(FUNCS, e.name))
  : [];
const fns = fnDirs.map(parseEdgeFunction).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
const FN_NAMES = fns.map((f) => f.name);
const idxFront = buildInvokeIndex(srcFiles, FN_NAMES);
const sharedFiles = walk(path.join(FUNCS, "_shared"), (p) => /\.ts$/.test(p) && !/\.test\.ts$/.test(p));
const fnFiles = walk(FUNCS, (p) => /index\.tsx?$/.test(p));
const idxBack = buildInvokeIndex(fnFiles, FN_NAMES);
const notSelf = (name) => (p) => !p.includes("/" + name + "/");
const callersOf = (name) => ({
  frontExplicit: uniq(idxFront.explicit[name] ?? []),
  frontRefs: uniq((idxFront.refs[name] ?? []).filter((p) => !(idxFront.explicit[name] ?? []).includes(p))),
  back: uniq([...(idxBack.explicit[name] ?? []), ...(idxBack.refs[name] ?? [])].filter(notSelf(name))),
});

const DATE = new Date().toISOString().slice(0, 10);
const gitSha = (() => {
  try {
    return read(path.join(ROOT, ".git", "HEAD")).trim().startsWith("ref:")
      ? read(path.join(ROOT, ".git", read(path.join(ROOT, ".git", "HEAD")).trim().slice(5).trim())).trim().slice(0, 8)
      : read(path.join(ROOT, ".git", "HEAD")).trim().slice(0, 8);
  } catch {
    return "";
  }
})();

// ───────── grupos por produto (prefixo da função / pasta do src) ─────────
const PRODUCTS = [
  ["core", "CORE", "Consultoria estruturada: engagements, ciclos, entrevistas (dono e líderes), imersão, matriz, devolutiva e documentos."],
  ["maestro", "MaestroIA", "Mentoria guiada por IA: trilha de atividades, playbook, planejamento e entregáveis por atividade."],
  ["atlas", "Atlas", "Programa de evento/imersão (Focus): atividades de descoberta, JTBD, blueprint, cartas do futuro."],
  ["salus", "Salus", "Vertical de saúde: mesmas mecânicas de atividade/dia/planejamento do Atlas, com conteúdo próprio."],
  ["academia", "Academia", "Trilhas de curso e devolutiva de diagnóstico para alunos."],
  ["match", "Match", "Conexão entre empresas/consultores por critérios de perfil."],
  ["checkout", "Checkout", "Oferta, cotação, pedido e fulfillment de compra (Pagar.me)."],
  ["clicksign", "ClickSign", "Contrato assinado → extração de dados → onboarding."],
  ["onboarding", "Onboarding", "Formulário público pós-contrato que cria conta e empresa."],
  ["turing", "Turing", "Assistente/voz (TTS) e ferramentas de conversa."],
  ["gsengage", "GS Engage", "Integração com a plataforma de engajamento GS."],
  ["clint", "Clint", "CRM: webhooks de lead e mini-quiz."],
  ["diagnostico", "Diagnóstico Vanguard", "Diagnóstico de maturidade, scores e devolutiva."],
  ["vanguard", "Vanguard", "Produto original: diagnóstico, planejamento e acompanhamento."],
];
const productOf = (name) => {
  for (const [prefix, label] of PRODUCTS) if (name.startsWith(prefix + "-") || name === prefix) return label;
  return "Plataforma (transversal)";
};

// ═══════════════════════════ CAPA ═══════════════════════════
h1("BRLLABS — Arquitetura, Endpoints e Contratos");
w(
  `**Gerado automaticamente a partir do código** em ${DATE}${gitSha ? ` · commit \`${gitSha}\`` : ""} por \`scripts/docs-arquitetura.mjs\`.`,
  "",
  "Este documento descreve **o que existe, para que serve, o que consome e para onde vai** em cada camada da plataforma BRL Labs.",
  "Os fatos (assinaturas, DTOs, tabelas, variáveis de ambiente, rotas, chamadores) são extraídos do fonte na hora da geração —",
  "nenhuma lista aqui foi digitada à mão, então ela não divergir do código é consequência do processo, não de disciplina.",
  "",
  "> **Como atualizar:** `npm run docs:arquitetura`. O comando regenera o Markdown em `Documentation/arquitetura/` e o PDF na raiz.",
  "",
  "**O que este documento cobre:** a superfície de cada camada — endpoint por endpoint, tabela por tabela, hook por hook: assinatura, contrato de entrada e saída,",
  "dependências e consumidores.",
  "",
  "**O que ele não cobre:** o passo a passo interno de cada função (isso é o código), as políticas de RLS linha por linha (estão em `supabase/migrations/`),",
  "o diagrama entidade-relacionamento do banco (em `Documentation/database-er/`) e a documentação de produto do CORE (em `Documentation/core/`).",
  "",
);

h2("Sumário");
w(
  "1. [Visão geral](#1-visão-geral)",
  "2. [Stack, comandos e ambientes](#2-stack-comandos-e-ambientes)",
  "3. [Papéis, portais e rotas](#3-papéis-portais-e-rotas)",
  "4. [Camada de dados: clients, schemas e tabelas](#4-camada-de-dados-clients-schemas-e-tabelas)",
  "5. [Endpoints — Edge Functions](#5-endpoints--edge-functions)",
  "6. [Módulos compartilhados das functions (`_shared`)](#6-módulos-compartilhados-das-functions-_shared)",
  "7. [Camada de acesso a dados no front: hooks](#7-camada-de-acesso-a-dados-no-front-hooks)",
  "8. [Regras de negócio: `src/lib`](#8-regras-de-negócio-srclib)",
  "9. [Estado global: contexts](#9-estado-global-contexts)",
  "10. [Definições estáticas: `src/data` e `src/types`](#10-definições-estáticas-srcdata-e-srctypes)",
  "11. [Páginas e componentes](#11-páginas-e-componentes)",
  "12. [Integrações externas](#12-integrações-externas)",
  "13. [Fluxos ponta a ponta](#13-fluxos-ponta-a-ponta)",
  "14. [CI/CD, deploy e migrations](#14-cicd-deploy-e-migrations)",
  "15. [Apêndice: índice reverso](#15-apêndice-índice-reverso)",
  "",
);

// ═══════════════════════════ 1. VISÃO GERAL ═══════════════════════════
h2("1. Visão geral");
w(
  "O BRLLABS é um **monólito de front-end multi-produto** (React + Vite) sobre um **backend Supabase**: Postgres com vários schemas,",
  "GoTrue para autenticação e Edge Functions em Deno para tudo que não pode acontecer no browser (chave de terceiro, IA, e-mail, pagamento, calendário).",
  "",
  "Não existe servidor de aplicação próprio. Toda leitura/escrita simples vai do browser direto ao Postgres via PostgREST (com RLS mandando no que é visível),",
  "e toda operação privilegiada vai para uma Edge Function, que usa `service_role` depois de validar quem chamou.",
  "",
);

w("```mermaid", "flowchart TB");
w(
  '  subgraph BROWSER["Browser · SPA React 18 + Vite"]',
  "    PAGES[\"Páginas por portal<br/>src/pages/**\"]",
  "    CTX[\"Contexts<br/>Auth · Client · Company\"]",
  "    HOOKS[\"Hooks de dados<br/>src/hooks/** + React Query\"]",
  "    LIB[\"Regras de negócio puras<br/>src/lib/**\"]",
  "  end",
  '  subgraph SB["Supabase · projeto blrufsaciiefiujeeifn"]',
  "    AUTH[\"GoTrue<br/>auth.users · JWT\"]",
  "    PG[\"PostgREST → Postgres<br/>schemas: public · shared · core<br/>maestro · atlas · salus · match\"]",
  "    EF[\"Edge Functions · Deno<br/>" + fns.length + " endpoints\"]",
  "    ST[\"Storage<br/>documentos · áudios · imagens\"]",
  "  end",
  '  subgraph EXT["Terceiros"]',
  "    AI[\"Anthropic Claude\"]",
  "    GC[\"Google Calendar / Workspace\"]",
  "    PAY[\"Pagar.me\"]",
  "    CS[\"ClickSign\"]",
  "    WA[\"WhatsApp · UazAPI\"]",
  "    OBS[\"Sentry\"]",
  "  end",
  "  PAGES --> CTX --> HOOKS --> LIB",
  "  HOOKS -->|\"select/insert/update (RLS)\"| PG",
  "  HOOKS -->|\"invoke + Bearer JWT\"| EF",
  "  CTX --> AUTH",
  "  EF -->|service_role| PG",
  "  EF --> ST",
  "  EF --> AI",
  "  EF --> GC",
  "  EF --> PAY",
  "  EF --> CS",
  "  EF --> WA",
  "  BROWSER --> OBS",
  "  EF --> OBS",
  "```",
  "",
);

w(
  "**Regra de ouro para achar qualquer coisa:** a tela está em `src/pages`, o dado vem de um hook em `src/hooks`, a conta/decisão está em `src/lib`,",
  "e se precisou de segredo ou de IA, está em `supabase/functions`. Essa separação é consistente em todos os produtos.",
  "",
);

const counts = [
  ["Edge Functions (endpoints)", fns.length],
  ["Módulos `_shared` reusados pelas functions", sharedFiles.length],
  ["Migrations SQL", exists(path.join(ROOT, "supabase", "migrations")) ? fs.readdirSync(path.join(ROOT, "supabase", "migrations")).filter((f) => f.endsWith(".sql")).length : 0],
  ["Arquivos TS/TSX em `src` (sem testes)", srcFiles.length],
  ["Páginas", srcFiles.filter((f) => rel(f).startsWith("src/pages/")).length],
  ["Hooks", srcFiles.filter((f) => rel(f).startsWith("src/hooks/")).length],
  ["Módulos de regra em `src/lib`", srcFiles.filter((f) => rel(f).startsWith("src/lib/")).length],
  ["Componentes", srcFiles.filter((f) => rel(f).startsWith("src/components/")).length],
  ["Arquivos de teste", walk(SRC, (p) => isTs(p) && isTest(p)).length],
];
h3("1.1 Tamanho da base");
table(["Camada", "Quantidade"], counts.map(([k, v]) => [k, String(v)]));

// ═══════════════════════════ 2. STACK ═══════════════════════════
h2("2. Stack, comandos e ambientes");
const pkg = JSON.parse(read(path.join(ROOT, "package.json")) || "{}");
h3("2.1 Dependências que definem a arquitetura");
const keyDeps = [
  ["react", "UI"],
  ["react-dom", "UI"],
  ["react-router-dom", "Roteamento (todas as rotas em `src/App.tsx`)"],
  ["@tanstack/react-query", "Cache/estado de servidor — toda leitura passa por aqui"],
  ["@supabase/supabase-js", "Client de Postgres, Auth, Storage, Realtime e invoke de functions"],
  ["vite", "Build e dev server (porta 8080)"],
  ["@vitejs/plugin-react-swc", "Transpila TS sem type-check (por isso `npm run typecheck` é separado)"],
  ["tailwindcss", "Design system utilitário"],
  ["zod", "Validação de payload (functions e formulários)"],
  ["@sentry/react", "Observabilidade de front"],
  ["recharts", "Gráficos"],
  ["framer-motion", "Animação"],
  ["jspdf", "Geração de PDF no cliente"],
  ["vitest", "Testes"],
];
table(
  ["Pacote", "Versão", "Papel na arquitetura"],
  keyDeps
    .filter(([d]) => pkg.dependencies?.[d] || pkg.devDependencies?.[d])
    .map(([d, why]) => [code(d), code(pkg.dependencies?.[d] ?? pkg.devDependencies?.[d]), why]),
);

h3("2.2 Comandos");
table(
  ["Comando", "O que faz"],
  Object.entries(pkg.scripts ?? {}).map(([k, v]) => [code("npm run " + k), code(v)]),
);

h3("2.3 Variáveis de ambiente");
const viteEnvs = uniq(srcFiles.flatMap((f) => all(read(f), RE.viteEnv)));
const fnEnvs = uniq(fns.flatMap((f) => f.envs));
w("**Front (`.env.local`, prefixo `VITE_`)** — ausentes, o código cai no projeto de produção:", "");
table(["Variável", "Usada em"], viteEnvs.map((e) => [code(e), codeList(uniq(srcFiles.filter((f) => read(f).includes(e)).map((f) => rel(f))), 3)]));
w("**Edge Functions (`supabase/functions/.env` no local; secrets do projeto em produção):**", "");
table(
  ["Variável", "Nº de functions", "Exemplos"],
  fnEnvs.map((e) => {
    const users = fns.filter((f) => f.envs.includes(e)).map((f) => f.name);
    return [code(e), String(users.length), codeList(users, 4)];
  }),
);

// ═══════════════════════════ 3. ROTAS ═══════════════════════════
h2("3. Papéis, portais e rotas");
w(
  "Cinco papéis no front (`admin`, `director`, `consultant`, `cs`, `client`) resolvidos em `src/contexts/AuthContext.tsx` a partir da tabela `user_roles`.",
  "O banco define papéis mais granulares (`manager`, `commercial`, `marketing`, `financial`) que o front ainda não usa.",
  "",
  "Cada produto é um **shell** com rotas filhas; o conteúdo muda conforme o papel, e não a URL. `StaffShell` acrescenta a topbar de troca de produto para a equipe interna",
  "e é passthrough para o cliente.",
  "",
);
const APP_TSX = path.join(SRC, "App.tsx");
const impMapApp = importMap(APP_TSX);
// App.tsx mistura `@/...` e `./...` — resolve os dois.
const resolveImport = (spec, fromFile = APP_TSX) => {
  if (!spec) return null;
  const abs = spec.startsWith("@/")
    ? path.join(ROOT, spec.replace(/^@\//, "src/"))
    : spec.startsWith(".")
      ? path.resolve(path.dirname(fromFile), spec)
      : null;
  if (!abs) return null;
  for (const ext of [".tsx", ".ts", "/index.tsx", "/index.ts"]) if (exists(abs + ext)) return abs + ext;
  return exists(abs) && fs.statSync(abs).isFile() ? abs : null;
};
const appRoutes = parseRoutes(APP_TSX);
// Roteadores aninhados: uma rota do App cujo componente é, ele mesmo, um
// arquivo com <Route> dentro (ex.: /vanguard/* → VanguardDispatch).
const subRouters = [];
for (const r of appRoutes) {
  for (const comp of r.components ?? []) {
    const target = resolveImport(impMapApp[comp]);
    if (!target || target === APP_TSX) continue;
    if (!/<Route\b/.test(read(target))) continue;
    if (subRouters.some((s) => s.file === target)) continue;
    subRouters.push({ file: target, mount: r.path.replace(/\/\*$/, ""), via: comp });
  }
}
const subRoutes = subRouters.flatMap(({ file, mount }) =>
  parseRoutes(file).map((r) => ({ ...r, path: (mount + (r.path === "/" ? "" : r.path)).replace(/\/+/g, "/") || "/", mount })),
);
const routes = [...appRoutes, ...subRoutes];
const routeFiles = uniq([APP_TSX, ...subRouters.map((s) => s.file)]);
const fmtRoute = (r) => (!r.path || r.path === "/" ? (r.index ? "/ (index)" : "(layout, sem path)") : r.path + (r.index ? " (index)" : ""));

h3("3.1 Mapa de rotas");
w(
  `${routes.length} rotas: ${appRoutes.length} em \`src/App.tsx\` e ${subRoutes.length} nos roteadores aninhados`,
  `(${subRouters.map((s) => "`" + rel(s.file) + "` montado em `" + s.mount + "`").join(", ") || "nenhum"}).`,
  "",
  "“Rota” é o caminho completo já resolvido pelo aninhamento. Rotas marcadas como *layout* não têm `path` próprio: existem só para envolver as filhas num shell.",
  "",
);
table(
  ["Rota", "Componente", "Guard/Shell", "Arquivo do componente"],
  routes
    .sort((a, b) => fmtRoute(a).localeCompare(fmtRoute(b)))
    .map((r) => [
      code(fmtRoute(r)),
      code(r.element || "—"),
      r.guards.length ? codeList(r.guards) : "—",
      (() => {
        const spec = impMapApp[r.element] ?? importMap(path.join(ROOT, r.file))[r.element];
        const resolved = resolveImport(spec, path.join(ROOT, r.file));
        return resolved ? code(rel(resolved)) : spec ? code(spec.replace(/^@\//, "src/")) : "—";
      })(),
    ]),
);

// ═══════════════════════════ 4. DADOS ═══════════════════════════
h2("4. Camada de dados: clients, schemas e tabelas");
h3("4.1 Clients");
w(
  "Um GoTrueClient só (o `supabase` principal) é dono da sessão; os clients por schema pegam o JWT dele via callback `accessToken`.",
  "Isso é deliberado: dois GoTrueClients no mesmo storage disputam `navigator.locks` e isso aparecia como `AbortError`/`FunctionsHttpError` em cascata no Sentry.",
  "",
);
const clientFiles = walk(path.join(SRC, "integrations", "supabase"), (p) => /-client\.ts$|\/client\.ts$/.test(rel(p)));
table(
  ["Client", "Schema", "Arquivo", "Tipos", "Sessão própria?"],
  clientFiles.map((f) => {
    const s = read(f);
    const name = s.match(/export\s+const\s+([A-Za-z0-9_]+)\s*=\s*createClient/)?.[1] ?? path.basename(f, ".ts");
    const schema = s.match(/schema:\s*['"]([a-z_]+)['"]/)?.[1] ?? "public";
    const types = s.match(/import\s+type\s*\{[^}]*\}\s*from\s*['"]\.\/([a-z-]+)['"]/)?.[1] ?? "—";
    return [code(name), code(schema), code(rel(f)), code(types + ".ts"), /persistSession:\s*true/.test(s) ? "sim (dono da sessão)" : "não (herda o JWT)"];
  }),
);
w(
  "Além deles, `src/integrations/supabase/invoke.ts` expõe `invokeEdgeFunction(name, body)`: força `getSession()` antes de chamar (o header que o supabase-js cacheia pode estar expirado",
  "quando a aba volta do background) e promove o corpo `{ error, error_detail }` da resposta para `error.message`, senão a UI só veria “non-2xx status code”.",
  "",
);

h3("4.2 Schemas, tabelas e colunas");
const typeFiles = [
  ["public + vanguard", path.join(SRC, "integrations", "supabase", "types.ts")],
  ["shared", path.join(SRC, "integrations", "supabase", "shared-types.ts")],
  ["core", path.join(SRC, "integrations", "supabase", "core-types.ts")],
  ["maestro", path.join(SRC, "integrations", "supabase", "maestro-types.ts")],
  ["atlas", path.join(SRC, "integrations", "supabase", "atlas-types.ts")],
  ["salus", path.join(SRC, "integrations", "supabase", "salus-types.ts")],
  ["match", path.join(SRC, "integrations", "supabase", "match-types.ts")],
  ["vanguard (ponte)", path.join(SRC, "integrations", "supabase", "vanguard-types.ts")],
];
// quem consome cada tabela (front + functions)
const tableConsumers = {};
for (const f of srcFiles) for (const t of uniq(all(read(f), RE.from))) (tableConsumers[t] ??= { front: [], back: [] }).front.push(rel(f));
for (const f of fns) for (const t of f.tables) (tableConsumers[t] ??= { front: [], back: [] }).back.push(f.name);

for (const [label, file] of typeFiles) {
  if (!exists(file)) continue;
  const parsed = parseGeneratedTypes(file) ?? {};
  for (const [schema, data] of Object.entries(parsed)) {
    if (schema.startsWith("__")) continue;
    const tableNames = Object.keys(data.tables).sort();
    const viewNames = Object.keys(data.views).sort();
    const fnNames = Object.keys(data.functions).sort();
    const enumNames = Object.keys(data.enums).sort();
    if (!tableNames.length && !viewNames.length && !fnNames.length && !enumNames.length) continue;
    h4(`Schema \`${schema}\` — ${plural(tableNames.length, "tabela", "tabelas")}, ${plural(viewNames.length, "view", "views")}, ${plural(fnNames.length, "função", "funções")}, ${plural(enumNames.length, "enum", "enums")}`);
    const handwritten = /export\s+interface\s+[A-Za-z0-9_]*Database/.test(read(file));
    w(
      handwritten
        ? `Fonte dos tipos: \`${rel(file)}\` — **escrito à mão**: cobre só o que o front consome, então o schema real no Postgres pode ter mais tabelas (a verdade está em \`supabase/migrations/\` e no ER em \`Documentation/database-er/\`).`
        : `Fonte dos tipos: \`${rel(file)}\` (gerado por \`npm run db:types\`; não editar à mão).`,
      "",
    );
    if (tableNames.length) {
      table(
        ["Tabela", "Colunas (nome: tipo)", "Consumida por (front)", "Consumida por (functions)"],
        tableNames.map((t) => {
          const cols = data.tables[t].cols;
          const cons = tableConsumers[t] ?? { front: [], back: [] };
          return [
            code(t),
            cols.length ? cols.map((c) => `\`${c.name}\`: ${mdEsc(c.type)}`).join("; ") : "—",
            cons.front.length ? codeList(uniq(cons.front), 3) : "—",
            cons.back.length ? codeList(uniq(cons.back), 4) : "—",
          ];
        }),
      );
    }
    if (viewNames.length) {
      h4(`Views do schema \`${schema}\``);
      table(["View", "Colunas"], viewNames.map((v) => [code(v), data.views[v].cols.map((c) => `\`${c.name}\`: ${mdEsc(c.type)}`).join("; ") || "—"]));
    }
    if (fnNames.length) {
      h4(`Funções/RPCs do schema \`${schema}\``);
      table(
        ["RPC", "Argumentos", "Retorno", "Chamada em"],
        fnNames.map((fnName) => {
          const fnDef = data.functions[fnName];
          const callersFront = uniq(srcFiles.filter((f) => read(f).includes(`"${fnName}"`) || read(f).includes(`'${fnName}'`)).map((f) => rel(f)));
          const callersBack = fns.filter((f) => f.rpcs.includes(fnName)).map((f) => f.name);
          return [
            code(fnName),
            fnDef.args.length ? fnDef.args.map((a) => `\`${a.name}\`: ${mdEsc(a.type)}`).join("; ") : "—",
            mdEsc(fnDef.returns) || "—",
            codeList(uniq([...callersBack, ...callersFront]), 4),
          ];
        }),
      );
    }
    if (enumNames.length) {
      h4(`Enums do schema \`${schema}\``);
      table(["Enum", "Valores"], enumNames.map((e) => [code(e), mdEsc(data.enums[e])]));
    }
  }
}

// ═══════════════════════════ 5. ENDPOINTS ═══════════════════════════
h2("5. Endpoints — Edge Functions");
w(
  `São ${fns.length} endpoints em \`supabase/functions/<nome>/index.ts\`, servidos pelo gateway do Supabase em`,
  "`https://blrufsaciiefiujeeifn.supabase.co/functions/v1/<nome>`.",
  "",
  "**Convenções que valem para todas:**",
  "",
  "- **Transporte:** `POST` com corpo JSON; `OPTIONS` respondido com os headers de CORS de `_shared/cors.ts`.",
  "- **Autenticação:** a coluna `verify_jwt` vem de `supabase/config.toml`. `false` **não** significa aberto — as funções do CORE/Maestro validam o Bearer",
  "  dentro da própria função (`admin.auth.getUser`), porque o gateway não verifica os JWTs ES256 de usuário. Entrada sem essa linha no `config.toml` aparece",
  "  no browser como “erro de CORS”: o gateway rejeita antes de os headers serem anexados.",
  "- **Privilégio:** quem escreve usa `SUPABASE_SERVICE_ROLE_KEY` (ignora RLS) **depois** de identificar o chamador.",
  "- **Erro:** corpo `{ error, error_detail? }` com status 4xx/5xx; `invokeEdgeFunction` no front promove isso para a mensagem do erro.",
  "",
  "Cada bloco abaixo traz: para que serve (texto do cabeçalho do arquivo), como autentica, o DTO de entrada, as chaves da resposta,",
  "o que consome (tabelas, RPCs, storage, módulos `_shared`, APIs externas, env vars) e **quem chama** — front e outras functions.",
  "",
);

h3("5.1 Índice de endpoints por produto");
const byProduct = {};
for (const f of fns) (byProduct[productOf(f.name)] ??= []).push(f);
for (const [, label, desc] of [[null, "Plataforma (transversal)", "Autenticação, contas, empresas, calendário, notificações e tudo que não é de um produto só."], ...PRODUCTS.map((p) => [null, p[1], p[2]])]) {
  const group = byProduct[label];
  if (!group || !group.length) continue;
  h4(`${label} — ${plural(group.length, "endpoint", "endpoints")}`);
  w(desc, "");
  table(
    ["Endpoint", "verify_jwt", "Para que serve"],
    group.sort((a, b) => a.name.localeCompare(b.name)).map((f) => [code(f.name), cfg[f.name]?.verify_jwt === false ? "false" : cfg[f.name]?.verify_jwt === true ? "true" : "_ausente no config.toml_", mdEsc(f.summary || "—")]),
  );
}

h3("5.2 Referência detalhada");
for (const f of fns) {
  h4(`\`${f.name}\``);
  const vj = cfg[f.name];
  const authBits = [];
  if (vj?.verify_jwt === true) authBits.push("gateway valida o JWT (`verify_jwt = true`)");
  else if (vj?.verify_jwt === false) authBits.push("gateway não valida (`verify_jwt = false`)");
  else authBits.push("**sem entrada em `config.toml`** — no local isso responde 404/CORS");
  if (f.usesAuthGetUser) authBits.push("valida o Bearer na função (`auth.getUser`)");
  if (f.usesServiceRole) authBits.push("usa `service_role` (ignora RLS)");
  if (f.cronSecret) authBits.push("aceita segredo de cron");

  w(
    `**Arquivo:** \`${f.file}\` · ${f.loc} linhas · **Produto:** ${productOf(f.name)}`,
    "",
    `**URL:** \`POST /functions/v1/${f.name}\`${f.methods.length ? ` · métodos tratados: ${codeList(f.methods)}` : ""}`,
    "",
    `**Auth:** ${authBits.join(" · ")}`,
    "",
  );
  if (f.doc) {
    w("**Para que serve:**", "");
    w(...f.doc.split(/\n/).map((l) => "> " + l), "");
  }
  if (f.requestFields.length) {
    w(`**Entrada** (${f.requestSource}):`, "");
    table(
      ["Campo", "Tipo", "Obrigatório", "Observação"],
      f.requestFields.map((x) => [code(x.name), x.type ? mdEsc(x.type) : "—", x.optional === null ? "—" : x.optional ? "não" : "sim", mdEsc(x.doc || "")]),
    );
  } else {
    w("**Entrada:** sem corpo detectável (ou lida de forma dinâmica).", "");
  }
  const consumo = [
    ["Tabelas", codeList(f.tables)],
    ["Schemas", codeList(f.schemas)],
    ["RPCs", codeList(f.rpcs)],
    ["Buckets de Storage", codeList(f.storage)],
    ["Módulos `_shared`", codeList(f.shared)],
    ["APIs externas", codeList(f.hosts)],
    ["Modelos de IA", codeList(f.models)],
    ["Env vars", codeList(f.envs)],
    ["Outras functions que ela chama", codeList(f.invokes)],
  ].filter(([, v]) => v !== "—");
  if (consumo.length) {
    w("**Consome:**", "");
    table(["O quê", "Quais"], consumo);
  }
  const respBits = [];
  if (f.respKeys.length) respBits.push(["Chaves da resposta", codeList(f.respKeys)]);
  if (f.statuses.length) respBits.push(["Status HTTP", codeList(f.statuses) + " (sucesso: 200)"]);
  const c = callersOf(f.name);
  respBits.push(["Chamada pelo front (invoke direto)", c.frontExplicit.length ? codeList(c.frontExplicit, 6) : "—"]);
  if (c.frontRefs.length) respBits.push(["Citada no front (wrapper/helper)", codeList(c.frontRefs, 6)]);
  if (c.back.length) respBits.push(["Chamada por outras functions", codeList(c.back, 6)]);
  w("**Devolve / para onde vai:**", "");
  table(["O quê", "Quais"], respBits);
}

// ═══════════════════════════ 6. _SHARED ═══════════════════════════
h2("6. Módulos compartilhados das functions (`_shared`)");
w(
  "Biblioteca interna das Edge Functions: o que é regra de negócio ou integração reaproveitada mora aqui, não copiada em cada função.",
  "",
);
table(
  ["Módulo", "Para que serve", "Exporta", "Usado por N functions", "Consome"],
  sharedFiles.map((f) => {
    const s = read(f);
    const name = rel(f).replace("supabase/functions/_shared/", "");
    const key = name.replace(/\.ts$/, "");
    const users = fns.filter((x) => x.shared.some((sh) => sh === key || sh.startsWith(key + "/")));
    const exps = uniq([...all(s, RE.exportFn), ...all(s, RE.exportConst), ...all(s, RE.exportIface), ...all(s, RE.exportType)]);
    const cons = uniq([
      ...all(s, RE.from).map((t) => "tabela " + t),
      ...all(s, RE.urlHost).filter((h) => !/^(esm\.sh|deno\.land|jsr\.io|raw\.githubusercontent\.com|www\.w3\.org|fonts\.)/.test(h)),
      ...all(s, RE.env).map((e) => "env " + e),
    ]);
    return [code(name), mdEsc(firstSentence(headerDoc(s), 200) || "—"), codeList(exps, 8), String(users.length), codeList(cons, 5)];
  }),
);

// ═══════════════════════════ 7. HOOKS ═══════════════════════════
h2("7. Camada de acesso a dados no front: hooks");
w(
  "Nenhum componente fala com o Supabase direto: todo acesso passa por um hook em `src/hooks`, que embala a query/mutation no React Query.",
  "É isso que dá cache, revalidação e um ponto único para mexer na consulta. A `queryKey` é o contrato do cache — quem invalida precisa dela.",
  "",
);
const hookFiles = srcFiles.filter((f) => rel(f).startsWith("src/hooks/"));
const hookGroups = {};
for (const f of hookFiles) {
  const seg = rel(f).split("/")[2];
  const group = seg.endsWith(".ts") || seg.endsWith(".tsx") ? "Transversais" : seg;
  (hookGroups[group] ??= []).push(f);
}
for (const [group, files] of Object.entries(hookGroups).sort(([a], [b]) => (a === "Transversais" ? -1 : b === "Transversais" ? 1 : a.localeCompare(b)))) {
  h3(`7.${Object.keys(hookGroups).indexOf(group) + 1} ${group === "Transversais" ? "Hooks transversais" : "Hooks de " + group} (${files.length})`);
  table(
    ["Hook / arquivo", "Para que serve", "Exporta", "Client", "Tabelas", "RPCs", "Functions", "queryKey", "Q/M"],
    files.sort().map((f) => {
      const d = parseSrcFile(f);
      return [
        code(path.basename(d.file)),
        mdEsc(d.summary || firstSentence(d.exports[0]?.doc ?? "", 160) || "—"),
        codeList(d.exports.map((e) => e.name), 4),
        d.clients.length ? mdEsc(d.clients.join(", ")) : "—",
        codeList(d.tables, 6),
        codeList(d.rpcs, 4),
        codeList(d.invokes, 4),
        d.queryKeys.length ? codeList(d.queryKeys, 2) : "—",
        `${d.queries}/${d.mutations}`,
      ];
    }),
  );
}

// ═══════════════════════════ 8. LIB ═══════════════════════════
h2("8. Regras de negócio: `src/lib`");
w(
  "Funções puras: cálculo, classificação, formatação e as regras do método. Não tocam em rede nem em React — por isso é a camada mais testada do repo",
  "(`src/lib/__tests__`) e a que dá para auditar lendo.",
  "",
);
const libFiles = srcFiles.filter((f) => rel(f).startsWith("src/lib/"));
const libGroups = {};
for (const f of libFiles) {
  const seg = rel(f).split("/")[2];
  const group = seg.endsWith(".ts") || seg.endsWith(".tsx") ? "Núcleo" : seg;
  (libGroups[group] ??= []).push(f);
}
for (const [group, files] of Object.entries(libGroups).sort(([a], [b]) => (a === "Núcleo" ? -1 : b === "Núcleo" ? 1 : a.localeCompare(b)))) {
  h3(`${group === "Núcleo" ? "Núcleo (`src/lib`)" : "`src/lib/" + group + "`"} — ${files.length} módulos`);
  for (const f of files.sort()) {
    const d = parseSrcFile(f);
    if (!d.exports.length && !d.ifaces.length) continue;
    w(`**\`${d.file}\`** · ${d.loc} linhas${d.summary ? " — " + mdEsc(d.summary) : ""}`, "");
    if (d.exports.length)
      table(
        ["Função/const exportada", "O que faz"],
        d.exports.map((e) => [code(e.name), mdEsc(e.doc || "—")]),
      );
    if (d.ifaces.length) w(`Tipos exportados: ${codeList(d.ifaces, 12)}`, "");
  }
}

// ═══════════════════════════ 9. CONTEXTS ═══════════════════════════
h2("9. Estado global: contexts");
const ctxFiles = srcFiles.filter((f) => rel(f).startsWith("src/contexts/"));
for (const f of ctxFiles.sort()) {
  const d = parseSrcFile(f);
  const s = read(f);
  h3(`\`${d.file}\``);
  if (d.doc) w(...d.doc.split("\n").map((l) => "> " + l), "");
  const ifaceBlocks = namedTypeBlocks(s);
  const ctxType = Object.keys(ifaceBlocks).find((k) => /Context(Type|Value)?$/.test(k));
  if (ctxType) {
    w(`**Contrato (\`${ctxType}\`):**`, "");
    table(
      ["Campo", "Tipo", "Observação"],
      parseFields(ifaceBlocks[ctxType]).map((x) => [code(x.name), mdEsc(x.type), mdEsc(x.doc || "")]),
    );
  }
  const info = [
    ["Exporta", codeList(d.exports.map((e) => e.name), 10)],
    ["Clients", d.clients.join(", ") || "—"],
    ["Tabelas", codeList(d.tables, 8)],
    ["RPCs", codeList(d.rpcs, 6)],
    ["Functions", codeList(d.invokes, 6)],
    ["Canais realtime", codeList(d.channels, 4)],
  ].filter(([, v]) => v !== "—");
  table(["O quê", "Quais"], info);
}

// ═══════════════════════════ 10. DATA/TYPES ═══════════════════════════
h2("10. Definições estáticas: `src/data` e `src/types`");
w(
  "`src/data` é o conteúdo do método em código: perguntas de diagnóstico, blocos, catálogos de atividade, textos de devolutiva.",
  "Não vem do banco porque é versionado junto com a lógica que o interpreta.",
  "",
);
const dataFiles = srcFiles.filter((f) => rel(f).startsWith("src/data/"));
table(
  ["Arquivo", "Para que serve", "Exporta", "Tipos"],
  dataFiles.sort().map((f) => {
    const d = parseSrcFile(f);
    return [code(d.file.replace("src/data/", "")), mdEsc(d.summary || "—"), codeList(d.exports.map((e) => e.name), 6), codeList(d.ifaces, 4)];
  }),
);
const typeFilesSrc = srcFiles.filter((f) => rel(f).startsWith("src/types/"));
if (typeFilesSrc.length) {
  h3("`src/types` — contratos compartilhados do front");
  for (const f of typeFilesSrc.sort()) {
    const s = read(f);
    const blocks = namedTypeBlocks(s);
    const d = parseSrcFile(f);
    w(`**\`${d.file}\`**${d.summary ? " — " + mdEsc(d.summary) : ""}`, "");
    for (const [name, body] of Object.entries(blocks)) {
      const fields = parseFields(body);
      if (!fields.length) continue;
      w(`\`${name}\`:`, "");
      table(["Campo", "Tipo", "Observação"], fields.map((x) => [code(x.name + (x.optional ? "?" : "")), mdEsc(x.type), mdEsc(x.doc || "")]));
    }
  }
}

// ═══════════════════════════ 11. PÁGINAS/COMPONENTES ═══════════════════════════
h2("11. Páginas e componentes");
const pageFiles = srcFiles.filter((f) => rel(f).startsWith("src/pages/"));
const routeByComponent = {};
for (const r of routes) if (r.element) (routeByComponent[r.element] ??= []).push(r.path);
h3(`11.1 Páginas (${pageFiles.length})`);
table(
  ["Arquivo", "Componente", "Rota", "Para que serve", "Hooks que usa", "Functions que chama"],
  pageFiles.sort().map((f) => {
    const d = parseSrcFile(f);
    const comp = d.default ?? d.exports[0]?.name ?? "—";
    return [
      code(d.file.replace("src/pages/", "")),
      code(comp),
      codeList(routeByComponent[comp] ?? [], 3),
      mdEsc(d.summary || "—"),
      codeList(d.hooks, 5),
      codeList(d.invokes, 3),
    ];
  }),
);
const compFiles = srcFiles.filter((f) => rel(f).startsWith("src/components/") && !rel(f).startsWith("src/components/ui/"));
const compGroups = {};
for (const f of compFiles) {
  const seg = rel(f).split("/")[2];
  (compGroups[seg.endsWith(".tsx") || seg.endsWith(".ts") ? "(raiz)" : seg] ??= []).push(f);
}
h3(`11.2 Componentes de domínio (${compFiles.length} em ${Object.keys(compGroups).length} pastas)`);
w("`src/components/ui` (primitivos shadcn/Radix) fica de fora: é design system, não domínio.", "");
table(
  ["Pasta", "Arquivos", "O que vive ali", "Hooks mais usados"],
  Object.entries(compGroups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([g, files]) => {
      const docs = files.map((f) => firstSentence(headerDoc(read(f)), 120)).filter(Boolean);
      const hooks = {};
      for (const f of files) for (const h of parseSrcFile(f).hooks) hooks[h] = (hooks[h] ?? 0) + 1;
      const top = Object.entries(hooks).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([h]) => h);
      return [code(g), String(files.length), mdEsc(docs[0] || "—"), codeList(top)];
    }),
);

// ═══════════════════════════ 12. INTEGRAÇÕES ═══════════════════════════
h2("12. Integrações externas");
w(
  "Levantado pelos hosts que aparecem em `fetch(...)` e em URLs literais das functions e dos módulos `_shared`.",
  "A última coluna é a **união** das env vars das functions daquela linha — serve para achar o segredo, não como afirmação de que toda variável listada é usada naquela chamada.",
  "",
);
const IGNORE_HOST = /^(esm\.sh|deno\.land|jsr\.io|raw\.githubusercontent\.com|www\.w3\.org|localhost|schemas?\.|fonts\.gstatic\.com)/;
const hostIndex = {};
for (const f of fns) for (const h of f.hosts) (hostIndex[h] ??= []).push(f.name);
for (const f of sharedFiles)
  for (const h of uniq(all(read(f), RE.urlHost)))
    if (!IGNORE_HOST.test(h)) (hostIndex[h] ??= []).push("_shared/" + path.basename(f));
table(
  ["Host", "Quem fala com ele", "Env vars das functions dessa linha (união)"],
  Object.entries(hostIndex)
    .filter(([h]) => !/supabase\.co$/.test(h))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([h, users]) => {
      const envs = uniq(fns.filter((f) => f.hosts.includes(h)).flatMap((f) => f.envs)).filter((e) => !/^SUPABASE_/.test(e));
      return [code(h), codeList(uniq(users), 6), codeList(envs, 4)];
    }),
);
const aiFns = fns.filter((f) => f.models.length || f.hosts.some((h) => /anthropic/.test(h)));
h3(`12.1 Uso de IA (${aiFns.length} functions)`);
table(
  ["Function", "Modelo", "Para quê"],
  aiFns.map((f) => [code(f.name), codeList(f.models), mdEsc(f.summary || "—")]),
);

// ═══════════════════════════ 13. FLUXOS ═══════════════════════════
h2("13. Fluxos ponta a ponta");
const flow = (title, desc, mermaid) => {
  h3(title);
  w(desc, "", "```mermaid", ...mermaid, "```", "");
};
flow(
  "13.1 Login e escolha de produto",
  "A sessão é do GoTrue; o papel vem de `user_roles` e a empresa ativa de `shared.companies`. Sem empresa confirmada, o app força `/selecionar-empresa` antes de `/produtos`.",
  [
    "sequenceDiagram",
    "  actor U as Usuário",
    "  participant APP as SPA (AuthContext)",
    "  participant GT as GoTrue",
    "  participant PG as Postgres (RLS)",
    "  U->>APP: e-mail + senha",
    "  APP->>GT: signInWithPassword",
    "  GT-->>APP: JWT + session",
    "  APP->>PG: select user_roles / profiles / companies",
    "  PG-->>APP: papel + empresas",
    "  APP-->>U: /selecionar-empresa → /produtos → portal do produto",
  ],
);
flow(
  "13.2 Compra (checkout)",
  "`checkout-offer` e `checkout-quote` são públicos e sem efeito colateral; o pedido e o fulfillment passam por Pagar.me e concedem acesso ao produto.",
  [
    "sequenceDiagram",
    "  actor C as Comprador",
    "  participant UI as /checkout/:offerSlug",
    "  participant QO as checkout-offer",
    "  participant QQ as checkout-quote",
    "  participant OR as checkout-order",
    "  participant PM as Pagar.me",
    "  participant PG as Postgres",
    "  C->>UI: abre a oferta",
    "  UI->>QO: slug",
    "  QO-->>UI: oferta + meios + parcelas",
    "  C->>UI: quantidade / cupom / parcelas",
    "  UI->>QQ: quote",
    "  QQ-->>UI: pricing + installment_options",
    "  C->>UI: finalizar",
    "  UI->>OR: dados do pedido",
    "  OR->>PM: cria cobrança",
    "  PM-->>OR: status / pix / boleto",
    "  OR->>PG: pedido + concessão de produto",
    "  OR-->>UI: confirmação",
  ],
);
flow(
  "13.3 Contrato assinado → onboarding → conta",
  "O webhook da ClickSign dispara a extração do contrato; o link público de onboarding usa desafio de e-mail (não exige login) e cria conta + empresa no fim.",
  [
    "sequenceDiagram",
    "  participant CS as ClickSign",
    "  participant WH as clicksign-webhook",
    "  participant EX as clicksign-extract-contract",
    "  participant PG as Postgres",
    "  actor CL as Cliente",
    "  participant OB as /onboarding/:token",
    "  participant OS as onboarding-submit",
    "  CS->>WH: evento de documento assinado",
    "  WH->>EX: extrai dados do PDF",
    "  EX->>PG: grava contrato + prefill",
    "  PG-->>CL: e-mail com link do formulário",
    "  CL->>OB: abre o link",
    "  OB->>OS: desafio de e-mail",
    "  OS-->>OB: prefill travado do contrato",
    "  CL->>OB: responde o wizard",
    "  OB->>OS: respostas",
    "  OS->>PG: cria conta, empresa e acesso ao produto",
  ],
);
flow(
  "13.4 Diagnóstico Vanguard → devolutiva",
  "As respostas são salvas pelo front; o motor do método (`src/lib/vanguard-methodology.ts`) calcula notas ajustadas e brutas, e a devolutiva é gerada por IA em edge function.",
  [
    "flowchart LR",
    "  Q[\"Perguntas em src/data\"] --> F[\"Form do diagnóstico\"]",
    "  F -->|respostas + evidências| PG[(\"Postgres\")]",
    "  PG --> M[\"vanguard-methodology.ts<br/>5 pilares · Likert 1-5<br/>evidência fraca derruba nota ≥4 para 3<br/>PPI = (5 - nota) × impacto\"]",
    "  M --> D[\"Devolutiva · edge function + Claude\"]",
    "  D --> PDF[\"Relatório / PDF\"]",
  ],
);
flow(
  "13.5 CORE: entrevistas → extração → notas → matriz",
  "Pipeline em fases, cada uma uma function: agenda e grava a reunião, transcreve, extrai por bloco, pontua por pilar e consolida a matriz do ciclo.",
  [
    "flowchart TB",
    "  A[\"core-book-dono-interview<br/>core-book-leader-interview\"] --> B[\"core-create-meeting<br/>Google Calendar + Meet\"]",
    "  B --> C[\"core-poll-meeting-transcripts<br/>core-fetch-meeting-artifacts\"]",
    "  C --> D[\"core-extract-interview<br/>Claude + schema zod\"]",
    "  D --> E[\"core-score-pilar<br/>nota 1-5 por subcritério\"]",
    "  E --> F[\"core-compute-matriz<br/>core-derive-signals\"]",
    "  F --> G[\"Devolutiva e documentos do ciclo\"]",
  ],
);

// ═══════════════════════════ 14. CI/CD ═══════════════════════════
h2("14. CI/CD, deploy e migrations");
const wf = walk(path.join(ROOT, ".github", "workflows"), (p) => /\.ya?ml$/.test(p));
for (const f of wf) {
  const s = read(f);
  h3(`\`${rel(f)}\``);
  const name = s.match(/^name:\s*(.+)$/m)?.[1] ?? "—";
  const on = s.match(/^on:[\s\S]*?(?=^\w)/m)?.[0] ?? "";
  const jobs = all(s, /^ {2}([a-z0-9_-]+):$/gm);
  const steps = all(s, /- run: (.+)$/gm);
  table(
    ["Campo", "Valor"],
    [
      ["Nome", mdEsc(name)],
      ["Dispara em", code(on.replace(/\s+/g, " ").replace(/^on:\s*/, "").trim())],
      ["Jobs", codeList(jobs)],
      ["Comandos", codeList(steps, 10)],
    ],
  );
}
w(
  "**Front:** quem publica é a integração Git do Netlify, que builda do repo com o `netlify.toml` da raiz. O workflow de CI **não** faz deploy do front — só verifica (lint + testes + build).",
  "",
  "**Migrations:** o caminho padrão é merge em `main`, e a integração Supabase↔GitHub aplica. Aplicar direto em produção (`supabase db push`) só com aprovação explícita,",
  "porque descasa o histórico de migrations do repo e trava os pushes seguintes.",
  "",
  "**Edge functions:** `npm run deploy:functions -- <nome>`, ou o workflow `deploy-supabase.yml`, que descobre pelo diff do push quais funções mudaram e sobe só essas.",
  "",
  "**Auth:** nunca `supabase config push` — o bloco `[auth]` do `config.toml` tem valores de desenvolvimento (`site_url = http://localhost:8080`) e sobrescrever isso em produção quebra todo e-mail de recuperação de senha.",
  "",
);

// ═══════════════════════════ 15. APÊNDICE ═══════════════════════════
h2("15. Apêndice: índice reverso");
h3("15.1 Tabela → quem consome");
table(
  ["Tabela", "Functions", "Arquivos do front"],
  Object.entries(tableConsumers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([t, c]) => [code(t), codeList(uniq(c.back), 8), codeList(uniq(c.front), 6)]),
);
h3("15.2 Endpoint → quem chama");
table(
  ["Endpoint", "Chamadores"],
  fns.map((f) => {
    const c = callersOf(f.name);
    return [code(f.name), codeList(uniq([...c.frontExplicit, ...c.frontRefs, ...c.back]), 8)];
  }),
);
const orphanFns = fns.filter((f) => {
  const c = callersOf(f.name);
  return !c.frontExplicit.length && !c.frontRefs.length && !c.back.length;
});
h3("15.3 Endpoints sem chamador no repo");
w(
  "Não significa morto: webhook de terceiro, cron, script manual ou chamada por URL montada em runtime não aparecem como `invoke(\"nome\")`.",
  "Serve como ponto de partida para limpeza.",
  "",
);
table(["Endpoint", "verify_jwt", "Para que serve"], orphanFns.map((f) => [code(f.name), String(cfg[f.name]?.verify_jwt ?? "—"), mdEsc(f.summary || "—")]));

// ═══════════════════════════ escrita ═══════════════════════════
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_MD, B.join("\n") + "\n", "utf8");
const kb = (fs.statSync(OUT_MD).size / 1024).toFixed(0);
console.log(`OK  ${rel(OUT_MD)}  (${kb} KB, ${B.length} linhas)`);
console.log(`    ${fns.length} endpoints · ${routes.length} rotas · ${sharedFiles.length} módulos _shared · ${srcFiles.length} arquivos de src`);
