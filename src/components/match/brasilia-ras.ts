// Lista oficial das 35 Regiões Administrativas do DF (ordem alfabética).
// Source-of-truth pro filtro de regiões em /match e pra detecção
// automática a partir do endereço retornado pela API do Google Maps.

export const BRASILIA_RAS = [
  "Águas Claras",
  "Água Quente",
  "Arapoanga",
  "Arniqueira",
  "Brazlândia",
  "Candangolândia",
  "Ceilândia",
  "Cruzeiro",
  "Fercal",
  "Gama",
  "Guará",
  "Itapoã",
  "Jardim Botânico",
  "Lago Norte",
  "Lago Sul",
  "Núcleo Bandeirante",
  "Paranoá",
  "Park Way",
  "Planaltina",
  "Plano Piloto",
  "Recanto das Emas",
  "Riacho Fundo",
  "Riacho Fundo II",
  "Samambaia",
  "Santa Maria",
  "São Sebastião",
  "SCIA (Estrutural)",
  "SIA",
  "Sobradinho",
  "Sobradinho II",
  "Sol Nascente / Pôr do Sol",
  "Sudoeste/Octogonal",
  "Taguatinga",
  "Varjão",
  "Vicente Pires",
] as const;

export type BrasiliaRA = (typeof BRASILIA_RAS)[number];

// Aliases — nomes alternativos que o Google Maps costuma retornar pra
// endereços dentro de cada RA (bairros/setores que não são RA mas pertencem
// a uma). Tudo lowercase + sem acento.
const RA_ALIASES: Record<string, string> = {
  // Plano Piloto cobre vários setores
  "asa norte": "Plano Piloto",
  "asa sul": "Plano Piloto",
  "eixo monumental": "Plano Piloto",
  "esplanada dos ministerios": "Plano Piloto",
  "setor bancario": "Plano Piloto",
  "setor comercial": "Plano Piloto",
  "setor hoteleiro": "Plano Piloto",
  "setor de embaixadas": "Plano Piloto",
  "setor de autarquias": "Plano Piloto",
  "setor de industrias graficas": "Sudoeste/Octogonal",
  // SCIA
  estrutural: "SCIA (Estrutural)",
  // Sudoeste/Octogonal isolado
  sudoeste: "Sudoeste/Octogonal",
  octogonal: "Sudoeste/Octogonal",
  "industrias graficas": "Sudoeste/Octogonal",
  // SIG = Setor de Indústrias Gráficas (faz parte da RA Sudoeste/Octogonal)
  sig: "Sudoeste/Octogonal",
  "scig": "Sudoeste/Octogonal",
  // Sol Nascente / Pôr do Sol
  "sol nascente": "Sol Nascente / Pôr do Sol",
  "por do sol": "Sol Nascente / Pôr do Sol",
};

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * Tenta descobrir a RA olhando o endereço completo (string vinda do Google).
 *
 * Estratégia:
 *  1. Match insensível a caixa/acento com o nome exato da RA, testando as
 *     mais longas primeiro (evita "Lago" pegar errado quando o endereço diz
 *     "Lago Norte" — o RA "Lago Norte" vem antes de "Sobradinho", etc.).
 *  2. Se nenhum nome bate, tenta os aliases (asa sul → Plano Piloto, etc.).
 *  3. Devolve null se não conseguir identificar com confiança.
 */
export function detectBrasiliaRA(
  address: string | null | undefined,
): string | null {
  if (!address) return null;
  const norm = normalize(address);

  // 1) Match exato — ordena por tamanho desc pra priorizar nomes específicos
  //    ("Riacho Fundo II" antes de "Riacho Fundo", "Sobradinho II" antes de
  //    "Sobradinho", "Lago Norte" antes de "Lago Sul", etc.).
  const sorted = [...BRASILIA_RAS].sort((a, b) => b.length - a.length);
  for (const ra of sorted) {
    if (norm.includes(normalize(ra))) return ra;
  }

  // 2) Aliases — chaves já vêm normalizadas (lowercase + sem acento).
  for (const [alias, ra] of Object.entries(RA_ALIASES)) {
    if (norm.includes(alias)) return ra;
  }

  return null;
}
