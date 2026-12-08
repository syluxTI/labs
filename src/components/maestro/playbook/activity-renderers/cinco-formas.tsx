// Pixel-faithful port of FiveFormsActivity.tsx output. Each rating renders
// as a card with a colored dot, the forma label, a strength badge, a thin
// progress bar reflecting the strength width (fraco 25%, medio 60%,
// forte 95%), and the AI's justification text. A "preço is forte" alert
// prepends the section. The "Onde investir" narrative closes the block.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  CincoFormasOutput,
  DiferenciacaoForma,
  DiferenciacaoStrength,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const FORMA_LABEL: Record<DiferenciacaoForma, string> = {
  produto: 'Produto',
  servico: 'Serviço',
  experiencia: 'Experiência',
  marca: 'Marca',
  preco: 'Preço',
};

const STRENGTH_LABEL: Record<DiferenciacaoStrength, string> = {
  fraco: 'Fraco',
  medio: 'Médio',
  forte: 'Forte',
};

const STRENGTH_COLOR: Record<DiferenciacaoStrength, string> = {
  fraco: C.destructive,
  medio: C.amber,
  forte: C.emerald,
};

// Mirror Tailwind w-[25%] / w-[60%] / w-[95%] from the live component.
const STRENGTH_PCT: Record<DiferenciacaoStrength, number> = {
  fraco: 25,
  medio: 60,
  forte: 95,
};

const s = StyleSheet.create({
  alertCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  alertAccent: {
    width: 3,
    backgroundColor: C.destructive,
  },
  alertInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  alertText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  alertLead: {
    color: C.destructive,
    fontWeight: 700,
  },
  sectionEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 6,
    marginTop: 4,
  },
  ratingCard: {
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  ratingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  ratingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  ratingTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    color: C.ink,
  },
  badge: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  barTrack: {
    height: 3,
    backgroundColor: C.line,
    borderRadius: 2,
    marginBottom: 6,
    overflow: 'hidden',
  },
  barFill: {
    height: 3,
    borderRadius: 2,
  },
  justification: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  narrativeBlock: {
    marginTop: 6,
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
});


export function CincoFormasRenderer({ output }: { output: CincoFormasOutput }) {
  if (!output) return null;
  const ratings = output.ratings ?? [];
  const narrative = output.narrative?.trim();
  const precoIsForte = ratings.some((r) => r?.forma === 'preco' && r?.strength === 'forte');

  return (
    <View>
      {precoIsForte ? (
        <View style={s.alertCard} wrap={false}>
          <View style={s.alertAccent} />
          <View style={s.alertInner}>
            <Text style={s.alertText}>
              <Text style={s.alertLead}>⚠ Alerta: </Text>
              Preço aparece como seu diferencial forte — é a forma mais arriscada de se diferenciar,
              qualquer concorrente pode copiar amanhã. Priorize fortalecer Experiência ou Marca.
            </Text>
          </View>
        </View>
      ) : null}

      {ratings.length > 0 ? (
        <>
          <Text style={s.sectionEyebrow}>Avaliação por forma</Text>
          {ratings.map((r, i) => {
            const color = r?.strength ? STRENGTH_COLOR[r.strength] : C.mid;
            const pct = r?.strength ? STRENGTH_PCT[r.strength] : 0;
            const label = r?.strength ? STRENGTH_LABEL[r.strength] : '—';
            const formaLabel = r?.forma ? (FORMA_LABEL[r.forma] ?? r.forma) : '';
            return (
              <View key={i} style={s.ratingCard} wrap={false}>
                <View style={s.ratingHeader}>
                  <View style={s.ratingLeft}>
                    <View style={[s.dot, { backgroundColor: color }]} />
                    <Text style={s.ratingTitle}>{formaLabel}</Text>
                  </View>
                  <Text
                    style={[
                      s.badge,
                      { color, borderColor: color, backgroundColor: C.surfaceMid },
                    ]}
                  >
                    {label}
                  </Text>
                </View>
                <View style={s.barTrack}>
                  <View
                    style={[s.barFill, { backgroundColor: color, width: `${pct}%` }]}
                  />
                </View>
                {r?.justification ? (
                  <Text style={s.justification}>{r.justification}</Text>
                ) : null}
              </View>
            );
          })}
        </>
      ) : null}

      {narrative ? (
        <View style={s.narrativeBlock} wrap={false}>
          <Text style={s.sectionEyebrow}>Onde investir</Text>
          <View style={s.narrativeCard}>
            <View style={s.narrativeAccent} />
            <View style={s.narrativeInner}>
              <Paragraphs text={narrative} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
