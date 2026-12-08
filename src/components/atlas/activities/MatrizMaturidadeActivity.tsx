import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Loader2, Check, Pencil, Plus, X, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  useActivityDefinition,
  useActivitySubmission,
  useSaveActivitySubmission,
} from '@/hooks/atlas/useAtlasActivity';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';

const ACTIVITY_KEY = 'd1-b4-matriz-maturidade';
const MAX_PESSOAS = 10;
const MIN_PESSOAS = 1;

const QUADRANTES = ['Estrela', 'Promessa', 'Problema', 'Risco'] as const;
type Quadrante = typeof QUADRANTES[number];

const QUADRANTE_DESC: Record<Quadrante, { sub: string; dot: string }> = {
  Estrela:  { sub: 'Vontade + Habilidade',     dot: 'bg-emerald-500' },
  Promessa: { sub: 'Vontade, sem habilidade',  dot: 'bg-sky-500' },
  Problema: { sub: 'Habilidade, sem vontade',  dot: 'bg-amber-500' },
  Risco:    { sub: 'Sem vontade, sem habilidade', dot: 'bg-rose-500' },
};

const PLACEHOLDERS: { nome: string; cargo: string; funcoes: string; hint: Quadrante }[] = [
  { nome: 'Diego',  cargo: 'Comercial sênior',         funcoes: 'Prospecta + fecha contratos B2B',                hint: 'Estrela'  },
  { nome: 'Camila', cargo: 'Coordenadora de operações', funcoes: 'Controla rotina, fornecedores e SLAs',          hint: 'Estrela'  },
  { nome: 'Bruno',  cargo: 'Comercial jr',             funcoes: 'Prospecção fria + apoio ao sênior (8m de casa)', hint: 'Promessa' },
  { nome: 'Márcio', cargo: 'Estoque sênior',           funcoes: 'Recebimento e inventário (desmotivado há 6m)',   hint: 'Problema' },
  { nome: 'Pedro',  cargo: 'Auxiliar admin',           funcoes: 'Contas a pagar + arquivo (5m, não engatou)',     hint: 'Risco'    },
];

interface Pessoa {
  nome: string;
  cargo: string;
  funcoes: string;
  quadrante: Quadrante | '';
}

function emptyPessoa(): Pessoa {
  return { nome: '', cargo: '', funcoes: '', quadrante: '' };
}

function hydratePessoas(fields: Record<string, unknown>): Pessoa[] {
  const list: Pessoa[] = [];
  for (let i = 1; i <= MAX_PESSOAS; i++) {
    const row = fields[`pessoa_${i}`];
    if (row && typeof row === 'object') {
      const r = row as Record<string, unknown>;
      const nome = typeof r.nome === 'string' ? r.nome : '';
      const cargo = typeof r.cargo === 'string' ? r.cargo : '';
      const funcoes = typeof r.funcoes === 'string' ? r.funcoes : '';
      const quadRaw = typeof r.quadrante === 'string' ? r.quadrante : '';
      const quadrante = (QUADRANTES as readonly string[]).includes(quadRaw)
        ? (quadRaw as Quadrante)
        : '';
      if (nome || cargo || funcoes || quadrante) list.push({ nome, cargo, funcoes, quadrante });
    }
  }
  return list.length > 0 ? list : [emptyPessoa()];
}

export function MatrizMaturidadeActivity() {
  const { data: def, isLoading: defLoading } = useActivityDefinition(ACTIVITY_KEY);
  const { data: existing } = useActivitySubmission(ACTIVITY_KEY);
  const saveMutation = useSaveActivitySubmission();
  const { toast } = useToast();
  const { isAtlasAdmin } = useAtlasRole();

  const [pessoas, setPessoas] = useState<Pessoa[]>([emptyPessoa()]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(true);

  useEffect(() => {
    if (!existing?.input) {
      setPessoas([emptyPessoa()]);
      setSavedAt(null);
      setIsEditing(true);
      return;
    }
    const inp = existing.input as { fields?: Record<string, unknown> };
    if (inp.fields && typeof inp.fields === 'object') {
      setPessoas(hydratePessoas(inp.fields));
      setSavedAt(existing.created_at);
      setIsEditing(false);
    }
  }, [existing]);

  const addPessoa = () => {
    setPessoas((prev) => (prev.length >= MAX_PESSOAS ? prev : [...prev, emptyPessoa()]));
  };
  const removePessoa = (idx: number) => {
    setPessoas((prev) => (prev.length <= MIN_PESSOAS ? prev : prev.filter((_, i) => i !== idx)));
  };
  const updatePessoa = (idx: number, patch: Partial<Pessoa>) => {
    setPessoas((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const filledPessoas = useMemo(
    () => pessoas.filter((p) => p.nome.trim() && p.quadrante),
    [pessoas],
  );
  const partialPessoas = useMemo(
    () =>
      pessoas
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => (p.nome.trim() && !p.quadrante) || (!p.nome.trim() && p.quadrante)),
    [pessoas],
  );

  const canSubmit =
    filledPessoas.length >= 1 && partialPessoas.length === 0;

  const handleSave = async () => {
    if (!def) return;
    if (!canSubmit) {
      toast({
        title: 'Falta completar a matriz',
        description:
          partialPessoas.length > 0
            ? `Pessoa ${partialPessoas[0].i + 1}: complete nome e quadrante.`
            : 'Adicione pelo menos 1 pessoa completa.',
        variant: 'destructive',
      });
      return;
    }
    const fields: Record<string, unknown> = {};
    filledPessoas.forEach((p, i) => {
      fields[`pessoa_${i + 1}`] = {
        nome: p.nome.trim(),
        cargo: p.cargo.trim(),
        funcoes: p.funcoes.trim(),
        quadrante: p.quadrante,
      };
    });
    try {
      const sub = await saveMutation.mutateAsync({
        activityKey: def.activity_key,
        day: def.day,
        blocoId: def.bloco_id,
        input: { fields },
      });
      setPessoas(hydratePessoas(fields));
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
          <Users className="w-4 h-4 text-primary" />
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
            Liste sua equipe direta (até {MAX_PESSOAS} pessoas) e classifique cada uma na
            Matriz de Maturidade (Vontade × Habilidade). Comece por 1 pessoa e use o botão
            <span className="font-semibold"> Adicionar pessoa </span>
            para incluir mais.
          </p>
        )}

        {/* Quadrante legend */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {QUADRANTES.map((q) => {
            const meta = QUADRANTE_DESC[q];
            return (
              <div key={q} className="rounded-md border border-border bg-muted/40 px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                  <p className="text-sm font-semibold text-foreground">{q}</p>
                </div>
                <p className="text-sm text-muted-foreground mt-0.5 leading-snug">{meta.sub}</p>
              </div>
            );
          })}
        </div>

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

        {/* Pessoas */}
        <div className="space-y-3">
          {pessoas.map((p, i) => {
            const placeholder = PLACEHOLDERS[i % PLACEHOLDERS.length];
            const canRemove = !submitted && pessoas.length > MIN_PESSOAS;
            return (
              <div
                key={i}
                className="rounded-lg border border-border/60 bg-muted/20 px-4 py-3 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground/80">Pessoa {i + 1}</p>
                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => removePessoa(i)}
                      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-destructive transition"
                      aria-label={`Remover Pessoa ${i + 1}`}
                    >
                      <X className="w-3.5 h-3.5" />
                      Remover
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground/80">Nome</label>
                    <Input
                      value={p.nome}
                      onChange={(e) => updatePessoa(i, { nome: e.target.value })}
                      placeholder={submitted ? '' : `Ex: ${placeholder.nome}`}
                      readOnly={submitted}
                      className={`text-sm ${submitted ? 'cursor-default opacity-95' : ''}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground/80">Cargo</label>
                    <Input
                      value={p.cargo}
                      onChange={(e) => updatePessoa(i, { cargo: e.target.value })}
                      placeholder={submitted ? '' : `Ex: ${placeholder.cargo}`}
                      readOnly={submitted}
                      className={`text-sm ${submitted ? 'cursor-default opacity-95' : ''}`}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground/80">Funções</label>
                  <Input
                    value={p.funcoes}
                    onChange={(e) => updatePessoa(i, { funcoes: e.target.value })}
                    placeholder={submitted ? '' : `Ex: ${placeholder.funcoes}`}
                    readOnly={submitted}
                    className={`text-sm ${submitted ? 'cursor-default opacity-95' : ''}`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground/80">Quadrante</label>
                  <div className="flex flex-wrap gap-2">
                    {QUADRANTES.map((q) => {
                      const selected = p.quadrante === q;
                      const meta = QUADRANTE_DESC[q];
                      return (
                        <button
                          key={q}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            !submitted &&
                            updatePessoa(i, { quadrante: selected ? '' : q })
                          }
                          className={[
                            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm transition',
                            selected
                              ? 'bg-primary border-primary text-primary-foreground font-semibold'
                              : 'bg-background border-border text-muted-foreground',
                            submitted ? 'cursor-default opacity-90' : 'hover:border-primary hover:text-foreground',
                          ].join(' ')}
                        >
                          <span className={`inline-block w-2 h-2 rounded-full ${meta.dot}`} />
                          {q}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {!submitted && pessoas.length < MAX_PESSOAS && (
          <Button
            type="button"
            variant="outline"
            onClick={addPessoa}
            className="gap-2"
          >
            <Plus className="w-4 h-4" />
            Adicionar pessoa ({pessoas.length}/{MAX_PESSOAS})
          </Button>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="text-sm text-muted-foreground">
            {savedAt ? (
              <span className="inline-flex items-center gap-1 text-primary">
                <Check className="w-3.5 h-3.5" />
                Enviado · {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
              </span>
            ) : canSubmit ? (
              <span>Pronto para enviar — {filledPessoas.length} pessoa(s) classificada(s).</span>
            ) : (
              <span>
                {partialPessoas.length > 0
                  ? `Pessoa ${partialPessoas[0].i + 1}: complete nome e quadrante`
                  : 'Adicione pelo menos 1 pessoa completa'}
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
