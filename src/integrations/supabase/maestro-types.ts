// Types for the `maestro` schema.
// The `MaestroDatabase` interface below mirrors the live schema — regenerate with
// `npm run db:types:maestro` (requires the Supabase CLI).
// Domain types (e.g. InstagramAnalysisResult) describe the shape of `jsonb` columns
// and are hand-maintained on purpose.

export type MaestroAppRole = 'student' | 'admin';

type AnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed';

// maestro.enrollment_events — one row per live event.
export interface MaestroEnrollmentEvent {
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

// BRL-223 Fase 2b: maestro.business_profiles foi quarentenada — pessoa vive
// em shared.profiles e empresa em shared.companies (views public.profiles /
// public.companies); expectativas/dores são respostas da atividade
// 'onboarding-maestro' em activity_submissions (a antiga /maestro/editar-dados
// e o hook useMyAttendeeProfile foram aposentados em 13/07).

// maestro.event_enrollments — cohort marker for event attendees.
export interface MaestroEventEnrollment {
  user_id: string;
  event_id: string;
  enrolled_at: string;
}

// maestro.paid_subscriptions — cohort marker for admin-granted users.
export interface MaestroPaidSubscription {
  user_id: string;
  granted_at: string;
  granted_by: string | null;
  notes: string | null;
  created_at: string;
}

// Shape of maestro.instagram_analyses.analysis_result (jsonb column).
export interface InstagramAnalysisResult {
  perfil: {
    foto_perfil?: string;
    nome?: string;
    verificado?: boolean;
    biografia?: string;
    seguidores: number;
    seguindo: number;
    publicacoes: number;
  };
  [key: string]: unknown;
}

export type CheckinMethod = 'geolocation' | 'access_code' | 'admin_override';

// Shape of output for activity_key = 'bloco-1-prompt-inicial' and
// 'bloco-1-prompt-estruturado'. Both legacy per-element feedback and the
// newer single `improvement` tip are optional so older submissions in the
// DB keep rendering.
export interface PromptInicialOutput {
  ai_response: string;
  score: number;          // 0..10
  feedback?: {
    papel: string;
    contexto: string;
    tarefa: string;
    formato: string;
    restricao: string;
  };
  improvement?: string;   // single actionable feedback on the final prompt
}

export interface PromptInicialInput {
  prompt: string;
}

// ═══════════════════════════════════════════════════════
// CAPÍTULO 3 — MARKETING
// ═══════════════════════════════════════════════════════

// Shape for activity_key = 'mkt-bloco-1-diagnostico-empresario'.
export interface DiagnosticoEmpresarioInput {
  answers: boolean[]; // 6 items
}
export interface DiagnosticoEmpresarioOutput {
  score: number;  // 0-6
  tier: 'fundacao' | 'gaps_criticos' | 'otimizacao';
  tier_label: string;
  urgent_points: string[]; // 2 items
  recommendation: string;
}

// Shape for activity_key = 'mkt-bloco-3-swot'.
export type SwotQuadrant = 'forcas' | 'fraquezas' | 'oportunidades' | 'ameacas';
export interface SwotInput {
  forcas: string[];
  fraquezas: string[];
  oportunidades: string[];
  ameacas: string[];
  contexto: string;  // descrição curta do negócio
}
export interface SwotSmartGoal {
  titulo: string;
  specific: string;
  measurable: string;
  attainable: string;
  relevant: string;
  timely: string;
}
export interface SwotInputIssue {
  quadrante: SwotQuadrant;
  item: string;
  problema: string;   // 1 frase curta
  sugestao?: string;  // reformulação sugerida, quando aplicável
}
export interface SwotInputCritique {
  overall: string;          // 1-2 frases resumindo a qualidade do input
  quadrants?: Partial<Record<SwotQuadrant, string>>; // 1-2 frases POR quadrante (obrigatório no novo formato; ausente em submissões antigas)
  issues: SwotInputIssue[]; // pode ser vazio se tudo estiver ok
}
export interface SwotOutput {
  smart_goals: SwotSmartGoal[]; // 5 metas
  narrative: string;
  input_critique?: SwotInputCritique; // opcional p/ submissões antigas
}

// Shape for activity_key = 'mkt-bloco-5-isca-digital'.
export interface IscaDigitalInput {
  empresa: string;
  publico: string;
  problema: string;
  formato: 'ebook' | 'checklist' | 'guia' | 'aula' | 'quiz' | 'diagnostico';
}
export interface IscaEmailDraft {
  numero: 1 | 2 | 3;
  subject: string;
  preview: string;
  body: string;   // markdown
  cta: string;
}
export interface IscaDigitalOutput {
  titulo: string;
  estrutura: string[];   // 5-7 tópicos
  introducao: string;
  conclusao_cta: string;
  emails: IscaEmailDraft[];  // first 3 emails of nutrition sequence
}

// ═══════════════════════════════════════════════════════
// CAPÍTULO 4 — VENDAS
// ═══════════════════════════════════════════════════════

// Shape for activity_key = 'vendas-bloco-3-icp'.
export interface ICPInput {
  segmento: string;            // segmento/setor do cliente ideal
  faixa_faturamento: string;   // faixa de faturamento ou renda
  dor_principal: string;       // dor que você resolve
  gatilho: string;             // evento que leva o cliente a buscar solução
  decisor: string;             // quem toma a decisão de compra
  anti_icp: string;            // 3 características de quem você NÃO quer atender
}
export interface ICPOutput {
  perfil_ideal: string[];            // 5-8 tópicos curtos que descrevem o cliente ideal
  criterios_qualificacao: string[];  // 5-7 critérios
  sinais_amarelos: string[];         // 3-5 sinais de não-fit
  perguntas_discovery: string[];     // 5 perguntas práticas
}

// Shape for activity_key = 'vendas-bloco-3-script-vendas'.
export interface ScriptVendasInput {
  produto: string;
  icp: string;
  canal: 'whatsapp' | 'ligacao' | 'reuniao_video' | 'email_consultivo';
}
export interface ScriptVendasStep {
  etapa: 'abertura' | 'diagnostico' | 'apresentacao' | 'objecoes' | 'fechamento';
  roteiro: string;
  dicas: string;
}
export interface ScriptVendasOutput {
  intro: string;
  steps: ScriptVendasStep[];
  objecoes_chave: Array<{ objecao: string; resposta: string }>;
}

// ═══════════════════════════════════════════════════════
// CAPÍTULO 4 — VENDAS (remaining activities)
// ═══════════════════════════════════════════════════════

// activity_key = 'vendas-bloco-1-organograma'
// Roles → names; the AI returns an org tree + a gap diagnosis.
export interface OrganogramaRoleInput {
  role: string;  // e.g. "Gestor Comercial"
  name: string;  // user-typed name or blank if none
}
export interface OrganogramaInput {
  roles: OrganogramaRoleInput[];
  notes: string; // additional context about the commercial team
}
export interface OrganogramaNode {
  role: string;
  name: string | null;
  status: 'filled' | 'gap' | 'shared';
  note: string;     // 1-line explanation
}
export interface OrganogramaOutput {
  chart: OrganogramaNode[];    // ordered top-down
  gaps: string[];              // roles that are missing/unclear
  shared_load: string[];       // roles that share owners (risky)
  recomendacao: string;        // short recommendation markdown
}

// activity_key = 'vendas-bloco-6-mapa-objecoes'
// User lists 3 recurring objections → AI returns mapa + respostas prontas.
export interface MapaObjecoesInput {
  negocio: string;          // quick description of the business
  objecoes: string[];       // exactly 3 objeções frequentes
}
export interface ObjecaoMapeada {
  objecao: string;
  o_que_cliente_quer_dizer: string;  // decoded real concern
  melhor_resposta: string;           // scripted response
  perguntas_quebra: string[];        // 2-3 break-the-objection questions
}
export interface MapaObjecoesOutput {
  objecoes_mapeadas: ObjecaoMapeada[];  // length 3
  padrao_geral: string;                 // 1 paragraph pattern insight
}

// activity_key = 'vendas-bloco-8-regua-pos-venda'
// Form about current post-sale touchpoints → refined régua.
export interface ReguaPosVendaInput {
  produto: string;
  ticket_medio: number;
  ciclo_cliente_meses: number;
  touchpoints_atuais: string;      // free text describing today's régua
  nps_atual: number | null;
  objetivo: 'reducao_churn' | 'upsell' | 'indicacao' | 'satisfacao';
}
export interface ReguaPasso {
  momento: string;          // e.g. "D+7", "Fim do 1º mês"
  canal: 'whatsapp' | 'email' | 'ligacao' | 'presencial' | 'sms';
  acao: string;             // what to do
  mensagem_exemplo: string; // copy the salesperson can send
}
export interface ReguaPosVendaOutput {
  passos: ReguaPasso[];     // 5-8 steps
  kpis: string[];           // 3 KPIs to track
  riscos: string[];         // 2-3 pitfalls to watch
}

// activity_key = 'vendas-bloco-9-playbook-diagnostico'
// Checklist E/P/N (Existe / Parcial / Não existe) across playbook sections.
export type PlaybookStatus = 'existe' | 'parcial' | 'nao_existe';
export interface PlaybookItem {
  section: string;   // e.g., "ICP documentado"
  status: PlaybookStatus;
}
export interface PlaybookDiagnosticoInput {
  items: PlaybookItem[];   // all sections with status
  observacoes: string;
}
export interface PlaybookDiagnosticoOutput {
  score: number;                // 0..100 (completude)
  nivel: 'inexistente' | 'rascunho' | 'funcional' | 'vivo';
  nivel_label: string;
  gaps_criticos: string[];      // top 3-5 missing sections
  proximos_passos: string[];    // prioritized to-dos, 3-5 items
  narrative: string;            // markdown reading
}

// ═══════════════════════════════════════════════════════
// CAPÍTULO 3 — MARKETING (remaining activities)
// ═══════════════════════════════════════════════════════

// activity_key = 'mkt-bloco-2-atrito-jornada'
// Likert 1-5 across journey stages → map of friction points + fixes.
export type JornadaEtapa =
  | 'atracao'
  | 'consideracao'
  | 'decisao'
  | 'primeira_venda'
  | 'pos_venda';

export interface AtritoScore {
  etapa: JornadaEtapa;
  problema: string;   // short problem label
  score: number;      // 1..5 (1 = not a problem, 5 = severe)
}
export interface AtritoJornadaInput {
  contexto: string;
  atritos: AtritoScore[];
}
export interface AtritoJornadaItem {
  etapa: JornadaEtapa;
  titulo: string;
  severidade: 'baixa' | 'media' | 'alta';
  causa_provavel: string;
  acao_recomendada: string;
}
export interface AtritoJornadaOutput {
  mapa: AtritoJornadaItem[];    // etapas ordenadas por prioridade
  gargalo_principal: AtritoJornadaItem;
  narrative: string;
}

// activity_key = 'vendas-bloco-5-time-comercial'
export interface TimeComercialInput {
  pessoas_vendas: number;
  num_sdr: number;
  num_closer: number;
  num_pos_venda: number;
  quem_qualifica: string;
  quem_fecha: string;
  quem_pos_venda: string;
  existe_gestor: boolean;
  maior_gargalo: string;
}
export interface TimeComercialOutput {
  principal_gargalo: string;
  funcao_ausente: string | null;
  risco_operacional: string;
  prioridade_imediata: string;
  narrative: string;
}

// activity_key = 'vendas-bloco-5-proxima-contratacao'
export interface ProximaContratacaoInput {
  cargo_urgente: string;
  o_que_fara: string;
  perfil_ideal: string;
  quando_contratar: string;
}
export interface ProximaContratacaoOutput {
  nome_funcao: string;
  missao_cargo: string;
  responsabilidades: string[];
  perfil_ideal: string;
  urgencia_estrategica: string;
  narrative: string;
}

// activity_key = 'vendas-bloco-7-sla-mkt-vendas'
export interface SlaMktVendasInput {
  volume_leads_mes: number;
  criterio_mql_atual: string;
  criterio_sql_atual: string;
  tempo_resposta_atual: string;
  atrito_atual: string;
}
export interface SlaMktVendasOutput {
  definicao_mql: string;
  definicao_sql: string;
  sla_tempo_resposta: string;
  sla_taxa_retorno: string;
  rotina_alinhamento: string;
  escalation_policy: string;
  narrative: string;
}

// activity_key = 'vendas-bloco-9-mql-sql-sla'
// Documentation exercise — student writes MQL/SQL/SLA definitions for their
// own business. Compute mode: output mirrors input (no AI review).
export interface MqlSqlSlaInput {
  // MQL — Marketing Qualified Lead
  mql_perfil: string;         // cargo, empresa, segmento
  mql_comportamento: string;  // o que fez para ser qualificado
  mql_fonte: string;          // canais que geram leads de maior qualidade
  // SQL — Sales Qualified Lead (BANT)
  sql_orcamento: string;
  sql_autoridade: string;
  sql_necessidade: string;
  sql_prazo: string;
  // SLA — Service Level Agreement
  sla_tempo_contato: string;  // prazo máximo para primeiro contato
  sla_sem_fit: string;        // o que acontece quando o lead não tem fit
  sla_feedback_mkt: string;   // como o comercial dá feedback ao marketing
}
export type MqlSqlSlaOutput = MqlSqlSlaInput;

// activity_key = 'vendas-bloco-10-regua-cadencia'
// Compute-mode: student builds a 5-day post-sale cadence for their business.
export interface ReguaCadenciaInput {
  // DIA 1 — Boas-vindas
  dia1_canal: string;
  dia1_responsavel: string;
  dia1_mensagem_chave: string;
  // DIA 3 — Conteúdo útil
  dia3_canal: string;
  dia3_conteudo: string;
  dia3_objetivo: string;
  // DIA 7 — Check de satisfação
  dia7_canal: string;
  dia7_pergunta: string;
  dia7_acao_negativa: string;
  // DIA 30 — NPS
  dia30_canal: string;
  dia30_como_enviar: string;
  dia30_acao_problemas: string;
  // DIA 45 — Upsell
  dia45_canal: string;
  dia45_produto: string;
  dia45_gatilho: string;
  // Operacional
  ferramenta_automacao: string;
  prazo_implementacao: string;
}
export type ReguaCadenciaOutput = ReguaCadenciaInput;

// activity_key = 'vendas-bloco-1-mapa-consciencia'
// 10 sim/parcial/não answers → classifies the company on the Vendas 1.0–4.0 timeline.
export type MapaConscienciaTier = '1.0' | '2.0' | '3.0' | '4.0';
export interface MapaConscienciaInput {
  nicho: string;
  scores: number[]; // length = 10, values 1..5
}
export interface MapaConscienciaOutput {
  tier: MapaConscienciaTier;
  tier_label: string;        // e.g. "Vendas 2.0 — Processos e CRM"
  score: number;             // 0..100
  resumo: string;            // markdown reading
  pontos_fortes: string[];   // 2-3 bullets
  gaps_criticos: string[];   // 3 bullets
  proximo_estagio: {
    alvo: MapaConscienciaTier;
    movimentos: string[];    // 3-5 concrete moves
  };
  primeira_acao: string;     // 1 sentence
}

// activity_key = 'vendas-bloco-5-eisenhower'
// User lists 5-12 commercial tasks → AI classifies into 4 quadrants + delegation.
export type EisenhowerQuadrante =
  | 'urgente_importante'
  | 'nao_urgente_importante'
  | 'urgente_nao_importante'
  | 'nao_urgente_nao_importante';
export interface EisenhowerInput {
  contexto: string;
  tarefas: string[];   // 5-12 items
}
export interface EisenhowerTarefa {
  tarefa: string;
  quadrante: EisenhowerQuadrante;
  acao: string;
  delegar_para?: string;  // SDR, Closer, IA, etc — set when quadrante = urgente_nao_importante
}
export interface EisenhowerOutput {
  tarefas_classificadas: EisenhowerTarefa[];
  resumo_por_quadrante: {
    urgente_importante: string;
    nao_urgente_importante: string;
    urgente_nao_importante: string;
    nao_urgente_nao_importante: string;
  };
  prioridade_da_semana: string;
  alerta?: string;       // overload warning when 70%+ tasks fall in "urgente"
}

// activity_key = 'vendas-bloco-5-vendedor-ideal'
// Description of the commercial model → ideal seller persona (soft/hard/fit) + screening artifacts.
export type EstiloAtendimento = 'consultivo' | 'rapido' | 'recorrente' | 'b2b' | 'misto';
export type NivelAutonomia = 'baixo' | 'medio' | 'alto';
export interface VendedorIdealInput {
  modelo_comercial: string;
  produto_servico: string;
  estilo_atendimento: EstiloAtendimento;
  nivel_autonomia: NivelAutonomia;
  modelo_remuneracao: string;
}
export interface VendedorIdealOutput {
  perfil_resumo: string;          // markdown persona
  soft_skills: string[];          // 5
  hard_skills: string[];          // 5
  fit_modelo: string[];           // 3-5
  red_flags: string[];            // 3-5 (anti-perfil)
  perguntas_screening: string[];  // 3
  teste_pratico: string;          // 2-3 sentences
}

// activity_key = 'ia-bloco-2-radar-gargalos'
export interface GargaloItem {
  label: string;
  ativo: boolean;
  impacto: number;       // 1..5
  frequencia: number;    // 1..5
  dificuldade: number;   // 1..5
}
export interface RadarGargalosInput {
  contexto: string;
  gargalos: GargaloItem[];
}
export interface RadarGargalosOutput {
  gargalo_principal: string;
  custo_oculto_mensal: string;
  horas_desperdicadas_mes: number;
  oportunidade_ganho_rapido: string;
  plano_acao: {
    resolver_agora: string[];
    resolver_30_dias: string[];
    delegar_depois: string[];
  };
  narrative: string;
}

// activity_key = 'ia-bloco-3-blueprint-automacao'
export type BlueprintCanal = 'whatsapp' | 'instagram' | 'site' | 'crm' | 'email';
export type BlueprintDor =
  | 'lead_sem_resposta'
  | 'follow_up_perdido'
  | 'vendas_lentas'
  | 'pos_venda_inexistente'
  | 'time_sobrecarregado';

export interface BlueprintAutomacaoInput {
  leads_mensagens_semana: number;
  horas_tarefas_repetitivas: number;
  canal_principal: BlueprintCanal;
  maior_dor: BlueprintDor;
}
export interface BlueprintPasso {
  order: number;
  titulo: string;
  ferramenta: string;
  descricao: string;
  impacto_esperado: string;
}
export interface BlueprintAutomacaoOutput {
  blueprint_titulo: string;
  passos: BlueprintPasso[];
  stack_recomendada: string[];
  metas_30_dias: string[];
  narrative: string;
}

// activity_key = 'ia-bloco-5-raio-x-pipeline'
export interface RaioXPipelineInput {
  novo_lead: number;
  contato_feito: number;
  proposta_enviada: number;
  negociacao: number;
  fechamento: number;
  parados_7_dias: number;
  ticket_medio: number;
  taxa_fechamento: number;
  crm_atual: string;
}
export interface RaioXPipelineOutput {
  leads_em_risco: number;
  receita_potencial_travada: string;
  etapa_maior_vazamento: string;
  acao_automatica_recomendada: string;
  alerta_gestao: string;
  narrative: string;
}

// activity_key = 'ia-bloco-7-governanca-ia'
export interface GovernancaIaInput {
  processos_desejados: string[];
}
export interface GovernancaIaItem {
  processo: string;
  classificacao: 'verde' | 'amarelo' | 'vermelho';
  razao: string;
}
export interface GovernancaIaOutput {
  classificacoes: GovernancaIaItem[];
  verde: string[];
  amarelo: string[];
  vermelho: string[];
  regra_recomendada: string;
}

// activity_key = 'ia-bloco-7-maturidade-ia'
export interface MaturidadeIaInput {
  time_usa_ia_semanalmente: boolean;
  biblioteca_prompts: boolean;
  ia_marketing: boolean;
  ia_vendas: boolean;
  automacao_ativa: boolean;
  crm_conversa_ia: boolean;
  dono_centraliza: boolean;
  ha_indicadores: boolean;
}
export interface MaturidadeIaOutput {
  nivel: 0 | 1 | 2 | 3 | 4;
  nivel_label: string;
  score: number;
  descricao: string;
  proximo_passo: string;
  narrative: string;
}

// activity_key = 'mkt-bloco-5-oferta-irresistivel'
export interface OfertaIrresistivelInput {
  produto: string;
  publico: string;
  dor_principal: string;
  transformacao: string;      // result the customer gets
  objecao_frequente: string;
  preco_atual: string;
}
export interface OfertaIrresistivelOutput {
  headline: string;
  sub_headline: string;
  bullets_valor: string[];     // 5-7 value stacks
  bonus: string[];             // 2-3 bonuses
  garantia: string;
  ancoragem_preco: string;
  cta_principal: string;
  copy_completa: string;       // markdown of full offer page
}

// Shape for activity_key = 'bloco-10-brand-book'.
// Aggregates all prior Maestro submissions into a full Brand Book.
export interface BrandBookInput {
  /** Optional override: brand name if different from user record. */
  brand_name: string;
  /** Optional tagline hint. */
  observacoes: string;
}

export interface BrandBookOutput {
  /** Full brand book as a long markdown string, with the 6 sections. */
  brand_book_markdown: string;
  /** Short summary of what went in (which sources were used). */
  coverage_note: string;
}

// ═══════════════════════════════════════════════════════
// PLAYBOOK — capstone PDF (standalone Maestro dashboard module)
// activity_key = 'maestro-playbook'
// Generated once the student finishes every activity in Manuais 1-4.
// Harvests attendee_profile + every submission + social analyses and
// returns a PDF-ready structured document (rendered by
// components/maestro/playbook/PlaybookPdf.tsx).
// ═══════════════════════════════════════════════════════

// Empty input — the feature harvests everything server-side from past
// submissions and the attendee profile; the client posts `{}`.
export type PlaybookInput = Record<string, never>;

// One bloco entry inside a chapter. The AI consolidates each of the student's
// 41 submissions into this triplet: a universal explainer, a personalized
// recap of what THIS student produced, and a concrete application note.
export interface PlaybookBlocoEntry {
  activity_key: string;             // e.g. "bloco-3-missao"
  nome: string;                     // human label (PLAYBOOK_SOURCE_LABELS)
  o_que_e: string;                  // 1-2 sentences: what this artifact is, why it matters
  o_que_voce_construiu: string;     // recap of the student's actual answer (plain text, line breaks ok)
  como_usar: string;                // 1-2 sentences: how to apply this in the next 30 days
}

// One Manual chapter (1-4). Mirrors the program structure: Essenciais IA,
// Branding, Marketing, Vendas.
export interface PlaybookCapitulo {
  manual: 1 | 2 | 3 | 4;
  titulo: string;                   // "Manual 2 — Branding" etc.
  resumo: string;                   // 2-3 sentences on what this manual built for the student
  blocos: PlaybookBlocoEntry[];
}

export interface PlaybookOutput {
  pdf_ready: true;
  empresa: {
    nome: string;
    segmento: string;
    empresario: string;
    // Soft profile fields, optional. Pulled directly from attendee_profiles by
    // the edge function (no AI involvement). Old saved Playbooks omit these,
    // so the PDF must render gracefully when any field is undefined.
    produto?: string;
    anos_mercado?: number;
    funcionarios?: number;
    dores?: string;
    expectativas?: string;
    website?: string;
    instagram?: string;
  };
  introducao: string;               // 1-2 paragraphs opening the document
  capitulos: PlaybookCapitulo[];    // exactly 4 — Manuais 1, 2, 3, 4 in order
  encerramento: string;             // 1-2 paragraphs closing the document
  // Raw latest submission per activity_key, attached so the PDF can render
  // the actual artifact the student produced (a "Ctrl+P print" of each
  // bloco) below the AI consolidation. Optional — old saved Playbooks omit
  // this and the PDF falls back to the AI-only layout.
  submissions?: Record<string, { input?: unknown; output?: unknown }>;
}

// ═══════════════════════════════════════════════════════
// PLANEJAMENTO — capstone 30-day implementation PDF.
// SEPARATE document from the Playbook walkthrough above.
// activity_key = 'maestro-planejamento'.
// ═══════════════════════════════════════════════════════

export interface PlanejamentoEntregavel {
  titulo: string;
  referencia: string;   // e.g., "[mkt-bloco-5] Oferta Irresistível"
  owner: string;        // role label (ex.: "Dono", "Marketing", "Freelancer")
  horas: number;
  custo: number;        // R$
  criterio_aceite: string;
}

export interface PlanejamentoSemana {
  numero: 1 | 2 | 3 | 4;
  tema: string;          // "Fundação" | "Ativação" | "Escala" | "Lançamento e Medição"
  dias: string;          // "Dias 1–7"
  frase_tema: string;
  entregaveis: PlanejamentoEntregavel[];   // 4-6 per week
  destaque: { titulo: string; detalhe: string };
  kpi_semanal: string;
}

export interface PlanejamentoPrioridade {
  tag: 'branding' | 'marketing' | 'vendas';
  titulo: string;
  porque: string;
  ativos_que_entram: string[];
  impacto_esperado: string;
  risco_de_nao_agir: string;
}

export interface PlanejamentoKpi {
  metrica: string;
  baseline: string;
  meta: string;
  fonte: string;
  cadencia: string;
}

export interface PlanejamentoValor {
  nome: string;
  explicacao: string;
}

export interface PlanejamentoMarcaUmaPagina {
  missao: string;
  visao: string;
  valores: PlanejamentoValor[];
  golden_circle: { por_que: string; como: string; o_que: string };
  posicionamento: string;
  diferenciacao_principal: { forma: string; descricao: string };
  tom_de_voz_sintese: string;
  palavras_sempre: string[];
  palavras_nunca: string[];
  icp: { segmento: string; faixa: string; decisor: string; dor_principal: string };
}

export interface PlanejamentoPessoas {
  matriz_raci: Array<{
    entregavel: string;
    responsavel: string;
    aprovador: string;
    consultado: string;
    informado: string;
  }>;
  gap_pessoas: string;
  proxima_contratacao: string | null;
}

export interface PlanejamentoStack {
  itens: Array<{
    funcao: string;
    atual: string;
    recomendado: string;
    prioridade: 'alta' | 'media' | 'baixa';
    quando_semana: 1 | 2 | 3 | 4;
  }>;
  primeiro_movimento: string;
  integracoes_minimas: string[];
}

export interface PlanejamentoComunicacao {
  pilares_conteudo: string[];
  calendario: Array<{
    semana: 1 | 2 | 3 | 4;
    pecas: Array<{ dia_relativo: number; canal: string; formato: string; titulo: string }>;
  }>;
}

export interface PlanejamentoRiscos {
  top3: Array<{
    risco: string;
    evidencia: string;
    probabilidade: 'alta' | 'media' | 'baixa';
    mitigacao: string;
  }>;
  objecoes_antecipadas: Array<{ objecao: string; resposta: string }>;
  gatilhos_reprogramacao: string[];
}

export interface PlanejamentoAtivosStatus {
  prontos: Array<{ ativo: string; referencia: string }>;
  refinar: Array<{ ativo: string; referencia: string; falta: string }>;
  gaps: string[];
}

export interface PlanejamentoProximoCiclo {
  para_mes_2: string[];
  experimentos: string[];
  data_revisao_sugerida: string;
}

export type PlanejamentoInput = Record<string, never>;

export interface PlanejamentoOutput {
  pdf_ready: true;
  empresa: { nome: string; segmento: string; empresario: string };
  diagnostico: {
    paragrafos: string[];
    grande_aposta: string;
    como_usar: string[];
  };
  marca_uma_pagina: PlanejamentoMarcaUmaPagina;
  prioridades: PlanejamentoPrioridade[];   // exactly 3
  semanas: PlanejamentoSemana[];           // exactly 4
  kpis: PlanejamentoKpi[];
  cadencia_revisao: string;
  dashboard_minimo: string[];
  pessoas: PlanejamentoPessoas;
  stack: PlanejamentoStack;
  comunicacao: PlanejamentoComunicacao;
  riscos: PlanejamentoRiscos;
  ativos_status: PlanejamentoAtivosStatus;
  proximo_ciclo: PlanejamentoProximoCiclo;
  apendice: { glossario: Array<{ bloco: string; nome_humano: string }> };
  coverage_note: string;
  total_horas: number;
  total_custo: number;
}

// Shape for activity_key = 'bloco-9-impacto-branding'.
// Calculadora de impacto de branding: dados atuais → cenário ideal + impacto econômico.
export interface ImpactoBrandingInput {
  nicho: string;
  cac: number;                 // R$ por cliente
  ticket_medio: number;        // R$
  conversao_percent: number;   // %
  ciclo_venda_dias: number;
  indicacao_percent: number;   // % de novos clientes por indicação
  ltv_12m: number;             // R$ LTV 12 meses
  novos_clientes_mes: number;
}

export interface ImpactoBrandingIdeal {
  cac: number;
  ticket_medio: number;
  conversao_percent: number;
  ciclo_venda_dias: number;
  indicacao_percent: number;
  ltv_12m: number;
  justificativa: string;       // por que esse valor é razoável para o nicho
}

export interface ImpactoBrandingOutput {
  /** Sugestão de cenário ideal por métrica. */
  ideal: ImpactoBrandingIdeal;
  /** Faturamento mensal atual estimado. */
  faturamento_mensal_atual: number;
  /** Faturamento mensal no cenário ideal (mesmo volume de clientes). */
  faturamento_mensal_ideal: number;
  /** Impacto anual = 12 × diferença. */
  impacto_anual: number;
  /** Principais recomendações de branding (3-5, ordenadas). */
  recomendacoes: string[];
  /** Narrativa interpretativa (markdown). */
  narrative: string;
}

// Shape for activity_key = 'bloco-8-zmot-reveal'.
// ZMOT = Zero Moment of Truth. User provides GMB link; AI synthesizes an
// analysis of what shows up when someone searches for them, combining any
// prior Instagram / Website / LinkedIn / Google Reviews analyses the user
// has already submitted (referenced by id in `prior_refs`).
export interface ZmotInput {
  /** Picked from Google Maps search candidates; serves as gmn_link source. */
  gmn_link: string;
  nome_empresa: string;
  /** Optional free text about personal brand the user wants considered. */
  perfil_pessoal: string;
  /** Pre-filled from enrollment when present; otherwise asked in-form. */
  website?: string;
  instagram_url?: string;
  linkedin_url?: string;
  /** Snapshot of the Google Maps place the user picked, so the AI can
   *  reason about address, rating, review count, category without a second
   *  network call. */
  picked_place?: {
    title: string;
    address: string;
    totalScore: number | null;
    reviewsCount: number;
    url: string;
    categoryName?: string | null;
    phone?: string | null;
  } | null;
}

export interface ZmotChannelAudit {
  channel: 'google_busca' | 'google_maps' | 'instagram' | 'linkedin' | 'website';
  status: 'forte' | 'medio' | 'fraco' | 'ausente';
  /** 1-2 sentence finding. */
  finding: string;
}

export interface ZmotOutput {
  overall_narrative: string;           // markdown
  channel_audits: ZmotChannelAudit[];
  /** Ordered list of specific fixes to improve ZMOT for this brand. */
  quick_wins: string[];
  /** 1-month priority actions. */
  priority_actions: string[];
}

// Shape for activity_key = 'bloco-8-perfil-pessoal'.
// Personal positioning activity. Uses 4 user inputs + context from any
// prior Maestro submissions the user has done (missão, visão, valores,
// golden circle, posicionamento, personalidade, brand story).
export interface PerfilPessoalInput {
  especialidade: string;
  para_quem: string;
  transformacao: string;
  prova_autoridade: string;
}

export interface PerfilPessoalOutput {
  /** Bio para Instagram, max 150 caracteres. */
  bio_instagram: string;
  /** Headline LinkedIn — Cargo + Para quem + Resultado. */
  linkedin_headline: string;
  /** Pitch de 60 segundos para eventos sociais/podcasts. 150-200 palavras, markdown leve. */
  pitch_60s: string;
  /** 5 variações curtas (cada uma até 150 chars), cada uma com um ângulo diferente. */
  variacoes_curtas: string[];
}

// Shape for activity_key = 'bloco-7-calendario-conteudo'.
// 30-day content calendar generator. User provides business context.
export interface CalendarioInput {
  /** "Nos fale sobre sua empresa e qual o seu produto principal para essa sessão" */
  empresa: string;
  produto_principal: string;
  /** Optional: canal de conteúdo preferido (Instagram, LinkedIn, etc). */
  canal: string;
  /** Optional: frequência desejada (ex: 3x por semana). */
  frequencia: string;
}

export interface CalendarioPost {
  /** 1-30 day number in the calendar. */
  day: number;
  /** Pillar: authority, connection, offer, trends (per matriz 40/30/20/10). */
  pillar: 'autoridade' | 'conexao' | 'oferta' | 'tendencia';
  format: string;          // post, reel, carrossel, story, live…
  title: string;           // headline of the post
  hook: string;            // opening line
  outline: string;         // short outline / key points
  cta: string;             // call to action
}

export interface CalendarioOutput {
  posts: CalendarioPost[];
  /** Short opening note about the editorial strategy. Markdown allowed. */
  editorial_note: string;
}

// Shape for activity_key = 'bloco-6-touchpoints'.
// Multi-select per category + niche context → mental map + AI gap analysis.
export type TouchpointCategory = 'online' | 'offline' | 'humano' | 'produto_servico';

export interface TouchpointsInput {
  /** Business niche/sector (free text). */
  nicho: string;
  /** Selected touchpoint ids the user claims to have well-implemented today. */
  selected: Record<TouchpointCategory, string[]>;
}

export interface TouchpointsGap {
  category: TouchpointCategory;
  title: string;
  why_it_matters: string;
}

export interface TouchpointsOutput {
  /** Short interpretive narrative (markdown). */
  narrative: string;
  /** Ordered list of missing/weak touchpoints specific to the niche. */
  priority_gaps: TouchpointsGap[];
}

// Shape for activity_key = 'bloco-6-jornada-cliente'.
// Likert 1-5 across 5 journey stages, several questions per stage.
export type JornadaStage = 'descoberta' | 'primeiro_contato' | 'durante_compra' | 'entrega' | 'pos_venda';

export interface JornadaStageScores {
  stage: JornadaStage;
  /** Array of 1-5 scores matching questions for that stage. */
  answers: number[];
}

export interface JornadaInput {
  stages: JornadaStageScores[];
}

export interface JornadaStageResult {
  stage: JornadaStage;
  average: number;    // 1.0-5.0
  verdict: 'critico' | 'atencao' | 'saudavel';
}

export interface JornadaOutput {
  overall_average: number;
  stage_results: JornadaStageResult[];
  /** Stage that most urgently needs improvement. */
  weakest_stage: JornadaStage;
  /** 3-5 concrete recommendations, starting with the weakest stage. */
  recommendations: string[];
  /** 1-2 paragraph narrative interpretation. Markdown allowed. */
  narrative: string;
}

// Shape for activity_key = 'bloco-5-brand-story'.
// Framework de Brand Story em 5 elementos. AI returns 3 output variants:
// a 60-second narrative, a paragraph + frase, and three taglines.
export interface BrandStoryInput {
  origem: string;
  problema: string;
  transformacao: string;
  prova: string;
  futuro: string;
}

export interface BrandStoryOutput {
  /** Narrativa de até 60 segundos (120-180 palavras). Markdown allowed. */
  narrative_60s: string;
  /** Paragraph + single punchline frase. */
  paragraph_plus_frase: { paragraph: string; frase: string };
  /** Exactly 3 taglines. */
  taglines: string[];
}

// Shape for activity_key = 'bloco-5-tom-de-voz'.
// 5 Likert 1-5 scores on brand voice spectrum. AI returns a "Guia de Tom de Voz".
export interface TomVozInput {
  /** 1 = totally Formal, 5 = totally Informal */
  formal_informal: number;
  /** 1 = totally Técnico, 5 = totally Acessível */
  tecnico_acessivel: number;
  /** 1 = totally Sério, 5 = totally Bem-humorado */
  serio_humorado: number;
  /** 1 = totally Direto, 5 = totally Narrativo */
  direto_narrativo: number;
  /** 1 = totally Distante, 5 = totally Próximo */
  distante_proximo: number;
}

export interface TomVozOutput {
  /** One-line summary of the voice (max 15 words). */
  one_liner: string;
  /** Full markdown guide: Como a marca fala / Como NÃO fala / 3 exemplos prontos. */
  tom_de_voz_guide: string;
}

// Shape for activity_key = 'bloco-5-personalidade'.
// Four grouped chip-style lists with fixed quotas.
export interface PersonalidadeInput {
  adjetivos_e: string[];          // exactly 5
  adjetivos_nunca_e: string[];    // exactly 5
  palavras_sempre: string[];      // exactly 3
  palavras_nunca: string[];       // exactly 3
}

export interface PersonalidadeOutput {
  /** 1-paragraph synthesis of the brand personality, markdown allowed. */
  synthesis: string;
}

// Shape for activity_key = 'bloco-4-posicionamento'.
// 6-step framework: para / que_precisa_de / categoria / beneficio / diferente_de / porque.
// AI synthesizes one polished declaração de posicionamento + rationale.
export interface PosicionamentoInput {
  para: string;
  que_precisa_de: string;
  categoria: string;
  beneficio: string;
  diferente_de: string;
  porque: string;
}

export interface PosicionamentoOutput {
  /** 1-paragraph declaração integrating all 6 components. */
  declaracao: string;
  /** Short paragraph explaining the synthesis. Markdown allowed. */
  explanation: string;
}

// Shape for activity_key = 'bloco-4-cinco-formas'.
// 5 formas de diferenciação: user describes current state in each.
// AI returns a strength rating (fraco/medio/forte) + justification per forma,
// plus an overall narrative about where to invest.
export type DiferenciacaoForma = 'produto' | 'servico' | 'experiencia' | 'marca' | 'preco';
export type DiferenciacaoStrength = 'fraco' | 'medio' | 'forte';

export interface CincoFormasInput {
  /** User's description of current state per forma. Order: produto, servico, experiencia, marca, preco. */
  formas: Array<{ forma: DiferenciacaoForma; description: string }>;
}

export interface CincoFormasRating {
  forma: DiferenciacaoForma;
  strength: DiferenciacaoStrength;
  /** 1-sentence justification for the rating. */
  justification: string;
}

export interface CincoFormasOutput {
  ratings: CincoFormasRating[];
  /** Short narrative: where to invest, which forma to avoid (preço), 1 concrete suggestion. */
  narrative: string;
}

// Shape for activity_key = 'bloco-3-golden-circle'.
// 3-layer propósito framework (Simon Sinek): por_que / como / o_que.
// AI synthesizes a "Existimos para…" propósito statement plus rationale.
export interface GoldenCircleInput {
  por_que: string;
  como: string;
  o_que: string;
}

export interface GoldenCircleOutput {
  /** 1-sentence propósito statement starting with "Existimos para…" or similar. */
  proposito_statement: string;
  /** Short paragraph explaining the synthesis. Markdown allowed. */
  rationale: string;
}

// Shape for activity_key = 'bloco-3-valores'.
// Three core values (title + comportamento gerado + violacao detectada),
// plus a global list of keyword chips that shape tone. AI returns a
// refined version of the three values + a short rationale paragraph.
export interface ValueItem {
  title: string;
  comportamento_gerado: string;
  violacao_detectada: string;
}

export interface ValuesInput {
  valores: ValueItem[];        // length 3
  palavras_chave: string[];
}

export interface ValuesOutput {
  refined_valores: ValueItem[]; // length 3, same order as input
  /** Per-value explanation (1 sentence each) of what was refined and why. Length 3, same order. Added Apr 2026. */
  refinement_notes?: string[];
  rationale: string;            // markdown paragraph
}

// Shape for activity_key = 'bloco-3-visao'.
// Four inputs (Onde estará / Fazendo o que / Para quantas pessoas / Até quando)
// → AI-synthesized vision statement + short explanation.
export interface VisionInput {
  onde_estara: string;
  fazendo_o_que: string;
  para_quantas_pessoas: string;
  ate_quando: string;
}

export interface VisionOutput {
  /** 1-sentence vision statement with clear horizon and scale. */
  vision_statement: string;
  /** Short paragraph explaining choices + one refinement suggestion. Markdown allowed. */
  explanation: string;
}

// Shape for activity_key = 'bloco-3-missao'.
// Three inputs from the "Construindo a Missão" table → AI-synthesized
// mission statement + 1-paragraph explanation of the choices.
export interface MissionInput {
  o_que_faz: string;
  para_quem: string;
  como: string;
}

export interface MissionOutput {
  /** 1-sentence polished mission statement (~20-35 words). */
  mission_statement: string;
  /** 1-paragraph explanation of choices and tradeoffs. Markdown allowed. */
  explanation: string;
}

// Shape for activity_key = 'bloco-2-iceberg-mapping'.
// 9 invisible fundamentals of brand identity. For each, the user says
// whether it's already defined and (if yes) describes it.
export interface IcebergElementInput {
  /** Whether the user considers this element already defined in their brand. */
  defined: boolean;
  /** Free-text description of the current state (empty if defined=false). */
  description: string;
}

export interface IcebergMappingInput {
  /** Array of 9 entries, one per fundamental. Order matches the component's element list. */
  elements: IcebergElementInput[];
}

export interface IcebergElementFeedback {
  /** Short AI comment: for defined items, critique/reinforce; for missing items, a nudge. */
  note: string;
}

export interface IcebergPriorityAction {
  title: string;
  description: string;
  /** 1-based indices of the elements this action addresses. */
  addresses: number[];
}

export interface IcebergMappingOutput {
  defined_count: number;      // 0..9
  total: number;              // always 9
  /** 1-2 paragraph AI read of the pattern. Markdown allowed. */
  narrative: string;
  /** AI-written first priority — typically tied to Propósito if missing. */
  starting_point: string;
  /** 3-4 ordered actions, most urgent first. */
  priority_actions: IcebergPriorityAction[];
  /** Optional per-element comments (length may be less than 9). */
  element_feedback?: IcebergElementFeedback[];
}

// Shape for activity_key = 'bloco-2-audit-10-dimensoes'.
// Stores the 10 Likert scores (1-5) the user gave to each branding dimension,
// and the derived total + tier interpretation per the Turbo curriculum.
export type BrandingTier = 'fundacao' | 'base_gaps' | 'em_desenvolvimento' | 'estruturada';

export interface BrandingAudit10DInput {
  /** Array of 10 scores, 1-5 each, one per dimension (order matches the dimension list in the component). */
  scores: number[];
}

export interface BrandingPriorityAction {
  /** Short action title — 3-6 words. */
  title: string;
  /** 1-2 sentences with the "what to do this week" detail. */
  description: string;
  /** 1-based dimension numbers this action targets. */
  addresses: number[];
}

export interface BrandingAudit10DOutput {
  total: number;            // 10..50
  tier: BrandingTier;
  tier_label: string;       // "Marca estruturada e consistente" etc.
  tier_description: string; // Short paragraph shown under the tier.
  /** AI-written narrative interpreting the overall pattern. Markdown allowed. */
  narrative: string;
  /** 3-4 prioritized actions, ordered from most urgent. */
  priority_actions: BrandingPriorityAction[];
}

// Shape of input for activity_key = 'bloco-1-prompt-estruturado'.
// Each field is the user-typed content for one of the 5 elementos.
// `compiled_prompt` is composed server-side and stored for auditability.
export interface PromptEstruturadoInput {
  papel: string;
  contexto: string;
  tarefa: string;
  formato: string;
  restricao: string;
  compiled_prompt: string;
}

// ═══════════════════════════════════════════════════════
// BRANDING / MARKETING — additional Turbo activities (Apr 2026)
// ═══════════════════════════════════════════════════════

// activity_key = 'mkt-bloco-4-canais-midia'
export type CanaisMidiaMetaPrincipal = 'leads' | 'vendas' | 'awareness';
export interface CanaisMidiaInput {
  empresa: string;
  publico: string;
  meta_principal: CanaisMidiaMetaPrincipal;
  orcamento_mensal: number;
  canais_atuais: string[];
}
export type CanalPrioridade = 'alta' | 'media' | 'baixa';
export interface CanaisMidiaOutput {
  canais_recomendados: Array<{ canal: string; justificativa: string; prioridade: CanalPrioridade }>;
  alocacao_orcamento: Array<{ canal: string; percentual: number; valor_sugerido: number }>;
  quick_wins: string[];      // 3 ações 7 dias
  erros_evitar: string[];    // 3
  narrative: string;         // markdown
}

// activity_key = 'mkt-bloco-4-ia-anuncios'
export type IaAnunciosObjetivo = 'conversao' | 'leads' | 'trafego';
export type IaAnunciosPlataforma = 'meta' | 'google' | 'tiktok' | 'linkedin';
export interface IaAnunciosInput {
  empresa: string;
  produto: string;
  publico: string;
  objetivo_campanha: IaAnunciosObjetivo;
  plataforma: IaAnunciosPlataforma;
}
export type AnuncioAngulo = 'dor' | 'desejo' | 'contraste';
export interface IaAnunciosOutput {
  segmentacao_sugerida: string[];
  copy_anuncios: Array<{ titulo: string; corpo: string; cta: string; angulo: AnuncioAngulo }>;
  image_prompt: string;    // system prompt pronto para gerar imagem
  testes_ab: string[];     // 3 testes estruturados
  kpis_monitorar: string[];
  orcamento_diario_sugerido: string;
}

// activity_key = 'mkt-bloco-5-stack-marketing'
export interface StackMarketingInput {
  empresa: string;
  produto_principal: string;
  ticket_medio: string;
  publico_descrito: string;
  canais_em_uso: string[];
  ja_usa_ia: boolean;
}
export type StackFuncao =
  | 'captacao_lead'
  | 'isca'
  | 'oferta_direta'
  | 'automacao'
  | 'crm'
  | 'whatsapp';
export interface StackMarketingStackItem {
  funcao: StackFuncao;
  ferramenta_atual: string | null;
  ferramenta_recomendada: string;
  porque: string;
  prioridade: CanalPrioridade;
}
export interface StackMarketingOutput {
  diagnostico_atual: string;
  stack_ideal: StackMarketingStackItem[];
  ias_captacao: string[];
  ias_oferta_direta: string[];
  exemplos_praticos: string[];
  primeira_acao: string;
}

// activity_key = 'mkt-bloco-5-email-nutricao'
export type EmailTom = 'consultivo' | 'provocador' | 'empatico' | 'direto';
export type EmailObjetivo = 'vender' | 'aquecer' | 'educar' | 'reativar';
export interface EmailNutricaoInput {
  empresa: string;
  produto: string;
  publico: string;
  tom_de_voz: EmailTom;
  objetivo_da_sequencia: EmailObjetivo;
  oferta_final: string;
}
export interface EmailNutricaoEmail {
  numero: 1 | 2 | 3 | 4 | 5;
  assunto: string;
  preview: string;
  corpo_markdown: string;
  cta: string;
  objetivo_do_email: string;
  horario_envio_sugerido: string;
}
export interface EmailNutricaoOutput {
  emails: EmailNutricaoEmail[]; // 5
  banner_prompt: string;        // system prompt para gerar banner
  timing_recomendado: string[]; // d+1, d+3, ...
  metricas_acompanhar: string[];
}

// activity_key = 'mkt-bloco-7-dashboard'
export interface DashboardMktInput {
  empresa: string;
  leads_ultimos_30_dias: number;
  custo_total: number;
  conversao_lead_venda: number; // percentual 0-100
  ticket_medio: number;
  principais_canais: string;
  principal_gargalo_percebido: string;
}
export type DashboardEsforco = 'baixo' | 'medio' | 'alto';
export interface DashboardMktAjuste {
  acao: string;
  impacto_esperado: string;
  quem_executa: string;
  esforco: DashboardEsforco;
}
export interface DashboardMktOutput {
  diagnostico: string;            // markdown
  cpl_atual: number;
  cpl_benchmark: string;          // faixa textual (e.g. "R$ 20-40 para o segmento")
  ctr_estimado: 'saudavel' | 'atencao' | 'critico';
  gargalo_confirmado: string;     // com justificativa numérica
  ajustes_7_dias: DashboardMktAjuste[]; // 3-5
  kpis_semana: string[];
  alerta_critico: string | null;
}

// activity_key = 'mkt-bloco-8-cac-ltv'
// User submits only the 5 numeric fields. Edge function computes CAC,
// LTV, razão and payback deterministically, then asks Claude to pick the
// faixa, write the implicação prática and the rest of the analysis.
export type CacLtvFaixa = 'lt1' | '1to3' | '3plus' | '5plus';
export interface CacLtvInput {
  investimento_mkt_vendas: number;       // R$ no último mês
  novos_clientes: number;                // quantidade no último mês
  ticket_medio: number;                  // R$ por venda
  frequencia_compra_anual: number;       // vezes por ano
  duracao_relacionamento_anos: number;   // anos
}
export interface CacLtvOutput {
  // echo of input
  investimento_mkt_vendas: number;
  novos_clientes: number;
  ticket_medio: number;
  frequencia_compra_anual: number;
  duracao_relacionamento_anos: number;
  // deterministic math
  cac: number;                           // investimento / novos_clientes
  ltv: number;                           // ticket * freq * duracao
  razao_ltv_cac: number;                 // ltv / cac
  payback_meses: number;                 // cac / (ticket * (freq / 12))
  // AI-generated
  faixa: CacLtvFaixa;                    // bucket picked from the ratio
  implicacao_pratica: string;            // 1 paragraph — what this means for the operation
  diagnostico_estrategico: string;       // markdown — AI interpretation
  prioridades_acao: string[];            // 3-5 concrete actions
  alerta: string | null;                 // red flag, or null when healthy
}

// activity_key = 'mkt-bloco-8-churn-retencao'
// Compute-mode: calcula churn mensal/anual + retenção a partir de base e
// cancelamentos, posiciona contra benchmark e captura ação prioritária.
export type ChurnModeloNegocio = 'saas' | 'consultoria' | 'b2c' | 'outro';
export type ChurnDiagnostico = 'abaixo' | 'no_limite' | 'acima';
export type ChurnTendenciaCohorts = 'melhorando' | 'estavel' | 'piorando' | 'nao_sei';
export interface ChurnRetencaoInput {
  modelo_negocio: ChurnModeloNegocio;
  base_ativa_inicio_mes: number;
  clientes_perdidos_mes: number;
  diagnostico_vs_benchmark: ChurnDiagnostico;
  tendencia_cohorts: ChurnTendenciaCohorts;
  causa_principal: string;
  acao_prioritaria: string;
  impacto_ltv_estimado_reais: number;
}
export interface ChurnRetencaoOutput extends ChurnRetencaoInput {
  churn_mensal_pct: number;
  retencao_mensal_pct: number;
  churn_anual_projetado_pct: number;
  analise_retencao: string;              // markdown — AI analysis
  tacticas_recomendadas: string[];       // AI — 3-5 tactics by modelo
  proxima_metrica: string;               // AI — single complementary metric
}

// activity_key = 'mkt-bloco-8-persona'
// AI-assisted persona synthesis. Student writes the principal persona
// in the persona's own words; the AI produces a synthesized one-pager,
// extracted vocabulary, message hooks and any gaps in the inputs.
export interface PersonaInput {
  nome_idade_contexto: string;
  maior_dor: string;
  ja_tentou: string;
  frase_exata: string;
  palavras_usadas: string;
  gatilho_decisao: string;
}
export interface PersonaOutput extends PersonaInput {
  sintese_persona: string;               // markdown — AI persona one-pager
  vocabulario_chave: string[];           // AI — short phrases ready for copy
  ganchos_mensagem: string[];            // AI — headlines/CTAs
  gaps_identificados: string[];          // AI — missing/weak inputs (0-3)
}

export interface MaestroDatabase {
  maestro: {
    Tables: {
      checkins: {
        Row: {
          id: string;
          user_id: string;
          day_number: number;
          method: CheckinMethod;
          verified_at: string;
          metadata: Record<string, unknown> | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          day_number: number;
          method: CheckinMethod;
          verified_at?: string;
          metadata?: Record<string, unknown> | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          day_number?: number;
          method?: CheckinMethod;
          verified_at?: string;
          metadata?: Record<string, unknown> | null;
          created_at?: string;
        };
      };
      event_config: {
        Row: {
          id: string;
          venue_name: string;
          latitude: number;
          longitude: number;
          radius_meters: number;
          active_day: number;
          code_secret: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_name?: string;
          latitude: number;
          longitude: number;
          radius_meters?: number;
          active_day?: number;
          code_secret?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_name?: string;
          latitude?: number;
          longitude?: number;
          radius_meters?: number;
          active_day?: number;
          code_secret?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      user_roles: {
        Row: {
          id: string;
          user_id: string;
          role: MaestroAppRole;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role?: MaestroAppRole;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: MaestroAppRole;
          created_at?: string;
        };
      };
      profiles: {
        Row: {
          id: string;
          user_id: string;
          display_name: string | null;
          avatar_url: string | null;
          bio: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          display_name?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      instagram_analyses: {
        Row: {
          id: string;
          user_id: string;
          instagram_username: string;
          status: AnalysisStatus;
          scraped_data: Record<string, unknown> | null;
          analysis_result: Record<string, unknown> | null;
          error_message: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          instagram_username: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          instagram_username?: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
      };
      website_analyses: {
        Row: {
          id: string;
          user_id: string;
          website_url: string;
          status: AnalysisStatus;
          scraped_data: Record<string, unknown> | null;
          analysis_result: Record<string, unknown> | null;
          error_message: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          website_url: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          website_url?: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
      };
      linkedin_analyses: {
        Row: {
          id: string;
          user_id: string;
          linkedin_url: string;
          status: AnalysisStatus;
          scraped_data: Record<string, unknown> | null;
          analysis_result: Record<string, unknown> | null;
          error_message: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          linkedin_url: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          linkedin_url?: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
      };
      google_reviews_analyses: {
        Row: {
          id: string;
          user_id: string;
          search_query: string;
          place_name: string | null;
          place_url: string | null;
          place_id: string | null;
          status: AnalysisStatus;
          scraped_data: Record<string, unknown> | null;
          analysis_result: Record<string, unknown> | null;
          error_message: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          search_query: string;
          place_name?: string | null;
          place_url?: string | null;
          place_id?: string | null;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          search_query?: string;
          place_name?: string | null;
          place_url?: string | null;
          place_id?: string | null;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
      };
      tiktok_analyses: {
        Row: {
          id: string;
          user_id: string;
          tiktok_username: string;
          status: AnalysisStatus;
          scraped_data: Record<string, unknown> | null;
          analysis_result: Record<string, unknown> | null;
          error_message: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          tiktok_username: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          tiktok_username?: string;
          status?: AnalysisStatus;
          scraped_data?: Record<string, unknown> | null;
          analysis_result?: Record<string, unknown> | null;
          error_message?: string | null;
          created_at?: string;
          completed_at?: string | null;
        };
      };
      program_state: {
        Row: {
          id: string;
          unlocked_modules: number[];
          updated_at: string;
          updated_by: string | null;
          tools_unlocked: boolean;
        };
        Insert: {
          id?: string;
          unlocked_modules?: number[];
          updated_at?: string;
          updated_by?: string | null;
          tools_unlocked?: boolean;
        };
        Update: {
          id?: string;
          unlocked_modules?: number[];
          updated_at?: string;
          updated_by?: string | null;
          tools_unlocked?: boolean;
        };
      };
      event_config: {
        Row: {
          id: string;
          venue_name: string;
          latitude: number;
          longitude: number;
          radius_meters: number;
          active_day: number;
          code_secret: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          venue_name?: string;
          latitude: number;
          longitude: number;
          radius_meters?: number;
          active_day?: number;
          code_secret?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          venue_name?: string;
          latitude?: number;
          longitude?: number;
          radius_meters?: number;
          active_day?: number;
          code_secret?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      checkins: {
        Row: {
          id: string;
          user_id: string;
          day_number: number;
          method: 'geolocation' | 'access_code' | 'admin_override';
          verified_at: string;
          metadata: Record<string, unknown> | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          day_number: number;
          method: 'geolocation' | 'access_code' | 'admin_override';
          verified_at?: string;
          metadata?: Record<string, unknown> | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          day_number?: number;
          method?: 'geolocation' | 'access_code' | 'admin_override';
          verified_at?: string;
          metadata?: Record<string, unknown> | null;
          created_at?: string;
        };
      };
      saved_venues: {
        Row: {
          id: string;
          name: string;
          latitude: number;
          longitude: number;
          radius_meters: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          latitude: number;
          longitude: number;
          radius_meters?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          latitude?: number;
          longitude?: number;
          radius_meters?: number;
          created_at?: string;
        };
      };
      activity_submissions: {
        Row: {
          id: string;
          user_id: string;
          activity_key: string;
          day: number;
          bloco_id: number;
          input: Record<string, unknown>;
          output: Record<string, unknown>;
          model: string | null;
          created_at: string;
          business_id: string | null;
          product_id: string | null;
          // BRL-278: Playbook/Planejamento geram em background; demais
          // atividades inserem sem status (default 'completed').
          status: 'generating' | 'completed' | 'failed';
          error_message: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          activity_key: string;
          day: number;
          bloco_id: number;
          input: Record<string, unknown>;
          output: Record<string, unknown>;
          model?: string | null;
          created_at?: string;
          business_id?: string | null;
          product_id?: string | null;
          status?: 'generating' | 'completed' | 'failed';
          error_message?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          activity_key?: string;
          day?: number;
          bloco_id?: number;
          input?: Record<string, unknown>;
          output?: Record<string, unknown>;
          model?: string | null;
          created_at?: string;
          business_id?: string | null;
          product_id?: string | null;
          status?: 'generating' | 'completed' | 'failed';
          error_message?: string | null;
        };
      };
      enrollment_events: {
        Row: MaestroEnrollmentEvent;
        Insert: {
          id?: string;
          slug: string;
          name: string;
          access_code: string;
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          access_code?: string;
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
        };
      };
      event_enrollments: {
        Row: MaestroEventEnrollment;
        Insert: Omit<MaestroEventEnrollment, 'enrolled_at'> & { enrolled_at?: string };
        Update: Partial<MaestroEventEnrollment>;
      };
      paid_subscriptions: {
        Row: MaestroPaidSubscription;
        Insert: Omit<MaestroPaidSubscription, 'granted_at' | 'created_at'> & {
          granted_at?: string;
          created_at?: string;
        };
        Update: Partial<MaestroPaidSubscription>;
      };
    };
    Enums: {
      app_role: MaestroAppRole;
    };
    Functions: {
      unlocked_days: {
        Args: Record<string, never>;
        Returns: number[];
      };
    };
  };
}
