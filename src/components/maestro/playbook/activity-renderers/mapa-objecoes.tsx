// Pixel-faithful port of MapaObjecoesActivity.tsx output. Each objection
// renders as a card with a red accent stripe, an eyebrow ("OBJEÇÃO N"), the
// objection itself in destructive red with quotes, an interpretation block,
// the best-response block (emerald-tinted label), and (if any) a list of
// breaker questions. A "Padrão geral" card closes the section.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { MapaObjecoesOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  accent: {
    width: 3,
    backgroundColor: C.red,
  },
  inner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  eyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  objecao: {
    fontSize: 12,
    fontWeight: 600,
    color: C.destructive,
    marginBottom: 10,
    lineHeight: 1.35,
  },
  fieldBlock: {
    marginTop: 6,
  },
  fieldLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  fieldLabelMuted: { color: C.mid },
  fieldLabelEmerald: { color: C.emerald },
  fieldText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  bulletArrow: {
    width: 10,
    fontSize: 9.5,
    color: C.red,
    fontWeight: 700,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  padraoCard: {
    backgroundColor: C.surface,
    borderLeftWidth: 3,
    borderLeftColor: C.red,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 4,
  },
  padraoLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 6,
  },
  padraoText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function MapaObjecoesRenderer({ output }: { output: MapaObjecoesOutput }) {
  if (!output) return null;
  const objecoes = output.objecoes_mapeadas ?? [];

  return (
    <View>
      {objecoes.map((om, i) => (
        <View key={i} style={s.card} wrap={false}>
          <View style={s.accent} />
          <View style={s.inner}>
            <Text style={s.eyebrow}>Objeção {i + 1}</Text>
            <Text style={s.objecao}>“{om?.objecao ?? ''}”</Text>

            {om?.o_que_cliente_quer_dizer ? (
              <View style={s.fieldBlock}>
                <Text style={[s.fieldLabel, s.fieldLabelMuted]}>
                  O que ele realmente quer dizer
                </Text>
                <Text style={s.fieldText}>{om.o_que_cliente_quer_dizer}</Text>
              </View>
            ) : null}

            {om?.melhor_resposta ? (
              <View style={s.fieldBlock}>
                <Text style={[s.fieldLabel, s.fieldLabelEmerald]}>
                  Melhor resposta
                </Text>
                <Text style={s.fieldText}>{om.melhor_resposta}</Text>
              </View>
            ) : null}

            {om?.perguntas_quebra && om.perguntas_quebra.length > 0 ? (
              <View style={s.fieldBlock}>
                <Text style={[s.fieldLabel, s.fieldLabelMuted]}>
                  ? Perguntas de quebra
                </Text>
                {om.perguntas_quebra.map((pq, j) => (
                  <View key={j} style={s.bulletRow} wrap={false}>
                    <Text style={s.bulletArrow}>▸</Text>
                    <Text style={s.bulletText}>{pq}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      ))}

      {output.padrao_geral ? (
        <View style={s.padraoCard} wrap={false}>
          <Text style={s.padraoLabel}>Padrão geral</Text>
          <Paragraphs text={output.padrao_geral} style={s.padraoText} />
        </View>
      ) : null}
    </View>
  );
}
