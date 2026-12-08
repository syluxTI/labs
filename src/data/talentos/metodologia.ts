export type PilarId = "comportamental" | "fit_cultural" | "tecnica";

export interface Pilar {
  id: PilarId;
  ordem: number;
  nome: string;
  avalia: string;
  instrumentos: string;
}

export const PILARES: Pilar[] = [
  {
    id: "comportamental",
    ordem: 1,
    nome: "Comportamental",
    avalia:
      "Perfil, competências e habilidades para os desafios reais da vaga: 4 a 6 competências definidas no briefing (orientação a resultado, comunicação, organização, proatividade, resiliência, relacionamento; liderança quando houver equipe).",
    instrumentos:
      "Entrevista por competências (STAR), 2 perguntas por competência; 3 a 4 testes comportamentais aplicados por psicóloga como apoio, nunca eliminatórios sozinhos; 2 referências profissionais.",
  },
  {
    id: "fit_cultural",
    ordem: 2,
    nome: "Fit cultural",
    avalia:
      "Valores, cultura e propósito compatíveis com a empresa contratante: 3 a 5 valores reais levantados no briefing (como se decide, ritmo, formalidade, autonomia contra processo, relação com o dono, o que a empresa não tolera) e os aprendizados do desligamento anterior.",
    instrumentos:
      "Perguntas situacionais ligadas a cada valor; motivadores; preferências de ambiente; checagem das condições de trabalho (sábados, home office, horário).",
  },
  {
    id: "tecnica",
    ordem: 3,
    nome: "Técnica",
    avalia:
      "Conhecimento e experiência prática exigidos pela função, inclusive registros profissionais. Requisitos eliminatórios (CRC, COREN, formação, experiência mínima) como lista de sim ou não antes da nota; depois o domínio das entregas principais da vaga.",
    instrumentos:
      "Prova prática ou caso (role-play de venda, análise de caso, procedimento), entrevista técnica com gestor ou especialista, portfólio, certificações, referência sobre entregas.",
  },
];

export interface AncoraDaEscala {
  nota: 1 | 2 | 3 | 4 | 5;
  comportamental: string;
  fit_cultural: string;
  tecnica: string;
}

export const ESCALA_ANCORADA: AncoraDaEscala[] = [
  {
    nota: 1,
    comportamental: "Evidências contrárias à competência",
    fit_cultural: "Valores em conflito com a empresa",
    tecnica: "Não domina o essencial da função",
  },
  {
    nota: 2,
    comportamental: "Evidência fraca ou genérica, sem exemplo",
    fit_cultural: "Adapta-se com esforço; sinais de atrito",
    tecnica: "Domina parte; exigiria treinamento longo",
  },
  {
    nota: 3,
    comportamental: "Atende, com um exemplo concreto",
    fit_cultural: "Compatível; nenhum sinal de atrito",
    tecnica: "Executa a função desde o início",
  },
  {
    nota: 4,
    comportamental: "Acima do exigido, com resultados",
    fit_cultural: "Alinhado, com exemplos vividos",
    tecnica: "Domina e melhora processos",
  },
  {
    nota: 5,
    comportamental: "Referência: exemplos múltiplos e mensuráveis",
    fit_cultural: "Encaixe natural; já viveu cultura semelhante",
    tecnica: "Especialista; referência no tema",
  },
];

export interface FamiliaDeCargoPadrao {
  slug: string;
  nome: string;
  peso_comportamental: number;
  peso_fit_cultural: number;
  peso_tecnica: number;
}

export const FAMILIAS_PADRAO: FamiliaDeCargoPadrao[] = [
  {
    slug: "operacional_administrativo",
    nome: "Operacional e administrativo",
    peso_comportamental: 35,
    peso_fit_cultural: 35,
    peso_tecnica: 30,
  },
  {
    slug: "comercial",
    nome: "Comercial",
    peso_comportamental: 40,
    peso_fit_cultural: 30,
    peso_tecnica: 30,
  },
  {
    slug: "tecnica_especialista",
    nome: "Técnica e especialista",
    peso_comportamental: 25,
    peso_fit_cultural: 25,
    peso_tecnica: 50,
  },
  {
    slug: "lideranca_gestao",
    nome: "Liderança e gestão",
    peso_comportamental: 40,
    peso_fit_cultural: 35,
    peso_tecnica: 25,
  },
  {
    slug: "estrategica",
    nome: "Estratégica",
    peso_comportamental: 35,
    peso_fit_cultural: 45,
    peso_tecnica: 20,
  },
];

export const REGRA_DE_DECISAO = [
  "Eliminatórios técnicos primeiro: registro, formação ou experiência mínima ausente encerra a avaliação.",
  "Nota abaixo de 3 em qualquer pilar: reprovado, não é apresentado ao cliente.",
  "Aprovados são ordenados pela nota final: 4,2 ou mais = forte recomendação; 3,5 a 4,1 = recomendado; 3,0 a 3,4 = recomendado com ressalvas, e o parecer diz quais.",
  "Dois avaliadores sempre que possível (consultora e psicóloga, ou segunda consultora). Divergência de mais de 1 ponto em um pilar é discutida antes do envio; prevalece a evidência, não a média.",
  "Parecer enviado ao cliente: nota por pilar, duas evidências por pilar, riscos, recomendação e pontos a validar na entrevista do cliente.",
  "Rodada com 2 a 3 finalistas; se nenhum chega a 3 nos três pilares, a consultora reabre a captação em vez de baixar a régua.",
];

export const SALVAGUARDAS = [
  {
    titulo: "Fit cultural não é semelhança pessoal",
    texto:
      "Gênero, idade, filhos, religião, origem e aparência não entram em nenhuma nota. Preferências informadas pelo cliente ficam registradas como preferência, com a nota de não discriminação.",
  },
  {
    titulo: "As mesmas perguntas para todos",
    texto:
      "Os candidatos da vaga respondem às mesmas perguntas, definidas antes da primeira entrevista.",
  },
  {
    titulo: "Calibração mensal",
    texto:
      "3 pareceres por consultora relidos contra a devolutiva do cliente e, aos 90 dias, contra a avaliação do gestor; âncoras ajustadas quando a diferença média passa de 0,5 ponto.",
  },
  {
    titulo: "Em volume",
    texto:
      "Testes e prova prática em lote, nota de corte definida antes da triagem, fit cultural observado em dinâmica de grupo com roteiro, entrevista individual só para quem passou nos dois primeiros filtros.",
  },
];

export const REQUISITOS_ELIMINATORIOS_PADRAO = [
  "Registro profissional",
  "Formação",
  "Experiência mínima",
  "Condições de trabalho",
];
