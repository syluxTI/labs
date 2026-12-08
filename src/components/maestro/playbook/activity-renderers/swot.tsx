// Pixel-faithful port of SwotMarketingActivity.tsx output. Renders the
// overall input critique callout (red accent), then the narrative reading,
// followed by the 5 SMART goals as numbered cards with a S/M/A/R/T
// breakdown in a definition-list style.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { SwotOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  critiqueCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 10,
  },
  critiqueAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  critiqueInner: {
    flex: 1,
    padding: 12,
  },
  critiqueEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  critiqueText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  sectionLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 6,
    marginBottom: 6,
  },
  narrativeCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 10,
  },
  narrativeAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  narrativeInner: {
    flex: 1,
    padding: 12,
  },
  narrativeText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  goalCard: {
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.surfaceMid,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  goalBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.red,
    color: C.white,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 3,
  },
  goalTitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
  },
  goalBody: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  goalRow: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
    marginBottom: 2,
  },
  goalLabel: {
    fontWeight: 700,
    color: C.red,
  },
});


export function SwotRenderer({ output }: { output: SwotOutput }) {
  if (!output) return null;
  const goals = output.smart_goals ?? [];
  const overall = output.input_critique?.overall;

  return (
    <View>
      {overall ? (
        <View style={s.critiqueCard} wrap={false}>
          <View style={s.critiqueAccent} />
          <View style={s.critiqueInner}>
            <Text style={s.critiqueEyebrow}>Maestro analisou seu input</Text>
            <Text style={s.critiqueText}>{overall}</Text>
          </View>
        </View>
      ) : null}

      {output.narrative ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Leitura do Maestro</Text>
          <View style={s.narrativeCard}>
            <View style={s.narrativeAccent} />
            <View style={s.narrativeInner}>
              <Paragraphs text={output.narrative} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}

      {goals.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>5 metas SMART</Text>
          {goals.map((g, i) => (
            <View key={i} style={s.goalCard} wrap={false}>
              <View style={s.goalHeader}>
                <Text style={s.goalBadge}>{i + 1}</Text>
                <Text style={s.goalTitle}>{g?.titulo ?? ''}</Text>
              </View>
              <View style={s.goalBody}>
                <Text style={s.goalRow}>
                  <Text style={s.goalLabel}>Specific: </Text>
                  {g?.specific ?? ''}
                </Text>
                <Text style={s.goalRow}>
                  <Text style={s.goalLabel}>Measurable: </Text>
                  {g?.measurable ?? ''}
                </Text>
                <Text style={s.goalRow}>
                  <Text style={s.goalLabel}>Attainable: </Text>
                  {g?.attainable ?? ''}
                </Text>
                <Text style={s.goalRow}>
                  <Text style={s.goalLabel}>Relevant: </Text>
                  {g?.relevant ?? ''}
                </Text>
                <Text style={s.goalRow}>
                  <Text style={s.goalLabel}>Timely: </Text>
                  {g?.timely ?? ''}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
