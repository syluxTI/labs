/**
 * Minutagem de vídeo: o ponto exato em que as Perguntas da aula abrem.
 *
 * Substituiu o "aparece aos X% do vídeo". Porcentagem parecia prática e não
 * era: o admin assiste à aula, vê que o assunto fecha em 7:20 e precisava
 * converter isso para percentual de uma duração que ele não tem à mão — e
 * qualquer reedição do vídeo movia o ponto de lugar. Segundo é absoluto.
 *
 * Três funções, uma para cada momento do campo:
 *
 * - `mascararMinutagem` enquanto digita (preenche da direita para a esquerda,
 *   como um cronômetro);
 * - `parseMinutagem` para gravar (aceita 1:75, que é o que aparece no meio de
 *   uma digitação);
 * - `formatarMinutagem` para exibir e normalizar no blur (1:75 volta 2:15).
 */

/** Teto de segurança: 99:59:59. Evita que um paste de lixo vire 400 dias. */
const MAX_SEGUNDOS = 99 * 3600 + 59 * 60 + 59;

/**
 * Formata para o campo enquanto o admin digita: os dígitos entram pela direita
 * (`7` → "7", `72` → "72", `720` → "7:20"), que é como todo campo de duração se
 * comporta e o que a mão já espera.
 */
export function mascararMinutagem(bruto: string): string {
  const digitos = bruto
    .replace(/\D/g, "")
    // Zeros à esquerda somem, mas um "0" sozinho fica: quem apaga tudo e digita
    // "0" está escrevendo "no começo do vídeo".
    .replace(/^0+(?=\d)/, "")
    .slice(-6);

  if (!digitos) return "";
  if (digitos.length <= 2) return digitos;

  const ss = digitos.slice(-2);
  const resto = digitos.slice(0, -2);
  if (resto.length <= 2) return `${resto}:${ss}`;
  return `${resto.slice(0, -2)}:${resto.slice(-2)}:${ss}`;
}

/**
 * Lê o campo e devolve segundos, ou null se não houver número nenhum.
 *
 * Tolerante de propósito com grupos acima de 59: "1:75" é estado legítimo no
 * meio da digitação e vale 135s. Quem normaliza para "2:15" é
 * `formatarMinutagem`, chamado no blur.
 */
export function parseMinutagem(texto: string): number | null {
  const partes = String(texto ?? "")
    .trim()
    .split(":");
  if (partes.some((p) => p !== "" && !/^\d+$/.test(p))) return null;

  const numeros = partes.map((p) => (p === "" ? 0 : Number(p)));
  if (numeros.length === 0 || partes.every((p) => p === "")) return null;

  // Da direita para a esquerda: segundos, minutos, horas. Grupos além disso são
  // descartados — não existe minutagem de aula em dias.
  const [ss = 0, mm = 0, hh = 0] = [...numeros].reverse();
  const total = hh * 3600 + mm * 60 + ss;
  if (!Number.isFinite(total)) return null;
  return Math.min(Math.max(Math.trunc(total), 0), MAX_SEGUNDOS);
}

/** Forma canônica: "7:20" e, só quando passa da hora, "1:07:20". */
export function formatarMinutagem(segundos: number | null | undefined): string {
  if (segundos == null || !Number.isFinite(segundos)) return "";
  const total = Math.min(Math.max(Math.trunc(segundos), 0), MAX_SEGUNDOS);
  const ss = total % 60;
  const mm = Math.floor(total / 60) % 60;
  const hh = Math.floor(total / 3600);
  const dois = (n: number) => String(n).padStart(2, "0");
  return hh > 0 ? `${hh}:${dois(mm)}:${dois(ss)}` : `${mm}:${dois(ss)}`;
}

/** Rótulo em palavras, para o texto de apoio abaixo do campo. */
export function descreverMinutagem(segundos: number | null | undefined): string {
  if (segundos == null || !Number.isFinite(segundos)) return "";
  const total = Math.max(Math.trunc(segundos), 0);
  if (total === 0) return "no começo do vídeo";
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  if (mm === 0) return `${ss}s de vídeo`;
  return ss === 0 ? `${mm}min de vídeo` : `${mm}min ${ss}s de vídeo`;
}
