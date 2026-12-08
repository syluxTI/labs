// Pixel-faithful port of MapaConscienciaActivity.tsx output. The hero row
// shows the tier badge (Vendas 1.0 / 2.0 / 3.0 / 4.0) tinted by tier color
// (rose / amber / sky / emerald), with stage label and score. Below: the
// Maestro reading paragraph, two parallel cards for pontos fortes (emerald)
// and gaps críticos (rose), a primary-tinted next-stage card with movimentos,
// and an amber callout with the "primeira ação".

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  MapaConscienciaOutput,
  MapaConscienciaTier,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const TIER_COLOR: Record<MapaConscienciaTier, string> = {
  '1.0': C.destructive,
  '2.0': C.amber,
  '3.0': C.sky,
  '4.0': C.emerald,
};

const s = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 10,
  },
  heroAccent: {
    width: 4,
  },
  heroInner: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  tierBadge: {
    width: 70,
    paddingVertical: 12,
    backgroundColor: C.surfaceMid,
    alignItems: 'center',
    borderRadius: 4,
  },
  tierLabel: {
    color: C.white,
    fontSize: 22,
    fontWeight: 700,
    lineHeight: 1,
  },
  tierScore: {
    color: C.mid,
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    marginTop: 4,
  },
  stageMeta: {
    flex: 1,
  },
  stageEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 3,
  },
  stageTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: C.ink,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 10,
    marginBottom: 5,
  },
  readingCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  readingAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  readingInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  readingText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  panelCol: {
    flex: 1,
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  panelLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 5,
  },
  panelLabelEmerald: { color: C.emerald },
  panelLabelDestructive: { color: C.destructive },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  bulletGlyph: {
    width: 10,
    fontSize: 9.5,
    fontWeight: 700,
  },
  bulletGlyphEmerald: { color: C.emerald },
  bulletGlyphDestructive: { color: C.destructive },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  proxCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 8,
  },
  proxAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  proxInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  proxLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 6,
  },
  proxRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  proxIndex: {
    width: 14,
    fontSize: 9.5,
    color: C.red,
    fontWeight: 700,
  },
  proxText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  primeiraCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 8,
  },
  primeiraAccent: {
    width: 3,
    backgroundColor: C.amber,
  },
  primeiraInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  primeiraLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.amber,
    marginBottom: 4,
  },
  primeiraText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
});


export function MapaConscienciaRenderer({
  output,
}: {
  output: MapaConscienciaOutput;
}) {
  if (!output) return null;
  const tierColor = TIER_COLOR[output.tier] ?? C.red;
  const pontosFortes = output.pontos_fortes ?? [];
  const gaps = output.gaps_criticos ?? [];
  const movimentos = output.proximo_estagio?.movimentos ?? [];

  return (
    <View>
      <View style={s.hero} wrap={false}>
        <View style={[s.heroAccent, { backgroundColor: tierColor }]} />
        <View style={s.heroInner}>
          <View style={s.tierBadge}>
            <Text style={[s.tierLabel, { color: tierColor }]}>
              {output.tier ?? '—'}
            </Text>
            <Text style={s.tierScore}>{output.score ?? 0}/100</Text>
          </View>
          <View style={s.stageMeta}>
            <Text style={s.stageEyebrow}>Estágio atual</Text>
            <Text style={s.stageTitle}>{output.tier_label ?? ''}</Text>
          </View>
        </View>
      </View>

      {output.resumo ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Leitura do Maestro</Text>
          <View style={s.readingCard}>
            <View style={s.readingAccent} />
            <View style={s.readingInner}>
              <Paragraphs text={output.resumo} style={s.readingText} />
            </View>
          </View>
        </View>
      ) : null}

      {(pontosFortes.length > 0 || gaps.length > 0) ? (
        <View style={s.twoCol} wrap={false}>
          <View style={s.panelCol}>
            <Text style={[s.panelLabel, s.panelLabelEmerald]}>
              ✓ Pontos fortes
            </Text>
            {pontosFortes.map((pt, i) => (
              <View key={i} style={s.bulletRow} wrap={false}>
                <Text style={[s.bulletGlyph, s.bulletGlyphEmerald]}>✓</Text>
                <Text style={s.bulletText}>{pt}</Text>
              </View>
            ))}
          </View>
          <View style={s.panelCol}>
            <Text style={[s.panelLabel, s.panelLabelDestructive]}>
              ⚠ Gaps críticos
            </Text>
            {gaps.map((g, i) => (
              <View key={i} style={s.bulletRow} wrap={false}>
                <Text style={[s.bulletGlyph, s.bulletGlyphDestructive]}>!</Text>
                <Text style={s.bulletText}>{g}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {output.proximo_estagio ? (
        <View style={s.proxCard} wrap={false}>
          <View style={s.proxAccent} />
          <View style={s.proxInner}>
            <Text style={s.proxLabel}>
              ▸ Próximo estágio — Vendas {output.proximo_estagio.alvo}
            </Text>
            {movimentos.map((m, i) => (
              <View key={i} style={s.proxRow} wrap={false}>
                <Text style={s.proxIndex}>{i + 1}.</Text>
                <Text style={s.proxText}>{m}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {output.primeira_acao ? (
        <View style={s.primeiraCard} wrap={false}>
          <View style={s.primeiraAccent} />
          <View style={s.primeiraInner}>
            <Text style={s.primeiraLabel}>
              Primeira ação (próximos 7 dias)
            </Text>
            <Text style={s.primeiraText}>{output.primeira_acao}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
