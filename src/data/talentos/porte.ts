export const PORTES = [
  {
    faixa: "Pequeno volume",
    titulo: "1 a 2 posições",
    texto:
      "A maioria das vagas Talentos: uma gerente de clínica, um SDR, uma enfermeira coordenadora. Briefing individual, hunting, 2 a 3 finalistas por rodada.",
  },
  {
    faixa: "Médio volume",
    titulo: "3 a 10 posições",
    texto:
      "Plano de contratações de um cliente (clínica nova com recepção, administrativo, SDR e fisioterapeuta). Faseamento, cronograma com marco por cargo, uma consultora dona do projeto.",
  },
  {
    faixa: "Grande volume",
    titulo: "Mais de 10 posições iguais",
    texto:
      "Time comercial ou operacional inteiro, loja, central de atendimento, sazonal. Funil industrial: eliminatórios na inscrição, testes em lote, dinâmicas, admissão em turmas.",
  },
];

export interface LinhaDoPorte {
  dimensao: string;
  pequeno: string;
  medio: string;
  grande: string;
}

export const MATRIZ_DE_PORTE: LinhaDoPorte[] = [
  {
    dimensao: "Unidade de análise",
    pequeno: "A vaga",
    medio: "O projeto (lote) e cada posição dentro dele",
    grande: "A coorte semanal de candidatos e a curva de preenchimento",
  },
  {
    dimensao: "Como é gerido",
    pequeno: "Briefing individual, hunting, 2 a 3 finalistas por rodada",
    medio:
      "Plano de faseamento (ordem de abertura por perfil), cronograma com marco por cargo, uma consultora dona do projeto",
    grande:
      "Funil industrial: critérios eliminatórios na inscrição, testes em lote, dinâmicas e entrevistas coletivas, admissão em turmas",
  },
  {
    dimensao: "Indicadores prioritários",
    pequeno:
      "Prazo até finalistas, aprovação da shortlist, aceite de proposta, retenção na garantia, satisfação do cliente",
    medio:
      "Posições preenchidas sobre planejadas (fill rate), marcos no prazo, reuso de candidatos entre posições, custo por posição do lote, tempo por posição comparado à vaga unitária",
    grande:
      "Candidatos processados por dia, comparecimento por etapa, conversão por canal, custo por candidato captado, fill rate semanal contra a curva planejada, saída nos primeiros 30 dias, NPS do candidato",
  },
  {
    dimensao: "Estatística",
    pequeno:
      "Contagens e prazos individuais; percentual só na soma de 10 ou mais vagas (trimestre)",
    medio:
      "Percentual por projeto quando houver 30 ou mais candidatos; comparar com o histórico da família de cargo",
    grande:
      "Percentuais e limites de controle por semana; amostragem de qualidade (10% dos pareceres relidos por uma consultora sênior)",
  },
  {
    dimensao: "Janela de leitura",
    pequeno: "Trimestre móvel; nunca mês contra mês",
    medio: "Vida do projeto, com corte semanal",
    grande: "Semana, com acumulado do projeto",
  },
  {
    dimensao: "Três pilares",
    pequeno: "Entrevista individual completa; 2 avaliadores quando possível",
    medio:
      "Mesma régua para todas as posições do lote; candidato avaliado uma vez pode ser aproveitado em outra posição da mesma família",
    grande:
      "Nota de corte definida antes; testes e prova prática em lote; fit cultural em dinâmica de grupo com observador; entrevista individual só para quem passou",
  },
  {
    dimensao: "Ritual",
    pequeno: "Pipeline semanal da consultora",
    medio: "Reunião de projeto semanal com o cliente (marcos, bloqueios)",
    grande: "Reunião diária de funil nas semanas de pico",
  },
  {
    dimensao: "Armadilha típica",
    pequeno: "Tirar conclusão de 2 ou 3 casos",
    medio: "Abrir tudo de uma vez e estourar a capacidade da consultora",
    grande: "Medir só volume e esquecer qualidade: alta saída nos primeiros 30 dias",
  },
];

export const ARMADILHAS_ESTATISTICAS = [
  {
    titulo: "Percentual com base pequena",
    texto: "1 recusa em 3 propostas vira 33% e assusta; mostre o número absoluto.",
  },
  {
    titulo: "Média puxada por um caso",
    texto: "Uma vaga estratégica de 90 dias dobra a média de prazo; use a mediana.",
  },
  {
    titulo: "Mistura de complexidades",
    texto:
      "Comparar uma carteira de vagas simples com uma de estratégicas pune quem pega as difíceis; separe por complexidade ou pondere.",
  },
  {
    titulo: "Olhar só o que fechou",
    texto:
      "Canceladas e congeladas somem do funil e inflam a taxa de fechamento; meça por coorte de abertura.",
  },
  {
    titulo: "Mês de abertura contra mês de fechamento",
    texto:
      "Vaga aberta em outubro e fechada em novembro entra nos dois. Regra: coorte de abertura para funil e prazo, mês de fechamento para receita.",
  },
  {
    titulo: "Velocidade sem qualidade",
    texto: "Meta de prazo sem meta de garantia premia o envio apressado.",
  },
];
