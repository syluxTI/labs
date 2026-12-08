// Pixel-faithful port of IscaDigitalActivity.tsx output. Renders the
// "Título da isca" hero, the numbered structure list, intro and conclusion
// blocks, then the 3 nutrition emails as cards (red eyebrow "Email N",
// subject + preview + body, then the CTA in red as "▸ <cta>").

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { IscaDigitalOutput } from '@/integrations/supabase/maestro-types';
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
  tituloCard: {
    backgroundColor: C.surface,
    padding: 14,
    marginBottom: 10,
  },
  tituloEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  tituloText: {
    fontSize: 14,
    fontWeight: 700,
    color: C.ink,
    lineHeight: 1.35,
  },
  numberedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 3,
    paddingLeft: 4,
  },
  numberedNum: {
    width: 14,
    fontSize: 9.5,
    fontWeight: 700,
    color: C.red,
  },
  numberedText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  textBlockCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  textBlockAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  textBlockInner: {
    flex: 1,
    padding: 12,
  },
  textBlockText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  emailCard: {
    backgroundColor: C.surface,
    padding: 12,
    marginBottom: 6,
  },
  emailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  emailEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
  },
  emailSubject: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 2,
  },
  emailPreview: {
    fontSize: 9,
    color: C.mid,
    marginBottom: 6,
  },
  emailBodyCard: {
    backgroundColor: C.pageBg,
    borderWidth: 1,
    borderColor: C.line,
    padding: 8,
  },
  emailBodyText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  emailCta: {
    fontSize: 10,
    fontWeight: 700,
    color: C.red,
    marginTop: 6,
  },
});


export function IscaDigitalRenderer({ output }: { output: IscaDigitalOutput }) {
  if (!output) return null;
  const estrutura = output.estrutura ?? [];
  const emails = output.emails ?? [];

  return (
    <View>
      {output.titulo ? (
        <View style={s.tituloCard} wrap={false}>
          <Text style={s.tituloEyebrow}>Título da isca</Text>
          <Text style={s.tituloText}>{output.titulo}</Text>
        </View>
      ) : null}

      {estrutura.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>
            Estrutura ({estrutura.length} tópicos)
          </Text>
          {estrutura.map((t, i) => (
            <View key={i} style={s.numberedRow} wrap={false}>
              <Text style={s.numberedNum}>{i + 1}.</Text>
              <Text style={s.numberedText}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {output.introducao ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Introdução</Text>
          <View style={s.textBlockCard}>
            <View style={s.textBlockAccent} />
            <View style={s.textBlockInner}>
              <Paragraphs text={output.introducao} style={s.textBlockText} />
            </View>
          </View>
        </View>
      ) : null}

      {output.conclusao_cta ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Conclusão + CTA</Text>
          <View style={s.textBlockCard}>
            <View style={s.textBlockAccent} />
            <View style={s.textBlockInner}>
              <Paragraphs text={output.conclusao_cta} style={s.textBlockText} />
            </View>
          </View>
        </View>
      ) : null}

      {emails.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>
            Trilha de nutrição — 3 primeiros emails
          </Text>
          {emails.map((e, i) => (
            <View key={i} style={s.emailCard} wrap={false}>
              <View style={s.emailHeader}>
                <Text style={s.emailEyebrow}>✉ Email {e?.numero ?? i + 1}</Text>
              </View>
              {e?.subject ? <Text style={s.emailSubject}>{e.subject}</Text> : null}
              {e?.preview ? <Text style={s.emailPreview}>{e.preview}</Text> : null}
              {e?.body ? (
                <View style={s.emailBodyCard}>
                  <Paragraphs text={e.body} style={s.emailBodyText} />
                </View>
              ) : null}
              {e?.cta ? <Text style={s.emailCta}>▸ {e.cta}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
