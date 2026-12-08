// Pipeline completo da documentação de arquitetura:
//   1. extrai do código           → Documentation/arquitetura/BRLLABS-Arquitetura.md
//   2. renderiza (Chrome/Mermaid) → Documentation/arquitetura/PDF/BRLLABS-Arquitetura.pdf
//   3. publica na raiz            → BRLLABS-Arquitetura.pdf
//
// Uso: npm run docs:arquitetura
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const run = (args) => {
  const r = spawnSync(process.execPath, args, { stdio: "inherit", cwd: ROOT });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

run([path.join("scripts", "docs-arquitetura.mjs")]);
run([path.join("scripts", "docs-pdf.mjs"), path.join("Documentation", "arquitetura")]);

const from = path.join(ROOT, "Documentation", "arquitetura", "PDF", "BRLLABS-Arquitetura.pdf");
const to = path.join(ROOT, "BRLLABS-Arquitetura.pdf");
fs.copyFileSync(from, to);
console.log(`OK  ${path.basename(to)} na raiz (${(fs.statSync(to).size / 1048576).toFixed(1)} MB)`);
