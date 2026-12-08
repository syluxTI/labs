// ─────────────────────────────────────────────────────────────────────────────
// Atlas Supabase schema — typed surface for the admin pages and enrollment
// flow. Mirrors the relevant slice of MaestroDatabase. Other Atlas hooks use
// supabase.schema('atlas' as never).from('…' as never), so adding new tables
// here is opt-in; only the modules that need types import AtlasDatabase.
// ─────────────────────────────────────────────────────────────────────────────

export type AtlasAppRole = 'student' | 'admin';

export interface AtlasEnrollmentEvent {
  id: string;
  slug: string;
  name: string;
  access_code: string;
  active: boolean;
  venue_name: string | null;
  latitude: number | null;
  longitude: number | null;
  radius_meters: number | null;
  created_at: string;
  created_by: string | null;
}

export interface AtlasEventEnrollment {
  user_id: string;
  event_id: string;
  enrolled_at: string;
}

export interface AtlasDatabase {
  atlas: {
    Tables: {
      enrollment_events: {
        Row: AtlasEnrollmentEvent;
        Insert: {
          id?: string;
          slug: string;
          name: string;
          access_code: string;
          active?: boolean;
          venue_name?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          radius_meters?: number | null;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          access_code?: string;
          active?: boolean;
          venue_name?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          radius_meters?: number | null;
          created_at?: string;
          created_by?: string | null;
        };
      };
      event_enrollments: {
        Row: AtlasEventEnrollment;
        Insert: Omit<AtlasEventEnrollment, 'enrolled_at'> & { enrolled_at?: string };
        Update: Partial<AtlasEventEnrollment>;
      };
    };
    Enums: {
      app_role: AtlasAppRole;
    };
    Functions: {
      has_active_event: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      validate_active_event_code: {
        Args: { p_code: string };
        Returns: boolean;
      };
      revoke_event_users_access: {
        Args: { p_event_id: string };
        Returns: number;
      };
      restore_event_users_access: {
        Args: { p_event_id: string };
        Returns: number;
      };
      revoke_user_access: {
        Args: { p_user_id: string };
        Returns: number;
      };
    };
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-day output document shape — stored as the `output` JSON of the
// sentinel atlas.activity_submissions row whose activity_key is
// 'atlas-dia-output'. The PDF renderer (DayOutputPdf) reads this shape
// directly.
//
// The per-bloco version (`AtlasBlocoOutput`, edge function
// `atlas-bloco-output`) was retired in favour of this consolidated day
// document. See plan: temp/atlas-block-docs/PLAN.md (or the project plan).

export interface AtlasOutputEmpresa {
  nome: string;
  segmento: string | null;
  empresario: string | null;
  produto: string | null;
  anos_mercado: number | null;
  funcionarios: number | null;
  dores: string | null;
}

/** A single content block inside an activity recap. The LLM picks blocks from
 *  this catalogue based on the activity's shape — see `use_blocks` per brief
 *  in `supabase/functions/atlas-dia-output/index.ts`. The PDF renders each
 *  block with a dedicated visual treatment. */
export type ActivityRecapBlock =
  | {
      kind: 'numeros';
      itens: Array<{
        label: string;
        valor: string;
        /** Optional traffic-light tint. */
        cor?: 'verde' | 'amarelo' | 'vermelho';
        /** Optional short footnote (e.g. gap vs target). */
        nota?: string;
      }>;
    }
  | {
      kind: 'quadrantes';
      itens: Array<{
        rotulo: string;
        subtitulo?: string;
        itens: string[];
      }>;
    }
  | {
      kind: 'tabela';
      headers: string[];
      rows: string[][];
    }
  | {
      kind: 'lista';
      itens: Array<{
        titulo: string;
        detalhe?: string;
        /** Optional source pointer rendered as a muted tag. */
        ref?: string;
      }>;
    }
  | {
      kind: 'cadeia';
      passos: string[];
      causa_raiz: string;
    }
  | {
      kind: 'destaque';
      texto: string;
      /** Hint for visual treatment: `aluno` = verbatim quote, `composto` = AI-composed. */
      autor?: 'aluno' | 'composto';
      contexto?: string;
    }
  | {
      kind: 'comparacao';
      antes: { rotulo: string; valor: string };
      depois: { rotulo: string; valor: string };
      gap?: string;
    }
  | {
      kind: 'prose';
      texto: string;
    };

export interface AtlasOutputAtividade {
  activity_key: string;
  titulo: string;
  /** New per-activity recap shape (Day 1 redesign). One assertive sentence
   *  naming the framework and the student's biggest finding. Always present
   *  on the new shape; absent on legacy rows. */
  headline?: string;
  /** Per-activity content blocks chosen from the catalogue. Length flexes by
   *  activity (1-3 typical). New shape only. */
  blocks?: ActivityRecapBlock[];
  /** 1-3 sentences of consultant reading (cross-bloco coherence). New shape only. */
  leitura_critica?: string;
  /** One verb-led sentence linking to the next bloco / plan. New shape only. */
  proximo_passo?: string;
  /** Legacy single-paragraph fallback. Still emitted by the LLM for activity
   *  keys that haven't been migrated to the structured shape (e.g. Day 3).
   *  Renderer prefers the structured fields when present. */
  output_text?: string;
}

/** One bloco's recap inside a day document. */
export interface AtlasDiaBlocoRecap {
  bloco_id: number;
  titulo: string;
  /** 1-2 sentence summary of the bloco's outcome. */
  resumo_curto: string;
  /** Aligned 1:1 with the bloco's aplique-agora exercises. */
  atividades: AtlasOutputAtividade[];
}

/** A single weekly entregavel inside the 30-day plan. Mirrors
 *  Maestro `PlanejamentoEntregavel` so we can lift the visual treatment
 *  from `PlanejamentoPdf` with minimal adaptation. */
export interface AtlasEntregavel {
  titulo: string;
  /** Source pointer — "[d1-b1] Tríade do Tempo" or "activity_key:d1-b3-bmc". */
  referencia: string;
  /** Role/person responsible. */
  owner: string;
  horas: number;
  criterio_aceite: string;
}

export interface AtlasSemana {
  numero: 1 | 2 | 3 | 4;
  /** Theme like "Fundação", "Ativação", "Escala", "Lançamento". */
  tema: string;
  /** Day range label, e.g. "Dias 1-7". */
  dias: string;
  /** Motivational/strategic tagline for the week. */
  frase_tema: string;
  /** 3-5 deliverables per week. */
  entregaveis: AtlasEntregavel[];
  destaque: { titulo: string; detalhe: string };
  /** Primary metric tracked through the week. */
  kpi_semanal: string;
}

export type AtlasPrioridadeTag =
  | 'estrategia'
  | 'execucao'
  | 'pessoas'
  | 'financeiro'
  | 'cultura'
  | 'comercial';

export interface AtlasPrioridade {
  tag: AtlasPrioridadeTag;
  titulo: string;
  porque: string;
  impacto_esperado: string;
  risco_de_nao_agir: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Atlas Planejamento — capstone "Plano de 30 Dias dos 3 Dias Focus".
// Sentinel row in atlas.activity_submissions: activity_key='atlas-planejamento',
// day=0, bloco_id=0. Mirrors the maestro-planejamento pattern (3 parallel
// Claude tool calls merged into one consolidated output) but with Atlas-flavored
// sections: Liderança/Sucessão, Cultura, Saúde do Empresário, Finanças, JTBD,
// in addition to the Marca/Comercial that Day 2 shares with Maestro.
//
// Persisted via `supabase/functions/atlas-planejamento/index.ts`.

/** Input is always empty `{}` — the edge function harvests every source
 *  submission from atlas.activity_submissions (D1+D3) and
 *  maestro.activity_submissions (D2) server-side. */
export type AtlasPlanejamentoInput = Record<string, never>;

export interface AtlasPlanejamentoDiagnostico {
  /** Exactly 3 parágrafos — Tempo+Liderança, Marca+Comercial, Finanças+Cultura+Saúde. */
  paragrafos: string[];
  /** Uma frase com a aposta central dos 30 dias. */
  grande_aposta: string;
  /** 3 instruções de como o aluno deve usar este Planejamento no dia-a-dia. */
  como_usar: string[];
}

export interface AtlasPlanejamentoMarcaUmaPagina {
  missao: string;
  visao: string;
  valores: Array<{ nome: string; explicacao: string }>;
  golden_circle: { por_que: string; como: string; o_que: string };
  posicionamento: string;
  diferenciacao_principal: { forma: string; descricao: string };
  tom_de_voz_sintese: string;
  palavras_sempre: string[];
  palavras_nunca: string[];
  icp: { segmento: string; faixa: string; decisor: string; dor_principal: string };
}

export interface AtlasPlanejamentoLiderancaSucessao {
  /** 1 frase com a leitura do time (Matriz de Maturidade do D1 B5). */
  leitura_time: string;
  /** Distribuição em Estrelas / Promessas / Problemas / Riscos. */
  matriz: { estrelas: string[]; promessas: string[]; problemas: string[]; riscos: string[] };
  /** Cargos críticos com nível de sucessão N1/N2/N3. */
  sucessao: Array<{ cargo: string; sucessor: string; nivel: 'N1' | 'N2' | 'N3'; vulnerabilidade: string }>;
  /** Próximo movimento de delegação ou contratação para fechar a vulnerabilidade #1. */
  proximo_movimento: string;
}

export interface AtlasPlanejamentoCulturaRituais {
  /** Diagnóstico declarada-vs-vivida em 1-2 frases. */
  diagnostico: string;
  /** Avaliação 1-10 dos 4 elementos (Valores / Rituais / Símbolos / Comportamentos). */
  quatro_elementos: Array<{ elemento: string; nota: number; observacao: string }>;
  /** Rituais auditados — existem / funcionam / faltam. */
  rituais: Array<{ ritual: string; estado: 'existe' | 'funciona' | 'falta'; nota: string }>;
  /** Próxima ação cultural para os 30 dias. */
  proxima_acao: string;
}

export interface AtlasPlanejamentoSaudeEmpresario {
  /** Total de sinais críticos da Síndrome do Empresário (0–7). */
  sindrome_score: number;
  /** Síntese clínica em 1 frase. */
  diagnostico: string;
  /** Acordo de Saúde — 3-5 metas SMART. */
  acordo: Array<{ meta: string; metrica: string; horizonte: string }>;
  /** Pessoa nomeada de accountability. */
  accountability: string;
  /** Gatilho que indica recaída e exige replanejamento da agenda. */
  gatilho_recaida: string;
}

export interface AtlasPlanejamentoRiscos {
  /** EXATAMENTE 3 riscos com evidência, probabilidade e mitigação. */
  top3: Array<{
    risco: string;
    evidencia: string;
    probabilidade: 'alta' | 'media' | 'baixa';
    mitigacao: string;
  }>;
  /** Gatilhos que disparam reprogramação do plano. */
  gatilhos_reprogramacao: string[];
}

export interface AtlasPlanejamentoPessoasRaci {
  /** 3-5 entregáveis-chave com matriz RACI. */
  matriz_raci: Array<{
    entregavel: string;
    responsavel: string;
    aprovador: string;
    consultado: string;
    informado: string;
  }>;
  /** Gap principal de capacidade. */
  gap_pessoas: string;
}

export interface AtlasPlanejamentoProximoCiclo {
  /** Iniciativas a empilhar no mês 2. */
  para_mes_2: string[];
  /** Experimentos a rodar antes de escalar. */
  experimentos: string[];
  /** Data sugerida para revisar este plano. */
  data_revisao_sugerida: string;
}

export interface AtlasPlanejamentoAtivosStatus {
  prontos: Array<{ ativo: string; referencia: string }>;
  refinar: Array<{ ativo: string; referencia: string; falta: string }>;
  gaps: string[];
}

export interface AtlasPlanejamentoOutput {
  /** Always true; sentinel flag mirrored from Maestro Playbook/Planejamento. */
  pdf_ready: true;
  empresa: AtlasOutputEmpresa;
  diagnostico: AtlasPlanejamentoDiagnostico;
  marca_uma_pagina: AtlasPlanejamentoMarcaUmaPagina;
  /** EXATAMENTE 3 prioridades, Atlas-flavored tags. */
  prioridades: AtlasPrioridade[];
  /** EXATAMENTE 4 semanas, mesma forma usada pelo doc per-day. */
  semanas: AtlasSemana[];
  // Paridade com o Pulso: `kpis` e `financas_30d` removidos (as fontes d3-b6 e
  // as atividades de Finanças saíram do /atlas).
  cadencia_revisao: string;
  dashboard_minimo: string[];
  lideranca_sucessao: AtlasPlanejamentoLiderancaSucessao;
  cultura_rituais: AtlasPlanejamentoCulturaRituais;
  saude_empresario: AtlasPlanejamentoSaudeEmpresario;
  riscos: AtlasPlanejamentoRiscos;
  pessoas_raci: AtlasPlanejamentoPessoasRaci;
  ativos_status: AtlasPlanejamentoAtivosStatus;
  proximo_ciclo: AtlasPlanejamentoProximoCiclo;
  apendice: { glossario: Array<{ bloco: string; nome_humano: string }> };
  coverage_note: string;
  total_horas: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Raio-X 360° (d1-b2-raio-x-360) — 9-dimension diagnostic, Likert 1-5.
// 5 dimensões da Empresa (Marketing, Vendas, Pessoas, Finanças, Processos)
// + 4 do Empresário (Negócio, Saúde, Família, Propósito).
// Total ∈ [9, 45]. Tier derived server-side; narrative + priority actions
// come from the atlas-activity-raio-x-9d edge function (Anthropic-backed).

export type RaioX9DTier =
  | 'fundacao'
  | 'base_gaps'
  | 'em_desenvolvimento'
  | 'consolidado';

export interface RaioX9DInput {
  /** 9 scores, 1-5 each, in dimension order (see RAIOX_9D_DIMENSIONS). */
  scores: number[];
}

export interface RaioX9DPriorityAction {
  title: string;
  description: string;
  /** 1-based dimension numbers this action targets. */
  addresses: number[];
}

export interface RaioX9DOutput {
  total: number;            // 9..45
  tier: RaioX9DTier;
  tier_label: string;
  tier_description: string;
  /** AI-written narrative. Markdown allowed. */
  narrative: string;
  /** 3-4 prioritized actions, ordered from most urgent. */
  priority_actions: RaioX9DPriorityAction[];
}

// ─────────────────────────────────────────────────────────────────────────────
// SWOT da Área Crítica (d1-b2-swot-area-critica)
// Applied to the user's worst-scoring Raio-X dimension. Rule: 3-5 items per
// quadrante. The AI critiques each item, generates 5 SMART action priorities
// aimed at the área crítica, and a narrative tying it back to strategy.

export type AtlasSwotQuadrant = 'forcas' | 'fraquezas' | 'oportunidades' | 'ameacas';

export interface AtlasSwotInput {
  /** Área crítica (1-2 sentences): qual é a dimensão e por que ela está baixa. */
  area_critica: string;
  forcas: string[];
  fraquezas: string[];
  oportunidades: string[];
  ameacas: string[];
}

export interface AtlasSwotSmartGoal {
  titulo: string;
  specific: string;
  measurable: string;
  attainable: string;
  relevant: string;
  timely: string;
}

export interface AtlasSwotInputIssue {
  quadrante: AtlasSwotQuadrant;
  item: string;
  problema: string;
  sugestao?: string;
}

export interface AtlasSwotInputCritique {
  overall: string;
  quadrants?: Partial<Record<AtlasSwotQuadrant, string>>;
  issues: AtlasSwotInputIssue[];
}

export interface AtlasSwotOutput {
  smart_goals: AtlasSwotSmartGoal[];
  narrative: string;
  input_critique?: AtlasSwotInputCritique;
}

// ─────────────────────────────────────────────────────────────────────────────
// JTBD do Cliente (d1-b4-jtbd) — 3 dimensions captured from the user, with
// the canonical "Quando X, eu quero Y, para Z" sentence and the
// communication-gap analysis generated by the AI.

export interface AtlasJtbdInput {
  /** Contexto / situação em que o cliente "contrata" o produto. */
  contexto: string;
  /** Tarefa funcional — o que o cliente quer fazer. */
  tarefa_funcional: string;
  /** Resultado emocional + social (como quer SE SENTIR e ser PERCEBIDO). */
  resultado_emocional_social: string;
}

export interface AtlasJtbdReflexao {
  /** Verdict: a comunicação atual reflete esse Job? (1-2 frases). */
  veredito: string;
  /** Pontos específicos onde a comunicação NÃO reflete o JTBD. */
  gaps: string[];
  /** Ajustes concretos para alinhar a comunicação ao JTBD. */
  sugestoes: string[];
}

export interface AtlasJtbdOutput {
  /** Frase JTBD composta no template "Quando X, eu quero Y, para Z." */
  frase_jtbd: string;
  /** Análise da comunicação atual vs JTBD. */
  reflexao_comunicacao: AtlasJtbdReflexao;
}

// ─────────────────────────────────────────────────────────────────────────────
// Service Blueprint da Jornada-Chave (d1-b4-service-blueprint)
// User maps a customer journey (jornada, ações, frontstage, backstage); the
// AI extracts the 3 most critical pain points and a 30-day fix per point.

export interface AtlasServiceBlueprintInput {
  jornada_escolhida: string;
  /** Ações do cliente em ordem cronológica. */
  acoes_cliente: string;
  /** O que o cliente VÊ em cada passo. */
  frontstage: string;
  /** O que existe nos bastidores em cada passo. */
  backstage: string;
}

export interface AtlasServiceBlueprintPainPoint {
  /** Descrição do ponto de falha (1 frase clara). */
  ponto_de_falha: string;
  /** Etapa da jornada onde a falha acontece (1 frase ou referência ao passo). */
  etapa: string;
  /** Ação concreta de correção nos próximos 30 dias (1-2 frases). */
  acao_correcao_30d: string;
}

export interface AtlasServiceBlueprintOutput {
  /** Exatamente 3 pontos de falha priorizados, do mais para o menos urgente. */
  pontos_de_falha: AtlasServiceBlueprintPainPoint[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Conexão JTBD × Service Blueprint (d1-b4-conexao-jtbd-blueprint)
// The user identifies where they ENTREGAM and FALHAM em entregar o JTBD.
// The edge function reads the user's prior JTBD and Service Blueprint
// submissions and composes ONE concrete 30-day action that closes the
// biggest gap, grounded in both.

export interface AtlasConexaoJtbdBlueprintInput {
  /** Maior momento em que ENTREGO o JTBD. */
  entrega_jtbd: string;
  /** Maior momento em que FALHO em entregar o JTBD. */
  falha_jtbd: string;
}

export interface AtlasConexaoAcao30d {
  /** Imperative short title (3-6 words). */
  titulo: string;
  /** What to do in the next 30 days (1-2 sentences). */
  descricao: string;
  /** How you'll know it worked — number/indicator/signal. */
  como_medir: string;
}

export interface AtlasConexaoJtbdBlueprintOutput {
  /** One concrete action. */
  acao_30d: AtlasConexaoAcao30d;
  /** Short reasoning so the user sees what the AI grounded the action on. */
  ancorada_em?: {
    /** The JTBD frase from d1-b4-jtbd that the action targets. */
    jtbd_frase?: string;
    /** Pontos de falha from d1-b4-service-blueprint that the action attacks. */
    pontos_falha?: string[];
    /** Note when prior submissions were missing. */
    aviso_contexto?: string;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Carta para o Futuro (d1-b6-carta-futuro)
// Email-style letter the student writes to their 90-days-from-now self. The
// row is persisted in atlas.activity_submissions; an INSERT trigger fans it
// out into atlas.scheduled_cartas, which the daily delivery cron sweeps.

export interface AtlasCartaFuturoInput {
  /** Subject line, like an email. */
  assunto: string;
  /** Body of the letter. */
  corpo: string;
  /** Signature drawn on a canvas, saved as a base64 PNG data URL. */
  assinatura_png: string;
}

export interface AtlasDiaOutput {
  /** Always true. Sentinel flag mirrored from Maestro Playbook. */
  pdf_ready: true;
  empresa: AtlasOutputEmpresa;
  dia: {
    numero: 1 | 2 | 3;
    titulo: string;
  };
  /** 2-3 paragraph overview of what the day produced. */
  resumo: string;
  /** One recap per bloco, in editorial order. */
  blocos: AtlasDiaBlocoRecap[];
  /** Coherence assessment across the day's submissions. */
  validacao: string;
  /** 3-5 gaps to address. */
  gaps: string[];
  /** Exactly 3 priorities, AI-selected. */
  prioridades: AtlasPrioridade[];
  /** Exactly 4 weeks (numero 1..4). */
  semanas: AtlasSemana[];
  /** Short closing paragraph linking to the next day / sustained work. */
  proximos_passos: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Análise Vertical e Horizontal (d3-b1-analise-vertical-horizontal) — Dia 3,
// Bloco 1. The student types the factual numbers from their own DRE (CMV/CSV
// vs benchmark, despesas operacionais vs ideal, the horizontal 3-month trend
// and the expense line that rose most). The AI never invents those numbers —
// it interprets them into a consolidated reading + alert + 90-day action.

export interface AtlasAnaliseVerticalHorizontalInput {
  /** CMV/CSV atual como % da receita. */
  cmv_csv_atual: string;
  /** Benchmark de CMV/CSV do setor (%). */
  cmv_csv_benchmark: string;
  /** Despesas operacionais atuais (% da receita). */
  despesas_op_atual: string;
  /** Despesas operacionais ideais para o setor (%). */
  despesas_op_ideal: string;
  /** Leitura horizontal: custo cresce mais rápido que a receita nos últimos 3 meses? */
  custo_cresce_mais_rapido: 'Sim' | 'Não';
  /** A 1 linha de despesa que mais subiu, nas palavras do aluno. */
  linha_despesa_subiu: string;
}

export interface AtlasAnaliseVerticalHorizontalOutput {
  /** Diagnóstico consolidado vertical+horizontal (2-3 frases, markdown leve). */
  leitura: string;
  /** O sinal de risco nº 1 que os números revelam (1 frase). */
  principal_alerta: string;
  /** 1 ação concreta para os próximos 90 dias (verbo imperativo + prazo + alvo). */
  acao_90_dias: string;
  /** Saúde financeira geral, para colorir o card. */
  severidade: 'verde' | 'amarelo' | 'vermelho';
}
