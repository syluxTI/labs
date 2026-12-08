-- Primeiro limpar respostas que referenciam perguntas antigas do bloco processos
DELETE FROM public.diagnostic_answers 
WHERE question_id IN (
  SELECT id FROM public.questions 
  WHERE block_id = 'b0000000-0000-0000-0000-000000000005'
);

-- Agora deletar as perguntas antigas
DELETE FROM public.questions WHERE block_id = 'b0000000-0000-0000-0000-000000000005';

-- INSERIR TODAS AS NOVAS PERGUNTAS DO BLOCO PROCESSOS
-- ==================================================
-- SEÇÃO 1: FLUXO & JORNADA
-- ==================================================

INSERT INTO public.questions (block_id, text, description, input_type, order_index, is_required, weight, config)
VALUES
('b0000000-0000-0000-0000-000000000005', 'O caminho do cliente é claro do início ao fim.', 'Avalie se o fluxo de atendimento ao cliente está bem definido.', 'likert', 1, true, 1.0, '{"section": "Fluxo & Jornada"}'),
('b0000000-0000-0000-0000-000000000005', 'Todas as áreas conhecem esse caminho.', 'Todos os colaboradores sabem como o cliente atravessa a empresa.', 'likert', 2, true, 1.0, '{"section": "Fluxo & Jornada"}'),
('b0000000-0000-0000-0000-000000000005', 'O fluxo entre áreas é bem definido.', 'As passagens de bastão entre departamentos são claras.', 'likert', 3, true, 1.0, '{"section": "Fluxo & Jornada"}'),
('b0000000-0000-0000-0000-000000000005', 'O cliente não percebe falhas internas.', 'Problemas internos não afetam a experiência do cliente.', 'likert', 4, true, 1.0, '{"section": "Fluxo & Jornada"}'),
('b0000000-0000-0000-0000-000000000005', 'O processo flui sem depender da memória das pessoas.', 'A operação funciona mesmo sem determinadas pessoas.', 'likert', 5, true, 1.0, '{"section": "Fluxo & Jornada"}'),
('b0000000-0000-0000-0000-000000000005', 'Quais são as principais etapas da jornada do cliente?', 'Descreva as etapas do primeiro contato até o pós-venda.', 'journey_stages', 6, true, 1.0, '{"section": "Fluxo & Jornada", "maxItems": 10, "defaultStages": ["Primeiro contato", "Qualificação", "Proposta", "Venda", "Entrega", "Pós-venda"]}'),
('b0000000-0000-0000-0000-000000000005', 'Quantas áreas o cliente atravessa até ser atendido plenamente?', 'Número de departamentos envolvidos na jornada.', 'number', 7, true, 1.0, '{"section": "Fluxo & Jornada", "min": 1, "max": 20}'),
('b0000000-0000-0000-0000-000000000005', 'Onde ocorrem mais atrasos ou falhas hoje?', 'Identifique os principais gargalos na jornada.', 'text', 8, true, 1.0, '{"section": "Fluxo & Jornada", "placeholder": "Ex: Na passagem do comercial para operação..."}'),

-- SEÇÃO 2: PADRONIZAÇÃO
('b0000000-0000-0000-0000-000000000005', 'As atividades principais estão documentadas.', 'Existem registros formais dos processos principais.', 'likert', 9, true, 1.0, '{"section": "Padronização"}'),
('b0000000-0000-0000-0000-000000000005', 'Existe padrão de execução.', 'As tarefas são feitas da mesma forma por diferentes pessoas.', 'likert', 10, true, 1.0, '{"section": "Padronização"}'),
('b0000000-0000-0000-0000-000000000005', 'Um novo colaborador consegue se orientar sozinho.', 'O onboarding é suportado por materiais e processos claros.', 'likert', 11, true, 1.0, '{"section": "Padronização"}'),
('b0000000-0000-0000-0000-000000000005', 'As funções são bem definidas.', 'Cada cargo tem responsabilidades claras e conhecidas.', 'likert', 12, true, 1.0, '{"section": "Padronização"}'),
('b0000000-0000-0000-0000-000000000005', 'As pessoas sabem exatamente o que se espera delas.', 'Expectativas de entrega e performance são claras.', 'likert', 13, true, 1.0, '{"section": "Padronização"}'),

-- SEÇÃO 3: DEPENDÊNCIA
('b0000000-0000-0000-0000-000000000005', 'O negócio funciona sem depender do dono.', 'A operação não para quando o sócio está ausente.', 'likert', 14, true, 1.0, '{"section": "Dependência"}'),
('b0000000-0000-0000-0000-000000000005', 'O conhecimento está nos processos, não apenas nas pessoas.', 'O know-how é documentado e acessível.', 'likert', 15, true, 1.0, '{"section": "Dependência"}'),
('b0000000-0000-0000-0000-000000000005', 'Nenhuma função é insubstituível.', 'Qualquer posição pode ser coberta por outros.', 'likert', 16, true, 1.0, '{"section": "Dependência"}'),
('b0000000-0000-0000-0000-000000000005', 'A saída de alguém não quebra a operação.', 'A empresa é resiliente a turnover.', 'likert', 17, true, 1.0, '{"section": "Dependência"}'),
('b0000000-0000-0000-0000-000000000005', 'Existe plano de substituição para funções críticas.', 'Há backup para posições-chave.', 'likert', 18, true, 1.0, '{"section": "Dependência"}'),

-- SEÇÃO 4: ROTINA & CONTROLE
('b0000000-0000-0000-0000-000000000005', 'Existe rotina clara de operação.', 'Há rituais e processos do dia-a-dia definidos.', 'likert', 19, true, 1.0, '{"section": "Rotina & Controle"}'),
('b0000000-0000-0000-0000-000000000005', 'As prioridades são visíveis para todos.', 'Todos sabem o que é mais importante no momento.', 'likert', 20, true, 1.0, '{"section": "Rotina & Controle"}'),
('b0000000-0000-0000-0000-000000000005', 'Tarefas e prazos são acompanhados.', 'Existe monitoramento do andamento das atividades.', 'likert', 21, true, 1.0, '{"section": "Rotina & Controle"}'),
('b0000000-0000-0000-0000-000000000005', 'Problemas são resolvidos rapidamente.', 'Há agilidade na tratativa de issues.', 'likert', 22, true, 1.0, '{"section": "Rotina & Controle"}'),
('b0000000-0000-0000-0000-000000000005', 'As áreas se alinham regularmente.', 'Existem reuniões e comunicação entre departamentos.', 'likert', 23, true, 1.0, '{"section": "Rotina & Controle"}'),

-- SEÇÃO 5: FALHAS & RETRABALHO
('b0000000-0000-0000-0000-000000000005', 'Erros são raros.', 'A operação tem baixa taxa de erro.', 'likert', 24, true, 1.0, '{"section": "Falhas & Retrabalho"}'),
('b0000000-0000-0000-0000-000000000005', 'Há pouco retrabalho.', 'Atividades não precisam ser refeitas constantemente.', 'likert', 25, true, 1.0, '{"section": "Falhas & Retrabalho"}'),
('b0000000-0000-0000-0000-000000000005', 'O time não vive apagando incêndios.', 'O trabalho é mais preventivo que reativo.', 'likert', 26, true, 1.0, '{"section": "Falhas & Retrabalho"}'),
('b0000000-0000-0000-0000-000000000005', 'Falhas não chegam ao cliente.', 'Problemas são resolvidos antes de afetar o cliente.', 'likert', 27, true, 1.0, '{"section": "Falhas & Retrabalho"}'),
('b0000000-0000-0000-0000-000000000005', 'Problemas têm sua causa tratada, não apenas o efeito.', 'Há análise de causa-raiz dos problemas.', 'likert', 28, true, 1.0, '{"section": "Falhas & Retrabalho"}'),
('b0000000-0000-0000-0000-000000000005', 'Onde ocorre mais retrabalho hoje?', 'Identifique a área ou processo com mais refação.', 'text', 29, true, 1.0, '{"section": "Falhas & Retrabalho", "placeholder": "Ex: Na conferência de pedidos..."}'),
('b0000000-0000-0000-0000-000000000005', 'Quais são os principais erros recorrentes?', 'Liste os erros que mais se repetem.', 'list', 30, true, 1.0, '{"section": "Falhas & Retrabalho", "maxItems": 5, "placeholder": "Digite um erro recorrente"}'),
('b0000000-0000-0000-0000-000000000005', 'Quantas horas por semana são gastas corrigindo falhas?', 'Estimativa de tempo perdido com retrabalho.', 'number', 31, true, 1.0, '{"section": "Falhas & Retrabalho", "min": 0, "suffix": "horas/semana"}'),

-- SEÇÃO 6: TECNOLOGIA & SUPORTE
('b0000000-0000-0000-0000-000000000005', 'Cada área possui ferramentas definidas para executar suas atividades.', 'Há sistemas específicos por departamento.', 'likert', 32, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'Existe padrão de uso das ferramentas por função.', 'Os colaboradores sabem qual ferramenta usar para cada tarefa.', 'likert', 33, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'As ferramentas seguem o processo, não o contrário.', 'A tecnologia suporta o fluxo de trabalho desejado.', 'likert', 34, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'As informações são registradas de forma consistente.', 'Dados são preenchidos corretamente nos sistemas.', 'likert', 35, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'As ferramentas reduzem retrabalho e dependência de pessoas.', 'A tecnologia automatiza e padroniza atividades.', 'likert', 36, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'Os sistemas conversam entre si ou possuem integração funcional.', 'Há integração entre as ferramentas usadas.', 'likert', 37, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'Há clareza sobre onde cada informação deve ser registrada.', 'Os colaboradores sabem onde registrar cada dado.', 'likert', 38, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'Controles manuais são exceção, não regra.', 'A maioria dos controles é automatizada.', 'likert', 39, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'Um novo colaborador aprende rapidamente a usar as ferramentas.', 'O treinamento em sistemas é eficiente.', 'likert', 40, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'A tecnologia sustenta o crescimento sem gerar confusão.', 'Os sistemas escalam junto com a empresa.', 'likert', 41, true, 1.0, '{"section": "Tecnologia & Suporte"}'),
('b0000000-0000-0000-0000-000000000005', 'Quais são as ferramentas principais por área?', 'Mapeie as ferramentas usadas em cada departamento.', 'tools_by_area', 42, true, 1.0, '{"section": "Tecnologia & Suporte", "areas": ["Comercial", "Atendimento", "Operação/Produção", "Financeiro", "Administrativo", "Marketing", "Logística"]}'),
('b0000000-0000-0000-0000-000000000005', 'Existe algum processo que depende de planilhas manuais?', 'Identifique processos que deveriam ser automatizados.', 'yes_no_explain', 43, true, 1.0, '{"section": "Tecnologia & Suporte", "placeholder": "Se sim, qual processo?"}'),
('b0000000-0000-0000-0000-000000000005', 'Onde hoje há perda de informação?', 'Identifique pontos onde dados se perdem.', 'text', 44, true, 1.0, '{"section": "Tecnologia & Suporte", "placeholder": "Ex: Entre comercial e operação..."}'),

-- SEÇÃO 7: TEMPO & PRODUTIVIDADE
('b0000000-0000-0000-0000-000000000005', 'O tempo do time é bem utilizado.', 'Há eficiência no uso das horas de trabalho.', 'likert', 45, true, 1.0, '{"section": "Tempo & Produtividade"}'),
('b0000000-0000-0000-0000-000000000005', 'As tarefas são simples e claras.', 'As demandas são objetivas e compreensíveis.', 'likert', 46, true, 1.0, '{"section": "Tempo & Produtividade"}'),
('b0000000-0000-0000-0000-000000000005', 'O time planeja mais do que reage.', 'Há planejamento prévio das atividades.', 'likert', 47, true, 1.0, '{"section": "Tempo & Produtividade"}'),
('b0000000-0000-0000-0000-000000000005', 'Todos sabem o que é prioridade.', 'As prioridades são comunicadas claramente.', 'likert', 48, true, 1.0, '{"section": "Tempo & Produtividade"}'),
('b0000000-0000-0000-0000-000000000005', 'Há foco no que realmente gera valor.', 'O time concentra esforço nas atividades importantes.', 'likert', 49, true, 1.0, '{"section": "Tempo & Produtividade"}'),
('b0000000-0000-0000-0000-000000000005', 'Quais são as principais atividades que consomem tempo do time?', 'Liste as 3 atividades que mais tomam tempo.', 'list', 50, true, 1.0, '{"section": "Tempo & Produtividade", "maxItems": 3, "placeholder": "Digite uma atividade"}'),
('b0000000-0000-0000-0000-000000000005', 'O que mais atrasa entregas hoje?', 'Identifique o principal gargalo de produtividade.', 'text', 51, true, 1.0, '{"section": "Tempo & Produtividade", "placeholder": "Ex: Aprovações demoradas..."}'),
('b0000000-0000-0000-0000-000000000005', 'Existe prazo padrão por tipo de demanda?', 'Há SLAs definidos para diferentes tarefas.', 'yes_no', 52, true, 1.0, '{"section": "Tempo & Produtividade"}'),

-- SEÇÃO 8: ESTRUTURA POR SETOR
('b0000000-0000-0000-0000-000000000005', 'Cada área da empresa possui responsabilidades claramente definidas.', 'Os departamentos têm escopo bem delimitado.', 'likert', 53, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'Existe delimitação clara entre onde termina uma área e começa outra.', 'Não há confusão sobre responsabilidades entre áreas.', 'likert', 54, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'Cada setor possui seus próprios processos mapeados.', 'Os processos de cada área estão documentados.', 'likert', 55, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'Existem POPs (Procedimentos Operacionais Padrão) por área.', 'Há documentação formal de como fazer cada atividade.', 'likert', 56, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'As entregas entre áreas seguem um padrão definido.', 'As passagens de bastão são padronizadas.', 'likert', 57, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'Não há sobreposição constante de funções entre setores.', 'Cada área faz apenas suas responsabilidades.', 'likert', 58, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'As áreas sabem exatamente o que recebem e o que entregam.', 'Inputs e outputs de cada área são claros.', 'likert', 59, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'Os gargalos entre áreas são conhecidos.', 'Pontos de atrito entre departamentos são identificados.', 'likert', 60, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'As áreas operam com autonomia, sem depender de improviso.', 'Os departamentos funcionam de forma independente.', 'likert', 61, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'O crescimento não desorganiza a estrutura entre setores.', 'A empresa escala mantendo a organização.', 'likert', 62, true, 1.0, '{"section": "Estrutura por Setor"}'),
('b0000000-0000-0000-0000-000000000005', 'Quais áreas existem hoje na empresa?', 'Selecione as áreas/departamentos existentes.', 'multiple_choice', 63, true, 1.0, '{"section": "Estrutura por Setor", "options": ["Comercial", "Atendimento", "Operação/Produção", "Financeiro", "Administrativo", "Marketing", "Logística", "RH/Pessoas", "TI/Tecnologia", "Jurídico"]}'),
('b0000000-0000-0000-0000-000000000005', 'Mapeamento detalhado por área', 'Preencha os detalhes de cada área da empresa.', 'area_mapping', 64, true, 1.0, '{"section": "Estrutura por Setor", "areas": ["Comercial", "Atendimento", "Operação/Produção", "Financeiro", "Administrativo", "Marketing", "Logística"]}'),

-- SEÇÃO 9: ESCALABILIDADE
('b0000000-0000-0000-0000-000000000005', 'O processo aguenta dobrar o volume de clientes.', 'A operação é escalável sem grandes mudanças.', 'likert', 65, true, 1.0, '{"section": "Escalabilidade"}'),
('b0000000-0000-0000-0000-000000000005', 'O crescimento gera mais ordem, não mais caos.', 'Mais clientes = mais organização, não confusão.', 'likert', 66, true, 1.0, '{"section": "Escalabilidade"}'),
('b0000000-0000-0000-0000-000000000005', 'Sabemos exatamente onde o processo quebraria primeiro.', 'Os pontos de fragilidade são conhecidos.', 'likert', 67, true, 1.0, '{"section": "Escalabilidade"}'),
('b0000000-0000-0000-0000-000000000005', 'O modelo operacional é escalável.', 'A estrutura suporta crescimento expressivo.', 'likert', 68, true, 1.0, '{"section": "Escalabilidade"}'),
('b0000000-0000-0000-0000-000000000005', 'Crescer não significa perder controle.', 'É possível crescer mantendo a gestão eficiente.', 'likert', 69, true, 1.0, '{"section": "Escalabilidade"}'),
('b0000000-0000-0000-0000-000000000005', 'O que quebraria primeiro se o volume dobrasse?', 'Identifique o ponto mais frágil da operação.', 'text', 70, true, 1.0, '{"section": "Escalabilidade", "placeholder": "Ex: Capacidade de atendimento..."}'),
('b0000000-0000-0000-0000-000000000005', 'Quantas pessoas seriam necessárias para dobrar a operação?', 'Estimativa de contratações para 2x volume.', 'number', 71, true, 1.0, '{"section": "Escalabilidade", "min": 0}'),
('b0000000-0000-0000-0000-000000000005', 'Onde hoje já existe um gargalo claro?', 'Identifique o maior gargalo atual.', 'text', 72, true, 1.0, '{"section": "Escalabilidade", "placeholder": "Ex: Aprovação de orçamentos..."}'),

-- SEÇÃO 10: CONSCIÊNCIA OPERACIONAL
('b0000000-0000-0000-0000-000000000005', 'O time entende o todo, não apenas sua parte.', 'Todos têm visão do processo completo.', 'likert', 73, true, 1.0, '{"section": "Consciência Operacional"}'),
('b0000000-0000-0000-0000-000000000005', 'As áreas se comunicam bem.', 'Há boa comunicação entre departamentos.', 'likert', 74, true, 1.0, '{"section": "Consciência Operacional"}'),
('b0000000-0000-0000-0000-000000000005', 'Existe visão de processo dentro da empresa.', 'A cultura de processos está disseminada.', 'likert', 75, true, 1.0, '{"section": "Consciência Operacional"}'),
('b0000000-0000-0000-0000-000000000005', 'As pessoas sabem qual é o impacto do seu trabalho.', 'Cada colaborador entende sua contribuição.', 'likert', 76, true, 1.0, '{"section": "Consciência Operacional"}'),
('b0000000-0000-0000-0000-000000000005', 'A empresa depende mais de processos do que de pessoas.', 'A operação é sistêmica, não pessoal.', 'likert', 77, true, 1.0, '{"section": "Consciência Operacional"}');