export type TalentosComplexidade = "simples" | "complexa" | "estrategica";

export type TalentosStatusVaga =
  | "briefing"
  | "aberta"
  | "em_avaliacao"
  | "finalistas_enviados"
  | "em_proposta"
  | "fechada"
  | "cancelada"
  | "congelada";

export type TalentosTipoVaga = "cliente_externo" | "interna" | "projeto_volume";

export type TalentosOrigemComercial =
  | "base_brl"
  | "indicacao_cliente"
  | "evento"
  | "inbound"
  | "outbound";

export type TalentosEtapaCandidato =
  | "entrada"
  | "triagem"
  | "avaliacao"
  | "enviado"
  | "entrevista_cliente"
  | "proposta"
  | "contratado"
  | "reprovado"
  | "desistiu";

export type TalentosResultadoTriagem = "aprovado" | "reprovado" | "sem_retorno";

export type TalentosDevolutivaCliente =
  | "aprovado"
  | "reprovado"
  | "fora_do_perfil"
  | "sem_retorno";

export type TalentosResultadoProposta = "pendente" | "aceita" | "recusada";

export type TalentosTipoConsultora = "interna" | "parceira" | "freelancer";

export type TalentosTipoLista =
  | "fonte"
  | "motivo_reprovacao"
  | "motivo_recusa"
  | "motivo_desligamento"
  | "tipo_de_reclamacao";

export type TalentosPilar = "comportamental" | "fit_cultural" | "tecnica";

export type TalentosDecididoPor = "empresa" | "profissional";

export type TalentosSemaforo = "verde" | "amarelo" | "vermelho";

export type TalentosRecomendacao =
  | "forte"
  | "recomendado"
  | "com_ressalvas"
  | "nao_apresentar"
  | "eliminado";

export type TalentosFaixa = "referencia" | "esperado" | "atencao" | "critico";

export type TalentosFamiliaCargo = {
  id: string;
  slug: string;
  nome: string;
  peso_comportamental: number;
  peso_fit_cultural: number;
  peso_tecnica: number;
  ordem: number;
  ativa: boolean;
  created_at: string;
  updated_at: string;
}

export type TalentosConsultora = {
  id: string;
  user_id: string | null;
  nome: string;
  email: string | null;
  tipo: TalentosTipoConsultora;
  ativa: boolean;
  meta_fechadas: number;
  meta_prospectadas: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export type TalentosLista = {
  id: string;
  tipo: TalentosTipoLista;
  valor: string;
  ordem: number;
  ativa: boolean;
  created_at: string;
}

export type TalentosParametro = {
  chave: string;
  valor: unknown;
  descricao: string | null;
  updated_at: string;
  updated_by: string | null;
}

export type TalentosProjeto = {
  id: string;
  nome: string;
  cliente_nome: string;
  company_id: string | null;
  consultora_id: string | null;
  posicoes_planejadas: number;
  data_inicio: string | null;
  data_prevista_fim: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export type TalentosVaga = {
  id: string;
  codigo: string;
  tipo: TalentosTipoVaga;
  projeto_id: string | null;
  cliente_nome: string;
  company_id: string | null;
  cliente_brl: boolean;
  cargo: string;
  familia_id: string;
  complexidade: TalentosComplexidade;
  posicoes: number;
  consultora_id: string | null;
  prospectada_por: string | null;
  origem_comercial: TalentosOrigemComercial | null;
  status: TalentosStatusVaga;
  data_briefing: string | null;
  relatorio_abertura_em: string | null;
  data_abertura: string | null;
  data_primeiro_envio: string | null;
  data_prevista_fechamento: string | null;
  data_fechamento: string | null;
  data_cancelamento: string | null;
  prazo_acordado_dias: number | null;
  dias_espera_cliente: number;
  rodadas: number;
  salario: number | null;
  ticket: number | null;
  garantia_dias: number | null;
  taxa_abertura: number | null;
  taxa_abertura_recebida_em: string | null;
  taxa_fechamento: number | null;
  taxa_fechamento_recebida_em: string | null;
  custo_direto: number;
  comissoes: number;
  imposto: number;
  preferencia_sensivel: string | null;
  nota_nao_discriminacao: boolean;
  competencias: string[];
  valores_da_empresa: string[];
  proposta_de_valor: Record<string, unknown>;
  motivo_cancelamento: string | null;
  satisfacao_cliente: number | null;
  satisfacao_processo: number | null;
  nota_recomendacao_cliente: number | null;
  cliente_indicou: boolean;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export type TalentosVagaCalculada = TalentosVaga & {
  familia_nome: string;
  familia_slug: string;
  peso_comportamental: number;
  peso_fit_cultural: number;
  peso_tecnica: number;
  consultora_nome: string | null;
  prospectada_por_nome: string | null;
  projeto_nome: string | null;
  prazo_efetivo: number;
  dias_em_aberto: number | null;
  prazo_ate_finalistas: number | null;
  time_to_fill: number | null;
  tempo_brl: number | null;
  briefing_ate_relatorio: number | null;
  briefing_ate_abertura: number | null;
  sla_cumprido: boolean | null;
  sla_liquido_cumprido: boolean | null;
  semaforo: TalentosSemaforo | null;
  pontos: number;
  probabilidade: number;
  margem: number;
  candidatos_total: number;
  aprovados_tres_pilares: number;
  enviados: number;
}

export type TalentosCandidato = {
  id: string;
  vaga_id: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  fonte: string | null;
  indicado_por: string | null;
  etapa: TalentosEtapaCandidato;
  data_entrada: string;
  abordado_em: string | null;
  respondeu_abordagem: boolean | null;
  data_triagem: string | null;
  resultado_triagem: TalentosResultadoTriagem | null;
  motivo_triagem: string | null;
  data_entrevista: string | null;
  compareceu_entrevista: boolean | null;
  data_testes: string | null;
  testes_concluidos_em: string | null;
  eliminatorio_reprovado: boolean;
  nota_comportamental: number | null;
  nota_fit_cultural: number | null;
  nota_tecnica: number | null;
  avaliado_em: string | null;
  segundo_avaliador: string | null;
  aprovado_tres_pilares: boolean | null;
  data_envio: string | null;
  rodada: number | null;
  data_entrevista_cliente: string | null;
  compareceu_cliente: boolean | null;
  devolutiva_cliente: TalentosDevolutivaCliente | null;
  data_devolutiva: string | null;
  motivo_devolutiva: string | null;
  data_proposta: string | null;
  resultado_proposta: TalentosResultadoProposta;
  data_resposta_proposta: string | null;
  motivo_recusa: string | null;
  data_inicio: string | null;
  pretensao: string | null;
  disponibilidade: string | null;
  feedback_dado_em: string | null;
  nps_candidato: number | null;
  consentimento_lgpd: boolean;
  no_banco_de_talentos: boolean;
  reaproveitado_de: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export type TalentosCandidatoCalculado = TalentosCandidato & {
  vaga_codigo: string;
  vaga_cargo: string;
  cliente_nome: string;
  complexidade: TalentosComplexidade;
  consultora_id: string | null;
  consultora_nome: string | null;
  familia_nome: string;
  peso_comportamental: number;
  peso_fit_cultural: number;
  peso_tecnica: number;
  nota_final: number | null;
  recomendacao: TalentosRecomendacao | null;
  dias_ate_triagem: number | null;
  dias_ate_entrevista: number | null;
  dias_resposta_cliente: number | null;
  dias_ate_proposta: number | null;
  time_to_hire: number | null;
  dias_ate_feedback: number | null;
  parecer_escrito: boolean | null;
}

export type TalentosRequisitoDoParecer = {
  rotulo: string;
  exigencia: string;
  atende: "Sim" | "Não" | "N/A";
}

export type TalentosParecer = {
  id: string;
  candidato_id: string;
  rodada: string | null;
  requisitos: TalentosRequisitoDoParecer[];
  evidencias: Record<string, string[]>;
  riscos: string | null;
  pontos_a_validar: string | null;
  proximos_passos: string | null;
  texto: string | null;
  enviado_em: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export type TalentosPosContratacao = {
  id: string;
  vaga_id: string;
  candidato_id: string;
  data_inicio: string;
  garantia_dias: number;
  fim_da_garantia: string;
  ativo: boolean;
  data_desligamento: string | null;
  motivo_desligamento: string | null;
  decidido_por: TalentosDecididoPor | null;
  erro_de_selecao: boolean | null;
  pilar_que_falhou: TalentosPilar | null;
  reposicao_acionada: boolean;
  data_reposicao: string | null;
  vaga_reposicao_id: string | null;
  satisfacao_cliente: number | null;
  nps_cliente: number | null;
  ativo_6_meses: boolean | null;
  ativo_12_meses: boolean | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export type TalentosPosContratacaoCalculada = TalentosPosContratacao & {
  vaga_codigo: string;
  vaga_cargo: string;
  cliente_nome: string;
  complexidade: TalentosComplexidade;
  consultora_id: string | null;
  consultora_nome: string | null;
  candidato_nome: string;
  parecer_comportamental: number | null;
  parecer_fit_cultural: number | null;
  parecer_tecnica: number | null;
  gestor_comportamental: number | null;
  gestor_fit_cultural: number | null;
  gestor_tecnica: number | null;
  gestor_media_90: number | null;
  acuracia_do_parecer: number | null;
  garantia_vencida: boolean;
  ficou_na_garantia: boolean | null;
  dias_de_reposicao: number | null;
  checkins_feitos: number;
  checkins_devidos: number;
}

export type TalentosCheckin = {
  id: string;
  pos_contratacao_id: string;
  marco: 30 | 60 | 90;
  realizado_em: string | null;
  nota_comportamental: number | null;
  nota_fit_cultural: number | null;
  nota_tecnica: number | null;
  satisfacao_cliente: number | null;
  risco_de_saida: boolean | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
}

export type TalentosScorecard = {
  id: string;
  consultora_id: string;
  mes: string;
  vagas_fechadas: number | null;
  sla_liquido: number | null;
  vagas_prospectadas: number | null;
  aprovacao_shortlist: number | null;
  rodadas_por_vaga: number | null;
  garantia_acionada: number | null;
  avaliacao_gestor: number | null;
  satisfacao_cliente: number | null;
  feedback_dado: number | null;
  nps_candidato: number | null;
  processo: number | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export type TalentosScorecardCalculado = TalentosScorecard & {
  consultora_nome: string;
  consultora_tipo: TalentosTipoConsultora;
  pontos: Record<string, number>;
  peso_aplicavel: number | null;
  nota_final: number | null;
  faixa: TalentosFaixa | null;
}

export type TalentosScorecardSugerido = {
  consultora_id: string;
  consultora_nome: string;
  vagas_fechadas: number | null;
  sla_liquido: number | null;
  vagas_prospectadas: number | null;
  aprovacao_shortlist: number | null;
  rodadas_por_vaga: number | null;
  garantia_acionada: number | null;
  avaliacao_gestor: number | null;
  satisfacao_cliente: number | null;
  feedback_dado: number | null;
}

export type TalentosPainel = {
  periodo: { de: string; ate: string };
  vagas: {
    abertas_no_periodo: number;
    fechadas_no_periodo: number;
    em_andamento: number;
    canceladas: number;
    em_atraso_hoje: number;
    em_alerta_hoje: number;
  };
  prazo: {
    sla_cumprido: number | null;
    sla_liquido: number | null;
    mediana_ate_finalistas: number | null;
    p80_ate_finalistas: number | null;
    mediana_time_to_fill: number | null;
    mediana_tempo_brl: number | null;
    por_complexidade: {
      complexidade: TalentosComplexidade;
      mediana: number | null;
      meta: number;
      sla: number | null;
    }[];
  };
  funil: { etapa: string; valor: number }[];
  conversao: {
    aprovacao_triagem: number | null;
    aprovacao_tres_pilares: number | null;
    aprovacao_shortlist: number | null;
    aceite_de_proposta: number | null;
    candidatos_por_contratacao: number | null;
    reprovacao_por_pilar: {
      avaliados: number;
      comportamental: number;
      fit_cultural: number;
      tecnica: number;
    };
  };
  financeiro: {
    receita_fechada: number;
    ticket_medio: number | null;
    margem_media: number | null;
    receita_a_receber: number;
    pipeline_ponderado: number;
    pipeline_vagas: number;
  };
  qualidade: {
    retencao_na_garantia: number | null;
    garantia_acionada: number | null;
    contratacoes: number;
    garantias_concluidas: number;
    avaliacao_gestor_90: number | null;
    acuracia_do_parecer: number | null;
    satisfacao_cliente: number | null;
    indice_de_qualidade: number | null;
    feedback_dado: number | null;
    checkins_feitos: number | null;
    cliente_em_3_dias: number | null;
    nps_cliente: number | null;
    nps_candidato: number | null;
  };
  meses: { mes: string; abertas: number; fechadas: number }[];
  fontes: { fonte: string; captados: number; contratados: number; aprovados: number }[];
  origens: { origem: string; vagas: number; ticket_medio: number | null }[];
  equipe: {
    consultora_id: string;
    consultora: string;
    fechadas: number;
    pontos: number;
    carteira_pontos: number;
    sla: number | null;
    atrasadas: number;
  }[];
  atrasadas: {
    id: string;
    codigo: string;
    cargo: string;
    cliente: string;
    consultora: string | null;
    dias: number;
    prazo: number;
    status: TalentosStatusVaga;
  }[];
}

type Insercao<T, Obrigatorios extends keyof T> = Pick<T, Obrigatorios> &
  Partial<Omit<T, Obrigatorios>>;

type Tabela<Row, Insert, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type Visao<Row> = {
  Row: Row;
  Relationships: [];
};

export interface TalentosDatabase {
  talentos: {
    Tables: {
      familias_cargo: Tabela<
        TalentosFamiliaCargo,
        Insercao<
          TalentosFamiliaCargo,
          "slug" | "nome" | "peso_comportamental" | "peso_fit_cultural" | "peso_tecnica"
        >
      >;
      consultoras: Tabela<TalentosConsultora, Insercao<TalentosConsultora, "nome">>;
      listas: Tabela<TalentosLista, Insercao<TalentosLista, "tipo" | "valor">>;
      parametros: Tabela<TalentosParametro, Insercao<TalentosParametro, "chave" | "valor">>;
      projetos: Tabela<TalentosProjeto, Insercao<TalentosProjeto, "nome" | "cliente_nome">>;
      vagas: Tabela<
        TalentosVaga,
        Insercao<TalentosVaga, "cliente_nome" | "cargo" | "familia_id">
      >;
      candidatos: Tabela<
        TalentosCandidato,
        Insercao<Omit<TalentosCandidato, "aprovado_tres_pilares">, "vaga_id" | "nome">,
        Partial<Omit<TalentosCandidato, "aprovado_tres_pilares">>
      >;
      pareceres: Tabela<TalentosParecer, Insercao<TalentosParecer, "candidato_id">>;
      pos_contratacao: Tabela<
        TalentosPosContratacao,
        Insercao<
          Omit<TalentosPosContratacao, "fim_da_garantia">,
          "vaga_id" | "candidato_id" | "data_inicio" | "garantia_dias"
        >,
        Partial<Omit<TalentosPosContratacao, "fim_da_garantia">>
      >;
      checkins: Tabela<
        TalentosCheckin,
        Insercao<TalentosCheckin, "pos_contratacao_id" | "marco">
      >;
      scorecards: Tabela<
        TalentosScorecard,
        Insercao<TalentosScorecard, "consultora_id" | "mes">
      >;
    };
    Views: {
      vw_vagas: Visao<TalentosVagaCalculada>;
      vw_candidatos: Visao<TalentosCandidatoCalculado>;
      vw_pos_contratacao: Visao<TalentosPosContratacaoCalculada>;
      vw_scorecards: Visao<TalentosScorecardCalculado>;
    };
    Functions: {
      painel: {
        Args: { _de: string; _ate: string };
        Returns: TalentosPainel;
      };
      scorecard_sugerido: {
        Args: { _mes: string };
        Returns: TalentosScorecardSugerido[];
      };
    };
    Enums: {
      complexidade: TalentosComplexidade;
      status_vaga: TalentosStatusVaga;
      tipo_vaga: TalentosTipoVaga;
      origem_comercial: TalentosOrigemComercial;
      etapa_candidato: TalentosEtapaCandidato;
      resultado_triagem: TalentosResultadoTriagem;
      devolutiva_cliente: TalentosDevolutivaCliente;
      resultado_proposta: TalentosResultadoProposta;
      tipo_consultora: TalentosTipoConsultora;
      tipo_lista: TalentosTipoLista;
      pilar: TalentosPilar;
      decidido_por: TalentosDecididoPor;
    };
    CompositeTypes: Record<string, never>;
  };
}
