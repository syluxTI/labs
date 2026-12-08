// Pixel-faithful port of ReguaPosVendaActivity.tsx output. Each post-sale
// step renders as a numbered card with a red accent stripe; header pairs
// the moment (e.g. "D+7") with the channel chip (WhatsApp / E-mail /
// Ligação / Presencial / SMS), then the action sentence and the message
// example in a nested surface block. Two parallel lists (KPIs in emerald,
// Riscos in amber) close the section.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import type { ReguaPosVendaOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const CANAL_LABEL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  ligacao: 'Ligação',
  presencial: 'Presencial',
  sms: 'SMS',
};

const CANAL_GLYPH: Record<string, string> = {
  whatsapp: '',
  email: '',
  ligacao: '☎',
  presencial: '',
  sms: '',
};

const s = StyleSheet.create({
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 6,
    marginBottom: 6,
  },
  step: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  stepAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  stepInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 5,
  },
  stepBadge: {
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
  stepMomento: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
  },
  stepCanal: {
    fontSize: 8.5,
    color: C.mid,
    fontWeight: 700,
  },
  stepAcao: {
    fontSize: 9.5,
    color: C.ink,
    fontWeight: 700,
    lineHeight: 1.45,
    marginBottom: 5,
  },
  stepMessageBox: {
    backgroundColor: C.surfaceMid,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  stepMessageLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 3,
  },
  stepMessageText: {
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.5,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  panelCol: {
    flex: 1,
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  panelLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 5,
  },
  panelLabelEmerald: { color: C.emerald },
  panelLabelAmber: { color: C.amber },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  bulletGlyph: {
    width: 10,
    fontSize: 9.5,
    fontWeight: 700,
  },
  bulletGlyphEmerald: { color: C.emerald },
  bulletGlyphAmber: { color: C.amber },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
});

export function ReguaPosVendaRenderer({
  output,
}: {
  output: ReguaPosVendaOutput;
}) {
  if (!output) return null;
  const passos = output.passos ?? [];
  const kpis = output.kpis ?? [];
  const riscos = output.riscos ?? [];

  return (
    <View>
      {passos.length > 0 ? (
        <>
          <Text style={s.sectionLabel}>Régua refinada</Text>
          {passos.map((step, i) => (
            <View key={i} style={s.step} wrap={false}>
              <View style={s.stepAccent} />
              <View style={s.stepInner}>
                <View style={s.stepHeader}>
                  <Text style={s.stepBadge}>{i + 1}</Text>
                  <Text style={s.stepMomento}>{step?.momento ?? ''}</Text>
                  {step?.canal ? (
                    <Text style={s.stepCanal}>
                      {CANAL_GLYPH[step.canal] ?? '•'}{' '}
                      {CANAL_LABEL[step.canal] ?? step.canal}
                    </Text>
                  ) : null}
                </View>
                {step?.acao ? (
                  <Text style={s.stepAcao}>{step.acao}</Text>
                ) : null}
                {step?.mensagem_exemplo ? (
                  <View style={s.stepMessageBox}>
                    <Text style={s.stepMessageLabel}>
                      Mensagem-exemplo
                    </Text>
                    <Text style={s.stepMessageText}>
                      {step.mensagem_exemplo}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </>
      ) : null}

      {(kpis.length > 0 || riscos.length > 0) ? (
        <View style={s.twoCol} wrap={false}>
          <View style={s.panelCol}>
            <Text style={[s.panelLabel, s.panelLabelEmerald]}>
              ✓ KPIs para acompanhar
            </Text>
            {kpis.map((k, i) => (
              <View key={i} style={s.bulletRow} wrap={false}>
                <Text style={[s.bulletGlyph, s.bulletGlyphEmerald]}>✓</Text>
                <Text style={s.bulletText}>{k}</Text>
              </View>
            ))}
          </View>
          <View style={s.panelCol}>
            <Text style={[s.panelLabel, s.panelLabelAmber]}>
              ⚠ Riscos
            </Text>
            {riscos.map((r, i) => (
              <View key={i} style={s.bulletRow} wrap={false}>
                <Text style={[s.bulletGlyph, s.bulletGlyphAmber]}>⚠</Text>
                <Text style={s.bulletText}>{r}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
