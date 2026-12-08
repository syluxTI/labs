/**
 * O motivo real de uma edge function ter falhado.
 *
 * POR QUE EXISTE: `supabase.functions.invoke` devolve `data: null` quando a
 * resposta não é 2xx, e joga o `Response` inteiro em `error.context`. O padrão
 * que estava espalhado pela Academia —
 * `throw new Error((data as { error?: string })?.error || error.message)` —
 * nunca conseguiu ler nada: `data` é null nesse caminho, então caía sempre no
 * `error.message`, que é o texto genérico
 * "Edge Function returned a non-2xx status code".
 *
 * Isso custou uma investigação inteira: o admin clicou em gerar relatório, viu
 * "non-2xx" e não havia como saber, pela tela, que o problema era a função nem
 * estar roteada no stack local. A mensagem que o servidor mandou estava ali o
 * tempo todo, dentro do `context`.
 */

interface ComContexto {
  context?: unknown;
  message?: string;
}

/** Lê o corpo do erro sem nunca deixar a leitura derrubar quem chamou. */
export async function mensagemDaFuncao(erro: unknown, padrao: string): Promise<string> {
  const e = erro as ComContexto | null;
  const contexto = e?.context;

  if (contexto instanceof Response) {
    try {
      // O corpo só pode ser lido uma vez; o clone deixa o original intacto para
      // quem quiser inspecioná-lo depois (o Sentry, por exemplo).
      const texto = await contexto.clone().text();
      if (texto) {
        try {
          const json = JSON.parse(texto) as { error?: string; message?: string };
          const doServidor = json.error || json.message;
          if (doServidor) return doServidor;
        } catch {
          // Não era JSON — o texto cru já diz mais que "non-2xx".
        }
        return texto.slice(0, 300);
      }
      // Corpo vazio: o status ainda informa. 404 aqui quer dizer "função não
      // roteada", que é diferente de "função quebrou".
      return `${padrao} (HTTP ${contexto.status})`;
    } catch {
      /* corpo ilegível: cai no genérico abaixo */
    }
  }

  return e?.message || padrao;
}
