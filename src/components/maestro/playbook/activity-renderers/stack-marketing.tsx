// Pixel-faithful port of StackMarketingActivity.tsx output. Diagnostic
// paragraph, then each stack item as a card with FUNÇÃO + priority pill,
// the "Atual vs Recomendado" pair (recommended highlighted in red), and
// the "Por quê" line. Then two IA columns (captação + oferta direta),
// numbered exemplos práticos, and a hero "Primeira ação".

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import type {
  StackMarketingOutput,
  CanalPrioridade,
  StackFuncao,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const FUNCAO_LABEL: Record<StackFuncao, string> = {
  captacao_lead: 'Captação de Lead',
  isca: 'Isca Digital',
  oferta_direta: 'Oferta Direta',
  automacao: 'Automação',
  crm: 'CRM',
  whatsapp: 'WhatsApp',
};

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
  diagCard: {
    backgroundColor: C.surface,
    padding: 12,
    marginBottom: 10,
  },
  diagEyebrow: {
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
  stackCard: {
    backgroundColor: C.surface,
    padding: 12,
    marginBottom: 6,
  },
  stackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  stackFuncaoLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
  },
  stackFuncao: {
    fontSize: 11,
    fontWeight: 700,
    color: C.ink,
  },
  stackPill: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.white,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 3,
  },
  pairRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6,
  },
  pairCol: {
    flex: 1,
    padding: 8,
  },
  pairColCurrent: {
    flex: 1,
    backgroundColor: C.surfaceMid,
    padding: 8,
  },
  pairColRec: {
    flex: 1,
    backgroundColor: C.surfaceMid,
    borderWidth: 1,
    borderColor: C.red,
    padding: 8,
  },
  pairLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 3,
  },
  pairLabelRec: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 3,
  },
  pairText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.4,
  },
  porqueText: {
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.5,
  },
  porqueLead: {
    fontWeight: 700,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  iaCard: {
    flex: 1,
    backgroundColor: C.surface,
    padding: 10,
  },
  iaLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 6,
  },
  iaItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginBottom: 3,
  },
  iaGlyph: {
    width: 10,
    fontSize: 9,
    color: C.red,
    fontWeight: 700,
    paddingTop: 1,
  },
  iaText: {
    flex: 1,
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.45,
  },
  exRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: C.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 3,
  },
  exBadge: {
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
  exText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.45,
  },
  primeiraCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.red,
    padding: 14,
    marginTop: 6,
  },
  primeiraLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 4,
  },
  primeiraText: {
    fontSize: 11,
    color: C.ink,
    lineHeight: 1.5,
  },
});

export function StackMarketingRenderer({
  output,
}: {
  output: StackMarketingOutput;
}) {
  if (!output) return null;
  const stack = output.stack_ideal ?? [];
  const iasC = output.ias_captacao ?? [];
  const iasO = output.ias_oferta_direta ?? [];
  const examples = output.exemplos_praticos ?? [];

  return (
    <View>
      {output.diagnostico_atual ? (
        <View style={s.diagCard} wrap={false}>
          <Text style={s.diagEyebrow}>Diagnóstico atual</Text>
          <Text style={s.diagText}>{output.diagnostico_atual}</Text>
        </View>
      ) : null}

      {stack.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Stack ideal (atual vs recomendado)</Text>
          {stack.map((it, i) => {
            const color = PRIORITY_COLOR[it?.prioridade] ?? C.mid;
            return (
              <View key={i} style={s.stackCard} wrap={false}>
                <View style={s.stackHeader}>
                  <View>
                    <Text style={s.stackFuncaoLabel}>Função</Text>
                    <Text style={s.stackFuncao}>
                      {FUNCAO_LABEL[it?.funcao] ?? it?.funcao ?? ''}
                    </Text>
                  </View>
                  <Text style={[s.stackPill, { backgroundColor: color }]}>
                    {PRIORITY_LABEL[it?.prioridade] ?? it?.prioridade ?? ''}
                  </Text>
                </View>
                <View style={s.pairRow}>
                  <View style={s.pairColCurrent}>
                    <Text style={s.pairLabel}>Atual</Text>
                    <Text style={s.pairText}>{it?.ferramenta_atual ?? '—'}</Text>
                  </View>
                  <View style={s.pairColRec}>
                    <Text style={s.pairLabelRec}>Recomendado</Text>
                    <Text style={s.pairText}>
                      {it?.ferramenta_recomendada ?? ''}
                    </Text>
                  </View>
                </View>
                {it?.porque ? (
                  <Text style={s.porqueText}>
                    <Text style={s.porqueLead}>Por quê: </Text>
                    {it.porque}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {(iasC.length > 0 || iasO.length > 0) ? (
        <View style={s.twoColRow} wrap={false}>
          {iasC.length > 0 ? (
            <View style={s.iaCard}>
              <Text style={s.iaLabel}>IAs para Captação</Text>
              {iasC.map((it, i) => (
                <View key={i} style={s.iaItem} wrap={false}>
                  <Text style={s.iaGlyph}></Text>
                  <Text style={s.iaText}>{it}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {iasO.length > 0 ? (
            <View style={s.iaCard}>
              <Text style={s.iaLabel}>IAs para Oferta Direta</Text>
              {iasO.map((it, i) => (
                <View key={i} style={s.iaItem} wrap={false}>
                  <Text style={s.iaGlyph}></Text>
                  <Text style={s.iaText}>{it}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {examples.length > 0 ? (
        <View>
          <Text style={s.sectionLabel}>Exemplos práticos</Text>
          {examples.map((ex, i) => (
            <View key={i} style={s.exRow} wrap={false}>
              <Text style={s.exBadge}>{i + 1}</Text>
              <Text style={s.exText}>{ex}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {output.primeira_acao ? (
        <View style={s.primeiraCard} wrap={false}>
          <Text style={s.primeiraLabel}>
            ▸ Primeira ação (próximos 7 dias)
          </Text>
          <Text style={s.primeiraText}>{output.primeira_acao}</Text>
        </View>
      ) : null}
    </View>
  );
}
