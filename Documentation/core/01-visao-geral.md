# CORE: visão geral e regras de negócio

> **Público:** área gestora e usuários admin do CORE. Sem conhecimento técnico necessário.
> **Revisado em:** 2026-09-18 · **Fonte:** código em `1ed151d5` e documentos de metodologia em `docs/core/`.
> Quando a regra é citada com um arquivo, é porque está **implementada no sistema**. Regras que existem só nos documentos de metodologia estão marcadas como _(só na metodologia)_.

## 1. O que é o CORE

O CORE é o **programa de consultoria estruturada da BRL** para donos de pequenas e médias empresas, operado dentro da plataforma BRL Labs. Em vez de um questionário único, o CORE acompanha a empresa por um **ciclo de cerca de 6 meses** dividido em **7 fases**:

1. entender o negócio de verdade: entrevistas com dono e líderes e análise de documentos;
2. medir a maturidade de cada área;
3. decidir **onde atacar primeiro** (no máximo 2 áreas por ciclo);
4. desenhar os objetivos, indicadores e um **plano de 16 semanas**;
5. acompanhar a execução quinzenalmente;
6. controlar os resultados;
7. fechar o ciclo com um parecer e a recomendação do próximo.

O problema que ele resolve é o da empresa que "cresce travada" porque tudo depende do dono, sem processo, indicador nem responsável definido. O CORE troca opinião por evidência e transforma a evidência em uma decisão de foco e em um plano executável.

**O que o cliente recebe ao longo do ciclo:**
- Termo de Alinhamento;
- Relatório de Inteligência (apresentação de 15 slides) e Diagnóstico Estrutural;
- Mapa de Decisão;
- OKRs, KPIs, matriz de responsabilidades (RACI) e Plano de 16 Semanas;
- atas quinzenais;
- Checkpoint do Mês 3;
- Relatório de Evolução;
- Relatório Final (Parecer Executivo);
- Perfil Ideal dos líderes por área.

### CORE × Vanguard

A plataforma tem outro diagnóstico, o **Vanguard**, com 5 pilares (Pessoas, Financeiro, Vendas, Processos, Marketing) e questionário. **O CORE é outro produto**, com metodologia própria, 4 pilares e o Financeiro como validador (ver a seção 4). Os dois compartilham login, empresas, agenda da equipe e chat.

## 2. Quem participa

| Papel | Quem é | O que faz no CORE |
|---|---|---|
| **Dono** (cliente) | Quem contratou. Qualquer membro da empresa conta como co-dono. | Assina o Termo, agenda a própria entrevista, cadastra os líderes, envia documentos, agenda a apresentação do Diagnóstico, acompanha as fases, mede KPIs e responde o NPS. |
| **Líder de área** | Gestor de uma área da empresa. | **Na Imersão:** é só um contato, sem login; recebe um link por e-mail e agenda a própria entrevista. **Na Execução (fase 5):** vira usuário da plataforma, atualiza o Kanban do seu pilar, envia provas de execução e registra KPIs. |
| **Consultor(a)** | Staff especialista por pilar (Comercial/Marketing → Receita, Processos → Operação, RH → Pessoas, Planejamento → Gestão, Financeiro). | Conduz a entrevista do dono, valida e dá nota aos documentos, revisa e aprova os documentos gerados por IA, decide o foco, monta a Arquitetura, conduz as quinzenais e fecha as fases. |
| **CS** (Customer Success) | Staff responsável pelo cliente. | Conduz as entrevistas dos líderes. **É somente leitura** nos consoles e ferramentas, com uma exceção: pode agendar reuniões com líderes. |
| **Admin / Diretor** | Gestão da BRL. | Visão de toda a carteira, gestão da equipe (ativar/desativar, listas de agendamento), vincular CS. Ver [02-guia-admin.md](02-guia-admin.md). |

## 3. A jornada: as 7 fases

A fase atual fica gravada no ciclo. **O avanço é automático:** quando o documento que fecha a fase é assinado ou aprovado, o sistema passa para a próxima sozinho. O cliente só abre fases já liberadas; o staff navega por todas.

```mermaid
flowchart LR
    A["Liberação do CORE<br/>(Hub → Cadastros)"] --> F1
    F1["1 · Imersão<br/>entrevistas + documentos"] --> F2["2 · Diagnóstico<br/>notas + Relatório de Inteligência"]
    F2 --> F3["3 · Priorização<br/>onde atacar (≤ 2 pilares)"]
    F3 --> F4["4 · Arquitetura<br/>OKR, KPIs, RACI, Plano 16 sem."]
    F4 --> F5["5 · Execução Guiada<br/>Kanban + quinzenais"]
    F5 --> F6["6 · Controle<br/>KPIs + Relatório de Evolução"]
    F6 --> F7["7 · Consolidação<br/>Relatório Final + NPS"]
    F7 --> Z["Ciclo encerrado<br/>(engagement concluído)"]
```

### O que fecha cada fase

| Fase | Objetivo | O que precisa acontecer para avançar |
|---|---|---|
| **1. Imersão** | Entender o negócio pelo dono, pelos líderes e pelos dados. | **Todos** os itens abaixo: ① Termo de Alinhamento assinado pelo dono; ② entrevista do dono realizada (ou com respostas extraídas); ③ pelo menos 1 líder cadastrado **ou** "não tenho líderes"; ④ o cliente confirmou o envio dos documentos; ⑤ todo arquivo enviado foi aprovado ou reprovado pelo consultor; ⑥ o consultor concluiu a validação. As entrevistas dos líderes **não** bloqueiam a fase (só bloqueiam a devolutiva). |
| **2. Diagnóstico** | Medir a maturidade e apresentar ao cliente. | Diagnóstico Estrutural validado. O Checklist de Maturidade deixou de ser exigido em 03/09/2026, porque travava 17 de 18 ciclos. |
| **3. Priorização** | Decidir o pilar principal e, se couber, o secundário. | Mapa de Decisão assinado. |
| **4. Arquitetura** | Desenhar objetivos, indicadores, responsáveis e o plano. | Plano de 16 Semanas aprovado. Basta o plano de 1 pilar. |
| **5. Execução Guiada** | Executar o plano com acompanhamento quinzenal. | Checkpoint do Mês 3 submetido. |
| **6. Controle** | Medir os resultados. | Relatório de Evolução aprovado. |
| **7. Consolidação** | Fechar o ciclo e recomendar o próximo. | Relatório Final aprovado, e o engagement passa a "concluído". |

Fonte: `core.fase_complete` (`supabase/migrations/20260903120000_core_diagnostico_sem_checklist.sql`) e `src/data/core/fase-quests.ts`.

### Detalhe por fase

**Fase 1: Imersão.** O prazo de referência é de 5 dias, com um contador na tela.
- **Sequência para o cliente:** entrevista → líderes → documentos. Cada etapa libera a próxima.
- **Entrevista do dono:** o próprio dono escolhe o horário. O sistema distribui a entrevista entre as consultoras da lista "Entrevista do dono" por **rodízio**: vai para quem está há mais tempo sem receber uma.
- **Líderes:**
  - o dono cadastra nome, e-mail e o(s) pilar(es) de cada um, com um líder por pilar;
  - o líder recebe um **link pessoal por e-mail, válido por 14 dias**, e agenda a entrevista com o CS da empresa;
  - o link pode ser reenviado, com intervalo mínimo de 10 minutos, e o link anterior deixa de valer.
- **Documentos:**
  - são **37 tipos**: Financeiro 6, Gestão 8, Pessoas 8, Receita 6, Operação 9;
  - para cada um, o cliente envia o arquivo ou marca "não possuo";
  - quando todos estão resolvidos, ele clica em "Concluir esta etapa".
- **Validação:**
  - o consultor aprova cada arquivo, **dando nota de 1 a 5** nos subcritérios que o documento comprova, ou reprova com um comentário (mínimo 3 caracteres);
  - depois clica em "Concluir validação". Hoje esse botão tem um erro, ver `BUG-01` em [05-erros-conhecidos.md](05-erros-conhecidos.md).
- **Ao fechar a Imersão**, a IA gera automaticamente as **Matrizes de Coerência** (o que o dono disse × o que os dados mostram) e **de Validação** (dono × líder × dados).

**Fase 2: Diagnóstico.**
- As entrevistas são transcritas automaticamente (Google Meet) e a IA extrai as respostas do roteiro.
- Com as respostas e as notas dos documentos, o sistema calcula as notas e a **Matriz de Decisão** (seção 4).
- A IA prepara o **Relatório de Inteligência**, uma apresentação de 15 slides. O consultor revisa e aprova, e só depois ele fica disponível para o cliente.
- O cliente agenda a **apresentação do Diagnóstico (devolutiva)**, que só é liberada quando:
  - a Imersão está fechada e os documentos validados;
  - todos os líderes foram entrevistados (ou "não tenho líderes");
  - passaram **15 dias** desde a validação dos documentos. Se a validação foi no dia 1, a data mais cedo possível é o dia 16.

**Fase 3: Priorização.**
- O consultor define o pilar principal e o secundário (opcional), com justificativa, riscos e próximos 30 dias. Pode também indicar o responsável de cada pilar, inclusive o próprio dono.
- A IA gera o Mapa de Decisão e a Árvore de Problema (sintoma → estrutura → causa raiz) como ponto de partida.
- Depois de assinado, o consultor **publica** a Priorização para o cliente.

**Fase 4: Arquitetura.**
- Por pilar: OKR, KPIs (fórmula, base, meta), RACI e Plano de 16 Semanas.
- O plano tem **4 fases de 4 semanas**:
  - semanas 1–4: estruturação base;
  - semanas 5–8: disciplina;
  - semanas 9–12: otimização;
  - semanas 13–16: consolidação.
- No máximo **3 ações por semana**, cada uma com dono e entregável.
- Aprovado o plano, a fase avança e o plano **vira o Kanban** da Execução automaticamente.

**Fase 5: Execução Guiada.**
- **Líderes definitivos:** o dono ou o consultor convida um líder definitivo por pilar do ciclo (cria o login) ou marca "o dono assume este pilar". A IA confere se a descrição do cargo combina com o pilar.
- **Kanban:**
  - o líder move só as tarefas do seu pilar e envia **provas de execução**;
  - só o consultor aprova, rejeita e marca como concluída;
  - o dono vê, mas não move.
- **Reuniões quinzenais:** uma de cada vez. A transcrição gera uma **ata** por IA, que o consultor revisa e aprova.
- **Checkpoint do Mês 3:** com execução mínima de 50% e meta de 70%, o consultor decide entre seguir, seguir com um plano de correção, fazer uma pausa formal ou encerrar antecipadamente.

**Fase 6: Controle.** Medições de KPI registradas pelo staff, pelo dono ou pelo líder do pilar. O **Relatório de Evolução** mensal é gerado com os números vindos do banco; a IA só escreve o texto.

**Fase 7: Consolidação.**
- O **Relatório Final (Parecer Executivo)** traz a comparação antes × depois, os KRs atingidos, os aprendizados e a recomendação do próximo ciclo.
- O cliente responde o **NPS**: "de 0 a 10, o quanto você recomendaria o CORE?".
- O consultor encerra o ciclo.

## 4. Como as notas e a decisão são calculadas

A metodologia completa está em `docs/core/CORE_Ref_Calculo.md` e é aplicada no código em `supabase/functions/_shared/core-matriz.ts`.

### 4.1 Pilares e subcritérios

| Pilar | 5 subcritérios avaliados |
|---|---|
| **Receita** (Marketing + Comercial) | previsibilidade, conversão, canal, ticket, expansão |
| **Operação** | padronização, eficiência, qualidade, capacidade, gargalos |
| **Pessoas** | liderança, clareza, cultura, produtividade, retenção |
| **Gestão** | KPIs, rotina, decisão, accountability, estratégia |
| **Financeiro** (validador) | margem, caixa, precificação, separação, leitura |

Cada subcritério recebe uma **nota de 1 a 5** (1 = inexistente, 5 = maduro).

### 4.2 De onde vem a nota: "o dado manda"

- **Se há documento aprovado com nota** para o subcritério, a nota é a **média dos documentos**, e a entrevista não entra. A confiança é alta.
- **Sem documento**, a nota é a média do que disseram o dono e os líderes, com peso igual. A IA pontua as entrevistas a partir das respostas extraídas. A confiança é **alta** com dono + líder, **média** só com dono e **baixa** só com líder.
- **Financeiro sem documento** (DRE, fluxo de caixa, balanço) tem sempre confiança **baixa**.

### 4.3 Índice CORE

- **Nota do pilar:** média dos 5 subcritérios. Fica sem nota se algum dos 5 faltar.
- **Índice CORE:** média de Receita, Operação, Pessoas e Gestão. O **Financeiro fica fora da média**; ele valida, mas não soma. São necessários pelo menos 3 pilares com nota.

| Índice | Classificação |
|---|---|
| abaixo de 2,0 | **Travado** |
| 2,0 a 2,9 | **Instável** |
| 3,0 a 3,9 | **Estruturando** |
| 4,0 ou mais | **Escalável** |

### 4.4 Matriz de Decisão: onde atacar

1. **Filtro financeiro:** o pilar só é candidato se o problema dele **impacta o caixa**, **comprime a margem** ou **libera receita**.
2. **Impacto** (4 a 20) = impacto na receita + impacto na entrega + dependência do dono + efeito dominó (cada um de 1 a 5).
   - 4–7: fora do ciclo;
   - 8–12: candidato a secundário;
   - 13–16: candidato forte;
   - 17–20: principal obrigatório _(faixas: só na metodologia)_.
3. **Viabilidade** (5 a 25): clareza, acesso, decisão, execução e aderência.
   - até 9: bloqueada;
   - até 14: baixa;
   - até 19: viável;
   - acima: alta.
4. **Sustentação** (15 a 75): três blocos de 5 notas (centralização, responsabilidade, capacidade de crescimento).
   - até 25: crítica, e a empresa é considerada **travada**, sem pilar definido;
   - até 40: frágil;
   - até 55: funcional;
   - acima: sustentável.
   - ⚠️ Há uma dúvida de metodologia sobre o sentido da Centralização, ver `BUG-05`.
5. **Corte** (quantos pilares e KRs):
   - dono operador ou Sustentação abaixo de 40 → **1 pilar, 3 KRs**;
   - liderança real e Sustentação ≥ 55 → **2 pilares, 5 KRs**;
   - demais casos → **2 pilares, 4 KRs**.
6. **Decisão:** o pilar principal é o de maior impacto entre os que passaram no filtro financeiro. Em caso de empate, vence o maior efeito dominó. O secundário é o próximo, se o corte permitir 2.

**Os sinais** (impacto, viabilidade, sustentação, "dono operador", "liderança real") são sugeridos pela IA a partir das entrevistas e dos documentos. A **escolha final do pilar é do consultor** na Priorização. Na falta de evidência, a IA é orientada a escolher o valor mais conservador.

### 4.5 Ciclo de maturidade

O consultor classifica o momento do negócio em um de três ciclos:
- **Organização e Controle**;
- **Performance e Eficiência**;
- **Escala e Sustentação**.

É opcional, definido depois da primeira reunião com o dono. Para seguir ao próximo ciclo, a referência é pilar com nota ≥ 4 e execução ≥ 80% (`src/lib/core-methodology.ts:536-572`).

## 5. Regras de agenda

- **Horários:** cinco janelas fixas de 1 hora (09:30, 11:00, 14:30, 16:00, 17:30), só em dias úteis.
- **Limite por pessoa:** no máximo **3 reuniões por dia**, somando Vanguard, CORE e Academia, com **30 minutos de intervalo** entre reuniões. Bloqueios manuais de horário são respeitados.
- **Agenda Google:** quando a pessoa tem a agenda conectada, horários ocupados nela são descartados. Se a leitura falhar, o horário é tratado como ocupado.
- **Antecedência:** o cliente e o líder só agendam com **24 horas de antecedência**. O staff não tem esse limite.
- **Entrevista do dono:**
  - o dono agenda **só a primeira**; remarcações são feitas pela equipe;
  - o host é escolhido por rodízio na lista "Entrevista do dono".
- **Entrevista do líder:** o host é o CS da empresa. Sem CS vinculado, o link mostra "Aguardando equipe BRL".
- **Devolutiva:**
  - uma por ciclo;
  - rodízio na lista "Apresentação do Diagnóstico", que começa vazia e precisa ser configurada;
  - regras de liberação na seção 3.
- **Reagendar e transferir:** só o staff. Transferir troca o responsável **sem mudar o link do Meet**, para não perder a transcrição.

## 6. Onde a IA entra, e onde não entra

| Uso de IA | Resultado |
|---|---|
| Extrair respostas das entrevistas transcritas | Respostas por pergunta do roteiro. |
| Pontuar entrevistas por pilar | Notas 1–5 por subcritério (entrevista). |
| Sugerir os sinais da matriz, a justificativa e a Árvore de Problema | Proposta de decisão. |
| Matrizes de Coerência e Validação | Análise da Imersão. |
| Perfil Ideal por área | Perfil do líder ideal (4 áreas × 5 dimensões). |
| Relatório de Inteligência, Mapa de Decisão, OKR, Plano 16 Semanas, Relatório de Evolução, Relatório Final, Atas | Primeira versão dos documentos. |
| Classificar a descrição de cargo do líder | Confere se o líder combina com o pilar. |

**Regras de uso:**
- **O trabalho humano manda.** A IA escreve a primeira versão. Assim que o consultor salva qualquer edição, a IA não sobrescreve mais aquele documento. Os documentos que fecham fases nunca são assinados pela IA.
- **Números vêm do banco.** Nos relatórios de Evolução e Final, KPIs, contagens e notas são calculados pelo sistema; a IA só redige o texto.
- **Documentos são avaliados por gente.** A nota de documento é dada pelo consultor. A análise automática de documentos por IA existiu, mas foi desligada.
- **O cliente não vê menção à IA** nos documentos entregues.

## 7. Glossário

| Termo | Significado |
|---|---|
| **Engagement** | O relacionamento CORE com uma empresa. Há um por empresa. |
| **Ciclo** | Uma rodada completa das 7 fases (cerca de 6 meses). Um engagement pode ter vários. |
| **Pilar** | Área avaliada: Receita, Operação, Pessoas, Gestão; o Financeiro é o validador. |
| **Subcritério** | Um dos 5 aspectos avaliados em cada pilar. |
| **Índice CORE** | Média dos 4 pilares; classifica a empresa de Travada a Escalável. |
| **Matriz de Decisão** | Cálculo que indica o pilar principal e o secundário. |
| **Corte** | Quantos pilares (1 ou 2) e quantos KRs o ciclo comporta. |
| **Imersão** | Fase 1: entrevistas e documentos. |
| **Documentos Frios** | Os 37 documentos do negócio pedidos na Imersão. |
| **Devolutiva** | A reunião de apresentação do Diagnóstico ao cliente. |
| **Relatório de Inteligência** | Apresentação de 15 slides do Diagnóstico para o cliente. |
| **Árvore de Problema** | Sintoma → estrutura → causa raiz do pilar principal. |
| **Mapa de Decisão** | Documento que formaliza o foco do ciclo; fecha a Priorização. |
| **OKR / KR / KPI** | Objetivo, resultados-chave (metas mensuráveis) e indicadores acompanhados. |
| **RACI** | Quem executa, aprova, é consultado e é informado em cada atividade. |
| **Quinzenal** | Reunião de acompanhamento a cada 2 semanas na Execução. |
| **Checkpoint do Mês 3** | Avaliação formal de meio de ciclo; fecha a Execução Guiada. |
| **Líder definitivo** | Líder com login na plataforma, responsável por um pilar na execução. |
| **Carteira** | Conjunto de clientes de um CS ou consultor. |
| **Pipeline** | Quadro com os clientes por fase. |
| **Console** | Painel do consultor, dentro de Empresas, para operar cada fase. |
| **Lista de agendamento (pool)** | Quem recebe entrevistas do dono ("Entrevista do dono") e devoluções ("Apresentação do Diagnóstico"). |
