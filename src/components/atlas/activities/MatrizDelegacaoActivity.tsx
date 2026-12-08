import { useEffect, useState } from 'react';
import { Sparkles, Loader2, Check, Pencil, ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
  useActivityDefinition,
  useActivitySubmission,
  useSaveActivitySubmission,
} from '@/hooks/atlas/useAtlasActivity';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';

const ACTIVITY_KEY = 'd1-b1-matriz-delegacao';
const N_ATIVIDADES = 5;

const NIVEIS = [
  'N1 (Faço sozinho)',
  'N2 (Faço junto)',
  'N3 (Delego com check)',
  'N4 (Delego com autonomia)',
] as const;
type Nivel = typeof NIVEIS[number] | '';

const PLACEHOLDERS = [
  'Ex: Aprovar pedido acima de R$ 30k',
  'Ex: Atender WhatsApp dos 7 clientes VIP',
  'Ex: Cobrança de inadimplência até 30 dias',
  'Ex: Fechar proposta acima de R$ 15k',
  'Ex: Confirmar NF e endereço de entrega',
];

interface Atividade {
  descricao: string;
  nivel_atual: Nivel;
  nivel_ideal_30d: Nivel;
}

function emptyAtividade(): Atividade {
  return { descricao: '', nivel_atual: '', nivel_ideal_30d: '' };
}

function nivelIndex(v: Nivel): number {
  return (NIVEIS as readonly string[]).indexOf(v);
}

function isValidNivel(v: unknown): v is typeof NIVEIS[number] {
  return typeof v === 'string' && (NIVEIS as readonly string[]).includes(v);
}

function hydrateAtividades(fields: Record<string, unknown>): Atividade[] {
  const list: Atividade[] = [];
  for (let i = 1; i <= N_ATIVIDADES; i++) {
    const row = fields[`atividade_${i}`];
    if (row && typeof row === 'object') {
      const r = row as Record<string, unknown>;
      list.push({
        descricao: typeof r.descricao === 'string' ? r.descricao : '',
        nivel_atual: isValidNivel(r.nivel_atual) ? r.nivel_atual : '',
        nivel_ideal_30d: isValidNivel(r.nivel_ideal_30d) ? r.nivel_ideal_30d : '',
      });
    } else {
      list.push(emptyAtividade());
    }
  }
  return list;
}

export function MatrizDelegacaoActivity() {
  const { data: def, isLoading: defLoading } = useActivityDefinition(ACTIVITY_KEY);
  const { data: existing } = useActivitySubmission(ACTIVITY_KEY);
  const saveMutation = useSaveActivitySubmission();
  const { toast } = useToast();
  const { isAtlasAdmin } = useAtlasRole();

  const [atividades, setAtividades] = useState<Atividade[]>(() =>
    Array.from({ length: N_ATIVIDADES }, emptyAtividade),
  );
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(true);

  useEffect(() => {
    if (!existing?.input) {
      setAtividades(Array.from({ length: N_ATIVIDADES }, emptyAtividade));
      setSavedAt(null);
      setIsEditing(true);
      return;
    }
    const inp = existing.input as { fields?: Record<string, unknown> };
    if (inp.fields && typeof inp.fields === 'object') {
      setAtividades(hydrateAtividades(inp.fields));
      setSavedAt(existing.created_at);
      setIsEditing(false);
    }
  }, [existing]);

  const update = (idx: number, patch: Partial<Atividade>) => {
    setAtividades((prev) =>
      prev.map((a, i) => {
        if (i !== idx) return a;
        const next = { ...a, ...patch };
        // If nivel_atual moves higher than the current nivel_ideal_30d, clear
        // ideal so the user re-picks a valid (≥ atual) target. Avoid
        // "regression as a goal" — you don't aim to delegate LESS.
        if (
          patch.nivel_atual !== undefined &&
          next.nivel_ideal_30d &&
          nivelIndex(next.nivel_ideal_30d) < nivelIndex(next.nivel_atual)
        ) {
          next.nivel_ideal_30d = '';
        }
        return next;
      }),
    );
  };

  // An atividade is "filled" if all 3 fields are set. Submit requires every
  // atividade filled and consistent (ideal >= atual is enforced by the UI).
  const filled = atividades.filter(
    (a) => a.descricao.trim() && a.nivel_atual && a.nivel_ideal_30d,
  );
  const canSubmit = filled.length === N_ATIVIDADES;

  const firstMissingIdx = atividades.findIndex(
    (a) => !a.descricao.trim() || !a.nivel_atual || !a.nivel_ideal_30d,
  );

  const handleSave = async () => {
    if (!def || !canSubmit) return;
    const fields: Record<string, unknown> = {};
    atividades.forEach((a, i) => {
      fields[`atividade_${i + 1}`] = {
        descricao: a.descricao.trim(),
        nivel_atual: a.nivel_atual,
        nivel_ideal_30d: a.nivel_ideal_30d,
      };
    });
    try {
      const sub = await saveMutation.mutateAsync({
        activityKey: def.activity_key,
        day: def.day,
        blocoId: def.bloco_id,
        input: { fields },
      });
      setSavedAt(sub.created_at);
      setIsEditing(false);
      toast({ title: 'Resposta enviada ao Atlas.' });
    } catch (err) {
      toast({
        title: 'Erro ao enviar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      });
    }
  };

  if (defLoading || !def) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  const submitted = !isEditing && Boolean(savedAt);

  return (
    <div className={`mb-10 rounded-xl border border-border/60 bg-card overflow-hidden ${submitted ? 'bg-primary/5' : ''}`}>
      <div className="flex items-center justify-between gap-2 px-6 py-3 border-b border-border/60">
        <div className="flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-primary" />
          <p className="text-sm font-bold uppercase tracking-wide text-primary">
            {def.title}
          </p>
        </div>
        {submitted && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/40 px-3 py-1 text-sm font-semibold text-primary uppercase tracking-wide">
            <Check className="w-3.5 h-3.5" />
            Enviado
          </span>
        )}
      </div>

      <div className="px-6 py-6 space-y-5">
        {!submitted && (
          <p className="text-sm text-foreground/85 leading-relaxed">
            Liste {N_ATIVIDADES} atividades que você faz hoje. Para cada uma,
            selecione o <span className="font-semibold">nível atual</span> e o
            <span className="font-semibold"> nível ideal em 30 dias</span>. A meta
            de 30 dias só pode ser <span className="font-semibold">igual ou maior</span>{' '}
            que o nível atual — você não delega menos como objetivo.
          </p>
        )}

        {submitted && savedAt && (
          <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary">
            <Check className="w-4 h-4 shrink-0" />
            <span>
              Enviado em{' '}
              <span className="font-semibold">
                {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
              </span>
              .
            </span>
          </div>
        )}

        <div className="space-y-3">
          {atividades.map((a, i) => {
            const atualIdx = nivelIndex(a.nivel_atual);
            return (
              <div
                key={i}
                className="rounded-lg border border-border/60 bg-muted/20 px-4 py-3 space-y-3"
              >
                <p className="text-sm font-semibold text-foreground/80">Atividade {i + 1}</p>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground/80">
                    O que é essa atividade?
                  </label>
                  <Textarea
                    value={a.descricao}
                    onChange={(e) => update(i, { descricao: e.target.value })}
                    rows={2}
                    placeholder={submitted ? '' : PLACEHOLDERS[i] ?? ''}
                    readOnly={submitted}
                    className={`text-sm ${submitted ? 'cursor-default opacity-95' : ''}`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-foreground/80">Nível atual</label>
                    <select
                      value={a.nivel_atual}
                      onChange={(e) => update(i, { nivel_atual: e.target.value as Nivel })}
                      disabled={submitted}
                      className={[
                        'w-full h-9 rounded-md border border-input bg-background px-3 text-sm',
                        'focus:outline-none focus:ring-2 focus:ring-ring',
                        a.nivel_atual ? 'text-foreground' : 'text-muted-foreground',
                        submitted ? 'cursor-default opacity-90' : '',
                      ].join(' ')}
                    >
                      <option value="" disabled>
                        Selecione…
                      </option>
                      {NIVEIS.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm font-medium text-foreground/80">
                      Nível ideal em 30 dias
                      {!a.nivel_atual && (
                        <span className="text-sm font-normal text-muted-foreground ml-1">
                          · escolha o atual primeiro
                        </span>
                      )}
                    </label>
                    <select
                      value={a.nivel_ideal_30d}
                      onChange={(e) => update(i, { nivel_ideal_30d: e.target.value as Nivel })}
                      disabled={submitted || !a.nivel_atual}
                      className={[
                        'w-full h-9 rounded-md border border-input bg-background px-3 text-sm',
                        'focus:outline-none focus:ring-2 focus:ring-ring',
                        a.nivel_ideal_30d ? 'text-foreground' : 'text-muted-foreground',
                        submitted || !a.nivel_atual ? 'cursor-default opacity-90' : '',
                      ].join(' ')}
                    >
                      <option value="" disabled>
                        Selecione…
                      </option>
                      {NIVEIS.map((n, j) => {
                        const blocked = atualIdx >= 0 && j < atualIdx;
                        return (
                          <option key={n} value={n} disabled={blocked}>
                            {n}
                            {blocked ? '  (abaixo do atual)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="text-sm text-muted-foreground">
            {savedAt ? (
              <span className="inline-flex items-center gap-1 text-primary">
                <Check className="w-3.5 h-3.5" />
                Enviado · {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
              </span>
            ) : canSubmit ? (
              <span>Pronto para enviar.</span>
            ) : (
              <span>
                Atividade {firstMissingIdx + 1}: complete os 3 campos.
              </span>
            )}
          </div>
          {submitted ? (
            isAtlasAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(true)}
                className="gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                Refazer
              </Button>
            )
          ) : (
            <Button
              onClick={handleSave}
              disabled={saveMutation.isPending || !canSubmit}
              size="sm"
              className="gap-1.5"
            >
              {saveMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              Enviar ao Atlas
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
