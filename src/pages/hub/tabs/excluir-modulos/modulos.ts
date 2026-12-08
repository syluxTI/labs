/**
 * Catálogo e exclusão de conteúdo por módulo (aba "Excluir módulos" do Hub).
 *
 * Reaproveita as RPCs que já existiam para o botão "Resetar" da aba Atividades
 * (migração 20260626120000_admin_reset_activities_archive.sql):
 *
 *   maestro.admin_reset_submissions(p_user_id, p_activity_key, p_reason)
 *   atlas.admin_reset_submissions  (idem)
 *   salus.admin_reset_submissions  (idem)
 *   vanguard.admin_reset_trilhas   (p_user_id, p_aula_id, p_reason)
 *
 * Todas são SECURITY DEFINER e exigem admin (`is_admin()` de cada schema), e
 * todas são SOFT-DELETE: copiam para `*_archive` com quem/quando/motivo e
 * apagam das tabelas vivas. `p_activity_key`/`p_aula_id` nulo = módulo todo.
 *
 * ── Os nomes ────────────────────────────────────────────────────────────────
 * "Focus" é o Atlas: `src/data/atlas/program.ts` abre com "Atlas (Focus 2026)".
 * "Pulso" é o schema `salus` (idem src/data/salus/program.ts). Mantemos o
 * schema real no `ModuloDef.schema` pra não haver dúvida na hora da RPC.
 *
 * ── A pegadinha do Dia 2 dos eventos ────────────────────────────────────────
 * No Atlas e no Pulso, as atividades do Dia 2 são embeds do Maestro: gravam em
 * `maestro.activity_submissions`, não na tabela do evento (ver EventProductViewer
 * e scripts/reset-atlas-modulo-cliente.sql). Logo `atlas.admin_reset_submissions`
 * com chave nula NÃO as apaga. Por isso cada atividade carrega `origem`, e o
 * "excluir o módulo todo" recebe à parte as chaves Maestro a limpar — senão o
 * admin acha que zerou o módulo e sobraram 4 atividades.
 *
 * Como essas linhas são as MESMAS do produto Maestro do cliente, elas só entram
 * na conta do evento se ele estiver inscrito nele (`event_enrollments`) — mesma
 * regra que a aba Atividades já usa.
 */
import { supabase } from "@/integrations/supabase/client";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { maestroProgram } from "@/data/maestro/program";
import { atlasProgram } from "@/data/atlas/program";
import { salusProgram } from "@/data/salus/program";
import { buildBlocoIndex, prettifyKey } from "../atividades/shared";

/* eslint-disable @typescript-eslint/no-explicit-any */

export type ModuloId = "vanguard" | "maestro" | "focus" | "salus";

export interface ModuloDef {
  id: ModuloId;
  /** Rótulo da pílula. */
  label: string;
  /** Nome completo (tooltip) — deixa claro qual produto/schema é. */
  nomeCompleto: string;
  /** Schema no Postgres (é ele que vai na RPC). */
  schema: "vanguard" | "maestro" | "atlas" | "salus";
  /** Slug em `shared.company_entitlements.product` — só pra marcar quem tem acesso. */
  entitlement: string;
  accent: string;
  /** O que a exclusão total apaga, em uma linha (vai no diálogo). */
  resumo: string;
  /** Efeito colateral de excluir UMA atividade, quando há algo a avisar. */
  notaAtividade?: string;
}

export const MODULOS: ModuloDef[] = [
  {
    id: "vanguard",
    label: "Vanguard",
    nomeCompleto: "Vanguard — Trilhas",
    schema: "vanguard",
    entitlement: "vanguard",
    accent: "#93000E",
    resumo: "as respostas das trilhas e a conclusão das aulas",
    notaAtividade:
      "A conclusão da aula também é apagada, então ela reabre para o cliente. " +
      "Em aula sem pergunta a conclusão é o único registro — o contador fica em 1.",
  },
  {
    id: "maestro",
    label: "Maestro",
    nomeCompleto: "Maestro IA",
    schema: "maestro",
    entitlement: "maestro",
    accent: "#E63534",
    resumo: "as respostas e os documentos das atividades",
  },
  {
    id: "focus",
    label: "Focus",
    nomeCompleto: "Focus — Atlas (schema atlas)",
    schema: "atlas",
    entitlement: "atlas",
    accent: "#8BBF4A",
    resumo: "as respostas e os documentos do evento",
  },
  {
    id: "salus",
    label: "Pulso",
    nomeCompleto: "Pulso (schema salus)",
    schema: "salus",
    entitlement: "salus",
    accent: "#5EC3E6",
    resumo: "as respostas e os documentos do evento",
  },
];

export interface AtividadeDef {
  /** `activity_key` (Maestro/Focus/Pulso) ou `aula_id` (Vanguard). */
  id: string;
  label: string;
  /** Onde a atividade vive no programa — texto curto, só pra identificar. */
  hint?: string;
  /** Tabela onde o conteúdo mora: a do próprio módulo ou a do Maestro. */
  origem: "proprio" | "maestro";
}

export interface ConteudoModulo {
  /**
   * id da atividade → quantos registros o usuário tem nela. Só contém as
   * atividades que ele REALIZOU; o que ele não fez não aparece.
   */
  porAtividade: Record<string, number>;
  /** Soma de tudo que a exclusão total levaria. */
  total: number;
}

/** Conteúdo de um módulo por usuário. Todo id pedido tem entrada (vazia se nada). */
export type ConteudoPorUsuario = Record<string, ConteudoModulo>;
/** Conteúdo de todos os módulos para o recorte de usuários visível na tabela. */
export type ConteudoEmLote = Record<ModuloId, ConteudoPorUsuario>;

/* ============================ query keys ============================ */

export const keyCatalogo = (id: ModuloId) => ["excluir-modulos", "catalogo", id] as const;
/**
 * Uma chave para o recorte inteiro: o conteúdo dos 4 módulos de todas as linhas
 * visíveis vem numa busca em lote. Por usuário seriam 4 queries por linha — 100
 * numa tabela de 25 — e a pílula precisa do número ANTES de qualquer clique.
 */
export const keyConteudoLote = (userIds: string[]) =>
  ["excluir-modulos", "conteudo-lote", [...userIds].sort().join(",")] as const;

/**
 * Chaves da aba Atividades que leem o mesmo dado. Invalidadas junto para que as
 * duas abas nunca mostrem números diferentes.
 */
export function chavesDaAbaAtividades(m: ModuloDef, userId: string): unknown[][] {
  if (m.id === "vanguard") {
    return [
      ["atividades-trilhas", userId],
      ["atividades-trilhas-reset-history", userId],
    ];
  }
  if (m.id === "maestro") {
    return [
      ["atividades-maestro", userId],
      ["atividades-reset-history", userId],
    ];
  }
  return [
    ["atividades-event", m.schema, userId],
    ["atividades-reset-history", userId],
  ];
}

/* ============================ catálogo ============================ */

const PROGRAMA: Record<"maestro" | "atlas" | "salus", any[]> = {
  maestro: maestroProgram as any[],
  atlas: atlasProgram as any[],
  salus: salusProgram as any[],
};

/** Chaves do Maestro embarcadas no Dia 2 do evento. */
function chavesMaestroDoEvento(schema: "atlas" | "salus"): string[] {
  const index = buildBlocoIndex(PROGRAMA[schema] as any);
  const keys: string[] = [];
  for (const [k, ref] of index) if (ref.day === 2) keys.push(k);
  return keys;
}

function hintDoBloco(day: number | null | undefined, bloco: number | null | undefined): string {
  const partes: string[] = [];
  if (day != null) partes.push(`Dia ${day}`);
  if (bloco != null) partes.push(`Bloco ${bloco}`);
  return partes.join(" · ");
}

/**
 * Todas as atividades do módulo, numa lista só (sem agrupar por bloco) e na
 * ordem do programa.
 *
 * A tela mostra apenas as que o cliente realizou — este catálogo entra só para
 * dar RÓTULO e ORDEM àquelas chaves, por isso é buscado quando o dropdown abre
 * e não junto da tabela.
 */
export async function fetchCatalogo(m: ModuloDef): Promise<AtividadeDef[]> {
  if (m.id === "vanguard") {
    const sb = (supabase as any).schema("vanguard");
    const [aulasRes, modulosRes] = await Promise.all([
      sb.from("trilha_aulas").select("id, module_id, title, sort_order"),
      sb.from("trilha_modulos").select("id, title, sort_order"),
    ]);
    if (aulasRes.error) throw aulasRes.error;
    const modulos = (modulosRes.data ?? []) as any[];
    const ordemModulo = new Map<string, number>(modulos.map((x) => [x.id, x.sort_order ?? 0]));
    const tituloModulo = new Map<string, string>(modulos.map((x) => [x.id, x.title]));
    return ((aulasRes.data ?? []) as any[])
      .slice()
      .sort(
        (a, b) =>
          (ordemModulo.get(a.module_id) ?? 0) - (ordemModulo.get(b.module_id) ?? 0) ||
          (a.sort_order ?? 0) - (b.sort_order ?? 0),
      )
      .map((a) => ({
        id: a.id as string,
        label: (a.title as string) || "Aula sem título",
        hint: tituloModulo.get(a.module_id),
        origem: "proprio" as const,
      }));
  }

  if (m.id === "maestro") {
    // `maestro.activity_definitions` não tem título (só activity_key/scope), e o
    // programa é a fonte da ordem — mesma escolha do MaestroViewer.
    const index = buildBlocoIndex(PROGRAMA.maestro as any);
    return [...index.entries()]
      .sort((a, b) => a[1].order - b[1].order)
      .map(([key, ref]) => ({
        id: key,
        label: prettifyKey(key),
        hint: hintDoBloco(ref.day, ref.blocoId),
        origem: "proprio" as const,
      }));
  }

  // Focus (atlas) e Pulso (salus): o título/ordem vêm do banco; as atividades do
  // Dia 2 são embeds do Maestro e entram no fim da lista, marcadas pela origem.
  const schema = m.schema as "atlas" | "salus";
  const defsRes = await (supabase as any)
    .schema(schema)
    .from("activity_definitions")
    .select("activity_key, title, day, bloco_id, order_in_block");
  if (defsRes.error) throw defsRes.error;

  const proprias: AtividadeDef[] = ((defsRes.data ?? []) as any[])
    .slice()
    .sort(
      (a, b) =>
        (a.day ?? 0) - (b.day ?? 0) ||
        (a.bloco_id ?? 0) - (b.bloco_id ?? 0) ||
        (a.order_in_block ?? 0) - (b.order_in_block ?? 0),
    )
    .map((d) => ({
      id: d.activity_key as string,
      label: (d.title as string) || prettifyKey(d.activity_key as string),
      hint: hintDoBloco(d.day, d.bloco_id),
      origem: "proprio" as const,
    }));

  const index = buildBlocoIndex(PROGRAMA[schema] as any);
  const embarcadas: AtividadeDef[] = chavesMaestroDoEvento(schema).map((k) => ({
    id: k,
    label: prettifyKey(k),
    hint: `${hintDoBloco(2, index.get(k)?.blocoId)} · Maestro`,
    origem: "maestro" as const,
  }));

  const vistas = new Set(proprias.map((a) => a.id));
  return [...proprias, ...embarcadas.filter((a) => !vistas.has(a.id))];
}

/* ============================ conteúdo do usuário ============================ */

function entradasVazias(userIds: string[]): ConteudoPorUsuario {
  const out: ConteudoPorUsuario = {};
  for (const id of userIds) out[id] = { porAtividade: {}, total: 0 };
  return out;
}

/** Soma uma linha (user, chave) no acumulador, ignorando usuário fora do recorte. */
function somar(alvo: ConteudoPorUsuario, userId: string, chave: string) {
  const c = alvo[userId];
  if (!c || !chave) return;
  c.porAtividade[chave] = (c.porAtividade[chave] ?? 0) + 1;
  c.total += 1;
}

function agrupar(alvo: ConteudoPorUsuario, rows: any[], campoChave: string) {
  for (const r of rows) somar(alvo, r.user_id as string, r[campoChave] as string);
}

async function conteudoMaestro(userIds: string[]): Promise<ConteudoPorUsuario> {
  // Sem filtro de status: o reset arquiva tudo da chave, inclusive submissão em
  // geração ou pulada — a contagem tem que bater com o que será apagado.
  const { data, error } = await maestroClient
    .from("activity_submissions")
    .select("user_id, activity_key")
    .in("user_id", userIds);
  if (error) throw error;
  const out = entradasVazias(userIds);
  agrupar(out, (data ?? []) as any[], "activity_key");
  return out;
}

async function conteudoEvento(
  schema: "atlas" | "salus",
  userIds: string[],
): Promise<ConteudoPorUsuario> {
  const sb = (supabase as any).schema(schema);
  const [subsRes, inscricoesRes] = await Promise.all([
    sb.from("activity_submissions").select("user_id, activity_key").in("user_id", userIds),
    sb.from("event_enrollments").select("user_id").in("user_id", userIds),
  ]);
  if (subsRes.error) throw subsRes.error;

  const out = entradasVazias(userIds);
  agrupar(out, (subsRes.data ?? []) as any[], "activity_key");

  // As atividades de Dia 2 moram no Maestro e só contam como do evento para quem
  // esteve nele — senão o conteúdo do produto Maestro do cliente apareceria aqui.
  const inscritos = [
    ...new Set(((inscricoesRes.data ?? []) as any[]).map((r) => r.user_id as string)),
  ];
  const chaves = chavesMaestroDoEvento(schema);
  if (inscritos.length > 0 && chaves.length > 0) {
    const { data } = await maestroClient
      .from("activity_submissions")
      .select("user_id, activity_key")
      .in("user_id", inscritos as unknown as string[])
      .in("activity_key", chaves as unknown as string[]);
    agrupar(out, (data ?? []) as any[], "activity_key");
  }
  return out;
}

async function conteudoVanguard(userIds: string[]): Promise<ConteudoPorUsuario> {
  const sb = (supabase as any).schema("vanguard");
  const [perguntasRes, respostasRes, concluidasRes] = await Promise.all([
    sb.from("trilhas_questions").select("id, aula_id"),
    sb.from("trilhas_responses").select("user_id, question_id").in("user_id", userIds),
    sb.from("trilha_aula_completions").select("user_id, aula_id").in("user_id", userIds),
  ]);
  if (respostasRes.error) throw respostasRes.error;

  const aulaDaPergunta = new Map<string, string>(
    ((perguntasRes.data ?? []) as any[]).map((q) => [q.id, q.aula_id]),
  );
  const out = entradasVazias(userIds);
  for (const r of (respostasRes.data ?? []) as any[]) {
    const aula = aulaDaPergunta.get(r.question_id as string);
    if (aula) somar(out, r.user_id as string, aula);
  }
  // A conclusão da aula também é apagada pelo reset (é o que reabre a aula),
  // então conta como registro — em aula de vídeo ela é o único conteúdo.
  agrupar(out, (concluidasRes.data ?? []) as any[], "aula_id");
  return out;
}

/**
 * O que cada usuário do recorte REALIZOU em cada módulo.
 *
 * Em lote de propósito: são ~9 chamadas REST para a tabela inteira, contra 4 por
 * linha se fosse por usuário. O custo não cresce com o número de linhas.
 */
export async function fetchConteudoEmLote(userIds: string[]): Promise<ConteudoEmLote> {
  if (userIds.length === 0) {
    return { vanguard: {}, maestro: {}, focus: {}, salus: {} };
  }
  const [maestro, focus, salus, vanguard] = await Promise.all([
    conteudoMaestro(userIds),
    conteudoEvento("atlas", userIds),
    conteudoEvento("salus", userIds),
    conteudoVanguard(userIds),
  ]);
  return { maestro, focus, salus, vanguard };
}

/* ============================ exclusão ============================ */

async function rpcReset(
  m: ModuloDef,
  userId: string,
  chaveOuAula: string | null,
  motivo: string | null,
): Promise<number> {
  if (m.id === "vanguard") {
    const { data, error } = await (supabase as any).schema("vanguard").rpc("admin_reset_trilhas", {
      p_user_id: userId,
      p_aula_id: chaveOuAula,
      p_reason: motivo,
    });
    if (error) throw error;
    return (data as number) ?? 0;
  }
  if (m.id === "maestro") {
    return rpcResetMaestro(userId, chaveOuAula, motivo);
  }
  const { data, error } = await (supabase as any)
    .schema(m.schema)
    .rpc("admin_reset_submissions", {
      p_user_id: userId,
      p_activity_key: chaveOuAula,
      p_reason: motivo,
    });
  if (error) throw error;
  return (data as number) ?? 0;
}

async function rpcResetMaestro(
  userId: string,
  activityKey: string | null,
  motivo: string | null,
): Promise<number> {
  const { data, error } = await (maestroClient as any).rpc("admin_reset_submissions", {
    p_user_id: userId,
    p_activity_key: activityKey,
    p_reason: motivo,
  });
  if (error) throw error;
  return (data as number) ?? 0;
}

/** Exclui o conteúdo de UMA atividade do módulo. */
export function excluirAtividade(
  m: ModuloDef,
  atividade: AtividadeDef,
  userId: string,
  motivo: string | null,
): Promise<number> {
  if (atividade.origem === "maestro") {
    return rpcResetMaestro(userId, atividade.id, motivo);
  }
  return rpcReset(m, userId, atividade.id, motivo);
}

/**
 * Exclui o conteúdo do módulo todo.
 *
 * `chavesMaestroEmbarcadas` são as atividades de Dia 2 dos eventos que têm
 * conteúdo deste usuário — elas moram em `maestro.activity_submissions` e a RPC
 * do evento não as alcança. Nunca chamamos a RPC do Maestro com chave nula aqui:
 * isso apagaria o produto Maestro inteiro do cliente, não o módulo do evento.
 */
export async function excluirModuloTodo(
  m: ModuloDef,
  userId: string,
  motivo: string | null,
  chavesMaestroEmbarcadas: string[] = [],
): Promise<number> {
  let n = await rpcReset(m, userId, null, motivo);
  for (const chave of chavesMaestroEmbarcadas) {
    n += await rpcResetMaestro(userId, chave, motivo);
  }
  return n;
}
