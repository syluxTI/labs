import { Text, View } from '@react-pdf/renderer';
import type { ScriptVendasOutput } from '@/integrations/supabase/maestro-types';
import { MutedNarrative, NumberedCard, p } from './primitives';

const STEP_LABEL: Record<string, string> = {
  abertura: 'Abertura',
  diagnostico: 'Diagnóstico',
  apresentacao: 'Apresentação',
  objecoes: 'Objeções',
  fechamento: 'Fechamento',
};

export function ScriptVendasRenderer({ output }: { output: ScriptVendasOutput }) {
  if (!output) return null;
  const steps = output.steps ?? [];
  const objs = output.objecoes_chave ?? [];
  return (
    <View>
      {output.intro ? (
        <>
          <Text style={p.sectionLabel}>Introdução</Text>
          <MutedNarrative text={output.intro} />
        </>
      ) : null}

      {steps.length > 0 ? (
        <>
          <Text style={p.sectionLabel}>5 etapas do script</Text>
          {steps.map((st, i) => (
            <NumberedCard
              key={i}
              index={i + 1}
              title={STEP_LABEL[st?.etapa] ?? st?.etapa ?? ''}
              footer={[
                ...(st?.roteiro ? [{ label: 'Roteiro', value: st.roteiro }] : []),
                ...(st?.dicas ? [{ label: 'Dicas', value: st.dicas }] : []),
              ]}
            />
          ))}
        </>
      ) : null}

      {objs.length > 0 ? (
        <>
          <Text style={p.sectionLabel}>Objeções-chave</Text>
          {objs.map((o, i) => (
            <NumberedCard
              key={i}
              index={i + 1}
              title={o?.objecao ?? ''}
              footer={[{ label: 'Resposta', value: o?.resposta ?? '' }]}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}
