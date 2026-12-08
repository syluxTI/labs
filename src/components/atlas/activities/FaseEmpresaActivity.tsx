import { useEffect, useState } from 'react';
import { Sparkles, Loader2, Check, Pencil, MapPin, Target, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
  useActivityDefinition,
  useActivitySubmission,
  useSaveActivitySubmission,
} from '@/hooks/atlas/useAtlasActivity';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';

const ACTIVITY_KEY = 'd1-b2-fase-empresa';

const FASES = ['Sobrevivência', 'Formação', 'Processos', 'Excelência'] as const;
type Fase = typeof FASES[number];

interface FaseMeta {
  numero: number;
  label: Fase;
  sintomas: string;
  gargalo: string;
}

const FASE_META: FaseMeta[] = [
  {
    numero: 1,
    label: 'Sobrevivência',
    sintomas: 'Caixa magro, dono fazendo de tudo, dependência de 1-2 clientes/canais.',
    gargalo: 'Tempo do dono e fluxo de caixa.',
  },
  {
    numero: 2,
    label: 'Formação',
    sintomas: 'Contratações começaram, mas processos são da cabeça do dono. Time existe, mas não é autônomo.',
    gargalo: 'Documentação e formação de líderes.',
  },
  {
    numero: 3,
    label: 'Processos',
    sintomas: 'Rotinas documentadas, indicadores rodando, decisões baseadas em dados. Dono começa a sair do operacional.',
    gargalo: 'Cultura e governança.',
  },
  {
    numero: 4,
    label: 'Excelência',
    sintomas: 'Empresa funciona sem o dono. O dono escolhe onde estar, não é obrigado a estar.',
    gargalo: 'Reinvenção · próxima curva.',
  },
];

function faseIndex(fase: Fase | ''): number {
  const i = (FASES as readonly string[]).indexOf(fase);
  return i; // -1 if empty/unknown
}

export function FaseEmpresaActivity() {
  const { data: def, isLoading: defLoading } = useActivityDefinition(ACTIVITY_KEY);
  const { data: existing } = useActivitySubmission(ACTIVITY_KEY);
  const saveMutation = useSaveActivitySubmission();
  const { toast } = useToast();
  const { isAtlasAdmin } = useAtlasRole();

  const [atual, setAtual] = useState<Fase | ''>('');
  const [alvo, setAlvo] = useState<Fase | ''>('');
  const [gargalo, setGargalo] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(true);

  useEffect(() => {
    if (!existing?.input) {
      setAtual('');
      setAlvo('');
      setGargalo('');
      setSavedAt(null);
      setIsEditing(true);
      return;
    }
    const inp = existing.input as { fields?: Record<string, unknown> };
    const f = inp.fields ?? {};
    const fa = typeof f.fase_atual === 'string' ? f.fase_atual : '';
    const fl = typeof f.fase_alvo_em_12_meses === 'string' ? f.fase_alvo_em_12_meses : '';
    const ga = typeof f.o_principal_gargalo_entre_as_duas_e === 'string'
      ? f.o_principal_gargalo_entre_as_duas_e
      : '';
    setAtual((FASES as readonly string[]).includes(fa) ? (fa as Fase) : '');
    setAlvo((FASES as readonly string[]).includes(fl) ? (fl as Fase) : '');
    setGargalo(ga);
    setSavedAt(existing.created_at);
    setIsEditing(false);
  }, [existing]);

  // If atual moves to/past current alvo, clear alvo so the user re-picks a
  // valid (≥ atual) target. Avoid stale "regression" states.
  useEffect(() => {
    if (atual && alvo && faseIndex(alvo) < faseIndex(atual)) {
      setAlvo('');
    }
  }, [atual, alvo]);

  const canSubmit = Boolean(atual) && Boolean(alvo) && gargalo.trim().length > 0;

  const handleSave = async () => {
    if (!def || !canSubmit) return;
    const fields = {
      fase_atual: atual,
      fase_alvo_em_12_meses: alvo,
      o_principal_gargalo_entre_as_duas_e: gargalo.trim(),
    };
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
  const atualIdx = faseIndex(atual);

  return (
    <div className={`mb-10 rounded-xl border border-border/60 bg-card overflow-hidden ${submitted ? 'bg-primary/5' : ''}`}>
      <div className="flex items-center justify-between gap-2 px-6 py-3 border-b border-border/60">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-primary" />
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
            Posicione sua empresa <span className="font-semibold">hoje</span> e a
            <span className="font-semibold"> fase-alvo em 12 meses</span>. A fase-alvo
            só pode ser <span className="font-semibold">igual ou à direita</span> da
            atual — empresa não regride como meta.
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

        {/* Phase map — 4 cards in horizontal progression */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 relative">
          {FASE_META.map((f, idx) => {
            const isAtual = atual === f.label;
            const isAlvo = alvo === f.label;
            return (
              <div
                key={f.label}
                className={[
                  'relative rounded-lg border px-4 py-3 transition flex flex-col h-full',
                  isAtual && isAlvo
                    ? 'border-primary/80 bg-primary/10 ring-2 ring-primary/30'
                    : isAtual
                      ? 'border-primary/60 bg-primary/5'
                      : isAlvo
                        ? 'border-emerald-500/60 bg-emerald-500/5'
                        : 'border-border bg-muted/30',
                ].join(' ')}
              >
                {/* Top-right badges showing role of this card */}
                <div className="absolute -top-2 right-2 flex gap-1.5">
                  {isAtual && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground uppercase tracking-wider shadow">
                      <MapPin className="w-3 h-3" />
                      Atual
                    </span>
                  )}
                  {isAlvo && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white uppercase tracking-wider shadow">
                      <Target className="w-3 h-3" />
                      Meta
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-foreground text-background text-sm font-bold shrink-0">
                    {f.numero}
                  </span>
                  <p className="font-semibold text-sm text-foreground">{f.label}</p>
                </div>
                <p className="text-sm text-foreground/75 leading-snug mb-1">{f.sintomas}</p>
                <p className="text-sm text-muted-foreground leading-snug mt-auto">
                  <span className="font-medium text-foreground/80">Gargalo: </span>
                  {f.gargalo}
                </p>

                {/* Arrow between cards on desktop */}
                {idx < FASE_META.length - 1 && (
                  <ArrowRight className="hidden md:block absolute top-1/2 -right-3.5 -translate-y-1/2 w-5 h-5 text-muted-foreground/50 pointer-events-none" />
                )}
              </div>
            );
          })}
        </div>

        {/* Atual selector */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground/80 inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-primary" />
            Fase atual
          </label>
          <div className="flex flex-wrap gap-2">
            {FASES.map((f) => {
              const selected = atual === f;
              return (
                <button
                  key={f}
                  type="button"
                  disabled={submitted}
                  onClick={() => !submitted && setAtual(selected ? '' : f)}
                  className={[
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm transition',
                    selected
                      ? 'bg-primary border-primary text-primary-foreground font-semibold'
                      : 'bg-background border-border text-muted-foreground',
                    submitted ? 'cursor-default opacity-90' : 'hover:border-primary hover:text-foreground',
                  ].join(' ')}
                >
                  <span
                    className={`inline-block w-3 h-3 rounded-sm border ${selected ? 'bg-primary-foreground border-primary-foreground' : 'border-muted-foreground/50'}`}
                  />
                  {f}
                </button>
              );
            })}
          </div>
        </div>

        {/* Alvo selector — disabled for fases before atual */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground/80 inline-flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-emerald-600" />
            Fase-alvo em 12 meses
            {!atual && (
              <span className="text-sm font-normal text-muted-foreground ml-1">
                · escolha a fase atual primeiro
              </span>
            )}
          </label>
          <div className="flex flex-wrap gap-2">
            {FASES.map((f, idx) => {
              const selected = alvo === f;
              const blocked = atualIdx >= 0 && idx < atualIdx;
              const disabled = submitted || blocked || !atual;
              return (
                <button
                  key={f}
                  type="button"
                  disabled={disabled}
                  onClick={() => !disabled && setAlvo(selected ? '' : f)}
                  title={blocked ? 'A meta não pode ser anterior à fase atual.' : undefined}
                  className={[
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm transition',
                    selected
                      ? 'bg-emerald-600 border-emerald-600 text-white font-semibold'
                      : 'bg-background border-border text-muted-foreground',
                    disabled
                      ? blocked
                        ? 'cursor-not-allowed opacity-40 line-through'
                        : 'cursor-not-allowed opacity-60'
                      : 'hover:border-emerald-600 hover:text-foreground',
                  ].join(' ')}
                >
                  <span
                    className={`inline-block w-3 h-3 rounded-sm border ${selected ? 'bg-white border-white' : 'border-muted-foreground/50'}`}
                  />
                  {f}
                </button>
              );
            })}
          </div>
        </div>

        {/* Gargalo textarea */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground/80">
            O principal gargalo entre as duas é
          </label>
          <Textarea
            value={gargalo}
            onChange={(e) => setGargalo(e.target.value)}
            rows={2}
            placeholder={submitted ? '' : 'Ex: ausência de DRE confiável e dependência total do dono no comercial'}
            readOnly={submitted}
            className={`text-sm ${submitted ? 'cursor-default opacity-95' : ''}`}
          />
        </div>

        {/* Footer */}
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
                {!atual
                  ? 'Selecione a fase atual'
                  : !alvo
                    ? 'Selecione a fase-alvo (igual ou à direita)'
                    : 'Descreva o principal gargalo'}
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
