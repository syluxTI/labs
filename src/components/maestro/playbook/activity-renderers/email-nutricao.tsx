// Pixel-faithful port of EmailNutricaoActivity.tsx output. Renders the
// "Timing recomendado" pill row, then 5 email cards (red number badge +
// horário in eyebrow + assunto + preview + body markdown + CTA pill +
// objetivo). Closes with the banner image-prompt block and a métricas list.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { EmailNutricaoOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const s = StyleSheet.create({
  sectionLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 6,
    marginBottom: 6,
  },
  timingCard: {
    backgroundColor: C.surface,
    padding: 10,
    marginBottom: 10,
  },
  timingEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 6,
  },
  timingPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  timingPill: {
    fontSize: 8.5,
    fontWeight: 700,
    color: C.red,
    backgroundColor: C.surfaceMid,
    borderWidth: 1,
    borderColor: C.red,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  emailCard: {
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  emailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  emailBadge: {
    width: 18,
    height: 18,
    borderRadius: 4,
    backgroundColor: C.red,
    color: C.white,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 3,
  },
  emailHorario: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
  },
  emailBody: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  fieldLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 2,
    marginTop: 4,
  },
  fieldAssunto: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
  },
  fieldPreview: {
    fontSize: 9.5,
    color: C.mid,
  },
  bodyBlock: {
    backgroundColor: C.pageBg,
    borderWidth: 1,
    borderColor: C.line,
    padding: 8,
    marginTop: 3,
  },
  bodyText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  emailFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  ctaPill: {
    fontSize: 9,
    fontWeight: 700,
    color: C.red,
    backgroundColor: C.surfaceMid,
    borderWidth: 1,
    borderColor: C.red,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  objetivo: {
    fontSize: 9,
    color: C.mid,
  },
  promptCard: {
    backgroundColor: C.surface,
    padding: 12,
    marginBottom: 6,
  },
  promptText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  metricsCard: {
    backgroundColor: C.surface,
    padding: 12,
    marginTop: 6,
  },
  metricsLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 6,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 3,
  },
  metricGlyph: {
    width: 8,
    fontSize: 9,
    color: C.red,
    fontWeight: 700,
    paddingTop: 1,
  },
  metricText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
});


export function EmailNutricaoRenderer({
  output,
}: {
  output: EmailNutricaoOutput;
}) {
  if (!output) return null;
  const emails = output.emails ?? [];
  const timing = output.timing_recomendado ?? [];
  const metrics = output.metricas_acompanhar ?? [];

  return (
    <View>
      {timing.length > 0 ? (
        <View style={s.timingCard} wrap={false}>
          <Text style={s.timingEyebrow}>◷ Timing recomendado</Text>
          <View style={s.timingPills}>
            {timing.map((t, i) => (
              <Text key={i} style={s.timingPill}>
                Email {i + 1} · {t}
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      {emails.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>5 emails prontos</Text>
          {emails.map((em, i) => (
            <View key={i} style={s.emailCard} wrap={false}>
              <View style={s.emailHeader}>
                <Text style={s.emailBadge}>{em?.numero ?? i + 1}</Text>
                <Text style={s.emailHorario}>
                  {em?.horario_envio_sugerido ?? ''}
                </Text>
              </View>
              <View style={s.emailBody}>
                {em?.assunto ? (
                  <View>
                    <Text style={s.fieldLabel}>Assunto</Text>
                    <Text style={s.fieldAssunto}>{em.assunto}</Text>
                  </View>
                ) : null}
                {em?.preview ? (
                  <View>
                    <Text style={s.fieldLabel}>Preview</Text>
                    <Text style={s.fieldPreview}>{em.preview}</Text>
                  </View>
                ) : null}
                {em?.corpo_markdown ? (
                  <View>
                    <Text style={s.fieldLabel}>Corpo</Text>
                    <View style={s.bodyBlock}>
                      <Paragraphs
                        text={em.corpo_markdown}
                        style={s.bodyText}
                      />
                    </View>
                  </View>
                ) : null}
                {(em?.cta || em?.objetivo_do_email) ? (
                  <View style={s.emailFooter}>
                    {em?.cta ? (
                      <Text style={s.ctaPill}>CTA: {em.cta}</Text>
                    ) : null}
                    {em?.objetivo_do_email ? (
                      <Text style={s.objetivo}>{em.objetivo_do_email}</Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {output.banner_prompt ? (
        <View>
          <Text style={s.sectionLabel}>
            Prompt de banner (1200×600)
          </Text>
          <View style={s.promptCard} wrap={false}>
            <Paragraphs text={output.banner_prompt} style={s.promptText} />
          </View>
        </View>
      ) : null}

      {metrics.length > 0 ? (
        <View style={s.metricsCard} wrap={false}>
          <Text style={s.metricsLabel}>Métricas a acompanhar</Text>
          {metrics.map((m, i) => (
            <View key={i} style={s.metricRow} wrap={false}>
              <Text style={s.metricGlyph}>•</Text>
              <Text style={s.metricText}>{m}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
