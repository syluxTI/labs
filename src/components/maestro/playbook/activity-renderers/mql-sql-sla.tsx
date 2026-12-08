// Pixel-faithful port of MqlSqlSlaActivity.tsx output. Compute-mode activity,
// so the output mirrors the input exactly. Three sectioned panels (MQL /
// SQL-BANT / SLA), each with a section title and subtitle and a definition
// list of the student's verbatim answers — no AI commentary, no scoring.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import type { MqlSqlSlaOutput } from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

type FieldKey = keyof MqlSqlSlaOutput;

interface FieldDef {
  key: FieldKey;
  label: string;
  hint: string;
}

interface SectionDef {
  title: string;
  subtitle: string;
  glyph: string;
  fields: FieldDef[];
}

const SECTIONS: SectionDef[] = [
  {
    title: 'DEFINIÇÃO DE MQL',
    subtitle: 'Lead pronto para vendas abordarem',
    glyph: '',
    fields: [
      { key: 'mql_perfil', label: 'Perfil mínimo exigido', hint: 'cargo, empresa, segmento' },
      { key: 'mql_comportamento', label: 'Comportamento mínimo exigido', hint: 'o que fez para ser considerado qualificado' },
      { key: 'mql_fonte', label: 'Fonte do lead', hint: 'quais canais geram leads de maior qualidade' },
    ],
  },
  {
    title: 'DEFINIÇÃO DE SQL',
    subtitle: 'Lead confirmado pelo comercial (BANT)',
    glyph: '',
    fields: [
      { key: 'sql_orcamento', label: 'Orçamento', hint: 'tem capacidade financeira?' },
      { key: 'sql_autoridade', label: 'Autoridade', hint: 'pode decidir ou influencia a decisão?' },
      { key: 'sql_necessidade', label: 'Necessidade', hint: 'o problema está presente e é urgente?' },
      { key: 'sql_prazo', label: 'Prazo', hint: 'quando pretende resolver?' },
    ],
  },
  {
    title: 'SLA DE ATENDIMENTO',
    subtitle: 'Acordo operacional entre marketing e vendas',
    glyph: '',
    fields: [
      { key: 'sla_tempo_contato', label: 'Prazo máximo para primeiro contato', hint: 'após entrada do lead' },
      { key: 'sla_sem_fit', label: 'O que acontece quando o lead não tem fit', hint: 'fluxo de devolução e classificação' },
      { key: 'sla_feedback_mkt', label: 'Como o comercial dá feedback de qualidade ao marketing', hint: 'ritual de alinhamento' },
    ],
  },
];

const s = StyleSheet.create({
  sectionCard: {
    backgroundColor: C.surface,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: C.red,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  headerGlyph: {
    fontSize: 11,
    color: C.red,
    fontWeight: 700,
  },
  headerTitle: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
  },
  headerSubtitle: {
    fontSize: 8.5,
    color: C.mid,
    marginBottom: 8,
  },
  fieldRow: {
    marginBottom: 6,
  },
  fieldLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 2,
  },
  fieldHint: {
    color: C.mid,
    fontWeight: 400,
    textTransform: 'none',
    letterSpacing: 0,
    fontSize: 8,
  },
  fieldValue: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  fieldEmpty: {
    fontSize: 9.5,
    color: C.mid,
    fontStyle: 'normal',
  },
});

export function MqlSqlSlaRenderer({ output }: { output: MqlSqlSlaOutput }) {
  if (!output) return null;
  return (
    <View>
      {SECTIONS.map((section) => (
        <View key={section.title} style={s.sectionCard} wrap={false}>
          <View style={s.headerRow}>
            <Text style={s.headerGlyph}>{section.glyph}</Text>
            <Text style={s.headerTitle}>{section.title}</Text>
          </View>
          <Text style={s.headerSubtitle}>{section.subtitle}</Text>
          {section.fields.map((f) => {
            const value = output[f.key];
            return (
              <View key={f.key} style={s.fieldRow}>
                <Text style={s.fieldLabel}>
                  {f.label}{' '}
                  <Text style={s.fieldHint}>({f.hint})</Text>
                </Text>
                {value && value.trim() ? (
                  <Text style={s.fieldValue}>{value}</Text>
                ) : (
                  <Text style={s.fieldEmpty}>—</Text>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
