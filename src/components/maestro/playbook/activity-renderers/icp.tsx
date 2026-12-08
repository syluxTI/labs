// Pixel-faithful port of ICPActivity.tsx output. Four sequential sections:
// "Perfil Ideal" (numbered red badges), "Critérios de qualificação" (emerald
// check glyph), "Sinais amarelos" (amber warning glyph), "5 Perguntas de
// Discovery" (numbered red badges). Backwards-compatible with old submissions
// that returned `perfil_ideal` as a markdown string instead of an array.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import type { ICPOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 10,
    marginBottom: 6,
  },
  numberedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: C.surface,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 5,
  },
  numberBadge: {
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
  numberedText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  emeraldRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: C.surface,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 5,
  },
  emeraldGlyph: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: C.emerald,
    color: C.pageBg,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 2,
  },
  amberRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  amberGlyph: {
    width: 12,
    fontSize: 11,
    color: C.amber,
    fontWeight: 700,
  },
  bodyText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  amberLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
});

// Earlier backend revisions returned `perfil_ideal` as a single markdown
// blob. Normalize either string or array form to an array of bullets.
function toTopics(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter(
      (v): v is string => typeof v === 'string' && v.trim().length > 0,
    );
  }
  if (typeof value === 'string') {
    return value
      .split(/\r?\n/)
      .map((l) =>
        l.replace(/^\s*[-*•]\s+/, '').replace(/^\s*\d+[.)]\s+/, '').trim(),
      )
      .filter((l) => l.length > 0);
  }
  return [];
}

export function ICPRenderer({ output }: { output: ICPOutput }) {
  if (!output) return null;
  const perfilTopics = toTopics(output.perfil_ideal);
  const criterios = output.criterios_qualificacao ?? [];
  const sinais = output.sinais_amarelos ?? [];
  const perguntas = output.perguntas_discovery ?? [];

  return (
    <View>
      {perfilTopics.length > 0 ? (
        <>
          <Text style={s.sectionLabel}>Perfil ideal</Text>
          {perfilTopics.map((t, i) => (
            <View key={i} style={s.numberedRow} wrap={false}>
              <Text style={s.numberBadge}>{i + 1}</Text>
              <Text style={s.numberedText}>{t}</Text>
            </View>
          ))}
        </>
      ) : null}

      {criterios.length > 0 ? (
        <>
          <Text style={s.sectionLabel}>Critérios de qualificação</Text>
          {criterios.map((c, i) => (
            <View key={i} style={s.emeraldRow} wrap={false}>
              <Text style={s.emeraldGlyph}>✓</Text>
              <Text style={s.bodyText}>{c}</Text>
            </View>
          ))}
        </>
      ) : null}

      {sinais.length > 0 ? (
        <>
          <View style={s.amberLabelRow}>
            <Text style={[s.sectionLabel, { marginTop: 0, marginBottom: 0, color: C.amber }]}>
              ⚠ Sinais amarelos — não-fit
            </Text>
          </View>
          {sinais.map((sg, i) => (
            <View key={i} style={s.amberRow} wrap={false}>
              <Text style={s.amberGlyph}>⚠</Text>
              <Text style={s.bodyText}>{sg}</Text>
            </View>
          ))}
        </>
      ) : null}

      {perguntas.length > 0 ? (
        <>
          <Text style={s.sectionLabel}>5 Perguntas de Discovery</Text>
          {perguntas.map((q, i) => (
            <View key={i} style={s.numberedRow} wrap={false}>
              <Text style={s.numberBadge}>{i + 1}</Text>
              <Text style={s.numberedText}>{q}</Text>
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
