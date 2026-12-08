// Pixel-faithful port of TomDeVozActivity.tsx output. Renders the
// "tom de voz em uma frase" hero card and the markdown guide as plain
// paragraphs in a card with a red accent stripe on the left.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { TomVozOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  oneLinerCard: {
    backgroundColor: C.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  oneLinerLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  oneLinerText: {
    fontSize: 13,
    fontWeight: 600,
    color: C.ink,
    lineHeight: 1.35,
  },
  guideBlock: {
    marginBottom: 4,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  guideCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  guideAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  guideInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  guideText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function TomDeVozRenderer({ output }: { output: TomVozOutput }) {
  if (!output) return null;

  return (
    <View>
      {output.one_liner ? (
        <View style={s.oneLinerCard} wrap={false}>
          <Text style={s.oneLinerLabel}>Tom de voz em uma frase</Text>
          <Text style={s.oneLinerText}>{output.one_liner}</Text>
        </View>
      ) : null}

      {output.tom_de_voz_guide ? (
        <View style={s.guideBlock} wrap={false}>
          <Text style={s.sectionLabel}>Guia de Tom de Voz</Text>
          <View style={s.guideCard}>
            <View style={s.guideAccent} />
            <View style={s.guideInner}>
              <Paragraphs text={output.tom_de_voz_guide} style={s.guideText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
