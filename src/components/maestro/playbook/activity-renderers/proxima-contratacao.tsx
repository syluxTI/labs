// Pixel-faithful port of ProximaContratacaoActivity.tsx output. The hero
// card pairs the role name with its mission line, then a numbered list of
// responsibilities with red arrow glyphs, the perfil ideal in a neutral
// surface card, the urgência estratégica in an amber-tinted card, and a
// closing "Próximos passos" narrative paragraph.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { ProximaContratacaoOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  heroCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  heroAccent: {
    width: 4,
    backgroundColor: C.red,
  },
  heroInner: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  heroEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: C.ink,
  },
  heroMission: {
    marginTop: 8,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  heroMissionLead: {
    fontWeight: 700,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 8,
    marginBottom: 5,
  },
  respRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: C.surface,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  respArrow: {
    width: 12,
    fontSize: 10,
    color: C.red,
    fontWeight: 700,
  },
  respText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  perfilCard: {
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  perfilLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  perfilText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  urgCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 6,
  },
  urgAccent: {
    width: 3,
    backgroundColor: C.amber,
  },
  urgInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  urgLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.amber,
    marginBottom: 4,
  },
  urgText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  narrCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 6,
  },
  narrAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  narrInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  narrText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function ProximaContratacaoRenderer({
  output,
}: {
  output: ProximaContratacaoOutput;
}) {
  if (!output) return null;
  const responsabilidades = output.responsabilidades ?? [];

  return (
    <View>
      {output.nome_funcao ? (
        <View style={s.heroCard} wrap={false}>
          <View style={s.heroAccent} />
          <View style={s.heroInner}>
            <Text style={s.heroEyebrow}>Função</Text>
            <Text style={s.heroTitle}>{output.nome_funcao}</Text>
            {output.missao_cargo ? (
              <Text style={s.heroMission}>
                <Text style={s.heroMissionLead}>Missão: </Text>
                {output.missao_cargo}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {responsabilidades.length > 0 ? (
        <>
          <Text style={s.sectionLabel}>Responsabilidades</Text>
          {responsabilidades.map((r, i) => (
            <View key={i} style={s.respRow} wrap={false}>
              <Text style={s.respArrow}>▸</Text>
              <Text style={s.respText}>{r}</Text>
            </View>
          ))}
        </>
      ) : null}

      {output.perfil_ideal ? (
        <View style={s.perfilCard} wrap={false}>
          <Text style={s.perfilLabel}>Perfil ideal</Text>
          <Text style={s.perfilText}>{output.perfil_ideal}</Text>
        </View>
      ) : null}

      {output.urgencia_estrategica ? (
        <View style={s.urgCard} wrap={false}>
          <View style={s.urgAccent} />
          <View style={s.urgInner}>
            <Text style={s.urgLabel}>⚠ Urgência estratégica</Text>
            <Text style={s.urgText}>{output.urgencia_estrategica}</Text>
          </View>
        </View>
      ) : null}

      {output.narrative ? (
        <View style={s.narrCard} wrap={false}>
          <View style={s.narrAccent} />
          <View style={s.narrInner}>
            <Paragraphs text={output.narrative} style={s.narrText} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
