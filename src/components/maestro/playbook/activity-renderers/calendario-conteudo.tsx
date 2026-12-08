// Pixel-faithful port of CalendarioConteudoActivity.tsx output. Renders:
//   1. "Estratégia editorial do mês" — narrative card with red accent stripe
//   2. Pillar tally grid (4 tiles): Autoridade / Conexão / Oferta / Tendência
//      tinted with their per-pillar colors
//   3. The 30-post calendar — each post is a vertical card with day badge,
//      pillar chip, format chip, title, hook, outline and CTA. The list
//      flows vertically so it wraps cleanly across PDF pages.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  CalendarioOutput,
  CalendarioPost,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

type Pillar = CalendarioPost['pillar'];

const PILLAR_META: Record<Pillar, { label: string; color: string }> = {
  autoridade: { label: 'Autoridade', color: C.red },
  conexao:    { label: 'Conexão',    color: C.destructive },
  oferta:     { label: 'Oferta',     color: C.emerald },
  tendencia:  { label: 'Tendência',  color: C.sky },
};

const s = StyleSheet.create({
  block: {
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  noteCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  noteAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  noteInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  noteText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  tallyGrid: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  tallyTile: {
    flex: 1,
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginRight: 4,
    borderLeftWidth: 3,
  },
  tallyTileLast: {
    marginRight: 0,
  },
  tallyLabel: {
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  tallyValue: {
    fontSize: 13,
    fontWeight: 700,
    color: C.ink,
  },
  postCard: {
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 5,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  dayBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: C.line,
    color: C.ink,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: 700,
    paddingTop: 5,
    marginRight: 8,
  },
  pillarChip: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginRight: 8,
  },
  formatChip: {
    fontSize: 8,
    fontWeight: 600,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: C.mid,
  },
  postTitle: {
    fontSize: 10,
    fontWeight: 600,
    color: C.ink,
    marginBottom: 3,
  },
  postLine: {
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.45,
    marginBottom: 2,
  },
  postLineLabel: {
    fontWeight: 700,
  },
  postCta: {
    fontSize: 9,
    color: C.red,
    fontWeight: 600,
    marginTop: 2,
  },
});


export function CalendarioConteudoRenderer({
  output,
}: {
  output: CalendarioOutput;
}) {
  if (!output) return null;
  const posts = output.posts ?? [];

  const counts: Record<Pillar, number> = {
    autoridade: 0,
    conexao: 0,
    oferta: 0,
    tendencia: 0,
  };
  for (const post of posts) {
    if (post && counts[post.pillar] !== undefined) counts[post.pillar]++;
  }
  const pillars: Pillar[] = ['autoridade', 'conexao', 'oferta', 'tendencia'];

  return (
    <View>
      {output.editorial_note ? (
        <View style={s.block} wrap={false}>
          <Text style={s.sectionLabel}>Estratégia editorial do mês</Text>
          <View style={s.noteCard}>
            <View style={s.noteAccent} />
            <View style={s.noteInner}>
              <Paragraphs text={output.editorial_note} style={s.noteText} />
            </View>
          </View>
        </View>
      ) : null}

      {posts.length > 0 ? (
        <>
          <View style={s.tallyGrid} wrap={false}>
            {pillars.map((p, i) => {
              const meta = PILLAR_META[p];
              const isLast = i === pillars.length - 1;
              return (
                <View
                  key={p}
                  style={[
                    s.tallyTile,
                    isLast ? s.tallyTileLast : null,
                    { borderLeftColor: meta.color },
                  ]}
                >
                  <Text style={[s.tallyLabel, { color: meta.color }]}>{meta.label}</Text>
                  <Text style={s.tallyValue}>
                    {counts[p]} post{counts[p] === 1 ? '' : 's'}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={s.block}>
            <Text style={s.sectionLabel}>
              Calendário — {posts.length} posts em 30 dias
            </Text>
            {posts.map((post, i) => {
              const meta = PILLAR_META[post?.pillar as Pillar] ?? PILLAR_META.autoridade;
              return (
                <View key={i} style={s.postCard} wrap={false}>
                  <View style={s.postHeader}>
                    <Text style={s.dayBadge}>{post?.day ?? i + 1}</Text>
                    <Text style={[s.pillarChip, { color: meta.color }]}>
                      {meta.label}
                    </Text>
                    {post?.format ? (
                      <Text style={s.formatChip}>{post.format}</Text>
                    ) : null}
                  </View>
                  {post?.title ? <Text style={s.postTitle}>{post.title}</Text> : null}
                  {post?.hook ? (
                    <Text style={s.postLine}>
                      <Text style={s.postLineLabel}>Gancho: </Text>
                      {post.hook}
                    </Text>
                  ) : null}
                  {post?.outline ? (
                    <Text style={s.postLine}>
                      <Text style={s.postLineLabel}>Outline: </Text>
                      {post.outline}
                    </Text>
                  ) : null}
                  {post?.cta ? (
                    <Text style={s.postCta}>▸ {post.cta}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}
