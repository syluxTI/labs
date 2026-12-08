-- =====================================================
-- DIAGNÓSTICO DE PROCESSOS - ATUALIZAÇÃO COMPLETA
-- Estrutura Operacional & Escalabilidade do Negócio
-- 60 perguntas Likert + campos de dados objetivos
-- =====================================================

-- 1. Desativar perguntas antigas do bloco processos
UPDATE public.questions 
SET is_active = false, updated_at = now()
WHERE block_id = (SELECT id FROM public.blocks WHERE slug = 'processos')
  AND is_active = true;

-- 2. Atualizar informações do bloco
UPDATE public.blocks 
SET 
  name = 'Diagnóstico de Processos',
  description = 'Avalia o nível de estrutura operacional do negócio: fluxo de trabalho, dependência de pessoas, falhas, retrabalho e riscos de colapso com o crescimento.',
  updated_at = now()
WHERE slug = 'processos';

-- 3. Inserir novas perguntas

-- =====================================================
-- BLOCO 1: FLUXO & JORNADA
-- =====================================================

INSERT INTO public.questions (block_id, text, description, input_type, order_index, is_required, config) VALUES
((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O caminho do cliente é claro do início ao fim.',
 'Bloco 1: Fluxo & Jornada',
 'likert', 1, true,
 '{"category": "1. Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Todas as áreas conhecem esse caminho.',
 'Bloco 1: Fluxo & Jornada',
 'likert', 2, true,
 '{"category": "1. Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O fluxo entre áreas é bem definido.',
 'Bloco 1: Fluxo & Jornada',
 'likert', 3, true,
 '{"category": "1. Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O cliente não percebe falhas internas.',
 'Bloco 1: Fluxo & Jornada',
 'likert', 4, true,
 '{"category": "1. Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O processo flui sem depender da memória das pessoas.',
 'Bloco 1: Fluxo & Jornada',
 'likert', 5, true,
 '{"category": "1. Fluxo & Jornada", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 1
((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Principais etapas da jornada do cliente',
 'Descreva as principais etapas do início ao fim',
 'journey_stages', 6, false,
 '{"category": "1. Fluxo & Jornada - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Quantas áreas o cliente atravessa até ser atendido plenamente?',
 'Número de áreas/departamentos envolvidos',
 'number', 7, false,
 '{"category": "1. Fluxo & Jornada - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Onde ocorrem mais atrasos ou falhas hoje?',
 'Identifique os pontos críticos',
 'text', 8, false,
 '{"category": "1. Fluxo & Jornada - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 2: PADRONIZAÇÃO
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As atividades principais estão documentadas.',
 'Bloco 2: Padronização',
 'likert', 9, true,
 '{"category": "2. Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe padrão de execução.',
 'Bloco 2: Padronização',
 'likert', 10, true,
 '{"category": "2. Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Um novo colaborador consegue se orientar sozinho.',
 'Bloco 2: Padronização',
 'likert', 11, true,
 '{"category": "2. Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As funções são bem definidas.',
 'Bloco 2: Padronização',
 'likert', 12, true,
 '{"category": "2. Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As pessoas sabem exatamente o que se espera delas.',
 'Bloco 2: Padronização',
 'likert', 13, true,
 '{"category": "2. Padronização", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 3: DEPENDÊNCIA
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O negócio funciona sem depender do dono.',
 'Bloco 3: Dependência',
 'likert', 14, true,
 '{"category": "3. Dependência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O conhecimento está nos processos, não apenas nas pessoas.',
 'Bloco 3: Dependência',
 'likert', 15, true,
 '{"category": "3. Dependência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Nenhuma função é insubstituível.',
 'Bloco 3: Dependência',
 'likert', 16, true,
 '{"category": "3. Dependência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'A saída de alguém não quebra a operação.',
 'Bloco 3: Dependência',
 'likert', 17, true,
 '{"category": "3. Dependência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe plano de substituição para funções críticas.',
 'Bloco 3: Dependência',
 'likert', 18, true,
 '{"category": "3. Dependência", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 4: ROTINA & CONTROLE
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe rotina clara de operação.',
 'Bloco 4: Rotina & Controle',
 'likert', 19, true,
 '{"category": "4. Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As prioridades são visíveis para todos.',
 'Bloco 4: Rotina & Controle',
 'likert', 20, true,
 '{"category": "4. Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Tarefas e prazos são acompanhados.',
 'Bloco 4: Rotina & Controle',
 'likert', 21, true,
 '{"category": "4. Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Problemas são resolvidos rapidamente.',
 'Bloco 4: Rotina & Controle',
 'likert', 22, true,
 '{"category": "4. Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As áreas se alinham regularmente.',
 'Bloco 4: Rotina & Controle',
 'likert', 23, true,
 '{"category": "4. Rotina & Controle", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- =====================================================
-- BLOCO 5: FALHAS & RETRABALHO
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Erros são raros.',
 'Bloco 5: Falhas & Retrabalho',
 'likert', 24, true,
 '{"category": "5. Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Há pouco retrabalho.',
 'Bloco 5: Falhas & Retrabalho',
 'likert', 25, true,
 '{"category": "5. Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O time não vive apagando incêndios.',
 'Bloco 5: Falhas & Retrabalho',
 'likert', 26, true,
 '{"category": "5. Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Falhas não chegam ao cliente.',
 'Bloco 5: Falhas & Retrabalho',
 'likert', 27, true,
 '{"category": "5. Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Problemas têm sua causa tratada, não apenas o efeito.',
 'Bloco 5: Falhas & Retrabalho',
 'likert', 28, true,
 '{"category": "5. Falhas & Retrabalho", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 5
((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Onde ocorre mais retrabalho hoje?',
 'Identifique as áreas ou processos com mais retrabalho',
 'text', 29, false,
 '{"category": "5. Falhas & Retrabalho - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Principais erros recorrentes',
 'Liste os erros que mais se repetem',
 'text', 30, false,
 '{"category": "5. Falhas & Retrabalho - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Quantas horas por semana são gastas corrigindo falhas?',
 'Estimativa de horas dedicadas a correções',
 'number', 31, false,
 '{"category": "5. Falhas & Retrabalho - Dados", "suffix": "horas"}'::jsonb),

-- =====================================================
-- BLOCO 6: TECNOLOGIA & SUPORTE OPERACIONAL
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Cada área possui ferramentas definidas para executar suas atividades.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 32, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe padrão de uso das ferramentas por função.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 33, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As ferramentas seguem o processo, não o contrário.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 34, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As informações são registradas de forma consistente.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 35, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As ferramentas reduzem retrabalho e dependência de pessoas.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 36, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Os sistemas conversam entre si ou possuem integração funcional.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 37, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Há clareza sobre onde cada informação deve ser registrada.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 38, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Controles manuais são exceção, não regra.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 39, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Um novo colaborador aprende rapidamente a usar as ferramentas.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 40, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'A tecnologia sustenta o crescimento sem gerar confusão.',
 'Bloco 6: Tecnologia & Suporte Operacional',
 'likert', 41, true,
 '{"category": "6. Tecnologia & Suporte Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 6
((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Ferramentas principais por área',
 'Informe as ferramentas utilizadas em cada área da empresa',
 'tools_by_area', 42, false,
 '{"category": "6. Tecnologia - Dados", "areas": ["Comercial", "Atendimento", "Operação/Produção", "Financeiro", "Administrativo", "Marketing", "Logística"]}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe algum processo que depende de planilhas manuais?',
 'Processos que ainda dependem de controles manuais',
 'yes_no_explain', 43, false,
 '{"category": "6. Tecnologia - Dados", "yesLabel": "Sim", "noLabel": "Não", "explainPlaceholder": "Qual processo?"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Onde hoje há perda de informação?',
 'Identifique os pontos onde informações se perdem',
 'text', 44, false,
 '{"category": "6. Tecnologia - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 7: TEMPO & PRODUTIVIDADE
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O tempo do time é bem utilizado.',
 'Bloco 7: Tempo & Produtividade',
 'likert', 45, true,
 '{"category": "7. Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As tarefas são simples e claras.',
 'Bloco 7: Tempo & Produtividade',
 'likert', 46, true,
 '{"category": "7. Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O time planeja mais do que reage.',
 'Bloco 7: Tempo & Produtividade',
 'likert', 47, true,
 '{"category": "7. Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Todos sabem o que é prioridade.',
 'Bloco 7: Tempo & Produtividade',
 'likert', 48, true,
 '{"category": "7. Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Há foco no que realmente gera valor.',
 'Bloco 7: Tempo & Produtividade',
 'likert', 49, true,
 '{"category": "7. Tempo & Produtividade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 7
((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Principais atividades que consomem tempo do time',
 'Liste as 3 principais atividades',
 'list', 50, false,
 '{"category": "7. Tempo & Produtividade - Dados", "maxItems": 3, "placeholder": "Atividade"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O que mais atrasa entregas hoje?',
 'Identifique os principais gargalos',
 'text', 51, false,
 '{"category": "7. Tempo & Produtividade - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe prazo padrão por tipo de demanda?',
 'SLAs definidos por tipo de entrega',
 'yes_no', 52, false,
 '{"category": "7. Tempo & Produtividade - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 8: ESTRUTURA OPERACIONAL POR SETOR
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Cada área da empresa possui responsabilidades claramente definidas.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 53, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe delimitação clara entre onde termina uma área e começa outra.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 54, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Cada setor possui seus próprios processos mapeados.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 55, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existem POPs (Procedimentos Operacionais Padrão) por área.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 56, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As entregas entre áreas seguem um padrão definido.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 57, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Não há sobreposição constante de funções entre setores.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 58, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As áreas sabem exatamente o que recebem e o que entregam.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 59, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Os gargalos entre áreas são conhecidos.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 60, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As áreas operam com autonomia, sem depender de improviso.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 61, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O crescimento não desorganiza a estrutura entre setores.',
 'Bloco 8: Estrutura Operacional por Setor',
 'likert', 62, true,
 '{"category": "8. Estrutura Operacional por Setor", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 8 - Mapeamento por área
((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Marque as áreas existentes hoje na empresa',
 'Selecione todas as áreas que existem',
 'multi_choice', 63, false,
 '{"category": "8. Estrutura - Mapeamento", "options": ["Comercial", "Atendimento", "Operação/Produção", "Financeiro", "Administrativo", "Marketing", "Logística", "Outros"]}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Mapeamento por área',
 'Preencha as informações de cada área: nº de pessoas, processo documentado, POP, ferramentas e KPIs',
 'area_mapping', 64, false,
 '{"category": "8. Estrutura - Mapeamento", "areas": ["Comercial", "Atendimento", "Operação/Produção", "Financeiro", "Administrativo", "Marketing", "Logística"], "fields": ["Nº de pessoas", "Processo documentado?", "POP?", "Ferramentas principais", "Indicadores (KPIs)"]}'::jsonb),

-- =====================================================
-- BLOCO 9: ESCALABILIDADE
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O processo aguenta dobrar o volume de clientes.',
 'Bloco 9: Escalabilidade',
 'likert', 65, true,
 '{"category": "9. Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O crescimento gera mais ordem, não mais caos.',
 'Bloco 9: Escalabilidade',
 'likert', 66, true,
 '{"category": "9. Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Sabemos exatamente onde o processo quebraria primeiro.',
 'Bloco 9: Escalabilidade',
 'likert', 67, true,
 '{"category": "9. Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O modelo operacional é escalável.',
 'Bloco 9: Escalabilidade',
 'likert', 68, true,
 '{"category": "9. Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Crescer não significa perder controle.',
 'Bloco 9: Escalabilidade',
 'likert', 69, true,
 '{"category": "9. Escalabilidade", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- Dados objetivos Bloco 9
((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O que quebraria primeiro se o volume dobrasse?',
 'Identifique o ponto mais frágil da operação',
 'text', 70, false,
 '{"category": "9. Escalabilidade - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Quantas pessoas seriam necessárias para dobrar a operação?',
 'Estimativa de headcount adicional',
 'number', 71, false,
 '{"category": "9. Escalabilidade - Dados"}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Onde hoje já existe um gargalo claro?',
 'Identifique os gargalos atuais',
 'text', 72, false,
 '{"category": "9. Escalabilidade - Dados"}'::jsonb),

-- =====================================================
-- BLOCO 10: CONSCIÊNCIA OPERACIONAL
-- =====================================================

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'O time entende o todo, não apenas sua parte.',
 'Bloco 10: Consciência Operacional',
 'likert', 73, true,
 '{"category": "10. Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As áreas se comunicam bem.',
 'Bloco 10: Consciência Operacional',
 'likert', 74, true,
 '{"category": "10. Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'Existe visão de processo dentro da empresa.',
 'Bloco 10: Consciência Operacional',
 'likert', 75, true,
 '{"category": "10. Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'As pessoas sabem qual é o impacto do seu trabalho.',
 'Bloco 10: Consciência Operacional',
 'likert', 76, true,
 '{"category": "10. Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM public.blocks WHERE slug = 'processos'),
 'A empresa depende mais de processos do que de pessoas.',
 'Bloco 10: Consciência Operacional',
 'likert', 77, true,
 '{"category": "10. Consciência Operacional", "labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial / Em parte", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb);