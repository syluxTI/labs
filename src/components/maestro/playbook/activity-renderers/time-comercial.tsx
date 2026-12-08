// Pixel-faithful port of TimeComercialActivity.tsx output. Stacks four
// callouts (rose principal_gargalo, amber funcao_ausente, neutral
// risco_operacional, red prioridade_imediata) and closes with the Maestro
// reading paragraph.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { TimeComercialOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  callout: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  accent: {
    width: 3,
  },
  accentDestructive: { backgroundColor: C.destructive },
  accentAmber: { backgroundColor: C.amber },
  accentNeutral: { backgroundColor: C.line },
  accentRed: { backgroundColor: C.red },
  inner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  label: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  labelDestructive: { color: C.destructive },
  labelAmber: { color: C.amber },
  labelMid: { color: C.mid },
  labelRed: { color: C.red },
  body: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  bodyLarge: {
    fontSize: 10.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 8,
    marginBottom: 5,
  },
  narrCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  narrAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  narrInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  narrText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function TimeComercialRenderer({
  output,
}: {
  output: TimeComercialOutput;
}) {
  if (!output) return null;
  return (
    <View>
      {output.principal_gargalo ? (
        <View style={s.callout} wrap={false}>
          <View style={[s.accent,s.accentDestructive]} />
          <View style={s.inner}>
            <Text style={[s.label, s.labelDestructive]}>
              ⚠ Principal gargalo
            </Text>
            <Text style={s.body}>{output.principal_gargalo}</Text>
          </View>
        </View>
      ) : null}

      {output.funcao_ausente ? (
        <View style={s.callout} wrap={false}>
          <View style={[s.accent,s.accentAmber]} />
          <View style={s.inner}>
            <Text style={[s.label, s.labelAmber]}>Função ausente</Text>
            <Text style={s.body}>{output.funcao_ausente}</Text>
          </View>
        </View>
      ) : null}

      {output.risco_operacional ? (
        <View style={s.callout} wrap={false}>
          <View style={[s.accent,s.accentNeutral]} />
          <View style={s.inner}>
            <Text style={[s.label, s.labelMid]}>Risco operacional</Text>
            <Text style={s.body}>{output.risco_operacional}</Text>
          </View>
        </View>
      ) : null}

      {output.prioridade_imediata ? (
        <View style={s.callout} wrap={false}>
          <View style={[s.accent,s.accentRed]} />
          <View style={s.inner}>
            <Text style={[s.label, s.labelRed]}>
              Prioridade imediata
            </Text>
            <Text style={s.bodyLarge}>{output.prioridade_imediata}</Text>
          </View>
        </View>
      ) : null}

      {output.narrative ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Leitura do Maestro</Text>
          <View style={s.narrCard}>
            <View style={s.narrAccent} />
            <View style={s.narrInner}>
              <Paragraphs text={output.narrative} style={s.narrText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
