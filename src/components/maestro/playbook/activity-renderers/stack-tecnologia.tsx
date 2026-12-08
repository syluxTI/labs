// Pixel-faithful port of StackTecnologiaActivity.tsx output. Hero badge
// shows the maturity tier (Inicial / Intermediário / Em Escala / Maduro)
// tinted by maturity color. A 3-column score row breaks the score down by
// category (Registro / Automação / Análise) marking the priorityCategory
// with a red border. Below: a list of gap cards, each labelled with its
// category, the failed question, and the recommendation. If no gaps exist,
// a "Stack completo" emerald callout stands in.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { C } from '../playbook-tokens';

type CategoryId = 'registro' | 'automacao' | 'analise';
type MaturityLevel = 'inicial' | 'intermediario' | 'em_escala' | 'maduro';

interface Gap {
  category: CategoryId;
  question: string;
  recommendation: string;
}

interface StackTecnologiaOutput {
  scores: Record<CategoryId, number>;
  total: number;
  maturity: { level: MaturityLevel; label: string };
  priorityCategory: CategoryId;
  gaps: Gap[];
}

const CATEGORY_LABEL: Record<CategoryId, string> = {
  registro: 'Registro & CRM',
  automacao: 'Automação',
  analise: 'Análise',
};

const CATEGORY_GLYPH: Record<CategoryId, string> = {
  registro: '',
  automacao: '',
  analise: '▸',
};

const MATURITY_COLOR: Record<MaturityLevel, string> = {
  inicial: C.destructive,
  intermediario: C.amber,
  em_escala: C.sky,
  maduro: C.emerald,
};

const QUESTIONS_PER_CATEGORY = 3;
const TOTAL_QUESTIONS = 9;

const s = StyleSheet.create({
  hero: {
    backgroundColor: C.surface,
    paddingVertical: 16,
    paddingHorizontal: 18,
    alignItems: 'center',
    marginBottom: 10,
    borderLeftWidth: 4,
  },
  heroEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: C.ink,
    lineHeight: 1.2,
  },
  heroScore: {
    marginTop: 6,
    fontSize: 9.5,
    color: C.mid,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  scoreCol: {
    flex: 1,
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderLeftWidth: 2,
    borderLeftColor: C.line,
  },
  scoreColPriority: {
    borderLeftColor: C.red,
  },
  scoreCatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  scoreCatGlyph: {
    fontSize: 11,
    color: C.red,
  },
  scoreCatLabel: {
    fontSize: 9,
    fontWeight: 700,
    color: C.ink,
    flex: 1,
  },
  scoreValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  scoreValue: {
    fontSize: 18,
    fontWeight: 700,
    color: C.ink,
  },
  scoreOf: {
    fontSize: 9,
    color: C.mid,
  },
  priorityPill: {
    marginTop: 4,
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
  },
  gapCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  gapAccent: {
    width: 3,
    backgroundColor: C.line,
  },
  gapAccentPriority: {
    backgroundColor: C.red,
  },
  gapInner: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  gapCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  gapCategoryGlyph: {
    fontSize: 10,
    color: C.red,
  },
  gapCategoryLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
  },
  gapQuestion: {
    fontSize: 9.5,
    color: C.ink,
    fontWeight: 700,
    lineHeight: 1.4,
    marginBottom: 5,
  },
  gapRecRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  gapArrow: {
    width: 10,
    fontSize: 10,
    color: C.red,
    fontWeight: 700,
  },
  gapRecText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  okCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 6,
  },
  okAccent: {
    width: 3,
    backgroundColor: C.emerald,
  },
  okInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  okTitle: {
    fontSize: 10,
    color: C.ink,
    fontWeight: 700,
    marginBottom: 5,
  },
  okText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
});

const ORDER: CategoryId[] = ['registro', 'automacao', 'analise'];

export function StackTecnologiaRenderer({
  output,
}: {
  output: StackTecnologiaOutput;
}) {
  if (!output) return null;
  const gaps = output.gaps ?? [];
  const maturityLevel = output.maturity?.level ?? 'inicial';
  const maturityColor = MATURITY_COLOR[maturityLevel] ?? C.red;

  // Sort gaps with the priority category first.
  const sortedGaps = [...gaps].sort((a, b) => {
    const isA = a.category === output.priorityCategory ? 0 : 1;
    const isB = b.category === output.priorityCategory ? 0 : 1;
    return isA - isB;
  });

  return (
    <View>
      <View
        style={[s.hero, { borderLeftColor: maturityColor }]}
        wrap={false}
      >
        <Text style={s.heroEyebrow}>Stack Comercial</Text>
        <Text style={[s.heroTitle, { color: maturityColor }]}>
          {output.maturity?.label ?? '—'}
        </Text>
        <Text style={s.heroScore}>
          Score {output.total ?? 0}/{TOTAL_QUESTIONS}
        </Text>
      </View>

      {output.scores ? (
        <View style={s.scoreRow} wrap={false}>
          {ORDER.map((cat) => {
            const isPriority = output.priorityCategory === cat;
            const score = output.scores[cat] ?? 0;
            const pct = Math.round((score / QUESTIONS_PER_CATEGORY) * 100);
            return (
              <View
                key={cat}
                style={[s.scoreCol, isPriority ? s.scoreColPriority : null]}
              >
                <View style={s.scoreCatRow}>
                  <Text style={s.scoreCatGlyph}>
                    {CATEGORY_GLYPH[cat]}
                  </Text>
                  <Text style={s.scoreCatLabel}>{CATEGORY_LABEL[cat]}</Text>
                </View>
                <View style={s.scoreValueRow}>
                  <Text style={s.scoreValue}>{score}</Text>
                  <Text style={s.scoreOf}>/{QUESTIONS_PER_CATEGORY}</Text>
                  <Text style={[s.scoreOf, { marginLeft: 4 }]}>· {pct}%</Text>
                </View>
                {isPriority ? (
                  <Text style={s.priorityPill}>Prioridade</Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {sortedGaps.length > 0 ? (
        <>
          <View style={s.sectionLabelRow}>
            <Text style={[s.sectionLabel, { color: C.amber }]}>
              ⚠ Lacunas críticas ({sortedGaps.length}) — comece por aqui
            </Text>
          </View>
          {sortedGaps.map((g, i) => {
            const isPriority = g.category === output.priorityCategory;
            return (
              <View key={i} style={s.gapCard} wrap={false}>
                <View
                  style={[
                    s.gapAccent,
                    isPriority ? s.gapAccentPriority : null,
                  ]}
                />
                <View style={s.gapInner}>
                  <View style={s.gapCategoryRow}>
                    <Text style={s.gapCategoryGlyph}>
                      {CATEGORY_GLYPH[g.category]}
                    </Text>
                    <Text style={s.gapCategoryLabel}>
                      {CATEGORY_LABEL[g.category] ?? g.category}
                    </Text>
                  </View>
                  {g.question ? (
                    <Text style={s.gapQuestion}>{g.question}</Text>
                  ) : null}
                  {g.recommendation ? (
                    <View style={s.gapRecRow}>
                      <Text style={s.gapArrow}>▸</Text>
                      <Text style={s.gapRecText}>{g.recommendation}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </>
      ) : (
        <View style={s.okCard} wrap={false}>
          <View style={s.okAccent} />
          <View style={s.okInner}>
            <Text style={s.okTitle}>✓ Stack completo — parabéns!</Text>
            <Text style={s.okText}>
              Seu stack cobre as três dimensões. Foco agora em performance:
              revise métricas mensalmente e busque otimizações incrementais.
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}
