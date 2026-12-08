// Pixel-faithful port of MissionStatementActivity.tsx output. The headline
// statement sits in a muted card with an "SUA MISSÃO" eyebrow; the
// explanation follows in a bordered panel with the "Como o Maestro chegou
// nisso" eyebrow.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { MissionOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  block: {
    marginBottom: 8,
  },
  eyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  statementCard: {
    backgroundColor: C.surface,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  statementText: {
    fontSize: 13,
    fontWeight: 600,
    color: C.ink,
    lineHeight: 1.5,
  },
  explanationCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  accent: {
    width: 3,
    backgroundColor: C.red,
  },
  explanationInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  explanationText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function MissionRenderer({ output }: { output: MissionOutput }) {
  if (!output) return null;
  const statement = output.mission_statement?.trim();
  const explanation = output.explanation?.trim();

  return (
    <View>
      {statement ? (
        <View style={s.block} wrap={false}>
          <Text style={s.eyebrow}>Sua missão</Text>
          <View style={s.statementCard}>
            <Text style={s.statementText}>{statement}</Text>
          </View>
        </View>
      ) : null}

      {explanation ? (
        <View style={s.block} wrap={false}>
          <Text style={s.eyebrow}>Como o Maestro chegou nisso</Text>
          <View style={s.explanationCard}>
            <View style={s.accent} />
            <View style={s.explanationInner}>
              <Paragraphs text={explanation} style={s.explanationText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
