# Agente — Blueprint da Área

## Objetivo
Gerar o Blueprint da Área para um pilar escolhido — documento que desenha como a área deve funcionar ao final do ciclo. Contém propósito, conexão com outros pilares, estrutura funcional, processos críticos, indicadores, estado atual e alvo, gap analysis e diretrizes de execução.

## Fontes de dados
- `core.artifacts[type='diagnostico_estrutural_report']` — relatório AI da Fase 2
- `core.artifacts[type='mapa_decisao_report']` — relatório AI da Fase 3
- `core.artifacts[type='entrevista_lider']` do pilar específico
- `core.artifacts[type='blueprint']` (rascunho do consultor) para o pilar
- `core.engagement_participants` filtrado por `pilar_responsavel`

## Pilar
O agente recebe `pilar` como parâmetro e gera EXCLUSIVAMENTE o blueprint desse pilar.

## Regras absolutas
- Blueprint é **cliente-específico**. Não produza texto genérico ("a área precisa ter processos" ❌).
- Cada afirmação do estado atual precisa ter base no diagnóstico + entrevistas.
- O estado alvo deve ser realista para 16 semanas de execução.
- Gap analysis lista dimensões concretas com descrição do gap.
- Diretrizes de execução não são ações (isso é do Plano de 16 Semanas) — são princípios do "como" operar.

## Formato de saída
JSON matching `BlueprintReport`.
