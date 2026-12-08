export type TipoDeLista =
  | "fonte"
  | "motivo_reprovacao"
  | "motivo_recusa"
  | "motivo_desligamento"
  | "tipo_de_reclamacao";

export const ROTULO_TIPO_DE_LISTA: Record<TipoDeLista, string> = {
  fonte: "Fontes de candidato",
  motivo_reprovacao: "Motivos de reprovação",
  motivo_recusa: "Motivos de recusa da proposta",
  motivo_desligamento: "Motivos de desligamento",
  tipo_de_reclamacao: "Tipos de reclamação",
};

export const LISTAS_PADRAO: Record<TipoDeLista, string[]> = {
  fonte: [
    "Banco próprio",
    "LinkedIn",
    "Portal de vagas",
    "Indicação",
    "Tráfego pago",
    "Hunting",
    "Instagram",
    "Grupos de WhatsApp",
  ],
  motivo_reprovacao: [
    "Perfil técnico abaixo",
    "Perfil comportamental",
    "Fit cultural",
    "Salário acima da faixa",
    "Localização ou modelo de trabalho",
    "Disponibilidade",
    "Desistiu",
    "Aceitou outra proposta",
    "Sem retorno",
  ],
  motivo_recusa: [
    "Salário",
    "Contraproposta",
    "Outra oferta",
    "Modelo de trabalho",
    "Localização",
    "Desistiu",
  ],
  motivo_desligamento: [
    "Pediu demissão",
    "Desempenho",
    "Comportamento",
    "Vaga mudou",
    "Cliente reestruturou",
  ],
  tipo_de_reclamacao: ["Prazo", "Perfil", "Comunicação", "Cobrança"],
};

export type OrigemComercial =
  | "base_brl"
  | "indicacao_cliente"
  | "evento"
  | "inbound"
  | "outbound";

export const ROTULO_ORIGEM_COMERCIAL: Record<OrigemComercial, string> = {
  base_brl: "Base BRL (alunos)",
  indicacao_cliente: "Indicação de cliente",
  evento: "Evento",
  inbound: "Inbound",
  outbound: "Outbound",
};

export type TipoDeVaga = "cliente_externo" | "interna" | "projeto_volume";

export const ROTULO_TIPO_DE_VAGA: Record<TipoDeVaga, string> = {
  cliente_externo: "Cliente externo",
  interna: "Vaga interna da BRL",
  projeto_volume: "Projeto de volume",
};

export type EtapaDoCandidato =
  | "entrada"
  | "triagem"
  | "avaliacao"
  | "enviado"
  | "entrevista_cliente"
  | "proposta"
  | "contratado"
  | "reprovado"
  | "desistiu";

export const ROTULO_ETAPA_DO_CANDIDATO: Record<EtapaDoCandidato, string> = {
  entrada: "Entrada",
  triagem: "Triagem",
  avaliacao: "Avaliação nos 3 pilares",
  enviado: "Enviado ao cliente",
  entrevista_cliente: "Entrevista com o cliente",
  proposta: "Proposta",
  contratado: "Contratado",
  reprovado: "Reprovado",
  desistiu: "Desistiu",
};

export const ORDEM_DAS_ETAPAS: EtapaDoCandidato[] = [
  "entrada",
  "triagem",
  "avaliacao",
  "enviado",
  "entrevista_cliente",
  "proposta",
  "contratado",
];

export type ResultadoDaTriagem = "aprovado" | "reprovado" | "sem_retorno";

export const ROTULO_RESULTADO_DA_TRIAGEM: Record<ResultadoDaTriagem, string> = {
  aprovado: "Aprovado",
  reprovado: "Reprovado",
  sem_retorno: "Sem retorno",
};

export type DevolutivaDoCliente =
  | "aprovado"
  | "reprovado"
  | "fora_do_perfil"
  | "sem_retorno";

export const ROTULO_DEVOLUTIVA_DO_CLIENTE: Record<DevolutivaDoCliente, string> = {
  aprovado: "Aprovado",
  reprovado: "Reprovado",
  fora_do_perfil: "Fora do perfil",
  sem_retorno: "Sem retorno",
};

export type ResultadoDaProposta = "pendente" | "aceita" | "recusada";

export const ROTULO_RESULTADO_DA_PROPOSTA: Record<ResultadoDaProposta, string> = {
  pendente: "Pendente",
  aceita: "Aceita",
  recusada: "Recusada",
};

export type TipoDeConsultora = "interna" | "parceira" | "freelancer";

export const ROTULO_TIPO_DE_CONSULTORA: Record<TipoDeConsultora, string> = {
  interna: "Interna",
  parceira: "Parceira",
  freelancer: "Freelancer",
};

export const GARANTIAS_EM_DIAS = [30, 60, 90] as const;

export const CENARIOS_DO_PLANO = [8, 15, 25] as const;
