// Pixel-faithful port of PlaybookDiagnosticoActivity.tsx output. Hero card
// places the score badge (0-100) tinted by nivel (inexistente / rascunho /
// funcional / vivo) next to the nivel label. Below: a destructive bullet
// list of gaps críticos, a numbered red list of próximos passos (30-60
// dias), and a final "Leitura do Maestro" narrative paragraph.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { PlaybookDiagnosticoOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

type Nivel = PlaybookDiagnosticoOutput['nivel'];

const NIVEL_COLOR: Record<Nivel, string> = {
  inexistente: C.destructive,
  rascunho: C.amber,
  funcional: C.sky,
  vivo: C.emerald,
};

const s = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 10,
  },
  heroAccent: {
    width: 4,
    backgroundColor: C.red,
  },
  heroInner: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  scoreBadge: {
    width: 64,
    paddingVertical: 10,
    backgroundColor: C.surfaceMid,
    alignItems: 'center',
    borderRadius: 4,
  },
  scoreNumber: {
    fontSize: 22,
    fontWeight: 700,
    lineHeight: 1,
  },
  scoreOf: {
    color: C.mid,
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    marginTop: 4,
  },
  meta: {
    flex: 1,
  },
  metaEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 3,
  },
  metaTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: C.ink,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginTop: 8,
    marginBottom: 6,
  },
  sectionLabelDestructive: { color: C.destructive },
  sectionLabelPrimary: { color: C.red },
  sectionLabelMid: { color: C.mid },
  gapItem: {
    backgroundColor: C.surface,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 4,
    borderLeftWidth: 2,
    borderLeftColor: C.destructive,
  },
  gapText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 4,
    borderLeftWidth: 2,
    borderLeftColor: C.red,
  },
  stepBadge: {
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
  stepText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  narrCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 6,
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


export function PlaybookDiagnosticoRenderer({
  output,
}: {
  output: PlaybookDiagnosticoOutput;
}) {
  if (!output) return null;
  const nivelColor = NIVEL_COLOR[output.nivel] ?? C.red;
  const gaps = output.gaps_criticos ?? [];
  const passos = output.proximos_passos ?? [];

  return (
    <View>
      <View style={s.hero} wrap={false}>
        <View style={s.heroAccent} />
        <View style={s.heroInner}>
          <View style={s.scoreBadge}>
            <Text style={[s.scoreNumber, { color: nivelColor }]}>
              {output.score ?? 0}
            </Text>
            <Text style={s.scoreOf}>de 100</Text>
          </View>
          <View style={s.meta}>
            <Text style={s.metaEyebrow}>Nível</Text>
            <Text style={s.metaTitle}>
              {output.nivel_label ?? output.nivel ?? '—'}
            </Text>
          </View>
        </View>
      </View>

      {gaps.length > 0 ? (
        <>
          <Text style={[s.sectionLabel, s.sectionLabelDestructive]}>
            ⚠ Gaps críticos
          </Text>
          {gaps.map((g, i) => (
            <View key={i} style={s.gapItem} wrap={false}>
              <Text style={s.gapText}>{g}</Text>
            </View>
          ))}
        </>
      ) : null}

      {passos.length > 0 ? (
        <>
          <Text style={[s.sectionLabel, s.sectionLabelPrimary]}>
            ▸ Próximos passos (30-60 dias)
          </Text>
          {passos.map((step, i) => (
            <View key={i} style={s.stepRow} wrap={false}>
              <Text style={s.stepBadge}>{i + 1}</Text>
              <Text style={s.stepText}>{step}</Text>
            </View>
          ))}
        </>
      ) : null}

      {output.narrative ? (
        <View wrap={false}>
          <Text style={[s.sectionLabel, s.sectionLabelMid]}>
            Leitura do Maestro
          </Text>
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
