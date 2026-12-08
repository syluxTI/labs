// Pixel-faithful port of PerfilPessoalActivity.tsx output. Renders:
//   1. Two stacked muted cards for Bio Instagram (with char count) and
//      LinkedIn Headline — each prefixed with a colored eyebrow (rose
//      for Instagram, sky for LinkedIn) and a brand glyph.
//   2. The "Pitch de 60 segundos" markdown body in a card with a red
//      accent stripe on the left.
//   3. The 5 short variations as a numbered list, each row showing the
//      variation text plus its character count badge.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { PerfilPessoalOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  block: {
    marginBottom: 10,
  },
  channelCard: {
    backgroundColor: C.surface,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  channelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  channelLabel: {
    flex: 1,
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  channelLabelInsta: { color: C.destructive },
  channelLabelLinkedin: { color: C.sky },
  channelText: {
    fontSize: 10,
    fontWeight: 500,
    color: C.ink,
    lineHeight: 1.55,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  pitchCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  pitchAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  pitchInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  pitchText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  varRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  varBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.line,
    color: C.ink,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 3,
    marginRight: 8,
  },
  varText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  varCount: {
    fontSize: 8,
    color: C.mid,
    marginLeft: 8,
    paddingTop: 2,
  },
});


export function PerfilPessoalRenderer({
  output,
}: {
  output: PerfilPessoalOutput;
}) {
  if (!output) return null;
  const variations = (output.variacoes_curtas ?? []).filter(Boolean);

  return (
    <View>
      {output.bio_instagram ? (
        <View style={s.channelCard} wrap={false}>
          <View style={s.channelHeader}>
            <Text style={[s.channelLabel, s.channelLabelInsta]}>
              Bio Instagram ({output.bio_instagram.length} chars)
            </Text>
          </View>
          <Text style={s.channelText}>{output.bio_instagram}</Text>
        </View>
      ) : null}

      {output.linkedin_headline ? (
        <View style={s.channelCard} wrap={false}>
          <View style={s.channelHeader}>
            <Text style={[s.channelLabel, s.channelLabelLinkedin]}>
              LinkedIn Headline
            </Text>
          </View>
          <Text style={s.channelText}>{output.linkedin_headline}</Text>
        </View>
      ) : null}

      {output.pitch_60s ? (
        <View style={s.block} wrap={false}>
          <Text style={s.sectionLabel}>
            Pitch de 60 segundos — eventos sociais / podcasts
          </Text>
          <View style={s.pitchCard}>
            <View style={s.pitchAccent} />
            <View style={s.pitchInner}>
              <Paragraphs text={output.pitch_60s} style={s.pitchText} />
            </View>
          </View>
        </View>
      ) : null}

      {variations.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>
            5 variações curtas (IG / LinkedIn · até 150 chars)
          </Text>
          {variations.map((v, i) => (
            <View key={i} style={s.varRow} wrap={false}>
              <Text style={s.varBadge}>{i + 1}</Text>
              <Text style={s.varText}>{v}</Text>
              <Text style={s.varCount}>{v.length}c</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
