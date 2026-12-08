import { supabase } from "@/integrations/supabase/client";
import { getStatusLabel } from "@/lib/journey-status";
import { colunaDoStatus, KANBAN_COLUMNS, statusNoQuadro } from "@/lib/vanguard-pipeline";
import type { KanbanCompany } from "@/components/shared/CompanyKanbanBoard";

/**
 * Exportação do Pipeline do Vanguard em planilha (.xlsx): uma linha por
 * empresa do quadro, na ordem das colunas, com a etapa e os dados de contato.
 * Exporta o que está na tela (busca e "Minha carteira" incluídas); empresa
 * cujo status não cai em nenhuma coluna não aparece no quadro e fica fora.
 */

/** O que o quadro não carrega e a planilha completa na hora de exportar. */
export interface DadosExtras {
  cnpj: string | null;
  website: string | null;
  funcionarios: number | null;
  clienteDesde: string | null;
  contatoNome: string | null;
  contatoCargo: string | null;
  contatoEmail: string | null;
  contatoTelefone: string | null;
  cs: string | null;
}

export type LinhaDoPipeline = Record<string, string | number | null>;

const DIA_MS = 24 * 60 * 60 * 1000;

function dataBr(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

function diasDesde(iso: string | null | undefined, hoje: Date): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((hoje.getTime() - t) / DIA_MS));
}

/** Linhas da planilha, na ordem do quadro (coluna → etapa → empresa). */
export function montarLinhasDoPipeline(
  empresas: KanbanCompany[],
  extras: Map<string, DadosExtras>,
  hoje: Date = new Date(),
): LinhaDoPipeline[] {
  return empresas
    .map((c) => {
      const status = statusNoQuadro(c);
      return { c, status, onde: colunaDoStatus(status) };
    })
    .filter((x) => x.onde !== null)
    .sort(
      (a, b) =>
        a.onde!.ordem - b.onde!.ordem ||
        a.onde!.ordemStatus - b.onde!.ordemStatus ||
        (a.c.trading_name || a.c.name).localeCompare(b.c.trading_name || b.c.name, "pt-BR"),
    )
    .map(({ c, status, onde }) => {
      const e = extras.get(c.id);
      return {
        "Coluna do pipeline": onde!.coluna.label,
        Etapa: getStatusLabel(status),
        Empresa: c.trading_name || c.name,
        "Razão social": c.name,
        CNPJ: e?.cnpj ?? null,
        Segmento: c.segment,
        Funcionários: e?.funcionarios ?? null,
        Site: e?.website ?? null,
        "Dono / contato principal": e?.contatoNome ?? c.owner_name ?? null,
        Cargo: e?.contatoCargo ?? null,
        "E-mail": e?.contatoEmail ?? null,
        Telefone: e?.contatoTelefone ?? null,
        Consultor: c.consultant_name ?? null,
        CS: e?.cs ?? null,
        "Health score": c.health_score,
        "Empresa ativa": c.is_active === false ? "Não" : "Sim",
        "Cliente desde": dataBr(e?.clienteDesde),
        "Devolutiva publicada em": dataBr(c.reports_published_at),
        "Última mudança de etapa": dataBr(c.updated_at),
        "Dias sem mudança": diasDesde(c.updated_at, hoje),
        "Último acesso do cliente": dataBr(c.last_sign_in_at),
        "Dias sem acesso": diasDesde(c.last_sign_in_at, hoje),
      };
    });
}

/** Quantas empresas em cada coluna (aba "Resumo"). */
export function resumoPorColuna(linhas: LinhaDoPipeline[]): LinhaDoPipeline[] {
  const resumo: LinhaDoPipeline[] = KANBAN_COLUMNS.map((col) => ({
    "Coluna do pipeline": col.label,
    Empresas: linhas.filter((l) => l["Coluna do pipeline"] === col.label).length,
  }));
  resumo.push({ "Coluna do pipeline": "Total", Empresas: linhas.length });
  return resumo;
}

/** `.in()` em lotes — muitas empresas estourariam o tamanho da URL. */
async function emLotes<T>(ids: string[], buscar: (lote: string[]) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await buscar(ids.slice(i, i + 100));
    out.push(...(data ?? []));
  }
  return out;
}

/** CNPJ, site, contato principal e CS das empresas — o que o quadro não carrega. */
export async function buscarDadosExtras(ids: string[]): Promise<Map<string, DadosExtras>> {
  const [empresas, contatos, equipe] = await Promise.all([
    emLotes<{ id: string; cnpj: string | null; website: string | null; number_employees: number | null; created_at: string | null }>(
      ids,
      (lote) => supabase.from("companies").select("id, cnpj, website, number_employees, created_at").in("id", lote) as never,
    ),
    emLotes<{
      company_id: string;
      name: string;
      last_name: string | null;
      role: string | null;
      email: string | null;
      phone: string | null;
      is_primary: boolean | null;
    }>(ids, (lote) =>
      supabase
        .from("company_contacts")
        .select("company_id, name, last_name, role, email, phone, is_primary")
        .in("company_id", lote)
        .or("is_primary.eq.true,is_decision_maker.eq.true") as never,
    ),
    emLotes<{ company_id: string; user_id: string; is_primary: boolean | null }>(ids, (lote) =>
      supabase
        .from("company_team_members")
        .select("company_id, user_id, is_primary")
        .in("company_id", lote)
        .eq("role", "cs") as never,
    ),
  ]);

  const nomes = new Map<string, string>();
  const userIds = [...new Set(equipe.map((t) => t.user_id))];
  for (const p of await emLotes<{ id: string; full_name: string | null; email: string | null }>(userIds, (lote) =>
    supabase.from("profiles").select("id, full_name, email").in("id", lote) as never,
  )) {
    nomes.set(p.id, p.full_name || p.email || "");
  }

  const extras = new Map<string, DadosExtras>();
  const doId = (id: string) => {
    let e = extras.get(id);
    if (!e) {
      e = {
        cnpj: null,
        website: null,
        funcionarios: null,
        clienteDesde: null,
        contatoNome: null,
        contatoCargo: null,
        contatoEmail: null,
        contatoTelefone: null,
        cs: null,
      };
      extras.set(id, e);
    }
    return e;
  };

  for (const c of empresas) {
    Object.assign(doId(c.id), {
      cnpj: c.cnpj,
      website: c.website,
      funcionarios: c.number_employees,
      clienteDesde: c.created_at,
    });
  }
  // Contato principal antes do decisor, como no quadro.
  for (const c of [...contatos].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary))) {
    const e = doId(c.company_id);
    if (e.contatoNome) continue;
    Object.assign(e, {
      contatoNome: [c.name, c.last_name].filter(Boolean).join(" "),
      contatoCargo: c.role,
      contatoEmail: c.email,
      contatoTelefone: c.phone,
    });
  }
  const csPorEmpresa = new Map<string, string[]>();
  for (const t of [...equipe].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary))) {
    const nome = nomes.get(t.user_id);
    if (!nome) continue;
    csPorEmpresa.set(t.company_id, [...(csPorEmpresa.get(t.company_id) ?? []), nome]);
  }
  for (const [id, lista] of csPorEmpresa) doId(id).cs = lista.join(", ");

  return extras;
}

/** Monta e baixa `pipeline-vanguard-AAAA-MM-DD.xlsx` (abas "Pipeline" e "Resumo"). */
export async function baixarPlanilhaDoPipeline(empresas: KanbanCompany[]): Promise<number> {
  const extras = await buscarDadosExtras(empresas.map((c) => c.id));
  const linhas = montarLinhasDoPipeline(empresas, extras);
  const XLSX = await import("xlsx");

  const aba = XLSX.utils.json_to_sheet(linhas);
  const cabecalho = Object.keys(linhas[0] ?? {});
  aba["!cols"] = cabecalho.map((h) => ({
    wch: Math.min(48, Math.max(h.length, ...linhas.map((l) => String(l[h] ?? "").length)) + 2),
  }));
  if (linhas.length > 0) {
    aba["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: linhas.length, c: cabecalho.length - 1 } }) };
  }

  const resumo = XLSX.utils.json_to_sheet(resumoPorColuna(linhas));
  resumo["!cols"] = [{ wch: 22 }, { wch: 10 }];

  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, aba, "Pipeline");
  XLSX.utils.book_append_sheet(livro, resumo, "Resumo");
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  XLSX.writeFile(livro, `pipeline-vanguard-${hoje}.xlsx`);
  return linhas.length;
}
