// Pixel-faithful port of BrandStoryActivity.tsx output. Three "versões"
// stack vertically: a 60-second narrative paragraph, a paragraph with a
// punchline frase, and three taglines as small cards.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { BrandStoryOutput } from '@/integrations/supabase/maestro-types';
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
  narrativeCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  accent: {
    width: 3,
    backgroundColor: C.red,
  },
  cardInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  narrativeText: {
    fontSize: 10,
    color: C.ink,
    lineHeight: 1.6,
  },
  fraseText: {
    fontSize: 12,
    fontWeight: 700,
    color: C.ink,
    lineHeight: 1.4,
    marginBottom: 8,
  },
  paragraphText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  taglinesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  taglineCard: {
    flex: 1,
    backgroundColor: C.surface,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  taglineText: {
    fontSize: 10,
    fontWeight: 600,
    color: C.ink,
    lineHeight: 1.4,
    textAlign: 'center',
  },
  taglineIndex: {
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
});


export function BrandStoryRenderer({ output }: { output: BrandStoryOutput }) {
  if (!output) return null;
  const narrative60 = output.narrative_60s?.trim();
  const frase = output.paragraph_plus_frase?.frase?.trim();
  const paragraph = output.paragraph_plus_frase?.paragraph?.trim();
  const taglines = (output.taglines ?? []).filter(
    (t): t is string => typeof t === 'string' && t.trim().length > 0,
  );

  return (
    <View>
      {narrative60 ? (
        <View style={s.block} wrap={false}>
          <Text style={s.eyebrow}>Versão 1 — Narrativa de 60 segundos</Text>
          <View style={s.narrativeCard}>
            <View style={s.accent} />
            <View style={s.cardInner}>
              <Paragraphs text={narrative60} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}

      {frase || paragraph ? (
        <View style={s.block} wrap={false}>
          <Text style={s.eyebrow}>Versão 2 — Parágrafo + frase de abertura</Text>
          <View style={s.narrativeCard}>
            <View style={s.accent} />
            <View style={s.cardInner}>
              {frase ? <Text style={s.fraseText}>{frase}</Text> : null}
              {paragraph ? (
                <Paragraphs text={paragraph} style={s.paragraphText} />
              ) : null}
            </View>
          </View>
        </View>
      ) : null}

      {taglines.length > 0 ? (
        <View style={s.block}>
          <Text style={s.eyebrow}>Versão 3 — 3 taglines</Text>
          <View style={s.taglinesRow}>
            {taglines.map((t, i) => (
              <View key={i} style={s.taglineCard} wrap={false}>
                <Text style={s.taglineIndex}>{i + 1}</Text>
                <Text style={s.taglineText}>{t}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
