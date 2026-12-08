// Pixel-faithful port of TouchpointsActivity.tsx output. Renders the
// "Leitura do Maestro" narrative block, then the ordered list of
// "Gaps prioritários" — each gap as a numbered card with a category
// chip and a "por que importa" body. Mirrors the live activity's
// vertical flow.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  TouchpointCategory,
  TouchpointsOutput,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const CATEGORY_META: Record<TouchpointCategory, { label: string; color: string; glyph: string }> = {
  online:          { label: 'Online',            color: C.sky,     glyph: '' },
  offline:         { label: 'Offline',           color: C.amber,   glyph: '' },
  humano:          { label: 'Humano',            color: C.destructive, glyph: '' },
  produto_servico: { label: 'Produto / Serviço', color: C.emerald, glyph: '' },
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
  narrativeCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  narrativeAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  narrativeInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  narrativeText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  gapCard: {
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  gapHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gapBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.red,
    color: C.white,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 3,
    marginRight: 8,
  },
  gapTitleCol: {
    flex: 1,
  },
  gapTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  gapTitle: {
    fontSize: 10,
    fontWeight: 600,
    color: C.ink,
    marginRight: 8,
  },
  categoryChip: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  gapBody: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
});


export function TouchpointsRenderer({ output }: { output: TouchpointsOutput }) {
  if (!output) return null;
  const gaps = output.priority_gaps ?? [];

  return (
    <View>
      {output.narrative ? (
        <View style={s.block} wrap={false}>
          <Text style={s.sectionLabel}>Leitura do Maestro</Text>
          <View style={s.narrativeCard}>
            <View style={s.narrativeAccent} />
            <View style={s.narrativeInner}>
              <Paragraphs text={output.narrative} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}

      {gaps.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>Gaps prioritários</Text>
          {gaps.map((g, i) => {
            const meta = CATEGORY_META[g?.category as TouchpointCategory] ?? CATEGORY_META.online;
            return (
              <View key={i} style={s.gapCard} wrap={false}>
                <View style={s.gapHeaderRow}>
                  <Text style={s.gapBadge}>{i + 1}</Text>
                  <View style={s.gapTitleCol}>
                    <View style={s.gapTitleRow}>
                      <Text style={s.gapTitle}>{g?.title ?? ''}</Text>
                      <Text style={[s.categoryChip, { color: meta.color }]}>
                        {meta.glyph} {meta.label}
                      </Text>
                    </View>
                    {g?.why_it_matters ? (
                      <Text style={s.gapBody}>{g.why_it_matters}</Text>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
