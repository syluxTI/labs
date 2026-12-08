import { supabase } from "@/integrations/supabase/client";

// Criação de empresa pelo próprio usuário (diálogos de /selecionar-empresa,
// BRL-310). A RPC create_my_company cria a linha e a vinculação (e valida o
// CNPJ com security definer — RLS esconde as companies dos outros); os campos
// ricos que a RPC não recebe entram por UPDATE em seguida (policies de dono/
// sócio permitem). Falha no UPDATE não desfaz a criação — a empresa já é do
// usuário e ele pode completar depois; o caller decide como avisar.

export interface CreateMyCompanyInput {
  name: string;
  cnpj?: string | null;
  segment?: string | null;
  services_description?: string | null;
  website?: string | null;
  /** Demais colunas de shared.companies preenchíveis pelo usuário. */
  extras?: Record<string, unknown>;
}

export interface CreateMyCompanyResult {
  companyId: string;
  /** Erro não-fatal ao gravar os campos extras (empresa já criada). */
  extrasError: string | null;
}

/** "150.000,50" | "150000.50" | "150.000" | "150000" → número;
 *  vazio/inválido → null. Ponto sem vírgula só é decimal quando não segue o
 *  agrupamento de milhar ("20.000" → 20000; "20.5" → 20.5). */
export function parseBRLNumber(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const normalized = s.includes(",")
    ? s.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(s)
      ? s.replace(/\./g, "")
      : s;
  const n = Number(normalized.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Valor monetário mascarado → inteiro em reais, centavos descartados
 *  ("20.000,90" → 20000). As colunas monetárias guardam reais inteiros. */
export function parseBRLInteger(raw: string): number | null {
  const n = parseBRLNumber(raw);
  return n === null ? null : Math.trunc(n);
}

/** Campos numéricos não monetários (anos, colaboradores, unidades): só
 *  dígitos inteiros — sem separadores. */
export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Máscara monetária BRL estilo bancário, aplicada a cada tecla: os dígitos
 *  entram pela direita (centavos) e vírgula/ponto aparecem ao vivo.
 *  "2" → "0,02"; "20000" → "200,00"; "2000000" → "20.000,00". */
export function formatBRLInput(value: string): string {
  const digits = value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 15);
  if (!digits) return "";
  const padded = digits.padStart(3, "0");
  const cents = padded.slice(-2);
  const int = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${int},${cents}`;
}

export function formatCNPJ(value: string): string {
  const n = value.replace(/\D/g, "");
  return n
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2")
    .slice(0, 18);
}

export async function createMyCompany(
  input: CreateMyCompanyInput,
): Promise<CreateMyCompanyResult> {
  const { data, error } = await supabase.rpc("create_my_company" as never, {
    p_name: input.name.trim(),
    p_cnpj: input.cnpj?.replace(/\D/g, "") || null,
    p_segment: input.segment?.trim() || null,
    p_services_description: input.services_description?.trim() || null,
    p_website: input.website?.trim() || null,
  } as never);
  if (error) throw error;
  const companyId = data as unknown as string;

  const extras = Object.fromEntries(
    Object.entries(input.extras ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
  let extrasError: string | null = null;
  if (Object.keys(extras).length > 0) {
    const { error: updateError } = await supabase
      .from("companies")
      .update(extras)
      .eq("id", companyId);
    if (updateError) extrasError = updateError.message;
  }

  return { companyId, extrasError };
}
