// Pixel-faithful port of OrganogramaActivity.tsx output. Renders the
// commercial team chart top-down (no actual hierarchy in the data — it's
// already an ordered list), with each role on its own row showing a status
// glyph (✓ filled / ✖ gap / shared), the role name, the assigned person
// when present, an explanation, and a status pill on the right. Two
// follow-up bullet sections (Gaps / Cúmulo de funções) and a closing
// recommendation paragraph mirror the live UI.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { OrganogramaOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

type StatusKey = 'filled' | 'gap' | 'shared';

const STATUS_COLOR: Record<StatusKey, string> = {
  filled: C.emerald,
  gap: C.destructive,
  shared: C.amber,
};

const STATUS_GLYPH: Record<StatusKey, string> = {
  filled: '✓',
  gap: '✖',
  shared: '',
};

const STATUS_LABEL: Record<StatusKey, string> = {
  filled: 'Preenchido',
  gap: 'Gap',
  shared: 'Cúmulo',
};

const s = StyleSheet.create({
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 6,
    marginBottom: 6,
  },
  sectionLabelDestructive: { color: C.destructive },
  sectionLabelAmber: { color: C.amber },
  sectionLabelPrimary: { color: C.red },
  nodeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 5,
  },
  glyph: {
    width: 14,
    fontSize: 13,
    fontWeight: 700,
    paddingTop: 1,
  },
  nodeBody: {
    flex: 1,
  },
  nodeTitle: {
    fontSize: 10.5,
    color: C.ink,
    fontWeight: 700,
    lineHeight: 1.35,
  },
  nodeName: {
    color: C.mid,
    fontWeight: 400,
  },
  nodeNote: {
    marginTop: 3,
    fontSize: 9,
    color: C.mid,
    lineHeight: 1.45,
  },
  statusPill: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    paddingTop: 2,
  },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  bulletDot: {
    width: 10,
    fontSize: 10,
    fontWeight: 700,
  },
  bulletDotDestructive: { color: C.destructive },
  bulletDotAmber: { color: C.amber },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  recCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 8,
  },
  recAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  recInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  recLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 5,
  },
  recText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function OrganogramaRenderer({
  output,
}: {
  output: OrganogramaOutput;
}) {
  if (!output) return null;
  const chart = output.chart ?? [];
  const gaps = output.gaps ?? [];
  const shared = output.shared_load ?? [];

  return (
    <View>
      {chart.length > 0 ? (
        <>
          <Text style={s.sectionLabel}>Organograma atual</Text>
          {chart.map((node, i) => {
            const statusKey = (node?.status ?? 'filled') as StatusKey;
            const color = STATUS_COLOR[statusKey] ?? C.mid;
            return (
              <View key={i} style={s.nodeRow} wrap={false}>
                <Text style={[s.glyph, { color }]}>
                  {STATUS_GLYPH[statusKey] ?? '•'}
                </Text>
                <View style={s.nodeBody}>
                  <Text style={s.nodeTitle}>
                    {node?.role ?? ''}
                    {node?.name ? (
                      <Text style={s.nodeName}> — {node.name}</Text>
                    ) : null}
                  </Text>
                  {node?.note ? (
                    <Text style={s.nodeNote}>{node.note}</Text>
                  ) : null}
                </View>
                <Text style={[s.statusPill, { color }]}>
                  {STATUS_LABEL[statusKey] ?? ''}
                </Text>
              </View>
            );
          })}
        </>
      ) : null}

      {gaps.length > 0 ? (
        <>
          <Text style={[s.sectionLabel, s.sectionLabelDestructive]}>
            Gaps
          </Text>
          {gaps.map((g, i) => (
            <View key={i} style={s.bulletRow} wrap={false}>
              <Text style={[s.bulletDot, s.bulletDotDestructive]}>•</Text>
              <Text style={s.bulletText}>{g}</Text>
            </View>
          ))}
        </>
      ) : null}

      {shared.length > 0 ? (
        <>
          <Text style={[s.sectionLabel, s.sectionLabelAmber]}>
            Cúmulo de funções
          </Text>
          {shared.map((sh, i) => (
            <View key={i} style={s.bulletRow} wrap={false}>
              <Text style={[s.bulletDot, s.bulletDotAmber]}>•</Text>
              <Text style={s.bulletText}>{sh}</Text>
            </View>
          ))}
        </>
      ) : null}

      {output.recomendacao ? (
        <View style={s.recCard} wrap={false}>
          <View style={s.recAccent} />
          <View style={s.recInner}>
            <Text style={s.recLabel}>Recomendação</Text>
            <Paragraphs text={output.recomendacao} style={s.recText} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
