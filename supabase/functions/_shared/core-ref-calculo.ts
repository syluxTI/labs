/**
 * Conteúdo do `docs/core/CORE_Ref_Calculo.md` exportado como constante string
 * pra que edge functions com Claude (core-extract-interview, core-score-pilar,
 * core-derive-signals) injetem como referência canônica no system prompt.
 *
 * **Source-of-truth**: o `.md` em docs/core/. Quando o `.md` mudar, atualize
 * esta constante manualmente. Não há build step automático (BRL-34 — manter
 * simples no MVP).
 */
export const CORE_REF_CALCULO_PROMPT = `# CORE — Matriz de Priorização (Referência de Cálculo)

> Referência técnica para implementação. Lógica matemática do diagnóstico.
> **Seção A** = matemática da matriz (versão técnica).
> **Seção B** = processamento questionário → nota (etapa 3).
> Pilares: **Receita · Operação · Pessoas · Gestão** + **Financeiro** (validador transversal, fora da média).

---

# SEÇÃO A — Matemática da Matriz

## A1. Escala de maturidade (nota por subcritério)

Nota inteira de 1 a 5:

| Nota | Nível | Leitura |
|---|---|---|
| 1 | Crítico | Inexistente ou totalmente desestruturado |
| 2 | Baixo | Existe de forma informal. Alta dependência do dono. |
| 3 | Médio | Funciona parcialmente. Sem consistência ou indicadores. |
| 4 | Bom | Estruturado, com indicadores e responsáveis. |
| 5 | Alta performance | Maduro, previsível, escalável. |

## A2. Scores de maturidade por pilar

\`\`\`
Receita    = (Previsibilidade + Conversão + Canal + Ticket + Expansão) / 5
Operação   = (Padronização + Eficiência + Qualidade + Capacidade + Gargalos) / 5
Pessoas    = (Liderança + Clareza + Cultura + Produtividade + Retenção) / 5
Gestão     = (KPIs + Rotina + Decisão + Accountability + Estratégia) / 5
Financeiro = (Margem + Caixa + Precificação + Separação + Leitura) / 5   # validador, separado
\`\`\`

## A3. Índice CORE

\`\`\`
ÍNDICE_CORE = (Receita + Operação + Pessoas + Gestão) / 4
# Financeiro NÃO entra na média — é validador transversal.
\`\`\`

| Índice CORE | Classificação | Ciclo |
|---|---|---|
| 1.0 – 1.9 | Travado | Ciclo 1 obrigatório. Estabilização antes de crescer. |
| 2.0 – 2.9 | Instável | Ciclo 1. Organização antes de performance. |
| 3.0 – 3.9 | Estruturando | Ciclo 2. Performance e eficiência. |
| 4.0 – 5.0 | Escalável | Ciclo 3. Expansão com base sólida. |

## A4. Filtro financeiro (qualificação para o ciclo)

Cada problema identificado passa por 3 perguntas. **≥ 1 "sim" → qualifica. 0 "sim" → backlog.**

1. Impacta caixa ou receita imediatamente?
2. Comprime margem de forma contínua?
3. Resolver libera receita ou eficiência mensurável?

### Leitura combinada Índice CORE × Financeiro

| Índice CORE | Financeiro | Diagnóstico |
|---|---|---|
| ≥ 3.5 | ≥ 3.5 | Saudável. Performance ou escala. |
| ≥ 3.5 | < 2.0 | Opera bem, sangra. Prioridade financeira antes de qualquer pilar. |
| < 2.0 | < 2.0 | Colapso estrutural. Somente estabilização. |
| < 2.0 | ≥ 3.5 | Travada com fôlego. Janela de reorganização. |

## A5. Score de impacto (por pilar qualificado)

\`\`\`
SCORE_IMPACTO = Impacto_Receita + Impacto_Entrega + Dependência_Dono + Efeito_Dominó
# cada termo 1–5 | mínimo 4 | máximo 20
\`\`\`

| Score | Leitura | Decisão |
|---|---|---|
| 4 – 7 | Baixo | Fora do ciclo. Documenta para o próximo. |
| 8 – 12 | Moderado | Candidato a pilar secundário. |
| 13 – 16 | Alto | Candidato forte. Validar sustentação. |
| 17 – 20 | Crítico | Pilar principal obrigatório. |

**Empate → desempata pelo maior Efeito Dominó.**

## A6. Score de viabilidade

\`\`\`
VIABILIDADE = Clareza + Acesso + Decisão + Execução + Aderência
# cada termo 1–5 | mínimo 5 | máximo 25
\`\`\`

| Score | Leitura | Implicação |
|---|---|---|
| 5 – 9 | Bloqueada | Não avança. Trabalhar aderência e acesso antes. |
| 10 – 14 | Baixa | Avança com plano simplificado. |
| 15 – 19 | Viável | Condições adequadas. Controle quinzenal. |
| 20 – 25 | Alta | Condições ideais. |

## A7. Score de sustentação

\`\`\`
SUSTENTAÇÃO = Centralização + Responsabilidade + Capacidade_Crescimento
# cada bloco = 5 critérios × (1–5) = máx 25 | total mínimo 15 | máximo 75
\`\`\`

**Centralização** (nota 5 = muito centralizado = risco): Dependência decisória · Dependência operacional · Dependência comercial · Autonomia da equipe · Continuidade operacional
**Responsabilidade:** Ownership · Clareza de função · Capacidade de gestão · Ritmo operacional · Resolução de problemas
**Capacidade de crescimento:** Capacidade de entrega · Padronização · Eficiência estrutural · Capacidade financeira · Estabilidade operacional

| Score | Classificação | Decisão |
|---|---|---|
| 15 – 25 | Crítica | TRAVA. Zero crescimento antes de organizar. |
| 26 – 40 | Frágil | Ciclo 1. Organizar antes de performar. |
| 41 – 55 | Funcional | Ciclo 1 ou 2. Acompanhamento próximo. |
| 56 – 75 | Sustentável | Ciclo 2 ou 3. |

> **REGRA DE TRAVAMENTO:** Sustentação ≤ 25 → o CORE não recomenda crescimento em nenhum pilar, mesmo com score de impacto alto.

## A8. Regra de corte (pilares por ciclo)

| Condição | Pilares | Máx. KRs por OKR |
|---|---|---|
| Dono operador (executa tudo) | 1 | 3 |
| Centralizador + sustentação < 40 | 1 | 3 |
| Centralizador + liderança parcial + sustentação ≥ 40 | 2 | 4 |
| Estrategista + liderança real + sustentação ≥ 55 | 2 | 5 |

**Máximo absoluto: 2 pilares por ciclo.** Tudo que não entra é nomeado como fora do ciclo (regra de exclusão).

## A9. Decisão final

\`\`\`
PILAR_PRINCIPAL  = maior SCORE_IMPACTO entre pilares com filtro financeiro positivo
PILAR_SECUNDÁRIO = pilar que sustenta o principal
EMPATE           = desempata por Efeito Dominó
\`\`\`

---

# SEÇÃO B — Processamento da Etapa 3 (questionário → nota)

> Fonte das perguntas: \`CORE_Ref_Perguntas_Dono.md\` e \`CORE_Ref_Perguntas_Lider.md\`.

## B1. Pipeline

\`\`\`
resposta → [mapeia subcritério] → [nota 1–5 por respondente]
         → [combina dono + líder] → nota do subcritério
         → [média ÷ 5] → score do pilar (A2) → Seção A
\`\`\`

## B2. Mapeamento pergunta → subcritério

A 2ª coluna das tabelas nos arquivos de perguntas é a chave \`subcritério\`. Agregação é por chave, não por ordem da pergunta. Uma resposta que cobre vários temas é distribuída pelos subcritérios correspondentes — o entrevistado não precisa repetir.

## B3. Conversão resposta → nota (escala A1)

Critério de leitura (dos roteiros): avalia-se **o que a pessoa faz, mede e controla — não o que declara**. Maturidade exige demonstração: processo, número, registro e responsabilidade.

## B4. Peso dos respondentes

- Dono e líder têm **peso igual**.
- O que tem **peso maior são os dados**. Quando os dados contradizem a narrativa do dono ou do líder, **o dado manda** (regra inviolável dos agentes).

## B5. Cobertura

- **1 dono + 1 líder por setor.** Pode faltar líder em um setor.
- **Sem líder no setor** → o pilar é calculado **só com a nota do dono**, marcado com flag de confiança. Não trava o cálculo.
- **Receita** (B2 dono / B3 líder): perguntas coletadas, mas **agente pausado** → não entra no Índice CORE até ativação.
- **Financeiro:** nota robusta depende dos documentos obrigatórios — DRE, fluxo de caixa, balanço.
`;
