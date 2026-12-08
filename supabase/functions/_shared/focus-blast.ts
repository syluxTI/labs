// Campanha focus_agosto — BRL FOCUS (Gestão Estratégica com IA), Brasília,
// 28–30 de agosto de 2026. Constantes e classificação das respostas.
//
// Vive fora de whatsapp-webhook/index.ts pelo mesmo motivo de salus-blast.ts:
// aquele módulo chama Deno.serve no topo, e a parte que precisa de teste é
// justamente a pura (classificar o que o contato respondeu).
//
// Funil (estado em leads.whatsapp_blast.funnel_stage, uma linha por telefone):
//
//   template brl_focus (imagem + {{customer_name}} + 2 quick replies)  [stage 1]
//     "Quero mais informações" / "1"
//        → lead no Clint (fase NOVO LEAD, tag disparo_focus_agosto)
//        → msg 2: depoimento de empresário + botões                     [stage 2]
//     "Quero participar" / "1"
//        → msg 3: vídeo do Ravell convidando + botões                   [stage 3]
//     "Quero participar" / "1"
//        → nada é enviado; funil encerra                                [stage 4]
//   Todo "sim" garante o lead no Clint (uma vez por telefone), em qualquer etapa.
//     "Não tenho interesse" / "2" (qualquer etapa)
//        → opted_out_at marcado, funil encerra em silêncio (sem despedida).

/** Chave de partição em leads.whatsapp_blast; compartilhada com whatsapp-blast. */
export const FOCUS_CAMPAIGN = "focus_agosto" as const;

/** Tag aplicada no Clint a quem responde "sim" em qualquer etapa (botão ou "1"). */
export const FOCUS_TAG = "disparo_focus_agosto";

// Ids dos botões das mensagens interativas que NÓS mandamos (msg 2 e 3). O id
// carrega a etapa em que o botão foi renderizado, para um clique atrasado numa
// mensagem antiga não avançar a etapa errada. O botão do TEMPLATE (msg 1) não
// tem id nosso — chega como type "button" com o texto, e é classificado por ele.
export const FOCUS_BTN_YES = { 2: "focus_yes_2", 3: "focus_yes_3" } as const;
export const FOCUS_BTN_NO = { 2: "focus_no_2", 3: "focus_no_3" } as const;

// Títulos dos botões: o Graph limita reply buttons a 20 caracteres.
export const FOCUS_T_PARTICIPAR = "Quero participar"; // 16
export const FOCUS_T_SEM_INTERESSE = "Não tenho interesse"; // 19

// Vídeo público do depoimento (Google Drive). Usado como texto quando não há
// um .mp4 no bucket whatsapp-media: a Cloud API só aceita vídeo por link
// direto (https → mp4, máx. 16 MB) e o link de compartilhamento do Drive não
// serve como mídia.
export const FOCUS_DEPOIMENTO_DRIVE_URL =
  "https://drive.google.com/file/d/17thYkJSO_nmUvccgwwBMRLNYwMBxkGDL/view?usp=sharing";

export const MSG_FOCUS_DEPOIMENTO = "Veja o que esse empresário disse:";
// Corpo da msg 3 (vídeo do Ravell + botões). A Graph exige body.text em toda
// mensagem interativa com botões, então não dá para mandar só o vídeo.
export const MSG_FOCUS_RAVELL = "Um convite especial do Ravell para você";

export type FocusOutcome = "yes" | "no";

export interface FocusReply {
  outcome: FocusOutcome;
  /**
   * Etapa em que a resposta foi dada, quando o próprio input diz isso
   * (botão do template = 1; botões nossos carregam a etapa no id). null para
   * texto digitado ("1"/"2") — o caller usa a etapa atual da linha.
   */
  stage: 1 | 2 | 3 | null;
}

function fold(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Classifica um texto (rótulo de botão ou mensagem digitada) em sim/não. */
function classifyText(text: string | null | undefined): FocusOutcome | null {
  const t = fold(text);
  if (!t) return null;

  // "1" / "2" digitados, tolerando pontuação ao redor ("1.", "1 -", "opção 2").
  // A negativa é testada primeiro pelo mesmo motivo de sempre: "nao tenho
  // interesse" contém "interesse".
  const digits = t.replace(/\D/g, "");
  if (t.length <= 12 && digits === "2") return "no";
  if (t.length <= 12 && digits === "1") return "yes";

  if (/\bnao\b/.test(t)) return "no";
  if (
    t.includes("quero participar") || t.includes("participar") ||
    t.includes("mais informac") || t.includes("quero saber") ||
    t.includes("tenho interesse") || t.includes("interessad")
  ) {
    return "yes";
  }
  return null;
}

/**
 * Classifica a resposta de um contato da campanha FOCUS.
 *
 * Precedência: id de botão nosso (traz etapa) → texto de botão do template
 * (etapa 1) → texto livre digitado (sem etapa). Devolve null para texto livre
 * que não é 1/2 nem uma das frases dos botões — nesses casos nada automático
 * é enviado e um humano assume a conversa.
 */
export function classifyFocusReply(input: {
  buttonId?: string | null;
  buttonText?: string | null;
  text?: string | null;
}): FocusReply | null {
  const id = input.buttonId ?? "";
  const m = /^focus_(yes|no)_(2|3)$/.exec(id);
  if (m) {
    return { outcome: m[1] === "yes" ? "yes" : "no", stage: Number(m[2]) as 2 | 3 };
  }

  if (input.buttonText) {
    const outcome = classifyText(input.buttonText);
    if (outcome) return { outcome, stage: 1 };
    return null;
  }

  const outcome = classifyText(input.text);
  return outcome ? { outcome, stage: null } : null;
}
