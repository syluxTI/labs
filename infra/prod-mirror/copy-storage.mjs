#!/usr/bin/env node
// Copia os ARQUIVOS do Storage da produção para o espelho.
//
// O dump já trouxe os registros (storage.objects); aqui vêm os bytes. A lista
// sai do próprio banco do espelho, cada arquivo é baixado da produção para
// storage-cache/ (permite retomar: arquivo já baixado com o tamanho certo é
// pulado) e enviado ao Storage do espelho com upsert. No fim, o dono original
// (owner/owner_id) de cada objeto é restaurado — o upload com service_role o
// apagaria, e policies podem depender dele.
//
// Uso (via mirror.sh storage):  node copy-storage.mjs [--dry-run] [--bucket=nome]
// Variáveis: PROD_SUPABASE_URL, PROD_SERVICE_ROLE_KEY, MIRROR_API_URL,
//            MIRROR_SERVICE_ROLE_KEY, MIRROR_DB_CONTAINER

import { execFileSync } from "node:child_process";
import { createReadStream, createWriteStream, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = join(HERE, "storage-cache");
const CONCURRENCY = 6;

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const ONLY_BUCKET = args.find((a) => a.startsWith("--bucket="))?.split("=")[1];

function env(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`Falta a variável ${name}.`);
    process.exit(1);
  }
  return v;
}

const PROD_URL = env("PROD_SUPABASE_URL").replace(/\/$/, "");
const PROD_KEY = env("PROD_SERVICE_ROLE_KEY");
const MIRROR_URL = env("MIRROR_API_URL").replace(/\/$/, "");
const MIRROR_KEY = env("MIRROR_SERVICE_ROLE_KEY");
const DB = env("MIRROR_DB_CONTAINER");

/** Chave legada (JWT) vai também no Authorization; a nova (sb_secret_…) só no apikey. */
function authHeaders(key) {
  return key.startsWith("eyJ")
    ? { apikey: key, Authorization: `Bearer ${key}` }
    : { apikey: key };
}

// Superusuário do espelho (mesmo do restore); a senha é a padrão do stack local.
function psql(sql) {
  return execFileSync(
    "docker",
    [
      "exec", "-i", "-e", "PGPASSWORD=postgres", DB,
      "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-At", "-c", sql,
    ],
    { encoding: "utf8", maxBuffer: 1024 * 1024 * 512 },
  ).trim();
}

const encodePath = (name) => name.split("/").map(encodeURIComponent).join("/");

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(1)} ${units[i]}`;
}

// ── Lista de objetos (do banco do espelho, igual ao de prod no momento do dump)
const bucketFilter = ONLY_BUCKET ? `AND bucket_id = '${ONLY_BUCKET.replace(/'/g, "''")}'` : "";
const objects = JSON.parse(
  psql(`
    SELECT coalesce(json_agg(json_build_object(
      'bucket', bucket_id,
      'name', name,
      'mimetype', metadata->>'mimetype',
      'size', coalesce((metadata->>'size')::bigint, 0)
    ) ORDER BY bucket_id, name), '[]')
    FROM storage.objects
    WHERE name NOT LIKE '%.emptyFolderPlaceholder' ${bucketFilter}
  `) || "[]",
);

const byBucket = new Map();
for (const o of objects) {
  const b = byBucket.get(o.bucket) ?? { count: 0, bytes: 0 };
  b.count++;
  b.bytes += Number(o.size);
  byBucket.set(o.bucket, b);
}
const totalBytes = objects.reduce((s, o) => s + Number(o.size), 0);
console.log(`Objetos a copiar: ${objects.length} (${formatBytes(totalBytes)})`);
for (const [bucket, b] of byBucket) {
  console.log(`  ${bucket.padEnd(28)} ${String(b.count).padStart(7)}  ${formatBytes(b.bytes)}`);
}
if (DRY_RUN || objects.length === 0) process.exit(0);

// Guarda o dono original uma única vez (antes do primeiro upload).
psql(`
  SET client_min_messages TO warning;
  CREATE SCHEMA IF NOT EXISTS mirror_meta;
  CREATE TABLE IF NOT EXISTS mirror_meta.objects_original AS
    SELECT bucket_id, name, owner, owner_id, created_at FROM storage.objects;
`);

// ── Cópia
let done = 0;
let skippedDownload = 0;
const failures = [];

async function download(o, file) {
  try {
    if (statSync(file).size === Number(o.size)) {
      skippedDownload++;
      return;
    }
  } catch {
    // ainda não está no cache
  }
  const res = await fetch(`${PROD_URL}/storage/v1/object/${o.bucket}/${encodePath(o.name)}`, {
    headers: authHeaders(PROD_KEY),
  });
  if (!res.ok) throw new Error(`download ${res.status}: ${(await res.text()).slice(0, 200)}`);
  mkdirSync(dirname(file), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
}

async function upload(o, file) {
  const res = await fetch(`${MIRROR_URL}/storage/v1/object/${o.bucket}/${encodePath(o.name)}`, {
    method: "POST",
    headers: {
      ...authHeaders(MIRROR_KEY),
      "Content-Type": o.mimetype || "application/octet-stream",
      "x-upsert": "true",
    },
    body: createReadStream(file),
    duplex: "half",
  });
  if (!res.ok) throw new Error(`upload ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function worker(queue) {
  for (let o = queue.shift(); o; o = queue.shift()) {
    const file = join(CACHE, o.bucket, o.name);
    try {
      await download(o, file);
      await upload(o, file);
    } catch (err) {
      failures.push({ bucket: o.bucket, name: o.name, error: String(err.message ?? err) });
    }
    done++;
    if (done % 50 === 0 || done === objects.length) {
      console.log(`  ${done}/${objects.length} (falhas: ${failures.length})`);
    }
  }
}

const queue = [...objects];
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker(queue)));

// Restaura o dono original (o upload com service_role zera owner/owner_id).
psql(`
  UPDATE storage.objects o
     SET owner = m.owner, owner_id = m.owner_id, created_at = m.created_at
    FROM mirror_meta.objects_original m
   WHERE o.bucket_id = m.bucket_id AND o.name = m.name;
`);

console.log(
  `Concluído: ${objects.length - failures.length} copiados ` +
    `(${skippedDownload} já estavam no cache), ${failures.length} falhas.`,
);
if (failures.length) {
  const out = join(HERE, "storage-failures.json");
  writeFileSync(out, JSON.stringify(failures, null, 2));
  console.log(`Falhas listadas em ${out} — rode de novo para tentar só o que faltou.`);
  process.exit(1);
}
