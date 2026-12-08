# Entrevista do Dono — CORE (Roteiro completo)

> Fonte: `src/data/core/entrevista-dono-roteiro.ts` — contrato de extração da IA (as respostas extraídas da transcrição em `core.meetings.extraction` usam os ids de bloco e pergunta abaixo).

## Antes das perguntas (preflight)

**Você não está conversando — está investigando**
- Não valide respostas
- Não complete raciocínio do dono
- Não ajude ele a parecer certo

**Toda resposta passa por 3 filtros**
- Isso é percepção ou dado?
- Isso é padrão ou episódio?
- Isso é causa ou sintoma?

**Regras durante a condução**
- Se estiver genérico → peça exemplo
- Se estiver bonito → peça número
- Se estiver confuso → quebre em etapas
- Se estiver incoerente → confronte

---

## Bloco 1 — Crescimento e direção
`id: crescimento` · Pilar: **gestao**

| # | Pergunta | id | Subcritérios |
|---|----------|----|--------------|
| 1 | Qual foi o faturamento dos últimos 6 meses? | `faturamento_6m` | estrategia |
| 2 | Como esse faturamento variou mês a mês? | `variacao_mes` | estrategia |
| 3 | Qual era a meta? Foi atingida? | `meta_atingida` | estrategia |
| 4 | O que você acredita que está travando o crescimento hoje? | `trava_crescimento` | estrategia |
| 5 | Se você tivesse que crescer 30% nos próximos 3 meses, onde mexeria? | `30pct_3meses` | estrategia |
| 6 | O que você já tentou fazer para crescer e não funcionou? | `tentativas_falhas` | estrategia |
| 7 | Hoje você tem clareza do principal gargalo do negócio? | `clareza_gargalo` | estrategia |
| 8 | Existe um planejamento claro ou as decisões são reativas? | `planejamento` | estrategia |
| 9 | Você toma decisões com base em dados ou percepção? | `dado_vs_percepcao` | kpis |
| 10 | Qual foi a última decisão estratégica que você tomou? | `ultima_decisao` | kpis |

**Como conduzir:** Peça números reais · Compare discurso vs histórico · Pressione inconsistências

**O que extrair:** Clareza estratégica ou confusão · Direção vs reação · Se existe ou não leitura real do negócio

---

## Bloco 2 — Receita (Comercial / Marketing)
`id: receita` · Pilar: **receita**

> Nota: Agente Receita está pausado no MVP — dados coletados, scoring em standby.

| # | Pergunta | id | Subcritérios |
|---|----------|----|--------------|
| 1 | De onde vêm seus clientes hoje? | `origem_clientes` | canal |
| 2 | Quantos leads entram por mês? | `leads_mes` | canal |
| 3 | Quantos são atendidos? | `atendidos` | conversao |
| 4 | Quantos viram venda? | `viraram_venda` | conversao |
| 5 | Qual sua taxa de conversão? | `taxa_conversao` | conversao |
| 6 | Qual seu ticket médio? | `ticket_medio` | ticket |
| 7 | Você consegue prever faturamento? | `previsibilidade` | previsibilidade, ticket |
| 8 | Existe processo comercial definido? | `processo_comercial` | conversao |
| 9 | Existe script ou cada vendedor atende do seu jeito? | `script_vs_improviso` | conversao |
| 10 | Existe follow-up estruturado? | `follow_up` | conversao |
| 11 | Onde você mais perde vendas hoje? | `onde_perde_vendas` | conversao |
| 12 | O que acontece depois que o lead entra? | `pos_lead` | canal, conversao |
| 13 | Em qual etapa do processo mais quebra? | `etapa_quebra` | conversao |

**Como conduzir:** Faça o dono descrever o funil completo · Quebre etapa por etapa · Identifique onde há queda

**O que extrair:** Gargalo do funil · Previsibilidade (ou ausência) · Estrutura vs improviso

---

## Bloco 3 — Financeiro (Controle)
`id: financeiro` · Pilar: **financeiro**

| # | Pergunta | id | Subcritérios |
|---|----------|----|--------------|
| 1 | Você sabe sua margem de lucro? | `margem` | margem |
| 2 | Quanto sobra no final do mês? | `sobra` | margem |
| 3 | Existe controle de fluxo de caixa? | `fluxo_caixa` | caixa |
| 4 | Você sabe quanto custa adquirir um cliente? | `cac` | precificacao |
| 5 | Você sabe quanto pode investir para crescer? | `investir` | precificacao |
| 6 | Existe separação entre conta pessoal e empresa? | `separacao_pf_pj` | separacao |
| 7 | Você já ficou sem caixa mesmo faturando bem? | `sem_caixa` | caixa |
| 8 | Existe planejamento financeiro ou só reação? | `planejamento_financeiro` | caixa, leitura |
| 9 | Você sabe onde mais perde dinheiro hoje? | `perde_dinheiro` | leitura |

**Como conduzir:** Peça valores aproximados (mesmo que ele resista) · Observe hesitação (sinal de descontrole) · Cruze com crescimento

**O que extrair:** Controle real vs sensação · Saúde financeira · Capacidade de sustentar crescimento

---

## Bloco 4 — Operação (Entrega)
`id: operacao` · Pilar: **operacao**

| # | Pergunta | id | Subcritérios |
|---|----------|----|--------------|
| 1 | Como funciona o processo de entrega hoje? | `processo_entrega` | padronizacao |
| 2 | Existe um passo a passo definido? | `passo_a_passo` | padronizacao |
| 3 | Quanto tempo leva da venda até a entrega? | `tempo_venda_entrega` | eficiencia |
| 4 | Onde mais acontece erro ou retrabalho? | `erro_retrabalho` | qualidade, gargalos |
| 5 | Qual é o maior gargalo da operação hoje? | `gargalo_operacao` | gargalos |
| 6 | Você consegue aumentar volume sem perder qualidade? | `volume_qualidade` | capacidade |
| 7 | O que mais gera reclamação de cliente? | `reclamacao_cliente` | qualidade |
| 8 | Existe padronização ou cada um faz de um jeito? | `padronizacao` | padronizacao |
| 9 | Existe controle de qualidade? | `controle_qualidade` | qualidade |
| 10 | O que acontece quando algo dá errado? | `quando_da_errado` | qualidade, gargalos |

**Como conduzir:** Faça ele descrever o processo completo · Identifique onde quebra · Pressione sobre repetição de erros

**O que extrair:** Capacidade de escala · Gargalos operacionais · Qualidade vs volume

---

## Bloco 5 — Pessoas
`id: pessoas` · Pilar: **pessoas**

| # | Pergunta | id | Subcritérios |
|---|----------|----|--------------|
| 1 | Quantas pessoas fazem parte do time hoje? | `tamanho_time` | clareza |
| 2 | Quem são os principais responsáveis por cada área? | `responsaveis_por_area` | clareza |
| 3 | Existem descrições de cargos de cada função? | `descricoes_cargo` | clareza |
| 4 | Se alguém sair hoje, existem os processos documentados? (POPs, fluxogramas) | `processos_documentados` | clareza, retencao |
| 5 | Como é realizada a supervisão / coordenação da equipe? | `supervisao` | cultura |
| 6 | Você precisa intervir com frequência? | `intervencao_dono` | lideranca |
| 7 | Existem reuniões de indicadores? | `reuniao_indicadores` | cultura |
| 8 | Existe meta individual? | `meta_individual` | produtividade |
| 9 | Como você avalia performance hoje? | `avaliacao_performance` | produtividade |
| 10 | Como é realizada a contratação? | `contratacao` | retencao |

**Como conduzir:** Identifique dependência do dono · Teste clareza de papéis · Pressione sobre autonomia

**O que extrair:** Estrutura vs centralização · Dependência do dono · Maturidade da equipe · Gestão de processos

---

## Bloco 6 — Gestão
`id: gestao` · Pilar: **gestao**

| # | Pergunta | id | Subcritérios |
|---|----------|----|--------------|
| 1 | Quais indicadores você acompanha hoje? | `indicadores_acompanha` | kpis |
| 2 | Com que frequência você analisa esses números? | `frequencia_analise` | kpis, rotina |
| 3 | Existe reunião com os gestores? | `reuniao_gestores` | rotina |
| 4 | Como as decisões são tomadas? | `tomada_decisao` | decisao |
| 5 | Existe rotina de acompanhamento e como é realizado? | `rotina_acompanhamento` | rotina, accountability |
| 6 | Você sabe se o negócio está performando bem hoje? | `performance_negocio` | estrategia |
| 7 | Existe definição de metas e diretrizes claras? | `definicao_metas` | estrategia, kpis |
| 8 | Existe acompanhamento dessas metas, como é realizado? | `acompanhamento_metas` | accountability |
| 9 | Você tem visibilidade das áreas ou só de algumas? | `visibilidade_areas` | kpis |

**Como conduzir:** Peça indicadores específicos · Teste frequência e uso real · Observe se é controle ou sensação

**O que extrair:** Sistema de gestão ou ausência · Maturidade de decisão · Controle real do negócio

---

## Bloco 7 — Linha do tempo do problema
`id: linha_tempo` · Bloco de investigação (sem pilar — alimenta o cruzamento, não a pontuação direta)

| # | Pergunta | id |
|---|----------|----|
| 1 | Quando esse problema começou? | `quando_comecou` |
| 2 | O que mudou nesse período? | `o_que_mudou` |
| 3 | Isso piorou com o crescimento? | `piorou_crescimento` |
| 4 | Esse problema já existia antes? | `ja_existia` |
| 5 | O que você fez quando percebeu isso? | `o_que_fez` |
| 6 | Isso está mais frequente hoje? | `mais_frequente` |

**Como conduzir:** Busque padrão temporal · Relacione com crescimento ou mudança estrutural

**O que extrair:** Origem do problema · Relação com evolução da empresa · Indício de causa raiz

---

## Bloco 8 — Validação por evidência
`id: evidencia` · Bloco de investigação

> Nota: Esse bloco acontece DURANTE toda a entrevista — use sempre.

| # | Pergunta | id |
|---|----------|----|
| 1 | Me mostra isso na prática | `mostra_pratica` |
| 2 | Onde isso aparece nos números? | `aparece_numeros` |
| 3 | Me dá um exemplo real recente | `exemplo_real` |
| 4 | Isso acontece sempre ou foi pontual? | `sempre_ou_pontual` |
| 5 | Quantas vezes isso aconteceu na última semana? | `ultima_semana` |

**Como conduzir:** Não aceite resposta sem prova · Volte sempre para evidência

**O que extrair:** Verdade vs narrativa · Consistência · Frequência do problema

---

## Bloco 9 — Pressão de responsabilidade
`id: responsabilidade` · Bloco de investigação

| # | Pergunta | id |
|---|----------|----|
| 1 | Quem é responsável por isso? | `responsavel` |
| 2 | Essa pessoa sabe que é responsável? | `sabe_que_e` |
| 3 | Ela é cobrada? | `e_cobrada` |
| 4 | O que acontece quando dá errado? | `quando_da_errado` |
| 5 | Existe consequência? | `consequencia` |

**Como conduzir:** Não aceite "todo mundo faz" · Sempre busque um responsável claro

**O que extrair:** Clareza de ownership · Sistema de cobrança · Estrutura ou caos

---

## Bloco 10 — Confronto final
`id: confronto` · Bloco de investigação

| # | Pergunta | id |
|---|----------|----|
| 1 | Se você sabe o problema, por que ainda não resolveu? | `por_que_nao_resolveu` |
| 2 | O que você está evitando olhar hoje? | `evitando_olhar` |
| 3 | O que você não quer mexer? | `nao_quer_mexer` |
| 4 | Onde você sente que perderia controle se organizasse? | `perderia_controle` |

**Como conduzir:** Direto · Sem suavizar · Sem justificar por ele

**O que extrair:** Travamento real · Resistência do dono · Ponto de sabotagem estrutural

---

## Resultado esperado (checklist final)

- Percepção do dono
- Inconsistências claras
- Pontos de quebra do sistema
- Indícios de causa raiz
- Nível de maturidade real
