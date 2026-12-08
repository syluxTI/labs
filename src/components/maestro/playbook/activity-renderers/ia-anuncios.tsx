// Pixel-faithful port of IaAnunciosActivity.tsx output. Renders the
// segmentation bullets, three copy variations as cards (each with an angle
// pill: dor=red, desejo=emerald, contraste=amber), the image prompt block,
// the A/B tests numbered list, and the KPIs + suggested daily budget pair.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  IaAnunciosOutput,
  AnuncioAngulo,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const ANGULO_COLOR: Record<AnuncioAngulo, string> = {
  dor: C.red,
  desejo: C.emerald,
  contraste: C.amber,
};

const ANGULO_LABEL: Record<AnuncioAngulo, string> = {
  dor: 'Dor',
  desejo: 'Desejo',
  contraste: 'Contraste',
};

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
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: C.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 3,
  },
  bulletDot: {
    width: 8,
    fontSize: 9.5,
    color: C.red,
    fontWeight: 700,
    paddingTop: 1,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  bulletBadge: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: C.red,
    color: C.white,
    textAlign: 'center',
    fontSize: 8,
    fontWeight: 700,
    paddingTop: 2,
  },
  copyCard: {
    backgroundColor: C.surface,
    padding: 12,
    marginBottom: 6,
  },
  copyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  copyAngulo: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.white,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 3,
  },
  copyTitulo: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 4,
  },
  copyCorpo: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
    marginBottom: 6,
  },
  copyCtaLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: C.line,
    marginBottom: 2,
  },
  copyCta: {
    fontSize: 10,
    fontWeight: 700,
    color: C.red,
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
  pairRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  pairCard: {
    flex: 1,
    backgroundColor: C.surface,
    padding: 12,
  },
  pairCardPrimary: {
    flex: 1,
    backgroundColor: C.surface,
    padding: 12,
    borderWidth: 1,
    borderColor: C.red,
  },
  pairLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 6,
  },
  pairLabelPrimary: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 6,
  },
  kpiLine: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
    marginBottom: 2,
  },
  budgetText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function IaAnunciosRenderer({ output }: { output: IaAnunciosOutput }) {
  if (!output) return null;
  const seg = output.segmentacao_sugerida ?? [];
  const copies = output.copy_anuncios ?? [];
  const tests = output.testes_ab ?? [];
  const kpis = output.kpis_monitorar ?? [];

  return (
    <View>
      {seg.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Segmentação sugerida</Text>
          {seg.map((it, i) => (
            <View key={i} style={s.bulletRow} wrap={false}>
              <Text style={s.bulletDot}>•</Text>
              <Text style={s.bulletText}>{it}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {copies.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>3 variações de copy</Text>
          {copies.map((c, i) => {
            const color = ANGULO_COLOR[c?.angulo] ?? C.mid;
            return (
              <View key={i} style={s.copyCard} wrap={false}>
                <View style={s.copyHeader}>
                  <Text style={[s.copyAngulo, { backgroundColor: color }]}>
                    {ANGULO_LABEL[c?.angulo] ?? c?.angulo ?? ''}
                  </Text>
                </View>
                <Text style={s.copyTitulo}>{c?.titulo ?? ''}</Text>
                <Text style={s.copyCorpo}>{c?.corpo ?? ''}</Text>
                {c?.cta ? (
                  <View>
                    <Text style={s.copyCtaLabel}>CTA</Text>
                    <Text style={s.copyCta}>{c.cta}</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {output.image_prompt ? (
        <View>
          <Text style={s.sectionLabel}>
            Prompt de imagem (Midjourney / DALL-E / Firefly)
          </Text>
          <View style={s.promptCard} wrap={false}>
            <Paragraphs text={output.image_prompt} style={s.promptText} />
          </View>
        </View>
      ) : null}

      {tests.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Testes A/B sugeridos</Text>
          {tests.map((t, i) => (
            <View key={i} style={s.bulletRow} wrap={false}>
              <Text style={s.bulletBadge}>{i + 1}</Text>
              <Text style={s.bulletText}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {(kpis.length > 0 || output.orcamento_diario_sugerido) ? (
        <View style={s.pairRow} wrap={false}>
          {kpis.length > 0 ? (
            <View style={s.pairCard}>
              <Text style={s.pairLabel}>KPIs a monitorar</Text>
              {kpis.map((k, i) => (
                <Text key={i} style={s.kpiLine}>
                  • {k}
                </Text>
              ))}
            </View>
          ) : null}
          {output.orcamento_diario_sugerido ? (
            <View style={s.pairCardPrimary}>
              <Text style={s.pairLabelPrimary}>Orçamento diário sugerido</Text>
              <Text style={s.budgetText}>{output.orcamento_diario_sugerido}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
