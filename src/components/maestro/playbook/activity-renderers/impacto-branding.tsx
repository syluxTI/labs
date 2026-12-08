// Pixel-faithful port of ImpactoBrandingActivity.tsx output. Renders:
//   1. The "Impacto anual potencial" hero — emerald-tinted card showing
//      the +R$ delta, with the atual▸ideal monthly bridge underneath.
//   2. The "Cenário ideal" table-like grid (Métrica · Ideal · Justificativa)
//      built from output.ideal — we drop the "Atual vs Ideal Δ" comparison
//      because the renderer only receives `output` (no input), so we can't
//      show the user's current values. Instead we show the ideal scenario
//      with its justificativa underneath.
//   3. "Leitura do Maestro" — narrative paragraph block with red accent.
//   4. Numbered "Recomendações prioritárias" list.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type { ImpactoBrandingOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

function brl(n: number | undefined | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: C.surface,
    borderLeftWidth: 3,
    borderLeftColor: C.emerald,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  heroLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.emerald,
    marginBottom: 4,
  },
  heroValue: {
    fontSize: 22,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 4,
  },
  heroBridge: {
    fontSize: 9,
    color: C.mid,
    lineHeight: 1.5,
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
  table: {
    backgroundColor: C.surface,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  tableHeadRow: {
    flexDirection: 'row',
    backgroundColor: C.surfaceMid,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  tableHeadCell: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
  },
  cellLabel: {
    flex: 2,
    fontSize: 9.5,
    color: C.ink,
    fontWeight: 600,
  },
  cellValue: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    fontWeight: 700,
    textAlign: 'right',
  },
  justifBlock: {
    backgroundColor: C.surface,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  justifLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 3,
  },
  justifText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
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
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 3,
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


export function ImpactoBrandingRenderer({
  output,
}: {
  output: ImpactoBrandingOutput;
}) {
  if (!output) return null;
  const ideal = output.ideal;
  const recs = output.recomendacoes ?? [];

  const idealRows: Array<{ label: string; value: string }> = ideal
    ? [
        { label: 'CAC',         value: brl(ideal.cac) },
        { label: 'Conversão',   value: `${ideal.conversao_percent}%` },
        { label: 'Ciclo venda', value: `${ideal.ciclo_venda_dias} dias` },
        { label: 'Indicação',   value: `${ideal.indicacao_percent}%` },
        { label: 'LTV 12m',     value: brl(ideal.ltv_12m) },
      ]
    : [];

  return (
    <View>
      <View style={s.hero} wrap={false}>
        <Text style={s.heroLabel}>▲ Impacto anual potencial</Text>
        <Text style={s.heroValue}>
          {output.impacto_anual > 0 ? '+ ' : ''}
          {brl(output.impacto_anual)}
        </Text>
        <Text style={s.heroBridge}>
          {brl(output.faturamento_mensal_atual)}/mês atual ▸{' '}
          {brl(output.faturamento_mensal_ideal)}/mês no cenário ideal · × 12 meses
        </Text>
      </View>

      {idealRows.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>Cenário ideal em 6 meses</Text>
          <View style={s.table}>
            <View style={s.tableHeadRow}>
              <Text style={[s.tableHeadCell, { flex: 2 }]}>Métrica</Text>
              <Text style={[s.tableHeadCell, { flex: 1, textAlign: 'right' }]}>Ideal</Text>
            </View>
            {idealRows.map((row, i) => (
              <View
                key={row.label}
                style={[
                  s.tableRow,
                  i === idealRows.length - 1 ? s.tableRowLast : null,
                ]}
              >
                <Text style={s.cellLabel}>{row.label}</Text>
                <Text style={s.cellValue}>{row.value}</Text>
              </View>
            ))}
          </View>
          {ideal?.justificativa ? (
            <View style={s.justifBlock}>
              <Text style={s.justifLabel}>Justificativa</Text>
              <Text style={s.justifText}>{ideal.justificativa}</Text>
            </View>
          ) : null}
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
