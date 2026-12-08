# Módulo CORE

> Documentação revisada em **2026-09-18** sobre o commit `1ed151d5`.

O CORE é o programa de consultoria estruturada da BRL: um ciclo de cerca de 6 meses, em 7 fases (Imersão → Diagnóstico → Priorização → Arquitetura → Execução Guiada → Controle → Consolidação), que transforma entrevistas e documentos da empresa em uma decisão de foco e um plano de 16 semanas.

## Por onde começar

| Você é… | Leia primeiro | Depois |
|---|---|---|
| **Área gestora** | [01 · Visão geral e regras de negócio](01-visao-geral.md) | [04 · Status](04-status.md) → [06 · Planejamento](06-planejamento.md) |
| **Admin do CORE** | [02 · Guia do administrador](02-guia-admin.md) | [01 · Visão geral](01-visao-geral.md) → seção 6 do guia (problemas conhecidos) |
| **Equipe técnica** | [03 · Documentação técnica](03-tecnica.md) | [API (Swagger)](api/openapi.yaml) → [05 · Erros conhecidos](05-erros-conhecidos.md) |

## Documentos

| Arquivo | Conteúdo |
|---|---|
| [01-visao-geral.md](01-visao-geral.md) | O que é o CORE, quem participa, as 7 fases, como as notas e a decisão são calculadas, regras de agenda, uso de IA e glossário. |
| [02-guia-admin.md](02-guia-admin.md) | Permissões por papel, telas de gestão e passo a passo da operação por fase. |
| [03-tecnica.md](03-tecnica.md) | Arquitetura, código, frontend, as 43 edge functions, pipelines, banco (tabelas, gates, RLS), IA, integrações, segredos, deploy e testes. |
| [api/openapi.yaml](api/openapi.yaml) | **Swagger** (OpenAPI 3.0.3): 43 edge functions + 17 RPCs, com request, response, erros e a regra de autenticação de cada uma. Validado com Redocly. |
| [api/index.html](api/index.html) | Visualizador Swagger UI do `openapi.yaml` (somente leitura: "Try it out" está desligado para não chamar produção por engano). |
| [04-status.md](04-status.md) | O que funciona, o que funciona com ressalvas e o que está quebrado, por área. |
| [05-erros-conhecidos.md](05-erros-conhecidos.md) | Catálogo dos 58 problemas encontrados (segurança, bugs, operação, dívida técnica), com gravidade, local e correção sugerida. |
| [06-planejamento.md](06-planejamento.md) | Linha do tempo, itens concluídos, em andamento, pendentes e abandonados, branches paradas e próximos passos sugeridos. |

## Situação em uma frase

A base funciona e é bem testada. Porém há **5 brechas críticas de segurança** e **3 funcionalidades quebradas** do dia a dia, e as fases 5–7 ainda não fecham o ciclo por completo (sem nova medição e sem Ciclo 2). Detalhes em [04-status.md](04-status.md).

## Ver a API no navegador

```bash
npx serve Documentation      # na raiz do repositório
# abrir http://localhost:3000/core/api/
```

Ou importe `api/openapi.yaml` no Postman, no Insomnia ou em https://editor.swagger.io.

## Outras fontes no repositório

- `docs/core/`: metodologia original (cálculo, roteiros de entrevista, prompts dos consultores e dos agentes, protótipos HTML).
- `CLAUDE.md`: comandos, stack local, regras de deploy e de migrations.
