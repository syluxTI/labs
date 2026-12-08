// Pixel-faithful port of CanaisMidiaActivity.tsx output. Renders the
// "Estratégia sugerida" narrative card, the recommended channels with a
// priority pill (alta=red, media=amber, baixa=mid), the budget allocation
// rows, the quick-wins numbered list, and the "Erros a evitar" list with
// amber warning glyphs.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  CanaisMidiaOutput,
  CanalPrioridade,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const PRIORITY_COLOR: Record<CanalPrioridade, string> = {
  alta: C.red,
  media: C.amber,
  baixa: C.mid,
};

const PRIORITY_LABEL: Record<CanalPrioridade, string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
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
  narrativeCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 10,
  },
  narrativeAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  narrativeInner: {
    flex: 1,
    padding: 12,
  },
  narrativeEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  narrativeText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  channelCard: {
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  channelBar: {
    height: 2,
    width: '100%',
  },
  channelInner: {
    padding: 10,
  },
  channelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  channelName: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
  },
  channelPill: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.white,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 3,
  },
  channelJust: {
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.45,
  },
  alocCard: {
    backgroundColor: C.surface,
    padding: 10,
    marginBottom: 6,
  },
  alocRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  alocCanal: {
    fontSize: 10,
    fontWeight: 700,
    color: C.ink,
  },
  alocValue: {
    fontSize: 9.5,
    color: C.ink,
  },
  alocBarTrack: {
    height: 4,
    backgroundColor: C.line,
    marginBottom: 6,
  },
  alocBarFill: {
    height: 4,
    backgroundColor: C.red,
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
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  warnGlyph: {
    width: 12,
    fontSize: 10,
    color: C.amber,
    fontWeight: 700,
    paddingTop: 1,
  },
});


function brl(n: number | undefined | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

export function CanaisMidiaRenderer({ output }: { output: CanaisMidiaOutput }) {
  if (!output) return null;
  const recs = output.canais_recomendados ?? [];
  const aloc = output.alocacao_orcamento ?? [];
  const quickWins = output.quick_wins ?? [];
  const erros = output.erros_evitar ?? [];

  return (
    <View>
      {output.narrative ? (
        <View style={s.narrativeCard} wrap={false}>
          <View style={s.narrativeAccent} />
          <View style={s.narrativeInner}>
            <Text style={s.narrativeEyebrow}>Estratégia sugerida</Text>
            <Paragraphs text={output.narrative} style={s.narrativeText} />
          </View>
        </View>
      ) : null}

      {recs.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Canais recomendados</Text>
          {recs.map((c, i) => {
            const color = PRIORITY_COLOR[c?.prioridade] ?? C.mid;
            return (
              <View key={i} style={s.channelCard} wrap={false}>
                <View style={[s.channelBar, { backgroundColor: color }]} />
                <View style={s.channelInner}>
                  <View style={s.channelHeader}>
                    <Text style={s.channelName}>{c?.canal ?? ''}</Text>
                    <Text style={[s.channelPill, { backgroundColor: color }]}>
                      {PRIORITY_LABEL[c?.prioridade] ?? c?.prioridade ?? ''}
                    </Text>
                  </View>
                  {c?.justificativa ? (
                    <Text style={s.channelJust}>{c.justificativa}</Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {aloc.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Alocação do orçamento</Text>
          <View style={s.alocCard} wrap={false}>
            {aloc.map((a, i) => {
              const pct =
                typeof a?.percentual === 'number' ? Math.min(100, a.percentual) : 0;
              return (
                <View key={i}>
                  <View style={s.alocRow}>
                    <Text style={s.alocCanal}>{a?.canal ?? ''}</Text>
                    <Text style={s.alocValue}>
                      {typeof a?.percentual === 'number' ? `${a.percentual}% · ` : ''}
                      {brl(a?.valor_sugerido)}
                    </Text>
                  </View>
                  <View style={s.alocBarTrack}>
                    <View style={[s.alocBarFill, { width: `${pct}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {quickWins.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>▸ Quick wins (próximos 7 dias)</Text>
          {quickWins.map((q, i) => (
            <View key={i} style={s.bulletRow} wrap={false}>
              <Text style={s.bulletBadge}>{i + 1}</Text>
              <Text style={s.bulletText}>{q}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {erros.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>⚠ Erros a evitar</Text>
          {erros.map((e, i) => (
            <View key={i} style={s.bulletRow} wrap={false}>
              <Text style={s.warnGlyph}>!</Text>
              <Text style={s.bulletText}>{e}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
