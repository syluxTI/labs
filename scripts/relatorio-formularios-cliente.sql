-- ============================================================================
-- RELATÓRIO — tudo o que uma cliente preencheu em formulários no BRL Labs
--
-- SÓ LEITURA. Cria tabelas e funções TEMPORÁRIAS e termina com ROLLBACK:
-- nada é gravado no banco.
--
-- COMO USAR: troque o e-mail na linha marcada com  <<<  e rode o arquivo
-- INTEIRO no SQL Editor de produção. Sai uma linha por resposta:
--   produto | formulario | secao | pergunta | resposta | respondido_em | autoria | empresa | origem
--
-- Cada fonte aparece no resultado mesmo vazia: "(nenhum registro)", ou
-- "(tabela não existe neste banco)", ou "ERRO ..." se algo mudou no schema —
-- uma fonte com erro não derruba as outras.
--
-- COBERTURA
--   Plataforma : cadastro pessoal, cadastro da empresa, contato da empresa
--   Onboarding : formulário pós-contrato (ClickSign) + respostas importadas do Typeform (IRON)
--   Captação   : lead, mini-quiz, checkout (antes de ter conta — casados pelo e-mail)
--   Vanguard   : perfil da empresa, diagnóstico 360 + materiais, planejamento,
--                evidências de KR, NPS, trilhas (respostas, comentários, notas),
--                auditoria de marca, agendamento em evento
--   CORE       : líderes cadastrados, documentos da imersão, termo de alinhamento,
--                checklist de maturidade, checklists de tarefas, evidências do plano,
--                medições de KPI, NPS
--   Academia   : diagnóstico, provas e atividades
--   Maestro / Atlas / Pulso : atividades (última versão + versões apagadas por
--                reset), produtos, cadastro antigo
--   Match      : perfil, produtos, interesses, indicações, convites
--
-- AUTORIA — leia a coluna `autoria`. Várias tabelas são da EMPRESA e não
-- guardam qual membro preencheu (diagnóstico 360, planejamento, evidências,
-- cadastro da empresa). Não atribua essas linhas à cliente sem conferir.
--
-- FICA DE FORA de propósito: o que a IA ou a equipe gerou (relatórios,
-- extrações de entrevista, notas e pontuações de consultor), chats e mensagens.
--
-- RÓTULOS: os textos das perguntas que o banco guarda só como id (onboarding,
-- mini-quiz, auditoria de marca, checklist do CORE, atividades do Atlas/Pulso,
-- materiais, documentos) foram gerados do código-fonte em 2026-09-25.
-- ============================================================================

BEGIN;

SELECT set_config('relatorio.email', lower(trim(
  'cliente@exemplo.com.br'          -- <<< E-MAIL DE LOGIN DA CLIENTE
)), true);

CREATE TEMP TABLE rel (
  ord1          integer,
  ordf          numeric,   -- ordem do formulário dentro da fonte
  ord2          numeric,   -- ordem da pergunta dentro do formulário
  produto       text,
  formulario    text,
  secao         text,
  pergunta      text,
  resposta      text,
  respondido_em timestamptz,
  autoria       text,
  empresa       text,
  origem        text
) ON COMMIT DROP;

CREATE TEMP TABLE rotulos (
  fonte  text,
  chave  text,
  secao  text,
  rotulo text,
  ordem  integer
) ON COMMIT DROP;

-- Rótulos das perguntas guardadas só por id (gerado do código-fonte).
INSERT INTO rotulos (fonte, chave, secao, rotulo, ordem) VALUES
  ('onboarding_iron', 'nome_completo', 'Seus dados', 'Nome completo', 1),
  ('onboarding_iron', 'whatsapp', 'Seus dados', 'WhatsApp', 2),
  ('onboarding_iron', 'email', 'Seus dados', 'E-mail', 3),
  ('onboarding_iron', 'nome_cracha', 'Seus dados', 'Nome para o crachá', 4),
  ('onboarding_iron', 'instagram', 'Seus dados', 'Instagram', 5),
  ('onboarding_iron', 'sexo', 'Seus dados', 'Sexo', 6),
  ('onboarding_iron', 'rg', 'Seus dados', 'RG', 7),
  ('onboarding_iron', 'cpf', 'Seus dados', 'CPF', 8),
  ('onboarding_iron', 'contato_emergencia', 'Seus dados', 'Contato de emergência (nome e telefone)', 9),
  ('onboarding_iron', 'data_nascimento', 'Seus dados', 'Data de nascimento', 10),
  ('onboarding_iron', 'estado_civil', 'Seus dados', 'Estado civil', 11),
  ('onboarding_iron', 'endereco', 'Endereço pessoal', 'Endereço', 12),
  ('onboarding_iron', 'endereco_complemento', 'Endereço pessoal', 'Complemento', 13),
  ('onboarding_iron', 'cidade', 'Endereço pessoal', 'Cidade', 14),
  ('onboarding_iron', 'estado', 'Endereço pessoal', 'Estado', 15),
  ('onboarding_iron', 'cep', 'Endereço pessoal', 'CEP', 16),
  ('onboarding_iron', 'pais', 'Endereço pessoal', 'País', 17),
  ('onboarding_iron', 'nome_conjuge', 'Família', 'Nome do cônjuge', 18),
  ('onboarding_iron', 'idade_conjuge', 'Família', 'Idade do cônjuge', 19),
  ('onboarding_iron', 'data_nascimento_conjuge', 'Família', 'Data de nascimento do cônjuge', 20),
  ('onboarding_iron', 'qtd_filhos', 'Família', 'Quantos filhos você tem?', 21),
  ('onboarding_iron', 'filho1_nome', 'Família', 'Nome do filho(a) 1', 22),
  ('onboarding_iron', 'filho1_nascimento', 'Família', 'Data de nascimento do filho(a) 1', 23),
  ('onboarding_iron', 'filho2_nome', 'Família', 'Nome do filho(a) 2', 24),
  ('onboarding_iron', 'filho2_nascimento', 'Família', 'Data de nascimento do filho(a) 2', 25),
  ('onboarding_iron', 'filho3_nome', 'Família', 'Nome do filho(a) 3', 26),
  ('onboarding_iron', 'filho3_nascimento', 'Família', 'Data de nascimento do filho(a) 3', 27),
  ('onboarding_iron', 'filho4_nome', 'Família', 'Nome do filho(a) 4', 28),
  ('onboarding_iron', 'filho4_nascimento', 'Família', 'Data de nascimento do filho(a) 4', 29),
  ('onboarding_iron', 'hobbies', 'Sobre você', 'Quais são os seus hobbies?', 30),
  ('onboarding_iron', 'foto', 'Sobre você', 'Envie uma foto sua para usarmos em alguns materiais', 31),
  ('onboarding_iron', 'restricao_alimentar', 'Sobre você', 'Possui alguma restrição alimentar?', 32),
  ('onboarding_iron', 'necessidade_especial', 'Sobre você', 'Possui alguma necessidade especial?', 33),
  ('onboarding_iron', 'esportes', 'Sobre você', 'Pratica esportes? Se sim, quais?', 34),
  ('onboarding_iron', 'tamanho_camiseta', 'Sobre você', 'Tamanho de camiseta', 35),
  ('onboarding_iron', 'numero_calcado', 'Sobre você', 'Número de calçado', 36),
  ('onboarding_iron', 'estilo_musical', 'Sobre você', 'Estilo musical preferido', 37),
  ('onboarding_iron', 'nome_empresa', 'Sua empresa', 'Nome da empresa', 38),
  ('onboarding_iron', 'cnpj', 'Sua empresa', 'CNPJ', 39),
  ('onboarding_iron', 'inscricao_estadual', 'Sua empresa', 'Inscrição estadual', 40),
  ('onboarding_iron', 'telefone_empresa', 'Sua empresa', 'Telefone da empresa', 41),
  ('onboarding_iron', 'funcao_empresa', 'Sua empresa', 'Sua função na empresa', 42),
  ('onboarding_iron', 'qtd_colaboradores', 'Sua empresa', 'Quantidade de colaboradores', 43),
  ('onboarding_iron', 'faturamento_ultimo_ano', 'Sua empresa', 'Qual foi o seu faturamento no último ano?', 44),
  ('onboarding_iron', 'expectativa_faturamento', 'Sua empresa', 'Qual é a sua expectativa de faturamento para esse ano?', 45),
  ('onboarding_iron', 'logo', 'Sua empresa', 'Envie a logo da sua empresa', 46),
  ('onboarding_iron', 'resumo_empresa', 'Sua empresa', 'Escreva um breve resumo do que a sua empresa faz', 47),
  ('onboarding_iron', 'empresa_endereco', 'Endereço da empresa', 'Endereço', 48),
  ('onboarding_iron', 'empresa_complemento', 'Endereço da empresa', 'Complemento', 49),
  ('onboarding_iron', 'empresa_cidade', 'Endereço da empresa', 'Cidade', 50),
  ('onboarding_iron', 'empresa_estado', 'Endereço da empresa', 'Estado', 51),
  ('onboarding_iron', 'empresa_cep', 'Endereço da empresa', 'CEP', 52),
  ('onboarding_iron', 'empresa_pais', 'Endereço da empresa', 'País', 53),
  ('onboarding_vanguard', 'nome_completo', 'Seus dados', 'Nome completo', 1),
  ('onboarding_vanguard', 'email', 'Seus dados', 'E-mail', 2),
  ('onboarding_vanguard', 'whatsapp', 'Seus dados', 'Telefone / WhatsApp', 3),
  ('onboarding_vanguard', 'instagram_pessoal', 'Seus dados', 'Instagram pessoal', 4),
  ('onboarding_vanguard', 'foto', 'Seus dados', 'Nos mande alguma foto sua que você goste, para usarmos em nossos materiais', 5),
  ('onboarding_vanguard', 'data_nascimento', 'Seus dados', 'Sua data de nascimento', 6),
  ('onboarding_vanguard', 'endereco_residencial', 'Seus dados', 'Endereço residencial', 7),
  ('onboarding_vanguard', 'hobbies', 'Seus dados', 'Cite 3 hobbies seus', 8),
  ('onboarding_vanguard', 'estado_civil', 'Seus dados', 'Estado civil', 9),
  ('onboarding_vanguard', 'qtd_filhos', 'Seus dados', 'Tem filhos? Se sim, quantos?', 10),
  ('onboarding_vanguard', 'nome_empresa', 'Sua empresa', 'Nome da empresa', 11),
  ('onboarding_vanguard', 'cnpj', 'Sua empresa', 'CNPJ', 12),
  ('onboarding_vanguard', 'instagram_empresa', 'Sua empresa', 'Instagram da empresa', 13),
  ('onboarding_vanguard', 'indicacao', 'Sua empresa', 'Alguém te indicou o Vanguard ou a BRL Educação?', 14),
  ('onboarding_vanguard', 'idade_empresa', 'Sua empresa', 'Quantos anos sua empresa tem?', 15),
  ('onboarding_vanguard', 'qtd_unidades', 'Sua empresa', 'Quantas unidades a empresa possui?', 16),
  ('onboarding_vanguard', 'endereco_matriz', 'Sua empresa', 'Qual o endereço da matriz?', 17),
  ('onboarding_vanguard', 'tem_socios', 'Sua empresa', 'Você tem sócios? Se sim, quantos?', 18),
  ('onboarding_vanguard', 'segmento', 'Sua empresa', 'Qual segmento / ramo da empresa?', 19),
  ('onboarding_vanguard', 'descricao_servicos', 'Sua empresa', 'Faça uma breve descrição sobre seus serviços / produtos', 20),
  ('onboarding_vanguard', 'faturamento_medio_2025', 'Sua empresa', 'Qual a média de faturamento mensal de 2025?', 21),
  ('onboarding_vanguard', 'previsao_faturamento_2026', 'Sua empresa', 'Qual a previsão de faturamento para 2026?', 22),
  ('onboarding_vanguard', 'qtd_colaboradores', 'Sua empresa', 'Quantos colaboradores a empresa possui?', 23),
  ('onboarding_vanguard', 'ticket_medio', 'Sua empresa', 'Qual é o ticket médio da empresa?', 24),
  ('onboarding_vanguard', 'maiores_dores', 'Expectativas', 'Cite as três maiores dores do seu negócio hoje', 25),
  ('onboarding_vanguard', 'expectativas_vanguard', 'Expectativas', 'Como você acha que o Vanguard poderá te ajudar? Quais são suas expectativas com o programa?', 26),
  ('onboarding_vanguard', 'ja_participou_brl', 'Expectativas', 'Já participou de algum outro programa ou evento da BRL Educação?', 27),
  ('onboarding_vanguard', 'complemento', 'Expectativas', 'Deseja complementar alguma informação?', 28),
  ('mini_quiz', 'mq-vend-1', 'Vendas', 'Temos uma meta clara de faturamento para os próximos 12 meses.', 1),
  ('mini_quiz', 'mq-vend-2', 'Vendas', 'Nossa proposta de valor é clara para o cliente.', 2),
  ('mini_quiz', 'mq-vend-3', 'Vendas', 'Temos um funil de vendas definido e documentado.', 3),
  ('mini_quiz', 'mq-vend-4', 'Vendas', 'Sabemos exatamente de onde vêm nossos leads.', 4),
  ('mini_quiz', 'mq-vend-5', 'Vendas', 'Cada vendedor possui meta clara.', 5),
  ('mini_quiz', 'mq-vend-6', 'Vendas', 'O CRM é usado estrategicamente.', 6),
  ('mini_quiz', 'mq-vend-7', 'Vendas', 'Sabemos por que perdemos vendas.', 7),
  ('mini_quiz', 'mq-vend-8', 'Vendas', 'O pós-venda é estruturado.', 8),
  ('mini_quiz', 'mq-vend-9', 'Vendas', 'Sabemos nossas alavancas de crescimento.', 9),
  ('mini_quiz', 'mq-vend-10', 'Vendas', 'As funções dentro do comercial são claras e bem definidas.', 10),
  ('mini_quiz', 'mq-pess-1', 'Gestão de Pessoas', 'A empresa possui uma estratégia de gestão de pessoas alinhada à estratégia do negócio.', 11),
  ('mini_quiz', 'mq-pess-2', 'Gestão de Pessoas', 'Propósito, missão, visão e valores estão claros e são praticados no dia a dia.', 12),
  ('mini_quiz', 'mq-pess-3', 'Gestão de Pessoas', 'A liderança está preparada para gerir pessoas.', 13),
  ('mini_quiz', 'mq-pess-4', 'Gestão de Pessoas', 'O processo seletivo é estruturado e padronizado.', 14),
  ('mini_quiz', 'mq-pess-5', 'Gestão de Pessoas', 'A empresa possui processo de onboarding estruturado.', 15),
  ('mini_quiz', 'mq-pess-6', 'Gestão de Pessoas', 'O desempenho é avaliado periodicamente.', 16),
  ('mini_quiz', 'mq-pess-7', 'Gestão de Pessoas', 'Existem programas de capacitação contínua.', 17),
  ('mini_quiz', 'mq-pess-8', 'Gestão de Pessoas', 'Os salários estão alinhados ao mercado.', 18),
  ('mini_quiz', 'mq-pess-9', 'Gestão de Pessoas', 'A empresa consegue reter talentos-chave.', 19),
  ('mini_quiz', 'mq-pess-10', 'Gestão de Pessoas', 'A gestão de pessoas está preparada para o crescimento da empresa.', 20),
  ('mini_quiz', 'mq-proc-1', 'Processos', 'O caminho do cliente é claro do início ao fim.', 21),
  ('mini_quiz', 'mq-proc-2', 'Processos', 'As atividades principais estão documentadas.', 22),
  ('mini_quiz', 'mq-proc-3', 'Processos', 'O negócio funciona sem depender do dono.', 23),
  ('mini_quiz', 'mq-proc-4', 'Processos', 'Tarefas e prazos são acompanhados.', 24),
  ('mini_quiz', 'mq-proc-5', 'Processos', 'Há pouco retrabalho.', 25),
  ('mini_quiz', 'mq-proc-6', 'Processos', 'Cada área possui ferramentas definidas para executar suas atividades.', 26),
  ('mini_quiz', 'mq-proc-7', 'Processos', 'O tempo do time é bem utilizado.', 27),
  ('mini_quiz', 'mq-proc-8', 'Processos', 'Cada área da empresa possui responsabilidades claramente definidas.', 28),
  ('mini_quiz', 'mq-proc-9', 'Processos', 'O processo aguenta dobrar o volume de clientes.', 29),
  ('mini_quiz', 'mq-proc-10', 'Processos', 'A empresa depende mais de processos do que de pessoas.', 30),
  ('mini_quiz', 'mq-fin-1', 'Financeiro', 'Os relatórios financeiros são analisados com frequência adequada.', 31),
  ('mini_quiz', 'mq-fin-2', 'Financeiro', 'O faturamento da empresa é previsível e recorrente.', 32),
  ('mini_quiz', 'mq-fin-3', 'Financeiro', 'A empresa conhece claramente seus custos fixos e variáveis.', 33),
  ('mini_quiz', 'mq-fin-4', 'Financeiro', 'A empresa mantém equilíbrio entre entradas e saídas de caixa ao longo do mês.', 34),
  ('mini_quiz', 'mq-fin-5', 'Financeiro', 'O nível de endividamento da empresa é saudável.', 35),
  ('mini_quiz', 'mq-fin-6', 'Financeiro', 'A empresa conhece claramente sua margem de lucro.', 36),
  ('mini_quiz', 'mq-fin-7', 'Financeiro', 'A empresa possui planejamento financeiro ou orçamento anual.', 37),
  ('mini_quiz', 'mq-fin-8', 'Financeiro', 'Os principais riscos financeiros da empresa são conhecidos e monitorados.', 38),
  ('mini_quiz', 'mq-fin-9', 'Financeiro', 'Existe uma pessoa claramente responsável pelas decisões financeiras do dia a dia.', 39),
  ('mini_quiz', 'mq-fin-10', 'Financeiro', 'Existe uma reserva financeira para emergências.', 40),
  ('mini_quiz', 'mq-mkt-1', 'Marketing', 'Existe um objetivo claro de marketing alinhado ao crescimento do negócio.', 41),
  ('mini_quiz', 'mq-mkt-2', 'Marketing', 'Nossa proposta de valor é clara e diferenciada.', 42),
  ('mini_quiz', 'mq-mkt-3', 'Marketing', 'Não dependemos de um único canal de aquisição.', 43),
  ('mini_quiz', 'mq-mkt-4', 'Marketing', 'O marketing gera leads de forma consistente.', 44),
  ('mini_quiz', 'mq-mkt-5', 'Marketing', 'O conteúdo reforça posicionamento e autoridade.', 45),
  ('mini_quiz', 'mq-mkt-6', 'Marketing', 'O marketing é acompanhado por dados.', 46),
  ('mini_quiz', 'mq-mkt-7', 'Marketing', 'Marketing e vendas possuem metas conectadas.', 47),
  ('mini_quiz', 'mq-mkt-8', 'Marketing', 'Existe um time de marketing definido.', 48),
  ('mini_quiz', 'mq-mkt-9', 'Marketing', 'O marketing é escalável.', 49),
  ('mini_quiz', 'mq-mkt-10', 'Marketing', 'Temos visão clara do marketing que precisamos construir.', 50),
  ('brand_audit', 'd1-c1-i1', 'Estratégia Base › Propósito', 'Existe declaração de propósito documentada', 1),
  ('brand_audit', 'd1-c1-i2', 'Estratégia Base › Propósito', 'O propósito é específico e ligado à transformação do cliente', 2),
  ('brand_audit', 'd1-c1-i3', 'Estratégia Base › Propósito', 'Time consegue explicar o propósito de forma consistente', 3),
  ('brand_audit', 'd1-c1-i4', 'Estratégia Base › Propósito', 'O propósito aparece nas decisões/ofertas (evidências)', 4),
  ('brand_audit', 'd1-c1-i5', 'Estratégia Base › Propósito', 'O público responde/entende o propósito (feedback/engajamento)', 5),
  ('brand_audit', 'd1-c2-i1', 'Estratégia Base › Missão & Visão', 'Missão define claramente o que fazemos hoje', 6),
  ('brand_audit', 'd1-c2-i2', 'Estratégia Base › Missão & Visão', 'Visão define futuro e horizonte (5–10 anos)', 7),
  ('brand_audit', 'd1-c2-i3', 'Estratégia Base › Missão & Visão', 'Missão/visão são compatíveis com modelo de negócio e capacidades', 8),
  ('brand_audit', 'd1-c2-i4', 'Estratégia Base › Missão & Visão', 'São usadas em planejamento e priorização (evidência)', 9),
  ('brand_audit', 'd1-c2-i5', 'Estratégia Base › Missão & Visão', 'São comunicadas internamente e/ou externamente', 10),
  ('brand_audit', 'd1-c3-i1', 'Estratégia Base › Valores', 'Valores (3–5) estão documentados', 11),
  ('brand_audit', 'd1-c3-i2', 'Estratégia Base › Valores', 'Cada valor tem definição comportamental (o que significa na prática)', 12),
  ('brand_audit', 'd1-c3-i3', 'Estratégia Base › Valores', 'Valores influenciam contratação/avaliação/decisão (processos)', 13),
  ('brand_audit', 'd1-c3-i4', 'Estratégia Base › Valores', 'Valores aparecem na comunicação e na experiência do cliente', 14),
  ('brand_audit', 'd1-c3-i5', 'Estratégia Base › Valores', 'Não há contradição entre valores declarados e comportamento observado', 15),
  ('brand_audit', 'd1-c4-i1', 'Estratégia Base › Público-alvo & Segmentação', 'ICP/personas definidos (demográfico + psicográfico)', 16),
  ('brand_audit', 'd1-c4-i2', 'Estratégia Base › Público-alvo & Segmentação', 'Dores, desejos e JTBD estão mapeados', 17),
  ('brand_audit', 'd1-c4-i3', 'Estratégia Base › Público-alvo & Segmentação', 'Segmentos priorizados (primário/secundário) com proposta por segmento', 18),
  ('brand_audit', 'd1-c4-i4', 'Estratégia Base › Público-alvo & Segmentação', 'Insights baseados em pesquisa/dados (não só achismo)', 19),
  ('brand_audit', 'd1-c4-i5', 'Estratégia Base › Público-alvo & Segmentação', 'Oferta e mensagem adaptam por segmento sem perder consistência', 20),
  ('brand_audit', 'd1-c5-i1', 'Estratégia Base › Posicionamento', 'Existe declaração de posicionamento (público + categoria + benefício + RTB)', 21),
  ('brand_audit', 'd1-c5-i2', 'Estratégia Base › Posicionamento', 'Frame competitivo definido (alternativas reais do cliente)', 22),
  ('brand_audit', 'd1-c5-i3', 'Estratégia Base › Posicionamento', 'Diferenciação clara e defensável', 23),
  ('brand_audit', 'd1-c5-i4', 'Estratégia Base › Posicionamento', 'Posicionamento aparece consistentemente em marketing e vendas', 24),
  ('brand_audit', 'd1-c5-i5', 'Estratégia Base › Posicionamento', 'Há validação (entrevistas, win/loss, resposta do mercado)', 25),
  ('brand_audit', 'd1-c6-i1', 'Estratégia Base › Diferenciais & Proposta de Valor', 'Proposta de valor é clara (para quem, o quê, resultado)', 26),
  ('brand_audit', 'd1-c6-i2', 'Estratégia Base › Diferenciais & Proposta de Valor', 'Diferenciais (top 1–3) são específicos e priorizados', 27),
  ('brand_audit', 'd1-c6-i3', 'Estratégia Base › Diferenciais & Proposta de Valor', 'Existem provas/RTBs (cases, dados, credenciais)', 28),
  ('brand_audit', 'd1-c6-i4', 'Estratégia Base › Diferenciais & Proposta de Valor', 'A promessa é entregável de forma consistente (produto/operação)', 29),
  ('brand_audit', 'd1-c6-i5', 'Estratégia Base › Diferenciais & Proposta de Valor', 'Clientes reconhecem/repetem os diferenciais (reviews/feedback)', 30),
  ('brand_audit', 'd2-c1-i1', 'História da Marca › História da Marca', 'Existe narrativa estruturada (origem/porquê/transformação)', 31),
  ('brand_audit', 'd2-c1-i2', 'História da Marca › História da Marca', 'A história tem tensão e transformação (não só cronologia)', 32),
  ('brand_audit', 'd2-c1-i3', 'História da Marca › História da Marca', 'Consistência entre canais (site, pitch, social)', 33),
  ('brand_audit', 'd2-c1-i4', 'História da Marca › História da Marca', 'A história reforça posicionamento e valores', 34),
  ('brand_audit', 'd2-c1-i5', 'História da Marca › História da Marca', 'Gera conexão emocional/meaning (sinais qualitativos)', 35),
  ('brand_audit', 'd2-c2-i1', 'História da Marca › Pilares de Mensagem', 'Pilares (3–5) definidos e documentados', 36),
  ('brand_audit', 'd2-c2-i2', 'História da Marca › Pilares de Mensagem', 'Cada pilar possui mensagem + prova/RTB', 37),
  ('brand_audit', 'd2-c2-i3', 'História da Marca › Pilares de Mensagem', 'Cobrem benefícios funcionais e emocionais', 38),
  ('brand_audit', 'd2-c2-i4', 'História da Marca › Pilares de Mensagem', 'São usados no planejamento de conteúdo/campanhas (evidência)', 39),
  ('brand_audit', 'd2-c2-i5', 'História da Marca › Pilares de Mensagem', 'Adaptam por segmento sem perder o núcleo', 40),
  ('brand_audit', 'd2-c3-i1', 'História da Marca › Personalidade & Arquétipo', 'Arquétipo/traços de personalidade definidos', 41),
  ('brand_audit', 'd2-c3-i2', 'História da Marca › Personalidade & Arquétipo', 'Traços traduzidos em comportamento e estilo de comunicação', 42),
  ('brand_audit', 'd2-c3-i3', 'História da Marca › Personalidade & Arquétipo', 'Consistência da personalidade nos touchpoints', 43),
  ('brand_audit', 'd2-c3-i4', 'História da Marca › Personalidade & Arquétipo', 'A personalidade diferencia vs concorrentes', 44),
  ('brand_audit', 'd2-c3-i5', 'História da Marca › Personalidade & Arquétipo', 'Equipe usa a personalidade como filtro decisório', 45),
  ('brand_audit', 'd2-c4-i1', 'História da Marca › Slogan/Tagline & Elevator Pitch', 'Existe slogan/tagline alinhado ao posicionamento', 46),
  ('brand_audit', 'd2-c4-i2', 'História da Marca › Slogan/Tagline & Elevator Pitch', 'Existe elevator pitch (30s) claro e simples', 47),
  ('brand_audit', 'd2-c4-i3', 'História da Marca › Slogan/Tagline & Elevator Pitch', 'É memorável e não genérico', 48),
  ('brand_audit', 'd2-c4-i4', 'História da Marca › Slogan/Tagline & Elevator Pitch', 'É usado nos principais contextos (bio, deck, anúncios)', 49),
  ('brand_audit', 'd2-c4-i5', 'História da Marca › Slogan/Tagline & Elevator Pitch', 'Ajuda compreensão/conversão (sinais qualitativos/quant)', 50),
  ('brand_audit', 'd3-c1-i1', 'Identidade Verbal › Tom de Voz', 'Tom definido (3 adjetivos + eixos) e documentado', 51),
  ('brand_audit', 'd3-c1-i2', 'Identidade Verbal › Tom de Voz', 'Há exemplos práticos (do/undo) de escrita', 52),
  ('brand_audit', 'd3-c1-i3', 'Identidade Verbal › Tom de Voz', 'Regras de adaptação por contexto (suporte x marketing)', 53),
  ('brand_audit', 'd3-c1-i4', 'Identidade Verbal › Tom de Voz', 'Aplicação consistente nos canais (auditoria)', 54),
  ('brand_audit', 'd3-c1-i5', 'Identidade Verbal › Tom de Voz', 'Reforça personalidade e posicionamento', 55),
  ('brand_audit', 'd3-c2-i1', 'Identidade Verbal › Regras de Linguagem (Do''s & Don''ts)', 'Vocabulário (usar/evitar) documentado', 56),
  ('brand_audit', 'd3-c2-i2', 'Identidade Verbal › Regras de Linguagem (Do''s & Don''ts)', 'Regras de estilo (formalidade, pontuação, inclusivo etc.)', 57),
  ('brand_audit', 'd3-c2-i3', 'Identidade Verbal › Regras de Linguagem (Do''s & Don''ts)', 'Terminologia alinhada ao produto e ao público', 58),
  ('brand_audit', 'd3-c2-i4', 'Identidade Verbal › Regras de Linguagem (Do''s & Don''ts)', 'Consistência terminológica entre canais e times', 59),
  ('brand_audit', 'd3-c2-i5', 'Identidade Verbal › Regras de Linguagem (Do''s & Don''ts)', 'Copy é clara, objetiva e fácil de ler', 60),
  ('brand_audit', 'd3-c3-i1', 'Identidade Verbal › Sistema de Naming', 'Princípios de naming definidos (descritivo/evocativo etc.)', 61),
  ('brand_audit', 'd3-c3-i2', 'Identidade Verbal › Sistema de Naming', 'Arquitetura de nomes para produtos/serviços/features definida', 62),
  ('brand_audit', 'd3-c3-i3', 'Identidade Verbal › Sistema de Naming', 'Processo escalável (checagem, consistência, governança)', 63),
  ('brand_audit', 'd3-c3-i4', 'Identidade Verbal › Sistema de Naming', 'Nomes suportam posicionamento e diferenciação', 64),
  ('brand_audit', 'd3-c3-i5', 'Identidade Verbal › Sistema de Naming', 'Stakeholders seguem o processo (baixa entropia)', 65),
  ('brand_audit', 'd3-c4-i1', 'Identidade Verbal › Consistência Omnichannel (Copy)', 'Mensagens-chave consistentes em site, social, anúncios e decks', 66),
  ('brand_audit', 'd3-c4-i2', 'Identidade Verbal › Consistência Omnichannel (Copy)', 'Voz e termos consistentes entre áreas (marketing, vendas, suporte)', 67),
  ('brand_audit', 'd3-c4-i3', 'Identidade Verbal › Consistência Omnichannel (Copy)', 'Fluxo coerente (anúncio → landing → onboarding)', 68),
  ('brand_audit', 'd3-c4-i4', 'Identidade Verbal › Consistência Omnichannel (Copy)', 'Baixa confusão do cliente (perguntas recorrentes, mal-entendidos)', 69),
  ('brand_audit', 'd3-c4-i5', 'Identidade Verbal › Consistência Omnichannel (Copy)', 'Há revisão periódica de conteúdo para manter consistência', 70),
  ('brand_audit', 'd4-c1-i1', 'Experiência › Princípios de Experiência', '3 princípios definidos (como deve ''parecer'' a experiência)', 71),
  ('brand_audit', 'd4-c1-i2', 'Experiência › Princípios de Experiência', 'São acionáveis (comportamentais)', 72),
  ('brand_audit', 'd4-c1-i3', 'Experiência › Princípios de Experiência', 'Influenciam desenho de jornada e touchpoints', 73),
  ('brand_audit', 'd4-c1-i4', 'Experiência › Princípios de Experiência', 'Existem treinamentos/rituais para aplicar princípios', 74),
  ('brand_audit', 'd4-c1-i5', 'Experiência › Princípios de Experiência', 'Há métricas de CX (CSAT/NPS) conectadas aos princípios', 75),
  ('brand_audit', 'd4-c2-i1', 'Experiência › Jornada & Touchpoints', 'Mapa de touchpoints existe (pré/durante/pós)', 76),
  ('brand_audit', 'd4-c2-i2', 'Experiência › Jornada & Touchpoints', 'Consistência de experiência entre touchpoints', 77),
  ('brand_audit', 'd4-c2-i3', 'Experiência › Jornada & Touchpoints', 'Fricções principais mapeadas e tratadas', 78),
  ('brand_audit', 'd4-c2-i4', 'Experiência › Jornada & Touchpoints', 'Momentos de marca/rituais projetados (brand moments)', 79),
  ('brand_audit', 'd4-c2-i5', 'Experiência › Jornada & Touchpoints', 'Existe loop de feedback e melhoria contínua', 80),
  ('brand_audit', 'd4-c3-i1', 'Experiência › Comportamentos de Serviço', 'Padrões de serviço definidos (tempo, resolução, tom)', 81),
  ('brand_audit', 'd4-c3-i2', 'Experiência › Comportamentos de Serviço', 'Templates/scripts de suporte alinhados à voz da marca', 82),
  ('brand_audit', 'd4-c3-i3', 'Experiência › Comportamentos de Serviço', 'Time tem autonomia para cumprir a promessa', 83),
  ('brand_audit', 'd4-c3-i4', 'Experiência › Comportamentos de Serviço', 'Feedback do cliente é coletado e acionado', 84),
  ('brand_audit', 'd4-c3-i5', 'Experiência › Comportamentos de Serviço', 'Serviço vira diferencial (sinais: reviews, retenção)', 85),
  ('brand_audit', 'd4-c4-i1', 'Experiência › Cultura Interna & Rituais', 'Narrativa cultural alinhada a propósito e valores', 86),
  ('brand_audit', 'd4-c4-i2', 'Experiência › Cultura Interna & Rituais', 'Rituais internos reforçam identidade (reconhecimento, reuniões etc.)', 87),
  ('brand_audit', 'd4-c4-i3', 'Experiência › Cultura Interna & Rituais', 'Onboarding treina a marca (voz, valores, promessas)', 88),
  ('brand_audit', 'd4-c4-i4', 'Experiência › Cultura Interna & Rituais', 'Liderança modela os comportamentos', 89),
  ('brand_audit', 'd4-c4-i5', 'Experiência › Cultura Interna & Rituais', 'Alinhamento interno alto (sinais: pesquisa, turnover)', 90),
  ('brand_audit', 'd5-c1-i1', 'Identidade Visual › Sistema Visual (Logo/Cor/Tipografia)', 'Elementos visuais coerentes e documentados', 91),
  ('brand_audit', 'd5-c1-i2', 'Identidade Visual › Sistema Visual (Logo/Cor/Tipografia)', 'Funciona em múltiplos formatos (logo family, escalabilidade)', 92),
  ('brand_audit', 'd5-c1-i3', 'Identidade Visual › Sistema Visual (Logo/Cor/Tipografia)', 'Paleta coerente com emoções e com contraste adequado', 93),
  ('brand_audit', 'd5-c1-i4', 'Identidade Visual › Sistema Visual (Logo/Cor/Tipografia)', 'Tipografia consistente e alinhada ao tom', 94),
  ('brand_audit', 'd5-c1-i5', 'Identidade Visual › Sistema Visual (Logo/Cor/Tipografia)', 'Visual é distintivo vs concorrentes', 95),
  ('brand_audit', 'd5-c2-i1', 'Identidade Visual › Layout, Grid & Hierarquia', 'Regras de grid/layout existem', 96),
  ('brand_audit', 'd5-c2-i2', 'Identidade Visual › Layout, Grid & Hierarquia', 'Hierarquia consistente (títulos, corpo, CTAs)', 97),
  ('brand_audit', 'd5-c2-i3', 'Identidade Visual › Layout, Grid & Hierarquia', 'Aplicável em digital e impresso', 98),
  ('brand_audit', 'd5-c2-i4', 'Identidade Visual › Layout, Grid & Hierarquia', 'Melhora legibilidade e clareza', 99),
  ('brand_audit', 'd5-c2-i5', 'Identidade Visual › Layout, Grid & Hierarquia', 'Times aplicam corretamente (baixa variação)', 100),
  ('brand_audit', 'd5-c3-i1', 'Identidade Visual › Imagem & Brand Assets', 'Direção de imagem definida (foto/ilustra)', 101),
  ('brand_audit', 'd5-c3-i2', 'Identidade Visual › Imagem & Brand Assets', 'Visual reforça narrativa e posicionamento', 102),
  ('brand_audit', 'd5-c3-i3', 'Identidade Visual › Imagem & Brand Assets', 'Assets (ícones, padrões, texturas) são coesos', 103),
  ('brand_audit', 'd5-c3-i4', 'Identidade Visual › Imagem & Brand Assets', 'Uso consistente em diferentes canais', 104),
  ('brand_audit', 'd5-c3-i5', 'Identidade Visual › Imagem & Brand Assets', 'Qualidade de produção condiz com o nível da marca', 105),
  ('brand_audit', 'd5-c4-i1', 'Identidade Visual › Acessibilidade & Coerência Visual', 'Contraste e legibilidade (especialmente mobile) são adequados', 106),
  ('brand_audit', 'd5-c4-i2', 'Identidade Visual › Acessibilidade & Coerência Visual', 'Consistência de espaçamento e componentes', 107),
  ('brand_audit', 'd5-c4-i3', 'Identidade Visual › Acessibilidade & Coerência Visual', 'Sistema permite variar campanhas sem quebrar identidade', 108),
  ('brand_audit', 'd5-c4-i4', 'Identidade Visual › Acessibilidade & Coerência Visual', 'Templates reduzem tempo e erros de produção', 109),
  ('brand_audit', 'd5-c4-i5', 'Identidade Visual › Acessibilidade & Coerência Visual', 'Há revisão periódica do sistema para manter coerência', 110),
  ('brand_audit', 'd6-c1-i1', 'Aplicações & Governança › Aplicações-chave (Site, Social, Materiais)', 'Principais canais estão alinhados (site, social, etc.)', 111),
  ('brand_audit', 'd6-c1-i2', 'Aplicações & Governança › Aplicações-chave (Site, Social, Materiais)', 'Visual + verbal + experiência são consistentes', 112),
  ('brand_audit', 'd6-c1-i3', 'Aplicações & Governança › Aplicações-chave (Site, Social, Materiais)', 'UX/UI e conteúdo suportam a promessa e facilitam conversão', 113),
  ('brand_audit', 'd6-c1-i4', 'Aplicações & Governança › Aplicações-chave (Site, Social, Materiais)', 'Não há ''legado visual'' conflitante em peças recentes', 114),
  ('brand_audit', 'd6-c1-i5', 'Aplicações & Governança › Aplicações-chave (Site, Social, Materiais)', 'Qualidade é consistente (copy, imagens, espaçamento)', 115),
  ('brand_audit', 'd6-c2-i1', 'Aplicações & Governança › Templates & Asset Management', 'Conjunto de templates existe (social, pitch, e-mail, etc.)', 116),
  ('brand_audit', 'd6-c2-i2', 'Aplicações & Governança › Templates & Asset Management', 'Templates são editáveis e à prova de erro (on-brand by default)', 117),
  ('brand_audit', 'd6-c2-i3', 'Aplicações & Governança › Templates & Asset Management', 'Repositório central de ativos é acessível', 118),
  ('brand_audit', 'd6-c2-i4', 'Aplicações & Governança › Templates & Asset Management', 'Controle de versão existe (evita duplicação/desatualização)', 119),
  ('brand_audit', 'd6-c2-i5', 'Aplicações & Governança › Templates & Asset Management', 'Reduz produção off-brand', 120),
  ('brand_audit', 'd6-c3-i1', 'Aplicações & Governança › Governança (Brand Book & Processos)', 'Brand book/guidelines existe e está atualizado', 121),
  ('brand_audit', 'd6-c3-i2', 'Aplicações & Governança › Governança (Brand Book & Processos)', 'Workflow de aprovação claro (quem aprova o quê)', 122),
  ('brand_audit', 'd6-c3-i3', 'Aplicações & Governança › Governança (Brand Book & Processos)', 'Treinamento/onboarding de marca para times e parceiros', 123),
  ('brand_audit', 'd6-c3-i4', 'Aplicações & Governança › Governança (Brand Book & Processos)', 'Cadência de revisão (trimestral/semestral) definida', 124),
  ('brand_audit', 'd6-c3-i5', 'Aplicações & Governança › Governança (Brand Book & Processos)', 'Alta aderência dos stakeholders (baixa taxa de desvio)', 125),
  ('checklist_maturidade', 'gestao-1', 'gestao', 'Acompanho indicadores financeiros do negócio (DRE, fluxo de caixa, margem).', 1),
  ('checklist_maturidade', 'gestao-2', 'gestao', 'Tenho uma rotina definida de reuniões de gestão com cadência fixa.', 2),
  ('checklist_maturidade', 'gestao-3', 'gestao', 'As decisões estratégicas são tomadas com base em dados, não em percepção.', 3),
  ('checklist_maturidade', 'gestao-4', 'gestao', 'Possuo metas claras, mensuráveis e com prazo definido.', 4),
  ('checklist_maturidade', 'gestao-5', 'gestao', 'Tenho visibilidade consolidada da performance de todas as áreas.', 5),
  ('checklist_maturidade', 'pessoas-1', 'pessoas', 'Existe um organograma claro com responsabilidades documentadas.', 6),
  ('checklist_maturidade', 'pessoas-2', 'pessoas', 'Cada área tem um responsável formal que responde pela entrega.', 7),
  ('checklist_maturidade', 'pessoas-3', 'pessoas', 'Tenho processos documentados para substituir qualquer pessoa-chave.', 8),
  ('checklist_maturidade', 'pessoas-4', 'pessoas', 'Acompanho performance individual com base em indicadores.', 9),
  ('checklist_maturidade', 'pessoas-5', 'pessoas', 'Tenho processo estruturado de contratação e avaliação.', 10),
  ('checklist_maturidade', 'operacao-1', 'operacao', 'Os processos críticos estão mapeados e padronizados.', 11),
  ('checklist_maturidade', 'operacao-2', 'operacao', 'Consigo aumentar o volume de entrega sem perda de qualidade.', 12),
  ('checklist_maturidade', 'operacao-3', 'operacao', 'Há controle de retrabalho e erros operacionais.', 13),
  ('checklist_maturidade', 'operacao-4', 'operacao', 'O tempo entre venda e entrega é previsível.', 14),
  ('checklist_maturidade', 'operacao-5', 'operacao', 'A operação roda sem minha intervenção direta.', 15),
  ('checklist_maturidade', 'receita-1', 'receita', 'Tenho previsibilidade de faturamento mensal.', 16),
  ('checklist_maturidade', 'receita-2', 'receita', 'Existe um funil comercial definido com métricas por etapa.', 17),
  ('checklist_maturidade', 'receita-3', 'receita', 'A taxa de conversão do funil é acompanhada e atua sobre ela.', 18),
  ('checklist_maturidade', 'receita-4', 'receita', 'O ticket médio e o ciclo de venda são conhecidos e otimizados.', 19),
  ('checklist_maturidade', 'receita-5', 'receita', 'Existe estratégia de aquisição consistente além de indicação.', 20),
  ('atlas', 'd1-b1-triade-168h.importante', 'd1-b1-triade-168h', '% Importante', 1),
  ('atlas', 'd1-b1-triade-168h.urgente', 'd1-b1-triade-168h', '% Urgente', 2),
  ('atlas', 'd1-b1-triade-168h.circunstancial', 'd1-b1-triade-168h', '% Circunstancial', 3),
  ('atlas', 'd1-b1-pareto-20-80.3_clientes_que_geram_a_maior_parte_da_su', 'd1-b1-pareto-20-80', '3 clientes que geram a maior parte da sua receita', 4),
  ('atlas', 'd1-b1-pareto-20-80.3_atividades_suas_que_geram_a_maior_part', 'd1-b1-pareto-20-80', '3 atividades suas que geram a maior parte do seu resultado', 5),
  ('atlas', 'd1-b1-pareto-20-80.3_reunioes_que_nao_precisam_de_voce_na_p', 'd1-b1-pareto-20-80', '3 reuniões que NÃO precisam de você na próxima semana', 6),
  ('atlas', 'd1-b1-eisenhower.q1_fazer_agora', 'd1-b1-eisenhower', 'Q1 (Fazer Agora)', 7),
  ('atlas', 'd1-b1-eisenhower.q2_planejar', 'd1-b1-eisenhower', 'Q2 (Planejar)', 8),
  ('atlas', 'd1-b1-eisenhower.q3_delegar', 'd1-b1-eisenhower', 'Q3 (Delegar)', 9),
  ('atlas', 'd1-b1-eisenhower.q4_eliminar', 'd1-b1-eisenhower', 'Q4 (Eliminar)', 10),
  ('atlas', 'd1-b1-eisenhower.em_qual_quadrante_voce_queria_estar_pass', 'd1-b1-eisenhower', 'Em qual quadrante você QUERIA estar passando mais tempo?', 11),
  ('atlas', 'd1-b1-quadrante-dono.operacional_faz', 'd1-b1-quadrante-dono', 'Operacional (faz)', 12),
  ('atlas', 'd1-b1-quadrante-dono.tatico_coordena', 'd1-b1-quadrante-dono', 'Tático (coordena)', 13),
  ('atlas', 'd1-b1-quadrante-dono.estrategico_decide', 'd1-b1-quadrante-dono', 'Estratégico (decide)', 14),
  ('atlas', 'd1-b1-quadrante-dono.visionario_cria', 'd1-b1-quadrante-dono', 'Visionário (cria)', 15),
  ('atlas', 'd1-b1-quadrante-dono.para_onde_voce_precisa_migrar_nos_proxim', 'd1-b1-quadrante-dono', 'Para onde você precisa migrar nos próximos 90 dias?', 16),
  ('atlas', 'd1-b1-time-blocking.bloco_estrategico_dia_horario', 'd1-b1-time-blocking', 'Bloco Estratégico  ·  Dia/horário', 17),
  ('atlas', 'd1-b1-time-blocking.bloco_comercial_dia_horario', 'd1-b1-time-blocking', 'Bloco Comercial  ·  Dia/horário', 18),
  ('atlas', 'd1-b1-time-blocking.bloco_time_dia_horario', 'd1-b1-time-blocking', 'Bloco Time  ·  Dia/horário', 19),
  ('atlas', 'd1-b1-time-blocking.bloco_revisao_kpis_dia_horario', 'd1-b1-time-blocking', 'Bloco Revisão (KPIs)  ·  Dia/horário', 20),
  ('atlas', 'd1-b1-time-blocking.bloco_pessoal_dia_horario', 'd1-b1-time-blocking', 'Bloco Pessoal  ·  Dia/horário', 21),
  ('atlas', 'd1-b3-bmc.1_segmentos_de_clientes', 'd1-b3-bmc', '1.  Segmentos de Clientes', 22),
  ('atlas', 'd1-b3-bmc.2_proposta_de_valor', 'd1-b3-bmc', '2.  Proposta de Valor', 23),
  ('atlas', 'd1-b3-bmc.3_canais', 'd1-b3-bmc', '3.  Canais', 24),
  ('atlas', 'd1-b3-bmc.4_relacionamento_com_clientes', 'd1-b3-bmc', '4.  Relacionamento com Clientes', 25),
  ('atlas', 'd1-b3-bmc.5_fontes_de_receita', 'd1-b3-bmc', '5.  Fontes de Receita', 26),
  ('atlas', 'd1-b3-bmc.6_recursos_chave', 'd1-b3-bmc', '6.  Recursos-Chave', 27),
  ('atlas', 'd1-b3-bmc.7_atividades_chave', 'd1-b3-bmc', '7.  Atividades-Chave', 28),
  ('atlas', 'd1-b3-bmc.8_parcerias_chave', 'd1-b3-bmc', '8.  Parcerias-Chave', 29),
  ('atlas', 'd1-b3-bmc.9_estrutura_de_custos', 'd1-b3-bmc', '9.  Estrutura de Custos', 30),
  ('atlas', 'd1-b3-bmc.os_blocos_onde_fiquei_inseguro_ao_preenc', 'd1-b3-bmc', 'Os blocos onde fiquei inseguro ao preencher (vou aprofundar)', 31),
  ('atlas', 'd3-b3-mapa-familia-empresa.empresa_hoje_saude_do_negocio', 'd3-b3-mapa-familia-empresa', 'Empresa hoje (saúde do negócio) — nota 1-10', 32),
  ('atlas', 'd3-b3-mapa-familia-empresa.familia_hoje_qualidade_da_relacao_com_co', 'd3-b3-mapa-familia-empresa', 'Família hoje (qualidade da relação com cônjuge/filhos/pais) — nota 1-10', 33),
  ('atlas', 'd3-b3-mapa-familia-empresa.saude_eu_hoje_corpo_mente_proposito', 'd3-b3-mapa-familia-empresa', 'Saúde / Eu hoje (corpo, mente, propósito) — nota 1-10', 34),
  ('atlas', 'd3-b3-mapa-familia-empresa.maior_gap_entre_os_3_qual_esta_mais_baix', 'd3-b3-mapa-familia-empresa', 'Maior gap entre os 3 (qual está mais baixo)', 35),
  ('atlas', 'd3-b3-mapa-familia-empresa.zona_de_intersecao_mais_vulneravel_emp_f', 'd3-b3-mapa-familia-empresa', 'Zona de interseção mais vulnerável (Emp∩Fam / Emp∩Saúde / Fam∩Saúde / Centro)', 36),
  ('atlas', 'd3-b3-mapa-familia-empresa.por_que_essa_zona_em_1_frase', 'd3-b3-mapa-familia-empresa', 'Por que essa zona (em 1 frase)', 37),
  ('atlas', 'd3-b3-sucessao.cenario_mais_provavel_para_minha_empresa', 'd3-b3-sucessao', 'Cenário mais provável para minha empresa em 10 anos', 38),
  ('atlas', 'd3-b3-sucessao.tenho_conversa_explicita_com_conjuge_soc', 'd3-b3-sucessao', 'Tenho conversa explícita com cônjuge/sócio sobre sucessão?', 39),
  ('atlas', 'd3-b3-sucessao.se_algo_acontecesse_comigo_amanha_a_empr', 'd3-b3-sucessao', 'Se algo acontecesse comigo amanhã, a empresa teria continuidade em 30 dias?', 40),
  ('atlas', 'd3-b3-sucessao.1_acao_para_reduzir_a_vulnerabilidade_ao', 'd3-b3-sucessao', '1 ação para reduzir a "vulnerabilidade ao evento" nos próximos 90 dias', 41),
  ('atlas', 'd3-b3-acordo-saude.meta_sono', 'd3-b3-acordo-saude', 'Sono · meta mensurável', 42),
  ('atlas', 'd3-b3-acordo-saude.meta_movimento', 'd3-b3-acordo-saude', 'Movimento · meta mensurável', 43),
  ('atlas', 'd3-b3-acordo-saude.meta_alimentacao', 'd3-b3-acordo-saude', 'Alimentação · meta mensurável', 44),
  ('atlas', 'd3-b3-acordo-saude.meta_mental', 'd3-b3-acordo-saude', 'Mental · meta mensurável', 45),
  ('atlas', 'd3-b3-acordo-saude.meta_familia', 'd3-b3-acordo-saude', 'Família · meta mensurável', 46),
  ('atlas', 'd3-b3-acordo-saude.meta_exames', 'd3-b3-acordo-saude', 'Exames · meta mensurável', 47),
  ('atlas', 'd3-b4-diagnostico-cultura.quantos_do_meu_time_saberia_listar_os_va', 'd3-b4-diagnostico-cultura', 'Quantos % do meu time saberia listar os Valores da empresa de cabeça?', 48),
  ('atlas', 'd3-b4-diagnostico-cultura.ja_demiti_alguem_por_violar_valor_nao_po', 'd3-b4-diagnostico-cultura', 'Já demiti alguém por violar Valor (não por performance)?', 49),
  ('atlas', 'd3-b4-diagnostico-cultura.ja_promovi_alguem_por_incorporar_valor_m', 'd3-b4-diagnostico-cultura', 'Já promovi alguém por incorporar Valor (mesmo com performance média)?', 50),
  ('atlas', 'd3-b4-diagnostico-cultura.cultura_atual_e_mais', 'd3-b4-diagnostico-cultura', 'Cultura atual é mais', 51),
  ('atlas', 'd3-b4-diagnostico-cultura.maior_gap_entre_cultura_declarada_e_cult', 'd3-b4-diagnostico-cultura', 'Maior gap entre cultura declarada e cultura vivida', 52),
  ('atlas', 'd3-b4-quatro-elementos.valores_documentados_e_vividos', 'd3-b4-quatro-elementos', 'VALORES  ·  documentados e vividos?', 53),
  ('atlas', 'd3-b4-quatro-elementos.rituais_acontecem_com_regularidade', 'd3-b4-quatro-elementos', 'RITUAIS  ·  acontecem com regularidade?', 54),
  ('atlas', 'd3-b4-quatro-elementos.simbolos_reforcam_ou_contradizem_os_valo', 'd3-b4-quatro-elementos', 'SÍMBOLOS  ·  reforçam ou contradizem os valores?', 55),
  ('atlas', 'd3-b4-quatro-elementos.comportamentos_sao_publicamente_reconhec', 'd3-b4-quatro-elementos', 'COMPORTAMENTOS  ·  são publicamente reconhecidos/corrigidos?', 56),
  ('atlas', 'd3-b4-quatro-elementos.elemento_mais_fraco_alavanca_prioritaria', 'd3-b4-quatro-elementos', 'Elemento mais fraco (alavanca prioritária)', 57),
  ('atlas', 'd3-b4-rituais.reuniao_de_metricas_daily_weekly', 'd3-b4-rituais', 'Reunião de Métricas (Daily/Weekly)', 58),
  ('atlas', 'd3-b4-rituais.1_1_com_cada_liderado_direto', 'd3-b4-rituais', '1:1 com cada liderado direto', 59),
  ('atlas', 'd3-b4-rituais.retrospectiva_mensal', 'd3-b4-rituais', 'Retrospectiva mensal', 60),
  ('atlas', 'd3-b4-rituais.reconhecimento_publico_semanal', 'd3-b4-rituais', 'Reconhecimento público semanal', 61),
  ('atlas', 'd3-b4-rituais.all_hands_mensal', 'd3-b4-rituais', 'All Hands mensal', 62),
  ('atlas', 'd3-b4-rituais.onboarding_estruturado', 'd3-b4-rituais', 'Onboarding estruturado', 63),
  ('atlas', 'd3-b4-rituais.avaliacao_performance_cultura', 'd3-b4-rituais', 'Avaliação Performance + Cultura', 64),
  ('atlas', 'd3-b4-rituais.ritual_mais_critico_que_nao_tenho_hoje', 'd3-b4-rituais', 'Ritual mais crítico que NÃO tenho hoje', 65),
  ('atlas', 'd3-b4-rituais.ritual_que_vou_implementar_nos_proximos_', 'd3-b4-rituais', 'Ritual que vou implementar nos próximos 30 dias', 66),
  ('atlas', 'd3-b5-mito.mito_dominante', 'd3-b5-mito', 'Qual dos 5 mitos mais te paralisa hoje?', 67),
  ('atlas', 'd3-b5-mito.ultima_conversa_evitada_ha_quanto_tempo', 'd3-b5-mito', 'Última conversa difícil que você EVITOU teve há quanto tempo?', 68),
  ('atlas', 'd3-b5-mito.colaborador_da_conversa_adiada', 'd3-b5-mito', 'Quem é o colaborador com quem você precisa ter a conversa adiada?', 69),
  ('atlas', 'd3-b5-marca-pratica.m_motivo_da_conversa_em_1_frase', 'd3-b5-marca-pratica', 'M (motivo da conversa em 1 frase)', 70),
  ('atlas', 'd3-b5-marca-pratica.a_acao_observada_sem_julgamento_com_fato', 'd3-b5-marca-pratica', 'A (ação observada — sem julgamento, com fato)', 71),
  ('atlas', 'd3-b5-marca-pratica.r_resultado_observavel_numero_fato_ou_impacto', 'd3-b5-marca-pratica', 'R (resultado observável — número, fato ou impacto)', 72),
  ('atlas', 'd3-b5-marca-pratica.c_consequencia_se_mantida_especifica', 'd3-b5-marca-pratica', 'C (consequência se mantida — específica)', 73),
  ('atlas', 'd3-b5-marca-pratica.a_primeira_pergunta_para_abrir_o_acordo', 'd3-b5-marca-pratica', 'A (1ª pergunta para abrir o acordo)', 74),
  ('atlas', 'd3-b5-marca-pratica.data_e_hora_em_que_vou_ter_essa_conversa', 'd3-b5-marca-pratica', 'Data e hora em que vou ter essa conversa', 75),
  ('salus', 'd1-b1-triade-168h.importante', 'd1-b1-triade-168h', '% Importante', 1),
  ('salus', 'd1-b1-triade-168h.urgente', 'd1-b1-triade-168h', '% Urgente', 2),
  ('salus', 'd1-b1-triade-168h.circunstancial', 'd1-b1-triade-168h', '% Circunstancial', 3),
  ('salus', 'd1-b1-pareto-20-80.3_clientes_que_geram_a_maior_parte_da_su', 'd1-b1-pareto-20-80', '3 clientes que geram a maior parte da sua receita', 4),
  ('salus', 'd1-b1-pareto-20-80.3_atividades_suas_que_geram_a_maior_part', 'd1-b1-pareto-20-80', '3 atividades suas que geram a maior parte do seu resultado', 5),
  ('salus', 'd1-b1-pareto-20-80.3_reunioes_que_nao_precisam_de_voce_na_p', 'd1-b1-pareto-20-80', '3 reuniões que NÃO precisam de você na próxima semana', 6),
  ('salus', 'd1-b1-eisenhower.q1_fazer_agora', 'd1-b1-eisenhower', 'Q1 (Fazer Agora)', 7),
  ('salus', 'd1-b1-eisenhower.q2_planejar', 'd1-b1-eisenhower', 'Q2 (Planejar)', 8),
  ('salus', 'd1-b1-eisenhower.q3_delegar', 'd1-b1-eisenhower', 'Q3 (Delegar)', 9),
  ('salus', 'd1-b1-eisenhower.q4_eliminar', 'd1-b1-eisenhower', 'Q4 (Eliminar)', 10),
  ('salus', 'd1-b1-eisenhower.em_qual_quadrante_voce_queria_estar_pass', 'd1-b1-eisenhower', 'Em qual quadrante você QUERIA estar passando mais tempo?', 11),
  ('salus', 'd1-b1-quadrante-dono.operacional_faz', 'd1-b1-quadrante-dono', 'Operacional (faz)', 12),
  ('salus', 'd1-b1-quadrante-dono.tatico_coordena', 'd1-b1-quadrante-dono', 'Tático (coordena)', 13),
  ('salus', 'd1-b1-quadrante-dono.estrategico_decide', 'd1-b1-quadrante-dono', 'Estratégico (decide)', 14),
  ('salus', 'd1-b1-quadrante-dono.visionario_cria', 'd1-b1-quadrante-dono', 'Visionário (cria)', 15),
  ('salus', 'd1-b1-quadrante-dono.para_onde_voce_precisa_migrar_nos_proxim', 'd1-b1-quadrante-dono', 'Para onde você precisa migrar nos próximos 90 dias?', 16),
  ('salus', 'd1-b1-time-blocking.bloco_estrategico_dia_horario', 'd1-b1-time-blocking', 'Bloco Estratégico  ·  Dia/horário', 17),
  ('salus', 'd1-b1-time-blocking.bloco_comercial_dia_horario', 'd1-b1-time-blocking', 'Bloco Comercial  ·  Dia/horário', 18),
  ('salus', 'd1-b1-time-blocking.bloco_time_dia_horario', 'd1-b1-time-blocking', 'Bloco Time  ·  Dia/horário', 19),
  ('salus', 'd1-b1-time-blocking.bloco_revisao_kpis_dia_horario', 'd1-b1-time-blocking', 'Bloco Revisão (KPIs)  ·  Dia/horário', 20),
  ('salus', 'd1-b1-time-blocking.bloco_pessoal_dia_horario', 'd1-b1-time-blocking', 'Bloco Pessoal  ·  Dia/horário', 21),
  ('salus', 'd1-b3-bmc.1_segmentos_de_clientes', 'd1-b3-bmc', '1.  Segmentos de Clientes', 22),
  ('salus', 'd1-b3-bmc.2_proposta_de_valor', 'd1-b3-bmc', '2.  Proposta de Valor', 23),
  ('salus', 'd1-b3-bmc.3_canais', 'd1-b3-bmc', '3.  Canais', 24),
  ('salus', 'd1-b3-bmc.4_relacionamento_com_clientes', 'd1-b3-bmc', '4.  Relacionamento com Clientes', 25),
  ('salus', 'd1-b3-bmc.5_fontes_de_receita', 'd1-b3-bmc', '5.  Fontes de Receita', 26),
  ('salus', 'd1-b3-bmc.6_recursos_chave', 'd1-b3-bmc', '6.  Recursos-Chave', 27),
  ('salus', 'd1-b3-bmc.7_atividades_chave', 'd1-b3-bmc', '7.  Atividades-Chave', 28),
  ('salus', 'd1-b3-bmc.8_parcerias_chave', 'd1-b3-bmc', '8.  Parcerias-Chave', 29),
  ('salus', 'd1-b3-bmc.9_estrutura_de_custos', 'd1-b3-bmc', '9.  Estrutura de Custos', 30),
  ('salus', 'd1-b3-bmc.os_blocos_onde_fiquei_inseguro_ao_preenc', 'd1-b3-bmc', 'Os blocos onde fiquei inseguro ao preencher (vou aprofundar)', 31),
  ('salus', 'd3-b3-mapa-familia-empresa.empresa_hoje_saude_do_negocio', 'd3-b3-mapa-familia-empresa', 'Empresa hoje (saúde do negócio) — nota 1-10', 32),
  ('salus', 'd3-b3-mapa-familia-empresa.familia_hoje_qualidade_da_relacao_com_co', 'd3-b3-mapa-familia-empresa', 'Família hoje (qualidade da relação com cônjuge/filhos/pais) — nota 1-10', 33),
  ('salus', 'd3-b3-mapa-familia-empresa.saude_eu_hoje_corpo_mente_proposito', 'd3-b3-mapa-familia-empresa', 'Saúde / Eu hoje (corpo, mente, propósito) — nota 1-10', 34),
  ('salus', 'd3-b3-mapa-familia-empresa.maior_gap_entre_os_3_qual_esta_mais_baix', 'd3-b3-mapa-familia-empresa', 'Maior gap entre os 3 (qual está mais baixo)', 35),
  ('salus', 'd3-b3-mapa-familia-empresa.zona_de_intersecao_mais_vulneravel_emp_f', 'd3-b3-mapa-familia-empresa', 'Zona de interseção mais vulnerável (Emp∩Fam / Emp∩Saúde / Fam∩Saúde / Centro)', 36),
  ('salus', 'd3-b3-mapa-familia-empresa.por_que_essa_zona_em_1_frase', 'd3-b3-mapa-familia-empresa', 'Por que essa zona (em 1 frase)', 37),
  ('salus', 'd3-b3-sucessao.cenario_mais_provavel_para_minha_empresa', 'd3-b3-sucessao', 'Cenário mais provável para minha empresa em 10 anos', 38),
  ('salus', 'd3-b3-sucessao.tenho_conversa_explicita_com_conjuge_soc', 'd3-b3-sucessao', 'Tenho conversa explícita com cônjuge/sócio sobre sucessão?', 39),
  ('salus', 'd3-b3-sucessao.se_algo_acontecesse_comigo_amanha_a_empr', 'd3-b3-sucessao', 'Se algo acontecesse comigo amanhã, a empresa teria continuidade em 30 dias?', 40),
  ('salus', 'd3-b3-sucessao.1_acao_para_reduzir_a_vulnerabilidade_ao', 'd3-b3-sucessao', '1 ação para reduzir a "vulnerabilidade ao evento" nos próximos 90 dias', 41),
  ('salus', 'd3-b3-acordo-saude.meta_sono', 'd3-b3-acordo-saude', 'Sono · meta mensurável', 42),
  ('salus', 'd3-b3-acordo-saude.meta_movimento', 'd3-b3-acordo-saude', 'Movimento · meta mensurável', 43),
  ('salus', 'd3-b3-acordo-saude.meta_alimentacao', 'd3-b3-acordo-saude', 'Alimentação · meta mensurável', 44),
  ('salus', 'd3-b3-acordo-saude.meta_mental', 'd3-b3-acordo-saude', 'Mental · meta mensurável', 45),
  ('salus', 'd3-b3-acordo-saude.meta_familia', 'd3-b3-acordo-saude', 'Família · meta mensurável', 46),
  ('salus', 'd3-b3-acordo-saude.meta_exames', 'd3-b3-acordo-saude', 'Exames · meta mensurável', 47),
  ('salus', 'd3-b4-diagnostico-cultura.quantos_do_meu_time_saberia_listar_os_va', 'd3-b4-diagnostico-cultura', 'Quantos % do meu time saberia listar os Valores da empresa de cabeça?', 48),
  ('salus', 'd3-b4-diagnostico-cultura.ja_demiti_alguem_por_violar_valor_nao_po', 'd3-b4-diagnostico-cultura', 'Já demiti alguém por violar Valor (não por performance)?', 49),
  ('salus', 'd3-b4-diagnostico-cultura.ja_promovi_alguem_por_incorporar_valor_m', 'd3-b4-diagnostico-cultura', 'Já promovi alguém por incorporar Valor (mesmo com performance média)?', 50),
  ('salus', 'd3-b4-diagnostico-cultura.cultura_atual_e_mais', 'd3-b4-diagnostico-cultura', 'Cultura atual é mais', 51),
  ('salus', 'd3-b4-diagnostico-cultura.maior_gap_entre_cultura_declarada_e_cult', 'd3-b4-diagnostico-cultura', 'Maior gap entre cultura declarada e cultura vivida', 52),
  ('salus', 'd3-b4-quatro-elementos.valores_documentados_e_vividos', 'd3-b4-quatro-elementos', 'VALORES  ·  documentados e vividos?', 53),
  ('salus', 'd3-b4-quatro-elementos.rituais_acontecem_com_regularidade', 'd3-b4-quatro-elementos', 'RITUAIS  ·  acontecem com regularidade?', 54),
  ('salus', 'd3-b4-quatro-elementos.simbolos_reforcam_ou_contradizem_os_valo', 'd3-b4-quatro-elementos', 'SÍMBOLOS  ·  reforçam ou contradizem os valores?', 55),
  ('salus', 'd3-b4-quatro-elementos.comportamentos_sao_publicamente_reconhec', 'd3-b4-quatro-elementos', 'COMPORTAMENTOS  ·  são publicamente reconhecidos/corrigidos?', 56),
  ('salus', 'd3-b4-quatro-elementos.elemento_mais_fraco_alavanca_prioritaria', 'd3-b4-quatro-elementos', 'Elemento mais fraco (alavanca prioritária)', 57),
  ('salus', 'd3-b4-rituais.reuniao_de_metricas_daily_weekly', 'd3-b4-rituais', 'Reunião de Métricas (Daily/Weekly)', 58),
  ('salus', 'd3-b4-rituais.1_1_com_cada_liderado_direto', 'd3-b4-rituais', '1:1 com cada liderado direto', 59),
  ('salus', 'd3-b4-rituais.retrospectiva_mensal', 'd3-b4-rituais', 'Retrospectiva mensal', 60),
  ('salus', 'd3-b4-rituais.reconhecimento_publico_semanal', 'd3-b4-rituais', 'Reconhecimento público semanal', 61),
  ('salus', 'd3-b4-rituais.all_hands_mensal', 'd3-b4-rituais', 'All Hands mensal', 62),
  ('salus', 'd3-b4-rituais.onboarding_estruturado', 'd3-b4-rituais', 'Onboarding estruturado', 63),
  ('salus', 'd3-b4-rituais.avaliacao_performance_cultura', 'd3-b4-rituais', 'Avaliação Performance + Cultura', 64),
  ('salus', 'd3-b4-rituais.ritual_mais_critico_que_nao_tenho_hoje', 'd3-b4-rituais', 'Ritual mais crítico que NÃO tenho hoje', 65),
  ('salus', 'd3-b4-rituais.ritual_que_vou_implementar_nos_proximos_', 'd3-b4-rituais', 'Ritual que vou implementar nos próximos 30 dias', 66),
  ('salus', 'd3-b5-mito.mito_dominante', 'd3-b5-mito', 'Qual dos 5 mitos mais te paralisa hoje?', 67),
  ('salus', 'd3-b5-mito.ultima_conversa_evitada_ha_quanto_tempo', 'd3-b5-mito', 'Última conversa difícil que você EVITOU teve há quanto tempo?', 68),
  ('salus', 'd3-b5-mito.colaborador_da_conversa_adiada', 'd3-b5-mito', 'Quem é o colaborador com quem você precisa ter a conversa adiada?', 69),
  ('salus', 'd3-b5-marca-pratica.m_motivo_da_conversa_em_1_frase', 'd3-b5-marca-pratica', 'M (motivo da conversa em 1 frase)', 70),
  ('salus', 'd3-b5-marca-pratica.a_acao_observada_sem_julgamento_com_fato', 'd3-b5-marca-pratica', 'A (ação observada — sem julgamento, com fato)', 71),
  ('salus', 'd3-b5-marca-pratica.r_resultado_observavel_numero_fato_ou_impacto', 'd3-b5-marca-pratica', 'R (resultado observável — número, fato ou impacto)', 72),
  ('salus', 'd3-b5-marca-pratica.c_consequencia_se_mantida_especifica', 'd3-b5-marca-pratica', 'C (consequência se mantida — específica)', 73),
  ('salus', 'd3-b5-marca-pratica.a_primeira_pergunta_para_abrir_o_acordo', 'd3-b5-marca-pratica', 'A (1ª pergunta para abrir o acordo)', 74),
  ('salus', 'd3-b5-marca-pratica.data_e_hora_em_que_vou_ter_essa_conversa', 'd3-b5-marca-pratica', 'Data e hora em que vou ter essa conversa', 75),
  ('material', 'contrato-social-estatuto', 'compliance › Documentação Legal', 'Contrato Social / Estatuto', 1),
  ('material', 'certidoes-negativas', 'compliance › Documentação Legal', 'Certidões Negativas', 2),
  ('material', 'codigo-de-etica-conduta', 'compliance › Políticas Internas', 'Código de Ética/Conduta', 3),
  ('material', 'politica-de-privacidade-lgpd', 'compliance › Políticas Internas', 'Política de Privacidade (LGPD)', 4),
  ('material', 'organograma-atualizado', 'compliance › Governança', 'Organograma Atualizado', 5),
  ('material', 'dre-dos-ultimos-3-meses', 'financeiro › Demonstrações Contábeis', 'DRE dos últimos 3 meses', 6),
  ('material', 'estrutura-de-plano-de-contas-financeiro', 'financeiro › Demonstrações Contábeis', 'Estrutura de Plano de Contas Financeiro', 7),
  ('material', 'balanco-patrimonial', 'financeiro › Demonstrações Contábeis', 'Balanço Patrimonial', 8),
  ('material', 'demonstrativo-de-faturamento-mensal', 'financeiro › Faturamento', 'Demonstrativo de faturamento mensal', 9),
  ('material', 'estrutura-de-custos-fixos-e-variaveis', 'financeiro › Custos e Despesas', 'Estrutura de custos fixos e variáveis', 10),
  ('material', 'controle-de-fluxo-de-caixa', 'financeiro › Fluxo de Caixa', 'Controle de fluxo de caixa', 11),
  ('material', 'precificacao-dos-produtos-servicos', 'financeiro › Precificação', 'Precificação dos produtos/serviços', 12),
  ('material', 'margem-por-produto', 'financeiro › Precificação', 'Margem por produto', 13),
  ('material', 'contratos-ou-modelos-de-comissionamento', 'financeiro › Comercial', 'Contratos ou modelos de comissionamento', 14),
  ('material', 'relatorios-de-inadimplencia', 'financeiro › Controles', 'Relatórios de inadimplência', 15),
  ('material', 'projecoes-financeiras', 'financeiro › Planejamento', 'Projeções financeiras', 16),
  ('material', 'orcamento', 'financeiro › Planejamento', 'Orçamento', 17),
  ('core_doc_slot', 'fluxo_de_caixa', NULL, 'Fluxo de caixa dos últimos 3 meses', 1),
  ('core_doc_slot', 'balanco', NULL, 'Balanço', 2),
  ('core_doc_slot', 'dre', NULL, 'DRE dos últimos 3 meses', 3),
  ('core_doc_slot', 'contas_pagar_receber', NULL, 'Contas a pagar e a receber', 4),
  ('core_doc_slot', 'relatorio_inadimplencia', NULL, 'Relatório de inadimplência', 5),
  ('core_doc_slot', 'folha_pagamento', NULL, 'Folha de pagamento', 6),
  ('core_doc_slot', 'dashboards_indicadores', NULL, 'Dashboards ou painéis de indicadores', 7),
  ('core_doc_slot', 'relatorios_area', NULL, 'Relatórios da área', 8),
  ('core_doc_slot', 'atas_pautas_reunioes', NULL, 'Atas e pautas de reunião', 9),
  ('core_doc_slot', 'planos_acao', NULL, 'Planos de ação em andamento', 10),
  ('core_doc_slot', 'planejamento_semanal_area', NULL, 'Planejamento semanal da área', 11),
  ('core_doc_slot', 'quadro_tarefas_gestao', NULL, 'Quadro de tarefas ou sistema de gestão', 12),
  ('core_doc_slot', 'historico_pendencias_prazos', NULL, 'Histórico de pendências e prazos', 13),
  ('core_doc_slot', 'prints_execucao_recente', NULL, 'Prints de execução recente', 14),
  ('core_doc_slot', 'contratos_pj_clt', NULL, 'Contratos de trabalho PJ ou CLT', 15),
  ('core_doc_slot', 'organograma_empresa', NULL, 'Organograma da empresa', 16),
  ('core_doc_slot', 'lista_equipe_cargos_salarios', NULL, 'Lista da equipe com funções e salários', 17),
  ('core_doc_slot', 'metas_colaborador_entregas', NULL, 'Metas por colaborador e planilhas de entregas', 18),
  ('core_doc_slot', 'indicadores_rh', NULL, 'Indicadores de RH', 19),
  ('core_doc_slot', 'avaliacoes_performance', NULL, 'Avaliações de performance', 20),
  ('core_doc_slot', 'material_onboarding', NULL, 'Material de onboarding e integração', 21),
  ('core_doc_slot', 'historico_desligamentos', NULL, 'Histórico de desligamentos + entrevista de desligamento', 22),
  ('core_doc_slot', 'modelo_ata_feedbacks', NULL, 'Modelo de ata ou registro de feedbacks', 23),
  ('core_doc_slot', 'crm_leads_30d', NULL, 'CRM com histórico de leads dos últimos 30 dias', 24),
  ('core_doc_slot', 'funil_vendas_atual', NULL, 'Funil de vendas atual', 25),
  ('core_doc_slot', 'taxa_conversao', NULL, 'Taxa de conversão', 26),
  ('core_doc_slot', 'canais_investimento_marketing', NULL, 'Canais ativos e investimento em marketing', 27),
  ('core_doc_slot', 'icp_persona', NULL, 'Definição de ICP ou persona', 28),
  ('core_doc_slot', 'relatorios_retencao_valor_cliente', NULL, 'Relatórios de retenção e valor do cliente', 29),
  ('core_doc_slot', 'fluxos_processos_operacionais', NULL, 'Fluxos e processos operacionais', 30),
  ('core_doc_slot', 'pops_fluxogramas_internos', NULL, 'POPs e fluxogramas de processos internos', 31),
  ('core_doc_slot', 'checklists_execucao', NULL, 'Checklists de execução operacional', 32),
  ('core_doc_slot', 'registros_atividades', NULL, 'Registros de atividades', 33),
  ('core_doc_slot', 'prazos_entrega', NULL, 'Prazos de entrega por tipo de serviço ou produto', 34),
  ('core_doc_slot', 'registros_retrabalho_reclamacoes', NULL, 'Registros de retrabalho ou reclamações', 35),
  ('core_doc_slot', 'indicadores_qualidade', NULL, 'Indicadores de qualidade', 36),
  ('core_doc_slot', 'metas_area_individuais', NULL, 'Metas individuais ou da área', 37),
  ('core_doc_slot', 'indicadores_area', NULL, 'Indicadores da área', 38),
  ('campo', 'email', NULL, 'E-mail', 1),
  ('campo', 'full_name', NULL, 'Nome completo', 2),
  ('campo', 'phone', NULL, 'Telefone', 3),
  ('campo', 'company_name', NULL, 'Empresa', 4),
  ('campo', 'segment', NULL, 'Segmento', 5),
  ('campo', 'main_product', NULL, 'Produto principal', 6),
  ('campo', 'years_in_business', NULL, 'Anos de empresa', 7),
  ('campo', 'number_employees', NULL, 'Número de funcionários', 8),
  ('campo', 'current_monthly_revenue', NULL, 'Faturamento mensal atual', 9),
  ('campo', 'projected_annual_revenue', NULL, 'Faturamento anual projetado', 10),
  ('campo', 'average_ticket', NULL, 'Ticket médio', 11),
  ('campo', 'has_partners', NULL, 'Tem sócios?', 12),
  ('campo', 'main_pain_points', NULL, 'Quais as principais dores do seu negócio hoje?', 13),
  ('campo', 'maestro_expectations', NULL, 'O que você espera alcançar com o MaestroIA?', 14),
  ('campo', 'atlas_expectations', NULL, 'O que você espera alcançar com o Atlas?', 15),
  ('campo', 'salus_expectations', NULL, 'O que você espera alcançar com o Pulso?', 16),
  ('campo', 'vanguard_expectations', NULL, 'O que você espera alcançar com o Vanguard?', 17),
  ('campo', 'website', NULL, 'Site', 18),
  ('campo', 'instagram_enterprise', NULL, 'Instagram da empresa', 19),
  ('campo', 'instagram_personal', NULL, 'Instagram pessoal', 20),
  ('campo', 'linkedin_personal', NULL, 'LinkedIn pessoal', 21),
  ('campo', 'linkedin_company', NULL, 'LinkedIn da empresa', 22),
  ('campo', 'tiktok_enterprise', NULL, 'TikTok da empresa', 23),
  ('campo', 'tiktok_personal', NULL, 'TikTok pessoal', 24),
  ('campo', 'accepted_terms_at', NULL, 'Aceitou os termos de uso em', 25),
  ('mini_quiz_perfil', 'empresa', NULL, 'Empresa', 1),
  ('mini_quiz_perfil', 'segmento', NULL, 'Segmento', 2),
  ('mini_quiz_perfil', 'cargo', NULL, 'Cargo', 3),
  ('mini_quiz_perfil', 'numero_funcionarios', NULL, 'Número de funcionários', 4),
  ('mini_quiz_perfil', 'funcionarios', NULL, 'Funcionários', 5),
  ('mini_quiz_perfil', 'cnpj', NULL, 'CNPJ', 6),
  ('mini_quiz_perfil', 'ticket_medio', NULL, 'Ticket médio', 7),
  ('mini_quiz_perfil', 'faturamento_medio', NULL, 'Faturamento médio', 8),
  ('mini_quiz_perfil', 'possui_crm', NULL, 'Possui CRM?', 9),
  ('mini_quiz_perfil', 'utiliza_ia', NULL, 'Utiliza IA?', 10),
  ('mini_quiz_perfil', 'quantos_vendedores', NULL, 'Quantos vendedores?', 11),
  ('mini_quiz_perfil', 'gestor_projetos', NULL, 'Tem gestor de projetos?', 12),
  ('mini_quiz_perfil', 'area_governanca', NULL, 'Tem área de governança?', 13),
  ('mini_quiz_perfil', 'area_sucesso_cliente', NULL, 'Tem área de sucesso do cliente?', 14),
  ('mini_quiz_perfil', 'trafego_pago', NULL, 'Faz tráfego pago?', 15),
  ('mini_quiz_perfil', 'melhor_canal_aquisicao', NULL, 'Melhor canal de aquisição', 16),
  ('mini_quiz_perfil', 'diferencial_empresa', NULL, 'Diferencial da empresa', 17);

-- jsonb → texto legível: escalar vira texto, lista vira "a | b", objeto vira "chave: valor; ...".
CREATE FUNCTION pg_temp.fmt(v jsonb) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE r text;
BEGIN
  IF v IS NULL OR jsonb_typeof(v) = 'null' THEN RETURN NULL; END IF;
  CASE jsonb_typeof(v)
    WHEN 'string'  THEN RETURN v #>> '{}';
    WHEN 'number'  THEN RETURN v #>> '{}';
    WHEN 'boolean' THEN RETURN CASE WHEN v = 'true'::jsonb THEN 'sim' ELSE 'não' END;
    WHEN 'array'   THEN
      SELECT string_agg(coalesce(pg_temp.fmt(e), '—'), ' | ' ORDER BY i)
        INTO r FROM jsonb_array_elements(v) WITH ORDINALITY AS t(e, i);
      RETURN r;
    ELSE
      SELECT string_agg(k || ': ' || coalesce(pg_temp.fmt(val), '—'), '; ' ORDER BY k)
        INTO r FROM jsonb_each(v) AS t(k, val);
      RETURN r;
  END CASE;
END $f$;

-- Texto → timestamptz sem estourar em formato inesperado.
CREATE FUNCTION pg_temp.ts(t text) RETURNS timestamptz LANGUAGE plpgsql AS $f$
BEGIN
  RETURN t::timestamptz;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $f$;

-- Rótulo de um campo: o da fonte; senão o genérico ('campo'); senão a chave legível.
CREATE FUNCTION pg_temp.rot(p_fonte text, p_chave text) RETURNS text LANGUAGE sql AS $f$
  SELECT coalesce(
    (SELECT rotulo FROM pg_temp.rotulos WHERE fonte = p_fonte AND chave = p_chave LIMIT 1),
    (SELECT rotulo FROM pg_temp.rotulos WHERE fonte = 'campo'
        AND chave = regexp_replace(p_chave, '^.*\.', '') LIMIT 1),
    initcap(replace(regexp_replace(p_chave, '^.*\.', ''), '_', ' ')));
$f$;

CREATE FUNCTION pg_temp.nada(p_ord int, p_produto text, p_form text, p_origem text, p_n int)
RETURNS void LANGUAGE sql AS $f$
  INSERT INTO pg_temp.rel (ord1, ordf, ord2, produto, formulario, resposta, origem)
  SELECT p_ord, 0, 0, p_produto, p_form, '(nenhum registro)', p_origem
   WHERE p_n = 0;
$f$;

CREATE FUNCTION pg_temp.falha(p_ord int, p_produto text, p_form text, p_origem text, p_state text, p_msg text)
RETURNS void LANGUAGE sql AS $f$
  INSERT INTO pg_temp.rel (ord1, ordf, ord2, produto, formulario, resposta, origem)
  VALUES (p_ord, 0, 0, p_produto, p_form,
          CASE WHEN p_state = '42P01' THEN '(tabela não existe neste banco)'
               ELSE 'ERRO ' || p_state || ': ' || p_msg END,
          p_origem);
$f$;

DO $rel$
DECLARE
  v_email     text := current_setting('relatorio.email');
  v_uids      uuid[];
  v_companies uuid[];
  v_extra     uuid[];
  v_n         integer;
  v_extra_n   integer;
BEGIN
  -- ==========================================================================
  -- 0 · Quem é a cliente
  -- ==========================================================================
  SELECT coalesce(array_agg(DISTINCT id), '{}') INTO v_uids FROM (
    SELECT id FROM shared.profiles WHERE lower(email) = v_email
    UNION
    SELECT id FROM auth.users WHERE lower(email) = v_email
  ) u;

  SELECT coalesce(array_agg(DISTINCT company_id), '{}') INTO v_companies
    FROM shared.users_companies WHERE user_id = ANY(v_uids);

  -- Donas de engajamento CORE e alunas da Academia também contam como da empresa.
  BEGIN
    SELECT coalesce(array_agg(DISTINCT company_id), '{}') INTO v_extra
      FROM core.engagements WHERE owner_user_id = ANY(v_uids);
    v_companies := ARRAY(SELECT DISTINCT unnest(v_companies || v_extra));
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  BEGIN
    SELECT coalesce(array_agg(DISTINCT company_id), '{}') INTO v_extra
      FROM academia.matriculas WHERE user_id = ANY(v_uids) AND company_id IS NOT NULL;
    v_companies := ARRAY(SELECT DISTINCT unnest(v_companies || v_extra));
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  INSERT INTO pg_temp.rel (ord1, ordf, ord2, produto, formulario, pergunta, resposta, origem) VALUES
    (0, 0, 1, 'Identificação', 'Busca', 'E-mail pesquisado', v_email, NULL),
    (0, 0, 2, 'Identificação', 'Busca', 'Usuário(s) encontrado(s)',
       coalesce(nullif(array_to_string(v_uids, ', '), ''),
                'NENHUM — só as fontes casadas por e-mail (lead, checkout, evento, contato) têm dado'),
       'shared.profiles / auth.users'),
    (0, 0, 3, 'Identificação', 'Busca', 'Empresas vinculadas',
       coalesce((SELECT string_agg(c.name || ' (' || c.id || ')', '; ' ORDER BY c.name)
                   FROM shared.companies c WHERE c.id = ANY(v_companies)), '(nenhuma)'),
       'shared.users_companies');

  BEGIN
    INSERT INTO pg_temp.rel (ord1, ordf, ord2, produto, formulario, pergunta, resposta, origem)
    SELECT 0, 0, 4, 'Identificação', 'Busca', 'Papéis na plataforma',
           coalesce(string_agg(ur.product::text || ': ' || ur.role::text, '; ' ORDER BY ur.product::text), '(nenhum)'),
           'shared.user_roles_v2'
      FROM shared.user_roles_v2 ur WHERE ur.user_id = ANY(v_uids);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  -- ==========================================================================
  -- PLATAFORMA
  -- ==========================================================================

  -- 1 · Cadastro pessoal
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 1, 0, x.o, 'Plataforma', 'Cadastro pessoal', NULL, x.perg, x.val, p.updated_at,
           'a própria cliente (a equipe também pode editar)', NULL, 'shared.profiles'
      FROM shared.profiles p
      CROSS JOIN LATERAL (VALUES
        (1, 'Nome completo',            p.full_name),
        (2, 'E-mail',                   p.email),
        (3, 'Telefone',                 p.phone),
        (4, 'Instagram pessoal',        p.instagram_personal),
        (5, 'LinkedIn pessoal',         p.linkedin_personal),
        (6, 'TikTok pessoal',           p.tiktok_personal),
        (7, 'Aceitou os termos de uso', to_char(p.accepted_terms_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'))
      ) x(o, perg, val)
     WHERE p.id = ANY(v_uids) AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(1, 'Plataforma', 'Cadastro pessoal', 'shared.profiles', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(1, 'Plataforma', 'Cadastro pessoal', 'shared.profiles', SQLSTATE, SQLERRM);
  END;

  -- 2 · Cadastro da empresa
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 2, 0, x.o, 'Plataforma', 'Cadastro da empresa', NULL, x.perg, x.val, c.updated_at,
           'cliente ou equipe — o banco não registra quem preencheu cada campo', c.name, 'shared.companies'
      FROM shared.companies c
      CROSS JOIN LATERAL (VALUES
        (1,  'Razão social / nome',                        c.name),
        (2,  'Nome fantasia',                              c.trading_name),
        (3,  'CNPJ',                                       c.cnpj),
        (4,  'Segmento',                                   c.segment::text),
        (5,  'Número de funcionários',                     c.number_employees::text),
        (6,  'Site',                                       c.website),
        (7,  'Instagram da empresa',                       c.instagram_handle),
        (8,  'LinkedIn da empresa',                        c.linkedin_handle),
        (9,  'TikTok da empresa',                          c.tiktok_handle),
        (10, 'Anos de empresa',                            c.years_in_business::text),
        (11, 'Unidades de negócio',                        c.business_units::text),
        (12, 'Tem sócios?',                                CASE c.has_partners::text WHEN 'true' THEN 'sim' WHEN 'false' THEN 'não' ELSE c.has_partners::text END),
        (13, 'Descrição dos serviços / produto principal', c.services_description),
        (14, 'Faturamento mensal atual',                   c.current_monthly_revenue::text),
        (15, 'Faturamento anual projetado',                c.projected_annual_revenue::text),
        (16, 'Ticket médio',                               c.average_ticket::text)
      ) x(o, perg, val)
     WHERE c.id = ANY(v_companies) AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(2, 'Plataforma', 'Cadastro da empresa', 'shared.companies', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(2, 'Plataforma', 'Cadastro da empresa', 'shared.companies', SQLSTATE, SQLERRM);
  END;

  -- 3 · Contato da empresa (pessoa de contato com o e-mail dela)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 3, 0, x.o, 'Plataforma', 'Contato da empresa', NULL, x.perg, x.val, cc.updated_at,
           'cliente (cadastro) ou importação do BRL Mail', c.name, 'public.company_contacts'
      FROM public.company_contacts cc
      LEFT JOIN shared.companies c ON c.id = cc.company_id
      CROSS JOIN LATERAL (VALUES
        (1,  'Nome',               cc.name),
        (2,  'Sobrenome',          cc.last_name),
        (3,  'E-mail',             cc.email),
        (4,  'Telefone',           cc.phone),
        (5,  'Cargo',              cc.role),
        (6,  'Data de nascimento', cc.birth_date::text),
        (7,  'Endereço',           cc.address::text),
        (8,  'Estado civil',       cc.marital_status::text),
        (9,  'Filhos',             CASE cc.children::text WHEN 'true' THEN 'sim' WHEN 'false' THEN 'não' ELSE cc.children::text END),
        (10, 'Instagram',          cc.instagram_handle)
      ) x(o, perg, val)
     WHERE lower(cc.email) = v_email AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(3, 'Plataforma', 'Contato da empresa', 'public.company_contacts', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(3, 'Plataforma', 'Contato da empresa', 'public.company_contacts', SQLSTATE, SQLERRM);
  END;

  -- ==========================================================================
  -- ONBOARDING PÓS-CONTRATO (ClickSign) + importação do Typeform (IRON)
  -- ==========================================================================

  -- 5 · Formulário de onboarding
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 5, 0,
           coalesce(rt.ordem, 900) + CASE WHEN kv.key ~ '_original$' THEN 0.5 ELSE 0 END,
           'Onboarding',
           'Formulário pós-contrato (' || upper(coalesce(l.produto::text, '?')) || ')'
             || CASE WHEN r.document_key LIKE 'typeform-%' THEN ' — importado do Typeform' ELSE '' END,
           rt.secao,
           pg_temp.rot('onboarding_' || coalesce(l.produto::text, 'iron'), regexp_replace(kv.key, '_original$', ''))
             || CASE WHEN kv.key ~ '_original$' THEN ' (valor original do Typeform)' ELSE '' END,
           pg_temp.fmt(kv.val),
           coalesce(r.submitted_at, l.submitted_at),
           CASE WHEN r.updated_by IS NOT NULL
                THEN 'a própria cliente — corrigido pela equipe em '
                     || to_char(r.updated_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY')
                ELSE 'a própria cliente' END,
           coalesce(r.respostas->>'nome_empresa', r.respostas->>'empresa'),
           'automations.onboarding_form_responses'
      FROM automations.onboarding_form_responses r
      LEFT JOIN automations.onboarding_form_links l ON l.document_key = r.document_key
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(r.respostas) = 'object' THEN r.respostas ELSE '{}' END) kv(key, val)
      LEFT JOIN pg_temp.rotulos rt
             ON rt.fonte = 'onboarding_' || coalesce(l.produto::text, 'iron')
            AND rt.chave = regexp_replace(kv.key, '_original$', '')
     WHERE (l.provisioned_user_id = ANY(v_uids)
            OR lower(l.email_destino) = v_email
            OR lower(r.respostas->>'email') = v_email)
       AND nullif(trim(pg_temp.fmt(kv.val)), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(5, 'Onboarding', 'Formulário pós-contrato', 'automations.onboarding_form_responses', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(5, 'Onboarding', 'Formulário pós-contrato', 'automations.onboarding_form_responses', SQLSTATE, SQLERRM);
  END;

  -- ==========================================================================
  -- CAPTAÇÃO (antes de ter conta — casado pelo e-mail)
  -- ==========================================================================

  -- 6 · Lead
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 6, extract(epoch FROM ld.created_at), x.o, 'Captação',
           'Cadastro de lead' || coalesce(' — ' || ld.product_slug::text, ''),
           'Enviado em ' || to_char(ld.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'),
           x.perg, x.val, ld.created_at, 'formulário público — casado pelo e-mail', NULL, 'leads.leads'
      FROM leads.leads ld
      CROSS JOIN LATERAL (VALUES
        (1, 'Nome',     ld.full_name),
        (2, 'E-mail',   ld.email),
        (3, 'Telefone', ld.telefone),
        (4, 'Cargo',    ld.cargo::text)
      ) x(o, perg, val)
     WHERE lower(ld.email) = v_email AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(6, 'Captação', 'Cadastro de lead', 'leads.leads', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(6, 'Captação', 'Cadastro de lead', 'leads.leads', SQLSTATE, SQLERRM);
  END;

  -- 7 · Mini-quiz — perfil da empresa
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 7, 0, 0, 'Captação', 'Mini-quiz — perfil da empresa', NULL,
           pg_temp.rot('mini_quiz_perfil', kv.key), pg_temp.fmt(kv.val), mp.updated_at,
           'formulário público — casado pelo e-mail', mp.empresa, 'leads.mini_quiz_profile'
      FROM leads.leads ld
      JOIN leads.mini_quiz_profile mp ON mp.lead_id = ld.id
      CROSS JOIN LATERAL jsonb_each(to_jsonb(mp) - 'lead_id' - 'updated_at') kv(key, val)
     WHERE lower(ld.email) = v_email AND nullif(trim(pg_temp.fmt(kv.val)), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(7, 'Captação', 'Mini-quiz — perfil da empresa', 'leads.mini_quiz_profile', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(7, 'Captação', 'Mini-quiz — perfil da empresa', 'leads.mini_quiz_profile', SQLSTATE, SQLERRM);
  END;

  -- 8 · Mini-quiz — respostas (finalizadas; se não finalizou, as parciais)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 8, extract(epoch FROM s.created_at), coalesce(rt.ordem, 999), 'Captação',
           'Mini-quiz — respostas (' || to_char(s.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') || ')',
           rt.secao, coalesce(rt.rotulo, kv.key),
           pg_temp.fmt(kv.val) || CASE WHEN jsonb_typeof(kv.val) = 'number' THEN ' (escala de 1 a 5)' ELSE '' END,
           s.created_at, 'formulário público — casado pelo e-mail', NULL, 'leads.mini_quiz_submissions'
      FROM leads.leads ld
      JOIN leads.mini_quiz_submissions s ON s.lead_id = ld.id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(s.respostas) = 'object' THEN s.respostas ELSE '{}' END) kv(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'mini_quiz' AND rt.chave = kv.key
     WHERE lower(ld.email) = v_email;
    GET DIAGNOSTICS v_n = ROW_COUNT;

    INSERT INTO pg_temp.rel
    SELECT 8, 0, coalesce(rt.ordem, 999), 'Captação', 'Mini-quiz — respostas parciais (não finalizado)',
           rt.secao, coalesce(rt.rotulo, kv.key), pg_temp.fmt(kv.val), p.updated_at,
           'formulário público — casado pelo e-mail', NULL, 'leads.mini_quiz_progress'
      FROM leads.leads ld
      JOIN leads.mini_quiz_progress p ON p.lead_id = ld.id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(p.answers) = 'object' THEN p.answers ELSE '{}' END) kv(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'mini_quiz' AND rt.chave = kv.key
     WHERE lower(ld.email) = v_email
       AND NOT EXISTS (SELECT 1 FROM leads.mini_quiz_submissions s WHERE s.lead_id = ld.id);
    GET DIAGNOSTICS v_extra_n := ROW_COUNT;
    PERFORM pg_temp.nada(8, 'Captação', 'Mini-quiz — respostas', 'leads.mini_quiz_submissions', v_n + v_extra_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(8, 'Captação', 'Mini-quiz — respostas', 'leads.mini_quiz_submissions', SQLSTATE, SQLERRM);
  END;

  -- 9 · Checkout
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 9, extract(epoch FROM po.created_at), x.o, 'Captação', 'Checkout — dados do comprador',
           'Pedido de ' || to_char(po.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') || ' (' || po.status::text || ')',
           x.perg, x.val, po.created_at, 'formulário público — casado pelo e-mail', NULL, 'shared.payment_orders'
      FROM shared.payment_orders po
      CROSS JOIN LATERAL (VALUES
        (1, 'Nome',               po.buyer_name),
        (2, 'E-mail',             po.buyer_email),
        (3, 'CPF/CNPJ',           po.buyer_document),
        (4, 'Telefone',           po.buyer_phone),
        (5, 'Quantidade',         po.quantity::text),
        (6, 'Cupom',              po.coupon_code),
        (7, 'Forma de pagamento', po.payment_method::text)
      ) x(o, perg, val)
     WHERE (lower(po.buyer_email) = v_email OR po.granted_user_id = ANY(v_uids))
       AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;

    INSERT INTO pg_temp.rel
    SELECT 9, extract(epoch FROM po.created_at), 100, 'Captação', 'Checkout — perguntas da página de venda',
           'Pedido de ' || to_char(po.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'),
           pg_temp.rot('checkout', kv.key), pg_temp.fmt(kv.val), po.created_at,
           'formulário público — casado pelo e-mail', NULL, 'shared.payment_orders.lp_answers'
      FROM shared.payment_orders po
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(po.lp_answers) = 'object' THEN po.lp_answers ELSE '{}' END) kv(key, val)
     WHERE lower(po.buyer_email) = v_email OR po.granted_user_id = ANY(v_uids);
    GET DIAGNOSTICS v_extra_n := ROW_COUNT;
    PERFORM pg_temp.nada(9, 'Captação', 'Checkout', 'shared.payment_orders', v_n + v_extra_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(9, 'Captação', 'Checkout', 'shared.payment_orders', SQLSTATE, SQLERRM);
  END;

  -- ==========================================================================
  -- VANGUARD
  -- ==========================================================================

  -- 10 · Perfil da empresa (/perfil-empresa)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 10, 0, x.o, 'Vanguard', 'Perfil da empresa', NULL, x.perg, x.val, cd.updated_at,
           'empresa — o banco não registra qual membro preencheu', c.name, 'vanguard.company_data'
      FROM vanguard.company_data cd
      JOIN shared.companies c ON c.id = cd.company_id
      CROSS JOIN LATERAL (VALUES
        (1, 'Quais as principais dores do seu negócio hoje?', cd.main_pain_points),
        (2, 'O que você espera alcançar com o Vanguard?',     cd.vanguard_expectations)
      ) x(o, perg, val)
     WHERE cd.company_id = ANY(v_companies) AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(10, 'Vanguard', 'Perfil da empresa', 'vanguard.company_data', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(10, 'Vanguard', 'Perfil da empresa', 'vanguard.company_data', SQLSTATE, SQLERRM);
  END;

  -- 11 · Diagnóstico 360 (respostas são da EMPRESA: uma sessão por empresa)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 11, 0, coalesce(b.order_index, 0) * 1000 + coalesce(q.order_index, 0), 'Vanguard',
           coalesce(t.name, t.slug, 'Diagnóstico'),
           b.name, q.text, pg_temp.fmt(a.value), a.answered_at,
           CASE WHEN s.respondent_id = ANY(v_uids)
                THEN 'empresa — sessão aberta pela cliente; o banco não registra quem respondeu cada pergunta'
                ELSE 'empresa — sessão aberta por outro membro' END,
           c.name, 'vanguard.diagnostic_answers'
      FROM vanguard.diagnostic_sessions s
      JOIN vanguard.diagnostic_answers a ON a.session_id = s.id
      LEFT JOIN vanguard.diagnostic_questions q ON q.id = a.question_id
      LEFT JOIN vanguard.diagnostic_blocks b ON b.id = q.block_id
      LEFT JOIN vanguard.diagnostic_templates t ON t.id = coalesce(b.diagnostic_id, s.diagnostic_id)
      LEFT JOIN shared.companies c ON c.id = s.company_id
     WHERE s.company_id = ANY(v_companies) OR s.respondent_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(11, 'Vanguard', 'Diagnóstico 360', 'vanguard.diagnostic_answers', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(11, 'Vanguard', 'Diagnóstico 360', 'vanguard.diagnostic_answers', SQLSTATE, SQLERRM);
  END;

  -- 12 · Diagnóstico — materiais de evidência
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 12, 0, coalesce(rt.ordem, 999), 'Vanguard', 'Diagnóstico — materiais de evidência', rt.secao,
           coalesce(rt.rotulo, m.key),
           CASE m.val->>'type'
             WHEN 'uploaded'      THEN 'Enviado: ' || coalesce(m.val->>'fileName', m.val->>'fileUrl', '(arquivo)')
             WHEN 'not_available' THEN 'Não possui'
             ELSE pg_temp.fmt(m.val) END,
           s.updated_at, 'empresa — o banco não registra qual membro enviou', c.name,
           'vanguard.diagnostic_sessions.metadata'
      FROM vanguard.diagnostic_sessions s
      LEFT JOIN shared.companies c ON c.id = s.company_id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(s.metadata->'materialStatuses') = 'object'
                                         THEN s.metadata->'materialStatuses' ELSE '{}' END) m(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'material' AND rt.chave = m.key
     WHERE s.company_id = ANY(v_companies) OR s.respondent_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(12, 'Vanguard', 'Diagnóstico — materiais de evidência', 'vanguard.diagnostic_sessions', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(12, 'Vanguard', 'Diagnóstico — materiais de evidência', 'vanguard.diagnostic_sessions', SQLSTATE, SQLERRM);
  END;

  -- 13 · Planejamento — execução das ações do cronograma
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 13, extract(epoch FROM cs.session_date::timestamp),
           (CASE WHEN pp.key ~ '^\d+$' THEN pp.key::int ELSE 0 END) * 1000 + e.i,
           'Vanguard',
           'Planejamento — execução das ações (sessão de ' || to_char(cs.session_date, 'DD/MM/YYYY') || ')',
           'Fase ' || pp.key || coalesce(' — ' || (ff.f->>'nome'), ''),
           coalesce(ff.f->'execucoes'->>(e.i::int - 1), 'Ação ' || e.i),
           CASE jsonb_typeof(e.item)
             WHEN 'boolean' THEN CASE WHEN e.item = 'true'::jsonb THEN 'Concluída' ELSE 'Não concluída' END
             WHEN 'object'  THEN concat_ws(' · ',
                 CASE WHEN e.item->>'completed' = 'true' THEN 'Concluída' ELSE 'Não concluída' END,
                 nullif(trim(e.item->>'description'), ''),
                 (SELECT 'Arquivos: ' || string_agg(fl->>'name', ', ')
                    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(e.item->'files') = 'array'
                                                   THEN e.item->'files' ELSE '[]' END) fl),
                 CASE WHEN jsonb_typeof(e.item->'files') IS DISTINCT FROM 'array' AND e.item->>'file_name' IS NOT NULL
                      THEN 'Arquivo: ' || (e.item->>'file_name') END)
             ELSE pg_temp.fmt(e.item) END,
           pg_temp.ts(e.item->>'completed_at'),
           'empresa — o banco não registra qual membro preencheu', c.name,
           'public.consulting_sessions.planning_progress'
      FROM public.consulting_sessions cs
      LEFT JOIN shared.companies c ON c.id = cs.company_id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(cs.planning_progress) = 'object'
                                         THEN cs.planning_progress ELSE '{}' END) pp(key, val)
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(pp.val) = 'array'
                                                   THEN pp.val ELSE '[]' END) WITH ORDINALITY e(item, i)
      LEFT JOIN LATERAL (
        SELECT fz AS f
          FROM jsonb_array_elements(CASE WHEN jsonb_typeof(cs.implementation_timeline->'report'->'fases') = 'array'
                                         THEN cs.implementation_timeline->'report'->'fases' ELSE '[]' END) fz
         WHERE fz->>'fase' = pp.key
         LIMIT 1) ff ON true
     WHERE cs.company_id = ANY(v_companies)
       AND e.item <> 'false'::jsonb;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(13, 'Vanguard', 'Planejamento — execução das ações', 'public.consulting_sessions', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(13, 'Vanguard', 'Planejamento — execução das ações', 'public.consulting_sessions', SQLSTATE, SQLERRM);
  END;

  -- 14 · Evidências de execução dos KRs
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 14, 0, coalesce(k.kr_number, 0) * 1000 + coalesce(k.action_index, 0), 'Vanguard',
           'Evidências de execução dos KRs', 'KR ' || k.kr_number,
           coalesce(k.action_title, 'Ação ' || (k.action_index + 1)),
           concat_ws(' · ', nullif(trim(k.evidence_note), ''),
                     'Arquivo: ' || k.evidence_file_name,
                     'Status da revisão: ' || k.evidence_status::text),
           k.evidence_submitted_at, 'empresa — o banco não registra qual membro enviou', c.name,
           'vanguard.kr_evidence_review'
      FROM vanguard.kr_evidence_review k
      LEFT JOIN shared.companies c ON c.id = k.company_id
     WHERE k.company_id = ANY(v_companies)
       AND (k.evidence_submitted_at IS NOT NULL
            OR nullif(trim(k.evidence_note), '') IS NOT NULL
            OR k.evidence_file_name IS NOT NULL);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(14, 'Vanguard', 'Evidências de execução dos KRs', 'vanguard.kr_evidence_review', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(14, 'Vanguard', 'Evidências de execução dos KRs', 'vanguard.kr_evidence_review', SQLSTATE, SQLERRM);
  END;

  -- 15 · Pesquisas NPS
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 15, extract(epoch FROM n.created_at), x.o, 'Vanguard',
           'Pesquisa NPS — ' || CASE coalesce(n.survey_type::text, 'consulting')
                                  WHEN 'consulting'    THEN 'consultoria (devolutiva)'
                                  WHEN 'monitoria'     THEN 'monitoria'
                                  WHEN 'reuniao_final' THEN 'reunião final'
                                  ELSE replace(n.survey_type::text, 'okr_', 'KR ') END,
           'Respondida em ' || to_char(n.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'),
           x.perg, x.val, n.created_at, 'a própria cliente', c.name, 'vanguard.nps_surveys'
      FROM vanguard.nps_surveys n
      LEFT JOIN shared.companies c ON c.id = n.company_id
      CROSS JOIN LATERAL (VALUES
        (1, CASE WHEN n.survey_type::text = 'monitoria'
                   THEN 'Em uma escala de 0 a 10, qual a probabilidade de você indicar esta monitoria para um amigo?'
                 WHEN n.survey_type::text = 'reuniao_final'
                   THEN 'Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega após concluir todo o ciclo?'
                 WHEN n.survey_type::text LIKE 'okr\_%'
                   THEN 'Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega após executar o KR ' || substr(n.survey_type::text, 5) || '?'
                 ELSE 'Em uma escala de 0 a 10, qual a probabilidade de você indicar a consultoria do Vanguard para um amigo ou colega?' END,
            n.program_indication::text),
        (2, CASE WHEN n.survey_type::text = 'reuniao_final'
                   THEN 'Em uma escala de 0 a 10, o quão satisfeito você ficou com a reunião final de fechamento do ciclo da consultoria?'
                 WHEN n.survey_type::text LIKE 'okr\_%'
                   THEN 'Em uma escala de 0 a 10, o quão satisfeito você ficou com o processo de execução do KR ' || substr(n.survey_type::text, 5) || '?'
                 ELSE 'Em uma escala de 0 a 10, o quão satisfeito você ficou com a consultoria que recebeu?' END,
            n.consultoria::text),
        (3, CASE WHEN n.survey_type::text = 'monitoria'
                   THEN 'O que mais te ajudou ou fez sentido para você nessa aula?'
                 ELSE 'Gostaria de deixar alguma sugestão, elogio ou feedback sobre a consultoria?' END,
            n.feedback),
        (4, 'Você ficou ou continuou com alguma dúvida após a aula? Se sim, fique à vontade para perguntar.',
            n.feedback_extra)
      ) x(o, perg, val)
     WHERE n.user_id = ANY(v_uids) AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(15, 'Vanguard', 'Pesquisas NPS', 'vanguard.nps_surveys', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(15, 'Vanguard', 'Pesquisas NPS', 'vanguard.nps_surveys', SQLSTATE, SQLERRM);
  END;

  -- 16 · Trilhas — respostas às perguntas das aulas (atuais + apagadas por reset)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 16, 0, coalesce(mo.sort_order, 0) * 1000000 + coalesce(au.sort_order, 0) * 1000 + coalesce(q.order_index, 0),
           'Vanguard', 'Trilhas — perguntas das aulas', concat_ws(' › ', mo.title, au.title),
           coalesce(q.text, '(pergunta removida)'), pg_temp.fmt(tr.value), tr.created_at,
           'a própria cliente', NULL, 'vanguard.trilhas_responses'
      FROM vanguard.trilhas_responses tr
      LEFT JOIN vanguard.trilhas_questions q ON q.id = tr.question_id
      LEFT JOIN vanguard.trilha_aulas au ON au.id = q.aula_id
      LEFT JOIN vanguard.trilha_modulos mo ON mo.id = au.module_id
     WHERE tr.user_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(16, 'Vanguard', 'Trilhas — perguntas das aulas', 'vanguard.trilhas_responses', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(16, 'Vanguard', 'Trilhas — perguntas das aulas', 'vanguard.trilhas_responses', SQLSTATE, SQLERRM);
  END;

  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 16, 1, coalesce(mo.sort_order, 0) * 1000000 + coalesce(au.sort_order, 0) * 1000 + coalesce(q.order_index, 0),
           'Vanguard', 'Trilhas — respostas apagadas por reset', concat_ws(' › ', mo.title, au.title),
           coalesce(q.text, '(pergunta removida)'), pg_temp.fmt(ar.value), ar.created_at,
           'a própria cliente — apagada por reset em '
             || to_char(ar.reset_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY')
             || coalesce(' (' || nullif(trim(ar.reset_reason), '') || ')', ''),
           NULL, 'vanguard.trilhas_responses_archive'
      FROM vanguard.trilhas_responses_archive ar
      LEFT JOIN vanguard.trilhas_questions q ON q.id = ar.question_id
      LEFT JOIN vanguard.trilha_aulas au ON au.id = q.aula_id
      LEFT JOIN vanguard.trilha_modulos mo ON mo.id = au.module_id
     WHERE ar.user_id = ANY(v_uids);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(16, 'Vanguard', 'Trilhas — respostas apagadas por reset', 'vanguard.trilhas_responses_archive', SQLSTATE, SQLERRM);
  END;

  -- 17 · Trilhas — comentários e notas das aulas
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 17, 0, coalesce(mo.sort_order, 0) * 1000 + coalesce(au.sort_order, 0), 'Vanguard',
           'Trilhas — comentários nas aulas', concat_ws(' › ', mo.title, au.title),
           'Comentário', cm.content, cm.created_at, 'a própria cliente', NULL, 'vanguard.trilha_aula_comments'
      FROM vanguard.trilha_aula_comments cm
      LEFT JOIN vanguard.trilha_aulas au ON au.id = cm.aula_id
      LEFT JOIN vanguard.trilha_modulos mo ON mo.id = au.module_id
     WHERE cm.user_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;

    INSERT INTO pg_temp.rel
    SELECT 17, 1, coalesce(mo.sort_order, 0) * 1000 + coalesce(au.sort_order, 0), 'Vanguard',
           'Trilhas — avaliação das aulas', concat_ws(' › ', mo.title, au.title),
           'Nota da aula', rt.rating::text || ' estrela(s)', rt.created_at, 'a própria cliente', NULL,
           'vanguard.trilha_aula_ratings'
      FROM vanguard.trilha_aula_ratings rt
      LEFT JOIN vanguard.trilha_aulas au ON au.id = rt.aula_id
      LEFT JOIN vanguard.trilha_modulos mo ON mo.id = au.module_id
     WHERE rt.user_id = ANY(v_uids);
    GET DIAGNOSTICS v_extra_n := ROW_COUNT;
    PERFORM pg_temp.nada(17, 'Vanguard', 'Trilhas — comentários e notas', 'vanguard.trilha_aula_comments/ratings', v_n + v_extra_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(17, 'Vanguard', 'Trilhas — comentários e notas', 'vanguard.trilha_aula_comments/ratings', SQLSTATE, SQLERRM);
  END;

  -- 18 · Auditoria de marca
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 18, extract(epoch FROM b.created_at), x.o, 'Vanguard',
           'Auditoria de marca (' || to_char(b.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') || ')',
           'Dados informados', x.perg, x.val, b.created_at,
           CASE WHEN b.user_id = ANY(v_uids) THEN 'a própria cliente' ELSE 'empresa — preenchida por outro membro' END,
           c.name, 'vanguard.brand_audit_sessions'
      FROM vanguard.brand_audit_sessions b
      LEFT JOIN shared.companies c ON c.id = b.company_id
      CROSS JOIN LATERAL (VALUES
        (1, 'Instagram',         b.instagram_username),
        (2, 'Site',              b.website_url),
        (3, 'Segmento',          b.segment::text),
        (4, 'Produto principal', b.main_product)
      ) x(o, perg, val)
     WHERE (b.user_id = ANY(v_uids) OR b.company_id = ANY(v_companies))
       AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;

    INSERT INTO pg_temp.rel
    SELECT 18, extract(epoch FROM b.created_at), 100 + coalesce(rt.ordem, 999), 'Vanguard',
           'Auditoria de marca (' || to_char(b.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') || ')',
           coalesce(rt.secao, 'Indicadores'), coalesce(rt.rotulo, a.key), pg_temp.fmt(a.val), b.created_at,
           CASE WHEN b.user_id = ANY(v_uids) THEN 'a própria cliente' ELSE 'empresa — preenchida por outro membro' END,
           c.name, 'vanguard.brand_audit_sessions.answers'
      FROM vanguard.brand_audit_sessions b
      LEFT JOIN shared.companies c ON c.id = b.company_id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(b.answers) = 'object' THEN b.answers ELSE '{}' END) a(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'brand_audit' AND rt.chave = a.key
     WHERE b.user_id = ANY(v_uids) OR b.company_id = ANY(v_companies);
    GET DIAGNOSTICS v_extra_n := ROW_COUNT;
    PERFORM pg_temp.nada(18, 'Vanguard', 'Auditoria de marca', 'vanguard.brand_audit_sessions', v_n + v_extra_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(18, 'Vanguard', 'Auditoria de marca', 'vanguard.brand_audit_sessions', SQLSTATE, SQLERRM);
  END;

  -- 19 · Agendamento de consultoria em evento (formulário público)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 19, extract(epoch FROM e.created_at), x.o, 'Vanguard', 'Agendamento de consultoria em evento',
           'Evento de ' || e.event_date::text, x.perg, x.val, e.created_at,
           'formulário público — casado pelo e-mail', e.company_name, 'public.event_consultation_bookings'
      FROM public.event_consultation_bookings e
      CROSS JOIN LATERAL (VALUES
        (1, 'Nome',               e.client_name),
        (2, 'Empresa',            e.company_name),
        (3, 'E-mail',             e.client_email),
        (4, 'Telefone',           e.client_phone),
        (5, 'Faturamento mensal', e.monthly_revenue::text),
        (6, 'Principal dor',      e.pain_point)
      ) x(o, perg, val)
     WHERE lower(e.client_email) = v_email AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(19, 'Vanguard', 'Agendamento de consultoria em evento', 'public.event_consultation_bookings', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(19, 'Vanguard', 'Agendamento de consultoria em evento', 'public.event_consultation_bookings', SQLSTATE, SQLERRM);
  END;

  -- ==========================================================================
  -- CORE
  -- ==========================================================================

  -- 20 · Imersão — líderes que ela cadastrou
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 20, 0, extract(epoch FROM lc.added_at), 'CORE', 'Imersão — líderes cadastrados', NULL,
           'Líder: ' || lc.full_name,
           concat_ws(' · ', 'E-mail: ' || lc.email, 'Telefone: ' || lc.phone,
                     'Pilares: ' || array_to_string(lc.cargo, ', '),
                     CASE WHEN lc.removed_at IS NOT NULL THEN 'removido depois' END),
           lc.added_at, 'a própria cliente', c.name, 'core.leader_contacts'
      FROM core.leader_contacts lc
      JOIN core.engagements e ON e.id = lc.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
     WHERE lc.added_by = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(20, 'CORE', 'Imersão — líderes cadastrados', 'core.leader_contacts', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(20, 'CORE', 'Imersão — líderes cadastrados', 'core.leader_contacts', SQLSTATE, SQLERRM);
  END;

  -- 21 · Imersão — documentos que ela enviou (ou marcou "não possui")
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 21, 0, coalesce(rt.ordem, 999), 'CORE', 'Imersão — documentos', NULL,
           coalesce(rt.rotulo, d.slot::text),
           CASE WHEN d.analysis_status::text = 'not_available' THEN 'Não possui este documento'
                ELSE 'Arquivo: ' || coalesce(d.file_name, d.file_path, '(sem nome)') END
             || coalesce(' · Observação: ' || nullif(trim(d.notes), ''), ''),
           coalesce(d.uploaded_at, d.created_at), 'a própria cliente', c.name, 'core.onboarding_documents'
      FROM core.onboarding_documents d
      JOIN core.engagements e ON e.id = d.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'core_doc_slot' AND rt.chave = d.slot::text
     WHERE d.uploaded_by = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(21, 'CORE', 'Imersão — documentos', 'core.onboarding_documents', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(21, 'CORE', 'Imersão — documentos', 'core.onboarding_documents', SQLSTATE, SQLERRM);
  END;

  -- 22 · Imersão — termo de alinhamento assinado por ela
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 22, 0, 0, 'CORE', 'Imersão — termo de alinhamento', NULL, 'Termo de alinhamento',
           'Assinado (ciente das cláusulas)', a.signed_at, 'a própria cliente', c.name,
           'core.artifacts[termo_alinhamento]'
      FROM core.artifacts a
      JOIN core.cycles cy ON cy.id = a.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
     WHERE a.artifact_type::text = 'termo_alinhamento' AND a.signed_by = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(22, 'CORE', 'Imersão — termo de alinhamento', 'core.artifacts', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(22, 'CORE', 'Imersão — termo de alinhamento', 'core.artifacts', SQLSTATE, SQLERRM);
  END;

  -- 23 · Diagnóstico — checklist de maturidade
  --      answers = respostas do(s) dono(s); leaderAnswers[user_id] = respostas como líder.
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 23, 0, coalesce(rt.ordem, 999), 'CORE', 'Diagnóstico — checklist de maturidade (visão do dono)',
           rt.secao, coalesce(rt.rotulo, kv.key),
           concat_ws(' · ', 'Nota: ' || (kv.val->>'score'),
                     'Tem evidência: ' || CASE kv.val->>'hasEvidence' WHEN 'true' THEN 'sim' WHEN 'false' THEN 'não' END,
                     'Justificativa: ' || nullif(trim(kv.val->>'justification'), '')),
           a.updated_at,
           CASE WHEN e.owner_user_id = ANY(v_uids)
                THEN 'dona do engajamento (co-donos da empresa também podem editar)'
                ELSE 'co-dono da empresa — o banco não registra quem preencheu' END,
           c.name, 'core.artifacts[checklist_maturidade].answers'
      FROM core.artifacts a
      JOIN core.cycles cy ON cy.id = a.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(a.content->'answers') = 'object'
                                         THEN a.content->'answers' ELSE '{}' END) kv(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'checklist_maturidade' AND rt.chave = kv.key
     WHERE a.artifact_type::text = 'checklist_maturidade'
       AND (e.company_id = ANY(v_companies) OR e.owner_user_id = ANY(v_uids));
    GET DIAGNOSTICS v_n = ROW_COUNT;

    INSERT INTO pg_temp.rel
    SELECT 23, 1, coalesce(rt.ordem, 999), 'CORE', 'Diagnóstico — checklist de maturidade (como líder)',
           rt.secao, coalesce(rt.rotulo, kv.key),
           concat_ws(' · ', 'Nota: ' || (kv.val->>'score'),
                     'Tem evidência: ' || CASE kv.val->>'hasEvidence' WHEN 'true' THEN 'sim' WHEN 'false' THEN 'não' END,
                     'Justificativa: ' || nullif(trim(kv.val->>'justification'), '')),
           a.updated_at, 'a própria cliente', c.name, 'core.artifacts[checklist_maturidade].leaderAnswers'
      FROM core.artifacts a
      JOIN core.cycles cy ON cy.id = a.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
      CROSS JOIN LATERAL unnest(v_uids) u(uid)
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(a.content->'leaderAnswers'->(u.uid::text)) = 'object'
                                         THEN a.content->'leaderAnswers'->(u.uid::text) ELSE '{}' END) kv(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'checklist_maturidade' AND rt.chave = kv.key
     WHERE a.artifact_type::text = 'checklist_maturidade';
    GET DIAGNOSTICS v_extra_n := ROW_COUNT;
    v_n := v_n + v_extra_n;

    INSERT INTO pg_temp.rel
    SELECT 23, 2, 0, 'CORE', 'Diagnóstico — checklist de maturidade (visão do dono)', 'Justificativas por pilar',
           'Justificativa do pilar ' || kv.key, pg_temp.fmt(kv.val), a.updated_at,
           'dono(s) da empresa — o banco não registra quem preencheu', c.name,
           'core.artifacts[checklist_maturidade].pilarJustifications'
      FROM core.artifacts a
      JOIN core.cycles cy ON cy.id = a.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(a.content->'pilarJustifications') = 'object'
                                         THEN a.content->'pilarJustifications' ELSE '{}' END) kv(key, val)
     WHERE a.artifact_type::text = 'checklist_maturidade'
       AND (e.company_id = ANY(v_companies) OR e.owner_user_id = ANY(v_uids))
       AND nullif(trim(pg_temp.fmt(kv.val)), '') IS NOT NULL;
    GET DIAGNOSTICS v_extra_n := ROW_COUNT;
    PERFORM pg_temp.nada(23, 'CORE', 'Diagnóstico — checklist de maturidade', 'core.artifacts', v_n + v_extra_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(23, 'CORE', 'Diagnóstico — checklist de maturidade', 'core.artifacts', SQLSTATE, SQLERRM);
  END;

  -- 24 · Execução — checklists de tarefas (dono ou consultor marcam)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 24, 0, coalesce(p.week_number, 0), 'CORE', 'Execução — checklists de tarefas',
           concat_ws(' · ', p.pilar::text, 'semana ' || p.week_number),
           coalesce(p.title, kv.key), pg_temp.fmt(kv.val), a.updated_at,
           'dono ou consultor — o banco não registra quem marcou', c.name, 'core.artifacts[task_checklists]'
      FROM core.artifacts a
      JOIN core.cycles cy ON cy.id = a.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(a.content->'byTask') = 'object'
                                         THEN a.content->'byTask' ELSE '{}' END) kv(key, val)
      LEFT JOIN core.plan_action_progress p ON p.id::text = kv.key
     WHERE a.artifact_type::text = 'task_checklists'
       AND (e.company_id = ANY(v_companies) OR e.owner_user_id = ANY(v_uids));
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(24, 'CORE', 'Execução — checklists de tarefas', 'core.artifacts', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(24, 'CORE', 'Execução — checklists de tarefas', 'core.artifacts', SQLSTATE, SQLERRM);
  END;

  -- 25 · Execução — evidências das ações do plano (dono ou líder enviam)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 25, 0, coalesce(p.week_number, 0), 'CORE', 'Execução — evidências das ações do plano',
           concat_ws(' · ', p.pilar::text, 'semana ' || p.week_number), p.title,
           concat_ws(' · ', nullif(trim(p.evidence_note), ''),
                     'Link: ' || nullif(trim(p.evidence_url), ''),
                     'Arquivos: ' || nullif(array_to_string(p.evidence_file_paths, ', '), ''),
                     'Status da revisão: ' || p.evidence_status::text),
           coalesce(p.evidence_submitted_at, p.completed_at),
           'dono ou líder da empresa — o banco não registra quem enviou', c.name, 'core.plan_action_progress'
      FROM core.plan_action_progress p
      JOIN core.cycles cy ON cy.id = p.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
     WHERE (e.company_id = ANY(v_companies) OR e.owner_user_id = ANY(v_uids))
       AND (p.evidence_submitted_at IS NOT NULL
            OR nullif(trim(p.evidence_note), '') IS NOT NULL
            OR nullif(trim(p.evidence_url), '') IS NOT NULL
            OR coalesce(cardinality(p.evidence_file_paths), 0) > 0);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(25, 'CORE', 'Execução — evidências das ações do plano', 'core.plan_action_progress', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(25, 'CORE', 'Execução — evidências das ações do plano', 'core.plan_action_progress', SQLSTATE, SQLERRM);
  END;

  -- 26 · Execução — medições de KPI feitas por ela
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 26, 0, extract(epoch FROM k.measured_at), 'CORE', 'Execução — medições de KPI', k.pilar::text, k.kpi_name,
           concat_ws(' · ', k.value::text || coalesce(' ' || k.unit, ''),
                     'Meta: ' || k.target_value::text,
                     'Obs.: ' || nullif(trim(k.note), '')),
           k.measured_at, 'a própria cliente', c.name, 'core.kpi_measurements'
      FROM core.kpi_measurements k
      JOIN core.cycles cy ON cy.id = k.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
     WHERE k.measured_by = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(26, 'CORE', 'Execução — medições de KPI', 'core.kpi_measurements', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(26, 'CORE', 'Execução — medições de KPI', 'core.kpi_measurements', SQLSTATE, SQLERRM);
  END;

  -- 27 · Consolidação — NPS do ciclo
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 27, extract(epoch FROM n.created_at), x.o, 'CORE', 'Consolidação — NPS do ciclo',
           'Respondida em ' || to_char(n.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'),
           x.perg, x.val, n.created_at, 'a própria cliente', c.name, 'core.nps_responses'
      FROM core.nps_responses n
      JOIN core.cycles cy ON cy.id = n.cycle_id
      JOIN core.engagements e ON e.id = cy.engagement_id
      LEFT JOIN shared.companies c ON c.id = e.company_id
      CROSS JOIN LATERAL (VALUES
        (1, 'Em uma escala de 0 a 10, o quanto você recomendaria o CORE?', n.score::text),
        (2, 'Comentário (opcional)',                                        n.comment)
      ) x(o, perg, val)
     WHERE n.respondent_user_id = ANY(v_uids) AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(27, 'CORE', 'Consolidação — NPS do ciclo', 'core.nps_responses', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(27, 'CORE', 'Consolidação — NPS do ciclo', 'core.nps_responses', SQLSTATE, SQLERRM);
  END;

  -- ==========================================================================
  -- ACADEMIA DO GESTOR
  -- ==========================================================================

  -- 30 · Diagnóstico
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 30, 0, coalesce(bl.order_index, 0) * 1000 + coalesce(pg.order_index, 0), 'Academia do Gestor',
           'Diagnóstico', bl.title, coalesce(pg.text, '(pergunta removida)'), pg_temp.fmt(r.value), r.answered_at,
           'a própria cliente', c.name, 'academia.diagnostico_respostas'
      FROM academia.diagnostico_sessoes s
      JOIN academia.diagnostico_respostas r ON r.sessao_id = s.id
      LEFT JOIN academia.diagnostico_perguntas pg ON pg.id = r.pergunta_id
      LEFT JOIN academia.diagnostico_blocos bl ON bl.id = pg.bloco_id
      LEFT JOIN shared.companies c ON c.id = s.company_id
     WHERE s.user_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(30, 'Academia do Gestor', 'Diagnóstico', 'academia.diagnostico_respostas', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(30, 'Academia do Gestor', 'Diagnóstico', 'academia.diagnostico_respostas', SQLSTATE, SQLERRM);
  END;

  -- 31 · Provas, quizzes e atividades
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 31, extract(epoch FROM coalesce(t.started_at, t.submitted_at)), coalesce(q.order_index, 0),
           'Academia do Gestor',
           'Avaliação: ' || coalesce(av.title, '(sem título)') || coalesce(' (' || av.kind::text || ')', ''),
           'Tentativa ' || t.attempt_number || ' — ' || t.status::text,
           coalesce(q.text, '(questão removida)'), pg_temp.fmt(r.value), coalesce(r.answered_at, t.submitted_at),
           'a própria cliente', c.name, 'academia.respostas'
      FROM academia.tentativas t
      JOIN academia.respostas r ON r.tentativa_id = t.id
      LEFT JOIN academia.questoes q ON q.id = r.questao_id
      LEFT JOIN academia.avaliacoes av ON av.id = t.avaliacao_id
      LEFT JOIN shared.companies c ON c.id = t.company_id
     WHERE t.user_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(31, 'Academia do Gestor', 'Provas e atividades', 'academia.respostas', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(31, 'Academia do Gestor', 'Provas e atividades', 'academia.respostas', SQLSTATE, SQLERRM);
  END;

  -- ==========================================================================
  -- MAESTRO / ATLAS / PULSO
  -- ==========================================================================

  -- 40 · Maestro — atividades (última versão de cada; 'skipped' = disse que não tem o dado)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 40, coalesce(s.day, 0) * 1000 + coalesce(s.bloco_id, 0), 0, 'Maestro',
           'Atividade: ' || s.activity_key, NULL,
           CASE WHEN kv.key IS NULL THEN '(atividade)' ELSE pg_temp.rot('maestro', s.activity_key || '.' || kv.key) END,
           CASE WHEN s.status = 'skipped' THEN 'Pulou — informou que não tem esses dados'
                ELSE pg_temp.fmt(kv.val) END,
           s.created_at,
           'a própria cliente' || CASE WHEN s.n_versoes > 1 THEN ' — última de ' || s.n_versoes || ' versões enviadas' ELSE '' END,
           c.name, 'maestro.activity_submissions'
      FROM (SELECT DISTINCT ON (a.activity_key) a.*, count(*) OVER (PARTITION BY a.activity_key) AS n_versoes
              FROM maestro.activity_submissions a
             WHERE a.user_id = ANY(v_uids) AND a.status IN ('completed', 'skipped')
             ORDER BY a.activity_key, a.created_at DESC) s
      LEFT JOIN shared.companies c ON c.id = s.company_id
      LEFT JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(s.input) = 'object' THEN s.input ELSE '{}' END) kv(key, val) ON true
     WHERE s.status = 'skipped' OR kv.key IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(40, 'Maestro', 'Atividades', 'maestro.activity_submissions', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(40, 'Maestro', 'Atividades', 'maestro.activity_submissions', SQLSTATE, SQLERRM);
  END;

  -- 41 · Atlas — atividades (última versão de cada)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 41, coalesce(s.day, 0) * 1000 + coalesce(ad.order_in_block, 0), coalesce(rt.ordem, 999), 'Atlas',
           'Atividade: ' || coalesce(ad.title, s.activity_key), NULL,
           pg_temp.rot('atlas', s.activity_key || '.' || kv.key), pg_temp.fmt(kv.val), s.created_at,
           'a própria cliente' || CASE WHEN s.n_versoes > 1 THEN ' — última de ' || s.n_versoes || ' versões enviadas' ELSE '' END,
           NULL, 'atlas.activity_submissions'
      FROM (SELECT DISTINCT ON (a.activity_key) a.*, count(*) OVER (PARTITION BY a.activity_key) AS n_versoes
              FROM atlas.activity_submissions a
             WHERE a.user_id = ANY(v_uids)
             ORDER BY a.activity_key, a.created_at DESC) s
      LEFT JOIN atlas.activity_definitions ad ON ad.activity_key = s.activity_key
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(s.input) = 'object' THEN s.input ELSE '{}' END) kv(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'atlas' AND rt.chave = s.activity_key || '.' || kv.key;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(41, 'Atlas', 'Atividades', 'atlas.activity_submissions', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(41, 'Atlas', 'Atividades', 'atlas.activity_submissions', SQLSTATE, SQLERRM);
  END;

  -- 42 · Pulso — atividades (última versão de cada)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 42, coalesce(s.day, 0) * 1000 + coalesce(ad.order_in_block, 0), coalesce(rt.ordem, 999), 'Pulso',
           'Atividade: ' || coalesce(ad.title, s.activity_key), NULL,
           pg_temp.rot('salus', s.activity_key || '.' || kv.key), pg_temp.fmt(kv.val), s.created_at,
           'a própria cliente' || CASE WHEN s.n_versoes > 1 THEN ' — última de ' || s.n_versoes || ' versões enviadas' ELSE '' END,
           NULL, 'salus.activity_submissions'
      FROM (SELECT DISTINCT ON (a.activity_key) a.*, count(*) OVER (PARTITION BY a.activity_key) AS n_versoes
              FROM salus.activity_submissions a
             WHERE a.user_id = ANY(v_uids)
             ORDER BY a.activity_key, a.created_at DESC) s
      LEFT JOIN salus.activity_definitions ad ON ad.activity_key = s.activity_key
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(s.input) = 'object' THEN s.input ELSE '{}' END) kv(key, val)
      LEFT JOIN pg_temp.rotulos rt ON rt.fonte = 'salus' AND rt.chave = s.activity_key || '.' || kv.key;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(42, 'Pulso', 'Atividades', 'salus.activity_submissions', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(42, 'Pulso', 'Atividades', 'salus.activity_submissions', SQLSTATE, SQLERRM);
  END;

  -- 43 · Maestro / Atlas / Pulso — versões apagadas por reset do admin
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 43, extract(epoch FROM ar.reset_at), 0, 'Maestro', 'Atividades apagadas por reset: ' || ar.activity_key, NULL,
           pg_temp.rot('maestro', ar.activity_key || '.' || kv.key), pg_temp.fmt(kv.val), ar.created_at,
           'a própria cliente — apagada por reset em ' || to_char(ar.reset_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'),
           NULL, 'maestro.activity_submissions_archive'
      FROM maestro.activity_submissions_archive ar
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(ar.input) = 'object' THEN ar.input ELSE '{}' END) kv(key, val)
     WHERE ar.user_id = ANY(v_uids);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(43, 'Maestro', 'Atividades apagadas por reset', 'maestro.activity_submissions_archive', SQLSTATE, SQLERRM);
  END;
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 43, extract(epoch FROM ar.reset_at), 0, 'Atlas', 'Atividades apagadas por reset: ' || ar.activity_key, NULL,
           pg_temp.rot('atlas', ar.activity_key || '.' || kv.key), pg_temp.fmt(kv.val), ar.created_at,
           'a própria cliente — apagada por reset em ' || to_char(ar.reset_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'),
           NULL, 'atlas.activity_submissions_archive'
      FROM atlas.activity_submissions_archive ar
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(ar.input) = 'object' THEN ar.input ELSE '{}' END) kv(key, val)
     WHERE ar.user_id = ANY(v_uids);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(43, 'Atlas', 'Atividades apagadas por reset', 'atlas.activity_submissions_archive', SQLSTATE, SQLERRM);
  END;
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 43, extract(epoch FROM ar.reset_at), 0, 'Pulso', 'Atividades apagadas por reset: ' || ar.activity_key, NULL,
           pg_temp.rot('salus', ar.activity_key || '.' || kv.key), pg_temp.fmt(kv.val), ar.created_at,
           'a própria cliente — apagada por reset em ' || to_char(ar.reset_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY'),
           NULL, 'salus.activity_submissions_archive'
      FROM salus.activity_submissions_archive ar
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(ar.input) = 'object' THEN ar.input ELSE '{}' END) kv(key, val)
     WHERE ar.user_id = ANY(v_uids);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(43, 'Pulso', 'Atividades apagadas por reset', 'salus.activity_submissions_archive', SQLSTATE, SQLERRM);
  END;

  -- 44 · Maestro — produtos cadastrados
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 44, 0, x.o, 'Maestro', 'Produtos cadastrados', p.name, x.perg, x.val, p.updated_at,
           CASE WHEN p.user_id = ANY(v_uids) THEN 'a própria cliente' ELSE 'empresa — cadastrado por outro membro' END,
           c.name, 'maestro.products'
      FROM maestro.products p
      LEFT JOIN shared.companies c ON c.id = p.company_id
      CROSS JOIN LATERAL (VALUES
        (1, 'Nome',              p.name),
        (2, 'Descrição',         p.description),
        (3, 'Ticket médio',      p.average_ticket::text),
        (4, 'Produto principal', CASE WHEN p.is_primary THEN 'sim' ELSE 'não' END)
      ) x(o, perg, val)
     WHERE (p.user_id = ANY(v_uids) OR p.company_id = ANY(v_companies))
       AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(44, 'Maestro', 'Produtos cadastrados', 'maestro.products', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(44, 'Maestro', 'Produtos cadastrados', 'maestro.products', SQLSTATE, SQLERRM);
  END;

  -- 45 · Cadastros antigos (congelados na migração para o cadastro único)
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 45, 0, 0, 'Maestro', 'Cadastro antigo (em quarentena desde 13/07/2026)', NULL, pg_temp.rot('campo', kv.key), pg_temp.fmt(kv.val),
           bp.updated_at, 'a própria cliente', bp.company_name, 'quarantine._maestro_business_profiles_brl223_20260713'
      FROM quarantine._maestro_business_profiles_brl223_20260713 bp
      CROSS JOIN LATERAL jsonb_each(to_jsonb(bp) - 'user_id' - 'created_at' - 'updated_at' - 'profile_edits_used') kv(key, val)
     WHERE bp.user_id = ANY(v_uids) AND nullif(trim(pg_temp.fmt(kv.val)), '') IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(45, 'Maestro', 'Cadastro antigo (congelado)', 'quarantine._maestro_business_profiles_brl223_20260713', SQLSTATE, SQLERRM);
  END;
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 45, 1, 0, 'Atlas', 'Cadastro antigo (congelado)', NULL, pg_temp.rot('campo', kv.key), pg_temp.fmt(kv.val),
           bp.updated_at, 'a própria cliente', bp.company_name, 'atlas.business_profiles'
      FROM atlas.business_profiles bp
      CROSS JOIN LATERAL jsonb_each(to_jsonb(bp) - 'user_id' - 'created_at' - 'updated_at' - 'profile_edits_used') kv(key, val)
     WHERE bp.user_id = ANY(v_uids) AND nullif(trim(pg_temp.fmt(kv.val)), '') IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(45, 'Atlas', 'Cadastro antigo (congelado)', 'atlas.business_profiles', SQLSTATE, SQLERRM);
  END;
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 45, 2, 0, 'Pulso', 'Cadastro antigo (congelado)', NULL, pg_temp.rot('campo', kv.key), pg_temp.fmt(kv.val),
           bp.updated_at, 'a própria cliente', bp.company_name, 'salus.business_profiles'
      FROM salus.business_profiles bp
      CROSS JOIN LATERAL jsonb_each(to_jsonb(bp) - 'user_id' - 'created_at' - 'updated_at' - 'profile_edits_used') kv(key, val)
     WHERE bp.user_id = ANY(v_uids) AND nullif(trim(pg_temp.fmt(kv.val)), '') IS NOT NULL;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(45, 'Pulso', 'Cadastro antigo (congelado)', 'salus.business_profiles', SQLSTATE, SQLERRM);
  END;

  -- ==========================================================================
  -- MATCH
  -- ==========================================================================

  -- 50 · Perfil da empresa no Match
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 50, 0, x.o, 'Match', 'Perfil da empresa', NULL, x.perg, x.val, mp.updated_at,
           CASE WHEN mp.last_edited_by = ANY(v_uids) THEN 'a própria cliente (última edição)'
                ELSE 'empresa ou equipe — a última edição foi de outra pessoa' END,
           c.name, 'match.profiles'
      FROM match.profiles mp
      LEFT JOIN shared.companies c ON c.id = mp.company_id
      CROSS JOIN LATERAL (VALUES
        (1, 'Nome de exibição',   mp.display_name),
        (2, 'Pitch',              mp.pitch),
        (3, 'O que procura',      mp.looking_for::text),
        (4, 'Categorias',         array_to_string(mp.categories, ', ')),
        (5, 'WhatsApp de contato', mp.whatsapp_contact),
        (6, 'E-mail de contato',  mp.email_contact),
        (7, 'Site',               mp.website),
        (8, 'Instagram',          mp.instagram),
        (9, 'Local no Google',    mp.google_place_name)
      ) x(o, perg, val)
     WHERE mp.company_id = ANY(v_companies) AND nullif(trim(x.val), '') IS NOT NULL;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(50, 'Match', 'Perfil da empresa', 'match.profiles', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(50, 'Match', 'Perfil da empresa', 'match.profiles', SQLSTATE, SQLERRM);
  END;

  -- 51 · Produtos no Match
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 51, 0, coalesce(pp.sort_order, 0), 'Match', 'Produtos', NULL, pp.name,
           concat_ws(' · ', nullif(trim(pp.description), ''), 'Preço: ' || pp.price::text,
                     'Categoria: ' || pp.category::text, 'Link: ' || pp.external_url),
           pp.updated_at, 'empresa — o banco não registra quem cadastrou', c.name, 'match.profile_products'
      FROM match.profile_products pp
      JOIN match.profiles mp ON mp.id = pp.profile_id
      LEFT JOIN shared.companies c ON c.id = mp.company_id
     WHERE mp.company_id = ANY(v_companies);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(51, 'Match', 'Produtos', 'match.profile_products', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(51, 'Match', 'Produtos', 'match.profile_products', SQLSTATE, SQLERRM);
  END;

  -- 52 · Interesses enviados
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 52, 0, extract(epoch FROM i.created_at), 'Match', 'Interesses enviados', NULL, 'Interesse na empresa',
           coalesce(tc.name, i.to_company_id::text) || ' · status: ' || i.status::text, i.created_at,
           'a própria cliente', fc.name, 'match.interests'
      FROM match.interests i
      LEFT JOIN shared.companies tc ON tc.id = i.to_company_id
      LEFT JOIN shared.companies fc ON fc.id = i.from_company_id
     WHERE i.from_user_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(52, 'Match', 'Interesses enviados', 'match.interests', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(52, 'Match', 'Interesses enviados', 'match.interests', SQLSTATE, SQLERRM);
  END;

  -- 53 · Indicações de empresas
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 53, 0, extract(epoch FROM rc.created_at), 'Match', 'Indicações de empresas', NULL, 'Indicação',
           concat_ws(' · ', coalesce(tc.name, rc.target_name), 'Contato: ' || rc.target_contact,
                     'Nota: ' || nullif(trim(rc.note), '')),
           rc.created_at, 'a própria cliente', fc.name, 'match.company_recommendations'
      FROM match.company_recommendations rc
      LEFT JOIN shared.companies tc ON tc.id = rc.to_company_id
      LEFT JOIN shared.companies fc ON fc.id = rc.from_company_id
     WHERE rc.created_by = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(53, 'Match', 'Indicações de empresas', 'match.company_recommendations', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(53, 'Match', 'Indicações de empresas', 'match.company_recommendations', SQLSTATE, SQLERRM);
  END;

  -- 54 · Convites enviados
  BEGIN
    INSERT INTO pg_temp.rel
    SELECT 54, 0, extract(epoch FROM rf.created_at), 'Match', 'Convites enviados', NULL, 'Convidou',
           rf.invited_email || ' · status: ' || rf.status::text, rf.created_at, 'a própria cliente', NULL,
           'match.referrals'
      FROM match.referrals rf
     WHERE rf.referrer_user_id = ANY(v_uids);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    PERFORM pg_temp.nada(54, 'Match', 'Convites enviados', 'match.referrals', v_n);
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_temp.falha(54, 'Match', 'Convites enviados', 'match.referrals', SQLSTATE, SQLERRM);
  END;
END
$rel$;

-- ============================================================================
-- RESULTADO — uma linha por resposta.
-- Para um resumo (quantas respostas por formulário), troque este SELECT por:
--   SELECT produto, formulario, count(*) AS respostas, min(respondido_em), max(respondido_em)
--     FROM rel WHERE resposta NOT LIKE '(%' GROUP BY 1, 2 ORDER BY 1, 2;
-- ============================================================================
SELECT produto,
       formulario,
       secao,
       pergunta,
       resposta,
       to_char(respondido_em AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') AS respondido_em,
       autoria,
       empresa,
       origem
  FROM rel
 ORDER BY ord1, ordf, empresa NULLS FIRST, formulario, ord2, respondido_em NULLS LAST, pergunta;

ROLLBACK;
