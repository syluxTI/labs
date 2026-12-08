// Pixel-faithful port of PersonalidadeActivity.tsx output. Renders
// the AI synthesis paragraph in a muted neutral card with a red
// accent stripe on the left, mirroring the live activity's
// "Síntese da personalidade" block.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { PersonalidadeOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  block: {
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
  card: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  accent: {
    width: 3,
    backgroundColor: C.red,
  },
  inner: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  text: {
    fontSize: 10,
    color: C.ink,
    lineHeight: 1.6,
  },
});


export function PersonalidadeRenderer({
  output,
}: {
  output: PersonalidadeOutput;
}) {
  if (!output || !output.synthesis) return null;

  return (
    <View>
      <View style={s.block} wrap={false}>
        <Text style={s.sectionLabel}>Síntese da personalidade</Text>
        <View style={s.card}>
          <View style={s.accent} />
          <View style={s.inner}>
            <Paragraphs text={output.synthesis} style={s.text} />
          </View>
        </View>
      </View>
    </View>
  );
}
