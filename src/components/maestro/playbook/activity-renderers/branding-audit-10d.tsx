// Pixel-faithful port of BrandingAudit10DActivity.tsx output. Header
// "RESULTADO" panel: tier-colored side bar, big score-out-of-50 chip on
// the left, tier label + description on the right. Then "Leitura" panel
// (narrative) and a numbered list of priority actions, each tagging the
// dimension numbers it addresses.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  BrandingAudit10DOutput,
  BrandingTier,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

// Tier → accent color mapping. Mirrors Tailwind rose/amber/sky/emerald
// gradients from the live activity.
const TIER_COLOR: Record<BrandingTier, string> = {
  fundacao: C.destructive,
  base_gaps: C.amber,
  em_desenvolvimento: C.sky,
  estruturada: C.emerald,
};

const s = StyleSheet.create({
  resultCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  tierBar: {
    width: 5,
  },
  resultInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 14,
  },
  scoreCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: {
    fontSize: 22,
    fontWeight: 700,
    color: C.white,
    lineHeight: 1.1,
  },
  scoreOf: {
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.white,
    marginTop: 2,
    opacity: 0.9,
  },
  resultTextCol: {
    flex: 1,
  },
  resultEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  tierLabel: {
    fontSize: 14,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 4,
  },
  tierDescription: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  block: {
    marginBottom: 8,
  },
  blockEyebrow: {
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
  actionCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
    gap: 10,
  },
  actionNumber: {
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
  actionBody: {
    flex: 1,
  },
  actionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    marginBottom: 3,
    gap: 6,
  },
  actionTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    color: C.ink,
  },
  actionAddresses: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
  },
  actionDescription: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
});


export function BrandingAudit10DRenderer({ output }: { output: BrandingAudit10DOutput }) {
  if (!output) return null;
  const tier = output.tier;
  const tierColor = (tier && TIER_COLOR[tier]) ?? C.red;
  const total = output.total ?? 0;
  const tierLabel = output.tier_label?.trim();
  const tierDescription = output.tier_description?.trim();
  const narrative = output.narrative?.trim();
  const actions = output.priority_actions ?? [];

  return (
    <View>
      <View style={s.resultCard} wrap={false}>
        <View style={[s.tierBar, { backgroundColor: tierColor }]} />
        <View style={s.resultInner}>
          <View style={[s.scoreCircle, { backgroundColor: tierColor, borderColor: tierColor }]}>
            <Text style={s.scoreNumber}>{total}</Text>
            <Text style={s.scoreOf}>de 50</Text>
          </View>
          <View style={s.resultTextCol}>
            <Text style={[s.resultEyebrow, { color: tierColor }]}>Resultado</Text>
            {tierLabel ? <Text style={s.tierLabel}>{tierLabel}</Text> : null}
            {tierDescription ? (
              <Text style={s.tierDescription}>{tierDescription}</Text>
            ) : null}
          </View>
        </View>
      </View>

      {narrative ? (
        <View style={s.block} wrap={false}>
          <Text style={s.blockEyebrow}>Leitura do Maestro</Text>
          <View style={s.narrativeCard}>
            <View style={s.narrativeAccent} />
            <View style={s.narrativeInner}>
              <Paragraphs text={narrative} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}

      {actions.length > 0 ? (
        <View style={s.block}>
          <Text style={s.blockEyebrow}>Próximos passos prioritários</Text>
          {actions.map((a, i) => (
            <View key={i} style={s.actionCard} wrap={false}>
              <Text style={s.actionNumber}>{i + 1}</Text>
              <View style={s.actionBody}>
                <View style={s.actionHeader}>
                  <Text style={s.actionTitle}>{a?.title ?? ''}</Text>
                  {a?.addresses && a.addresses.length > 0 ? (
                    <Text style={s.actionAddresses}>
                      {a.addresses.map((n) => `#${n}`).join(' · ')}
                    </Text>
                  ) : null}
                </View>
                {a?.description ? (
                  <Text style={s.actionDescription}>{a.description}</Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
