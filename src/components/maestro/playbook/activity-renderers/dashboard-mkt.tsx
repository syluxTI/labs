// Pixel-faithful port of DashboardMktActivity.tsx output. Renders, in
// order: alerta crítico (red border hero, only if present); a 3-tile hero
// strip (CPL atual / Saúde da conversão / Gargalo confirmado); the
// diagnóstico paragraph; "Ajustes para os próximos 7 dias" cards with a
// red number badge, esforço pill (baixo=emerald, medio=amber, alto=red),
// impacto and quem; and KPIs da semana bullets.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  DashboardMktOutput,
  DashboardEsforco,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const CTR_COLOR: Record<'saudavel' | 'atencao' | 'critico', string> = {
  saudavel: C.emerald,
  atencao: C.amber,
  critico: C.red,
};

const CTR_LABEL: Record<'saudavel' | 'atencao' | 'critico', string> = {
  saudavel: 'Saudável',
  atencao: 'Atenção',
  critico: 'Crítico',
};

const ESFORCO_COLOR: Record<DashboardEsforco, string> = {
  baixo: C.emerald,
  medio: C.amber,
  alto: C.red,
};

const ESFORCO_LABEL: Record<DashboardEsforco, string> = {
  baixo: 'Baixo',
  medio: 'Médio',
  alto: 'Alto',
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
  alertaCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    borderWidth: 2,
    borderColor: C.red,
    padding: 12,
    marginBottom: 10,
    gap: 8,
  },
  alertaGlyph: {
    fontSize: 16,
    fontWeight: 700,
    color: C.red,
  },
  alertaInner: {
    flex: 1,
  },
  alertaLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  alertaText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  metricTile: {
    flex: 1,
    backgroundColor: C.surface,
    padding: 10,
  },
  metricLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: 700,
    color: C.ink,
  },
  metricFoot: {
    fontSize: 8.5,
    color: C.mid,
    lineHeight: 1.4,
    marginTop: 4,
  },
  ctrPill: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.white,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 3,
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  gargaloText: {
    fontSize: 9.5,
    fontWeight: 700,
    color: C.ink,
    lineHeight: 1.4,
    marginTop: 4,
  },
  diagCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 6,
  },
  diagAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  diagInner: {
    flex: 1,
    padding: 12,
  },
  diagLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  diagText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  ajusteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: C.surface,
    padding: 12,
    marginBottom: 6,
  },
  ajusteBadge: {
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
  ajusteInner: {
    flex: 1,
  },
  ajusteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 4,
  },
  ajusteTitle: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: 700,
    color: C.ink,
    lineHeight: 1.4,
  },
  esforcoPill: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.white,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  ajusteLine: {
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.45,
    marginTop: 1,
  },
  ajusteLead: {
    fontWeight: 700,
  },
  kpiCard: {
    backgroundColor: C.surface,
    padding: 12,
    marginTop: 6,
  },
  kpiLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 6,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 3,
  },
  kpiGlyph: {
    width: 8,
    fontSize: 9,
    color: C.red,
    fontWeight: 700,
    paddingTop: 1,
  },
  kpiText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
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

export function DashboardMktRenderer({ output }: { output: DashboardMktOutput }) {
  if (!output) return null;
  const ctrColor = CTR_COLOR[output.ctr_estimado] ?? C.mid;
  const ctrLabel = CTR_LABEL[output.ctr_estimado] ?? output.ctr_estimado ?? '—';
  const ajustes = output.ajustes_7_dias ?? [];
  const kpis = output.kpis_semana ?? [];

  return (
    <View>
      {output.alerta_critico ? (
        <View style={s.alertaCard} wrap={false}>
          <Text style={s.alertaGlyph}>⚠</Text>
          <View style={s.alertaInner}>
            <Text style={s.alertaLabel}>Alerta crítico</Text>
            <Text style={s.alertaText}>{output.alerta_critico}</Text>
          </View>
        </View>
      ) : null}

      <View style={s.metricsRow} wrap={false}>
        <View style={s.metricTile}>
          <Text style={s.metricLabel}>CPL atual</Text>
          <Text style={s.metricValue}>{brl(output.cpl_atual)}</Text>
          {output.cpl_benchmark ? (
            <Text style={s.metricFoot}>{output.cpl_benchmark}</Text>
          ) : null}
        </View>
        <View style={s.metricTile}>
          <Text style={s.metricLabel}>Saúde da conversão</Text>
          <Text style={[s.ctrPill, { backgroundColor: ctrColor }]}>
            {ctrLabel}
          </Text>
          <Text style={s.metricFoot}>Baseada em conversão lead▸venda</Text>
        </View>
        <View style={s.metricTile}>
          <Text style={s.metricLabel}>Gargalo confirmado</Text>
          <Text style={s.gargaloText}>{output.gargalo_confirmado ?? '—'}</Text>
        </View>
      </View>

      {output.diagnostico ? (
        <View style={s.diagCard} wrap={false}>
          <View style={s.diagAccent} />
          <View style={s.diagInner}>
            <Text style={s.diagLabel}>Diagnóstico</Text>
            <Paragraphs text={output.diagnostico} style={s.diagText} />
          </View>
        </View>
      ) : null}

      {ajustes.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>
            ⚡ Ajustes para os próximos 7 dias
          </Text>
          {ajustes.map((a, i) => {
            const eColor = ESFORCO_COLOR[a?.esforco] ?? C.mid;
            const eLabel = ESFORCO_LABEL[a?.esforco] ?? a?.esforco ?? '';
            return (
              <View key={i} style={s.ajusteCard} wrap={false}>
                <Text style={s.ajusteBadge}>{i + 1}</Text>
                <View style={s.ajusteInner}>
                  <View style={s.ajusteHeader}>
                    <Text style={s.ajusteTitle}>{a?.acao ?? ''}</Text>
                    <Text style={[s.esforcoPill, { backgroundColor: eColor }]}>
                      {eLabel}
                    </Text>
                  </View>
                  {a?.impacto_esperado ? (
                    <Text style={s.ajusteLine}>
                      <Text style={s.ajusteLead}>Impacto: </Text>
                      {a.impacto_esperado}
                    </Text>
                  ) : null}
                  {a?.quem_executa ? (
                    <Text style={s.ajusteLine}>
                      <Text style={s.ajusteLead}>Quem: </Text>
                      {a.quem_executa}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {kpis.length > 0 ? (
        <View style={s.kpiCard} wrap={false}>
          <Text style={s.kpiLabel}>KPIs da semana</Text>
          {kpis.map((k, i) => (
            <View key={i} style={s.kpiRow} wrap={false}>
              <Text style={s.kpiGlyph}>•</Text>
              <Text style={s.kpiText}>{k}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
