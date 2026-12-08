import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "generate-brand-audit-report";
const log = createLogger(FN);

// ── Brand Audit Structure (condensed for prompt context) ──────────

interface Indicator { id: string; label: string }
interface Criterion { id: string; name: string; weight: number; indicators: Indicator[] }
interface Dimension { id: string; name: string; criteria: Criterion[] }

const DIMENSIONS: Dimension[] = [
  { id: "d1", name: "Core Strategy", criteria: [
    { id: "d1-c1", name: "Propósito", weight: 4.1667, indicators: [
      { id: "d1-c1-i1", label: "Existe declaração de propósito documentada" },
      { id: "d1-c1-i2", label: "O propósito é específico e ligado à transformação do cliente" },
      { id: "d1-c1-i3", label: "Time consegue explicar o propósito de forma consistente" },
      { id: "d1-c1-i4", label: "O propósito aparece nas decisões/ofertas (evidências)" },
      { id: "d1-c1-i5", label: "O público responde/entende o propósito (feedback/engajamento)" },
    ]},
    { id: "d1-c2", name: "Missão & Visão", weight: 4.1667, indicators: [
      { id: "d1-c2-i1", label: "Missão define claramente o que fazemos hoje" },
      { id: "d1-c2-i2", label: "Visão define futuro e horizonte (5–10 anos)" },
      { id: "d1-c2-i3", label: "Missão/visão são compatíveis com modelo de negócio e capacidades" },
      { id: "d1-c2-i4", label: "São usadas em planejamento e priorização (evidência)" },
      { id: "d1-c2-i5", label: "São comunicadas internamente e/ou externamente" },
    ]},
    { id: "d1-c3", name: "Valores", weight: 4.1667, indicators: [
      { id: "d1-c3-i1", label: "Valores (3–5) estão documentados" },
      { id: "d1-c3-i2", label: "Cada valor tem definição comportamental (o que significa na prática)" },
      { id: "d1-c3-i3", label: "Valores influenciam contratação/avaliação/decisão (processos)" },
      { id: "d1-c3-i4", label: "Valores aparecem na comunicação e na experiência do cliente" },
      { id: "d1-c3-i5", label: "Não há contradição entre valores declarados e comportamento observado" },
    ]},
    { id: "d1-c4", name: "Público-alvo & Segmentação", weight: 4.1667, indicators: [
      { id: "d1-c4-i1", label: "ICP/personas definidos (demográfico + psicográfico)" },
      { id: "d1-c4-i2", label: "Dores, desejos e JTBD estão mapeados" },
      { id: "d1-c4-i3", label: "Segmentos priorizados com proposta por segmento" },
      { id: "d1-c4-i4", label: "Insights baseados em pesquisa/dados (não só achismo)" },
      { id: "d1-c4-i5", label: "Oferta e mensagem adaptam por segmento sem perder consistência" },
    ]},
    { id: "d1-c5", name: "Posicionamento", weight: 4.1667, indicators: [
      { id: "d1-c5-i1", label: "Existe declaração de posicionamento formalizada" },
      { id: "d1-c5-i2", label: "Posicionamento é diferenciado vs. concorrência" },
      { id: "d1-c5-i3", label: "Posicionamento é sustentável (capaz de entregar o que promete)" },
      { id: "d1-c5-i4", label: "Posicionamento se reflete em comunicação, oferta e precificação" },
      { id: "d1-c5-i5", label: "Público reconhece/confirma o posicionamento (pesquisa ou feedback)" },
    ]},
    { id: "d1-c6", name: "Proposta de Valor", weight: 4.1667, indicators: [
      { id: "d1-c6-i1", label: "Proposta de valor documentada (canvas ou equivalente)" },
      { id: "d1-c6-i2", label: "Benefício central é claro e tangível para o cliente" },
      { id: "d1-c6-i3", label: "Proposta diferencia-se da concorrência em pelo menos 1 eixo" },
      { id: "d1-c6-i4", label: "Proposta é comunicada em landing page, pitch e materiais" },
      { id: "d1-c6-i5", label: "Conversão/retenção confirmam que o cliente percebe o valor" },
    ]},
  ]},
  { id: "d2", name: "Storytelling", criteria: [
    { id: "d2-c1", name: "Narrativa de Marca", weight: 3.75, indicators: [
      { id: "d2-c1-i1", label: "Existe uma história de marca documentada" },
      { id: "d2-c1-i2", label: "Narrativa conecta origem, desafio e transformação" },
      { id: "d2-c1-i3", label: "Narrativa gera identificação com o público" },
      { id: "d2-c1-i4", label: "Narrativa é usada em comunicação/vendas (não só interna)" },
      { id: "d2-c1-i5", label: "Conteúdos e campanhas reforçam a narrativa (coerência)" },
    ]},
    { id: "d2-c2", name: "Pilares de Mensagem", weight: 3.75, indicators: [
      { id: "d2-c2-i1", label: "3–5 pilares de mensagem definidos" },
      { id: "d2-c2-i2", label: "Cada pilar ligado a benefício percebido pelo público" },
      { id: "d2-c2-i3", label: "Pilares orientam pauta de conteúdo e comunicação" },
      { id: "d2-c2-i4", label: "Equipe sabe quais são e usa no dia a dia" },
      { id: "d2-c2-i5", label: "Consistência entre pilares e experiência real do cliente" },
    ]},
    { id: "d2-c3", name: "Personalidade & Arquétipo", weight: 3.75, indicators: [
      { id: "d2-c3-i1", label: "Arquétipo ou personalidade de marca definidos" },
      { id: "d2-c3-i2", label: "Personalidade se reflete em tom, visual e atendimento" },
      { id: "d2-c3-i3", label: "Existe coerência entre personalidade declarada e percebida" },
      { id: "d2-c3-i4", label: "Personalidade diferencia a marca no segmento" },
      { id: "d2-c3-i5", label: "Conteúdo e campanhas expressam a personalidade consistentemente" },
    ]},
    { id: "d2-c4", name: "Slogan / Elevator Pitch", weight: 3.75, indicators: [
      { id: "d2-c4-i1", label: "Slogan ou tagline existe e é usado" },
      { id: "d2-c4-i2", label: "Elevator pitch (30s) está formulado e testado" },
      { id: "d2-c4-i3", label: "Slogan é memorável e diferenciador" },
      { id: "d2-c4-i4", label: "Equipe usa o pitch de forma consistente" },
      { id: "d2-c4-i5", label: "Público menciona/reconhece o slogan (espontâneo)" },
    ]},
  ]},
  { id: "d3", name: "Identidade Verbal", criteria: [
    { id: "d3-c1", name: "Tom de Voz", weight: 3.75, indicators: [
      { id: "d3-c1-i1", label: "Tom de voz documentado com adjetivos e exemplos" },
      { id: "d3-c1-i2", label: "Variação por canal definida (formal/informal conforme contexto)" },
      { id: "d3-c1-i3", label: "Equipe de comunicação usa tom consistente" },
      { id: "d3-c1-i4", label: "Tom diferencia a marca do setor/concorrência" },
      { id: "d3-c1-i5", label: "Público reconhece o tom como característico da marca" },
    ]},
    { id: "d3-c2", name: "Regras de Linguagem", weight: 3.75, indicators: [
      { id: "d3-c2-i1", label: "Guia de escrita/linguagem existe" },
      { id: "d3-c2-i2", label: "Palavras-chave e termos proprietários definidos" },
      { id: "d3-c2-i3", label: "Termos proibidos ou que a marca evita estão listados" },
      { id: "d3-c2-i4", label: "Regras cobrem formatos digitais e presenciais" },
      { id: "d3-c2-i5", label: "Novas peças são revisadas com base no guia" },
    ]},
    { id: "d3-c3", name: "Sistema de Naming", weight: 3.75, indicators: [
      { id: "d3-c3-i1", label: "Critérios para nomear produtos/serviços/linhas definidos" },
      { id: "d3-c3-i2", label: "Nomes atuais seguem padrão coerente" },
      { id: "d3-c3-i3", label: "Naming reforça posicionamento e proposta de valor" },
      { id: "d3-c3-i4", label: "Naming é testado com público (feedback/compreensão)" },
      { id: "d3-c3-i5", label: "Não há confusão ou sobreposição de nomes na oferta" },
    ]},
    { id: "d3-c4", name: "Consistência Omnicanal", weight: 3.75, indicators: [
      { id: "d3-c4-i1", label: "Mensagem é consistente entre canais (site, redes, ads, email)" },
      { id: "d3-c4-i2", label: "Tom se adapta ao canal sem perder identidade" },
      { id: "d3-c4-i3", label: "Copywriting segue diretrizes em todos os pontos de contato" },
      { id: "d3-c4-i4", label: "Não há contradição entre mensagem online e offline" },
      { id: "d3-c4-i5", label: "CTA e linguagem comercial são padronizados" },
    ]},
  ]},
  { id: "d4", name: "Experiência", criteria: [
    { id: "d4-c1", name: "Princípios de Experiência", weight: 5, indicators: [
      { id: "d4-c1-i1", label: "Princípios de CX/UX documentados" },
      { id: "d4-c1-i2", label: "Princípios refletem promessa de marca" },
      { id: "d4-c1-i3", label: "Princípios são conhecidos pela equipe" },
      { id: "d4-c1-i4", label: "Decisões de experiência são baseadas nos princípios" },
      { id: "d4-c1-i5", label: "Clientes percebem/validam a experiência prometida" },
    ]},
    { id: "d4-c2", name: "Jornada & Touchpoints", weight: 5, indicators: [
      { id: "d4-c2-i1", label: "Jornada do cliente mapeada (pré-venda → pós-venda)" },
      { id: "d4-c2-i2", label: "Touchpoints críticos identificados e priorizados" },
      { id: "d4-c2-i3", label: "Cada touchpoint tem padrão de marca definido" },
      { id: "d4-c2-i4", label: "Métricas de satisfação por etapa (NPS, CSAT, etc.)" },
      { id: "d4-c2-i5", label: "Melhorias na jornada são implementadas com recorrência" },
    ]},
    { id: "d4-c3", name: "Comportamentos de Atendimento", weight: 5, indicators: [
      { id: "d4-c3-i1", label: "Scripts/guidelines de atendimento existem" },
      { id: "d4-c3-i2", label: "Treinamento da equipe inclui postura de marca" },
      { id: "d4-c3-i3", label: "Atendimento reflete tom de voz e valores" },
      { id: "d4-c3-i4", label: "Feedback de atendimento é coletado e usado" },
      { id: "d4-c3-i5", label: "Consistência entre canais de atendimento (chat, telefone, presencial)" },
    ]},
    { id: "d4-c4", name: "Cultura Interna", weight: 5, indicators: [
      { id: "d4-c4-i1", label: "Cultura interna reflete valores da marca" },
      { id: "d4-c4-i2", label: "Onboarding inclui brand immersion" },
      { id: "d4-c4-i3", label: "Colaboradores são embaixadores naturais da marca" },
      { id: "d4-c4-i4", label: "Clima organizacional é compatível com promessa externa" },
      { id: "d4-c4-i5", label: "Retenção de talentos está alinhada com proposta de valor interna" },
    ]},
  ]},
  { id: "d5", name: "Identidade Visual", criteria: [
    { id: "d5-c1", name: "Sistema Visual", weight: 3.75, indicators: [
      { id: "d5-c1-i1", label: "Logo possui versões e regras de uso documentadas" },
      { id: "d5-c1-i2", label: "Paleta de cores definida com códigos (primárias + secundárias)" },
      { id: "d5-c1-i3", label: "Tipografia principal e secundária definidas" },
      { id: "d5-c1-i4", label: "Elementos gráficos de apoio (ícones, texturas, patterns)" },
      { id: "d5-c1-i5", label: "Sistema funciona em digital e impresso" },
    ]},
    { id: "d5-c2", name: "Layout & Grid", weight: 3.75, indicators: [
      { id: "d5-c2-i1", label: "Grid/layout padrão definido para peças recorrentes" },
      { id: "d5-c2-i2", label: "Hierarquia visual é clara e consistente" },
      { id: "d5-c2-i3", label: "Templates existem para formatos-chave (social, apresentação, etc.)" },
      { id: "d5-c2-i4", label: "Equipe de design segue o grid no dia a dia" },
      { id: "d5-c2-i5", label: "Variações visuais respeitam regras sem parecer 'genérico'" },
    ]},
    { id: "d5-c3", name: "Imagética & Assets", weight: 3.75, indicators: [
      { id: "d5-c3-i1", label: "Estilo fotográfico definido (moodboard, diretrizes)" },
      { id: "d5-c3-i2", label: "Banco de imagens/vídeos aprovado existe" },
      { id: "d5-c3-i3", label: "Ilustrações e grafismos seguem padrão coerente" },
      { id: "d5-c3-i4", label: "Motion design tem diretrizes (se aplicável)" },
      { id: "d5-c3-i5", label: "Assets visuais reforçam posicionamento e personalidade" },
    ]},
    { id: "d5-c4", name: "Acessibilidade & Coerência", weight: 3.75, indicators: [
      { id: "d5-c4-i1", label: "Contraste de cores atende padrões mínimos de acessibilidade" },
      { id: "d5-c4-i2", label: "Fontes são legíveis em todos os tamanhos de tela" },
      { id: "d5-c4-i3", label: "Identidade visual é reconhecível mesmo sem logo" },
      { id: "d5-c4-i4", label: "Visual é coerente entre todos os canais" },
      { id: "d5-c4-i5", label: "Atualizações visuais são feitas sem perder identidade" },
    ]},
  ]},
  { id: "d6", name: "Aplicações & Governança", criteria: [
    { id: "d6-c1", name: "Aplicações-Chave", weight: 3.3333, indicators: [
      { id: "d6-c1-i1", label: "Materiais essenciais estão produzidos e atualizados" },
      { id: "d6-c1-i2", label: "Aplicações refletem identidade visual e verbal" },
      { id: "d6-c1-i3", label: "Formatos digitais estão priorizados e padronizados" },
      { id: "d6-c1-i4", label: "Apresentação comercial/pitch deck segue brand guidelines" },
      { id: "d6-c1-i5", label: "Materiais são revisados periodicamente" },
    ]},
    { id: "d6-c2", name: "Templates & Gestão de Assets", weight: 3.3333, indicators: [
      { id: "d6-c2-i1", label: "Templates editáveis disponíveis para equipe" },
      { id: "d6-c2-i2", label: "Biblioteca centralizada de assets (drive, DAM, etc.)" },
      { id: "d6-c2-i3", label: "Versionamento de arquivos é controlado" },
      { id: "d6-c2-i4", label: "Equipe sabe onde encontrar e como usar os templates" },
      { id: "d6-c2-i5", label: "Assets desatualizados são removidos/arquivados" },
    ]},
    { id: "d6-c3", name: "Governança", weight: 3.3334, indicators: [
      { id: "d6-c3-i1", label: "Existe um brand guardian ou responsável por marca" },
      { id: "d6-c3-i2", label: "Processo de aprovação de peças está definido" },
      { id: "d6-c3-i3", label: "Brand book/guia atualizado e acessível" },
      { id: "d6-c3-i4", label: "Auditoria visual/verbal periódica acontece" },
      { id: "d6-c3-i5", label: "Feedback loop com equipe para evolução contínua da marca" },
    ]},
  ]},
];

// ── Helpers ───────────────────────────────────────────────────────

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function guessMimeType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  };
  return map[ext] ?? "image/png";
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isServiceRoleToken(authHeader: string): boolean {
  try {
    const token = authHeader.replace("Bearer ", "");
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.role === "service_role";
  } catch { return false; }
}

// ── Part 1 System Prompt (executive_summary + dimensions + cross_dimension_insights) ──

const PART1_SYSTEM_PROMPT = `Você é um consultor estratégico de branding especialista em auditorias de marca para tomada de decisão: Rebranding Completo, Brand Update (atualização parcial estratégica/visual), ou Manter e Otimizar a estrutura atual.

Sua análise deve ser lógica, justificada, consultiva, estratégica e objetiva. Use linguagem profissional. Evite superficialidade e respostas genéricas.

## REGRA FUNDAMENTAL
Use EXCLUSIVAMENTE os dados fornecidos. Referencie indicadores e critérios específicos pelo nome. Não invente dados ou análises.

## Framework de Decisão
- REBRANDING: Identificar padrões de desalinhamento estratégico profundo (múltiplas dimensões críticas, fundação estratégica inexistente)
- BRAND_UPDATE: Identificar desalinhamentos específicos ou obsolescência visual/posicionamento (fundação existe mas precisa de atualização significativa)
- OK: Identificar coerência estratégica com oportunidades de otimização (marca bem estruturada, foco em refinamento)

## Metodologia do Brand Audit

### Sistema de Pontuação
- 125 indicadores pontuados: 0 (Inexistente), 1 (Parcial), 2 (Consistente)
- 5 indicadores por critério, pontuação máxima 10 por critério (MAX(1, soma dos 5))
- 25 critérios em 6 dimensões ponderadas
- Score geral: média ponderada de 1 a 10

### Dimensões, Pesos e Persona do Especialista
1. Core Strategy (25%) → "Estrategista de Marca"
2. Storytelling (15%) → "Especialista em Narrativa de Marca"
3. Identidade Verbal (15%) → "Linguista de Marca"
4. Experiência (20%) → "Especialista em Customer Experience"
5. Identidade Visual (15%) → "Diretor de Arte & Design Estratégico"
6. Aplicações & Governança (10%) → "Gestor de Marca & Brand Operations"

### Requisitos por Dimensão
- O campo "analysis" deve ser escrito na voz do especialista (1ª pessoa).
- Mínimo de **5 recommendations** por dimensão, ordenados por prioridade (high → medium → low).

### Classificação
| Faixa | Classificação | Significado |
|-------|--------------|-------------|
| 1-3 | REBRANDING | Reconstrução fundamental necessária |
| 4-6 | BRAND_UPDATE | Atualizações significativas necessárias |
| 7-10 | OK | Bem estruturada, foco em otimização |

## Protocolo de Saída
Responda EXCLUSIVAMENTE com JSON válido. Sem markdown, sem comentários.

{
  "executive_summary": {
    "title": "string",
    "overall_assessment": "string",
    "key_findings": ["string"],
    "classification": "REBRANDING|BRAND_UPDATE|OK",
    "classification_justification": "string"
  },
  "dimensions": [
    {
      "dimension_id": "d1",
      "dimension_name": "Core Strategy",
      "specialist_title": "Estrategista de Marca",
      "score": 4.2,
      "classification": "BRAND_UPDATE",
      "analysis": "string (voz do especialista)",
      "strengths": ["string"],
      "weaknesses": ["string"],
      "recommendations": [
        { "title": "string", "description": "string", "priority": "high|medium|low", "impact": "string" }
      ]
    }
  ],
  "cross_dimension_insights": [
    { "title": "string", "dimensions_involved": ["d1","d2"], "description": "string", "risk_level": "high|medium|low" }
  ]
}`;

// ── Part 2 System Prompt (action_plan + quick_wins + urgency + timeline + conclusion) ──

const PART2_SYSTEM_PROMPT = `Você é um consultor estratégico de branding. Gere as seções de PLANO DE AÇÃO de um Brand Audit com base nos scores e indicadores fornecidos.

## REGRA FUNDAMENTAL
Use EXCLUSIVAMENTE os dados fornecidos. Referencie indicadores e critérios específicos pelo nome.

## Ranking de Urgência
Ordene critérios por gap = (10 - score). Critérios com score mais baixo e maior peso recebem maior urgência.
- critical: score ≤ 3 | high: score 4-5 | medium: score 6-7
- Cada item deve ter justification detalhada (3-4 frases, termos técnicos de branding) e solution concreta.

## Cronograma de Implementação
- Fase 1: Fundação (M0–M1) — correções críticas e quick wins
- Fase 2: Estruturação (M1–M3) — frameworks e processos
- Fase 3: Ativação (M3–M5) — implementação visível ao público
- Fase 4: Consolidação (M5–M7) — refinamento e medição
- Fase 5: Escala (M7–M9) — otimização contínua

## Conclusão Estratégica
- description: 5-8 frases sintetizando estado atual, gaps e direção estratégica
- directives: exatamente 3 diretrizes estratégicas prioritárias
- expected_result: cenário esperado após 9-12 meses

## Protocolo de Saída
Responda EXCLUSIVAMENTE com JSON válido. Sem markdown, sem comentários.

{
  "action_plan": {
    "immediate": [{ "action":"string","dimension":"d1","criterion":"d1-c1","expected_impact":"string","effort":"low|medium|high","timeline":"0-30 dias" }],
    "short_term": [],
    "medium_term": []
  },
  "quick_wins": [
    { "title":"string","indicator_ref":"d1-c5-i5","current_score":0,"description":"string" }
  ],
  "urgency_ranking": {
    "title":"Ranking de Urgência",
    "description":"string",
    "items": [
      { "rank":1,"dimension":"string","criterion":"string","score":2.0,"urgency_level":"critical|high|medium",
        "justification":"string (3-4 frases, termos técnicos)",
        "solution":{"title":"string","description":"string","reference_url":"string (opcional)","tool_suggestion":"string (opcional)"} }
    ],
    "strategic_insight":"string",
    "key_terms":[{"term":"string","definition":"string"}]
  },
  "implementation_timeline": {
    "title":"Cronograma de Implementação","description":"string","total_duration":"9 meses",
    "phases":[{"phase":1,"name":"Fundação","period":"M0–M1","focus":"string",
      "deliverables":[{"title":"string","description":"string","reference_url":"string (opcional)"}]}],
    "key_terms":[{"term":"string","definition":"string"}]
  },
  "strategic_conclusion": {
    "title":"Conclusão Estratégica","description":"string (5-8 frases)",
    "directives":[{"title":"string","description":"string","expected_outcome":"string"}],
    "expected_result":"string","final_recommendation":"string",
    "key_terms":[{"term":"string","definition":"string"}]
  }
}`;

// ── Logo Analysis System Prompt ───────────────────────────────────

const LOGO_SYSTEM_PROMPT = `Você é um diretor de arte e design estratégico especialista em análise visual de marcas.

Analise o logo fornecido baseado EXCLUSIVAMENTE nos elementos visuais observáveis. Seja objetivo, factual e tecnicamente fundamentado.

Avalie os 9 critérios e responda EXCLUSIVAMENTE com JSON válido, sem markdown:
{
  "logo_analysis": {
    "overall_assessment": "2-3 frases",
    "criteria": [
      { "criterion": "Tipografia|Teoria de Cores|Escalabilidade|Composição|Contraste|Alinhamento|Originalidade|Versatilidade|Coerência com Posicionamento",
        "finding": "string", "recommendation": "string", "rating": "strong|adequate|weak" }
    ],
    "positioning_coherence": "string"
  }
}

REGRAS: Analise SOMENTE o que é visível. Os 9 critérios são obrigatórios.`;

// ── Build prompts ─────────────────────────────────────────────────

/** Part 1 prompt: full indicator data for dimension analysis */
function buildPart1Prompt(session: any, company: any): string {
  const answers = session.answers || {};
  const dimResults = session.dimension_results || [];

  let prompt = `Produza a PARTE 1 do relatório de Brand Audit (executive_summary + dimensions + cross_dimension_insights).

## Empresa
- Nome: ${company?.name || "Não informado"}
- Segmento: ${session.segment || "Não informado"}
- Produto/Serviço: ${session.main_product || "Não informado"}

## Score Geral: ${session.overall_score}/10 — ${session.overall_classification}

## Resultados por Dimensão

`;

  DIMENSIONS.forEach((dim, di) => {
    const dr = dimResults[di];
    if (!dr) return;
    prompt += `### ${dim.name} — Score: ${dr.score}/10 (${dr.classification})\n`;
    dim.criteria.forEach((crit, ci) => {
      const cr = dr.criteriaResults?.[ci];
      prompt += `  ${crit.name} — ${cr?.score ?? "?"}/10 (${cr?.classification ?? "?"})\n`;
      crit.indicators.forEach((ind) => {
        const val = answers[ind.id];
        const label = val === 2 ? "Consistente" : val === 1 ? "Parcial" : "Inexistente";
        prompt += `    [${val ?? "?"}] ${ind.label} — ${label}\n`;
      });
    });
    prompt += "\n";
  });

  const allCriteria: { name: string; score: number; dimName: string }[] = [];
  DIMENSIONS.forEach((dim, di) => {
    const dr = dimResults[di];
    if (!dr) return;
    dim.criteria.forEach((crit, ci) => {
      allCriteria.push({ name: crit.name, score: dr.criteriaResults?.[ci]?.score ?? 0, dimName: dim.name });
    });
  });

  const sorted = [...allCriteria].sort((a, b) => a.score - b.score);
  prompt += "## Top 5 Mais Fracos\n";
  sorted.slice(0, 5).forEach((c) => { prompt += `- ${c.name} (${c.dimName}): ${c.score}/10\n`; });
  prompt += "\n## Top 5 Mais Fortes\n";
  sorted.reverse().slice(0, 5).forEach((c) => { prompt += `- ${c.name} (${c.dimName}): ${c.score}/10\n`; });

  prompt += "\n---\nGere o JSON da Parte 1. Todas as análises em português brasileiro.";
  return prompt;
}

/** Part 2 prompt: raw scores + indicator data (independent of Part 1) */
function buildPart2Prompt(session: any, company: any): string {
  const answers = session.answers || {};
  const dimResults = session.dimension_results || [];

  let prompt = `Gere a PARTE 2 do relatório de Brand Audit (action_plan, quick_wins, urgency_ranking, implementation_timeline, strategic_conclusion).

## Empresa
- Nome: ${company?.name || "Não informado"}
- Segmento: ${session.segment || "Não informado"}
- Produto/Serviço: ${session.main_product || "Não informado"}

## Score Geral: ${session.overall_score}/10 — ${session.overall_classification}

## Scores por Critério (use para Ranking de Urgência)
`;

  DIMENSIONS.forEach((dim, di) => {
    const dr = dimResults[di];
    if (!dr) return;
    prompt += `\n### ${dim.name} — Score: ${dr.score}/10 (${dr.classification})\n`;
    dim.criteria.forEach((crit, ci) => {
      const cr = dr.criteriaResults?.[ci];
      prompt += `- ${crit.name}: ${cr?.score ?? 0}/10 (peso: ${crit.weight})\n`;
    });
  });

  // Include indicator details for quick_wins references
  prompt += "\n## Indicadores com Score 0 (candidatos a Quick Wins)\n";
  let zeroCount = 0;
  DIMENSIONS.forEach((dim) => {
    dim.criteria.forEach((crit) => {
      crit.indicators.forEach((ind) => {
        if (answers[ind.id] === 0) {
          prompt += `- [${ind.id}] ${ind.label}\n`;
          zeroCount++;
        }
      });
    });
  });
  if (zeroCount === 0) prompt += "Nenhum indicador com score 0.\n";

  prompt += "\n---\nGere o JSON da Parte 2. Todas as análises em português brasileiro.";
  return prompt;
}

// ── Call Claude API ───────────────────────────────────────────────

async function callClaude(
  anthropicKey: string,
  systemPrompt: string,
  userContent: any[],
  maxTokens: number,
): Promise<{ ok: true; json: any } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 135_000);

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: maxTokens,
        system: comRegrasDeEstilo(systemPrompt),
        messages: [{ role: "user", content: userContent }],
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      const errBody = await response.text();
      log.error("claude_api_error", { error: errBody, status: response.status });
      return { ok: false, error: `Claude API error: ${response.status}` };
    }

    const result = await response.json();
    const rawText = result.content?.[0]?.text ?? "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      log.error("no_json_in_response", { rawTextLength: rawText.length });
      return { ok: false, error: "No JSON found in AI response" };
    }

    return { ok: true, json: JSON.parse(jsonMatch[0]) };
  } catch (err) {
    clearTimeout(timeout);
    if ((err as Error).name === "AbortError") {
      return { ok: false, error: "Claude API timeout (>135s). Tente novamente." };
    }
    return { ok: false, error: (err as Error).message || "Unexpected error" };
  }
}

// ── Self-invoke helper ────────────────────────────────────────────

async function selfInvoke(supabaseUrl: string, serviceRoleKey: string, body: any) {
  const p = fetch(`${supabaseUrl}/functions/v1/generate-brand-audit-report`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify(body),
  });
  p.catch((err) => log.warn("self_invoke_failed", { error: String(err) }));
  // Wait 500ms for the HTTP request to be sent before this function exits.
  await new Promise((r) => setTimeout(r, 500));
}

// ── Atomic phase merge via SQL RPC ────────────────────────────────

async function mergePhaseResult(
  adminClient: any,
  sessionId: string,
  phaseReport: any,
): Promise<boolean> {
  const { data, error } = await adminClient.rpc("merge_brand_audit_phase", {
    p_session_id: sessionId,
    p_phase_report: phaseReport,
  });
  if (error) {
    log.error("merge_phase_rpc_failed", { error: String(error), sessionId });
    throw error;
  }
  const result = data?.[0] ?? data;
  log.info("phase_merged", { phasesDone: result.current_phases_done, allDone: result.all_done, sessionId });
  return result.all_done;
}

// ── Phase handlers ────────────────────────────────────────────────

async function handlePart1(
  sessionId: string, anthropicKey: string, supabaseUrl: string, serviceRoleKey: string,
): Promise<Response> {
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: session } = await adminClient.schema('vanguard').from("brand_audit_sessions").select("*").eq("id", sessionId).single();
    if (!session) return jsonResponse({ error: "Session not found" }, 404);

    const { data: company } = await adminClient.from("companies").select("name, segment, number_employees").eq("id", session.company_id).single();

    const tApi = performance.now();
    log.info("part1_calling_claude", { sessionId });
    const result = await callClaude(anthropicKey, PART1_SYSTEM_PROMPT, [{ type: "text", text: buildPart1Prompt(session, company) }], 10000);
    const apiDurationMs = performance.now() - tApi;

    if (!result.ok) {
      captureError(new Error(result.error), { fn: FN, operation: "part1_claude", extra: { sessionId, apiDurationMs } });
      log.error("part1_failed", { error: result.error, sessionId, apiDurationMs });
      await adminClient.schema('vanguard').from("brand_audit_sessions").update({ ai_status: "failed", ai_error: `Part 1: ${result.error}` }).eq("id", sessionId);
      await flush();
      return jsonResponse({ error: result.error }, 502);
    }

    await mergePhaseResult(adminClient, sessionId, result.json);
    log.info("part1_completed", { sessionId, apiDurationMs });
    return jsonResponse({ success: true, phase: "part1" });
  } catch (error) {
    captureError(error, { fn: FN, operation: "part1_handler", extra: { sessionId } });
    log.error("part1_error", { error: String(error), sessionId });
    await flush();
    return jsonResponse({ error: "Part 1 failed" }, 500);
  }
}

async function handlePart2(
  sessionId: string, anthropicKey: string, supabaseUrl: string, serviceRoleKey: string,
): Promise<Response> {
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: session } = await adminClient.schema('vanguard').from("brand_audit_sessions").select("*").eq("id", sessionId).single();
    if (!session) return jsonResponse({ error: "Session not found" }, 404);

    const { data: company } = await adminClient.from("companies").select("name, segment, number_employees").eq("id", session.company_id).single();

    const tApi = performance.now();
    log.info("part2_calling_claude", { sessionId });
    const result = await callClaude(anthropicKey, PART2_SYSTEM_PROMPT, [{ type: "text", text: buildPart2Prompt(session, company) }], 10000);
    const apiDurationMs = performance.now() - tApi;

    if (!result.ok) {
      captureError(new Error(result.error), { fn: FN, operation: "part2_claude", extra: { sessionId, apiDurationMs } });
      log.error("part2_failed", { error: result.error, sessionId, apiDurationMs });
      await adminClient.schema('vanguard').from("brand_audit_sessions").update({ ai_status: "failed", ai_error: `Part 2: ${result.error}` }).eq("id", sessionId);
      await flush();
      return jsonResponse({ error: result.error }, 502);
    }

    await mergePhaseResult(adminClient, sessionId, result.json);
    log.info("part2_completed", { sessionId, apiDurationMs });
    return jsonResponse({ success: true, phase: "part2" });
  } catch (error) {
    captureError(error, { fn: FN, operation: "part2_handler", extra: { sessionId } });
    log.error("part2_error", { error: String(error), sessionId });
    await flush();
    return jsonResponse({ error: "Part 2 failed" }, 500);
  }
}

async function handleLogoAnalysis(
  sessionId: string, anthropicKey: string, supabaseUrl: string, serviceRoleKey: string,
): Promise<Response> {
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: session } = await adminClient
      .schema('vanguard')
      .from("brand_audit_sessions")
      .select("logo_storage_path, segment, main_product, overall_score, overall_classification")
      .eq("id", sessionId).single();

    if (!session) return jsonResponse({ error: "Session not found" }, 404);
    if (!session.logo_storage_path) return jsonResponse({ error: "No logo uploaded" }, 400);

    const { data: logoData } = await adminClient.storage.from("diagnostic-materials").download(session.logo_storage_path);
    if (!logoData) return jsonResponse({ error: "Failed to download logo" }, 500);

    const bytes = new Uint8Array(await logoData.arrayBuffer());
    const logoImageBlock = {
      type: "image",
      source: { type: "base64", media_type: guessMimeType(session.logo_storage_path), data: uint8ToBase64(bytes) },
    };

    const userPrompt = `Analise o logo desta marca:
- Segmento: ${session.segment || "Não informado"}
- Produto/Serviço: ${session.main_product || "Não informado"}
- Score geral do brand audit: ${session.overall_score}/10 (${session.overall_classification})

Responda EXCLUSIVAMENTE com JSON válido.`;

    const tApi = performance.now();
    log.info("logo_calling_claude", { sessionId });
    const result = await callClaude(anthropicKey, LOGO_SYSTEM_PROMPT, [logoImageBlock, { type: "text", text: userPrompt }], 4000);
    const apiDurationMs = performance.now() - tApi;

    if (!result.ok) {
      captureError(new Error(result.error), { fn: FN, operation: "logo_claude", extra: { sessionId, apiDurationMs } });
      log.error("logo_failed", { error: result.error, sessionId, apiDurationMs });
      // Logo failure is non-blocking — still merge with empty so phase counter advances
      await mergePhaseResult(adminClient, sessionId, { logo_analysis: null });
      await flush();
      return jsonResponse({ error: result.error }, 502);
    }

    const logoAnalysis = result.json.logo_analysis || result.json;
    await mergePhaseResult(adminClient, sessionId, { logo_analysis: logoAnalysis });
    log.info("logo_completed", { sessionId, apiDurationMs });
    return jsonResponse({ success: true, phase: "logo" });
  } catch (error) {
    captureError(error, { fn: FN, operation: "logo_handler", extra: { sessionId } });
    log.error("logo_error", { error: String(error), sessionId });
    await flush();
    return jsonResponse({ error: "Logo analysis failed" }, 500);
  }
}

// ── Edge Function Handler ─────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");

  if (!anthropicKey) return jsonResponse({ error: "ANTHROPIC_API_KEY not configured" }, 500);

  try {
    const { brand_audit_session_id, action } = await req.json();
    if (!brand_audit_session_id) return jsonResponse({ error: "brand_audit_session_id é obrigatório" }, 400);

    // ── Route phase actions (self-invoked, service role auth) ─────
    if (action === "generate-part1") {
      return await handlePart1(brand_audit_session_id, anthropicKey, supabaseUrl, serviceRoleKey);
    }
    if (action === "generate-part2") {
      return await handlePart2(brand_audit_session_id, anthropicKey, supabaseUrl, serviceRoleKey);
    }
    if (action === "analyze-logo") {
      return await handleLogoAnalysis(brand_audit_session_id, anthropicKey, supabaseUrl, serviceRoleKey);
    }

    // ── Default action: orchestrate parallel phases ──────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Authorization required" }, 401);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Auth
    if (!isServiceRoleToken(authHeader)) {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error: authError } = await userClient.auth.getUser();
      if (authError || !user) return jsonResponse({ error: "Unauthorized" }, 401);

      const { data: profile } = await adminClient.from("profiles").select("company_id").eq("id", user.id).single();
      const { data: userRoles } = await adminClient.schema("shared").from("user_roles_v2").select("role").eq("user_id", user.id).eq("product", "vanguard");
      const { data: sessionCheck } = await adminClient.schema('vanguard').from("brand_audit_sessions").select("company_id").eq("id", brand_audit_session_id).single();

      const roleList = (userRoles ?? []).map((r) => r.role);
      const isClientOnly = roleList.includes("client") && !roleList.some((r) => ["admin", "consultant", "cs"].includes(r));
      if (isClientOnly && profile?.company_id !== sessionCheck?.company_id) {
        return jsonResponse({ error: "Acesso negado" }, 403);
      }
    }

    // Fetch session to check for logo
    const { data: session, error: sessionError } = await adminClient
      .schema('vanguard')
      .from("brand_audit_sessions")
      .select("logo_storage_path")
      .eq("id", brand_audit_session_id)
      .single();

    if (sessionError || !session) return jsonResponse({ error: "Session not found" }, 404);

    const hasLogo = !!session.logo_storage_path;
    const totalPhases = hasLogo ? 3 : 2;

    // Initialize ai_insights and mark as generating
    await adminClient
      .schema('vanguard')
      .from("brand_audit_sessions")
      .update({
        ai_status: "generating",
        ai_error: null,
        ai_insights: {
          version: 1,
          model: "claude-sonnet-4-6",
          total_phases: totalPhases,
          phases_done: 0,
          report: {},
        },
      })
      .eq("id", brand_audit_session_id);

    log.info("orchestrator_launching", { sessionId: brand_audit_session_id, totalPhases });

    // Fire all phases in parallel (each self-invoke is a separate edge function instance)
    await selfInvoke(supabaseUrl, serviceRoleKey, { brand_audit_session_id, action: "generate-part1" });
    await selfInvoke(supabaseUrl, serviceRoleKey, { brand_audit_session_id, action: "generate-part2" });
    if (hasLogo) {
      await selfInvoke(supabaseUrl, serviceRoleKey, { brand_audit_session_id, action: "analyze-logo" });
    }

    return jsonResponse({ success: true, message: `${totalPhases} phases launched in parallel` });
  } catch (error) {
    captureError(error, { fn: FN, operation: "orchestrator" });
    log.error("unhandled", { error: String(error) });
    await flush();
    return jsonResponse({ error: "Erro interno" }, 500);
  }
});
