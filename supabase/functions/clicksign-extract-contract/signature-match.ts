// Match do contratante contra os assinantes que TÊM evento `sign`.
//
// O contratante é identificado pelos dados extraídos do PDF (fase 3); aqui
// se confere se ele está entre quem de fato assinou (eventos `sign` da
// ClickSign, devolvidos pela fila list_pending_contract_extractions).
// Sem match → o e-mail de onboarding não sai.
//
// Módulo puro (sem Deno/rede) para ser testável isoladamente.

export interface SignedSigner {
  name?: string | null;
  email?: string | null;
  phone_number?: string | null;
}

export interface ContratanteMatch {
  matched: boolean;
  matched_by: "telefone" | "email" | "nome" | null;
}

// Chave canônica de telefone BR: só dígitos, sem o DDI 55, e com o nono
// dígito removido — "+5561985250202", "61985250202" e "6185250202" colidem
// de propósito (o PDF e a ClickSign nem sempre concordam no nono dígito).
export function phoneKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length < 10 || digits.length > 11) return null;
  const ddd = digits.slice(0, 2);
  const subscriber = digits.slice(2);
  const local = subscriber.length === 9 ? subscriber.slice(1) : subscriber;
  return ddd + local;
}

function emailKey(raw: string | null | undefined): string | null {
  const v = raw?.trim().toLowerCase();
  return v ? v : null;
}

// Nome canônico: minúsculas, sem acentos, espaços colapsados. Último recurso
// do match — só bate em igualdade do nome COMPLETO.
function nameKey(raw: string | null | undefined): string | null {
  const v = raw
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return v ? v : null;
}

export function matchContratante(
  signedSigners: SignedSigner[] | null | undefined,
  representante: {
    telefone: string | null;
    email: string | null;
    nome: string | null;
  },
): ContratanteMatch {
  const repPhone = phoneKey(representante.telefone);
  const repEmail = emailKey(representante.email);
  const repName = nameKey(representante.nome);

  for (const signer of signedSigners ?? []) {
    if (repPhone && phoneKey(signer.phone_number) === repPhone) {
      return { matched: true, matched_by: "telefone" };
    }
    if (repEmail && emailKey(signer.email) === repEmail) {
      return { matched: true, matched_by: "email" };
    }
    if (repName && nameKey(signer.name) === repName) {
      return { matched: true, matched_by: "nome" };
    }
  }
  return { matched: false, matched_by: null };
}

export function resolveRecipientEmail(
  representante: {
    telefone: string | null;
    email: string | null;
    nome: string | null;
  },
  signedSigners: SignedSigner[] | null | undefined,
  signerMatched: boolean,
): string | null {
  if (representante.email?.trim()) return representante.email.trim();
  if (!signerMatched || !signedSigners?.length) return null;

  const repPhone = phoneKey(representante.telefone);
  const repName = nameKey(representante.nome);

  for (const signer of signedSigners) {
    if (repPhone && phoneKey(signer.phone_number) === repPhone && signer.email?.trim()) {
      return signer.email.trim();
    }
    if (repName && nameKey(signer.name) === repName && signer.email?.trim()) {
      return signer.email.trim();
    }
    if (signer.email?.trim() && signerMatched) {
      const signerEmail = signer.email.trim();
      const repEmail = emailKey(representante.email);
      if (!repEmail && signerEmail) return signerEmail;
    }
  }

  return null;
}
