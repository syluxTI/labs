// Pixel-faithful port of DiagnosticoEmpresarioActivity.tsx output. Renders
// the score tier card (red/amber/emerald per tier), the two urgent points
// numbered with red badges, and the recommendation paragraph in a card.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { DiagnosticoEmpresarioOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const TIER_TONE: Record<string, { border: string; text: string; bg: string }> = {
  fundacao: { border: C.destructive, text: C.destructive, bg: C.surface },
  gaps_criticos: { border: C.amber, text: C.amber, bg: C.surface },
  otimizacao: { border: C.emerald, text: C.emerald, bg: C.surface },
};

const s = StyleSheet.create({
  scoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  scoreNum: {
    fontSize: 28,
    fontWeight: 700,
  },
  scoreEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 2,
  },
  scoreTier: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
  },
  sectionLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 6,
    marginTop: 6,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  pointBadge: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: C.red,
    color: C.white,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 2.5,
  },
  pointText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  recCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 6,
  },
  recAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  recInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  recText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function DiagnosticoEmpresarioRenderer({
  output,
}: {
  output: DiagnosticoEmpresarioOutput;
}) {
  if (!output) return null;
  const tone = TIER_TONE[output.tier] ?? { border: C.line, text: C.ink, bg: C.surface };
  const points = output.urgent_points ?? [];

  return (
    <View>
      <View
        style={[s.scoreCard, { borderColor: tone.border, backgroundColor: tone.bg }]}
        wrap={false}
      >
        <Text style={[s.scoreNum, { color: tone.text }]}>
          {output.score ?? 0}/6
        </Text>
        <View>
          <Text style={s.scoreEyebrow}>Resultado</Text>
          <Text style={s.scoreTier}>{output.tier_label ?? ''}</Text>
        </View>
      </View>

      {points.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Os 2 pontos mais urgentes</Text>
          {points.map((pt, i) => (
            <View key={i} style={s.pointRow} wrap={false}>
              <Text style={s.pointBadge}>{i + 1}</Text>
              <Text style={s.pointText}>{pt}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {output.recommendation ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Recomendação</Text>
          <View style={s.recCard}>
            <View style={s.recAccent} />
            <View style={s.recInner}>
              <Paragraphs text={output.recommendation} style={s.recText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
