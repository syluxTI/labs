/**
 * Segunda camada de autenticação para as edge functions que hoje dependem só
 * do gateway do Supabase (verify_jwt = true em produção, sem entrada no
 * config.toml).
 *
 * O gateway deixa passar qualquer JWT válido do projeto: a anon key, a
 * service role key e o token de um usuário logado; rejeita chamada sem
 * Authorization ou com token inválido. No ambiente auto-hospedado o roteador
 * das funções não faz essa checagem por função, então cada uma precisa se
 * proteger sozinha. Este helper reproduz a regra do gateway dentro do código:
 *
 *   - token igual (comparação em tempo constante) a SUPABASE_SERVICE_ROLE_KEY → "service";
 *   - token igual a SUPABASE_ANON_KEY → "anon";
 *   - senão, token de usuário válido no Auth (GET /auth/v1/user, o mesmo que
 *     `auth.getUser(token)`) → "usuario" + id;
 *   - qualquer outra coisa → Response 401 pronta, com os headers de CORS do
 *     projeto e o mesmo corpo que o gateway devolve hoje.
 *
 * Enquanto o gateway estiver ligado em produção, esta checagem roda depois
 * dele. Para quem chama com a anon key, a service role key ou a sessão viva
 * de um usuário, nada muda. A diferença fica nas bordas: o gateway confere só
 * a assinatura e a validade do JWT, e o helper pergunta ao Auth. Por isso
 * viram 401 aqui o token de uma sessão já encerrada (ou de usuário apagado)
 * que ainda não expirou, um JWT do projeto que não seja exatamente uma das
 * duas chaves e qualquer token de usuário enquanto o Auth estiver fora do ar.
 * Funções que validam o usuário por conta própria mantêm a validação delas
 * (o helper aceita anon e service, que elas continuam recusando).
 *
 * Uso, logo depois do OPTIONS:
 *
 *   const jwt = await exigeJwtDoProjeto(req);
 *   if (!jwt.ok) return jwt.resposta;
 */
import { corsHeaders as corsDoProjeto } from "./cors.ts";

export type QuemChamou =
  | { tipo: "service" }
  | { tipo: "anon" }
  | { tipo: "usuario"; userId: string };

export type ResultadoJwt =
  | { ok: true; quem: QuemChamou }
  | { ok: false; resposta: Response };

/** O mínimo do cliente supabase-js que o helper usa (o cliente admin serve). */
export interface ClienteComAuth {
  auth: {
    getUser(jwt: string): Promise<{
      data: { user: { id: string } | null } | null;
      error: unknown;
    }>;
  };
}

export interface OpcoesJwt {
  /** Cliente já criado na função; sem ele, o helper chama o Auth por HTTP. */
  cliente?: ClienteComAuth;
  /** Padrão: Deno.env SUPABASE_URL. */
  url?: string;
  /** Padrão: Deno.env SUPABASE_SERVICE_ROLE_KEY. */
  serviceKey?: string;
  /** Padrão: Deno.env SUPABASE_ANON_KEY. */
  anonKey?: string;
  /** Padrão: os headers de CORS de `_shared/cors.ts`. */
  cors?: Record<string, string>;
}

/** Mensagens que o gateway do Supabase devolve hoje, para o cliente não ver diferença. */
export const MENSAGEM_SEM_HEADER = "Missing authorization header";
export const MENSAGEM_JWT_INVALIDO = "Invalid JWT";

const TEMPO_MAXIMO_AUTH_MS = 10_000;
const encoder = new TextEncoder();

// ── Parte pura (testada em exige-jwt-do-projeto.test.ts) ────────────────────

/**
 * Extrai o token de "Authorization: Bearer <token>". O esquema não diferencia
 * maiúsculas (RFC 7235); o token tem de ser um bloco só, sem espaços.
 * Devolve null para header ausente, vazio ou fora do formato.
 */
export function extrairBearer(header: string | null | undefined): string | null {
  if (!header) return null;
  const m = /^Bearer[ \t]+([^\s]+)$/i.exec(header.trim());
  return m ? m[1] : null;
}

/**
 * Compara dois segredos sem retorno antecipado: o tempo depende só do
 * tamanho do maior, não de onde está a primeira diferença.
 */
export function iguaisEmTempoConstante(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  const n = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * O token é uma das chaves do projeto? Chave vazia ou ausente nunca casa
 * (um SUPABASE_ANON_KEY faltando não pode virar "qualquer token vazio passa").
 * As duas comparações rodam sempre, para o tempo não dizer qual casou.
 */
export function classificarChaveDoProjeto(
  token: string | null | undefined,
  chaves: { serviceKey?: string | null; anonKey?: string | null },
): "service" | "anon" | null {
  if (!token) return null;
  const ehService = !!chaves.serviceKey && iguaisEmTempoConstante(token, chaves.serviceKey);
  const ehAnon = !!chaves.anonKey && iguaisEmTempoConstante(token, chaves.anonKey);
  if (ehService) return "service";
  if (ehAnon) return "anon";
  return null;
}

/** 401 no mesmo formato do gateway, mas com os headers de CORS do projeto. */
export function resposta401(
  mensagem: string,
  cors: Record<string, string> = corsDoProjeto,
): Response {
  return new Response(JSON.stringify({ code: 401, message: mensagem }), {
    status: 401,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

// ── Parte com rede ──────────────────────────────────────────────────────────

/** Id do usuário dono do token, ou null se o Auth não reconhecer o token. */
async function usuarioDoToken(
  token: string,
  opcoes: { cliente?: ClienteComAuth; url?: string; apikey?: string },
): Promise<string | null> {
  if (opcoes.cliente) {
    const { data, error } = await opcoes.cliente.auth.getUser(token);
    if (error || !data?.user?.id) return null;
    return data.user.id;
  }

  // Sem cliente: a mesma chamada que o supabase-js faz em auth.getUser(token).
  if (!opcoes.url || !opcoes.apikey) return null;
  const r = await fetch(`${opcoes.url.replace(/\/+$/, "")}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: opcoes.apikey },
    signal: AbortSignal.timeout(TEMPO_MAXIMO_AUTH_MS),
  });
  if (!r.ok) {
    await r.body?.cancel();
    return null;
  }
  const user = await r.json().catch(() => null);
  return typeof user?.id === "string" && user.id ? user.id : null;
}

/**
 * Decide se a chamada traz um JWT aceito pelo projeto. Nunca lança: qualquer
 * falha inesperada (Auth fora do ar, resposta estranha) vira 401, como um
 * token que não dá para confirmar.
 */
export async function exigeJwtDoProjeto(
  req: Request,
  opcoes: OpcoesJwt = {},
): Promise<ResultadoJwt> {
  const cors = opcoes.cors ?? corsDoProjeto;
  const rejeita = (mensagem: string, motivo: string): ResultadoJwt => {
    console.warn(`[exige-jwt-do-projeto] chamada recusada: ${motivo}`);
    return { ok: false, resposta: resposta401(mensagem, cors) };
  };

  try {
    const header = req.headers.get("Authorization");
    if (!header) return rejeita(MENSAGEM_SEM_HEADER, "sem Authorization");

    const token = extrairBearer(header);
    if (!token) return rejeita(MENSAGEM_JWT_INVALIDO, "Authorization fora do formato Bearer");

    const serviceKey = opcoes.serviceKey ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const anonKey = opcoes.anonKey ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const chave = classificarChaveDoProjeto(token, { serviceKey, anonKey });
    if (chave) return { ok: true, quem: { tipo: chave } };

    const userId = await usuarioDoToken(token, {
      cliente: opcoes.cliente,
      url: opcoes.url ?? Deno.env.get("SUPABASE_URL") ?? "",
      apikey: anonKey || serviceKey,
    });
    if (!userId) return rejeita(MENSAGEM_JWT_INVALIDO, "token não reconhecido pelo Auth");

    return { ok: true, quem: { tipo: "usuario", userId } };
  } catch (err) {
    return rejeita(
      MENSAGEM_JWT_INVALIDO,
      `erro ao validar o token (${err instanceof Error ? err.message : String(err)})`,
    );
  }
}
