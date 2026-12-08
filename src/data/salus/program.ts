// Pulso (Focus 2026) program data — content sourced verbatim from
// docs/salus/Focus_2026_Manual_Dia1_.docx and Focus_2026_Manual_Dia3.docx.
//
// Day 0 (Essenciais de IA) is ported from Maestro and ships always-unlocked.
// It does not occupy a position in the linear unlock array — see
// src/data/salus/unlock-utils.ts for the fast-path.
//
// Module unlock positions are linear across days (offset = soma dos modules
// dos dias anteriores + bloco.id — ver unlock-utils.ts):
//   Day 0 blocos     → sempre desbloqueado, sem posição
//   Day 1 blocos 1-4 → posições 1-4   (BRL-352: era 1-7)
//   Day 2 blocos 1-4 → posições 5-8   (Marketing e Vendas / Maestro)
//   Day 3 blocos 1-5 → posições 9-13  (BRL-352 tinha reduzido para 9-11)
//
// NOTE: BRL-352 removeu blocos e renumerou (Day 1: 7→4 blocos; Day 3: 6→3),
// então as posições lineares mudaram. As linhas salus.program_state
// .unlocked_modules gravadas antes disso apontam para posições defasadas e
// PRECISAM de reset manual de unlock em prod (decisão de admin).
//
// NOTE 2: a restauração de Finanças/Precificação no Dia 3 (blocos 1 e 2, sem
// atividades) devolveu o dia a 5 módulos e empurrou Saúde/Cultura/Pessoas de
// 9/10/11 para 11/12/13. A migração 20260726120000 renumera o catálogo de
// volta (d3-b1-* → d3-b3-*, etc.) e remapeia unlocked_modules.

import type { ProgramDay } from './types';
import { essenciaisIa } from './essenciais-ia';
import { marketingVendas } from './marketing-vendas';

export const salusProgram: ProgramDay[] = [
  essenciaisIa,
  // ───────────────────────────────────────────────────────────────────
  // DIA 1 · Tempo, Diagnóstico 360°, Estratégia, Processos & Liderança
  // ───────────────────────────────────────────────────────────────────
  {
    day: 1,
    title: 'Tempo, Diagnóstico 360°, Estratégia, Processos & Liderança',
    subtitle: 'Dia 01',
    description:
      'Mapeia ONDE você está hoje em todas as áreas, monta o esqueleto estratégico e a estrutura de liderança. É o dia do "raio-x" e da arquitetura.',
    tabLabel: 'Diagnóstico & Estratégia',
    heroDescription:
      'Onde estou hoje, em todas as áreas, empresa e empresário.',
    horario: '09h00 – 19h00',
    foco: 'Diagnóstico & Estratégia',
    available: true,
    modules: [
      { id: 1, title: 'Tríade do Tempo, Eisenhower & Quadrante do Dono', topics: ['Tríade', 'Pareto', 'Eisenhower', 'Quadrante do Dono', 'Delegação', 'Time Blocking'] },
      { id: 2, title: 'Raio-X 360° + SWOT', topics: ['4 Fases', 'Raio-X 9 dimensões', 'SWOT', '5 Porquês'] },
      { id: 3, title: 'BMC + OKR', topics: ['Porter', 'Business Model Canvas', 'OKR'] },
      { id: 4, title: 'Liderança & Matriz de Maturidade', topics: ['Matriz Vontade × Habilidade'] },
    ],
    blocos: [
      // ─── Bloco 1 ─────────────────────────────────────────────────
      {
        id: 1,
        title: 'Tríade do Tempo, Eisenhower & Quadrante do Dono',
        description:
          'Como o empresário 360° desenha as da semana em vez de reagir a elas. 6 ferramentas em sequência.',
        blocks: [
          { type: 'paragraph', text: 'Por que começamos pelo tempo' },
          { type: 'paragraph', text: 'A diferença entre um empresário em fase de Sobrevivência e um em fase de Excelência não é talento. É como cada um aloca as que recebe por semana. Empresário comum reage à agenda. Empresário 360° desenha a agenda.' },
          { type: 'paragraph', text: 'Este bloco te entrega 6 ferramentas em sequência, da mais conceitual à mais operacional. No fim, você sai com a sua semana redesenhada e a sua matriz de delegação preenchida.' },
          { type: 'heading', level: 2, text: 'Conceito 1 · A Tríade do Tempo' },
          { type: 'paragraph', text: 'Tempo é o único recurso que não volta, você não negocia mais por dia, e nenhum dos seus concorrentes negocia também. A diferença está em como cada um classifica e protege essas horas.' },
          { type: 'paragraph', text: 'Use a Tríade como filtro antes de cada novo compromisso: pergunte de qual categoria é, e recuse quando o número de circunstanciais subir. O ato simples de NOMEAR cada bloco da semana já reduz o tempo perdido em 10-20%.' },
          { type: 'paragraph', text: 'A Tríade do Tempo (que classifica todo tempo em três categorias) divide cada hora da sua semana em três tipos. Esta classificação é a régua mais simples para você enxergar onde está vazando tempo.' },
          { type: 'list', items: ['Importante · o que move resultado de longo prazo. Em geral, planejado.', 'Urgente · o que tem prazo curto. Em geral, reativo.', 'Circunstancial · o que aparece sem aviso. Em geral, dispensável.'] },
          { type: 'paragraph', text: 'Empresário em caos: 70% urgente, 25% circunstancial, 5% importante. Meta do Focus: 60% importante, 30% urgente, 10% circunstancial.' },
          { type: 'activity', activity_key: 'd1-b1-triade-168h' },
          { type: 'heading', level: 2, text: 'Conceito 2 · Lei de Pareto aplicada à agenda' },
          { type: 'paragraph', text: 'Pareto não é matemática, é uma régua mental para decidir onde cortar primeiro quando tudo parece igualmente importante. A diferença entre crescer e estagnar mora nos 20% que o empresário consegue defender da invasão dos outros 80%.' },
          { type: 'paragraph', text: 'A pergunta-chave: se eu só pudesse fazer 1/5 do que faço hoje, qual seria? O que sobrar é onde sua semana deveria estar concentrada, o resto é negociável, delegável ou descartável.' },
          { type: 'paragraph', text: 'A Lei de Pareto (também chamada de regra 80/20, princípio observacional de que 20% das atividades produzem 80% do resultado) aplica-se diretamente à sua agenda. As outras 80% das atividades produzem só 20% do resultado.' },
          { type: 'paragraph', text: 'A pergunta dura: você sabe identificar quais 20% são essas?' },
          { type: 'paragraph', text: 'Em vendas: 20% dos clientes geram 80% do faturamento. Foco neles.' },
          { type: 'paragraph', text: 'Em equipe: 20% das pessoas entregam 80% da operação crítica. Conheça-as por nome.' },
          { type: 'paragraph', text: 'Na sua agenda: 20% das reuniões geram 80% das decisões. Mate as outras.' },
          { type: 'paragraph', text: 'No marketing: 20% dos canais trazem 80% dos leads. Concentre orçamento.' },
          { type: 'paragraph', text: 'Aplicar Pareto não é regra matemática, é viés de decisão. Sempre que uma decisão te paralisar, pergunte: isso está nos meus 20%?' },
          { type: 'activity', activity_key: 'd1-b1-pareto-20-80' },
          { type: 'heading', level: 2, text: 'Conceito 3 · Matriz de Eisenhower' },
          { type: 'paragraph', text: 'Eisenhower separa a urgência da importância, duas coisas que o empresário em modo reativo confunde diariamente. Quase tudo que parece urgente NÃO É importante; e quase tudo que é importante NÃO É urgente até virar crise.' },
          { type: 'paragraph', text: 'O verdadeiro indicador de saúde da agenda é o tamanho do Q2. Se você passa menos de 30% do tempo planejando, formando pessoas e refletindo sobre estratégia, seu crescimento depende de heroísmo, e heroísmo cansa.' },
          { type: 'paragraph', text: 'A Matriz de Eisenhower (matriz 2x2 que classifica tarefas por urgência e importância) divide o que você faz em 4 quadrantes, e cada quadrante tem uma instrução diferente. Esta é a primeira ferramenta que vai te tirar do modo reativo.' },
          { type: 'activity', activity_key: 'd1-b1-eisenhower' },
          { type: 'heading', level: 2, text: 'Conceito 4 · Quadrante do Dono' },
          { type: 'paragraph', text: 'Esta ferramenta complementa a Eisenhower porque classifica VOCÊ, não as tarefas. Você pode ter uma agenda 60% em Q2 e ainda assim estar 80% em modo operacional, basta que aquele Q2 sejam tarefas executadas, não decididas.' },
          { type: 'paragraph', text: 'Migrar de quadrante é a única forma de quebrar o teto de receita da empresa: enquanto o dono opera, a empresa cresce no limite da capacidade dele. Quando o dono decide e cria, a empresa cresce no limite do time.' },
          { type: 'paragraph', text: 'O Quadrante do Dono (framework BRL que classifica em qual modo o dono passa a maior parte do tempo) é diferente da Eisenhower. Eisenhower classifica TAREFAS. O Quadrante do Dono classifica O DONO. Em qual modo você passa a maior parte das horas?' },
          { type: 'paragraph', text: 'Empresário de Sobrevivência: 80% Operacional. Empresário de Excelência: 40% Estratégico + 30% Visionário. A migração de quadrante é o trabalho de uma vida, e o Focus existe para acelerar essa transição.' },
          { type: 'activity', activity_key: 'd1-b1-quadrante-dono' },
          { type: 'heading', level: 2, text: 'Conceito 5 · Matriz de Delegação (4 níveis)' },
          { type: 'paragraph', text: 'Delegar mal é pior do que não delegar, porque cria a falsa sensação de que o assunto está coberto enquanto o resultado se deteriora silenciosamente. O nível certo de delegação depende da maturidade do liderado E do risco da atividade.' },
          { type: 'paragraph', text: 'Use os 4 níveis como cardápio: a mesma pessoa pode estar em N4 para uma atividade e em N2 para outra. Atividade nova começa em N2 (faz junto), evolui para N3 (delego com check) e só vira N4 quando o resultado se sustentou por 2-3 ciclos.' },
          { type: 'paragraph', text: 'A Matriz de Delegação (modelo BRL com 4 níveis: N1 = faço sozinho, N2 = faço junto, N3 = delego com check, N4 = delego com autonomia) mostra que delegar não é decisão binária. Existem 4 níveis, e usar o nível errado faz delegação fracassar.' },
          { type: 'paragraph', text: 'Erro mais comum: você pula direto do N1 (faço sozinho) pro N4 (autonomia total). O liderado fracassa, você assume de volta, e conclui "ninguém faz como eu". A sequência correta é gradual.' },
          { type: 'table', headers: ['Nível', 'O que significa', 'Quando usar'], rows: [
            ['N1 · Faço sozinho', 'A pessoa não toca no assunto.', 'Decisões estratégicas, contratação de C-level (cargos executivos com prefixo Chief), M&A (Fusões e Aquisições), demissão.'],
            ['N2 · Faço junto', 'Trabalhamos lado a lado, eu lidero.', 'Quando você está formando alguém para assumir.'],
            ['N3 · Delego com check', 'A pessoa faz, me mostra antes de executar.', 'Atividade nova, risco médio, em fase de validação.'],
            ['N4 · Delego com autonomia', 'A pessoa decide e me reporta resultado.', 'Atividade dominada, responsável validado, baixo risco.'],
          ] },
          { type: 'activity', activity_key: 'd1-b1-matriz-delegacao' },
          { type: 'heading', level: 2, text: 'Conceito 6 · Time Blocking' },
          { type: 'paragraph', text: 'Time Blocking é o que transforma a teoria das ferramentas anteriores em rotina executável. Sem blocos fixos, a agenda volta a ser invadida por whatsapp e reuniões \'rápidas\' em 2 semanas.' },
          { type: 'paragraph', text: 'Trate os blocos como contratos com você mesmo: não move sem motivo escrito. O bloco existe para PROTEGER o trabalho importante, quando você cede um por \'uma coisa rápida\', está sinalizando para o time inteiro que aquela proteção é negociável.' },
          { type: 'paragraph', text: 'Time Blocking (técnica de agenda em que blocos de tempo são reservados por tema antes do mês começar) substitui a agenda reativa por uma agenda planejada. A agenda do empresário comum é um quebra-cabeça reativo: o que aparece, marca. A agenda do empresário 360° é um mosaico planejado.' },
          { type: 'paragraph', text: 'Modelo de semana com Time Blocking:' },
          { type: 'list', items: ['Segunda - Bloco Estratégico (planejamento, leitura, decisões)', 'Terça/Quinta - Bloco Comercial (reuniões com clientes-chave)', 'Quarta - Bloco Time (1:1s, feedback, formação)', 'Sexta - Bloco de Revisão (KPIs, Key Performance Indicators, indicadores-chave de desempenho, fluxo, ajustes da semana)', 'Diariamente - Bloco Pessoal (saúde, família, leitura)'] },
          { type: 'paragraph', text: 'Quando alguém pede "uma horinha sua", você responde: "tenho terça às ou quinta às ". A agenda passa a defender o trabalho importante, em vez de ser invadida pelo urgente.' },
          { type: 'activity', activity_key: 'd1-b1-time-blocking' },
          { type: 'paragraph', text: '' },
        ],
      },
      // ─── Bloco 2 ─────────────────────────────────────────────────
      {
        id: 2,
        title: 'Raio-X 360° + SWOT',
        description:
          'Diagnóstico em 9 dimensões, 5 da empresa e 4 do empresário. Identifica a área crítica do trimestre.',
        blocks: [
          { type: 'paragraph', text: 'A tese do diagnóstico 360°' },
          { type: 'paragraph', text: 'Empresário comum diagnostica a empresa olhando vendas. Empresário 360° diagnostica em 9 dimensões, 5 da empresa e 4 dele mesmo, porque sabe que crescimento sustentável só acontece quando os dois pilares andam juntos.' },
          { type: 'paragraph', text: 'Este bloco entrega 4 ferramentas em sequência: identificação da fase atual, score em 9 dimensões, SWOT da área crítica e análise de causa-raiz. Cada uma alimenta a próxima.' },
          { type: 'heading', level: 2, text: 'Ferramenta 1 · Mapa das 4 Fases da Empresa' },
          { type: 'paragraph', text: 'Cada fase tem um problema dominante, e atacar o problema errado quebra empresa. Empresa em Sobrevivência tentando contratar gerência média gasta caixa que precisaria para folha; empresa em Processos sem governança implode com a primeira saída inesperada.' },
          { type: 'paragraph', text: 'Identificar a fase atual NÃO é juízo de valor, é diagnóstico operacional. A pergunta correta não é \'em que fase estou?\', mas \'o que precisa estar pronto para entrar na próxima?\'. Saber isso direciona o investimento dos próximos 12 meses.' },
          { type: 'paragraph', text: 'O Mapa das 4 Fases da Empresa (modelo BRL que classifica empresas em quatro estágios: Sobrevivência, Formação de Talentos, Processos e Excelência) ajuda você a entender em qual fase está hoje, e qual é o gargalo principal de cada estágio. Sem saber a fase, você não sabe qual problema resolver primeiro.' },
          { type: 'table', headers: ['Fase', 'Sintomas', 'Gargalo principal'], rows: [
            ['1 · Sobrevivência', 'Caixa magro, dono fazendo de tudo, dependência de 1-2 clientes/canais.', 'Tempo do dono e fluxo de caixa.'],
            ['2 · Formação de Talentos', 'Contratações começaram, mas processos são da cabeça do dono. Time existe, mas não é autônomo.', 'Documentação e formação de líderes.'],
            ['3 · Processos', 'Rotinas documentadas, indicadores rodando, decisões baseadas em dados. Dono começa a sair do operacional.', 'Cultura e governança.'],
            ['4 · Excelência', 'Empresa funciona sem o dono. O dono escolhe onde estar, não é obrigado a estar.', 'Reinvenção · próxima curva.'],
          ] },
          { type: 'paragraph', text: 'A maior parte das PMEs (Pequenas e Médias Empresas) brasileiras está travada na fase 2. Saber identificar a fase atual e a fase-alvo é o primeiro passo para sair do platô.' },
          { type: 'activity', activity_key: 'd1-b2-fase-empresa' },
          { type: 'heading', level: 2, text: 'Ferramenta 2 · As 9 dimensões do Raio-X' },
          { type: 'paragraph', text: 'O Raio-X 360° resolve o viés do empresário que diagnostica a empresa pela dimensão que mais conhece (geralmente vendas). Ao forçar nota em todas as 9 dimensões, o gargalo real aparece, e quase nunca é o que você esperava.' },
          { type: 'paragraph', text: 'A área crítica que sair daqui guia o resto do Focus. Toda decisão de OKR, de cultura, de plano de 30 dias deve responder à pergunta: isso ataca a área crítica que escolhi?' },
          { type: 'paragraph', text: 'O Raio-X 360° (diagnóstico próprio do Focus: nota de 1 a 5 em 9 dimensões, 5 da empresa + 4 do empresário) é a ferramenta central deste bloco. Cada dimensão recebe nota de 1 a 5 (escala Likert: 1 = muito ruim, 5 = excelente). As dimensões mais baixas viram área crítica do trimestre.' },
          { type: 'list', items: ['Pilar EMPRESA · 5 áreas', 'Marketing · visibilidade, marca, atração de leads.', 'Vendas · conversão, ticket médio, ciclo de venda.', 'Pessoas · cultura, retenção, qualidade de contratação.', 'Finanças · margem, fluxo, previsibilidade, lucro.', 'Processos · padronização, automação, qualidade de entrega.', 'Pilar EMPRESÁRIO · 4 áreas', 'Negócio · clareza estratégica, capacidade de decidir, energia para liderar.', 'Saúde · energia física, marcadores clínicos, qualidade do sono.', 'Família · presença real, qualidade de relação, alinhamento sobre o futuro.', 'Propósito · porquê o que você faz importa para você (não para os outros).'] },
          { type: 'activity', activity_key: 'd1-b2-raio-x-360' },
          { type: 'heading', level: 2, text: 'Ferramenta 3 · SWOT da área crítica' },
          { type: 'paragraph', text: 'SWOT clássica falha porque é genérica demais, empresário lista \'inovação\' como força sem dizer o quê concretamente. A SWOT aplicada à área crítica força concretude: 3-5 itens com nome, número e data por quadrante.' },
          { type: 'paragraph', text: 'O cruzamento entre quadrantes é onde nasce a estratégia: força × oportunidade vira \'onde investir\', fraqueza × ameaça vira \'o que blindar\'. Sem esse cruzamento, SWOT é só lista colorida.' },
          { type: 'paragraph', text: 'Depois de identificar sua área crítica (a dimensão de menor score), aprofunde o diagnóstico com SWOT (Strengths, Weaknesses, Opportunities, Threats, Forças, Fraquezas, Oportunidades, Ameaças). Cuidado: SWOT genérica é inútil. SWOT focada na área crítica gera decisão.' },
          { type: 'paragraph', text: 'Regra prática: cada quadrante precisa ter de 3 a 5 itens. Mais que isso, está superficial. Menos, está incompleto.' },
          { type: 'activity', activity_key: 'd1-b2-swot-area-critica' },
          { type: 'paragraph', text: '' },
        ],
      },
      // ─── Bloco 3 ─────────────────────────────────────────────────
      {
        id: 3,
        title: 'BMC + OKR',
        description:
          'COMO entregar valor único (BMC), QUAL resultado vai medir (OKR).',
        blocks: [
          { type: 'paragraph', text: 'Por que estratégia entra no Dia 1' },
          { type: 'paragraph', text: 'Empresário sem estratégia trabalha o ano inteiro e termina o ano no mesmo lugar, só mais cansado. Estratégia não é planilha bonita: é um conjunto de decisões duras sobre ONDE você quer competir, COMO você vai entregar valor de forma única, e QUAIS resultados vão medir se você acertou.' },
          { type: 'paragraph', text: 'Este bloco te entrega 2 ferramentas conectadas em sequência: o BMC para descrever seu modelo de negócio em 1 página, e os OKRs para transformar a estratégia em metas mensuráveis do trimestre.' },
          { type: 'paragraph', text: 'Atenção redobrada: este bloco usa conceitos densos e termos técnicos. Sempre que aparece um termo novo, há explicação entre parênteses. Se travar em algum conceito, consulte o Dicionário no início deste manual.' },
          { type: 'heading', level: 2, text: 'Parte 2 · Business Model Canvas (BMC)' },
          { type: 'paragraph', text: 'BMC é o esqueleto da empresa em 1 página, útil porque expõe incoerências que ficam escondidas em planos de 80 páginas. Se a Proposta de Valor não conversa com Segmentos, a empresa entrega o que ninguém pediu.' },
          { type: 'paragraph', text: 'Reviste o BMC a cada trimestre, não a cada 3 anos. Os 9 blocos mudam com mercado, regulação e tecnologia, e empresa que opera com BMC desatualizado está executando uma estratégia que já morreu.' },
          { type: 'paragraph', text: '' },
          { type: 'paragraph', text: 'Sabendo que tipo de setor você está jogando (Porter), agora você desenha em 1 página COMO sua empresa cria, entrega e captura valor. O BMC (Business Model Canvas, modelo visual de Alex Osterwalder com 9 blocos que descreve como uma empresa cria, entrega e captura valor) coloca seu modelo de negócio inteiro em 1 página. Empresário que não consegue desenhar o próprio BMC em , não consegue explicar a estratégia da empresa para o time. E equipe que não entende a estratégia, executa errado.' },
          { type: 'paragraph', text: 'Os 9 blocos do BMC' },
          { type: 'table', headers: ['#', 'Bloco', 'Pergunta-chave', 'Exemplo'], rows: [
            ['1', 'Segmentos de Clientes', 'Para quem você cria valor?', 'PMEs do agro com 20-100 funcionários, no Centro-Oeste.'],
            ['2', 'Proposta de Valor', 'Que dor você resolve? Que ganho entrega? Por que escolher você?', 'Reduzimos em 30% o ciclo de fechamento financeiro com IA.'],
            ['3', 'Canais', 'Como você alcança e entrega valor aos clientes?', 'LinkedIn orgânico → indicação → reunião → contrato.'],
            ['4', 'Relacionamento com Clientes', 'Que tipo de relação você estabelece com cada segmento?', 'Reunião quinzenal + acesso direto WhatsApp para C-level.'],
            ['5', 'Fontes de Receita', 'Pelo que cada segmento está disposto a pagar?', 'Mensalidade SaaS R$ 8k + setup R$ 25k.'],
            ['6', 'Recursos-Chave', 'Quais ativos sua proposta de valor exige?', 'Equipe sênior de produto + base de dados proprietária.'],
            ['7', 'Atividades-Chave', 'O que você precisa fazer melhor que ninguém?', 'Treinar modelos de IA + onboarding de cliente em 7 dias.'],
            ['8', 'Parcerias-Chave', 'Quem são seus parceiros e fornecedores estratégicos?', 'Contadores parceiros que indicam (15% rev-share).'],
            ['9', 'Estrutura de Custos', 'Quais são os custos mais relevantes do modelo?', 'Folha (60%) + cloud (15%) + comercial (15%) + operação (10%).'],
          ] },
          { type: 'paragraph', text: 'Princípios para preencher um bom BMC' },
          { type: 'paragraph', text: 'Comece pelos 2 blocos centrais: Segmentos de Clientes e Proposta de Valor. Tudo deriva deles.' },
          { type: 'paragraph', text: 'Cada bloco precisa de 2-5 itens concretos. Mais que isso é confusão; menos é superficial.' },
          { type: 'paragraph', text: 'Se você tem 2 segmentos muito diferentes, considere fazer 2 BMCs separados. Tentar atender 2 públicos no mesmo modelo geralmente atende mal os dois.' },
          { type: 'paragraph', text: 'Proposta de Valor não é slogan. É a frase que combina (a) dor que resolve, (b) ganho que entrega, (c) o que faz de forma única.' },
          { type: 'paragraph', text: 'Custos e Receitas devem fechar. Se a soma dos custos é maior que a receita projetada, o modelo não é viável, não importa quão bonito está o resto do canvas.' },
          { type: 'activity', activity_key: 'd1-b3-bmc' },
          { type: 'heading', level: 2, text: 'Parte 3 · OKR · Objectives and Key Results' },
          { type: 'paragraph', text: 'OKR resolve o problema clássico de \'meta sem foco\' e \'foco sem meta\'. O Objetivo dá direção; os Key Results forçam que a direção seja mensurável em 90 dias, não em \'algum dia\'.' },
          { type: 'paragraph', text: 'A regra dura: máximo 1 Objetivo e 3-5 KRs por trimestre, para a empresa inteira. Mais que isso vira lista de desejos. Menos que isso, vira projeto. OKR é gestão de FOCO, não de tarefa.' },
          { type: 'paragraph', text: '' },
          { type: 'paragraph', text: 'Você sabe onde está jogando (Porter) e desenhou seu modelo de negócio (BMC). Agora transforma essa estratégia em meta com prazo. OKR (Objectives and Key Results, metodologia de gestão de metas criada por Andy Grove na Intel e popularizada pelo Google) sem isso, "estratégia" vira mural. Com OKR, vira ação medida.' },
          { type: 'paragraph', text: 'A anatomia de um OKR' },
          { type: 'table', headers: ['Componente', 'Características'], rows: [
            ['Objetivo (O)', 'Frase qualitativa, ambiciosa e inspiradora. Responde "para onde queremos ir neste trimestre?". Não tem número. Geralmente 1 frase.'],
            ['Key Results (KR)', 'De 3 a 5 métricas concretas, com prazo e número, que medem se o Objetivo foi atingido. Cada KR é binário: ou bateu, ou não bateu. Atingir 70% dos KRs já é considerado bom.'],
          ] },
          { type: 'paragraph', text: 'Exemplo · OKR de uma consultoria financeira' },
          { type: 'paragraph', text: 'Objetivo: Tornar-se a referência regional em consultoria financeira para PMEs do agronegócio do Centro-Oeste. / / KR1: Fechar 8 contratos novos com ticket médio acima de R$ 15k até 30/jun. / KR2: Atingir NPS (Net Promoter Score) ≥ 70 entre clientes ativos no encerramento do trimestre. / KR3: Ser citado em 3 reportagens setoriais (mídia regional ou nacional) até 30/jun. / KR4: Reduzir o ciclo de venda médio de 90 para 60 dias até o final do trimestre.' },
          { type: 'paragraph', text: 'Princípios de OKR (sem isso, vira lista de tarefas)' },
          { type: 'paragraph', text: 'Foco: no máximo 3-5 OKRs por ciclo (trimestre). Mais que isso, sua atenção dilui.' },
          { type: 'paragraph', text: 'Ambição: KRs precisam ser difíceis. Se você bate 100% sempre, está jogando fácil. Atingir 70% é o sinal de saúde.' },
          { type: 'paragraph', text: 'Mensurabilidade: cada KR tem que ter número e prazo. "Melhorar a comunicação" NÃO é KR. "Reduzir tempo de resposta de para até 30/jun" É KR.' },
          { type: 'paragraph', text: 'Alinhamento vertical: OKR da empresa → OKR de cada área → OKR de cada pessoa. Tudo conversa.' },
          { type: 'paragraph', text: 'Check-in semanal: OKR sem revisão semanal vira esquecimento. Bloqueie toda segunda para olhar status.' },
          { type: 'paragraph', text: '' },
        ],
      },
      // ─── Bloco 4 (era Bloco 5) ───────────────────────────────────
      // BRL-352: JTBD (bloco 4) foi removido; Liderança assumiu o nº 4.
      // Renumerado de verdade (id + slug d1-b4-*) pela migração 20260722120000.
      {
        id: 4,
        title: 'Liderança & Matriz de Maturidade',
        description:
          'Quem na empresa vai executar a estratégia e como ler a maturidade de cada pessoa do time.',
        blocks: [
          { type: 'paragraph', text: 'A tese da liderança' },
          { type: 'paragraph', text: 'Empresa que depende de uma pessoa, você, não é empresa. É um trabalho mal pago. Empresário 360° passa do "fazer" para o "fazer fazer", e isso exige saber LER cada pessoa do time e ter um plano de SUCESSÃO para os cargos críticos.' },
          { type: 'paragraph', text: 'Este bloco entrega a Matriz de Maturidade do Time para você ler quem tem no time e definir a gestão certa para cada pessoa.' },
          { type: 'heading', level: 2, text: 'Parte 1 · Matriz de Maturidade do Time' },
          { type: 'paragraph', text: 'Vontade × Habilidade é a matriz que separa quem você forma, promove, reengaja ou desliga. Confundir os quadrantes é o erro mais caro do empresário: você treina quem não quer, demite quem precisava de tempo, e mantém o veterano desengajado por gratidão.' },
          { type: 'paragraph', text: 'Reposicione cada pessoa a cada trimestre, com data. Gente muda de quadrante: quem era \'Estrela\' pode virar \'Problema\' por contexto familiar; quem era \'Promessa\' pode virar \'Estrela\' com 90 dias de mentoria.' },
          { type: 'paragraph', text: '' },
          { type: 'paragraph', text: 'A Matriz de Maturidade do Time (ferramenta BRL que classifica cada membro em 2 eixos: Vontade × Habilidade) gera 4 quadrantes, e cada quadrante exige um tipo de gestão diferente. Tratar todos igual é o erro nº 1 do líder iniciante.' },
          { type: 'paragraph', text: 'Princípio: cada pessoa do time precisa estar mapeada em 1 quadrante. Líder que não consegue classificar a equipe é líder que ainda não conhece a equipe, e está delegando no escuro.' },
          { type: 'paragraph', text: 'O que fazer com cada quadrante · ações de 30 dias' },
          { type: 'paragraph', text: 'Estrela: 1 conversa de carreira por mês. 1 projeto de impacto por trimestre. Aumento ou bônus alinhado a KR. Não negligencie quem está bem, perda de Estrela é perda de receita.' },
          { type: 'paragraph', text: 'Promessa: PDI escrito + 1:1 semanal de . Metas de aprendizagem com prazo. Reuniões de feedback estruturadas a cada 30 dias. Em 6 meses, define se subiu para Estrela ou regrediu.' },
          { type: 'paragraph', text: 'Problema Silencioso: Conversa direta em até 7 dias. "O que está te impedindo de entregar como antes?" Combine ações concretas e prazo de retorno (30-60 dias). Sem retorno = transição.' },
          { type: 'paragraph', text: 'Risco: Conversa franca + plano de transição em 60-90 dias. Documentação de tudo que a pessoa fazia, redistribuição da função, processo de demissão respeitoso.' },
          { type: 'activity', activity_key: 'd1-b4-matriz-maturidade' },
          { type: 'paragraph', text: '' },
        ],
      },
    ],
  },
  // ───────────────────────────────────────────────────────────────────
  // DIA 2 · Marketing e Vendas (Maestro activities embedded)
  // ───────────────────────────────────────────────────────────────────
  marketingVendas,
  // ───────────────────────────────────────────────────────────────────
  // DIA 3 · Finanças, Cultura, Saúde do Empresário e Indicadores
  // ───────────────────────────────────────────────────────────────────
  {
    day: 3,
    title: 'Finanças, Cultura, Saúde do Empresário e Indicadores',
    subtitle: 'Dia 03',
    description:
      'Saúde financeira, política de preço, saúde do dono, cultura, conversa MARCA, dashboard com IA e Plano de 30 Dias.',
    tabLabel: 'Finanças, Cultura & Saúde',
    heroDescription:
      'Último dia. Você sai daqui com plano de execução, não com inspiração.',
    horario: '08h00 – 19h00',
    foco: 'Finanças, Cultura & Plano 30d',
    available: true,
    modules: [
      // Finanças (1) e Precificação (2) voltaram ao /pulso como conteúdo
      // editorial — sem atividades (o hard-delete das definitions do BRL-352
      // não é revertido). Saúde/Cultura/Pessoas voltam a 3/4/5 (migração
      // 20260726120000 renumera id + slug d3-bN-* no banco).
      { id: 1, title: 'Finanças do Empresário', topics: ['DRE + 3 margens', 'No-Show', 'Glosas', 'NIP', 'Erros operacionais', 'MC & Ponto de Equilíbrio', 'Pró-labore vs Lucros', 'Equiparação hospitalar'] },
      { id: 2, title: 'Precificação Estratégica', topics: ['3 lógicas', 'Matriz de Valor', 'Pricing Psychology', 'BCG', 'Estratégia de aumento'] },
      { id: 3, title: 'Saúde do Empresário + Mapa Família-Empresa', topics: ['Síndrome do Empresário', '3 círculos', 'Sucessão', 'Acordo de Saúde'] },
      { id: 4, title: 'Cultura Organizacional', topics: ['4 elementos', '7 rituais', 'Símbolos', 'Comportamentos'] },
      { id: 5, title: 'Pessoas, Conversa + Feedback MARCA', topics: ['5 mitos', 'Método MARCA', '4 tipos de conversa'] },
    ],
    blocos: [
      // ─── Bloco 1 ─────────────────────────────────────────────────
      // Restaurado (conteúdo do commit 1704ed3b^, variante Pulso/saúde) sem os
      // blocos `activity`: o BRL-352 fez hard-delete das definitions d3-b1-*
      // e elas não voltam. Bloco puramente editorial.
      {
        id: 1,
        title: 'Finanças do Empresário',
        description:
          'com Marcia Barrera · DRE + 3 margens, Vazamentos Financeiros (No-Show e Glosas), NIP e erros operacionais, Tributação (Pró-labore vs Lucros, Equiparação Hospitalar).',
        blocks: [
          { type: 'paragraph', text: 'Empresário comum tem 1 leitura: extrato bancário. Empresário 360° lê a saúde econômica (DRE com as 3 margens), caça os vazamentos que drenam o faturamento sem aparecer no extrato (No-Show, Glosas, erros operacionais) e usa a estrutura tributária a favor (pró-labore vs distribuição, equiparação hospitalar).' },
          { type: 'paragraph', text: 'Neste bloco você passa por: DRE simplificada + 3 margens (saúde econômica), Vazamentos Financeiros (No-Show e Glosas), NIP + impacto financeiro de erros operacionais e Tributação no Lucro Presumido.' },
          { type: 'paragraph', text: 'Atenção redobrada: este bloco usa muitas siglas (DRE, EBITDA, CMV, CSV, ANS, NIP, TUSS, ISS, PIS, COFINS, IRPJ, CSLL, INSS, IRPF). Sempre que aparece um termo novo, há explicação entre parênteses. Se travar, consulte o Dicionário.' },
          { type: 'heading', level: 2, text: 'Conceito 01 · DRE · Demonstração do Resultado do Exercício' },
          { type: 'paragraph', text: 'DRE é a foto do lucro do mês, não do caixa, não do patrimônio, do LUCRO. Empresário que confunde caixa com lucro toma decisões erradas: distribui dinheiro que era de estoque ou se assusta com saldo positivo que era de empréstimo.' },
          { type: 'paragraph', text: 'DRE confiável depende de 1 coisa: plano de contas correto. Se você joga tudo em \'despesas gerais\', sua DRE conta uma história enganosa. Reclassificar o plano de contas é o ato técnico que destrava todo o resto da gestão financeira.' },
          { type: 'paragraph', text: 'A DRE (Demonstração do Resultado do Exercício, relatório que mostra a saúde econômica da empresa em um período) responde DUAS perguntas que decidem se a empresa cresce ou afunda: o seu negócio deu lucro este mês? E em qual etapa o lucro foi GERADO ou DESTRUÍDO?' },
          { type: 'paragraph', text: 'DRE simplificada · 11 linhas' },
          { type: 'table', headers: ['Linha da DRE simplificada', 'Sinal', 'O que perguntar'], rows: [
            ['Receita Bruta', '+', 'Vendi quanto?'],
            ['(–) Impostos sobre venda + devoluções + descontos', '–', 'Quanto sobra antes de operar?'],
            ['= Receita Líquida', '=', 'Faturamento real disponível.'],
            ['(–) Custos diretos (CMV / CSV)', '–', 'Quanto custa para entregar?'],
            ['= Lucro Bruto', '=', 'Margem bruta saudável?'],
            ['(–) Despesas operacionais', '–', 'Estrutura cabe?'],
            ['= EBITDA', '=', 'Operação gera caixa?'],
            ['(–) Depreciação e amortização', '–', 'Vida útil dos ativos.'],
            ['(±) Resultado financeiro (juros)', '±', 'Estou pagando muito juro?'],
            ['(–) IR e CSLL', '–', 'Imposto sobre lucro.'],
            ['= LUCRO LÍQUIDO', '=', 'Sobrou de verdade?'],
          ] },
          { type: 'paragraph', text: '3 indicadores de margem que todo dono precisa saber de cabeça' },
          { type: 'paragraph', text: 'Margem Bruta · Lucro Bruto ÷ Receita Líquida. Se está abaixo de 30%, ou o preço está errado ou o custo está alto.' },
          { type: 'paragraph', text: 'Margem EBITDA · EBITDA (Earnings Before Interest, Taxes, Depreciation and Amortization, Lucro antes de Juros, Impostos, Depreciação e Amortização) ÷ Receita Líquida. Saúde da operação. Abaixo de 10% em PME (Pequena e Média Empresa) é zona de alerta.' },
          { type: 'paragraph', text: 'Margem Líquida · Lucro Líquido ÷ Receita Líquida. O que sobra de verdade. Se é menor que 5%, qualquer crise quebra a empresa.' },
          { type: 'paragraph', text: 'CMV (Custo da Mercadoria Vendida) é usado em comércio e indústria; CSV (Custo do Serviço Vendido) é usado em empresas de serviço. Em alguns manuais aparece como CSP (Custo do Serviço Prestado), significa a mesma coisa.' },
          { type: 'heading', level: 2, text: 'Conceito 02 · Vazamentos Financeiros' },
          { type: 'paragraph', text: 'Vazamento financeiro é todo dinheiro que sai (ou deixa de entrar) sem aparecer no extrato como uma decisão consciente. Em clínicas de saúde, os dois maiores são pacientes que agendam e não comparecem (No-Show) e faturamento recusado pelas operadoras (Glosas). Some os dois e o rombo costuma valer mais que a folha de um mês.' },
          { type: 'heading', level: 2, text: 'Conceito 03 · NIP e Impacto de Erros Operacionais' },
          { type: 'paragraph', text: 'Erro operacional na saúde raramente custa só o valor do procedimento. Ele pode disparar uma reclamação na ANS (NIP) e, quando atrasa o cuidado, multiplica o custo assistencial. Um único código TUSS errado é capaz de gerar um estrago muitas vezes maior que o valor do próprio procedimento.' },
          { type: 'heading', level: 2, text: 'Conceito 04 · Margem de Contribuição & Ponto de Equilíbrio' },
          { type: 'paragraph', text: 'Ponto de Equilíbrio é a receita mínima para a empresa não dar prejuízo. Empresário 360° sabe esse número de cabeça, porque toda decisão (descontar, contratar, investir) muda esse número.' },
          { type: 'paragraph', text: 'Margem de Contribuição diz quanto cada venda contribui para pagar o custo fixo. Quando você desconta 10% sem mexer no custo, está jogando fora muito mais que 10% da MC. Esse é o motivo pelo qual desconto sem critério é mortal.' },
          { type: 'paragraph', text: 'Margem de Contribuição (MC, quanto sobra de cada venda DEPOIS de pagar os custos variáveis e ANTES dos custos fixos) é a alavanca mais subutilizada em PMEs. Custos variáveis: matéria-prima, comissão, frete, impostos sobre venda. Custos fixos: aluguel, salários administrativos, software.' },
          { type: 'paragraph', text: 'Fórmulas' },
          { type: 'paragraph', text: 'MC = Receita − Custos Variáveis' },
          { type: 'paragraph', text: 'MC % = MC ÷ Receita' },
          { type: 'paragraph', text: 'Ponto de Equilíbrio = Custos Fixos ÷ MC %' },
          { type: 'paragraph', text: 'Exemplo prático' },
          { type: 'paragraph', text: 'Receita mensal: R$ 100.000' },
          { type: 'paragraph', text: 'Custos variáveis: R$ 40.000' },
          { type: 'paragraph', text: 'MC = R$ 100k − R$ 40k = R$ 60.000 · MC% = 60%' },
          { type: 'paragraph', text: 'Custos fixos: R$ 45.000' },
          { type: 'paragraph', text: 'Ponto de Equilíbrio = R$ 45.000 ÷ 0,60 = R$ 75.000 / mês' },
          { type: 'paragraph', text: 'Tudo que vende ACIMA do Ponto de Equilíbrio vira lucro à taxa da MC% (60% no exemplo). Esta é a alavancagem operacional. É por isso que crescimento marginal de receita acima do PE traz crescimento desproporcional de lucro, e por isso, abaixo do PE, cada real perdido machuca o dobro.' },
          { type: 'heading', level: 2, text: 'Conceito 05 · Tributação' },
          { type: 'paragraph', text: 'A forma como o dono retira dinheiro e o regime tributário escolhido mudam o lucro líquido em dois dígitos percentuais ao ano. Dois pontos decisivos para clínicas: pró-labore vs distribuição de lucros e a equiparação hospitalar no Lucro Presumido.' },
          { type: 'paragraph', text: '' },
        ],
      },
      // ─── Bloco 2 ─────────────────────────────────────────────────
      // Restaurado junto com o Bloco 1, também sem `activity` (definitions
      // d3-b2-* foram hard-deletadas pelo BRL-352). Antes do BRL-352 este
      // bloco carregava `hidden: true`; volta visível.
      {
        id: 2,
        title: 'Precificação Estratégica',
        description:
          '3 lógicas, Matriz de Valor, Pricing Psychology (5 técnicas), Matriz BCG, estratégias de aumento.',
        blocks: [
          { type: 'paragraph', text: 'A pergunta que paga ou destrói uma PME é "quanto cobrar?". A resposta correta não vem de uma fórmula só, vem da combinação de 3 lógicas (custo, concorrência, valor), 5 técnicas de Pricing Psychology, 1 Matriz BCG aplicada ao portfólio, e 3 estratégias de aumento. Empresário 360° usa todas as lentes, não 1.' },
          { type: 'paragraph', text: 'Você passa por 6 ferramentas: 3 lógicas de precificação, Matriz de Valor Percebido, como articular valor, Pricing Psychology (5 técnicas), Matriz BCG aplicada e estratégias de aumento de preço.' },
          { type: 'heading', level: 2, text: 'Ferramenta 1 · As 3 lógicas de precificação' },
          { type: 'paragraph', text: 'Existem 3 lógicas de preço: Custo+, Concorrência e Valor. A maior parte das PMEs brasileiras opera em Custo+, calcula custo, soma margem, manda. Isso ignora o que o cliente está disposto a pagar.' },
          { type: 'paragraph', text: 'Empresas de alta margem combinam as 3: Custo+ como PISO (não vender abaixo), Concorrência como REFERÊNCIA (saber onde você está) e Valor como TETO (até onde você pode cobrar). A migração para Value-Based exige saber articular ROI.' },
          { type: 'paragraph', text: 'Toda decisão de preço passa por 3 lógicas. Quem usa só 1 perde dinheiro. Quem combina as 3 ganha margem.' },
          { type: 'paragraph', text: 'Empresários de alta margem combinam as três: usam custo+ como PISO (não vender abaixo disso), concorrência como REFERÊNCIA (saber onde estou no mercado) e valor como TETO (até onde posso cobrar com este cliente, neste momento, com esta entrega). B2B (Business to Business), ROI (Return on Investment, retorno sobre investimento).' },
          { type: 'heading', level: 2, text: 'Ferramenta 2 · Matriz de Valor Percebido' },
          { type: 'paragraph', text: 'A Matriz cruza valor entregue × preço cobrado em 4 quadrantes. Empresário 360° sabe em qual quadrante está hoje, e qual seria o movimento mais lucrativo nos próximos 12 meses.' },
          { type: 'paragraph', text: 'O quadrante \'Valor Alto + Preço Baixo\' é onde mora a maior alavanca de margem: você já entrega valor, só não cobra por ele. Subir preço aí costuma custar menos cliente do que se imagina, porque o valor já estava lá.' },
          { type: 'paragraph', text: 'Antes de subir preço, cheque onde seu produto cai nesta matriz. Se está no quadrante errado, mais marketing não resolve, e mais venda só amplifica o problema.' },
          { type: 'paragraph', text: 'Coorte (cohort) é um grupo de clientes com características comuns, geralmente mês de aquisição. Testes A/B em coortes novas testam preço sem mexer na base atual e protegem contra churn por aumento mal comunicado.' },
          { type: 'heading', level: 2, text: 'Ferramenta 3 · Como articular valor (e cobrar por ele)' },
          { type: 'paragraph', text: 'Valor que não é articulado não é capturado. Cliente não desconfia do seu preço porque acha caro, desconfia porque não enxerga o porquê do preço.' },
          { type: 'paragraph', text: 'Articulação de valor é a habilidade comercial mais subdesenvolvida no Brasil. Inclui 3 movimentos: explicitar o que está no escopo, quantificar o impacto (ROI, tempo economizado, risco evitado) e comparar com o custo de NÃO contratar.' },
          { type: 'paragraph', text: 'Valor é abstrato, ROI percebido é concreto. As 5 dimensões abaixo são as únicas que importam na hora do cliente decidir pagar mais. Toda proposta comercial deve articular pelo menos 2 delas com NÚMEROS.' },
          { type: 'table', headers: ['Dimensão', 'Pergunta-chave'], rows: [
            ['Tempo', 'Quanto tempo seu produto economiza ou ganha para o cliente?'],
            ['Dinheiro', 'Quanto seu produto economiza ou faz o cliente ganhar?'],
            ['Risco', 'Quanto reduz a probabilidade de algo dar errado?'],
            ['Status', 'Quanto eleva a posição do cliente perante terceiros?'],
            ['Esforço', 'Quanto trabalho mental ou operacional poupa?'],
          ] },
          { type: 'paragraph', text: 'Regra prática: capture entre 10% e 30% do valor que você gera. Se entrega R$ 100k de valor, cobre entre R$ 10k e R$ 30k. Abaixo disso, está dando de graça. Acima, vira fricção de venda.' },
          { type: 'heading', level: 2, text: 'Ferramenta 4 · Pricing Psychology · 5 técnicas validadas' },
          { type: 'paragraph', text: 'Pricing psychology é o estudo de como o cérebro humano percebe preço, independente do valor objetivo. Pequenos ajustes de apresentação podem mudar a taxa de conversão em 20-40% sem mexer no preço real.' },
          { type: 'paragraph', text: 'Use com ética: o objetivo é REDUZIR o atrito de uma compra que faz sentido, não enganar o cliente. Ancoragem, decoy e bundling funcionam porque ajudam o cliente a comparar, não porque escondem informação.' },
          { type: 'paragraph', text: 'Preço não é só matemática. É percepção. Empresas que entendem psicologia de preço cobram mais sem perder cliente. As 5 técnicas mais poderosas:' },
          { type: 'paragraph', text: '1. Preço-âncora' },
          { type: 'paragraph', text: 'Mostre primeiro um preço alto (a "âncora") antes de revelar o preço real. O cérebro do cliente passa a comparar tudo com a âncora. R$ 5.000 parece caro sozinho, mas barato ao lado de uma versão "Enterprise" de R$ 25.000.' },
          { type: 'paragraph', text: '2. Charm Pricing · preços terminados em 7 ou 9' },
          { type: 'paragraph', text: 'R$ 997 é percebido como "9 e poucos", não "1.000". O efeito é real e mensurável: a maior parte dos testes A/B mostra 5-15% de aumento em conversão com finais "9" ou "7". Mas cuidado em mercados premium, lá, número redondo (R$ 5.000) transmite mais confiança que R$ 4.997.' },
          { type: 'paragraph', text: '3. Decoy Effect · o preço-isca' },
          { type: 'paragraph', text: 'Apresente 3 opções, sendo a do meio claramente desproporcional para empurrar a decisão para a opção desejada. Exemplo clássico:' },
          { type: 'table', headers: ['Plano', 'O que inclui', 'Preço'], rows: [
            ['Digital', 'Acesso online', 'R$ 59'],
            ['Impresso (DECOY)', 'Apenas revista física', 'R$ 125'],
            ['Digital + Impresso (ALVO)', 'Online + revista física', 'R$ 125'],
          ] },
          { type: 'paragraph', text: 'Ninguém compra a impressa, mas ela faz o "digital+impressa" parecer barato e ser a escolha massiva.' },
          { type: 'paragraph', text: '4. Bundle vs Unbundle' },
          { type: 'paragraph', text: 'Bundle: agrupa produtos para esconder margens individuais e aumentar ticket médio. Unbundle: separa para parecer mais barato no entry e oferecer upsells. A escolha depende do estágio: cliente novo prefere unbundle, cliente fiel aceita bundle.' },
          { type: 'paragraph', text: '5. Pricing escalonado · Good-Better-Best' },
          { type: 'paragraph', text: 'Sempre ofereça 3 opções. Pesquisa mostra que 60-80% das pessoas escolhem a do meio. Você define o "Best" puxando o teto, o "Good" para não perder o sensível a preço, e o "Better" como sua escolha desejada, desenhada para ser a mais escolhida.' },
          { type: 'heading', level: 2, text: 'Ferramenta 5 · Matriz BCG aplicada ao portfólio' },
          { type: 'paragraph', text: 'BCG classifica seus produtos em Estrela, Vaca Leiteira, Ponto de Interrogação ou Abacaxi, cruzando crescimento × participação. Empresário 360° não trata todos os produtos da mesma forma: cada quadrante exige estratégia diferente.' },
          { type: 'paragraph', text: 'Cuide das Vacas (geram caixa), invista nas Estrelas (próximo motor), decida os Pontos de Interrogação (vira Estrela ou descontinue) e mate os Abacaxis sem sentimentalismo. Empresa que vende de tudo, lucra de nada.' },
          { type: 'paragraph', text: 'Toda empresa tem produtos que estão em fase diferente. Tratar todos igual é erro estratégico. A Matriz BCG (modelo desenvolvido pelo Boston Consulting Group em 1968) classifica em 4 quadrantes baseados em market share (participação de mercado) e crescimento de mercado.' },
          { type: 'paragraph', text: 'Aplicação prática: olhe seus 5 produtos/serviços principais. Em qual quadrante está cada um? Quanto da sua receita vem de Vacas Leiteiras (caixa) e quanto vem de Estrelas (futuro)? Empresa saudável tem mix equilibrado. Empresa que tem 80% da receita em Vaca Leiteira está em risco se o mercado virar.' },
          { type: 'heading', level: 2, text: 'Ferramenta 6 · Estratégias de aumento de preço' },
          { type: 'paragraph', text: 'Aumento de preço NÃO é evento, é processo de comunicação. Aumento sem narrativa quebra confiança; aumento com narrativa fortalece percepção de valor.' },
          { type: 'paragraph', text: 'Duas regras: (1) avise top clientes presencialmente, 30-60 dias antes; (2) ancore o aumento em algo concreto (novo nível de serviço, repasse de custo, reposicionamento). Quem aumenta \'porque sim\' é quem perde cliente, não quem aumenta com justificativa clara.' },
          { type: 'paragraph', text: 'Subir preço é arte. Subir errado quebra confiança e gera churn. Subir certo é a alavanca de margem mais poderosa que existe. 3 estratégias principais:' },
          { type: 'paragraph', text: '1. Aumento gradual' },
          { type: 'paragraph', text: 'Pequenos aumentos anuais (3-5% acima da inflação). Cliente quase não percebe individualmente, mas ao longo de 5 anos representa 20-30% de margem extra. Funciona em SaaS (Software as a Service), serviços recorrentes, contratos de longa duração.' },
          { type: 'paragraph', text: '2. Grandfathering' },
          { type: 'paragraph', text: 'Aumenta preço apenas para novos clientes, mantém os antigos no preço atual. Reduz fricção, gera senso de "privilégio" no antigo, e ainda permite usar o aumento como gatilho de venda ("quem entrar antes do dia X garante o preço atual"). Estratégia clássica de SaaS.' },
          { type: 'paragraph', text: '3. Segmentação por valor' },
          { type: 'paragraph', text: 'Crie 2 ou 3 versões do mesmo produto/serviço com preços diferentes para públicos diferentes. Quem quer mais valor paga mais. Quem quer entrada paga menos. Você não força ninguém, o mercado se auto-segmenta. Ex.: consultoria com 3 níveis (orientação 1x/mês / mentoria semanal / fractional CFO, Chief Financial Officer fracionado).' },
          { type: 'paragraph', text: '' },
        ],
      },
      // ─── Bloco 3 ─────────────────────────────────────────────────
      {
        id: 3,
        title: 'Saúde do Empresário + Mapa Família-Empresa',
        description:
          'Síndrome do Empresário (7 sinais), Mapa 3 círculos, Sucessão, Acordo de Saúde 90 dias.',
        blocks: [
          { type: 'paragraph', text: '"A empresa é tão saudável quanto o seu dono." Não é metáfora. É clínica. Empresário com sono ruim toma decisões piores. Empresário com relação familiar tóxica leva o estresse para a operação. Empresário sem propósito vivido vira carcaça operacional. Os dados do mercado brasileiro são duros: 7 em cada 10 empresários de PMEs apresentam pelo menos 3 sintomas da Síndrome do Empresário (insônia crônica, ansiedade generalizada, hipertensão, ganho de peso, isolamento afetivo).' },
          { type: 'paragraph', text: 'Este bloco entrega 4 ferramentas em sequência: Diagnóstico de Saúde do Empresário, Mapa Família-Empresa, Sucessão e zona de vulnerabilidade, Acordo de Saúde com 3-5 metas.' },
          { type: 'paragraph', text: 'Atenção redobrada: este bloco trata de temas sensíveis (saúde mental, relações familiares, sucessão). A regra do Focus aqui é: se algo te incomoda, é exatamente onde está a alavanca. Use o espaço do evento para perguntar o que você não pergunta nem para si mesmo.' },
          { type: 'heading', level: 2, text: 'Conceito 1 · Síndrome do Empresário · o diagnóstico que ninguém faz' },
          { type: 'paragraph', text: 'A síndrome do empresário é a soma de sintomas físicos, mentais e relacionais que acumulam silenciosamente em quem sustenta o peso de uma empresa sozinho. Insônia, irritabilidade desproporcional, taquicardia em momentos de pressão são sinais, não fraquezas.' },
          { type: 'paragraph', text: 'A maioria dos donos descobre os sintomas tarde, quando já viraram problema clínico. O auto-diagnóstico nos 7 sinais é a forma mais simples de antecipar, e tratar, antes de virar afastamento médico ou divórcio.' },
          { type: 'paragraph', text: 'A "Síndrome do Empresário" não é um diagnóstico clínico oficial, é um padrão clínico observado por médicos que atendem empresários de alta carga. Inclui sintomas físicos e mentais que se reforçam entre si.' },
          { type: 'paragraph', text: 'Os 7 sinais cardinais' },
          { type: 'list', items: ['1 · Insônia crônica · dorme em menos de mas acorda 2-depois pensando na empresa.', '2 · Ansiedade generalizada · pensamentos circulares de catástrofe, sensação de "tudo depende de mim".', '3 · Hipertensão · pressão arterial alta sustentada, geralmente sem sintoma percebido.', '4 · Ganho de peso · 5kg+ em 12 meses, geralmente concentrado no abdômen (gordura visceral).', '5 · Isolamento afetivo · fim de semana com a família "presente fisicamente, ausente mentalmente".', '6 · Queda de libido · consequência hormonal do estresse crônico (cortisol alto suprime testosterona).', '7 · Pensamentos circulares de catástrofe · cenários de falência rodando sem trigger objetivo.'] },
          { type: 'paragraph', text: 'Burnout (esgotamento profissional reconhecido pela OMS, Organização Mundial da Saúde, em 2019 como síndrome ocupacional) é frequentemente o desfecho da Síndrome do Empresário não tratada. Sinais de burnout: exaustão emocional persistente, despersonalização do trabalho, queda perceptível de produtividade.' },
          { type: 'activity', activity_key: 'd3-b3-sindrome' },
          { type: 'heading', level: 2, text: 'Conceito 2 · Mapa Família-Empresa · os 3 círculos' },
          { type: 'paragraph', text: 'O modelo dos 3 círculos (Família, Empresa, Propriedade) ajuda a enxergar onde os papéis se sobrepõem, e onde nascem os conflitos. Pai-chefe que cobra filho-funcionário em casa, esposa-sócia que confunde mesa de almoço com reunião de diretoria.' },
          { type: 'paragraph', text: 'Mapear a zona de interseção mais vulnerável é o primeiro passo para criar regras explícitas. Família empresária saudável combina pacto familiar escrito + governança corporativa formal, não confiança implícita.' },
          { type: 'paragraph', text: 'O Mapa Família-Empresa (diagrama que mapeia as 3 dimensões da vida do empresário e identifica conflitos, desequilíbrios e zonas vulneráveis a colapso) é uma adaptação do clássico Modelo dos 3 Círculos da Harvard Business School para o contexto brasileiro de PME.' },
          { type: 'paragraph', text: 'A premissa: você opera simultaneamente em 3 sistemas, e cada decisão no Sistema A produz consequência nos Sistemas B e C. Ignorar essa interconexão é o que produz o "empresário próspero e divorciado" ou o "empresário rico e doente".' },
          { type: 'paragraph', text: 'Os 3 círculos da vida do empresário' },
          { type: 'table', headers: ['Círculo', 'Inclui', 'Sinal de alerta'], rows: [
            ['1 · EMPRESA', 'Sócios, time, clientes, fornecedores, finanças, operação.', 'Empresa cresce mas você está exausto e o time não toma decisão sem você.'],
            ['2 · FAMÍLIA', 'Cônjuge, filhos, pais, irmãos, sócios familiares.', 'Janta com o celular na mão. Filhos sabem te encontrar mais pelo WhatsApp do que ao vivo.'],
            ['3 · SAÚDE / EU', 'Corpo, mente, propósito vivido, hobbies, amizades fora da empresa.', 'Não lembra a última vez que fez exame de rotina. Não tem hobby que não envolva álcool.'],
          ] },
          { type: 'list', items: ['As 4 zonas de interseção · onde nascem os problemas', 'Empresa ∩ Família · sócio familiar, herdeiro no negócio, cônjuge envolvido na operação. Risco: conflito de papel.', 'Empresa ∩ Saúde · rotina de empresa drenando o corpo e a mente. Risco: colapso físico ou burnout.', 'Família ∩ Saúde · tempo zero para a família corrói o casamento e a relação com filhos. Risco: divórcio, depressão.', 'Centro (os 3 cruzados) · situações que afetam os 3 simultaneamente, geralmente a sucessão familiar. Risco: ruptura sistêmica.'] },
          { type: 'activity', activity_key: 'd3-b3-mapa-familia-empresa' },
          { type: 'heading', level: 2, text: 'Conceito 3 · Sucessão · pensar antes de precisar' },
          { type: 'paragraph', text: 'Sucessão não é só assunto de fim de vida. É sobre como a empresa continua se VOCÊ não estiver presente, por 60 dias, por 1 ano, ou definitivamente. A maioria dos empresários adia esse pensamento até que algo o force.' },
          { type: 'paragraph', text: 'Existem 3 cenários: sucessão familiar, executiva (CEO contratado) e venda. Cada um exige preparação de 18-36 meses. Quem começa o plano só depois do diagnóstico médico já começou tarde demais.' },
          { type: 'paragraph', text: 'Sucessão (processo planejado de transferência da liderança da empresa para outro decisor, pode ser familiar, executivo contratado ou venda do negócio) é o tema mais adiado por empresários de PME no Brasil. Estatística da Sebrae: apenas 30% das empresas familiares chegam à 2ª geração; apenas 12% à 3ª. A causa principal não é mercado, é falta de planejamento sucessório.' },
          { type: 'paragraph', text: '3 cenários de sucessão' },
          { type: 'table', headers: ['Cenário', 'O que envolve', 'Quando começar a pensar'], rows: [
            ['Sucessão familiar', 'Filho, cônjuge ou outro familiar assume.', '10-15 anos antes da transição. Inclui formação, acompanhamento e regras claras de governança.'],
            ['Executivo contratado', 'CEO ou C-Level externo profissional assume operação.', '5-7 anos antes. Inclui cultura compatível, métricas claras, alinhamento de incentivos.'],
            ['Venda do negócio', 'Empresa vendida total ou parcialmente para investidor estratégico ou financeiro.', '3-5 anos antes. Inclui auditoria, organização contábil, indicadores de valuation.'],
          ] },
          { type: 'paragraph', text: 'A pior decisão é NÃO decidir. Empresário que não escolhe um dos 3 cenários acaba em "sucessão por evento", quando algo (saúde, conflito, crise) força a transição sem preparação. O resultado é geralmente: empresa em crise, família em conflito, herdeiros despreparados.' },
          { type: 'activity', activity_key: 'd3-b3-sucessao' },
          { type: 'heading', level: 2, text: 'Conceito 4 · Acordo de Saúde · 3-5 metas para 90 dias' },
          { type: 'paragraph', text: 'Saúde do dono é alavanca de negócio, não tema separado. Empresa não cresce mais que a capacidade física e mental do empresário. Sono, exercício e relacionamento são variáveis de gestão, não \'assunto pessoal\'.' },
          { type: 'paragraph', text: 'O Acordo funciona porque transforma intenção em compromisso mensurável: 3-5 metas, parceiro de accountability, data de check-in. Sem mensuração e sem cobrança externa, saúde vira mais uma boa intenção esquecida em 30 dias.' },
          { type: 'paragraph', text: 'Acordo de Saúde (compromisso por escrito com 3-5 metas de saúde mensuráveis para os próximos 90 dias) é o que faz toda essa conversa virar comportamento. Sem acordo escrito, em 3 semanas você está fazendo exatamente o que fazia antes do Focus.' },
          { type: 'paragraph', text: 'Princípios: poucas metas (3-5), todas mensuráveis (com número), com check-in semanal. NÃO incluir "menos estresse", não é meta. Incluir "andar 5×/semana", é meta. Faça as metas pequenas o suficiente para não quebrar; grandes o suficiente para mover ponteiro.' },
          { type: 'paragraph', text: 'Estrutura do Acordo de Saúde' },
          { type: 'table', headers: ['Categoria', 'Exemplo de meta mensurável', 'Check-in'], rows: [
            ['Sono', 'Dormir + por noite, 5 dias da semana. Cortar telas antes.', 'Diário (registro)'],
            ['Movimento', 'de atividade aeróbica/semana + 2 sessões de força.', 'Semanal'],
            ['Alimentação', 'Cortar açúcar refinado em 80%. Comer 5 porções de vegetais/dia.', 'Diário (registro)'],
            ['Mental', '1 sessão de psicoterapia / coaching por semana. meditação 5×/sem.', 'Semanal'],
            ['Família', '1 jantar/semana sem celular. 1 atividade fim de semana só com filhos.', 'Semanal'],
            ['Exames', 'Check-up cardiológico + dentista nos primeiros 30 dias.', 'Pontual'],
          ] },
          { type: 'activity', activity_key: 'd3-b3-acordo-saude' },
          { type: 'paragraph', text: '' },
        ],
      },
      // ─── Bloco 4 ─────────────────────────────────────────────────
      {
        id: 4,
        title: 'Cultura Organizacional',
        description:
          '4 elementos e 7 rituais que criam cultura todo dia.',
        blocks: [
          { type: 'paragraph', text: 'Frase de Peter Drucker: "cultura come estratégia no café da manhã". Tradução: você pode ter o melhor BMC (Business Model Canvas) do mundo, os melhores OKRs (Objectives and Key Results), o melhor processo comercial, e nada disso funciona se a cultura não suporta a execução. A maioria das transformações empresariais brasileiras quebra na cultura, não na estratégia.' },
          { type: 'paragraph', text: 'Este bloco entrega 3 ferramentas em sequência: Diagnóstico de cultura atual, os 4 elementos da cultura forte e os Rituais que criam cultura todo dia.' },
          { type: 'heading', level: 2, text: 'Conceito 1 · O que é cultura na prática' },
          { type: 'paragraph', text: 'Cultura não é frase no quadro nem cartão de valores no crachá. Cultura é como as coisas são feitas QUANDO O DONO NÃO ESTÁ OLHANDO, o que se discute no almoço, como se trata o cliente difícil às , quem ganha promoção.' },
          { type: 'paragraph', text: 'Toda empresa tem cultura, mesmo as que não declararam uma. A pergunta não é \'tenho cultura?\', mas \'a cultura que tenho é a que eu quero?\'. Diagnóstico antes de plano.' },
          { type: 'paragraph', text: 'Cultura Organizacional (conjunto de valores, comportamentos, símbolos e rituais que definem como uma empresa funciona quando o dono não está olhando) tem uma definição operacional simples: "como as coisas são feitas por aqui".' },
          { type: 'paragraph', text: 'Cultura NÃO é:' },
          { type: 'list', items: ['Frase no quadro recepção', 'Evento de integração anual', 'Camiseta com slogan', '"Aqui somos uma família" (esse é o pior, porque ninguém demite parente)'] },
          { type: 'paragraph', text: 'Cultura É:' },
          { type: 'list', items: ['A primeira reação do time quando algo dá errado', 'Como o vendedor responde uma reclamação no WhatsApp à meia-noite', 'Quem é demitido (e quem NÃO é) por violar valores', 'Que comportamentos são publicamente reconhecidos e celebrados'] },
          { type: 'paragraph', text: 'Teste prático: pergunte para 5 colaboradores aleatórios "quais são os 3 valores da empresa?". Se 4 não souberem, você tem valores parede, não cultura. Cultura forte é quando todos respondem a mesma coisa, sem precisar consultar o site.' },
          { type: 'activity', activity_key: 'd3-b4-diagnostico-cultura' },
          { type: 'heading', level: 2, text: 'Conceito 2 · Os 4 elementos da cultura forte' },
          { type: 'paragraph', text: 'Cultura forte se sustenta em 4 elementos: PROPÓSITO (por que existimos), VALORES (como decidimos), RITUAIS (o que fazemos toda semana) e SÍMBOLOS (o que celebramos e expomos). Faltando qualquer um, a cultura erode.' },
          { type: 'paragraph', text: 'A maioria das empresas tem 1 ou 2 elementos, geralmente Propósito e Valores em frases bonitas, mas zero Ritual e zero Símbolo. O resultado: cultura declarada que ninguém pratica.' },
          { type: 'paragraph', text: 'Cultura forte tem 4 elementos visíveis e reforçados continuamente. Faltando qualquer um, a cultura desbota, e o time volta para o "como cada um acha que deve fazer".' },
          { type: 'table', headers: ['Elemento', 'Definição', 'Como falha'], rows: [
            ['1 · VALORES', 'Princípios não-negociáveis com comportamento esperado e detecção de violação. (Definidos no Bloco 1 do Dia 2.)', 'Vira lista de adjetivos genéricos: "transparência, ética, inovação".'],
            ['2 · RITUAIS', 'Práticas regulares com hora, lugar e formato definidos que reforçam comportamentos esperados.', 'Reuniões viram "perda de tempo". 1:1 não acontece. Retrospectiva inexiste.'],
            ['3 · SÍMBOLOS', 'Elementos visíveis que comunicam a cultura: layout, dress code, jargões, prêmios, slogans.', 'Símbolos contradizem valores: pregar "humildade" mas dono ter sala maior do que quase toda a operação.'],
            ['4 · COMPORTAMENTOS', 'Tradução prática de cada Valor em ações observáveis. O que é PUBLICAMENTE celebrado e o que é PUBLICAMENTE corrigido.', 'Ninguém é demitido por violar valor, mas todos são cobrados por meta. O time aprende: meta importa, valor não.'],
          ] },
          { type: 'paragraph', text: 'Os 4 elementos se reforçam ou se neutralizam. Você pode ter Valores excelentes e Símbolos péssimos, e os Símbolos vencem todo dia.' },
          { type: 'activity', activity_key: 'd3-b4-quatro-elementos' },
          { type: 'heading', level: 2, text: 'Conceito 3 · Rituais · o que cria cultura todo dia' },
          { type: 'paragraph', text: 'Rituais são pequenos atos repetidos que sinalizam o que importa de verdade. Reunião de segunda que sempre começa pelos números diz \'aqui resultado importa\'; almoço de fim de mês com o time diz \'aqui pessoas importam\'.' },
          { type: 'paragraph', text: 'Cultura forte tem 5-7 rituais semanais visíveis. Auditar quais existem hoje (e quais virou-vai-virou) é a forma mais barata de identificar onde a cultura está descolando da declarada.' },
          { type: 'paragraph', text: 'Rituais (práticas regulares com hora, lugar e formato definidos que reforçam comportamentos esperados) são o motor invisível da cultura. Sem rituais, valores ficam no papel. Com rituais, valores viram comportamento.' },
          { type: 'paragraph', text: '7 rituais que toda PME deveria ter' },
          { type: 'table', headers: ['Ritual', 'Frequência', 'Reforça qual comportamento'], rows: [
            ['Reunião de Métricas (Daily / Weekly Sync)', 'Diária ou semanal', 'Foco no dado, transparência sobre o status, responsabilização.'],
            ['1:1 com cada liderado direto', 'Quinzenal', 'Desenvolvimento individual, escuta ativa, antecipação de problemas.'],
            ['Retrospectiva', 'Mensal', 'Aprendizado coletivo, melhoria contínua, segurança psicológica para errar e ajustar.'],
            ['Reconhecimento Público', 'Semanal', 'Reforço dos comportamentos alinhados aos valores. Premiar quem faz certo.'],
            ['Reunião de Resultados (All Hands)', 'Mensal', 'Transparência sobre números, propósito coletivo, alinhamento estratégico.'],
            ['Onboarding estruturado', 'A cada novo colaborador', 'Imersão na cultura desde o dia 1. Sem onboarding, novo entrante traz a cultura da empresa anterior.'],
            ['Avaliação de Performance + Cultura', 'Trimestral ou semestral', 'Performance E aderência aos valores. Quem faz meta violando valor não é promovido.'],
          ] },
          { type: 'activity', activity_key: 'd3-b4-rituais' },
          { type: 'paragraph', text: '' },
        ],
      },
      // ─── Bloco 5 ─────────────────────────────────────────────────
      {
        id: 5,
        title: 'Pessoas, Conversa com Colaborador + Feedback MARCA',
        description:
          '5 mitos do feedback e o Método MARCA em 5 passos.',
        blocks: [
          { type: 'paragraph', text: 'Empresário comum tem 2 modos de feedback: silêncio (que vira ressentimento) ou explosão (que vira demissão). Ambos destroem cultura e afastam talento. Empresário 360° tem ritmo regular de conversas estruturadas, em ambos os sentidos: positivo e corretivo.' },
          { type: 'paragraph', text: 'Este bloco entrega 2 ferramentas em sequência: os Mitos do feedback no Brasil e o Método MARCA passo a passo.' },
          { type: 'heading', level: 2, text: 'Conceito 1 · Os 5 mitos do feedback no Brasil' },
          { type: 'paragraph', text: 'Cultura brasileira tem aversão a feedback direto: confunde franqueza com agressão e silêncio com gentileza. O resultado: gente boa sai sem saber por que; gente fraca fica anos sem ouvir o que precisa ouvir.' },
          { type: 'paragraph', text: 'Os 5 mitos (feedback é sempre crítica, deve ser dado só no formal, exige preparação longa, fere o relacionamento, é responsabilidade só do líder) são as desculpas que mantêm a maioria das equipes brasileiras em modo passivo-agressivo.' },
          { type: 'paragraph', text: 'Antes de aprender o método, é preciso desmontar 5 crenças que travam o feedback nas PMEs (Pequenas e Médias Empresas) brasileiras. Cada mito gera comportamento que afasta o empresário da conversa necessária.' },
          { type: 'table', headers: ['Mito', 'O que produz no empresário', 'Realidade'], rows: [
            ['"Vai parecer que estou pegando no pé."', 'Empresário evita conversa, deixa problema crescer.', 'Não falar é ABANDONO, funcionário interpreta como "ele não se importa".'],
            ['"Não quero ferir ninguém."', 'Empresário fala em rodeios, mensagem se perde.', 'Mensagem vaga é mais cruel que mensagem clara, sustenta a ilusão.'],
            ['"Brasileiro não aceita feedback."', 'Empresário projeta resistência e nunca testa.', 'Brasileiro aceita feedback ESTRUTURADO. Recusa apenas o feedback bagunçado e emocional.'],
            ['"Se eu falar, ele pede demissão."', 'Empresário aceita médio durabilidade.', 'Os MELHORES pedem demissão por FALTA de feedback. Eles querem crescer. Quem fica com ausência é só quem não tem opção.'],
            ['"Vou esperar a avaliação anual."', 'Empresário acumula 11 meses de coisas e detona em 1 reunião.', 'Feedback acumulado vira bomba. Feedback rápido vira desenvolvimento.'],
          ] },
          { type: 'activity', activity_key: 'd3-b5-mito' },
          { type: 'heading', level: 2, text: 'Conceito 2 · Método MARCA · os 5 passos' },
          { type: 'paragraph', text: 'MARCA é o método BRL para conversa difícil: Momento, Assunto, Realidade, Compromisso, Acompanhamento. A sigla virou método porque cada letra resolve um vício clássico do feedback brasileiro.' },
          { type: 'paragraph', text: 'Use MARCA sempre que tiver que conversar sobre algo que vinha adiando. O método baixa a temperatura emocional e sobe o resultado prático, a pessoa sai sabendo o que fazer, e você sai sabendo o que cobrar daqui a 14 dias.' },
          { type: 'paragraph', text: 'O Método MARCA (estrutura de 5 passos para conversa de feedback com colaborador: Motivo, Ação, Resultado, Consequência, Acordo) resolve o principal problema do feedback no Brasil: o empresário NÃO sabe começar, NÃO sabe fechar, e fica em rodeios. Com MARCA, todo feedback tem a mesma estrutura, e isso faz a conversa ser mais curta, mais clara e mais respeitosa.' },
          { type: 'table', headers: ['Letra', 'Significado', 'O que dizer', 'Tempo aproximado'], rows: [
            ['M', 'MOTIVO', '"Te chamei para falar sobre [tópico específico]."', '30 segundos'],
            ['A', 'AÇÃO', '"Eu observei que VOCÊ FEZ [comportamento específico] na situação X."', '1-'],
            ['R', 'RESULTADO', '"E isso PRODUZIU [resultado real e observável]."', '1-'],
            ['C', 'CONSEQUÊNCIA', '"Se isso continuar, A CONSEQUÊNCIA SERÁ [específica]."', '1 minuto'],
            ['A', 'ACORDO', '"O que VOCÊ propõe para mudar isso? E quando vamos retomar essa conversa?"', '5-'],
          ] },
          { type: 'paragraph', text: 'Total da conversa: 10-. Conversa MARCA NÃO é "longa demais", quem alonga é justamente o feedback bagunçado. A estrutura encurta porque cada parte tem objetivo claro.' },
          { type: 'paragraph', text: 'Exemplo aplicado · feedback corretivo' },
          { type: 'paragraph', text: 'M · "João, te chamei para conversar sobre os atrasos nas entregas das propostas." / / A · "Nas últimas 3 semanas, observei que 4 propostas foram enviadas com 1-2 dias de atraso em relação ao SLA combinado com o cliente." / / R · "O resultado é que o cliente Acme já mencionou na reunião que ‘está sentindo que perdemos prioridade’, e o cliente Beta tirou parte do escopo do trimestre." / / C · "Se isso continuar, a consequência é dupla: vamos perder receita recorrente desses clientes E sua avaliação de desempenho do trimestre vai refletir esse padrão." / / A · "Quero te ouvir: o que você propõe para mudar isso? Quando vamos retomar essa conversa para acompanhar?"' },
          { type: 'activity', activity_key: 'd3-b5-marca-pratica' },
          { type: 'paragraph', text: '' },
        ],
      },
    ],
  },
];
