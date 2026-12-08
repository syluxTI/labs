// Pixel-faithful port of GoldenCircleActivity.tsx output. The propósito
// statement leads, followed by the rationale panel. The on-screen activity
// shows a concentric-rings diagram + per-layer breakdown — but the
// renderer only receives `output`, which carries just the statement +
// rationale. We honor that constraint and render those two cleanly.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { GoldenCircleOutput } from '@/integrations/supabase/maestro-types';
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
    fontSize: 12,
    fontWeight: 600,
    color: C.ink,
    lineHeight: 1.55,
  },
  rationaleCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  accent: {
    width: 3,
    backgroundColor: C.red,
  },
  rationaleInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rationaleText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function GoldenCircleRenderer({ output }: { output: GoldenCircleOutput }) {
  if (!output) return null;
  const proposito = output.proposito_statement?.trim();
  const rationale = output.rationale?.trim();

  return (
    <View>
      {proposito ? (
        <View style={s.block} wrap={false}>
          <Text style={s.eyebrow}>Seu propósito</Text>
          <View style={s.statementCard}>
            <Text style={s.statementText}>{proposito}</Text>
          </View>
        </View>
      ) : null}

      {rationale ? (
        <View style={s.block} wrap={false}>
          <Text style={s.eyebrow}>Como o Maestro chegou nisso</Text>
          <View style={s.rationaleCard}>
            <View style={s.accent} />
            <View style={s.rationaleInner}>
              <Paragraphs text={rationale} style={s.rationaleText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
