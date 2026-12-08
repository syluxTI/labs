// Auto-generated from docs/salus/Focus_2026_Manual_Dia*.docx by
// temp/salus-block-docs/_build_schema.py. Each Pulso aplique gets a
// structured field schema mirroring the original manual's fill-in form.
//
// Field types:
//   'text'      → single-line text input
//   'textarea'  → multi-line text area (long ____ underscores in source)
//   'percent'   → numeric 0-100 with % suffix
//   'currency'  → R$ amount
//   'integer'   → numeric integer 1-10 (digits only, no decimal, clamped)
//   'choice'    → pill/radio with explicit `options` (best for ≤4 short options)
//   'select'    → native dropdown with explicit `options` (best when options
//                  are long, numerous, or visually noisy as pills)
//   'row'       → labeled row of sub-fields (`subfields`). Optional `layout`:
//                  'grid' (default) packs subfields in a 3-col grid;
//                  'stacked' puts textareas full-width and the rest in a row.

export type SalusFieldType = 'text' | 'textarea' | 'percent' | 'currency' | 'choice' | 'select' | 'row' | 'integer';

/**
 * Named field validator. The rendering layer calls a matching function from
 * src/data/salus/field-validators.ts; if it returns a string the field is in
 * error and submission is blocked until the user fixes the value.
 *
 * Add new validator names here and implement them in field-validators.ts.
 */
export type SalusValidatorName = 'quadrante_eisenhower' | 'quadrante_dono';

export interface SalusField {
  key: string;
  label: string;
  type: SalusFieldType;
  options?: string[];        // for type === 'choice' | 'select'
  placeholder?: string;      // hint text shown inside empty inputs
  subfields?: SalusField[];  // for type === 'row'
  /** Row layout (only meaningful when type === 'row'). 'stacked' renders any
   * textarea subfields full-width on top and the rest in a flex row below.
   * Use this when the row mixes a long description with quick-pick selects. */
  layout?: 'grid' | 'stacked';
  validate?: SalusValidatorName;
  /** If true, the field is not required for submission. Renderer appends
   * "(opcional)" to the label and skips the empty-field check. Not yet
   * supported on subfields of a row. */
  optional?: boolean;
  /** If true, the field is hidden by default and rendered as a
   * "+ Adicionar …" button. Clicking the button reveals the input.
   * If the field already has content (e.g. previously submitted), it is
   * auto-revealed. Typically combined with `optional: true`. Not supported
   * on subfields of a row. */
  addable?: boolean;
  /** Small muted hint rendered below the label. Use for warnings or
   * clarifications (e.g. "não escreva o nome se não for confortável"). */
  helpText?: string;
}

export interface SalusSumValidator {
  /** Top-level field keys whose numeric values must sum to `expected`. */
  keys: string[];
  expected: number;
  /** Optional label shown next to the live sum indicator. */
  label?: string;
}

export interface SalusActivitySchema {
  instructions: string;
  fields: SalusField[];
  /** Live sum constraint: blocks save when the listed fields don't add up to
   * `expected`. A live sum chip is rendered below the fields. */
  sumValidator?: SalusSumValidator;
}

export const SALUS_ACTIVITY_FIELDS: Record<string, SalusActivitySchema> = {
  'd1-b1-triade-168h': {
    instructions: 'Pense na sua última semana e estime o percentual de tempo em cada categoria. Os três valores devem somar 100%.',
    fields: [
      { key: 'importante', label: '% Importante', type: 'percent', placeholder: 'Ex: 18' },
      { key: 'urgente', label: '% Urgente', type: 'percent', placeholder: 'Ex: 55' },
      { key: 'circunstancial', label: '% Circunstancial', type: 'percent', placeholder: 'Ex: 27' },
    ],
    sumValidator: { keys: ['importante', 'urgente', 'circunstancial'], expected: 100, label: 'Total' },
  },
  'd1-b1-pareto-20-80': {
    instructions: 'Liste agora, sem pensar muito:',
    fields: [
      { key: '3_clientes_que_geram_a_maior_parte_da_su', label: '3 clientes que geram a maior parte da sua receita', type: 'textarea', placeholder: 'Ex: Datacom (38% da receita), Solis (18%), Grupo Vinci (14%)' },
      { key: '3_atividades_suas_que_geram_a_maior_part', label: '3 atividades suas que geram a maior parte do seu resultado', type: 'textarea', placeholder: 'Ex: visita presencial a top 7, negociação com Lenovo, decisão de compra mensal' },
      { key: '3_reunioes_que_nao_precisam_de_voce_na_p', label: '3 reuniões que NÃO precisam de você na próxima semana', type: 'textarea', placeholder: 'Ex: alinhamento operacional de quarta, status de pedido pequeno, reunião de fornecedor secundário' },
    ],
  },
  'd1-b1-eisenhower': {
    instructions: 'Pegue a sua agenda da semana passada e classifique cada compromisso. Estime o percentual em cada quadrante. Os quatro valores devem somar 100%.',
    fields: [
      { key: 'q1_fazer_agora', label: 'Q1 (Fazer Agora)', type: 'percent', placeholder: 'Ex: 48' },
      { key: 'q2_planejar', label: 'Q2 (Planejar)', type: 'percent', placeholder: 'Ex: 12' },
      { key: 'q3_delegar', label: 'Q3 (Delegar)', type: 'percent', placeholder: 'Ex: 28' },
      { key: 'q4_eliminar', label: 'Q4 (Eliminar)', type: 'percent', placeholder: 'Ex: 12' },
      { key: 'em_qual_quadrante_voce_queria_estar_pass', label: 'Em qual quadrante você QUERIA estar passando mais tempo?', type: 'text', placeholder: 'Ex: Q2', validate: 'quadrante_eisenhower' },
    ],
    sumValidator: { keys: ['q1_fazer_agora', 'q2_planejar', 'q3_delegar', 'q4_eliminar'], expected: 100, label: 'Total dos 4 quadrantes' },
  },
  'd1-b1-quadrante-dono': {
    instructions: 'Estime o seu próprio % em cada modo na semana passada. Os quatro valores devem somar 100%.',
    fields: [
      { key: 'operacional_faz', label: 'Operacional (faz)', type: 'percent', placeholder: 'Ex: 55' },
      { key: 'tatico_coordena', label: 'Tático (coordena)', type: 'percent', placeholder: 'Ex: 30' },
      { key: 'estrategico_decide', label: 'Estratégico (decide)', type: 'percent', placeholder: 'Ex: 12' },
      { key: 'visionario_cria', label: 'Visionário (cria)', type: 'percent', placeholder: 'Ex: 3' },
      { key: 'para_onde_voce_precisa_migrar_nos_proxim', label: 'Para onde você precisa migrar nos próximos 90 dias?', type: 'text', placeholder: 'Ex: Estratégico', validate: 'quadrante_dono' },
    ],
    sumValidator: { keys: ['operacional_faz', 'tatico_coordena', 'estrategico_decide', 'visionario_cria'], expected: 100, label: 'Total dos 4 modos' },
  },
  // d1-b1-matriz-delegacao is rendered by a custom component
  // (MatrizDelegacaoActivity) — see SALUS_CUSTOM_ACTIVITIES. The custom
  // component enforces nivel_ideal_30d >= nivel_atual.
  'd1-b1-time-blocking': {
    instructions: 'Desenhe agora seus 5 blocos recorrentes ideais:',
    fields: [
      { key: 'bloco_estrategico_dia_horario', label: 'Bloco Estratégico  ·  Dia/horário', type: 'textarea', placeholder: 'Ex: Segunda 8h-11h — leitura de DRE, decisão de compra do mês, planejamento da semana' },
      { key: 'bloco_comercial_dia_horario', label: 'Bloco Comercial  ·  Dia/horário', type: 'textarea', placeholder: 'Ex: Terça 14h-17h — atendimento aos 7 clientes-chave (presencial ou call agendada)' },
      { key: 'bloco_time_dia_horario', label: 'Bloco Time  ·  Dia/horário', type: 'textarea', placeholder: 'Ex: Quarta 9h-12h — 1:1s com Diego, Camila e Lucas + feedback de cultura' },
      { key: 'bloco_revisao_kpis_dia_horario', label: 'Bloco Revisão (KPIs)  ·  Dia/horário', type: 'textarea', placeholder: 'Ex: Sexta 14h-16h — revisão de KPIs e ajustes da semana' },
      { key: 'bloco_pessoal_dia_horario', label: 'Bloco Pessoal  ·  Dia/horário', type: 'textarea', placeholder: 'Ex: Diariamente 7h-8h — academia + leitura' },
    ],
  },
  // d1-b2-fase-empresa is rendered by a custom component
  // (FaseEmpresaActivity) — see SALUS_CUSTOM_ACTIVITIES.
  // d1-b2-raio-x-360 is rendered by a custom component (RaioX9DActivity) — see
  // SALUS_CUSTOM_ACTIVITIES. It bypasses SALUS_ACTIVITY_FIELDS entirely.
  // d1-b2-swot-area-critica is rendered by a custom component
  // (SwotAreaCriticaActivity) — see SALUS_CUSTOM_ACTIVITIES.
  'd1-b3-bmc': {
    instructions: 'Preencha seu BMC v1.0 em 1-3 itens por bloco:',
    fields: [
      { key: '1_segmentos_de_clientes', label: '1.  Segmentos de Clientes', type: 'textarea', placeholder: 'Ex: PMEs de TI internas (10-200 colaboradores) e revendas regionais no interior de SP' },
      { key: '2_proposta_de_valor', label: '2.  Proposta de Valor', type: 'textarea', placeholder: 'Ex: hardware Lenovo/HP/Dell com entrega em 5 dias, garantia 3 anos no local, consultoria de spec sem custo' },
      { key: '3_canais', label: '3.  Canais', type: 'textarea', placeholder: 'Ex: indicação direta (78%), visita comercial (15%), site (5%), marketplace (2%)' },
      { key: '4_relacionamento_com_clientes', label: '4.  Relacionamento com Clientes', type: 'textarea', placeholder: 'Ex: WhatsApp 1:1 com dono para top 7; gerente de conta jr para o restante' },
      { key: '5_fontes_de_receita', label: '5.  Fontes de Receita', type: 'textarea', placeholder: 'Ex: venda de hardware (96%) + serviço de instalação terceirizado (4%)' },
      { key: '6_recursos_chave', label: '6.  Recursos-Chave', type: 'textarea', placeholder: 'Ex: limite de crédito Lenovo R$ 1,2M, estoque R$ 380k, 12 colaboradores, ERP Omie' },
      { key: '7_atividades_chave', label: '7.  Atividades-Chave', type: 'textarea', placeholder: 'Ex: compra, gestão de estoque, venda consultiva, entrega coordenada' },
      { key: '8_parcerias_chave', label: '8.  Parcerias-Chave', type: 'textarea', placeholder: 'Ex: Lenovo (Gold), HP, Acer, transportadora Jadlog, BPO contábil' },
      { key: '9_estrutura_de_custos', label: '9.  Estrutura de Custos', type: 'textarea', placeholder: 'Ex: pessoal R$ 95k/mês, aluguel R$ 18k, marketing R$ 2k, juros R$ 6k' },
      { key: 'os_blocos_onde_fiquei_inseguro_ao_preenc', label: 'Os blocos onde fiquei inseguro ao preencher (vou aprofundar)', type: 'textarea', placeholder: 'Ex: descreva em 1-3 frases' },
    ],
  },
  // d1-b4-matriz-maturidade is rendered by a custom component
  // (MatrizMaturidadeActivity) — see SALUS_CUSTOM_ACTIVITIES.
  // d3-b3-sindrome é renderizado por um componente custom (SindromeActivity) —
  // ver SALUS_CUSTOM_ACTIVITIES. O componente conta automaticamente os "Sim"
  // e dispensa o campo digitável "Total de SIM" que existia antes aqui.
  'd3-b3-mapa-familia-empresa': {
    instructions: 'Mapeie suas 3 dimensões com nota 1-10:',
    fields: [
      { key: 'empresa_hoje_saude_do_negocio', label: 'Empresa hoje (saúde do negócio) — nota 1-10', type: 'integer', placeholder: 'Ex: 7' },
      { key: 'familia_hoje_qualidade_da_relacao_com_co', label: 'Família hoje (qualidade da relação com cônjuge/filhos/pais) — nota 1-10', type: 'integer', placeholder: 'Ex: 6' },
      { key: 'saude_eu_hoje_corpo_mente_proposito', label: 'Saúde / Eu hoje (corpo, mente, propósito) — nota 1-10', type: 'integer', placeholder: 'Ex: 5' },
      { key: 'maior_gap_entre_os_3_qual_esta_mais_baix', label: 'Maior gap entre os 3 (qual está mais baixo)', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
      { key: 'zona_de_intersecao_mais_vulneravel_emp_f', label: 'Zona de interseção mais vulnerável (Emp∩Fam / Emp∩Saúde / Fam∩Saúde / Centro)', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
      { key: 'por_que_essa_zona_em_1_frase', label: 'Por que essa zona (em 1 frase)', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
    ],
  },
  'd3-b3-sucessao': {
    instructions: 'Reflexão sobre sucessão:',
    fields: [
      { key: 'cenario_mais_provavel_para_minha_empresa', label: 'Cenário mais provável para minha empresa em 10 anos', type: 'choice', options: ['Familiar', 'Executivo', 'Venda', 'Não sei'] },
      { key: 'tenho_conversa_explicita_com_conjuge_soc', label: 'Tenho conversa explícita com cônjuge/sócio sobre sucessão?', type: 'choice', options: ['Sim', 'Não'] },
      { key: 'se_algo_acontecesse_comigo_amanha_a_empr', label: 'Se algo acontecesse comigo amanhã, a empresa teria continuidade em 30 dias?', type: 'choice', options: ['Sim', 'Não'] },
      { key: '1_acao_para_reduzir_a_vulnerabilidade_ao', label: '1 ação para reduzir a "vulnerabilidade ao evento" nos próximos 90 dias', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
    ],
  },
  'd3-b3-acordo-saude': {
    instructions: 'Assine 3–5 metas de saúde mensuráveis para os próximos 90 dias. Regra: toda meta tem número e check-in. "Menos estresse" não é meta; "andar 5×/semana" é. Preencha pelo menos 3 das 6 categorias.',
    fields: [
      { key: 'meta_sono', label: 'Sono · meta mensurável', type: 'text', placeholder: 'Ex: dormir 7h/noite, 5 dias/semana; cortar telas 30min antes', optional: true },
      { key: 'meta_movimento', label: 'Movimento · meta mensurável', type: 'text', placeholder: 'Ex: 150min aeróbico/semana + 2 sessões de força', optional: true },
      { key: 'meta_alimentacao', label: 'Alimentação · meta mensurável', type: 'text', placeholder: 'Ex: cortar açúcar refinado 80%; 5 porções de vegetais/dia', optional: true },
      { key: 'meta_mental', label: 'Mental · meta mensurável', type: 'text', placeholder: 'Ex: 1 sessão de terapia/semana; meditar 5×/semana', optional: true },
      { key: 'meta_familia', label: 'Família · meta mensurável', type: 'text', placeholder: 'Ex: 1 jantar/semana sem celular; 1 atividade com os filhos', optional: true },
      { key: 'meta_exames', label: 'Exames · meta mensurável', type: 'text', placeholder: 'Ex: check-up cardiológico + dentista nos primeiros 30 dias', optional: true },
    ],
  },
  'd3-b4-diagnostico-cultura': {
    instructions: 'Diagnóstico rápido da cultura atual:',
    fields: [
      { key: 'quantos_do_meu_time_saberia_listar_os_va', label: 'Quantos % do meu time saberia listar os Valores da empresa de cabeça?', type: 'percent', placeholder: 'Ex: 25' },
      { key: 'ja_demiti_alguem_por_violar_valor_nao_po', label: 'Já demiti alguém por violar Valor (não por performance)?', type: 'choice', options: ['Sim', 'Não'] },
      { key: 'ja_promovi_alguem_por_incorporar_valor_m', label: 'Já promovi alguém por incorporar Valor (mesmo com performance média)?', type: 'choice', options: ['Sim', 'Não'] },
      { key: 'cultura_atual_e_mais', label: 'Cultura atual é mais', type: 'choice', options: ['DECLARADA (no papel)', 'VIVIDA (no comportamento)'] },
      { key: 'maior_gap_entre_cultura_declarada_e_cult', label: 'Maior gap entre cultura declarada e cultura vivida', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
    ],
  },
  'd3-b4-quatro-elementos': {
    instructions: 'Avalie os 4 elementos da sua cultura hoje:',
    fields: [
      { key: 'valores_documentados_e_vividos', label: 'VALORES  ·  documentados e vividos?', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
      { key: 'rituais_acontecem_com_regularidade', label: 'RITUAIS  ·  acontecem com regularidade?', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
      { key: 'simbolos_reforcam_ou_contradizem_os_valo', label: 'SÍMBOLOS  ·  reforçam ou contradizem os valores?', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
      { key: 'comportamentos_sao_publicamente_reconhec', label: 'COMPORTAMENTOS  ·  são publicamente reconhecidos/corrigidos?', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
      { key: 'elemento_mais_fraco_alavanca_prioritaria', label: 'Elemento mais fraco (alavanca prioritária)', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
    ],
  },
  'd3-b4-rituais': {
    instructions: 'Audite seus rituais atuais:',
    fields: [
      { key: 'reuniao_de_metricas_daily_weekly', label: 'Reunião de Métricas (Daily/Weekly)', type: 'choice', options: ['Existe e funciona', 'Existe inconsistente', 'Não existe'] },
      { key: '1_1_com_cada_liderado_direto', label: '1:1 com cada liderado direto', type: 'choice', options: ['Existe e funciona', 'Existe inconsistente', 'Não existe'] },
      { key: 'retrospectiva_mensal', label: 'Retrospectiva mensal', type: 'choice', options: ['Existe e funciona', 'Existe inconsistente', 'Não existe'] },
      { key: 'reconhecimento_publico_semanal', label: 'Reconhecimento público semanal', type: 'choice', options: ['Existe e funciona', 'Existe inconsistente', 'Não existe'] },
      { key: 'all_hands_mensal', label: 'All Hands mensal', type: 'choice', options: ['Existe e funciona', 'Existe inconsistente', 'Não existe'] },
      { key: 'onboarding_estruturado', label: 'Onboarding estruturado', type: 'choice', options: ['Existe e funciona', 'Existe inconsistente', 'Não existe'] },
      { key: 'avaliacao_performance_cultura', label: 'Avaliação Performance + Cultura', type: 'choice', options: ['Existe e funciona', 'Existe inconsistente', 'Não existe'] },
      { key: 'ritual_mais_critico_que_nao_tenho_hoje', label: 'Ritual mais crítico que NÃO tenho hoje', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
      { key: 'ritual_que_vou_implementar_nos_proximos_', label: 'Ritual que vou implementar nos próximos 30 dias', type: 'text', placeholder: 'Ex: sua resposta curta aqui' },
    ],
  },
  'd3-b5-mito': {
    instructions: 'Identifique seu mito dominante:',
    fields: [
      { key: 'mito_dominante', label: 'Qual dos 5 mitos mais te paralisa hoje?', type: 'select', options: ['Pegar no pé', 'Ferir', 'Brasileiro não aceita', 'Pede demissão', 'Esperar avaliação'] },
      { key: 'ultima_conversa_evitada_ha_quanto_tempo', label: 'Última conversa difícil que você EVITOU teve há quanto tempo?', type: 'text', placeholder: 'Ex: 3 semanas' },
      { key: 'colaborador_da_conversa_adiada', label: 'Quem é o colaborador com quem você precisa ter a conversa adiada?', type: 'text', placeholder: 'Ex: Gerente Comercial', helpText: 'Não escreva o nome se não for confortável — escreva a função.' },
    ],
  },
  'd3-b5-marca-pratica': {
    instructions: 'Pratique mentalmente o método MARCA com 1 pessoa real:',
    fields: [
      { key: 'm_motivo_da_conversa_em_1_frase', label: 'M (motivo da conversa em 1 frase)', type: 'text', placeholder: 'Ex: falar sobre os atrasos nas entregas de proposta' },
      { key: 'a_acao_observada_sem_julgamento_com_fato', label: 'A (ação observada — sem julgamento, com fato)', type: 'text', placeholder: 'Ex: nas últimas 3 semanas, 4 propostas saíram com 1-2 dias de atraso em relação ao SLA' },
      { key: 'r_resultado_observavel_numero_fato_ou_impacto', label: 'R (resultado observável — número, fato ou impacto)', type: 'text', placeholder: 'Ex: cliente Acme falou em reunião que sente perda de prioridade; Beta retirou parte do escopo' },
      { key: 'c_consequencia_se_mantida_especifica', label: 'C (consequência se mantida — específica)', type: 'text', placeholder: 'Ex: perda de receita recorrente desses 2 clientes + avaliação de desempenho rebaixada' },
      { key: 'a_primeira_pergunta_para_abrir_o_acordo', label: 'A (1ª pergunta para abrir o acordo)', type: 'text', placeholder: 'Ex: o que você propõe para mudar isso? Quando retomamos essa conversa?' },
      { key: 'data_e_hora_em_que_vou_ter_essa_conversa', label: 'Data e hora em que vou ter essa conversa', type: 'text', placeholder: 'Ex: quinta-feira 30/05 às 10h' },
    ],
  },
};
