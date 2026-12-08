// Campanha salus_agosto — constantes e classificação dos botões do template.
//
// Vive fora de whatsapp-webhook/index.ts porque aquele módulo chama Deno.serve
// no topo: importá-lo de um teste subiria um servidor. Aqui fica só a parte
// pura, que é justamente a que precisa de teste.

/** Chave de partição em leads.whatsapp_blast; compartilhada com whatsapp-blast. */
export const SALUS_CAMPAIGN = "salus_agosto" as const;

/** Tag aplicada no Clint a quem demonstra interesse. */
export const SALUS_TAG = "disparo_salus_agosto";

export const MSG_SALUS_INTERESSE =
  "Um dos nossos consultores vai entrar em contato em breve para explicar como a imersão funciona e tirar todas as suas dúvidas";

export const MSG_SALUS_SEM_INTERESSE =
  "Entendo que este não pode ser o momento certo para ti, estamos lhe removendo da lista";

export type SalusOutcome = "interested" | "not_interested";

/**
 * Classifica o botão de resposta rápida clicado no template.
 *
 * A negativa é testada PRIMEIRO de propósito: "Não tenho interesse" contém
 * "tenho interesse" como substring, então a ordem inversa classificaria toda
 * recusa como interesse — e mandaria para o SDR justamente quem pediu para sair
 * da lista. Esse é o erro caro aqui, então o teste cobre as duas ordens.
 *
 * A comparação é feita sem acentos e em minúsculas, e o "não" é casado como
 * palavra inteira (\bnao\b) para não confundir com um "nao" no meio de outra
 * palavra. Retorna null para texto livre ou botão desconhecido — nesses casos
 * não há resposta automática e um humano assume a conversa.
 */
export function classifySalusButton(text: string | null | undefined): SalusOutcome | null {
  if (!text) return null;
  const t = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
  if (!t) return null;
  if (/\bnao\b/.test(t)) return "not_interested";
  if (t.includes("interesse") || t.includes("interessad")) return "interested";
  return null;
}
