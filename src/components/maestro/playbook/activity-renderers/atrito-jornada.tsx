// Pixel-faithful port of AtritoJornadaActivity.tsx output. Renders the
// "Gargalo principal" hero card (rose-tinted with a thick left bar), then
// the friction map list — each item with a colored severity bar (rose for
// alta, amber for media, emerald for baixa), etapa/severidade eyebrows,
// causa & ação. Closes with the Maestro narrative.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  AtritoJornadaOutput,
  JornadaEtapa,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const ETAPA_LABEL: Record<JornadaEtapa, string> = {
  atracao: 'Atração',
  consideracao: 'Consideração',
  decisao: 'Decisão',
  primeira_venda: '1ª venda',
  pos_venda: 'Pós-venda',
};

const SEV_COLOR: Record<'alta' | 'media' | 'baixa', string> = {
  alta: C.destructive,
  media: C.amber,
  baixa: C.emerald,
};

const SEV_GLYPH: Record<'alta' | 'media' | 'baixa', string> = {
  alta: '⚠',
  media: '!',
  baixa: '',
};

const s = StyleSheet.create({
  gargaloCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.destructive,
    marginBottom: 12,
  },
  gargaloAccent: {
    width: 4,
    backgroundColor: C.destructive,
  },
  gargaloInner: {
    flex: 1,
    padding: 12,
  },
  gargaloEyebrow: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.destructive,
    marginBottom: 4,
  },
  gargaloTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: C.ink,
  },
  gargaloEtapa: {
    fontSize: 9,
    color: C.mid,
    marginTop: 2,
    marginBottom: 6,
  },
  gargaloLine: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
    marginTop: 2,
  },
  gargaloLead: {
    fontWeight: 700,
    color: C.ink,
  },
  sectionLabel: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginTop: 6,
    marginBottom: 6,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  cardAccent: {
    width: 3,
  },
  cardInner: {
    flex: 1,
    padding: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  metaEtapa: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
  },
  metaSev: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  cardTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 3,
  },
  cardLine: {
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.45,
    marginTop: 1,
  },
  cardLead: {
    fontWeight: 700,
  },
  narrativeCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginTop: 6,
  },
  narrativeAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  narrativeInner: {
    flex: 1,
    padding: 12,
  },
  narrativeText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
});


export function AtritoJornadaRenderer({
  output,
}: {
  output: AtritoJornadaOutput;
}) {
  if (!output) return null;
  const mapa = output.mapa ?? [];
  const gp = output.gargalo_principal;

  return (
    <View>
      {gp ? (
        <View style={s.gargaloCard} wrap={false}>
          <View style={s.gargaloAccent} />
          <View style={s.gargaloInner}>
            <Text style={s.gargaloEyebrow}>Gargalo principal</Text>
            <Text style={s.gargaloTitle}>{gp.titulo ?? ''}</Text>
            {gp.etapa ? (
              <Text style={s.gargaloEtapa}>{ETAPA_LABEL[gp.etapa] ?? gp.etapa}</Text>
            ) : null}
            {gp.causa_provavel ? (
              <Text style={s.gargaloLine}>
                <Text style={s.gargaloLead}>Causa: </Text>
                {gp.causa_provavel}
              </Text>
            ) : null}
            {gp.acao_recomendada ? (
              <Text style={s.gargaloLine}>
                <Text style={s.gargaloLead}>Ação: </Text>
                {gp.acao_recomendada}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {mapa.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Mapa de atritos</Text>
          {mapa.map((m, i) => {
            const sevColor = SEV_COLOR[m.severidade] ?? C.mid;
            const sevGlyph = SEV_GLYPH[m.severidade] ?? '•';
            return (
              <View key={i} style={s.card} wrap={false}>
                <View style={[s.cardAccent, { backgroundColor: sevColor }]} />
                <View style={s.cardInner}>
                  <View style={s.metaRow}>
                    <Text style={[s.metaSev, { color: sevColor }]}>{sevGlyph}</Text>
                    <Text style={s.metaEtapa}>
                      {ETAPA_LABEL[m.etapa] ?? m.etapa}
                    </Text>
                    <Text style={[s.metaSev, { color: sevColor }]}>
                      {m.severidade}
                    </Text>
                  </View>
                  <Text style={s.cardTitle}>{m.titulo ?? ''}</Text>
                  {m.causa_provavel ? (
                    <Text style={s.cardLine}>
                      <Text style={s.cardLead}>Causa: </Text>
                      {m.causa_provavel}
                    </Text>
                  ) : null}
                  {m.acao_recomendada ? (
                    <Text style={s.cardLine}>
                      <Text style={s.cardLead}>Ação: </Text>
                      {m.acao_recomendada}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {output.narrative ? (
        <View wrap={false}>
          <Text style={s.sectionLabel}>Leitura do Maestro</Text>
          <View style={s.narrativeCard}>
            <View style={s.narrativeAccent} />
            <View style={s.narrativeInner}>
              <Paragraphs text={output.narrative} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
