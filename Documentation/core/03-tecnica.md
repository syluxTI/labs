# CORE: documentação técnica

> **Público:** equipe técnica (desenvolvimento, manutenção, suporte N2/N3).
> **Revisado em:** 2026-09-18 · **Fonte:** commit `1ed151d5`.
> **Complementos:**
> - referência de API: [api/openapi.yaml](api/openapi.yaml) (visualizador em [api/index.html](api/index.html));
> - regras de negócio: [01-visao-geral.md](01-visao-geral.md);
> - problemas conhecidos: [05-erros-conhecidos.md](05-erros-conhecidos.md).

## Sumário

1. [Arquitetura](#1-arquitetura)
2. [Onde fica o código](#2-onde-fica-o-código)
3. [Frontend](#3-frontend)
4. [Edge Functions](#4-edge-functions)
5. [Fluxos principais (pipelines)](#5-fluxos-principais-pipelines)
6. [Banco de dados](#6-banco-de-dados)
7. [IA](#7-ia)
8. [Integrações externas](#8-integrações-externas)
9. [Segredos e variáveis de ambiente](#segredos-e-variáveis-de-ambiente)
10. [Deploy](#10-deploy)
11. [Desenvolvimento local e testes](#11-desenvolvimento-local-e-testes)
12. [Pontos de atenção para quem vai mexer](#12-pontos-de-atenção-para-quem-vai-mexer)

---

## 1. Arquitetura

```mermaid
flowchart TB
    subgraph Browser["Navegador (React 18 + Vite, SPA no Netlify)"]
        UI["Páginas /core/*<br/>src/pages/core"]
        Hooks["Hooks TanStack Query<br/>src/hooks/core"]
        Lib["Regras puras / view-models<br/>src/lib/core*, src/data/core"]
        UI --> Hooks --> Lib
    end

    subgraph Supabase["Supabase (projeto blrufsaciiefiujeeifn)"]
        PG[("Postgres<br/>schema core + shared + public")]
        EF["Edge Functions (Deno)<br/>core-*, generate-core-*"]
        ST[("Storage<br/>core-documents, chat-attachments")]
        RT["Realtime"]
        CRON["pg_cron + pg_net"]
    end

    Hooks -- "coreClient (schema core) / supabase" --> PG
    Hooks -- "functions.invoke" --> EF
    Hooks -- upload/signed URL --> ST
    RT -- "meetings, onboarding_documents, chat" --> Hooks
    EF --> PG
    CRON -- "*/5 min: core-poll-meeting-transcripts" --> EF
    PG -- "trigger kick_analise_imersao (net.http_post)" --> EF

    EF --> ANT["Anthropic<br/>(Claude Sonnet 4.6 / Haiku 4.5)"]
    EF --> GOO["Google Workspace<br/>Calendar · Meet · Drive"]
    EF --> RES["Resend (e-mail)"]
    EF --> MD["MarkItDown (conversão de docs)"]
    EF --> SEN["Sentry"]
```

**Princípios que valem para todo o módulo:**
- **O banco é a fonte da verdade do fluxo.** A fase atual (`core.cycles.current_fase`) avança **por trigger** quando o critério da fase é satisfeito (`core.fase_complete`). O frontend só espelha esses critérios (`src/data/core/fase-quests.ts`).
- **As Edge Functions fazem o que o cliente não pode fazer direto:** chamar IA, Google e e-mail, e as operações que precisam da service role. Todas estão com `verify_jwt = false` e **verificam a autenticação dentro da função** (ver a seção 4.2).
- **Números vêm do código, texto vem da IA.** Cálculos (matriz, KPIs, contagens) são determinísticos; a IA só produz texto e sugestões.
- **O trabalho humano tem precedência.** Os seeds da IA gravam `status='approved'` + `seeded_from`, e qualquer salvamento humano bloqueia a IA de sobrescrever (`_shared/*-seed.ts`).

## 2. Onde fica o código

| Caminho | Conteúdo | Tamanho |
|---|---|---|
| `src/pages/core/` | Páginas globais de staff (Agenda, Carteira, Empresas, Pipeline, Equipe, Inbox, Notificações, Roteiros), páginas públicas e `engagements/fase1..fase7`, `perfil/` | 54 arquivos, ~27 mil linhas |
| `src/components/core/` | Console do consultor (`console/`), views puras (`arquitetura/`, `priorizacao/`, `consolidacao/`), `diagnostico/`, `dashboard/`, 14 PDFs em `pdf/` (@react-pdf) | 116 arquivos, ~26 mil linhas |
| `src/hooks/core/` | Acesso a dados (TanStack Query) | 48 arquivos, ~9,6 mil linhas |
| `src/lib/core-*.ts`, `src/lib/core/` | Motor metodológico, view-models, regras (gates, agenda) | ~9 mil linhas |
| `src/data/core/` | Conteúdo estático: roteiros, checklist, Termo, slots de documentos, critérios por fase | 18 arquivos |
| `src/integrations/supabase/core-client.ts`, `core-types.ts` | Cliente do schema `core` e tipos gerados | |
| `src/components/layout/CoreLayout.tsx`, `CoreSidebar.tsx` | Shell e menu do CORE | |
| `supabase/functions/core-*`, `generate-core-*`, `invite-core-leader` | 42 Edge Functions | |
| `supabase/functions/_shared/` | Helpers: `core-matriz.ts`, `cs-pool.ts`, `gcal-busy.ts`, `booking-rules.ts`, `core-devolutiva.ts`, `core-consultores/`, seeds, `anthropic-tool.ts`, `sentry.ts`… | |
| `supabase/migrations/` | Schema `core` (baseline `20260608000000` + ~35 migrations com `core` no nome) | |
| `docs/core/` | Metodologia: cálculo, roteiros, prompts dos consultores e agentes, protótipos HTML | |

---

## 3. Frontend

### 3.1 Controle de acesso

1. **`StaffShell`** envolve `/core`, mas não bloqueia nada: só mostra a barra de troca de produto para o staff.
2. **`CoreLayout`** (`src/components/layout/CoreLayout.tsx:69-101`) é o **único guard real**:
   - usuário não logado vai para `/login?redirect=…`;
   - sem acesso ao CORE (`hasCoreAccess = isStaff || hasProductAccess("core")`) vai para `/produtos`;
   - quem não é staff, com `visibility.core.is_enabled === false`, vai para `/produtos`.
3. **Papéis:**
   - `AuthContext`: `isStaff = role !== 'client'`, com os papéis `admin | director | consultant | cs | client`;
   - `useCoreRole()` deriva o papel no CORE: `staff` > `owner` (membro da empresa ativa com engagement) > `leader` (`engagement_participants` ativo) > `none`.
4. **Escrita:** o padrão é `canEdit = isStaff && !isCS`, o que deixa o CS em somente leitura.
5. **Bloqueio de fase:** aplicado **só no menu** (`CoreSidebar.tsx:458-474`) e nas páginas de Perfil. As outras páginas não checam, ver `SEG-15`.

### 3.2 Rotas

Há 67 entradas de rota em `src/App.tsx`: 3 fora do shell, e dentro de `/core` 63 filhas, das quais 11 são redirecionamentos.

| Grupo | Rotas | Observações |
|---|---|---|
| Públicas | `/core/book/:token` (agendamento do líder), `/core/reset-password` | Sem login. |
| Legado | `/produtos/core` | Sem guard, dados fictícios (`BUG-26`). |
| Staff (globais) | `/core` (Dashboard), `agenda`, `agenda/reagendar/:meetingId`, `carteira`, `equipe`, `empresas`, `empresas/:companyId`, `pipeline`, `inbox`, `notificacoes`, `roteiros` | Guard por página (`isStaff` / papel). `equipe` e `inbox` não têm guard. |
| Ferramentas do consultor | `empresas/:companyId/engagements/:id/{matrizes, diagnostico-estrutural, arvore-problema, priorizacao/editor, arquitetura/editor, checkpoint, atas/:ataId, avaliacao-lideranca, entrevistas/:meetingId/roteiro, registro-reunioes, direcionamento}` | `CoreEmpresaDetalhe` é o layout (`<Outlet>`). As rotas antigas `/core/engagements/:id/<ferramenta>` redirecionam para cá (`RedirectEngagementToolToEmpresa`). |
| Cliente/engagement | `engagements`, `engagements/:id` e as filhas `termo`, `imersao`, `documentos`, `agendar-entrevista`, `lideres`, `diagnostico`, `diagnostico-inicial`, `meu-pilar`, `perfil`, `perfil/:area`, `score-maturidade`, `agendar-devolutiva`, `priorizacao`, `arquitetura`, `execucao`, `execucao/lider-definitivo/:pilar`, `kanban`, `checklists`, `guia-implementacao`, `controle`, `relatorio-evolucao`, `registro-reunioes`, `consolidacao`, `comparativo-final`, `score-final`, `direcionamento`, `mapa` | Abertas a quem passa pelo `CoreLayout`. O limite real dos dados é a RLS. `meu-pilar` é órfã. |

### 3.3 Acesso a dados (hooks)

- **Clientes:**
  - `coreClient` (`db.schema = 'core'`), que reaproveita o token do `supabase` principal;
  - `supabase` para `public` (companies, profiles, chat);
  - `supabase.schema("shared")` para os bloqueios de agenda e `user_roles_v2`.
- **Query keys:** prefixo `["core", …]`, com exceções no chat e nas notificações.
- **Formulários:** não usam react-hook-form; são `useState` local + mutations. Zod só nos espelhos dos schemas de IA.
- **Realtime:** o canal `core-notifications-sync` escuta `core.meetings` e `core.onboarding_documents`.
- **Polling:** 5 min (inbox, notificações), 60 s (status de convite) e dinâmico (reunião em extração).

| Hook | Dados | Edge Functions / RPC |
|---|---|---|
| `useCoreRole`, `useCoreAccess`, `useCoreJourneyProgress` | papel, acesso, estado das fases | — |
| `useEngagements`, `useCycles` (+ `useSetCyclePilares`, `useSet*Published`, `useToggleLideresSkipped`) | engagement e ciclo | — |
| `useArtifacts` (+ `useSignArtifact`, `useReopenArtifact`, `useUpsertArtifact`) | todos os documentos do ciclo (`core.artifacts`) | — |
| `useCoreMeetings` | reuniões do ciclo | `core-create-meeting`, `core-delete-meeting`, `core-extract-interview`, `core-fetch-meeting-artifacts` |
| `useCoreAgenda` | agenda global | `core-reschedule-meeting`, `core-transfer-meeting`, `core-list-cs-calendar-events`, `core-get-cs-availability` |
| `useCSAvailability` | slots de entrevista do dono e de devolutiva | `core-get-cs-availability`, `core-book-dono-interview`, `core-book-devolutiva` |
| `useLeaderContacts` | líderes | `core-add-leader-contact`, `core-send-leader-invites`, `core-confirm-imersao-docs`, `core-promote-leader-contact`, `core-promote-leader-to-platform`, `core-manage-leader` |
| `useLeaderInviteStatus` | status dos convites | RPC `core_leader_invite_status`, `core-resend-leader-invite` |
| `useParticipants` | líderes definitivos | `invite-core-leader` (legado) |
| `useClassifyLeaderPilar` | valida o cargo × pilar | `core-classify-leader-pilar` |
| `useOnboardingDocuments` | Documentos Frios | `core-score-document`, `core-reopen-document`, `core-move-document`, `core-conclude-doc-validation` + Storage `core-documents` |
| `useMatrizDecisao` | matriz e notas | `core-compute-matriz` (ver `BUG-03`) |
| `useImersaoAnalise`, `usePerfilIdeal`, `useRegenerateCoreAta`, `useGenerateReport(fn)` | documentos por IA | `core-analyze-imersao`, `core-generate-perfil-ideal`, `generate-core-ata`, `generate-core-*` |
| `usePlanProgress`, `useKpiMeasurements`, `useNps` | Kanban, KPIs, NPS | — |
| `useCorePortfolio`, `useCoreCarteira`, `useCoreEmpresas`, `useCoreClienteDetalhe` | telas de gestão | — |
| `useCoreInboxConversations`, `useCoreUnreadCompanyChats`, `useCoreNotifications` | chat e notificações | RPCs `core_my_read_message_ids`, `core_unread_companies_for_me` |
| `useConnectGoogleCalendar` | OAuth Google do staff | `google-calendar-auth` |

### 3.4 Lógica de negócio no frontend

- **`src/lib/core-matriz.ts`:** o motor da Matriz de Decisão (§A2–A9, §B1–B5). É **cópia manual** de `supabase/functions/_shared/core-matriz.ts` e as duas precisam ser mantidas iguais.
- **`src/lib/core-methodology.ts`:** constantes (pilares, subcritérios, fases, ciclos), o ajuste por evidência (nota ≥ 4 sem evidência vira 3), o modelo **antigo** de hipóteses de priorização (viabilidade 3–9, secundário ≥ 60%) ainda usado no editor da Priorização (`BUG-12`) e `AGENT_STATUS`.
- **`src/lib/core/*`:**
  - view-models puros: `priorizacao-view`, `arquitetura-view`, `consolidacao-view`, `diagnostico-documento`;
  - regras: `fase-gate`, `devolutiva-gate`, `booking-rules` (24 h, carência de 15 dias), `proximo-passo`, `plano-kanban`, `meeting-attendance`, `doc-validation`.
- **`src/data/core/fase-quests.ts`:** espelho dos critérios de `core.fase_complete`. Se um mudar, os três precisam mudar juntos: SQL, `fase-quests.ts` e `doc-validation.ts`.

---

## 4. Edge Functions

A referência completa de request, response e erros está em **[api/openapi.yaml](api/openapi.yaml)**.

### 4.1 Inventário

**Legenda:**
- **Gatilho:** UI = frontend · SRV = outra função · CRON = pg_cron · TRG = trigger SQL · PUB = página pública.
- **Auth:**
  - `staff` = `is_internal_staff()`;
  - `dono` = dono ou co-dono do engagement;
  - `svc` = service role;
  - `cron` = `CORE_POLL_CRON_SECRET`;
  - `JWT*` = qualquer usuário logado, sem checar papel ⚠️.

| Função | Grupo | Gatilho | Auth | IA | O que faz |
|---|---|---|---|---|---|
| `core-get-cs-availability` | Agenda | UI | staff · dono (modo STRICT) | — | Slots livres: pool de entrevista do dono, pool de devolutiva ou agenda de um host. |
| `core-book-dono-interview` | Agenda | UI | staff · dono | — | Agenda a entrevista do dono; host por rodízio (`cs_pool`). |
| `core-book-devolutiva` | Agenda | UI | staff · dono | — | Agenda a devolutiva (gate + carência de 15 dias para o cliente); rodízio (`diagnostico_pool`). |
| `core-get-booking` | Agenda | PUB | token | — | Estado do link do líder + slots do CS. |
| `core-book-leader-interview` | Agenda | PUB | token | — | Líder agenda a entrevista e consome o token. |
| `core-create-meeting` | Agenda | UI, SRV | svc · **JWT*** | — | Cria a sala Meet (transcrição ligada) + evento Google. |
| `core-reschedule-meeting` | Agenda | UI | staff | — | Reagenda (novo evento e sala); entrevista do dono volta ao rodízio. |
| `core-transfer-meeting` | Agenda | UI | staff | — | Troca o host mantendo o link do Meet. |
| `core-delete-meeting` | Agenda | UI | svc · **JWT*** | — | Cancela o evento e marca `cancelled`. |
| `core-list-cs-calendar-events` | Agenda | UI | staff | — | Lê as agendas Google conectadas (somente leitura). |
| `core-add-leader-contact` | Líderes | UI | staff · dono | — | Cadastra o contato de líder (sem login). |
| `core-send-leader-invites` | Líderes | UI | staff · dono | — | Cria o token (14 dias) e envia e-mail aos contatos pendentes. |
| `core-resend-leader-invite` | Líderes | UI | staff · dono | — | Reenvia o link (cooldown de 10 min) e invalida os anteriores. |
| `core-classify-leader-pilar` | Líderes | UI | **nenhuma** ⚠️ | Haiku | Valida a descrição do cargo × pilar. |
| `core-promote-leader-contact` | Líderes | UI | staff | — | Contato entrevistado → usuário (convite GoTrue). |
| `core-promote-leader-to-platform` | Líderes | UI | staff · dono | — | Líder definitivo: conta + vínculo com a empresa + participant + e-mail (Resend). |
| `core-manage-leader` | Líderes | UI | staff · dono | — | Bloquear, desbloquear, editar (nome, e-mail, senha, pilares). |
| `invite-core-leader` | Líderes | UI (legado) | staff · dono | — | Fluxo antigo de convite. **Sem entrada no `config.toml`.** |
| `core-confirm-imersao-docs` | Documentos | UI | staff · dono | — | Cliente conclui o envio (todos os slots resolvidos). |
| `core-score-document` | Documentos | UI | staff | — | Nota 1–5 do consultor por subcritério → recálculo parcial da matriz. |
| `core-move-document` | Documentos | UI | staff | — | Move o documento de slot, apaga as notas e reabre. |
| `core-reopen-document` | Documentos | UI | staff | — | Reabre a avaliação e apaga as notas. |
| `core-conclude-doc-validation` | Documentos | UI | staff | — | Aval do consultor (`imersao_docs_validated_at`). **`BUG-01`** |
| `core-analyze-document` | Documentos | nenhum | svc · cron · **JWT*** | Sonnet | Análise de documento por IA. **Sem uso**, substituída pela nota humana. |
| `core-poll-meeting-transcripts` | Pipeline | CRON (5 min) | svc · cron | — | Busca transcrições, gera atas e reextrai entrevistas pendentes. |
| `core-fetch-meeting-artifacts` | Pipeline | UI, SRV | svc · cron · **JWT*** | — | Puxa a transcrição (Meet ou Gemini) e a gravação; dispara a extração. |
| `core-extract-interview` | Pipeline | UI, SRV | svc · **JWT*** | Haiku | Transcrição → respostas do roteiro; encadeia notas, sinais e perfil. |
| `core-score-pilar` | Pipeline | SRV | svc · cron | Sonnet | Notas 1–5 por subcritério e respondente, a partir das entrevistas. |
| `core-derive-signals` | Pipeline | SRV | svc · cron | Sonnet | Sinais §A4–A8 → matriz completa + justificativa + Árvore de Problema. |
| `core-compute-matriz` | Pipeline | SRV (+UI quebrada) | svc · cron | — | Agregação determinística → `core.matriz_decisao`. |
| `core-analyze-imersao` | Pipeline | TRG, UI | svc · cron · staff | Sonnet | Matrizes de Coerência e Validação. |
| `core-generate-perfil-ideal` | IA | SRV, UI | svc · staff | Sonnet | Perfil Ideal (4 áreas × 5 dimensões), como rascunho. |
| `generate-core-diagnostico` | IA | UI | staff · svc · cron | Sonnet (bg) | Relatório de Inteligência (15 slides) + seed do Diagnóstico Estrutural. |
| `generate-core-mapa-decisao` | IA | UI | staff | Sonnet (síncrona) | Mapa de Decisão + seed do gate. |
| `generate-core-okr` | IA | UI | staff | Sonnet (bg) | OKR do pilar + seeds de OKR, KPIs e RACI. |
| `generate-core-plano-16-semanas` | IA | UI | staff | Sonnet (bg) | Plano 4×4 semanas + seed do gate. |
| `generate-core-ata` | IA | CRON, UI | svc · staff (papéis vanguard) | Sonnet | Ata da reunião a partir da transcrição (até 4 por execução). |
| `generate-core-relatorio-evolucao` | IA | UI | staff · svc · cron | Sonnet (bg) | Relatório de Evolução (números do banco). |
| `generate-core-relatorio-final` | IA | UI | staff · svc · cron | Sonnet (bg) | Parecer Executivo. |
| `generate-core-blueprint` | IA | nenhum | staff | Sonnet | **Legado**: o Blueprint saiu do produto em 09/2026. |
| `generate-core-pestel-completo` | IA | nenhum | staff · svc · cron | Sonnet (bg) | **Desligada** na UI desde 03/09/2026. |
| `core-debug-fetch-transcript` | Debug | nenhum | **nenhuma** ⚠️ | — | Ferramenta de debug exposta. **`SEG-01`: remover.** |
| `google-calendar-auth` *(compartilhada)* | Integração | UI | POST: JWT*; GET: público | — | OAuth do Google Calendar pessoal do staff. |

### 4.2 Padrões de implementação

- **CORS:** `_shared/cors.ts` (`Access-Control-Allow-Origin: *`). Só `OPTIONS` é tratado à parte; qualquer outro método cai no handler principal.
- **Auth dentro da função:** `admin.auth.getUser(token)` + `rpc("is_internal_staff")` ou comparação com `engagements.owner_user_id`. As funções internas comparam o bearer com a service role ou com `CORE_POLL_CRON_SECRET`. **Há cinco padrões diferentes no código**; ao criar uma função, prefira "staff ou dono validado", nunca "qualquer JWT".
- **Execução em segundo plano:** os geradores longos respondem `202` e continuam com `EdgeRuntime.waitUntil`, porque o gateway corta em cerca de 150 s. A UI consulta o artefato por até 8 min (`ReportActions.tsx`).
- **Chamadas à Anthropic, em três estilos:**
  - `fetch` + regex de JSON (ata, mapa, okr, plano, blueprint);
  - `_shared/parse-ai-json.callAnthropicTool` (tool-use sem streaming: `score-pilar`);
  - **`_shared/anthropic-tool.callAnthropicTool`** (streaming + watchdog + zod + passada de reparo: diagnóstico, evolução, final, PESTEL). **Use este último em código novo.**
- **Observabilidade:** `_shared/sentry.ts` (`captureError`) na maioria das funções, e logs estruturados (`log.info`).
- **Fuso horário:** os horários de reunião são gravados como horário de Brasília e o offset `-03:00` está fixo no código. O runtime roda em UTC, o que já causou bugs (`BUG-07`, `BUG-24`).

---

## 5. Fluxos principais (pipelines)

### 5.1 Da entrevista à Matriz de Decisão

```mermaid
sequenceDiagram
    autonumber
    participant Cron as pg_cron (5 min)
    participant Poll as core-poll-meeting-transcripts
    participant Fetch as core-fetch-meeting-artifacts
    participant G as Google Meet/Drive
    participant Ext as core-extract-interview
    participant Score as core-score-pilar (×5)
    participant Sig as core-derive-signals
    participant Mat as core-compute-matriz
    participant Perf as core-generate-perfil-ideal
    participant DB as Postgres (core.*)

    Cron->>Poll: POST (bearer = cron secret)
    Poll->>Fetch: reuniões sem transcrição (até 10)
    Fetch->>G: conferenceRecords / transcripts (fallback: notas do Gemini)
    Fetch->>DB: meetings.transcript, transcript_status=ready, extraction_status=pending
    Fetch->>Ext: dispara extração
    Ext->>DB: meetings.extraction (Haiku, 2 passadas), extraction_status=ready
    Ext->>Score: 5 pilares
    Score->>DB: subcriterio_scores (dono/leader), apaga e insere
    Ext->>Sig: sinais §A4–A8
    Sig->>Mat: modo completo (com sinais)
    Mat->>DB: upsert matriz_decisao
    Sig->>DB: artifacts matriz_justificativa + arvore_problema (em segundo plano)
    Ext->>Perf: Perfil Ideal (rascunho)
    Note over DB: trigger advance_from_meeting → fase_complete('imersao')
```

- Cada extração (dono **e** cada líder) roda a cadeia inteira de novo. A cadeia é idempotente, mas tem custo de IA.
- Na fase 3 do poller, entrevistas com transcrição pronta e extração `pending`/`failed`/travada (mais de 10 min em `processing`) são reextraídas.

### 5.2 Documentos da Imersão

```mermaid
flowchart LR
    U["Cliente envia arquivo<br/>(Storage core-documents)"] --> D["onboarding_documents<br/>analysis_status=pending"]
    D -->|"consultor aprova + notas"| S["core-score-document"]
    S --> SC[("subcriterio_scores<br/>respondent_kind=document")]
    S --> M["core-compute-matriz (parcial)"]
    D -->|"reprova (feedback)"| R["rejected"]
    D -->|"mover / reabrir"| MV["core-move-document / core-reopen-document<br/>(apaga notas, volta a pending,<br/>limpa imersao_docs_validated_at)"]
    C["Cliente: Concluir esta etapa"] --> CF["core-confirm-imersao-docs<br/>imersao_docs_confirmed_at"]
    V["Consultor: Concluir validação"] --> CV["core-conclude-doc-validation<br/>imersao_docs_validated_at"]
```

- **Regra §B4:** uma nota de documento prevalece sobre as notas de entrevista no mesmo subcritério.
- **Modo parcial da matriz:** o modo parcial (`core-compute-matriz` só com `cycle_id`) atualiza as notas e o Índice e **preserva** a decisão anterior.

### 5.3 Avanço de fase

As triggers `advance_from_artifact`, `advance_from_meeting`, `advance_from_doc`, `advance_from_leader` e `advance_from_cycle_flag` chamam `core.advance_fase_if_complete(cycle_id)`. Essa função avança em cascata enquanto `core.fase_complete` for verdadeiro e, depois da consolidação, marca `engagements.status = 'completed'`. Ao sair da Imersão, a trigger `kick_analise_imersao` chama `core-analyze-imersao` via `net.http_post`.

### 5.4 Agendamento

```mermaid
flowchart LR
    A["Cliente abre o calendário"] --> B["core-get-cs-availability<br/>(modo STRICT)"]
    B --> C["RPC compute_cs_pool_availability /<br/>compute_diagnostico_pool_availability"]
    C --> D["Filtro Google Calendar (fail-closed)<br/>+ agenda do consultor do ciclo"]
    D --> E["Cliente escolhe o slot"]
    E --> F["core-book-dono-interview / core-book-devolutiva"]
    F --> G["pickNextCSForSlot: rodízio<br/>(mais tempo sem receber → menos no dia → menos na semana → aleatório)"]
    G --> H["INSERT core.meetings<br/>(índice único host+data+hora)"]
    H --> I["core-create-meeting → Meet + Calendar"]
```

- **Grade de horários:** `core.compute_host_availability` (`20260828120000`) usa 5 janelas de 1 h em dias úteis, com teto de 3 reuniões por dia **somando todos os produtos**, 30 min de intervalo e bloqueios manuais.
- **Proteções:** a trigger `enforce_meeting_not_blocked` impede reunião sobre bloqueio, e o índice único `core_meetings_host_slot_active_uniq` impede agendamento duplicado.
- **Entrevista de líder:** o host é sempre o `engagements.cs_user_id`, sem rodízio.

---

## 6. Banco de dados

### 6.1 Visão geral

- **Schema `core`:** 17 tabelas, **sem views e sem ENUMs**. Todos os vocabulários são `CHECK` em colunas `text`. Está exposto no PostgREST (`config.toml`).
- **Tabelas novas:** o schema não tem `ALTER DEFAULT PRIVILEGES`, então **toda tabela nova precisa de GRANT explícito** (lição de `20260817180000`).
- **Dados CORE fora do schema:**
  - `shared.consultant_blocked_times` (bloqueios de agenda, compartilhados com o Vanguard);
  - `public.chat_messages`/`chat_participants`/`chat_message_reads` (`product='core'`);
  - `shared.company_entitlements` (`product='core'`);
  - `shared.profiles.is_active_core`.
- **Histórico:** o que é anterior a 08/06/2026 foi colapsado no baseline. As migrations originais estão em `supabase/migrations_archive_20260608/`.

```mermaid
erDiagram
    SHARED_COMPANIES ||--o| ENGAGEMENTS : "company_id (único)"
    ENGAGEMENTS ||--|{ CYCLES : "engagement_id"
    ENGAGEMENTS ||--o{ ENGAGEMENT_PARTICIPANTS : "líderes promovidos"
    ENGAGEMENTS ||--o{ LEADER_CONTACTS : "contatos de líder"
    LEADER_CONTACTS |o--o| ENGAGEMENT_PARTICIPANTS : "promoted_participant_id"
    LEADER_CONTACTS ||--o{ BOOKING_TOKENS : "leader_contact_id"
    CYCLES ||--o{ MEETINGS : "cycle_id"
    LEADER_CONTACTS |o--o{ MEETINGS : "leader_contact_id"
    MEETINGS |o--o{ BOOKING_TOKENS : "consumed_meeting_id"
    CYCLES ||--o{ ARTIFACTS : "cycle_id"
    MEETINGS |o--o| ARTIFACTS : "source_meeting_id (ata)"
    ENGAGEMENTS ||--o{ ONBOARDING_DOCUMENTS : "engagement_id"
    CYCLES ||--o{ SUBCRITERIO_SCORES : "cycle_id"
    CYCLES ||--o| MATRIZ_DECISAO : "PK = cycle_id"
    CYCLES ||--o{ PLAN_ACTION_PROGRESS : "cycle_id"
    PLAN_ACTION_PROGRESS ||--o{ PLAN_ACTION_EVIDENCE_REJECTIONS : "progress_id"
    CYCLES ||--o{ KPI_MEASUREMENTS : "cycle_id"
    CYCLES ||--o{ NPS_RESPONSES : "cycle_id"
    CYCLES ||--o{ PERFIL_IDEAL_AREA_VIEWS : "cycle_id"
```

### 6.2 Tabelas

| Tabela | Para que serve | Colunas-chave |
|---|---|---|
| `engagements` | Um relacionamento CORE por empresa (raiz). | `company_id` (único), `owner_user_id`, `cs_user_id` (CS responsável, fonte da verdade), `status` (onboarding/active/paused/completed/cancelled) |
| `cycles` | Ciclo de cerca de 6 meses (N por engagement). | `current_fase` (7 fases), `status`, `pilar_principal/secundario` (≠), `ciclo_maturidade`, `consultant_user_id`, `lideres_skipped`, `imersao_docs_confirmed_at`, `imersao_docs_validated_at`, `priorizacao_published_at`, `arquitetura_published_at` |
| `engagement_participants` | Líderes definitivos (usuários). | `user_id`, `pilar_responsavel text[]`, `active`, `removed_at` |
| `leader_contacts` | Contatos de líder na Imersão (sem login). | `email` (único por engagement entre ativos), `cargo text[]` (inclui financeiro), `status` (pending_interview/interviewed/promoted/archived), `invited_at` |
| `booking_tokens` | Links públicos de agendamento do líder. | `token` (único), `expires_at` (padrão +14 dias), `consumed_at`, `opened_at`, `superseded_at` |
| `meetings` | Reuniões (Meet). | `kind` (entrevista_dono/entrevista_lider/reuniao_quinzenal/devolutiva/consolidacao/other), `status`, `consultant_user_id` (host), `session_date`/`start_time` (horário de Brasília), `transcript*`, `extraction`, `extraction_status`, `attendance_answer` |
| `artifacts` | Todo documento do ciclo (Termo, relatórios, matrizes, atas, OKR…). | `artifact_type` (**sem CHECK**), `fase`, `status` (draft/review/approved/signed/archived), `content jsonb`, `pilar`, `signed_by/at`, `source_meeting_id` |
| `onboarding_documents` | Documentos Frios (metadados; o arquivo fica no Storage). | `slot` (CHECK), `analysis_status` (pending/approved/rejected/not_available/…), `review_feedback`, `file_path` (nulo se "não possuo") |
| `subcriterio_scores` | Notas 1–5. | `pilar` (4 + financeiro), `subcriterio`, `respondent_kind` (dono/leader/document), `respondent_id` (polimórfico, sem FK), `nota`, `confidence`; único `NULLS NOT DISTINCT` |
| `matriz_decisao` | Saída do cálculo (1:1 com o ciclo). | `pilar_scores`, `indice_core`, `indice_classificacao`, `financeiro_score`, `impacto_by_pilar`, `viabilidade`, `sustentacao`, `travado`, `corte`, `pilar_principal/secundario`, `warnings` |
| `plan_action_progress` | Kanban do plano. | `week_number` 1–16, `status`, `evidence_*` (prova + revisão) |
| `plan_action_evidence_rejections` | Histórico de provas rejeitadas (escrito só por trigger). | |
| `kpi_measurements` | Medições de KPI. | `kpi_name`, `value`, `target_value`, `status` (on_track/attention/critical) |
| `nps_responses` | NPS do ciclo. | `score` 0–10, único por respondente |
| `perfil_ideal_area_views` | Quais áreas do Perfil Ideal o dono abriu. | |
| `cs_pool` | Lista "Entrevista do dono". | `user_id`, `active` |
| `diagnostico_pool` | Lista "Apresentação do Diagnóstico". | `user_id`, `active` |

### 6.3 Critérios de fase (`core.fase_complete`)

Versão vigente: `20260903120000_core_diagnostico_sem_checklist.sql`. Foi reescrita 7 vezes; leia o histórico antes de mexer.

| Fase | Critério SQL |
|---|---|
| `imersao` | `termo_alinhamento` signed ∧ `entrevista_dono` (completed ∨ extraction ready) ∧ (≥ 1 `leader_contact` ∨ `lideres_skipped`) ∧ `imersao_docs_confirmed_at` ∧ todo arquivo approved/rejected ∧ `imersao_docs_validated_at` |
| `diagnostico` | `diagnostico_estrutural` signed |
| `priorizacao` | `mapa_decisao` signed |
| `arquitetura` | `plano_16_semanas` signed |
| `execucao_guiada` | `checkpoint_mes3` signed |
| `controle` | `relatorio_evolucao_report` signed |
| `consolidacao` | `relatorio_final_report` signed → `engagements.status='completed'` |

### 6.4 Funções SQL (RPC) e triggers

A referência de API está em [api/openapi.yaml](api/openapi.yaml), na tag "RPC (Banco)".

| Função | Uso |
|---|---|
| `core.advance_fase_if_complete(cycle)` / `core.fase_complete(cycle, fase)` | Motor de fases (chamado pelas triggers). ⚠️ sem checagem de autorização (`SEG-10`). |
| `core.compute_host_availability`, `compute_cs_pool_availability`, `compute_diagnostico_pool_availability` | Grade de horários e pools. ⚠️ executáveis por PUBLIC (`SEG-10`). |
| `core.pick_next_cs()` | Escolhe o CS de um novo engagement (menos clientes ativos). |
| `core.is_engagement_owner`, `is_engagement_leader`, `has_access` | Helpers de RLS. |
| `public.core_leader_invite_status(engagement)` | Status dos convites (nunca devolve o token). |
| `public.core_unread_companies_for_me`, `core_my_read_message_ids`, `mark_core_chat_read` | Chat. |
| `public.grant_company_product` / `revoke_company_product` (+ wrappers por usuário) | Liberar e revogar o CORE (cria engagement e ciclo 1). |
| Triggers | `advance_from_*` (fase), `kick_analise_imersao` (IA ao sair da Imersão), `enforce_meeting_not_blocked`, `clear_slot_not_available`, `log_plan_action_evidence_rejection`, `ensure_cs_in_chat_participants`. |

### 6.5 Regras de acesso (RLS)

| Quem | Acesso |
|---|---|
| **Staff** (`is_internal_staff`, qualquer papel ≠ client **em qualquer produto**) | Acesso total a todas as tabelas `core.*`. |
| **Dono / co-dono** (`is_engagement_owner`: dono **ou qualquer membro da empresa**) | Acesso total a artifacts, meetings, leader_contacts, onboarding_documents, participants, plan_action_progress e kpi_measurements; UPDATE em cycles e engagements; leitura de matriz e notas. |
| **Líder** (`is_engagement_leader`) | Leitura; escrita restrita ao próprio pilar (artifacts, KPIs, Kanban) e aos próprios uploads. |
| Somente staff | `booking_tokens`, `cs_pool`, `diagnostico_pool`. |

⚠️ As regras são mais permissivas do que as edge functions pressupõem: `SEG-02`, `SEG-09`, `SEG-11` e `SEG-12` em [05-erros-conhecidos.md](05-erros-conhecidos.md).

### 6.6 Storage, Realtime e cron

- **Storage:**
  - `core-documents` (privado): documentos, provas do Kanban, PDFs. **Criado fora das migrations** (`OPS-02`). Por convenção, a 1ª pasta é o `auth.uid()` de quem enviou (`src/lib/core-document-upload.ts`);
  - `chat-attachments`: anexos do chat.
- **Realtime:** `core.meetings`, `core.onboarding_documents` e `public.chat_messages`.
- **Cron:** `core-poll-meeting-transcripts` a cada 5 min, com bearer igual ao segredo `core_poll_cron_secret` do vault. **Existe em produção, mas não nas migrations ativas** (`OPS-01`).

---

## 7. IA

| Uso | Modelo | Estilo |
|---|---|---|
| Extração de entrevista | `claude-haiku-4-5-20251001` | 2 passadas, zod estrito, orçamento de 340 s |
| Classificação de cargo do líder | Haiku 4.5 | JSON curto, timeout 12 s |
| Notas por pilar, sinais, Perfil Ideal, análise da Imersão, todos os `generate-core-*` | `claude-sonnet-4-6` | Tool-use; os relatórios longos rodam em segundo plano com streaming |

- **Onde ficam os modelos:** os nomes estão fixos em cada função. Para trocar de modelo, é preciso editar função por função.
- **Contexto dos prompts:**
  - `_shared/core-ref-calculo.ts` injeta a metodologia (cópia de `docs/core/CORE_Ref_Calculo.md`);
  - `_shared/core-consultores/*` guarda os prompts dos 5 agentes consultores;
  - `AGENT_STATUS` liga e desliga cada agente: hoje todos estão `active`, inclusive Receita, apesar de comentários antigos dizerem "pausada".
- **Regras de conteúdo:** o cliente não vê menção à IA; sem travessões; não inventar números; valor conservador na falta de evidência.

## 8. Integrações externas

| Serviço | Para quê | Credencial |
|---|---|---|
| **Google Workspace (conta de serviço via refresh token)** | Criar sala Meet com transcrição automática, eventos de Calendar, ler transcrições e gravações (Meet API v2, Drive v3) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_WORKSPACE_REFRESH_TOKEN` |
| **Google Calendar pessoal do staff (OAuth por usuário)** | Filtro de ocupado na disponibilidade e sobreposição na Agenda | `staff_profiles.google_refresh_token` (via `google-calendar-auth`) |
| **Anthropic** | Toda a IA (seção 7) | `ANTHROPIC_API_KEY` |
| **Resend** | E-mails de convite e acesso de líder | `CONSULTORIA_RESEND_API_KEY` / `RESEND_API_KEY`, `CORE_EMAIL_FROM` / `COMPANY_EMAIL_FROM` |
| **MarkItDown** | Conversão de documentos para texto (usada pela análise de documento, hoje sem uso) | `MARKITDOWN_SERVICE_URL`, `MARKITDOWN_SERVICE_SECRET` |
| **Sentry** | Erros no frontend e nas funções | `SENTRY_DSN`, `ENVIRONMENT` |

## Segredos e variáveis de ambiente

Não existe `.env.example` no repositório (`OPS-06`). Em ambiente local, as funções leem **somente** `supabase/functions/.env`, lido no `supabase start`.

| Variável | Usada por |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Quase todas as funções |
| `SUPABASE_ANON_KEY` | analyze-document, create/delete-meeting, extract-interview, fetch-meeting-artifacts, generate-perfil-ideal, generate-core-ata |
| `ANTHROPIC_API_KEY` | analyze-document, analyze-imersao, classify-leader-pilar, derive-signals, extract-interview, generate-perfil-ideal, score-pilar, todas as `generate-core-*` |
| `CORE_POLL_CRON_SECRET` | analyze-document, analyze-imersao, compute-matriz, derive-signals, fetch-meeting-artifacts, poll-meeting-transcripts, score-pilar, generate-core-{diagnostico, pestel-completo, relatorio-evolucao, relatorio-final}. No banco, é o segredo do vault `core_poll_cron_secret`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Agenda e reuniões (todas as funções que falam com o Google) |
| `GOOGLE_WORKSPACE_REFRESH_TOKEN` | create/delete/reschedule/transfer-meeting, fetch-meeting-artifacts, debug-fetch-transcript |
| `RESEND_API_KEY`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `COMPANY_EMAIL_FROM`, `PUBLIC_APP_URL`, `SITE_URL` | manage-leader, promote-leader-to-platform, resend-leader-invite, send-leader-invites (`SITE_URL` também em invite-core-leader e promote-leader-contact) |
| `MARKITDOWN_SERVICE_URL`, `MARKITDOWN_SERVICE_SECRET` | core-analyze-document |
| `SENTRY_DSN`, `ENVIRONMENT` | `_shared/sentry.ts` |

## 10. Deploy

| O quê | Como chega em produção |
|---|---|
| Frontend | Integração Git do Netlify (`netlify.toml`). |
| Migrations | Merge na `main`: a integração Supabase ↔ GitHub aplica. **Nunca** `supabase db push` em produção sem aprovação explícita (ver `CLAUDE.md`). |
| Edge Functions | `.github/workflows/deploy-supabase.yml` publica, em push para a `main`, **as pastas de função alteradas**. Ele **ignora `_shared/`** (`OPS-04`): depois de mexer só num helper, publique à mão com `npm run deploy:functions -- <nome>`. |
| Função nova | Adicionar `[functions.<nome>] verify_jwt = false` em `supabase/config.toml`. Sem isso, o navegador mostra "CORS error". |
| Configuração de Auth | **Nunca** `supabase config push` (sobrescreve o `site_url` de produção). |

## 11. Desenvolvimento local e testes

```bash
npm run dev                 # frontend em http://localhost:8080
npm run supabase:start      # Postgres + Auth + Functions + Studio (Docker)
npm run supabase:reset      # recria o banco aplicando todas as migrations
npm run test                # vitest (inclui os ~51 arquivos de teste do CORE)
npm run lint
npm run typecheck           # tsc -b — NÃO use `npx tsc --noEmit` (não checa nada)
deno check supabase/functions/<nome>/index.ts   # funções ficam fora do typecheck
```

- **Stack local:** copie `.env.local.example` → `.env.local` com a anon key local e reinicie o Vite.
- **Limitações locais conhecidas:**
  - o bucket `core-documents` e o cron do poller **não existem** num banco recriado só a partir das migrations (`OPS-01`, `OPS-02`);
  - a trigger `kick_analise_imersao` tem a URL de produção fixa (`OPS-03`).
- **Onde estão os testes:**
  - `src/lib/__tests__/core-*.test.ts` (motor, inclusive regressões com dados reais: `core-matriz-palomares-prod`, `-regen-prod`);
  - `src/lib/core/__tests__/` (view-models e regras);
  - `src/hooks/core/__tests__/`, `src/components/core/**/__tests__/`, `src/pages/core/**/__tests__/`;
  - testes Deno em `supabase/functions/_shared/*.test.ts` (`deno test --no-check`).
- **Lacunas:** Fases 5–7, CoreLayout/Sidebar, `useCoreRole`, hooks de líderes e reuniões, testes SQL (`DT-04`).

## 12. Pontos de atenção para quem vai mexer

1. **Cópias manuais:** `src/lib/core-matriz.ts` ↔ `_shared/core-matriz.ts`; schemas de extração; roteiros (`src/data/core/entrevista-*-roteiro.ts` ↔ `core-extract-interview/prompts.ts`, onde nasceu o `BUG-04`); critérios de fase (SQL ↔ `fase-quests.ts` ↔ `doc-validation.ts`). **Mude sempre os dois lados.**
2. **Tipos:** corrija o import de `core-client.ts` (`DT-01`) antes de confiar no `tsc`. Hoje, erros de tipo reais se perdem entre 477 falsos.
3. **Chamadas a funções:** prefira `invokeEdgeFunction` (`src/integrations/supabase/invoke.ts`), que renova o token, a `supabase.functions.invoke` direto (`DT-03`).
4. **Pilares:** são 4 na maioria dos CHECKs (`gestao|pessoas|operacao|receita`). `subcriterio_scores` e `leader_contacts.cargo` aceitam também `financeiro`, e o Perfil Ideal usa outra lista (`comercial_marketing|financeiro|gestao|pessoas`).
5. **`pilar_responsavel` e `cargo` são arrays** desde maio de 2026. Código antigo que trata esses campos como string é bug (`BUG-02`, `BUG-20`).
6. **Fuso horário:** grave e compare sempre em horário de Brasília de forma explícita; o runtime roda em UTC.
7. **Novas tabelas no schema `core`:** GRANT explícito + RLS + revisar se o dono precisa mesmo de escrita.
8. **Nova edge function:** entrada no `config.toml`, checagem de auth dentro da função (staff ou dono validado) e `captureError`.
