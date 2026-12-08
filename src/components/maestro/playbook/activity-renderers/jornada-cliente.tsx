// Pixel-faithful port of JornadaClienteActivity.tsx output. Renders:
//   1. A hero block with overall_average + weakest_stage callout
//   2. "Média por etapa" bars (one row per stage with verdict pill +
//      progress bar tinted by status — crítico=red, atenção=amber,
//      saudável=emerald)
//   3. The "Leitura do Maestro" narrative paragraph block
//   4. Numbered "Recomendações prioritárias" list
//
// All sections are vertically stacked so they wrap cleanly across
// multiple PDF pages.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  JornadaOutput,
  JornadaStage,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const STAGE_LABEL: Record<JornadaStage, string> = {
  descoberta: 'Descoberta',
  primeiro_contato: 'Primeiro contato',
  durante_compra: 'Durante a compra',
  entrega: 'Entrega',
  pos_venda: 'Pós-venda',
};

type Verdict = 'critico' | 'atencao' | 'saudavel';

const VERDICT_STYLE: Record<Verdict, { label: string; color: string }> = {
  critico:  { label: 'Crítico',  color: C.red },
  atencao:  { label: 'Atenção',  color: C.amber },
  saudavel: { label: 'Saudável', color: C.emerald },
};

const s = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  heroBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3,
    borderColor: C.red,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  heroValue: {
    fontSize: 22,
    fontWeight: 700,
    color: C.red,
    lineHeight: 1,
  },
  heroDenom: {
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    opacity: 0.7,
    marginTop: 4,
  },
  heroCol: {
    flex: 1,
  },
  heroLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 3,
  },
  heroNote: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  heroNoteEmphasis: {
    fontWeight: 700,
  },
  block: {
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  stageRow: {
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  stageHead: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  stageName: {
    flex: 1,
    fontSize: 10,
    fontWeight: 600,
    color: C.ink,
  },
  stageVerdict: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginRight: 8,
  },
  stageScore: {
    fontSize: 10,
    fontWeight: 700,
    color: C.ink,
    width: 30,
    textAlign: 'right',
  },
  barTrack: {
    height: 3,
    backgroundColor: C.line,
    borderRadius: 1.5,
  },
  barFill: {
    height: 3,
    borderRadius: 1.5,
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
  recRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: C.surface,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  recBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.red,
    color: C.white,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 3,
    marginRight: 8,
  },
  recText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
});


export function JornadaClienteRenderer({ output }: { output: JornadaOutput }) {
  if (!output) return null;
  const stages = output.stage_results ?? [];
  const recs = output.recommendations ?? [];
  const stageLabel = (k: JornadaStage) => STAGE_LABEL[k] ?? k;

  return (
    <View>
      {typeof output.overall_average === 'number' ? (
        <View style={s.hero} wrap={false}>
          <View style={s.heroBadge}>
            <Text style={s.heroValue}>{output.overall_average.toFixed(1)}</Text>
            <Text style={s.heroDenom}>de 5</Text>
          </View>
          <View style={s.heroCol}>
            <Text style={s.heroLabel}>Resumo geral da jornada</Text>
            {output.weakest_stage ? (
              <Text style={s.heroNote}>
                Etapa mais fraca:{' '}
                <Text style={s.heroNoteEmphasis}>{stageLabel(output.weakest_stage)}</Text>
                {' '}— comece por ela.
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {stages.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>Média por etapa</Text>
          {stages.map((sr, i) => {
            const verdict = (sr?.verdict as Verdict) ?? 'critico';
            const style = VERDICT_STYLE[verdict] ?? VERDICT_STYLE.critico;
            const avg = typeof sr?.average === 'number' ? sr.average : 0;
            const pct = Math.max(0, Math.min(100, ((avg - 1) / 4) * 100));
            return (
              <View key={i} style={s.stageRow} wrap={false}>
                <View style={s.stageHead}>
                  <Text style={s.stageName}>{stageLabel(sr?.stage)}</Text>
                  <Text style={[s.stageVerdict, { color: style.color }]}>
                    {style.label}
                  </Text>
                  <Text style={s.stageScore}>{avg.toFixed(1)}</Text>
                </View>
                <View style={s.barTrack}>
                  <View
                    style={[s.barFill, { width: `${pct}%`, backgroundColor: style.color }]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {output.narrative ? (
        <View style={s.block} wrap={false}>
          <Text style={s.sectionLabel}>Leitura do Maestro</Text>
          <View style={s.narrativeCard}>
            <View style={s.narrativeAccent} />
            <View style={s.narrativeInner}>
              <Paragraphs text={output.narrative} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}

      {recs.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>Recomendações prioritárias</Text>
          {recs.map((r, i) => (
            <View key={i} style={s.recRow} wrap={false}>
              <Text style={s.recBadge}>{i + 1}</Text>
              <Text style={s.recText}>{r}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
