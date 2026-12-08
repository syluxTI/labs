// Pixel-faithful port of PromptInicialActivity.tsx and
// PromptEstruturadoActivity.tsx output. Both keys
// (`bloco-1-prompt-inicial` and `bloco-1-prompt-estruturado`) share the same
// PromptInicialOutput shape, so a single renderer covers both. Renders the
// AI response, a colored ScoreBadge tied to score thresholds (>=8 emerald,
// >=5 amber, <5 destructive), the per-element feedback (papel / contexto /
// tarefa / formato / restrição) with chip-style labels in the same hues used
// in the live UI, and any standalone "improvement" tip in a callout.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { PromptInicialOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const ELEMENT_KEYS = ['papel', 'contexto', 'tarefa', 'formato', 'restricao'] as const;
type ElementKey = typeof ELEMENT_KEYS[number];

const ELEMENT_LABEL: Record<ElementKey, string> = {
  papel: 'Papel',
  contexto: 'Contexto',
  tarefa: 'Tarefa',
  formato: 'Formato',
  restricao: 'Restrição',
};

// Mirror the chip background hues from PromptEstruturadoActivity.
const ELEMENT_COLOR: Record<ElementKey, string> = {
  papel: C.destructive,
  contexto: C.amber,
  tarefa: C.emerald,
  formato: C.sky,
  restricao: C.violet,
};

const s = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  scoreBadge: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scoreBadgeRed: { backgroundColor: C.redDark },
  scoreBadgeAmber: { backgroundColor: '#B45309' },
  scoreBadgeGreen: { backgroundColor: '#047857' },
  scoreNumber: {
    color: C.white,
    fontSize: 22,
    fontWeight: 700,
    lineHeight: 1,
  },
  scoreOutOf: {
    color: C.white,
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    marginLeft: 6,
  },
  scoreCaption: {
    flex: 1,
    color: C.mid,
    fontSize: 9.5,
    lineHeight: 1.45,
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
  responseCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  responseAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  responseInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  responseText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  feedbackList: {
    marginTop: 4,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
    gap: 8,
  },
  chipLabel: {
    width: 70,
    paddingVertical: 3,
    paddingHorizontal: 6,
    color: C.white,
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  feedbackText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  improvementCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 8,
  },
  improvementAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  improvementInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  improvementLead: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 5,
  },
  improvementText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


function scoreBadgeStyle(score: number) {
  if (score >= 8) return s.scoreBadgeGreen;
  if (score >= 5) return s.scoreBadgeAmber;
  return s.scoreBadgeRed;
}

function scoreToneLabel(score: number): string {
  if (score >= 8) return 'Forte';
  if (score >= 5) return 'Médio';
  return 'Fraco';
}

export function PromptInicialRenderer({
  output,
}: {
  output: PromptInicialOutput;
}) {
  if (!output) return null;
  const score = typeof output.score === 'number' ? output.score : 0;

  return (
    <View>
      <View style={s.topRow} wrap={false}>
        <View style={[s.scoreBadge, scoreBadgeStyle(score)]}>
          <Text style={s.scoreNumber}>{score}</Text>
          <Text style={s.scoreOutOf}>/ 10</Text>
        </View>
        <Text style={s.scoreCaption}>
          {scoreToneLabel(score)} · score global do prompt com base nos 5
          elementos do Prompt Perfeito.
        </Text>
      </View>

      {output.ai_response ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Resposta da IA</Text>
          <View style={s.responseCard}>
            <View style={s.responseAccent} />
            <View style={s.responseInner}>
              <Paragraphs text={output.ai_response} style={s.responseText} />
            </View>
          </View>
        </View>
      ) : null}

      {output.feedback ? (
        <>
          <Text style={s.sectionLabel}>Avaliação do seu prompt</Text>
          <View style={s.feedbackList}>
            {ELEMENT_KEYS.map((k) => {
              const value = output.feedback?.[k];
              if (!value) return null;
              return (
                <View key={k} style={s.feedbackRow} wrap={false}>
                  <Text
                    style={[
                      s.chipLabel,
                      { backgroundColor: ELEMENT_COLOR[k] },
                    ]}
                  >
                    {ELEMENT_LABEL[k]}
                  </Text>
                  <Text style={s.feedbackText}>{value}</Text>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      {output.improvement ? (
        <View style={s.improvementCard} wrap={false}>
          <View style={s.improvementAccent} />
          <View style={s.improvementInner}>
            <Text style={s.improvementLead}>
              Como deixar seu prompt ainda melhor
            </Text>
            <Paragraphs text={output.improvement} style={s.improvementText} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
