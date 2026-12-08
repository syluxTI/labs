// Pixel-faithful port of ValuesActivity.tsx output. Each refined valor
// renders as a card with a numbered header, a two-column body
// (Comportamento gerado in emerald / Sinal de violação in destructive),
// and an optional "Por que refinamos" footer with a red accent strip.
// The rationale paragraph closes the block.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { ValuesOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  card: {
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.surfaceMid,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  numberBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.line,
    color: C.ink,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 3,
  },
  headerTitle: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
  },
  twoCol: {
    flexDirection: 'row',
  },
  col: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  colDivider: {
    width: 1,
    backgroundColor: C.line,
  },
  colLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  colLabelEmerald: { color: C.emerald },
  colLabelDestructive: { color: C.destructive },
  colText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  noteRow: {
    flexDirection: 'row',
    backgroundColor: C.redSoft,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  noteAccent: {
    width: 3,
    backgroundColor: C.red,
    marginRight: 8,
  },
  noteText: {
    flex: 1,
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.5,
  },
  noteLead: {
    color: C.red,
    fontWeight: 700,
  },
  rationaleBlock: {
    marginTop: 6,
  },
  rationaleEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  rationaleCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  rationaleAccent: {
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


export function ValuesRenderer({ output }: { output: ValuesOutput }) {
  if (!output) return null;
  const refined = output.refined_valores ?? [];
  const notes = output.refinement_notes ?? [];
  const rationale = output.rationale?.trim();

  return (
    <View>
      {refined.map((v, i) => {
        const note = notes[i]?.trim();
        return (
          <View key={i} style={s.card} wrap={false}>
            <View style={s.header}>
              <Text style={s.numberBadge}>{i + 1}</Text>
              <Text style={s.headerTitle}>{v?.title ?? ''}</Text>
            </View>
            <View style={s.twoCol}>
              <View style={s.col}>
                <Text style={[s.colLabel, s.colLabelEmerald]}>
                  ✓ Comportamento gerado
                </Text>
                <Text style={s.colText}>{v?.comportamento_gerado ?? ''}</Text>
              </View>
              <View style={s.colDivider} />
              <View style={s.col}>
                <Text style={[s.colLabel, s.colLabelDestructive]}>
                  ✖ Sinal de violação
                </Text>
                <Text style={s.colText}>{v?.violacao_detectada ?? ''}</Text>
              </View>
            </View>
            {note ? (
              <View style={s.noteRow}>
                <View style={s.noteAccent} />
                <Text style={s.noteText}>
                  <Text style={s.noteLead}>Por que refinamos:</Text> {note}
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}

      {rationale ? (
        <View style={s.rationaleBlock} wrap={false}>
          <Text style={s.rationaleEyebrow}>Como o Maestro chegou nisso</Text>
          <View style={s.rationaleCard}>
            <View style={s.rationaleAccent} />
            <View style={s.rationaleInner}>
              <Paragraphs text={rationale} style={s.rationaleText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
