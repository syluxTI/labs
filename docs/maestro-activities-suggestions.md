# MaestroIA — Atividades Interativas com IA por Bloco

Cada atividade usa IA (via Supabase Edge Function) para gerar algo **personalizado para o negócio do empresário**. O usuário fornece contexto real da empresa e a IA devolve material aplicável — não é quiz genérico, é ferramenta de trabalho.

Arquitetura: Frontend coleta inputs estruturados → Edge Function chama Claude/Gemini → retorna resultado formatado que o usuário pode salvar, copiar ou exportar.

---

## Bloco 3.1 — Fundamentos de IA

### Atividade 1: Diagnóstico de Maturidade em IA
**O que é:** Questionário rápido (5-8 perguntas) sobre o uso atual de IA na empresa. A IA analisa as respostas e gera um relatório de maturidade personalizado com nível (Iniciante / Em transição / Operando), pontos fortes, gaps e as 3 primeiras ações recomendadas.

**Inputs do usuário:**
- Segmento da empresa
- Tamanho do time
- Quais ferramentas de IA já usa (checklist)
- Em quais áreas usa IA hoje (marketing, vendas, atendimento, gestão — nenhuma)
- Nível de confiança do time com IA (escala 1-5)
- Maior dor operacional atual (texto livre)

**Output da IA:**
- Nível de maturidade com justificativa
- 3 oportunidades imediatas para o negócio
- Stack recomendado para começar
- Comparação com empresas do mesmo porte/segmento

**Por que funciona:** O empresário sai do bloco teórico com um diagnóstico concreto do seu ponto de partida. É o gancho para os blocos seguintes.

---

### Atividade 2: Mapa de Oportunidades com IA
**O que é:** O empresário descreve sua operação em texto livre (ou responde perguntas guiadas) e a IA identifica as 5 maiores oportunidades de uso de IA no negócio, ranqueadas por impacto e facilidade de implementação.

**Inputs do usuário:**
- Descrição do negócio (segmento, produto/serviço, público)
- Principais processos do dia a dia
- Onde perde mais tempo ou dinheiro
- O que gostaria de escalar mas não consegue

**Output da IA:**
- Tabela com 5 oportunidades: área, o que a IA faz, impacto estimado, dificuldade, ferramenta sugerida
- Recomendação de por onde começar

---

## Bloco 3.2 — Prompt Engineering

### Atividade 1: Clínica de Prompts
**O que é:** O empresário escreve um prompt real para uma necessidade do negócio. A IA avalia o prompt nos 5 elementos (Papel, Contexto, Tarefa, Formato, Restrição), dá nota para cada um, aponta o que falta e entrega uma versão otimizada pronta para usar.

**Inputs do usuário:**
- O prompt que escreveu (texto livre)
- Para que área é (marketing, vendas, gestão, atendimento)

**Output da IA:**
- Avaliação por elemento (presente/ausente/parcial) com nota visual
- O que está bom e o que pode melhorar
- Versão otimizada do prompt com os 5 elementos preenchidos
- Resultado simulado: o que a IA geraria com o prompt otimizado

**Por que funciona:** Aprender fazendo. O empresário pratica com algo real, vê a diferença, e sai com um prompt pronto para usar no dia seguinte.

---

### Atividade 2: Desafio de Prompt — Antes e Depois
**O que é:** A IA apresenta um cenário de negócio (ex: "Você precisa criar um script de follow-up para leads que pediram orçamento"). O empresário escreve o melhor prompt que conseguir. A IA mostra o resultado do prompt do usuário lado a lado com o resultado de um prompt otimizado — demonstrando na prática o impacto da engenharia de prompt.

**Inputs do usuário:**
- O prompt escrito para o cenário dado
- Dados do seu negócio (para personalizar o cenário)

**Output da IA:**
- Resultado gerado pelo prompt do usuário
- Resultado gerado pelo prompt otimizado
- Comparação visual dos dois
- Explicação das diferenças e o que mudou

---

## Bloco 3.3 — IA no Marketing

### Atividade 1: Gerador de Calendário Editorial
**O que é:** O empresário preenche informações do negócio e a IA gera um calendário editorial completo de 2 semanas, com pilares de conteúdo, temas, ganchos e formatos sugeridos — pronto para executar.

**Inputs do usuário:**
- Segmento da empresa
- Descrição do público-alvo (ICP)
- Tom de voz da marca (formal, próximo, descontraído, técnico)
- Objetivo principal (autoridade, leads, vendas, engajamento)
- Redes sociais que usa

**Output da IA:**
- Calendário de 14 dias em formato tabela
- Para cada dia: pilar, tema, ideia de gancho, formato (carrossel, reels, stories, post)
- 3 hashtags sugeridas por post
- Botão para copiar ou salvar na plataforma

**Por que funciona:** O empresário sai do bloco com material de trabalho real. Não é teoria — é o calendário do mês.

---

### Atividade 2: Criador de Copy para Anúncios
**O que é:** O empresário descreve seu produto/serviço e público. A IA gera 5 versões de copy para Meta Ads, cada uma com um gancho diferente (dor, resultado, prova social, urgência, curiosidade).

**Inputs do usuário:**
- Produto/serviço anunciado
- Público-alvo
- Objetivo do anúncio (leads, vendas, tráfego)
- Diferencial competitivo
- Faixa de preço (opcional)

**Output da IA:**
- 5 versões de anúncio com: headline, texto (até 90 palavras), CTA
- Cada versão com gancho diferente identificado
- Sugestão de qual testar primeiro

---

## Bloco 3.4 — IA nas Vendas

### Atividade 1: Simulador de Objeções
**O que é:** O empresário informa seu produto/serviço e a objeção mais comum que recebe. A IA gera 3 respostas com abordagens diferentes (valor percebido, prova social, urgência). O empresário pode iterar — pedir ajustes no tom, testar com outra objeção, refinar as respostas.

**Inputs do usuário:**
- Descrição do negócio e produto/serviço
- Faixa de preço
- A objeção mais comum (texto livre)
- Canal de venda (WhatsApp, telefone, presencial, e-mail)

**Output da IA:**
- 3 respostas prontas com abordagens distintas
- Para cada uma: abordagem usada, tom, quando usar
- Opção de "Refinar" (ajustar tom, tamanho, abordagem)
- Opção de "Próxima objeção" para continuar praticando

**Por que funciona:** Funciona como um treinamento de vendas personalizado. O empresário pode treinar o time inteiro com as respostas geradas.

---

### Atividade 2: Gerador de Script de Primeiro Contato
**O que é:** O empresário preenche o contexto comercial e a IA gera um script completo de primeiro contato via WhatsApp — personalizado para o negócio, com tom adequado e objetivo claro (qualificar, agendar, gerar interesse).

**Inputs do usuário:**
- Tipo de empresa e serviço
- De onde vem o lead (Instagram, Google, indicação, site)
- O que o lead já sabe sobre a empresa
- Objetivo do primeiro contato (qualificar, agendar reunião, enviar proposta)
- Tom desejado (profissional, próximo, consultivo)

**Output da IA:**
- Script de 5-7 mensagens em sequência
- Variações para cenários (lead responde positivo, lead não responde, lead faz pergunta)
- Mensagem de follow-up para 24h e 72h sem resposta

---

## Bloco 3.5 — Automação Inteligente

### Atividade 1: Mapeador de Automações
**O que é:** O empresário lista suas tarefas repetitivas do dia a dia (ou responde perguntas guiadas sobre sua rotina). A IA analisa e monta um mapa de automações priorizadas — o que automatizar primeiro, com qual ferramenta e qual o impacto esperado.

**Inputs do usuário:**
- 3-5 tarefas repetitivas que mais consome tempo
- Ferramentas que já usa (CRM, WhatsApp Business, e-mail marketing, planilhas)
- Tamanho do time
- Nível técnico (baixo, médio, alto)
- Orçamento mensal disponível para ferramentas

**Output da IA:**
- Mapa de prioridades: tabela com tarefa, ferramenta sugerida, complexidade, impacto, tempo estimado de setup
- Top 3 automações para implementar na primeira semana
- Stack recomendado com custo estimado
- Passo a passo simplificado para a automação #1

**Por que funciona:** Transforma a teoria do bloco em um plano de ação personalizado. O empresário sai sabendo exatamente por onde começar.

---

### Atividade 2: Designer de Fluxo de Automação
**O que é:** O empresário escolhe um tipo de fluxo (boas-vindas, follow-up, pós-venda, reativação) e descreve seu contexto. A IA gera o fluxo completo com todas as etapas, mensagens prontas e gatilhos — pronto para implementar no Zapier, Make ou ManyChat.

**Inputs do usuário:**
- Tipo de fluxo (seleção)
- Contexto do negócio
- Canal principal (WhatsApp, e-mail, ambos)
- Tom de comunicação
- Informações específicas do fluxo (ex: para follow-up, qual o produto e prazo de decisão)

**Output da IA:**
- Fluxo visual em etapas (Dia 1 → Dia 3 → Dia 7...)
- Mensagem pronta para cada etapa
- Gatilhos e condições (se respondeu → caminho A, se não → caminho B)
- Ferramenta recomendada para implementar

---

## Bloco 3.6 — Plano de 30 Dias

### Atividade 1: Meu Plano de 30 Dias com IA (Atividade Principal)
**O que é:** A atividade mais importante do programa. O empresário responde perguntas sobre seu negócio, time, maturidade e prioridades. A IA gera um plano de implementação de 30 dias 100% personalizado — semana a semana, com ações concretas, ferramentas e resultados esperados.

**Inputs do usuário:**
- Resultados do Diagnóstico de Maturidade (bloco 3.1 — puxar automaticamente se já fez)
- Número de pessoas no time
- Áreas prioritárias (marketing, vendas, atendimento, gestão)
- Ferramentas que já tem
- Horas por semana disponíveis para implementação
- Maior urgência do negócio agora

**Output da IA:**
- Plano de 4 semanas em formato tabela expandida
- Para cada semana: foco, ações específicas (não genéricas), ferramenta, resultado esperado, tempo estimado
- Checklist de implementação por semana
- Stack final recomendado com custos
- "Primeiro passo amanhã" — uma ação concreta para fazer no dia seguinte

**Por que funciona:** É o entregável final do programa. O empresário termina o Dia 3 com um plano concreto e personalizado, não com anotações genéricas. Pode ser salvo, exportado e compartilhado com o time.

---

### Atividade 2: Construtor de Biblioteca de Prompts
**O que é:** Com base em tudo que o empresário informou ao longo do programa, a IA gera uma Biblioteca de Prompts personalizada para o negócio — os 10 prompts mais úteis para a realidade dele, organizados por área (marketing, vendas, gestão, atendimento).

**Inputs do usuário:**
- Contexto acumulado das atividades anteriores (segmento, ICP, produto, tom)
- Áreas de maior necessidade
- Pode selecionar quais tipos de prompt quer (conteúdo, scripts, análise, processos)

**Output da IA:**
- 10 prompts prontos para usar, personalizados para o negócio
- Organizados por área
- Cada prompt com: título, para que serve, o prompt completo, quando usar
- Botão para copiar cada prompt individualmente
- Opção de salvar a biblioteca na plataforma

**Por que funciona:** O empresário sai com uma ferramenta de trabalho permanente. Não precisa lembrar de nada — é abrir a biblioteca e usar.

---

## Resumo

| Bloco | Atividade 1 | Atividade 2 |
|-------|------------|------------|
| 3.1 Fundamentos | Diagnóstico de Maturidade em IA | Mapa de Oportunidades |
| 3.2 Prompt Engineering | Clínica de Prompts | Desafio Antes e Depois |
| 3.3 IA no Marketing | Gerador de Calendário Editorial | Criador de Copy para Anúncios |
| 3.4 IA nas Vendas | Simulador de Objeções | Gerador de Script de Primeiro Contato |
| 3.5 Automação | Mapeador de Automações | Designer de Fluxo |
| 3.6 Plano de 30 Dias | Meu Plano de 30 Dias | Construtor de Biblioteca de Prompts |

### Princípios de Design
1. **Sempre personalizado** — toda atividade pede contexto real do negócio
2. **Output é ferramenta de trabalho** — não é avaliação, é material utilizável no dia seguinte
3. **Progressão** — os dados das atividades anteriores alimentam as seguintes (ex: maturidade do 3.1 vira input do plano no 3.6)
4. **Iterável** — o empresário pode refinar, ajustar e regenerar até ficar satisfeito
5. **Salvável** — tudo pode ser salvo na plataforma para consulta futura
