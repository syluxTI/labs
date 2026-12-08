// Pixel-faithful port of EisenhowerActivity.tsx output. The live UI shows a
// 2×2 quadrant grid; in the PDF we stack 4 sections vertically (one per
// quadrant) so each card has room to breathe and keeps its tinted accent
// stripe (rose / sky / amber / slate). A primary callout opens with the
// "prioridade da semana"; if the AI returned an "alerta" overload warning,
// it sits in an amber callout above the quadrants.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import type {
  EisenhowerOutput,
  EisenhowerQuadrante,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const QUADRANT_TITLE: Record<EisenhowerQuadrante, string> = {
  urgente_importante: 'Faça agora',
  nao_urgente_importante: 'Agende com data e foco',
  urgente_nao_importante: 'Delegue com clareza',
  nao_urgente_nao_importante: 'Elimine ou repense',
};

const QUADRANT_SUBTITLE: Record<EisenhowerQuadrante, string> = {
  urgente_importante: 'Urgente · Importante',
  nao_urgente_importante: 'Importante · Não urgente',
  urgente_nao_importante: 'Urgente · Não importante',
  nao_urgente_nao_importante: 'Nem urgente · Nem importante',
};

const QUADRANT_COLOR: Record<EisenhowerQuadrante, string> = {
  urgente_importante: C.destructive,
  nao_urgente_importante: C.sky,
  urgente_nao_importante: C.amber,
  nao_urgente_nao_importante: C.mid,
};

const QUADRANT_ORDER: EisenhowerQuadrante[] = [
  'urgente_importante',
  'nao_urgente_importante',
  'urgente_nao_importante',
  'nao_urgente_nao_importante',
];

const s = StyleSheet.create({
  prioridadeCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  prioridadeAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  prioridadeInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  prioridadeLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.red,
    marginBottom: 5,
  },
  prioridadeText: {
    fontSize: 10.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  alertaCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  alertaAccent: {
    width: 3,
    backgroundColor: C.amber,
  },
  alertaInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  alertaLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.amber,
    marginBottom: 4,
  },
  alertaText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  quadCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    marginBottom: 8,
  },
  quadAccent: {
    width: 4,
  },
  quadInner: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  quadEyebrow: {
    fontSize: 7.5,
    fontWeight: 700,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  quadTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: C.ink,
    marginBottom: 4,
  },
  quadResumo: {
    fontSize: 9,
    color: C.mid,
    lineHeight: 1.45,
    marginBottom: 7,
  },
  quadEmpty: {
    fontSize: 9,
    color: C.mid,
    lineHeight: 1.4,
  },
  taskCard: {
    backgroundColor: C.surfaceMid,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  taskTitle: {
    fontSize: 9.5,
    fontWeight: 700,
    color: C.ink,
    lineHeight: 1.4,
  },
  taskAcao: {
    marginTop: 3,
    fontSize: 9,
    color: C.mid,
    lineHeight: 1.4,
  },
  taskAcaoArrow: {
    color: C.red,
    fontWeight: 700,
  },
  taskDelegar: {
    marginTop: 4,
    fontSize: 8.5,
    color: C.ink,
  },
  taskDelegarLead: {
    color: C.mid,
    fontWeight: 700,
  },
});

export function EisenhowerRenderer({
  output,
}: {
  output: EisenhowerOutput;
}) {
  if (!output) return null;
  const tasks = output.tarefas_classificadas ?? [];
  const grouped: Record<EisenhowerQuadrante, typeof tasks> = {
    urgente_importante: [],
    nao_urgente_importante: [],
    urgente_nao_importante: [],
    nao_urgente_nao_importante: [],
  };
  for (const t of tasks) {
    if (t?.quadrante && grouped[t.quadrante]) grouped[t.quadrante].push(t);
  }
  const resumo = output.resumo_por_quadrante ?? {
    urgente_importante: '',
    nao_urgente_importante: '',
    urgente_nao_importante: '',
    nao_urgente_nao_importante: '',
  };

  return (
    <View>
      {output.prioridade_da_semana ? (
        <View style={s.prioridadeCard} wrap={false}>
          <View style={s.prioridadeAccent} />
          <View style={s.prioridadeInner}>
            <Text style={s.prioridadeLabel}>Prioridade da semana</Text>
            <Text style={s.prioridadeText}>
              {output.prioridade_da_semana}
            </Text>
          </View>
        </View>
      ) : null}

      {output.alerta ? (
        <View style={s.alertaCard} wrap={false}>
          <View style={s.alertaAccent} />
          <View style={s.alertaInner}>
            <Text style={s.alertaLabel}>⚠ Alerta</Text>
            <Text style={s.alertaText}>{output.alerta}</Text>
          </View>
        </View>
      ) : null}

      {QUADRANT_ORDER.map((q) => {
        const items = grouped[q];
        const color = QUADRANT_COLOR[q];
        return (
          <View key={q} style={s.quadCard} wrap={false}>
            <View style={[s.quadAccent, { backgroundColor: color }]} />
            <View style={s.quadInner}>
              <Text style={[s.quadEyebrow, { color }]}>
                {QUADRANT_SUBTITLE[q]}
              </Text>
              <Text style={s.quadTitle}>{QUADRANT_TITLE[q]}</Text>
              {resumo[q] ? (
                <Text style={s.quadResumo}>{resumo[q]}</Text>
              ) : null}
              {items.length === 0 ? (
                <Text style={s.quadEmpty}>Nada classificado aqui.</Text>
              ) : (
                items.map((t, i) => (
                  <View key={i} style={s.taskCard} wrap={false}>
                    <Text style={s.taskTitle}>{t?.tarefa ?? ''}</Text>
                    {t?.acao ? (
                      <Text style={s.taskAcao}>
                        <Text style={s.taskAcaoArrow}>▸ </Text>
                        {t.acao}
                      </Text>
                    ) : null}
                    {t?.delegar_para ? (
                      <Text style={s.taskDelegar}>
                        <Text style={s.taskDelegarLead}>
                          Delegar para:
                        </Text>{' '}
                        {t.delegar_para}
                      </Text>
                    ) : null}
                  </View>
                ))
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}
