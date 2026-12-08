import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Loader2, Sparkles, Check, Pencil, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  useActivityDefinition,
  useActivitySubmission,
  useSaveActivitySubmission,
} from '@/hooks/atlas/useAtlasActivity';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';
import { ATLAS_CUSTOM_ACTIVITIES } from './activities/registry';
import {
  ATLAS_ACTIVITY_FIELDS,
  type AtlasActivitySchema,
  type AtlasField,
} from '@/data/atlas/activity-fields';
import { runFieldValidator } from '@/data/atlas/field-validators';
import { SkeletonLines } from "@/components/shared/Skeletons";

/**
 * Generic Atlas activity component. Routes every Atlas activity through here.
 *
 * Two render paths:
 *   1) custom-component registry (Essenciais bespoke UIs)
 *   2) generic aplique form:
 *      - if ATLAS_ACTIVITY_FIELDS has a schema for this key, render the
 *        structured form (text / textarea / percent / currency / choice / row)
 *        and persist as input.fields = { [key]: value, ... }
 *      - otherwise fall back to a single free-text textarea (input.text)
 */
interface AtlasActivityProps {
  activityKey: string;
}

export function AtlasActivity({ activityKey }: AtlasActivityProps) {
  const Custom = ATLAS_CUSTOM_ACTIVITIES[activityKey];
  if (Custom) return <Custom />;
  return <GenericAtlasActivity activityKey={activityKey} />;
}

function GenericAtlasActivity({ activityKey }: AtlasActivityProps) {
  const { data: def, isLoading, isFetched } = useActivityDefinition(activityKey);

  if (isLoading) {
    return (
      <div className="p-5">
        <SkeletonLines lines={4} label="Carregando atividade" />
      </div>
    );
  }
  // Definition fetched but missing — stale reference in program.ts. Collapse.
  if (isFetched && !def) return null;
  if (!def) return null;

  const schema = ATLAS_ACTIVITY_FIELDS[def.activity_key] as AtlasActivitySchema | undefined;
  if (schema && schema.fields.length > 0) {
    return <StructuredApliqueActivity def={def} schema={schema} />;
  }
  return <FreeTextApliqueActivity def={def} />;
}

// ─── Helpers ────────────────────────────────────────────────────────────

type FieldValues = Record<string, string | Record<string, string>>;

function flattenFieldKeys(fields: AtlasField[]): string[] {
  const keys: string[] = [];
  for (const f of fields) {
    if (f.type === 'row' && f.subfields) {
      for (const sf of f.subfields) keys.push(`${f.key}.${sf.key}`);
    } else {
      keys.push(f.key);
    }
  }
  return keys;
}

function readNestedString(values: FieldValues, key: string): string {
  if (key.includes('.')) {
    const [outer, inner] = key.split('.', 2);
    const row = values[outer];
    if (row && typeof row === 'object') return (row as Record<string, string>)[inner] ?? '';
    return '';
  }
  const v = values[key];
  return typeof v === 'string' ? v : '';
}

function writeNestedString(values: FieldValues, key: string, value: string): FieldValues {
  if (key.includes('.')) {
    const [outer, inner] = key.split('.', 2);
    const prev = (values[outer] && typeof values[outer] === 'object') ? values[outer] as Record<string, string> : {};
    return { ...values, [outer]: { ...prev, [inner]: value } };
  }
  return { ...values, [key]: value };
}

function hasAnyContent(values: FieldValues): boolean {
  return Object.values(values).some((v) => {
    if (typeof v === 'string') return v.trim().length > 0;
    if (v && typeof v === 'object') {
      return Object.values(v).some((s) => typeof s === 'string' && s.trim().length > 0);
    }
    return false;
  });
}

/**
 * Returns the list of empty top-level field LABELS. A `row` field is empty if
 * any sub-field is empty (every column must be filled). Used to block submit
 * until every field has content.
 */
function findEmptyFieldLabels(fields: AtlasField[], values: FieldValues): string[] {
  const empty: string[] = [];
  for (const f of fields) {
    if (f.optional) continue;
    if (f.type === 'row' && f.subfields) {
      for (const sf of f.subfields) {
        const v = readNestedString(values, `${f.key}.${sf.key}`);
        if (!v.trim()) {
          empty.push(`${f.label} · ${sf.label}`);
        }
      }
    } else {
      const v = readNestedString(values, f.key);
      if (!v.trim()) empty.push(f.label);
    }
  }
  return empty;
}

/**
 * Walks every field (including sub-fields) and runs its `validate` rule.
 * Returns a map of `dottedKey → errorMessage`. Empty entries mean "valid".
 */
function runFieldValidators(
  fields: AtlasField[],
  values: FieldValues,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const visit = (field: AtlasField, parentKey?: string) => {
    const fullKey = parentKey ? `${parentKey}.${field.key}` : field.key;
    if (field.type === 'row' && field.subfields) {
      for (const sf of field.subfields) visit(sf, field.key);
      return;
    }
    if (!field.validate) return;
    const value = readNestedString(values, fullKey);
    const err = runFieldValidator(field.validate, value);
    if (err) errors[fullKey] = err;
  };
  for (const f of fields) visit(f);
  return errors;
}

// ─── Structured aplique (schema-driven) ─────────────────────────────────

function StructuredApliqueActivity({
  def,
  schema,
}: {
  def: NonNullable<ReturnType<typeof useActivityDefinition>['data']>;
  schema: AtlasActivitySchema;
}) {
  const { data: existing } = useActivitySubmission(def.activity_key);
  const saveMutation = useSaveActivitySubmission();
  const { toast } = useToast();
  const { isAtlasAdmin } = useAtlasRole();
  const [values, setValues] = useState<FieldValues>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  // Once a submission exists, lock the form to a read-only view; admins can
  // flip back into edit mode via the "Refazer" button.
  const [isEditing, setIsEditing] = useState(true);
  // Addable optional fields the user has explicitly revealed via the
  // "+ Adicionar" button. Fields with existing content auto-reveal via the
  // derived `revealedAddable` set below.
  const [revealedAddable, setRevealedAddable] = useState<Set<string>>(new Set());

  // Hydrate from existing submission. We accept two shapes:
  //   - new: input.fields = { key: val | { sub: val } }
  //   - legacy: input.text = '...' (one free-text answer) — dropped into the
  //             first text/textarea field as a best-effort migration.
  // When `existing` becomes null (row deleted out-of-band by an admin reset)
  // we also clear local state so the form flips back to its editable shape.
  useEffect(() => {
    if (!existing?.input) {
      setValues({});
      setSavedAt(null);
      setIsEditing(true);
      setRevealedAddable(new Set());
      return;
    }
    const inp = existing.input as { fields?: FieldValues; text?: string };
    if (inp.fields && typeof inp.fields === 'object') {
      setValues(inp.fields);
      setSavedAt(existing.created_at);
      setIsEditing(false);
      setRevealedAddable(new Set());
      return;
    }
    if (typeof inp.text === 'string') {
      // best-effort: drop into first text-shaped field
      const firstFlat = schema.fields.find((f) => f.type !== 'row');
      if (firstFlat) {
        setValues({ [firstFlat.key]: inp.text });
        setSavedAt(existing.created_at);
        setIsEditing(false);
        setRevealedAddable(new Set());
      }
    }
  }, [existing, schema]);

  const handleChange = (key: string, value: string) =>
    setValues((prev) => writeNestedString(prev, key, value));

  const allKeys = useMemo(() => flattenFieldKeys(schema.fields), [schema]);

  // Live sum for the optional sumValidator constraint.
  const sumState = useMemo(() => {
    const v = schema.sumValidator;
    if (!v) return null;
    let sum = 0;
    let anyFilled = false;
    for (const k of v.keys) {
      const raw = readNestedString(values, k);
      if (raw.trim().length > 0) {
        anyFilled = true;
        const n = Number(raw.replace(',', '.'));
        if (!Number.isNaN(n)) sum += n;
      }
    }
    return { sum, expected: v.expected, label: v.label ?? 'Total', anyFilled, ok: anyFilled && sum === v.expected };
  }, [schema.sumValidator, values]);

  const sumBlocksSave = sumState !== null && sumState.anyFilled && !sumState.ok;
  const emptyLabels = useMemo(
    () => findEmptyFieldLabels(schema.fields, values),
    [schema.fields, values],
  );
  const allFilled = emptyLabels.length === 0;
  const fieldErrors = useMemo(
    () => runFieldValidators(schema.fields, values),
    [schema.fields, values],
  );
  const firstFieldError = Object.entries(fieldErrors)[0];
  const validatorBlocksSave = Boolean(firstFieldError);

  const handleSave = async () => {
    if (!allFilled) {
      toast({
        title: 'Preencha todos os campos antes de enviar.',
        description:
          emptyLabels.length <= 3
            ? `Falta: ${emptyLabels.join(', ')}.`
            : `Faltam ${emptyLabels.length} campos.`,
        variant: 'destructive',
      });
      return;
    }
    if (firstFieldError) {
      toast({
        title: 'Corrija o campo antes de enviar',
        description: firstFieldError[1],
        variant: 'destructive',
      });
      return;
    }
    if (sumState && sumState.anyFilled && !sumState.ok) {
      toast({
        title: `${sumState.label} deve somar ${sumState.expected}`,
        description: `Hoje está em ${sumState.sum}. Ajuste os valores antes de enviar.`,
        variant: 'destructive',
      });
      return;
    }
    try {
      const sub = await saveMutation.mutateAsync({
        activityKey: def.activity_key,
        day: def.day,
        blocoId: def.bloco_id,
        input: { fields: values },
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

  const submitted = !isEditing && Boolean(savedAt);

  return (
    <div className={`p-5 space-y-4 ${submitted ? 'bg-primary/5' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold text-foreground">{def.title}</h4>
          {schema.instructions && (
            <p className="mt-2 text-sm text-foreground/85 leading-relaxed">{schema.instructions}</p>
          )}
        </div>
        {submitted && (
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/40 px-3 py-1 text-sm font-semibold text-primary uppercase tracking-wide">
            <Check className="w-3.5 h-3.5" />
            Enviado
          </span>
        )}
      </div>

      {submitted && savedAt && (
        <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary">
          <Check className="w-4 h-4 shrink-0" />
          <span>
            Suas respostas foram enviadas ao Atlas em{' '}
            <span className="font-semibold">
              {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
            . Os campos abaixo refletem o que você enviou.
          </span>
        </div>
      )}

      <div className="space-y-3">
        {schema.fields.map((f) => {
          if (f.addable) {
            const hasContent = readNestedString(values, f.key).trim().length > 0;
            const revealed = hasContent || revealedAddable.has(f.key);
            if (!revealed) {
              // Hide the field in read-only view; in edit mode, render an
              // "+ Adicionar …" button that reveals the input on click.
              if (submitted) return null;
              return (
                <Button
                  key={f.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-foreground/80"
                  onClick={() =>
                    setRevealedAddable((prev) => {
                      const next = new Set(prev);
                      next.add(f.key);
                      return next;
                    })
                  }
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar {f.label}
                </Button>
              );
            }
          }
          return (
            <FieldRenderer
              key={f.key}
              field={f}
              values={values}
              onChange={handleChange}
              errors={fieldErrors}
              readOnly={submitted}
            />
          );
        })}
      </div>

      {sumState && !submitted && (
        <div
          className={[
            'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium',
            sumState.anyFilled
              ? sumState.ok
                ? 'bg-primary/15 text-primary border border-primary/40'
                : 'bg-destructive/10 text-destructive border border-destructive/40'
              : 'bg-muted text-muted-foreground border border-border',
          ].join(' ')}
        >
          <span>{sumState.label}:</span>
          <span className="font-bold tabular-nums">{sumState.sum}</span>
          <span className="opacity-70">/ {sumState.expected}</span>
          {sumState.anyFilled && !sumState.ok && (
            <span className="opacity-80">· falta {sumState.expected - sumState.sum}</span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="text-sm text-muted-foreground">
          {savedAt ? (
            <span className="inline-flex items-center gap-1 text-primary">
              <Check className="w-3.5 h-3.5" />
              Enviado · {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
          ) : (
            <span>
              {allFilled
                ? 'Pronto para enviar'
                : `${emptyLabels.length} ${emptyLabels.length === 1 ? 'campo restante' : 'campos restantes'}`}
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
            disabled={saveMutation.isPending || sumBlocksSave || validatorBlocksSave || !allFilled}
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
  );
}

// ─── Per-field renderer ────────────────────────────────────────────────

function FieldRenderer({
  field,
  values,
  onChange,
  errors,
  readOnly,
}: {
  field: AtlasField;
  values: FieldValues;
  onChange: (key: string, value: string) => void;
  errors: Record<string, string>;
  readOnly?: boolean;
}) {
  if (field.type === 'row' && field.subfields) {
    const renderSub = (sf: AtlasField) => {
      const k = `${field.key}.${sf.key}`;
      return (
        <FlatField
          key={k}
          field={sf}
          value={readNestedString(values, k)}
          onChange={(v) => onChange(k, v)}
          error={errors[k]}
          readOnly={readOnly}
          compact
        />
      );
    };
    if (field.layout === 'stacked') {
      // Renders subfields in declaration order. Textareas always span the
      // full width; consecutive non-textarea subfields are grouped into a
      // compact row above/below them. Visual order follows the subfields
      // array — e.g. "intensity pills first, then justification textarea"
      // for 5 Forças, or "description first, then dropdowns" for matriz
      // de delegação.
      type Group = { kind: 'textarea'; item: AtlasField } | { kind: 'inline'; items: AtlasField[] };
      const groups: Group[] = [];
      for (const sf of field.subfields) {
        if (sf.type === 'textarea') {
          groups.push({ kind: 'textarea', item: sf });
        } else {
          const last = groups[groups.length - 1];
          if (last && last.kind === 'inline') last.items.push(sf);
          else groups.push({ kind: 'inline', items: [sf] });
        }
      }
      return (
        <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-3 space-y-3">
          <p className="text-sm font-semibold text-foreground/80">{field.label}{field.optional ? ' (opcional)' : ''}</p>
          {field.helpText && (
            <p className="text-xs text-muted-foreground -mt-2">{field.helpText}</p>
          )}
          {groups.map((g, idx) =>
            g.kind === 'textarea' ? (
              <div key={idx}>{renderSub(g.item)}</div>
            ) : (
              <div
                key={idx}
                className={`grid grid-cols-1 gap-2 ${g.items.length > 1 ? 'sm:grid-cols-2' : ''}`}
              >
                {g.items.map(renderSub)}
              </div>
            ),
          )}
        </div>
      );
    }
    return (
      <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-3 space-y-2">
        <p className="text-sm font-semibold text-foreground/80">{field.label}{field.optional ? ' (opcional)' : ''}</p>
        {field.helpText && (
          <p className="text-xs text-muted-foreground -mt-1">{field.helpText}</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {field.subfields.map(renderSub)}
        </div>
      </div>
    );
  }
  return (
    <FlatField
      field={field}
      value={readNestedString(values, field.key)}
      onChange={(v) => onChange(field.key, v)}
      error={errors[field.key]}
      readOnly={readOnly}
    />
  );
}

function FlatField({
  field,
  value,
  onChange,
  compact,
  error,
  readOnly,
}: {
  field: AtlasField;
  value: string;
  onChange: (v: string) => void;
  compact?: boolean;
  error?: string;
  readOnly?: boolean;
}) {
  if (field.type === 'select' && field.options) {
    return (
      <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
        <label className="text-sm font-medium text-foreground/80">{field.label}{field.optional ? ' (opcional)' : ''}</label>
        {field.helpText && (
          <p className="text-xs text-muted-foreground -mt-0.5">{field.helpText}</p>
        )}
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={readOnly}
          aria-readonly={readOnly}
          className={[
            'w-full h-9 rounded-md border border-input bg-background px-3 text-sm',
            'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0',
            value ? 'text-foreground' : 'text-muted-foreground',
            readOnly ? 'cursor-default opacity-90' : '',
          ].join(' ')}
        >
          <option value="" disabled>
            {field.placeholder ?? 'Selecione…'}
          </option>
          {field.options.map((opt) => (
            <option key={opt} value={opt} className="text-foreground">
              {opt}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (field.type === 'choice' && field.options) {
    return (
      <div className="space-y-1.5">
        <label className={`text-sm font-medium text-foreground/80 ${compact ? '' : ''}`}>
          {field.label}{field.optional ? ' (opcional)' : ''}
        </label>
        {field.helpText && (
          <p className="text-xs text-muted-foreground -mt-0.5">{field.helpText}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {field.options.map((opt) => {
            const selected = value === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={readOnly}
                onClick={() => !readOnly && onChange(selected ? '' : opt)}
                className={[
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm transition',
                  selected
                    ? 'bg-primary border-primary text-primary-foreground font-semibold'
                    : 'bg-background border-border text-muted-foreground',
                  readOnly ? 'cursor-default opacity-90' : 'hover:border-primary hover:text-foreground',
                ].join(' ')}
              >
                <span
                  className={`inline-block w-3 h-3 rounded-sm border ${selected ? 'bg-primary-foreground border-primary-foreground' : 'border-muted-foreground/50'}`}
                />
                {opt}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const isTextarea = field.type === 'textarea';
  const isPercent = field.type === 'percent';
  const isCurrency = field.type === 'currency';
  const isInteger = field.type === 'integer';
  const isNumeric = isPercent || isCurrency || isInteger;

  // Numeric enforcement: strip anything that isn't digits or a single decimal
  // separator (`.` or `,`). For percent, also clamp to 0-100. For integer,
  // digits only (no separators) clamped to 1-10.
  const handleNumericChange = (raw: string) => {
    if (isInteger) {
      let clean = raw.replace(/[^0-9]/g, '');
      if (clean !== '') {
        const n = Number(clean);
        if (Number.isFinite(n) && n > 10) clean = '10';
      }
      onChange(clean);
      return;
    }
    let clean = raw.replace(/[^0-9.,]/g, '');
    // collapse multiple separators to the first one
    const firstSep = clean.search(/[.,]/);
    if (firstSep !== -1) {
      const head = clean.slice(0, firstSep + 1);
      const tail = clean.slice(firstSep + 1).replace(/[.,]/g, '');
      clean = head + tail;
    }
    if (isPercent && clean !== '') {
      const n = Number(clean.replace(',', '.'));
      if (Number.isFinite(n) && n > 100) clean = '100';
    }
    onChange(clean);
  };

  const invalid = Boolean(error);
  const errorRingClass = invalid
    ? 'border-destructive focus-visible:ring-destructive/40'
    : '';

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <label className="text-sm font-medium text-foreground/80">{field.label}{field.optional ? ' (opcional)' : ''}</label>
      {field.helpText && (
        <p className="text-xs text-muted-foreground -mt-0.5">{field.helpText}</p>
      )}
      {isTextarea ? (
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={compact ? 2 : 3}
          placeholder={readOnly ? '' : (field.placeholder ?? '')}
          readOnly={readOnly}
          aria-readonly={readOnly}
          className={`text-sm ${errorRingClass} ${readOnly ? 'cursor-default opacity-95' : ''}`}
        />
      ) : (
        <div className="relative">
          {isCurrency && (
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">
              R$
            </span>
          )}
          <Input
            value={value}
            onChange={(e) => (isNumeric ? handleNumericChange(e.target.value) : onChange(e.target.value))}
            inputMode={isInteger ? 'numeric' : isNumeric ? 'decimal' : 'text'}
            pattern={isInteger ? '[0-9]*' : isNumeric ? '[0-9]*[.,]?[0-9]*' : undefined}
            placeholder={readOnly ? '' : (field.placeholder ?? '')}
            aria-invalid={invalid || undefined}
            readOnly={readOnly}
            aria-readonly={readOnly}
            className={`text-sm ${isCurrency ? 'pl-8' : ''} ${isPercent ? 'pr-8' : ''} ${errorRingClass} ${readOnly ? 'cursor-default opacity-95' : ''}`}
          />
          {isPercent && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">
              %
            </span>
          )}
        </div>
      )}
      {invalid && (
        <p className="text-sm text-destructive leading-snug">{error}</p>
      )}
    </div>
  );
}

// ─── Free-text fallback (no schema in ATLAS_ACTIVITY_FIELDS) ───────────

function FreeTextApliqueActivity({
  def,
}: {
  def: NonNullable<ReturnType<typeof useActivityDefinition>['data']>;
}) {
  const { data: existing } = useActivitySubmission(def.activity_key);
  const saveMutation = useSaveActivitySubmission();
  const { toast } = useToast();
  const { isAtlasAdmin } = useAtlasRole();
  const [text, setText] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(true);

  useEffect(() => {
    if (existing?.input && typeof (existing.input as { text?: string }).text === 'string') {
      setText((existing.input as { text: string }).text);
      setSavedAt(existing.created_at);
      setIsEditing(false);
    } else if (!existing) {
      // Row deleted (e.g. admin reset). Flip back to editable empty state.
      setText('');
      setSavedAt(null);
      setIsEditing(true);
    }
  }, [existing]);

  const handleSave = async () => {
    if (!text.trim()) {
      toast({ title: 'Escreva algo antes de enviar.', variant: 'destructive' });
      return;
    }
    try {
      const sub = await saveMutation.mutateAsync({
        activityKey: def.activity_key,
        day: def.day,
        blocoId: def.bloco_id,
        input: { text },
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

  // ── Read-only mode ─────────────────────────────────────────────────
  if (!isEditing && savedAt) {
    return (
      <div className="p-5 space-y-3 bg-primary/5">
        <div className="flex items-start justify-between gap-3">
          <h4 className="text-base font-semibold text-foreground">{def.title}</h4>
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/40 px-3 py-1 text-sm font-semibold text-primary uppercase tracking-wide">
            <Check className="w-3.5 h-3.5" />
            Enviado
          </span>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary">
          <Check className="w-4 h-4 shrink-0" />
          <span>
            Sua resposta foi enviada ao Atlas em{' '}
            <span className="font-semibold">
              {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
            .
          </span>
        </div>
        <Textarea
          value={text}
          readOnly
          aria-readonly
          rows={6}
          className="text-sm cursor-default opacity-95"
        />
        {isAtlasAdmin && (
          <div className="flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditing(true)}
              className="gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              Refazer
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-5 space-y-3">
      <div>
        <h4 className="text-base font-semibold text-foreground">{def.title}</h4>
      </div>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder="Escreva sua resposta aqui…"
        className="text-sm"
      />
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          {savedAt ? (
            <span className="inline-flex items-center gap-1 text-primary">
              <Check className="w-3.5 h-3.5" />
              Enviado · {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
          ) : (
            'Não enviado ainda'
          )}
        </div>
        <Button onClick={handleSave} disabled={saveMutation.isPending || !text.trim()} size="sm" className="gap-1.5">
          {saveMutation.isPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          Enviar ao Atlas
        </Button>
      </div>
    </div>
  );
}
