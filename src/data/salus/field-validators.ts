// Pulso activity field-level validators. Each function returns an error
// message (string) when the value is invalid, or `null` when it's accepted.
// Mirrors the maestro/cadastro pattern (validateEmpresa, validateProduct…).
//
// Empty values are NOT validated here — the structured form already enforces
// "all fields required" before submit; validators only run on non-empty
// values so users see a helpful nudge as they type / before sending.

import type { SalusValidatorName } from './activity-fields';

// ─── quadrante_eisenhower ───────────────────────────────────────────────
//
// Accepts Q1 / Q2 / Q3 / Q4 (with or without the "Q" prefix, case-insensitive)
// or the long form of any quadrante name (Fazer Agora / Planejar / Delegar /
// Eliminar). Anything else returns a corrective message.

const QUADRANTE_TOKENS: Record<string, string> = {
  q1: 'Q1', '1': 'Q1', 'fazer agora': 'Q1', 'urgente importante': 'Q1',
  q2: 'Q2', '2': 'Q2', planejar: 'Q2', estrategico: 'Q2', estratégico: 'Q2',
  q3: 'Q3', '3': 'Q3', delegar: 'Q3',
  q4: 'Q4', '4': 'Q4', eliminar: 'Q4',
};

function normalizeQuadrante(raw: string): string | null {
  const key = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) return null;
  // Direct match
  if (QUADRANTE_TOKENS[key]) return QUADRANTE_TOKENS[key];
  // Starts-with match — captures values like "Q2 — quero…" or "Q1 (crises)"
  for (const tok of Object.keys(QUADRANTE_TOKENS)) {
    if (key.startsWith(tok + ' ') || key.startsWith(tok + ',') || key.startsWith(tok + '—')) {
      return QUADRANTE_TOKENS[tok];
    }
  }
  return null;
}

function validateQuadranteEisenhower(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (normalizeQuadrante(v)) return null;
  return 'Informe o quadrante (Q1, Q2, Q3 ou Q4) — ou o nome (Planejar, Delegar, Eliminar, Fazer Agora).';
}

// ─── quadrante_dono ─────────────────────────────────────────────────────
//
// Accepts one of the 4 modos of the Quadrante do Dono framework:
// Operacional / Tático / Estratégico / Visionário (case- and accent-insensitive,
// tolerates the parenthetical "faz / coordena / decide / cria" suffix).

const QUADRANTE_DONO_TOKENS: Record<string, string> = {
  operacional: 'Operacional',
  faz: 'Operacional',
  tatico: 'Tático', 'tático': 'Tático',
  coordena: 'Tático',
  estrategico: 'Estratégico', 'estratégico': 'Estratégico',
  decide: 'Estratégico',
  visionario: 'Visionário', 'visionário': 'Visionário',
  cria: 'Visionário',
};

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function normalizeQuadranteDono(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  // Direct match (with or without accents)
  if (QUADRANTE_DONO_TOKENS[trimmed]) return QUADRANTE_DONO_TOKENS[trimmed];
  const noAccents = stripAccents(trimmed);
  if (QUADRANTE_DONO_TOKENS[noAccents]) return QUADRANTE_DONO_TOKENS[noAccents];
  // Starts-with — captures "Estratégico — quero migrar para…" etc.
  for (const tok of Object.keys(QUADRANTE_DONO_TOKENS)) {
    if (
      noAccents === tok ||
      noAccents.startsWith(tok + ' ') ||
      noAccents.startsWith(tok + ',') ||
      noAccents.startsWith(tok + '—') ||
      noAccents.startsWith(tok + '(')
    ) {
      return QUADRANTE_DONO_TOKENS[tok];
    }
  }
  return null;
}

function validateQuadranteDono(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (normalizeQuadranteDono(v)) return null;
  return 'Informe um dos 4 modos: Operacional, Tático, Estratégico ou Visionário.';
}

// ─── Registry ───────────────────────────────────────────────────────────

const VALIDATORS: Record<SalusValidatorName, (v: string) => string | null> = {
  quadrante_eisenhower: validateQuadranteEisenhower,
  quadrante_dono: validateQuadranteDono,
};

/**
 * Run a named validator. Returns an error message (string) or null when the
 * value is acceptable. Empty values are treated as "no error" here — the
 * required-fields check (findEmptyFieldLabels) handles emptiness separately.
 */
export function runFieldValidator(name: SalusValidatorName, value: string): string | null {
  const fn = VALIDATORS[name];
  if (!fn) return null;
  return fn(value);
}
