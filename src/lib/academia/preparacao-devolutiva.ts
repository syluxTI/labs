/**
 * O que o aluno leva para a devolutiva, escolhido pela área em que ele foi pior.
 *
 * POR QUE ISTO EXISTE: a tela de diagnóstico concluído deixou de mostrar a nota
 * e a lista de áreas. O aluno não lê mais o próprio resultado sozinho — quem
 * interpreta é o professor, na conversa. Mas mandar alguém para uma reunião de
 * uma hora sem preparo nenhum desperdiça a reunião: o professor gasta metade do
 * tempo perguntando números que o dono teria em cinco minutos se soubesse que
 * precisava levantar.
 *
 * Então a área mais fraca deixa de virar um diagnóstico entregue ao aluno e vira
 * uma LISTA DE TAREFAS antes da conversa.
 *
 * QUEM DECIDE A ÁREA É O SERVIDOR (`academia.area_da_dor`, exposta ao aluno como
 * `academia.minha_area_da_dor`). Este arquivo já teve a própria versão do
 * cálculo — qual bloco foi o pior e de que área ele trata, por palavra-chave
 * sobre o título. Ela saiu quando a MESMA área passou a escolher o professor da
 * devolutiva: a partir daí, duas implementações significariam a tela prometendo
 * "a conversa vai começar por Marketing" e a reunião sendo marcada com o
 * especialista de finanças. Ver o cabeçalho da migração
 * `20260921200000_academia_devolutiva_com_especialista_da_dor`.
 *
 * O que sobrou aqui é o que de fato é da tela: as listas de tarefas por área.
 */

export type AreaDaDor =
  | "financeiro"
  | "marketing"
  | "vendas"
  | "pessoas"
  | "processos"
  | "geral";

const AREAS: readonly AreaDaDor[] = [
  "financeiro",
  "marketing",
  "vendas",
  "pessoas",
  "processos",
  "geral",
] as const;

/**
 * Como cada área é chamada na tela. `geral` não tem nome: não é uma área.
 *
 * OS RÓTULOS SÃO OS DA ESPECIALIDADE QUE ATENDE A ÁREA, e não o nome interno
 * do bucket do diagnóstico. A razão é o que o aluno lê: a mesma palavra
 * aparece em "Seu diagnóstico apontou X" (AcademiaReunioes), em "Consultor de
 * X" no cabeçalho do agendamento e no chip de especialidade do consultor no
 * painel do pool. Enquanto a área se chamava "Vendas" e a especialidade
 * "Comercial", eram dois nomes para a mesma designação — o conflito que este
 * mapa passou a eliminar:
 *
 *   vendas    → "Comercial"              (especialidade `comercial`)
 *   pessoas   → "Gestão de Pessoas"      (especialidade `rh`)
 *   processos → "Planejamento Estratégico" (especialidade `planejamento_estrategico`)
 *
 * As CHAVES continuam sendo os buckets que `academia.area_do_titulo` devolve
 * (`vendas`, `pessoas`, `processos`): renomeá-las exigiria mexer na função de
 * classificação, em `especialidade_da_area` e nas linhas já gravadas em
 * `academia.meetings.area_dor`. O que mudou é só o nome que se lê.
 */
export const AREA_LABELS: Record<Exclude<AreaDaDor, "geral">, string> = {
  financeiro: "Financeiro",
  marketing: "Marketing",
  vendas: "Comercial",
  pessoas: "Gestão de Pessoas",
  processos: "Planejamento Estratégico",
};

/** O nome da área para o aluno ler, ou `null` quando não há área identificada. */
export function nomeDaArea(area: string | null | undefined): string | null {
  const a = areaConhecida(area);
  return a === "geral" ? null : AREA_LABELS[a];
}

/** A dor como o servidor a devolve. `area` chega como texto livre da RPC. */
export interface AreaEscolhida {
  area: string;
  bloco_titulo: string;
  nota?: number;
}

/**
 * A área do servidor, reduzida ao vocabulário que esta tela conhece.
 *
 * Uma área nova no banco sem lista correspondente aqui cai em `geral` — lista
 * ampla, nunca uma lista errada. O contrário (indexar `PREPARACAO_POR_AREA` com
 * a string crua) quebraria a tela com `undefined.map`.
 */
function areaConhecida(area: string | null | undefined): AreaDaDor {
  return (AREAS as readonly string[]).includes(area ?? "") ? (area as AreaDaDor) : "geral";
}

/**
 * O item que fecha toda lista, seja qual for a área.
 *
 * Fica separado porque não é preparação: é o combinado que a reunião precisa
 * PRODUZIR. Repeti-lo em cada área seria a mesma frase escrita seis vezes.
 */
export const PASSO_FINAL =
  "Na devolutiva, defina com o consultor qual será o primeiro pilar trabalhado na trilha e qual a meta dos próximos 30 dias.";

/**
 * O que levantar antes da conversa, por área.
 *
 * Tudo aqui é coisa que o dono consegue responder em minutos e que o professor
 * gastaria metade da reunião perguntando. São tarefas, não perguntas de prova:
 * "levante", "anote", "separe".
 */
export const PREPARACAO_POR_AREA: Record<AreaDaDor, string[]> = {
  financeiro: [
    "Levante o faturamento e o custo fixo dos últimos 3 meses — mesmo de cabeça, anote antes.",
    "Separe o que é conta da empresa e o que é conta pessoal. Se estiver misturado, isso já é a primeira resposta.",
    "Comece a preencher o controle financeiro semanal ainda esta semana, mesmo que simples.",
  ],
  marketing: [
    "Faça o levantamento de origem dos últimos 10 clientes — isso vai tornar a conversa muito mais concreta.",
    "Anote quanto você investe por mês em divulgação e em quais canais.",
    "Escreva em uma frase quem é o cliente que você quer atrair.",
  ],
  vendas: [
    "Conte quantos orçamentos saíram no último mês e quantos viraram venda.",
    "Anote seu ticket médio e o que costuma travar o fechamento.",
    "Traga quem vende hoje: você, alguém do time, ou os dois.",
  ],
  pessoas: [
    "Liste quem trabalha com você e o que cada um faz de verdade — a tarefa, não o cargo.",
    "Marque as tarefas que hoje só você consegue fazer.",
    "Anote a última vez que alguém entrou ou saiu do time, e por quê.",
  ],
  processos: [
    "Escolha o processo que mais trava a sua semana e escreva o passo a passo dele.",
    "Anote o que hoje é feito de cabeça, sem estar escrito em lugar nenhum.",
    "Traga onde o retrabalho aparece com mais frequência.",
  ],
  geral: [
    "Anote as três coisas que mais tiram o seu sono na empresa hoje.",
    "Levante os números que você tem à mão: faturamento, tamanho do time, clientes do último mês.",
    "Separe o que você já tentou resolver e não funcionou.",
  ],
};

export interface Preparacao {
  area: AreaDaDor;
  /**
   * A ÁREA que mais afeta a empresa, com o nome que o resto do produto usa
   * ("Financeiro", "Marketing"), ou `null` quando é a lista geral.
   *
   * Já foi o TÍTULO DO BLOCO do diagnóstico, e a troca tem motivo. O título é
   * texto livre de quem cadastrou a pergunta — "Gestão de Caixa e Precificação",
   * "[demo] Gestão Financeira" — então a tela dizia "a conversa vai começar por
   * Gestão de Caixa e Precificação" enquanto o agendamento, dois cliques
   * adiante, prometia "Consultor de Financeiro" e o painel do pool listava a
   * fila de "Financeiro". Três nomes para a mesma decisão. A ÁREA é o que de
   * fato escolhe o consultor (`academia.area_da_dor` → `professor_da_vez`), e é
   * o único nome que aparece igual nos três lugares.
   */
  titulo: string | null;
  /**
   * O bloco do diagnóstico em que essa área foi medida, para o aluno reconhecer
   * de onde a conclusão saiu. `null` junto com `titulo`, pelo mesmo motivo.
   */
  bloco: string | null;
  itens: string[];
}

/**
 * A lista de preparação para uma escolha de área — ou a geral, se não houver.
 *
 * `null` é entrada legítima e frequente: o aluno pode chegar aqui antes de as
 * notas por bloco carregarem, e a lista geral serve para qualquer negócio.
 */
export function preparacaoPara(escolhida: AreaEscolhida | null | undefined): Preparacao {
  const area = areaConhecida(escolhida?.area);
  // Só nomeia quando a área foi RECONHECIDA. Numa queda para `geral` não há área
  // a anunciar, e dizer o nome do bloco seria prometer "sua maior dor é X" com a
  // lista de outra coisa embaixo.
  const nomeada = escolhida && area !== "geral";
  return {
    area,
    titulo: nomeada ? nomeDaArea(area) : null,
    bloco: nomeada ? escolhida.bloco_titulo : null,
    itens: [...PREPARACAO_POR_AREA[area], PASSO_FINAL],
  };
}
