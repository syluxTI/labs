// Pixel-faithful port of IcebergMappingActivity.tsx output. The tile
// pairs the "X de 9" score with the AI-written starting point. A "Leitura
// do Maestro" narrative card follows, then numbered priority actions
// tagging the elements they address. The actual iceberg image and per-
// element breakdown live in input — not available to the renderer.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { IcebergMappingOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  scoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 14,
  },
  scoreCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 3,
    borderColor: C.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumber: {
    fontSize: 20,
    fontWeight: 700,
    color: C.red,
    lineHeight: 1.1,
  },
  scoreOf: {
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginTop: 2,
    opacity: 0.7,
  },
  startingCol: {
    flex: 1,
  },
  startingEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 3,
  },
  startingText: {
    fontSize: 11,
    fontWeight: 600,
    color: C.ink,
    lineHeight: 1.45,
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


export function IcebergMappingRenderer({ output }: { output: IcebergMappingOutput }) {
  if (!output) return null;
  const definedCount = output.defined_count ?? 0;
  const total = output.total ?? 9;
  const startingPoint = output.starting_point?.trim();
  const narrative = output.narrative?.trim();
  const actions = output.priority_actions ?? [];

  return (
    <View>
      <View style={s.scoreCard} wrap={false}>
        <View style={s.scoreCircle}>
          <Text style={s.scoreNumber}>{definedCount}</Text>
          <Text style={s.scoreOf}>de {total}</Text>
        </View>
        <View style={s.startingCol}>
          <Text style={s.startingEyebrow}>Ponto de partida</Text>
          {startingPoint ? (
            <Text style={s.startingText}>{startingPoint}</Text>
          ) : null}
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
