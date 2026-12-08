
-- Primeiro, desativar as perguntas antigas incorretas do Compliance
UPDATE questions 
SET is_active = false 
WHERE block_id = (SELECT id FROM blocks WHERE slug = 'compliance');

-- Inserir as 24 perguntas corretas do Diagnóstico de Compliance 360º
-- Todas são escala Likert (1-5)

-- BLOCO 1: GESTÃO ESTRATÉGICA E "TONE AT THE TOP"
INSERT INTO questions (block_id, text, description, input_type, order_index, weight, is_required, config) VALUES
((SELECT id FROM blocks WHERE slug = 'compliance'),
'A alta direção demonstra compromisso explícito com a ética e investe recursos no Compliance.',
'Gestão Estratégica e Tone at the Top',
'likert', 1, 1.0, true,
'{"category": "gestao_estrategica", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'O Código de Conduta é conhecido por todos e aplicado sem distinção de cargo.',
'Gestão Estratégica e Tone at the Top',
'likert', 2, 1.0, true,
'{"category": "gestao_estrategica", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Existe autonomia real para o responsável pela conformidade reportar desvios aos sócios.',
'Gestão Estratégica e Tone at the Top',
'likert', 3, 1.0, true,
'{"category": "gestao_estrategica", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- BLOCO 2: FINANCEIRO, FISCAL E CONTÁBIL
((SELECT id FROM blocks WHERE slug = 'compliance'),
'Há segregação clara de funções (quem autoriza o pagamento não é quem o executa).',
'Financeiro, Fiscal e Contábil',
'likert', 4, 1.0, true,
'{"category": "financeiro_fiscal", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'A empresa monitora mensalmente as CNDs e obrigações fiscais para evitar multas.',
'Financeiro, Fiscal e Contábil',
'likert', 5, 1.0, true,
'{"category": "financeiro_fiscal", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Existe controle rigoroso sobre a origem de receitas e prevenção à lavagem de dinheiro.',
'Financeiro, Fiscal e Contábil',
'likert', 6, 1.0, true,
'{"category": "financeiro_fiscal", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- BLOCO 3: RECURSOS HUMANOS E DEPARTAMENTO PESSOAL
((SELECT id FROM blocks WHERE slug = 'compliance'),
'Os processos de admissão, demissão e jornada seguem rigorosamente a legislação vigente.',
'Recursos Humanos e Departamento Pessoal',
'likert', 7, 1.0, true,
'{"category": "rh_dp", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Existe um canal de denúncias seguro que garante anonimato e não retaliação.',
'Recursos Humanos e Departamento Pessoal',
'likert', 8, 1.0, true,
'{"category": "rh_dp", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'A empresa possui políticas claras contra assédio e promove a isonomia salarial.',
'Recursos Humanos e Departamento Pessoal',
'likert', 9, 1.0, true,
'{"category": "rh_dp", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- BLOCO 4: COMPRAS E SUPRIMENTOS (DUE DILIGENCE)
((SELECT id FROM blocks WHERE slug = 'compliance'),
'Realizamos checagem de idoneidade (ficha limpa) de fornecedores antes da contratação.',
'Compras e Suprimentos (Due Diligence)',
'likert', 10, 1.0, true,
'{"category": "compras_suprimentos", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Existem barreiras contratuais e práticas contra conflitos de interesse e suborno.',
'Compras e Suprimentos (Due Diligence)',
'likert', 11, 1.0, true,
'{"category": "compras_suprimentos", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'A escolha de fornecedores críticos baseia-se em critérios técnicos e múltiplas cotações.',
'Compras e Suprimentos (Due Diligence)',
'likert', 12, 1.0, true,
'{"category": "compras_suprimentos", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- BLOCO 5: COMERCIAL, VENDAS E MARKETING
((SELECT id FROM blocks WHERE slug = 'compliance'),
'A equipe de vendas é treinada para não utilizar práticas de corrupção ou promessas enganosas.',
'Comercial, Vendas e Marketing',
'likert', 13, 1.0, true,
'{"category": "comercial_vendas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'As campanhas de marketing respeitam o Código de Defesa do Consumidor e a ética concorrencial.',
'Comercial, Vendas e Marketing',
'likert', 14, 1.0, true,
'{"category": "comercial_vendas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Existe monitoramento sobre concessão de brindes e hospitalidade para agentes públicos/privados.',
'Comercial, Vendas e Marketing',
'likert', 15, 1.0, true,
'{"category": "comercial_vendas", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- BLOCO 6: T.I. E PRIVACIDADE DE DADOS (LGPD)
((SELECT id FROM blocks WHERE slug = 'compliance'),
'A empresa mapeou o fluxo de dados pessoais e cumpriu as exigências da LGPD.',
'T.I. e Privacidade de Dados (LGPD)',
'likert', 16, 1.0, true,
'{"category": "ti_lgpd", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Os acessos aos sistemas são individuais, protegidos e revogados no desligamento.',
'T.I. e Privacidade de Dados (LGPD)',
'likert', 17, 1.0, true,
'{"category": "ti_lgpd", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Existe um plano de backup e resposta a incidentes de segurança cibernética testado.',
'T.I. e Privacidade de Dados (LGPD)',
'likert', 18, 1.0, true,
'{"category": "ti_lgpd", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- BLOCO 7: OPERAÇÕES, LOGÍSTICA E ESTOQUE
((SELECT id FROM blocks WHERE slug = 'compliance'),
'Os POPs (Procedimentos Operacionais Padrão) são documentados e seguidos com rigor.',
'Operações, Logística e Estoque',
'likert', 19, 1.0, true,
'{"category": "operacoes_logistica", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'A empresa cumpre 100% das Normas Regulamentadoras (NRs) de segurança do trabalho.',
'Operações, Logística e Estoque',
'likert', 20, 1.0, true,
'{"category": "operacoes_logistica", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'O controle de inventário é preciso, com conferências periódicas para evitar desvios.',
'Operações, Logística e Estoque',
'likert', 21, 1.0, true,
'{"category": "operacoes_logistica", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

-- BLOCO 8: JURÍDICO E ADMINISTRATIVO
((SELECT id FROM blocks WHERE slug = 'compliance'),
'Alvarás, licenças e contratos de facilities (aluguel/manutenção) estão em dia.',
'Jurídico e Administrativo',
'likert', 22, 1.0, true,
'{"category": "juridico_admin", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'Existe uma gestão proativa de processos judiciais com provisões financeiras adequadas.',
'Jurídico e Administrativo',
'likert', 23, 1.0, true,
'{"category": "juridico_admin", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb),

((SELECT id FROM blocks WHERE slug = 'compliance'),
'O descarte de resíduos e a gestão ambiental seguem a legislação setorial específica.',
'Jurídico e Administrativo',
'likert', 24, 1.0, true,
'{"category": "juridico_admin", "likert_labels": {"1": "Discordo totalmente", "2": "Discordo", "3": "Parcial", "4": "Concordo", "5": "Concordo totalmente"}}'::jsonb);

-- Atualizar o nome e descrição do bloco Compliance
UPDATE blocks 
SET 
  name = 'Compliance 360º',
  description = 'Diagnóstico de Maturidade de Compliance em todas as áreas: Governança, Financeiro, RH, Compras, Comercial, T.I./LGPD, Operações e Jurídico.'
WHERE slug = 'compliance';
