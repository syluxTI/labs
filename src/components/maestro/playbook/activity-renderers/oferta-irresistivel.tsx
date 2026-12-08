// Pixel-faithful port of OfertaIrresistivelActivity.tsx output. Hero
// headline card → value-stack bullets with emerald check glyphs → bonus
// (amber) and garantia (emerald) two-up → preço ancoragem block → CTA
// principal hero (red border) → full markdown copy block.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { OfertaIrresistivelOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  sectionLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 6,
    marginBottom: 6,
  },
  heroCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.red,
    padding: 18,
    alignItems: 'center',
    marginBottom: 12,
  },
  heroEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 6,
  },
  heroHeadline: {
    fontSize: 18,
    fontWeight: 700,
    color: C.ink,
    textAlign: 'center',
    lineHeight: 1.2,
  },
  heroSub: {
    fontSize: 11,
    color: C.mid,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 1.4,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  checkGlyph: {
    width: 12,
    fontSize: 10,
    fontWeight: 700,
    color: C.emerald,
    paddingTop: 1,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  pairRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    marginBottom: 6,
  },
  pairCol: {
    flex: 1,
  },
  pairLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  pairLabelAmber: { color: C.amber },
  pairLabelEmerald: { color: C.emerald },
  bonusItem: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.amber,
    paddingVertical: 6,
    paddingHorizontal: 10,
    fontSize: 9.5,
    color: C.ink,
    marginBottom: 3,
    lineHeight: 1.45,
  },
  garantiaCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.emerald,
    paddingVertical: 8,
    paddingHorizontal: 10,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  ancoragemCard: {
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  ancoragemLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 3,
  },
  ancoragemText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  ctaCard: {
    backgroundColor: C.surface,
    borderWidth: 2,
    borderColor: C.red,
    padding: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  ctaEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  ctaText: {
    fontSize: 13,
    fontWeight: 700,
    color: C.ink,
    textAlign: 'center',
  },
  copyCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  copyAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  copyInner: {
    flex: 1,
    padding: 12,
  },
  copyText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function OfertaIrresistivelRenderer({
  output,
}: {
  output: OfertaIrresistivelOutput;
}) {
  if (!output) return null;
  const bullets = output.bullets_valor ?? [];
  const bonus = output.bonus ?? [];

  return (
    <View>
      {output.headline ? (
        <View style={s.heroCard} wrap={false}>
          <Text style={s.heroEyebrow}>Headline</Text>
          <Text style={s.heroHeadline}>{output.headline}</Text>
          {output.sub_headline ? (
            <Text style={s.heroSub}>{output.sub_headline}</Text>
          ) : null}
        </View>
      ) : null}

      {bullets.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Value stack</Text>
          {bullets.map((b, i) => (
            <View key={i} style={s.bulletRow} wrap={false}>
              <Text style={s.checkGlyph}>✓</Text>
              <Text style={s.bulletText}>{b}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {(bonus.length > 0 || output.garantia) ? (
        <View style={s.pairRow} wrap={false}>
          {bonus.length > 0 ? (
            <View style={s.pairCol}>
              <Text style={[s.pairLabel, s.pairLabelAmber]}>Bônus</Text>
              {bonus.map((b, i) => (
                <Text key={i} style={s.bonusItem}>
                  {b}
                </Text>
              ))}
            </View>
          ) : null}
          {output.garantia ? (
            <View style={s.pairCol}>
              <Text style={[s.pairLabel, s.pairLabelEmerald]}>✓ Garantia</Text>
              <Text style={s.garantiaCard}>{output.garantia}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {output.ancoragem_preco ? (
        <View style={s.ancoragemCard} wrap={false}>
          <Text style={s.ancoragemLabel}>Ancoragem de preço</Text>
          <Text style={s.ancoragemText}>{output.ancoragem_preco}</Text>
        </View>
      ) : null}

      {output.cta_principal ? (
        <View style={s.ctaCard} wrap={false}>
          <Text style={s.ctaEyebrow}>CTA principal</Text>
          <Text style={s.ctaText}>{output.cta_principal}</Text>
        </View>
      ) : null}

      {output.copy_completa ? (
        <View>
          <Text style={s.sectionLabel}>Cópia completa</Text>
          <View style={s.copyCard}>
            <View style={s.copyAccent} />
            <View style={s.copyInner}>
              <Paragraphs text={output.copy_completa} style={s.copyText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
