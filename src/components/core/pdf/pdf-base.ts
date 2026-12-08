/**
 * Minimal shared styles and helpers for CORE PDF documents.
 * Style is intentionally plain — refinement comes later. Goal here is
 * that the client receives a legible, brand-consistent enough document.
 */

import { Buffer } from "buffer";
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import { StyleSheet, pdf } from "@react-pdf/renderer";
import type { ReactElement } from "react";

export const COLORS = {
  primary: "#93000E",
  dark: "#1a1a1a",
  med: "#555555",
  light: "#888888",
  line: "#e5e5e5",
  softBg: "#f5f5f5",
};

/**
 * Tons semânticos para as tabelas de cálculo e contradição.
 *
 * Mesmo vocabulário do `Tone` de `lib/core/priorizacao-view` (que a tela usa),
 * pra chip e barra saírem no PDF com a mesma leitura da UI. Valores em hex
 * porque @react-pdf não entende variável CSS nem classe Tailwind.
 */
export const TONE_HEX: Record<string, string> = {
  yellow: "#B8860B",
  green: "#15803D",
  blue: "#1D4ED8",
  amber: "#B45309",
  orange: "#C2410C",
  red: "#B91C1C",
  neutral: COLORS.med,
};

export function toneHex(tone: string | null | undefined): string {
  return (tone && TONE_HEX[tone]) || COLORS.med;
}

export const A4: [number, number] = [595.28, 841.89];

export const pdfStyles = StyleSheet.create({
  page: {
    padding: 48,
    fontSize: 10,
    color: COLORS.dark,
    lineHeight: 1.4,
  },
  cover: {
    padding: 60,
    backgroundColor: COLORS.primary,
    color: "#fff",
    height: "100%",
    justifyContent: "space-between",
  },
  /**
   * Variante de capa com fundo BRANCO (texto escuro). Usar por cima de
   * `cover`: `style={[s.cover, s.coverClaro]}`, com a marca em `brandClaro`.
   * OKR, Plano de 16 Semanas e Mapa de Decisão usam esta.
   */
  coverClaro: {
    backgroundColor: "#ffffff",
    color: COLORS.dark,
  },
  brandClaro: {
    color: COLORS.primary,
    opacity: 1,
  },
  /**
   * Por cima de `coverClaro`: todo o texto da capa em vermelho da marca.
   * Usado pelo Relatório de Evolução Mensal.
   */
  coverTextoVermelho: {
    color: COLORS.primary,
  },
  coverTitle: {
    fontSize: 28,
    fontWeight: 700,
    marginBottom: 16,
  },
  coverSubtitle: {
    fontSize: 14,
    opacity: 0.9,
  },
  coverMeta: {
    fontSize: 11,
    opacity: 0.85,
  },
  brand: {
    fontSize: 11,
    letterSpacing: 2,
    opacity: 0.8,
  },
  h1: {
    fontSize: 18,
    fontWeight: 700,
    marginTop: 4,
    marginBottom: 12,
    color: COLORS.primary,
  },
  h2: {
    fontSize: 13,
    fontWeight: 700,
    marginTop: 14,
    marginBottom: 8,
    color: COLORS.dark,
  },
  h3: {
    fontSize: 11,
    fontWeight: 700,
    marginTop: 10,
    marginBottom: 4,
    color: COLORS.med,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  para: {
    marginBottom: 8,
    textAlign: "justify",
  },
  bulletRow: {
    flexDirection: "row",
    marginBottom: 4,
    paddingLeft: 6,
  },
  bulletDot: {
    width: 10,
    color: COLORS.primary,
  },
  bulletText: {
    flex: 1,
  },
  hr: {
    marginTop: 12,
    marginBottom: 12,
    height: 1,
    backgroundColor: COLORS.line,
  },
  tableHeader: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.primary,
    paddingVertical: 4,
    fontWeight: 700,
    fontSize: 9,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: COLORS.line,
    paddingVertical: 4,
    fontSize: 9,
  },
  tableCell: {
    paddingRight: 6,
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 48,
    right: 48,
    fontSize: 8,
    color: COLORS.light,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  callout: {
    backgroundColor: COLORS.softBg,
    padding: 10,
    marginVertical: 8,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
  },

  // ── Primitivas da memória de cálculo ────────────────────────────────
  /** Cartão de score: número grande + faixa + classificação. */
  scoreCard: {
    borderWidth: 0.5,
    borderColor: COLORS.line,
    backgroundColor: COLORS.softBg,
    padding: 8,
    flex: 1,
  },
  scoreLabel: {
    fontSize: 7,
    color: COLORS.med,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  scoreValue: {
    fontSize: 20,
    fontWeight: 700,
  },
  scoreRange: {
    fontSize: 7,
    color: COLORS.light,
  },
  /** Linha de componente: rótulo · barra · valor. */
  compRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 3,
  },
  compLabel: {
    fontSize: 8,
    color: COLORS.med,
    width: 108,
  },
  barTrack: {
    flex: 1,
    height: 4,
    backgroundColor: COLORS.line,
    marginRight: 6,
  },
  barFill: {
    height: 4,
  },
  compValue: {
    fontSize: 8,
    fontWeight: 700,
    width: 30,
    textAlign: "right",
  },
  /** Chip de classificação inline. */
  chip: {
    fontSize: 7,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  /** Faixa de aviso (trava, divergência, confiança baixa). */
  warnBox: {
    borderLeftWidth: 3,
    borderLeftColor: "#B45309",
    backgroundColor: "#FEF6E7",
    padding: 8,
    marginVertical: 6,
    fontSize: 8.5,
  },
  /** Nota de rodapé de seção — explica a escala. */
  scaleNote: {
    fontSize: 7.5,
    color: COLORS.light,
    fontStyle: "italic",
    marginTop: 3,
  },
  row: {
    flexDirection: "row",
  },
});

/** Format a Date-or-ISO-string to dd/mm/yyyy. */
export function fmtBR(value: string | Date | null | undefined): string {
  if (!value) return "—";
  // "2026-08-01" sem hora é lido como MEIA-NOITE UTC, e em -03 isso volta um
  // dia: a ata de 01/08 saía impressa como 31/07. O `T00:00` (sem Z) força a
  // leitura no fuso local, que é o que uma data sem hora quer dizer.
  // Datas COM hora não passam por aqui — a marca de tempo delas é absoluta.
  const d =
    typeof value === "string"
      ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value)
      : value;
  if (isNaN(d.getTime())) return "—";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** Render a React-PDF element to a Blob (for embedding or saving). */
export async function renderPdfBlob(element: ReactElement): Promise<Blob> {
  return pdf(element).toBlob();
}

/** Save an already-rendered PDF Blob as a file download. */
export function savePdfBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Download a rendered React-PDF element as a file. */
export async function downloadPdf(
  element: ReactElement,
  filename: string,
): Promise<void> {
  savePdfBlob(await renderPdfBlob(element), filename);
}
