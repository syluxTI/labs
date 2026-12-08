// Shared react-pdf primitives used by every per-activity renderer. They keep
// the dark Maestro look consistent across the 10 starter renderers.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import type { ReactNode } from 'react';
import { C } from '../playbook-tokens';

export const p = StyleSheet.create({
  // Hero statement — used by Mission/Vision/Posicionamento/Golden Circle
  statementWrap: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 4,
    marginBottom: 8,
  },
  statementAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  statementInner: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  statementLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 6,
  },
  statementText: {
    fontSize: 13,
    fontWeight: 600,
    color: C.white,
    lineHeight: 1.4,
  },
  statementExplanation: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
    marginTop: 8,
  },

  // Section heading reused by everything that has multiple subsections.
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginTop: 8,
    marginBottom: 5,
  },
  sectionText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },

  // Bulleted list — red dot leading
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  bulletDot: {
    width: 9,
    fontSize: 9.5,
    color: C.red,
    fontWeight: 700,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },

  // Numbered card — used by SWOT goals / objections / taglines
  cardRow: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  cardAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  cardInner: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  cardIndex: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    color: C.red,
    marginBottom: 3,
  },
  cardTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    color: C.white,
    marginBottom: 3,
    lineHeight: 1.35,
  },
  cardBody: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
    marginBottom: 4,
  },
  cardFootLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 4,
    marginBottom: 2,
  },

  // Value card (3-up for Valores)
  valueCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  valueAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  valueInner: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  valueIndex: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    color: C.red,
    marginBottom: 2,
  },
  valueTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: C.white,
    marginBottom: 5,
    lineHeight: 1.3,
  },
  valueLineLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 3,
  },
  valueLineText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },

  // Tagline / one-liner pill
  tagline: {
    flexDirection: 'row',
    backgroundColor: C.redSoft,
    marginTop: 6,
    marginBottom: 6,
  },
  taglineAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  taglineInner: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  taglineLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 3,
  },
  taglineText: {
    fontSize: 11,
    fontWeight: 600,
    color: C.white,
    lineHeight: 1.4,
  },

  // Quadrant grid (Eisenhower 2×2)
  quadrantGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  quadrantCell: {
    width: '50%',
    paddingRight: 6,
    paddingBottom: 6,
  },
  quadrantCellLast: {
    paddingRight: 0,
  },
  quadrantInner: {
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 10,
    minHeight: 80,
  },
  quadrantInnerHot: {
    backgroundColor: C.redSoft,
  },
  quadrantLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  quadrantText: {
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.35,
    marginBottom: 2,
  },

  // Plain narrative paragraph — used for `narrative` / `explanation` / `rationale`
  narrative: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
    marginBottom: 6,
  },

  // Status pill — small inline chip with semantic color
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  pill: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 6,
    color: C.white,
  },
  pillRed: { backgroundColor: C.red },
  pillAmber: { backgroundColor: '#A56400' },
  pillGreen: { backgroundColor: '#1E6B3E' },
  pillNeutral: { backgroundColor: C.surfaceMid, color: C.ink },

  // Metric tile — used for Dashboard MKT-style key/number grids
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  metricTile: {
    width: '50%',
    paddingRight: 8,
    paddingBottom: 8,
  },
  metricInner: {
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  metricLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 3,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: 700,
    color: C.white,
    marginBottom: 2,
  },
  metricFoot: {
    fontSize: 8.5,
    color: C.ink,
    lineHeight: 1.4,
  },

  // Alert / warning callout — used when an output carries a warning field
  alertBox: {
    flexDirection: 'row',
    backgroundColor: C.redSoft,
    marginTop: 6,
    marginBottom: 4,
  },
  alertAccent: { width: 3, backgroundColor: C.red },
  alertInner: { flex: 1, paddingVertical: 8, paddingHorizontal: 12 },
  alertLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 3,
  },
  alertText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
});

// Splits a `narrative` / `rationale` / `explanation` field into paragraphs
// (blank-line separated) and renders each as a styled <Text>. Treats `- `
// prefixed lines as bullets when a whole block is bulleted.
export function MutedNarrative({ text }: { text: string | undefined | null }) {
  if (!text || !text.trim()) return null;
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((block, bi) => {
        const lines = block.split(/\n/).map((l) => l.trim()).filter(Boolean);
        const allBullets = lines.length > 1 && lines.every((l) => /^[-•*]\s/.test(l));
        if (allBullets) {
          return (
            <View key={bi} style={{ marginBottom: 5 }}>
              {lines.map((l, li) => (
                <View key={li} style={p.bulletRow} wrap={false}>
                  <Text style={p.bulletDot}>•</Text>
                  <Text style={p.bulletText}>{l.replace(/^[-•*]\s+/, '')}</Text>
                </View>
              ))}
            </View>
          );
        }
        return <Text key={bi} style={p.narrative}>{block}</Text>;
      })}
    </>
  );
}

// Hero statement — Mission/Vision/Posicionamento/Golden Circle
export function StatementCard({
  label,
  statement,
  explanation,
}: {
  label?: string;
  statement: string;
  explanation?: string;
}) {
  return (
    <>
      <View style={p.statementWrap} wrap={false}>
        <View style={p.statementAccent} />
        <View style={p.statementInner}>
          {label ? <Text style={p.statementLabel}>{label}</Text> : null}
          <Text style={p.statementText}>{statement}</Text>
        </View>
      </View>
      {explanation ? <MutedNarrative text={explanation} /> : null}
    </>
  );
}

export function BulletList({ items, label }: { items: string[]; label?: string }) {
  const cleaned = (items ?? []).map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean);
  if (cleaned.length === 0) return null;
  return (
    <>
      {label ? <Text style={p.sectionLabel}>{label}</Text> : null}
      <View style={{ marginBottom: 4 }}>
        {cleaned.map((it, i) => (
          <View key={i} style={p.bulletRow} wrap={false}>
            <Text style={p.bulletDot}>•</Text>
            <Text style={p.bulletText}>{it}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

// Numbered card with optional title, body, and a footer of label/value rows.
export function NumberedCard({
  index,
  title,
  body,
  footer,
}: {
  index: number;
  title?: string;
  body?: ReactNode;
  footer?: Array<{ label: string; value: ReactNode }>;
}) {
  return (
    <View style={p.cardRow} wrap={false}>
      <View style={p.cardAccent} />
      <View style={p.cardInner}>
        <Text style={p.cardIndex}>{String(index).padStart(2, '0')}</Text>
        {title ? <Text style={p.cardTitle}>{title}</Text> : null}
        {typeof body === 'string' ? (
          <Text style={p.cardBody}>{body}</Text>
        ) : body ? (
          body
        ) : null}
        {footer
          ? footer.map((row, i) => (
              <View key={i}>
                <Text style={p.cardFootLabel}>{row.label}</Text>
                {typeof row.value === 'string' ? (
                  <Text style={p.cardBody}>{row.value}</Text>
                ) : (
                  row.value
                )}
              </View>
            ))
          : null}
      </View>
    </View>
  );
}

// Value card (Valores activity)
export function ValueCard({
  index,
  title,
  comportamento,
  violacao,
  note,
}: {
  index: number;
  title: string;
  comportamento?: string;
  violacao?: string;
  note?: string;
}) {
  return (
    <View style={p.valueCard} wrap={false}>
      <View style={p.valueAccent} />
      <View style={p.valueInner}>
        <Text style={p.valueIndex}>{String(index).padStart(2, '0')}</Text>
        <Text style={p.valueTitle}>{title}</Text>
        {comportamento ? (
          <>
            <Text style={p.valueLineLabel}>Comportamento gerado</Text>
            <Text style={p.valueLineText}>{comportamento}</Text>
          </>
        ) : null}
        {violacao ? (
          <>
            <Text style={p.valueLineLabel}>Violação detectada</Text>
            <Text style={p.valueLineText}>{violacao}</Text>
          </>
        ) : null}
        {note ? (
          <>
            <Text style={p.valueLineLabel}>Refinamento</Text>
            <Text style={p.valueLineText}>{note}</Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

// Tagline / one-liner highlight box
export function Tagline({ frase, label }: { frase: string; label?: string }) {
  return (
    <View style={p.tagline} wrap={false}>
      <View style={p.taglineAccent} />
      <View style={p.taglineInner}>
        {label ? <Text style={p.taglineLabel}>{label}</Text> : null}
        <Text style={p.taglineText}>“{frase}”</Text>
      </View>
    </View>
  );
}

// 2×2 quadrant grid (Eisenhower). Cells passed as a 4-tuple top-left,
// top-right, bottom-left, bottom-right. `hot` flag tints a cell red.
export function QuadrantGrid({
  cells,
}: {
  cells: Array<{ label: string; items: string[]; hot?: boolean }>;
}) {
  return (
    <View style={p.quadrantGrid}>
      {cells.map((cell, i) => (
        <View
          key={i}
          style={[p.quadrantCell, i % 2 === 1 ? p.quadrantCellLast : null]}
        >
          <View
            style={[p.quadrantInner, cell.hot ? p.quadrantInnerHot : null]}
          >
            <Text style={p.quadrantLabel}>{cell.label}</Text>
            {cell.items.length === 0 ? (
              <Text style={[p.quadrantText, { color: C.mid }]}>
                (vazio)
              </Text>
            ) : (
              cell.items.map((it, j) => (
                <Text key={j} style={p.quadrantText}>• {it}</Text>
              ))
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

// Alert / warning callout
export function AlertBox({ label, text }: { label: string; text: string }) {
  if (!text) return null;
  return (
    <View style={p.alertBox} wrap={false}>
      <View style={p.alertAccent} />
      <View style={p.alertInner}>
        <Text style={p.alertLabel}>{label}</Text>
        <Text style={p.alertText}>{text}</Text>
      </View>
    </View>
  );
}

// Inline status pill
export type PillTone = 'red' | 'amber' | 'green' | 'neutral';
export function Pill({ text, tone = 'neutral' }: { text: string; tone?: PillTone }) {
  const toneStyle =
    tone === 'red' ? p.pillRed
    : tone === 'amber' ? p.pillAmber
    : tone === 'green' ? p.pillGreen
    : p.pillNeutral;
  return <Text style={[p.pill, toneStyle]}>{text}</Text>;
}

// Metric tile (Dashboard MKT-style grid)
export function MetricTile({
  label,
  value,
  foot,
}: {
  label: string;
  value: string;
  foot?: string;
}) {
  return (
    <View style={p.metricTile} wrap={false}>
      <View style={p.metricInner}>
        <Text style={p.metricLabel}>{label}</Text>
        <Text style={p.metricValue}>{value}</Text>
        {foot ? <Text style={p.metricFoot}>{foot}</Text> : null}
      </View>
    </View>
  );
}
