/**
 * Edição de texto dos relatórios gerados: transforma qualquer report (JSON de
 * shape livre) numa lista plana de campos de texto editáveis e aplica as
 * alterações de volta sem tocar na estrutura — números, arrays, chaves e
 * ordem ficam intactos, só as strings mudam.
 *
 * É o que permite ao consultor ajustar a redação de QUALQUER relatório antes
 * de baixar o PDF, sem um editor dedicado por schema (o Diagnóstico mantém o
 * seu, campo a campo com orçamento; este é o genérico dos demais).
 */

export interface CampoTexto {
  /** Caminho até a string, ex.: "decisao.justificativa", "key_results.0.declaracao". */
  path: string;
  /** Rótulo humano derivado do caminho. */
  label: string;
  valor: string;
}

/** Chaves que não são prosa — editar quebraria vínculos ou enums. */
const CHAVES_PROTEGIDAS = new Set(["id", "pilar", "kpi"]);

function humanizar(segmento: string): string {
  return segmento
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

function labelDoPath(path: string): string {
  const partes = path.split(".");
  const out: string[] = [];
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i];
    if (/^\d+$/.test(p)) {
      // índice de array vira numeração humana no segmento anterior
      const anterior = out.pop() ?? "";
      out.push(`${anterior} ${Number(p) + 1}`);
    } else {
      out.push(humanizar(p));
    }
  }
  return out.join(" · ");
}

export function extrairCamposDeTexto(report: unknown): CampoTexto[] {
  const campos: CampoTexto[] = [];
  const walk = (valor: unknown, path: string, chave: string) => {
    if (typeof valor === "string") {
      if (CHAVES_PROTEGIDAS.has(chave)) return;
      campos.push({ path, label: labelDoPath(path), valor });
      return;
    }
    if (Array.isArray(valor)) {
      valor.forEach((item, i) => walk(item, path ? `${path}.${i}` : String(i), chave));
      return;
    }
    if (valor && typeof valor === "object") {
      for (const [k, v] of Object.entries(valor)) {
        walk(v, path ? `${path}.${k}` : k, k);
      }
    }
  };
  walk(report, "", "");
  return campos;
}

/**
 * Aplica edições (path → novo texto) devolvendo um novo report; caminhos que
 * não existem mais (report regenerado no meio) são ignorados em silêncio.
 */
export function aplicarCamposDeTexto(
  report: unknown,
  edicoes: Record<string, string>,
): unknown {
  const clone = structuredClone(report);
  for (const [path, valor] of Object.entries(edicoes)) {
    const partes = path.split(".");
    let alvo: unknown = clone;
    let ok = true;
    for (let i = 0; i < partes.length - 1; i++) {
      const p = partes[i];
      if (Array.isArray(alvo)) alvo = alvo[Number(p)];
      else if (alvo && typeof alvo === "object")
        alvo = (alvo as Record<string, unknown>)[p];
      else { ok = false; break; }
      if (alvo == null) { ok = false; break; }
    }
    if (!ok) continue;
    const ultima = partes[partes.length - 1];
    if (Array.isArray(alvo)) {
      if (typeof alvo[Number(ultima)] === "string") alvo[Number(ultima)] = valor;
    } else if (alvo && typeof alvo === "object") {
      const o = alvo as Record<string, unknown>;
      if (typeof o[ultima] === "string") o[ultima] = valor;
    }
  }
  return clone;
}
