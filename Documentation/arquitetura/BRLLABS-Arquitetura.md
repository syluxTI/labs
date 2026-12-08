# BRLLABS — Arquitetura, Endpoints e Contratos

**Gerado automaticamente a partir do código** em 2026-10-15 · commit `8b5e6ee6` por `scripts/docs-arquitetura.mjs`.

Este documento descreve **o que existe, para que serve, o que consome e para onde vai** em cada camada da plataforma BRL Labs.
Os fatos (assinaturas, DTOs, tabelas, variáveis de ambiente, rotas, chamadores) são extraídos do fonte na hora da geração —
nenhuma lista aqui foi digitada à mão, então ela não divergir do código é consequência do processo, não de disciplina.

> **Como atualizar:** `npm run docs:arquitetura`. O comando regenera o Markdown em `Documentation/arquitetura/` e o PDF na raiz.

**O que este documento cobre:** a superfície de cada camada — endpoint por endpoint, tabela por tabela, hook por hook: assinatura, contrato de entrada e saída,
dependências e consumidores.

**O que ele não cobre:** o passo a passo interno de cada função (isso é o código), as políticas de RLS linha por linha (estão em `supabase/migrations/`),
o diagrama entidade-relacionamento do banco (em `Documentation/database-er/`) e a documentação de produto do CORE (em `Documentation/core/`).


## Sumário

1. [Visão geral](#1-visão-geral)
2. [Stack, comandos e ambientes](#2-stack-comandos-e-ambientes)
3. [Papéis, portais e rotas](#3-papéis-portais-e-rotas)
4. [Camada de dados: clients, schemas e tabelas](#4-camada-de-dados-clients-schemas-e-tabelas)
5. [Endpoints — Edge Functions](#5-endpoints--edge-functions)
6. [Módulos compartilhados das functions (`_shared`)](#6-módulos-compartilhados-das-functions-_shared)
7. [Camada de acesso a dados no front: hooks](#7-camada-de-acesso-a-dados-no-front-hooks)
8. [Regras de negócio: `src/lib`](#8-regras-de-negócio-srclib)
9. [Estado global: contexts](#9-estado-global-contexts)
10. [Definições estáticas: `src/data` e `src/types`](#10-definições-estáticas-srcdata-e-srctypes)
11. [Páginas e componentes](#11-páginas-e-componentes)
12. [Integrações externas](#12-integrações-externas)
13. [Fluxos ponta a ponta](#13-fluxos-ponta-a-ponta)
14. [CI/CD, deploy e migrations](#14-cicd-deploy-e-migrations)
15. [Apêndice: índice reverso](#15-apêndice-índice-reverso)


## 1. Visão geral

O BRLLABS é um **monólito de front-end multi-produto** (React + Vite) sobre um **backend Supabase**: Postgres com vários schemas,
GoTrue para autenticação e Edge Functions em Deno para tudo que não pode acontecer no browser (chave de terceiro, IA, e-mail, pagamento, calendário).

Não existe servidor de aplicação próprio. Toda leitura/escrita simples vai do browser direto ao Postgres via PostgREST (com RLS mandando no que é visível),
e toda operação privilegiada vai para uma Edge Function, que usa `service_role` depois de validar quem chamou.

```mermaid
flowchart TB
  subgraph BROWSER["Browser · SPA React 18 + Vite"]
    PAGES["Páginas por portal<br/>src/pages/**"]
    CTX["Contexts<br/>Auth · Client · Company"]
    HOOKS["Hooks de dados<br/>src/hooks/** + React Query"]
    LIB["Regras de negócio puras<br/>src/lib/**"]
  end
  subgraph SB["Supabase · projeto blrufsaciiefiujeeifn"]
    AUTH["GoTrue<br/>auth.users · JWT"]
    PG["PostgREST → Postgres<br/>schemas: public · shared · core<br/>maestro · atlas · salus · match"]
    EF["Edge Functions · Deno<br/>215 endpoints"]
    ST["Storage<br/>documentos · áudios · imagens"]
  end
  subgraph EXT["Terceiros"]
    AI["Anthropic Claude"]
    GC["Google Calendar / Workspace"]
    PAY["Pagar.me"]
    CS["ClickSign"]
    WA["WhatsApp · UazAPI"]
    OBS["Sentry"]
  end
  PAGES --> CTX --> HOOKS --> LIB
  HOOKS -->|"select/insert/update (RLS)"| PG
  HOOKS -->|"invoke + Bearer JWT"| EF
  CTX --> AUTH
  EF -->|service_role| PG
  EF --> ST
  EF --> AI
  EF --> GC
  EF --> PAY
  EF --> CS
  EF --> WA
  BROWSER --> OBS
  EF --> OBS
```

**Regra de ouro para achar qualquer coisa:** a tela está em `src/pages`, o dado vem de um hook em `src/hooks`, a conta/decisão está em `src/lib`,
e se precisou de segredo ou de IA, está em `supabase/functions`. Essa separação é consistente em todos os produtos.


### 1.1 Tamanho da base

| Camada | Quantidade |
|---|---|
| Edge Functions (endpoints) | 215 |
| Módulos `_shared` reusados pelas functions | 62 |
| Migrations SQL | 218 |
| Arquivos TS/TSX em `src` (sem testes) | 1280 |
| Páginas | 223 |
| Hooks | 198 |
| Módulos de regra em `src/lib` | 128 |
| Componentes | 650 |
| Arquivos de teste | 205 |


## 2. Stack, comandos e ambientes


### 2.1 Dependências que definem a arquitetura

| Pacote | Versão | Papel na arquitetura |
|---|---|---|
| `react` | `^18.3.1` | UI |
| `react-dom` | `^18.3.1` | UI |
| `react-router-dom` | `^6.30.1` | Roteamento (todas as rotas em `src/App.tsx`) |
| `@tanstack/react-query` | `^5.83.0` | Cache/estado de servidor — toda leitura passa por aqui |
| `@supabase/supabase-js` | `^2.93.3` | Client de Postgres, Auth, Storage, Realtime e invoke de functions |
| `vite` | `^5.4.19` | Build e dev server (porta 8080) |
| `@vitejs/plugin-react-swc` | `^3.11.0` | Transpila TS sem type-check (por isso `npm run typecheck` é separado) |
| `tailwindcss` | `^3.4.17` | Design system utilitário |
| `zod` | `^3.25.76` | Validação de payload (functions e formulários) |
| `@sentry/react` | `^10.40.0` | Observabilidade de front |
| `recharts` | `^2.15.4` | Gráficos |
| `framer-motion` | `^12.29.2` | Animação |
| `vitest` | `^3.2.4` | Testes |


### 2.2 Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | `vite` |
| `npm run build` | `vite build` |
| `npm run build:dev` | `vite build --mode development` |
| `npm run lint` | `eslint .` |
| `npm run typecheck` | `tsc -b` |
| `npm run preview` | `vite preview` |
| `npm run test` | `vitest run` |
| `npm run test:watch` | `vitest` |
| `npm run test:coverage` | `vitest run --coverage --maxWorkers=50%` |
| `npm run test:integration` | `vitest run --config vitest.integration.config.ts` |
| `npm run pagarme:smoke` | `tsx scripts/pagarme-smoke.ts` |
| `npm run db:types:public` | `supabase gen types typescript --project-id blrufsaciiefiujeeifn --schema public > src/integrations/supabase/types.ts` |
| `npm run db:types:shared` | `supabase gen types typescript --project-id blrufsaciiefiujeeifn --schema shared > src/integrations/supabase/shared-types.ts` |
| `npm run db:types:maestro` | `supabase gen types typescript --project-id blrufsaciiefiujeeifn --schema maestro > src/integrations/supabase/maestro-types.ts` |
| `npm run db:types:core` | `supabase gen types typescript --project-id blrufsaciiefiujeeifn --schema core > src/integrations/supabase/core-types.ts` |
| `npm run db:types:match` | `supabase gen types typescript --project-id blrufsaciiefiujeeifn --schema match > src/integrations/supabase/match-types.ts` |
| `npm run db:types` | `npm run db:types:public && npm run db:types:shared && npm run db:types:maestro && npm run db:types:core && npm run db:types:match` |
| `npm run supabase:start` | `supabase start` |
| `npm run supabase:stop` | `supabase stop` |
| `npm run supabase:status` | `supabase status` |
| `npm run supabase:reset` | `supabase db reset` |
| `npm run supabase:functions` | `supabase functions serve --env-file ./supabase/functions/.env.local` |
| `npm run deploy:functions` | `supabase functions deploy --project-ref blrufsaciiefiujeeifn` |
| `npm run postinstall` | `patch-package` |
| `npm run seed:academia` | `bash scripts/seed-academia-demo.sh` |
| `npm run checkout:mock` | `tsx scripts/pagarme-mock-server.ts` |
| `npm run checkout:e2e` | `tsx scripts/checkout-e2e.ts` |
| `npm run checkout:e2e:ui` | `tsx scripts/checkout-ui-e2e.ts` |
| `npm run docs:pdf` | `node scripts/docs-pdf.mjs` |
| `npm run docs:db` | `node scripts/docs-database-er.mjs` |
| `npm run docs:arquitetura` | `node scripts/docs-arquitetura-build.mjs` |


### 2.3 Variáveis de ambiente

**Front (`.env.local`, prefixo `VITE_`)** — ausentes, o código cai no projeto de produção:

| Variável | Usada em |
|---|---|
| `VITE_PAGARME_API_URL` | `src/lib/pagarme-tokenize.ts` |
| `VITE_PAGARME_PUBLIC_KEY` | `src/lib/pagarme-tokenize.ts` |
| `VITE_SENTRY_DSN` | `src/lib/sentry.ts` |
| `VITE_SUPABASE_ANON_KEY` | `src/integrations/supabase/atlas-client.ts`, `src/integrations/supabase/client.ts`, `src/integrations/supabase/core-client.ts` _+5_ |
| `VITE_SUPABASE_URL` | `src/integrations/supabase/atlas-client.ts`, `src/integrations/supabase/client.ts`, `src/integrations/supabase/core-client.ts` _+5_ |

**Edge Functions (`supabase/functions/.env` no local; secrets do projeto em produção):**

| Variável | Nº de functions | Exemplos |
|---|---|---|
| `ACADEMIA_POLL_CRON_SECRET` | 1 | `academia-poll-meeting-transcripts` |
| `ALPACLASS_API_KEY` | 2 | `list-course-videos`, `sync-alpaclass` |
| `ANTHROPIC_API_KEY` | 110 | `academia-importar-diagnostico`, `atlas-activity-analise-vertical-horizontal`, `atlas-activity-conexao-jtbd-blueprint`, `atlas-activity-jtbd` _+106_ |
| `ANTHROPIC_API_KEY_SALUS` | 12 | `salus-activity-analise-vertical-horizontal`, `salus-activity-conexao-jtbd-blueprint`, `salus-activity-jtbd`, `salus-activity-matriz-bcg` _+8_ |
| `APIFY_API_TOKEN` | 5 | `maestro-google-reviews-analyze`, `maestro-instagram-analyze`, `maestro-linkedin-analyze`, `maestro-tiktok-analyze` _+1_ |
| `APP_SECRET` | 1 | `whatsapp-webhook` |
| `ATLAS_DELIVER_CARTAS_CRON_SECRET` | 1 | `atlas-deliver-cartas-futuro` |
| `ATLAS_EMAIL_FROM` | 1 | `atlas-deliver-cartas-futuro` |
| `BRL_EDU_EMAIL_FROM` | 1 | `cs-send-client-invite` |
| `CLICKSIGN_EXTRACT_CRON_SECRET` | 1 | `clicksign-extract-contract` |
| `CLICKSIGN_WEBHOOK_SECRET` | 1 | `clicksign-webhook` |
| `CLINT_API_KEY` | 4 | `clint-poll`, `gsengage-sync`, `gsengage-webhook`, `whatsapp-webhook` |
| `CLINT_MINI_QUIZ_WEBHOOK_URL` | 1 | `clint-mini-quiz-webhook` |
| `CLINT_POLL_CRON_SECRET` | 1 | `clint-poll` |
| `CLINT_SALUS_ORIGIN_ID` | 1 | `whatsapp-webhook` |
| `CLINT_SALUS_STAGE_LABEL` | 1 | `whatsapp-webhook` |
| `CLINT_TARGET_GROUP_JID` | 1 | `clint-poll` |
| `CLINT_WHATSAPP_INSTANCE_NAME` | 1 | `clint-poll` |
| `COMPANY_EMAIL_FROM` | 7 | `core-manage-leader`, `core-promote-leader-to-platform`, `core-resend-leader-invite`, `core-send-leader-invites` _+3_ |
| `CONSULTORIA_RESEND_API_KEY` | 10 | `atlas-deliver-cartas-futuro`, `core-manage-leader`, `core-promote-leader-to-platform`, `core-resend-leader-invite` _+6_ |
| `CORE_EMAIL_FROM` | 6 | `atlas-deliver-cartas-futuro`, `core-manage-leader`, `core-promote-leader-to-platform`, `core-resend-leader-invite` _+2_ |
| `CORE_POLL_CRON_SECRET` | 12 | `core-analyze-document`, `core-analyze-imersao`, `core-compute-matriz`, `core-derive-signals` _+8_ |
| `DEFAULT_CS_USER_ID` | 1 | `register-company` |
| `ELEVENLABS_API_KEY` | 1 | `turing-tts-elevenlabs` |
| `FOCUS_AGOSTO_EDGE` | 1 | `whatsapp-blast` |
| `FOCUS_AGOSTO_HEADER_IMAGE` | 1 | `whatsapp-blast` |
| `FOCUS_VIDEO_DEPOIMENTO` | 1 | `whatsapp-webhook` |
| `FOCUS_VIDEO_RAVELL` | 1 | `whatsapp-webhook` |
| `GEMINI_API_KEY` | 1 | `extract-meeting-datetime` |
| `GOOGLE_CLIENT_ID` | 2 | `core-list-cs-calendar-events`, `google-calendar-auth` |
| `GOOGLE_CLIENT_SECRET` | 2 | `core-list-cs-calendar-events`, `google-calendar-auth` |
| `GSENGAGE_API_KEY` | 2 | `gsengage-sync`, `gsengage-webhook` |
| `GSENGAGE_RESPONSIBLE_ID` | 1 | `gsengage-sync` |
| `GSENGAGE_SYNC_CRON_SECRET` | 1 | `gsengage-sync` |
| `GSENGAGE_WEBHOOK_SECRET` | 1 | `gsengage-webhook` |
| `LINK_TURBO` | 1 | `whatsapp-webhook` |
| `MARKITDOWN_SERVICE_SECRET` | 1 | `core-analyze-document` |
| `MARKITDOWN_SERVICE_URL` | 1 | `core-analyze-document` |
| `MATCH_EMAIL_FROM` | 2 | `match-notify`, `register-company` |
| `PAGARME_API_URL` | 2 | `pagarme-create-order`, `pagarme-webhook` |
| `PAGARME_SECRET_KEY` | 2 | `pagarme-create-order`, `pagarme-webhook` |
| `PAGARME_WEBHOOK_PASSWORD` | 1 | `pagarme-webhook` |
| `PAGARME_WEBHOOK_SECRET` | 1 | `pagarme-webhook` |
| `PAGARME_WEBHOOK_USER` | 1 | `pagarme-webhook` |
| `PANDA_API_KEY` | 3 | `get-panda-video`, `list-course-videos`, `sync-panda-videos` |
| `PUBLIC_APP_URL` | 12 | `clicksign-extract-contract`, `core-manage-leader`, `core-promote-leader-to-platform`, `core-resend-leader-invite` _+8_ |
| `RESEND_API_KEY` | 10 | `atlas-deliver-cartas-futuro`, `core-manage-leader`, `core-promote-leader-to-platform`, `core-resend-leader-invite` _+6_ |
| `RESEND_WEBHOOK_SECRET` | 1 | `resend-webhook` |
| `SALUS_AGOSTO_HEADER_IMAGE` | 1 | `whatsapp-blast` |
| `SALUS_DELIVER_CARTAS_CRON_SECRET` | 1 | `salus-deliver-cartas-futuro` |
| `SALUS_EMAIL_FROM` | 1 | `salus-deliver-cartas-futuro` |
| `SITE_URL` | 14 | `clicksign-extract-contract`, `core-manage-leader`, `core-promote-leader-contact`, `core-promote-leader-to-platform` _+10_ |
| `SUPABASE_ANON_KEY` | 121 | `academia-book-devolutiva`, `academia-create-meeting`, `academia-delete-meeting`, `academia-get-availability` _+117_ |
| `SUPABASE_SERVICE_ROLE_KEY` | 132 | `academia-book-devolutiva`, `academia-create-meeting`, `academia-delete-meeting`, `academia-fetch-meeting-artifacts` _+128_ |
| `SUPABASE_URL` | 206 | `academia-book-devolutiva`, `academia-create-meeting`, `academia-delete-meeting`, `academia-fetch-meeting-artifacts` _+202_ |
| `TEMPLATE_LANG_FOCUS_AGOSTO` | 1 | `whatsapp-blast` |
| `TEMPLATE_LANG_SALUS_AGOSTO` | 1 | `whatsapp-blast` |
| `TEMPLATE_NAME` | 1 | `whatsapp-blast` |
| `TEMPLATE_NAME_FOCUS_AGOSTO` | 1 | `whatsapp-blast` |
| `TEMPLATE_NAME_SALUS_AGOSTO` | 1 | `whatsapp-blast` |
| `WHATSAPP_APP_SECRET` | 1 | `whatsapp-webhook` |
| `WHATSAPP_BLAST_TOKEN` | 1 | `whatsapp-blast` |
| `WHATSAPP_MEDIA_BASE` | 1 | `whatsapp-webhook` |
| `WHATSAPP_TEMPLATE_LANG` | 1 | `whatsapp-blast` |
| `WHATSAPP_VERIFY_TOKEN` | 1 | `whatsapp-webhook` |


## 3. Papéis, portais e rotas

Cinco papéis no front (`admin`, `director`, `consultant`, `cs`, `client`) resolvidos em `src/contexts/AuthContext.tsx` a partir da tabela `user_roles`.
O banco define papéis mais granulares (`manager`, `commercial`, `marketing`, `financial`) que o front ainda não usa.

Cada produto é um **shell** com rotas filhas; o conteúdo muda conforme o papel, e não a URL. `StaffShell` acrescenta a topbar de troca de produto para a equipe interna
e é passthrough para o cliente.


### 3.1 Mapa de rotas

248 rotas: 188 em `src/App.tsx` e 60 nos roteadores aninhados
(`src/components/layout/VanguardDispatch.tsx` montado em `/vanguard`).

“Rota” é o caminho completo já resolvido pelo aninhamento. Rotas marcadas como *layout* não têm `path` próprio: existem só para envolver as filhas num shell.

| Rota | Componente | Guard/Shell | Arquivo do componente |
|---|---|---|---|
| `(layout, sem path)` | `—` | `HubShell` | — |
| `(layout, sem path)` | `Navigate (redirect)` | — | — |
| `/*` | `NotFound` | — | `src/pages/NotFound.tsx` |
| `/academia` | `AcademiaLayout` | `StaffShell` | `src/components/layout/AcademiaLayout.tsx` |
| `/academia (index)` | `PortaDaAcademia` | — | `src/components/academia/ExigeAba.tsx` |
| `/academia/admin/agenda` | `AcademiaAdminAgenda` | — | `src/pages/academia/admin/AcademiaAdminAgenda.tsx` |
| `/academia/admin/alunos` | `AcademiaAdminAlunos` | — | `src/pages/academia/admin/AcademiaAdminAlunos.tsx` |
| `/academia/admin/atas` | `AcademiaAdminAtas` | — | `src/pages/academia/admin/AcademiaAdminAtas.tsx` |
| `/academia/admin/conteudo` | `AcademiaAdminConteudo` | — | `src/pages/academia/admin/AcademiaAdminConteudo.tsx` |
| `/academia/admin/conversas` | `AcademiaAdminConversas` | — | `src/pages/academia/admin/AcademiaAdminConversas.tsx` |
| `/academia/admin/correcao` | `AcademiaAdminCorrecao` | — | `src/pages/academia/admin/AcademiaAdminCorrecao.tsx` |
| `/academia/admin/jornada` | `AcademiaAdminJornada` | — | `src/pages/academia/admin/AcademiaAdminJornada.tsx` |
| `/academia/admin/relatorios` | `AcademiaAdminRelatorios` | — | `src/pages/academia/admin/AcademiaAdminRelatorios.tsx` |
| `/academia/boas-vindas` | `AcademiaBoasVindas` | — | `src/pages/academia/AcademiaBoasVindas.tsx` |
| `/academia/diagnostico` | `ExigeAba` | — | `src/components/academia/ExigeAba.tsx` |
| `/academia/inicio` | `ExigeAba` | — | `src/components/academia/ExigeAba.tsx` |
| `/academia/reunioes` | `ExigeAba` | — | `src/components/academia/ExigeAba.tsx` |
| `/academia/suporte` | `ExigeAba` | — | `src/components/academia/ExigeAba.tsx` |
| `/academia/trilha` | `ExigeAba` | — | `src/components/academia/ExigeAba.tsx` |
| `/academia/trilha/:aulaId` | `ExigeAba` | — | `src/components/academia/ExigeAba.tsx` |
| `/admin/*` | `LegacyVanguardRedirect` | — | `src/components/layout/LegacyVanguardRedirect.tsx` |
| `/agendar-devolutiva` | `Navigate (redirect)` | — | — |
| `/agendar-reuniao/:krNumber` | `LegacyVanguardRedirect` | — | `src/components/layout/LegacyVanguardRedirect.tsx` |
| `/atlas` | `AtlasLayout` | `StaffShell` | `src/components/layout/AtlasLayout.tsx` |
| `/atlas (index)` | `AtlasDashboard` | — | `src/pages/atlas/AtlasDashboard.tsx` |
| `/atlas/acesso/:eventSlug` | `AtlasEnrollment` | — | `src/pages/atlas/AtlasEnrollment.tsx` |
| `/atlas/admin/events` | `AtlasEventsAdmin` | — | `src/pages/atlas/admin/EventsAdminPage.tsx` |
| `/atlas/admin/events/:eventId` | `AtlasEventDetail` | — | `src/pages/atlas/admin/EventDetailPage.tsx` |
| `/atlas/admin/events/:eventId/usuarios` | `AtlasEventUsuarios` | — | `src/pages/atlas/admin/EventUsuariosPage.tsx` |
| `/atlas/dia/:dayNum` | `Navigate (redirect)` | — | — |
| `/atlas/dia/:dayNum/bloco/:blockNum` | `AtlasBlockContent` | — | `src/pages/atlas/AtlasBlockContent.tsx` |
| `/atlas/editar-dados` | `AtlasEditarDados` | — | `src/pages/atlas/EditarDadosPage.tsx` |
| `/atlas/login` | `AtlasLogin` | — | `src/pages/atlas/AtlasLogin.tsx` |
| `/auth/confirm` | `AuthConfirm` | — | `src/pages/AuthConfirm.tsx` |
| `/avaliacao` | `Navigate (redirect)` | — | — |
| `/brand-audit` | `Navigate (redirect)` | — | — |
| `/cadastro` | `Cadastro` | — | `src/pages/Cadastro.tsx` |
| `/checkout/:offerSlug` | `CheckoutPage` | — | `src/pages/checkout/CheckoutPage.tsx` |
| `/comunidade` | `Navigate (redirect)` | — | — |
| `/configuracoes` | `Navigate (redirect)` | — | — |
| `/consultor/*` | `LegacyVanguardRedirect` | — | `src/components/layout/LegacyVanguardRedirect.tsx` |
| `/consultorias` | `Navigate (redirect)` | — | — |
| `/conta` | `Conta` | — | `src/pages/Conta.tsx` |
| `/conta/confirmar-email` | `ConfirmarEmail` | — | `src/pages/ConfirmarEmail.tsx` |
| `/core` | `CoreLayout` | `StaffShell` | `src/components/layout/CoreLayout.tsx` |
| `/core (index)` | `CoreDashboard` | — | `src/pages/core/CoreDashboard.tsx` |
| `/core/agenda` | `CoreAgenda` | — | `src/pages/core/CoreAgenda.tsx` |
| `/core/agenda/reagendar/:meetingId` | `CoreReagendar` | — | `src/pages/core/CoreReagendar.tsx` |
| `/core/book/:token` | `CorePublicBookInterview` | — | `src/pages/core/PublicBookInterviewPage.tsx` |
| `/core/carteira` | `CoreCarteira` | — | `src/pages/core/CoreCarteira.tsx` |
| `/core/empresas` | `CoreEmpresas` | — | `src/pages/core/CoreEmpresas.tsx` |
| `/core/empresas/:companyId` | `CoreEmpresaDetalhe` | — | `src/pages/core/CoreEmpresaDetalhe.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/arquitetura/editor` | `CoreArquiteturaEditor` | — | `src/pages/core/engagements/fase4/ArquiteturaPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/arvore-problema` | `CoreArvoreProblema` | — | `src/pages/core/engagements/fase3/ArvoreProblemaPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/atas/:ataId` | `CoreAtaQuinzenal` | — | `src/pages/core/engagements/fase5/AtaQuinzenalPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/avaliacao-lideranca` | `CoreAvaliacaoLideranca` | — | `src/pages/core/engagements/fase7/AvaliacaoLiderancaPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/diagnostico-estrutural` | `CoreDiagnosticoEstrutural` | — | `src/pages/core/engagements/fase2/DiagnosticoEstruturalPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/direcionamento` | `CoreDirecionamento` | — | `src/pages/core/engagements/fase7/DirecionamentoPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/entrevistas/:meetingId/roteiro` | `CoreEntrevistaRoteiro` | — | `src/pages/core/engagements/fase1/EntrevistaRoteiroPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/matrizes` | `CoreMatrizes` | — | `src/pages/core/engagements/fase1/MatrizesPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/priorizacao/editor` | `CorePriorizacaoEditor` | — | `src/pages/core/engagements/fase3/PriorizacaoPage.tsx` |
| `/core/empresas/:companyId/engagements/:engagementId/registro-reunioes` | `CoreRegistroReunioes` | — | `src/pages/core/engagements/fase6/RegistroReunioesPage.tsx` |
| `/core/engagements` | `CoreEngagementsList` | — | `src/pages/core/engagements/EngagementsList.tsx` |
| `/core/engagements/:engagementId` | `CoreEngagementDetail` | — | `src/pages/core/engagements/EngagementDetail.tsx` |
| `/core/engagements/:engagementId/agendar-devolutiva` | `CoreAgendarDevolutiva` | — | `src/pages/core/engagements/fase2/AgendarDevolutivaPage.tsx` |
| `/core/engagements/:engagementId/agendar-entrevista` | `CoreAgendarEntrevistaDono` | — | `src/pages/core/engagements/fase1/AgendarEntrevistaDonoPage.tsx` |
| `/core/engagements/:engagementId/arquitetura` | `CoreArquitetura` | — | `src/pages/core/engagements/fase4/ArquiteturaPage.tsx` |
| `/core/engagements/:engagementId/arquitetura/editor` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/arvore-problema` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/atas/:ataId` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/avaliacao-lideranca` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/checklists` | `CoreChecklists` | — | `src/pages/core/engagements/fase5/ChecklistsPage.tsx` |
| `/core/engagements/:engagementId/comparativo-final` | `CoreComparativoFinal` | — | `src/pages/core/engagements/fase7/ComparativoFinalPage.tsx` |
| `/core/engagements/:engagementId/consolidacao` | `CoreConsolidacao` | — | `src/pages/core/engagements/fase7/ConsolidacaoPage.tsx` |
| `/core/engagements/:engagementId/controle` | `CoreControle` | — | `src/pages/core/engagements/fase6/ControlePage.tsx` |
| `/core/engagements/:engagementId/diagnostico` | `CoreDiagnostico` | — | `src/pages/core/engagements/fase1/DiagnosticoPage.tsx` |
| `/core/engagements/:engagementId/diagnostico-estrutural` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/diagnostico-inicial` | `CoreDiagnosticoInicial` | — | `src/pages/core/engagements/fase1/DiagnosticoInicialPage.tsx` |
| `/core/engagements/:engagementId/direcionamento` | `CoreDirecionamento` | — | `src/pages/core/engagements/fase7/DirecionamentoPage.tsx` |
| `/core/engagements/:engagementId/documentos` | `CoreDocumentosFrios` | — | `src/pages/core/engagements/fase1/DocumentosFriosPage.tsx` |
| `/core/engagements/:engagementId/entrevistas` | `RedirectEntrevistasToImersao` | — | — |
| `/core/engagements/:engagementId/entrevistas/:meetingId/roteiro` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/execucao` | `CoreExecucaoGuiada` | — | `src/pages/core/engagements/fase5/ExecucaoGuiadaPage.tsx` |
| `/core/engagements/:engagementId/execucao/lider-definitivo/:pilar` | `CoreConvidarLiderDefinitivo` | — | `src/pages/core/engagements/fase5/ConvidarLiderDefinitivoPage.tsx` |
| `/core/engagements/:engagementId/guia-implementacao` | `CoreGuiaImplementacao` | — | `src/pages/core/engagements/fase5/GuiaImplementacaoPage.tsx` |
| `/core/engagements/:engagementId/imersao` | `CoreImersao` | — | `src/pages/core/engagements/fase1/ImersaoPage.tsx` |
| `/core/engagements/:engagementId/kanban` | `CoreKanban` | — | `src/pages/core/engagements/fase5/KanbanPage.tsx` |
| `/core/engagements/:engagementId/lideres` | `CoreLideres` | — | `src/pages/core/engagements/fase1/LideresPage.tsx` |
| `/core/engagements/:engagementId/mapa` | `CoreMapa` | — | `src/pages/core/engagements/MapaCorePage.tsx` |
| `/core/engagements/:engagementId/matrizes` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/meu-pilar` | `CoreMeuPilar` | — | `src/pages/core/engagements/fase1/MeuPilarPage.tsx` |
| `/core/engagements/:engagementId/perfil` | `CorePerfilIndex` | — | `src/pages/core/engagements/perfil/PerfilIndexPage.tsx` |
| `/core/engagements/:engagementId/perfil/:area` | `CorePerfilArea` | — | `src/pages/core/engagements/perfil/PerfilAreaPage.tsx` |
| `/core/engagements/:engagementId/priorizacao` | `CorePriorizacao` | — | `src/pages/core/engagements/fase3/PriorizacaoPage.tsx` |
| `/core/engagements/:engagementId/priorizacao/editor` | `RedirectEngagementToolToEmpresa` | — | `src/components/core/RedirectEngagementToolToEmpresa.tsx` |
| `/core/engagements/:engagementId/registro-reunioes` | `CoreRegistroReunioes` | — | `src/pages/core/engagements/fase6/RegistroReunioesPage.tsx` |
| `/core/engagements/:engagementId/relatorio-evolucao` | `CoreRelatorioEvolucao` | — | `src/pages/core/engagements/fase6/RelatorioEvolucaoPage.tsx` |
| `/core/engagements/:engagementId/score-final` | `CoreScoreFinal` | — | `src/pages/core/engagements/fase7/ScoreFinalPage.tsx` |
| `/core/engagements/:engagementId/score-maturidade` | `CoreScoreMaturidade` | — | `src/pages/core/engagements/fase2/ScoreMaturidadePage.tsx` |
| `/core/engagements/:engagementId/termo` | `CoreTermoAlinhamento` | — | `src/pages/core/engagements/fase1/TermoAlinhamentoPage.tsx` |
| `/core/equipe` | `CoreEquipe` | — | `src/pages/core/CoreEquipe.tsx` |
| `/core/inbox` | `CoreInbox` | — | `src/pages/core/CoreInbox.tsx` |
| `/core/notificacoes` | `CoreNotificacoes` | — | `src/pages/core/CoreNotificacoes.tsx` |
| `/core/perguntas-lideres` | `Navigate (redirect)` | — | — |
| `/core/pipeline` | `CorePipeline` | — | `src/pages/core/CorePipeline.tsx` |
| `/core/reset-password` | `CoreResetPassword` | — | `src/pages/core/CoreResetPassword.tsx` |
| `/core/roteiros` | `CorePerguntasLideres` | — | `src/pages/core/CorePerguntasLideres.tsx` |
| `/devolutiva` | `Navigate (redirect)` | — | — |
| `/diagnostico` | `Navigate (redirect)` | — | — |
| `/diagnostico/:pilar` | `LegacyVanguardRedirect` | — | `src/components/layout/LegacyVanguardRedirect.tsx` |
| `/diagnostico/:pilar/:bloco` | `LegacyVanguardRedirect` | — | `src/components/layout/LegacyVanguardRedirect.tsx` |
| `/diagnostico/:pilar/materiais` | `LegacyVanguardRedirect` | — | `src/components/layout/LegacyVanguardRedirect.tsx` |
| `/evento/agenda` | `AgendaAdmin` | — | `src/pages/evento/AgendaAdmin.tsx` |
| `/evento/agendar` | `AgendarConsulta` | — | `src/pages/evento/AgendarConsulta.tsx` |
| `/eventos` | `EventosPage` | `StaffShell` | `src/pages/eventos/EventosPage.tsx` |
| `/financeiro` | `Navigate (redirect)` | — | — |
| `/forgot-password` | `ForgotPassword` | — | `src/pages/ForgotPassword.tsx` |
| `/google-callback` | `GoogleCallback` | — | `src/pages/GoogleCallback.tsx` |
| `/home` | `Index` | — | `src/pages/Index.tsx` |
| `/hub` | `HubPage` | — | `src/pages/hub/HubPage.tsx` |
| `/login` | `Login` | — | `src/pages/Login.tsx` |
| `/maestro` | `MaestroLayout` | `StaffShell` | `src/components/layout/MaestroLayout.tsx` |
| `/maestro (index)` | `MaestroDashboard` | — | `src/pages/maestro/Dashboard.tsx` |
| `/maestro/acesso/:eventSlug` | `MaestroEnrollment` | — | `src/pages/maestro/MaestroEnrollment.tsx` |
| `/maestro/admin/assinaturas` | `MaestroAssinaturasAdmin` | — | `src/pages/maestro/admin/AssinaturasAdminPage.tsx` |
| `/maestro/admin/code-display` | `MaestroCodeDisplay` | — | `src/pages/maestro/admin/CodeDisplayPage.tsx` |
| `/maestro/admin/events` | `MaestroEventsAdmin` | — | `src/pages/maestro/admin/EventsAdminPage.tsx` |
| `/maestro/admin/events/:eventId` | `MaestroEventDetail` | — | `src/pages/maestro/admin/EventDetailPage.tsx` |
| `/maestro/admin/events/:eventId/usuarios` | `MaestroEventUsuarios` | — | `src/pages/maestro/admin/EventUsuariosPage.tsx` |
| `/maestro/admin/turing-test` | `MaestroTuringTestAdmin` | — | `src/pages/maestro/admin/TuringTestAdmin.tsx` |
| `/maestro/admin/usuarios` | `MaestroUsuariosAdmin` | — | `src/pages/maestro/admin/UsuariosAdminPage.tsx` |
| `/maestro/admin/venue` | `Navigate (redirect)` | — | — |
| `/maestro/biblioteca-prompts` | `ToolsGuard` | — | — |
| `/maestro/dia/:dayNum` | `Navigate (redirect)` | — | — |
| `/maestro/dia/:dayNum/bloco/:blockNum` | `MaestroBlockContent` | — | `src/pages/maestro/BlockContent.tsx` |
| `/maestro/google-reviews` | `ToolsGuard` | — | — |
| `/maestro/instagram` | `ToolsGuard` | — | — |
| `/maestro/linkedin` | `ToolsGuard` | — | — |
| `/maestro/login` | `MaestroLogin` | — | `src/pages/maestro/MaestroLogin.tsx` |
| `/maestro/meus-negocios` | `MaestroMeusNegocios` | — | `src/pages/maestro/MeusNegociosPage.tsx` |
| `/maestro/onboarding` | `MaestroOnboarding` | — | `src/pages/maestro/OnboardingPage.tsx` |
| `/maestro/script-vendas` | `ToolsGuard` | — | — |
| `/maestro/tiktok` | `ToolsGuard` | — | — |
| `/maestro/vendedor-ideal` | `ToolsGuard` | — | — |
| `/maestro/website` | `ToolsGuard` | — | — |
| `/mapa-aceleracao-de-receita` | `DiagnosticoRapido` | — | `src/pages/DiagnosticoRapido.tsx` |
| `/mapa-aceleracao-de-receita/resultado` | `—` | — | — |
| `/mapa-aceleracao-de-receita/test` | `DiagnosticoRapidoTest` | — | — |
| `/match` | `MatchLayout` | `StaffShell` | `src/components/layout/MatchLayout.tsx` |
| `/match (index)` | `MatchHome` | — | `src/pages/match/MatchHome.tsx` |
| `/match-vanguard` | `Navigate (redirect)` | — | — |
| `/match/admin` | `AdminMatchDashboard` | — | `src/pages/admin/AdminMatchDashboard.tsx` |
| `/match/admin/configuracoes` | `AdminMatchSettingsPage` | — | `src/pages/admin/AdminMatchSettings.tsx` |
| `/match/admin/membros` | `AdminMatchMembers` | — | `src/pages/admin/AdminMatchMembers.tsx` |
| `/match/admin/notificacoes` | `AdminMatchNotifications` | — | `src/pages/admin/AdminMatchNotifications.tsx` |
| `/match/admin/perfis` | `AdminMatchProfiles` | — | `src/pages/admin/AdminMatchProfiles.tsx` |
| `/match/empresas` | `MatchExplore` | — | `src/pages/match/MatchExplore.tsx` |
| `/match/indicacoes` | `MatchIndicacoes` | — | `src/pages/match/MatchIndicacoes.tsx` |
| `/match/matches` | `MatchMatches` | — | `src/pages/match/MatchMatches.tsx` |
| `/match/mensagens` | `MatchMessages` | — | `src/pages/match/MatchMessages.tsx` |
| `/match/perfil` | `MatchProfile` | — | `src/pages/match/MatchProfile.tsx` |
| `/match/recomendacoes` | `MatchRecommendations` | — | `src/pages/match/MatchRecommendations.tsx` |
| `/monitorias` | `Navigate (redirect)` | — | — |
| `/onboarding` | `Navigate (redirect)` | — | — |
| `/onboarding/:token` | `OnboardingForm` | — | `src/pages/onboarding/OnboardingFormPage.tsx` |
| `/onboarding/agendar` | `Navigate (redirect)` | — | — |
| `/perfil-empresa` | `PerfilEmpresa` | — | `src/pages/PerfilEmpresa.tsx` |
| `/planejamento` | `Navigate (redirect)` | — | — |
| `/planejamento-marketing` | `Navigate (redirect)` | — | — |
| `/privacy` | `PrivacyPolicy` | — | `src/pages/PrivacyPolicy.tsx` |
| `/produtos` | `SelectProduct` | — | `src/pages/SelectProduct.tsx` |
| `/produtos/core` | `CoreLearningPath` | — | `src/pages/core/CoreLearningPath.tsx` |
| `/pulso` | `SalusLayout` | `StaffShell` | `src/components/layout/SalusLayout.tsx` |
| `/pulso (index)` | `SalusDashboard` | — | `src/pages/salus/SalusDashboard.tsx` |
| `/pulso/acesso/:eventSlug` | `SalusEnrollment` | — | `src/pages/salus/SalusEnrollment.tsx` |
| `/pulso/admin/events` | `SalusEventsAdmin` | — | `src/pages/salus/admin/EventsAdminPage.tsx` |
| `/pulso/admin/events/:eventId` | `SalusEventDetail` | — | `src/pages/salus/admin/EventDetailPage.tsx` |
| `/pulso/admin/events/:eventId/usuarios` | `SalusEventUsuarios` | — | `src/pages/salus/admin/EventUsuariosPage.tsx` |
| `/pulso/dia/:dayNum` | `Navigate (redirect)` | — | — |
| `/pulso/dia/:dayNum/bloco/:blockNum` | `SalusBlockContent` | — | `src/pages/salus/SalusBlockContent.tsx` |
| `/pulso/editar-dados` | `SalusEditarDados` | — | `src/pages/salus/EditarDadosPage.tsx` |
| `/pulso/login` | `SalusLogin` | — | `src/pages/salus/SalusLogin.tsx` |
| `/reset-password` | `ResetPassword` | — | `src/pages/ResetPassword.tsx` |
| `/selecionar-empresa` | `SelectCompany` | — | `src/pages/SelectCompany.tsx` |
| `/terms` | `TermsOfService` | — | `src/pages/TermsOfService.tsx` |
| `/trilhas` | `Navigate (redirect)` | — | — |
| `/turing/:eventId` | `LegacyVanguardRedirect` | — | `src/components/layout/LegacyVanguardRedirect.tsx` |
| `/vanguard` | `AdminLayout` | — | `src/components/layout/AdminLayout.tsx` |
| `/vanguard` | `ConsultorLayout` | — | `src/components/layout/ConsultorLayout.tsx` |
| `/vanguard` | `ClientLayout` | — | `src/components/layout/ClientLayout.tsx` |
| `/vanguard (index)` | `AdminDashboard` | — | `src/pages/admin/AdminDashboard.tsx` |
| `/vanguard (index)` | `ConsultorDashboard` | — | `src/pages/consultor/ConsultorDashboard.tsx` |
| `/vanguard (index)` | `Dashboard` | — | `src/pages/Dashboard.tsx` |
| `/vanguard/*` | `VanguardDispatch` | `StaffShell` | `src/components/layout/VanguardDispatch.tsx` |
| `/vanguard/agenda` | `ConsultorAgenda` | — | `src/pages/consultor/ConsultorAgenda.tsx` |
| `/vanguard/agenda` | `ConsultorAgenda` | — | `src/pages/consultor/ConsultorAgenda.tsx` |
| `/vanguard/agendar-devolutiva` | `AgendarDevolutiva` | — | `src/pages/AgendarDevolutiva.tsx` |
| `/vanguard/agendar-reuniao/:krNumber` | `AgendarReuniao` | — | `src/pages/AgendarReuniao.tsx` |
| `/vanguard/avaliacao` | `Avaliacao` | — | `src/pages/Avaliacao.tsx` |
| `/vanguard/brand-audit` | `BrandAudit` | — | `src/pages/BrandAudit.tsx` |
| `/vanguard/cadastros` | `Navigate (redirect)` | — | — |
| `/vanguard/cadastros` | `Navigate (redirect)` | — | — |
| `/vanguard/carteira` | `ConsultorCarteira` | — | `src/pages/consultor/ConsultorCarteira.tsx` |
| `/vanguard/carteiras` | `AdminCarteiras` | — | `src/pages/admin/AdminCarteiras.tsx` |
| `/vanguard/carteiras` | `Navigate (redirect)` | — | — |
| `/vanguard/comunidade` | `Comunidade` | — | `src/pages/Comunidade.tsx` |
| `/vanguard/configuracoes` | `Navigate (redirect)` | — | — |
| `/vanguard/configuracoes` | `Navigate (redirect)` | — | — |
| `/vanguard/configuracoes` | `Navigate (redirect)` | — | — |
| `/vanguard/consultorias` | `Consultorias` | — | `src/pages/Consultorias.tsx` |
| `/vanguard/cronograma` | `CsCronograma` | — | `src/pages/consultor/CsCronograma.tsx` |
| `/vanguard/devolutiva` | `Devolutiva` | — | `src/pages/Devolutiva.tsx` |
| `/vanguard/diagnostico` | `Diagnostico` | — | `src/pages/DiagnosticoIntegrado.tsx` |
| `/vanguard/diagnostico/:pilar` | `DiagnosticoMultiBloco` | — | `src/pages/DiagnosticoMultiBloco.tsx` |
| `/vanguard/diagnostico/:pilar/:bloco` | `DiagnosticoPilar` | — | `src/pages/DiagnosticoPilarIntegrado.tsx` |
| `/vanguard/diagnostico/:pilar/materiais` | `DiagnosticoMateriais` | — | `src/pages/DiagnosticoMateriais.tsx` |
| `/vanguard/diagnosticos` | `AdminDiagnosticos` | — | `src/pages/admin/AdminDiagnosticos.tsx` |
| `/vanguard/empresa/:id` | `ConsultorEmpresaDetalhe` | — | `src/pages/consultor/ConsultorEmpresaDetalhe.tsx` |
| `/vanguard/empresas` | `AdminEmpresas` | — | `src/pages/admin/AdminEmpresas.tsx` |
| `/vanguard/empresas` | `ConsultorEmpresas` | — | `src/pages/consultor/ConsultorEmpresas.tsx` |
| `/vanguard/empresas/:id` | `AdminEmpresaDetalhe` | — | `src/pages/admin/AdminEmpresaDetalhe.tsx` |
| `/vanguard/financeiro` | `Financeiro` | — | `src/pages/Financeiro.tsx` |
| `/vanguard/inbox` | `ConsultorInbox` | — | `src/pages/consultor/ConsultorInbox.tsx` |
| `/vanguard/mapa-aceleracao` | `AdminMapaAceleracao` | — | `src/pages/admin/AdminMapaAceleracao.tsx` |
| `/vanguard/metricas` | `ConsultorMetricas` | — | `src/pages/consultor/ConsultorMetricas.tsx` |
| `/vanguard/monitorias` | `ConsultorMonitorias` | — | `src/pages/consultor/ConsultorMonitorias.tsx` |
| `/vanguard/monitorias` | `MonitoriasSemanais` | — | `src/pages/MonitoriasSemanais.tsx` |
| `/vanguard/notificacoes` | `ConsultorNotificacoes` | — | `src/pages/consultor/ConsultorNotificacoes.tsx` |
| `/vanguard/nps` | `AdminNps` | — | `src/pages/admin/AdminNps.tsx` |
| `/vanguard/nps` | `AdminNps` | — | `src/pages/admin/AdminNps.tsx` |
| `/vanguard/onboarding` | `Onboarding` | — | `src/pages/Onboarding.tsx` |
| `/vanguard/onboarding/agendar` | `OnboardingAgendar` | — | `src/pages/OnboardingAgendar.tsx` |
| `/vanguard/pipeline` | `PipelineKanban` | — | `src/pages/PipelineKanban.tsx` |
| `/vanguard/pipeline` | `PipelineKanban` | — | `src/pages/PipelineKanban.tsx` |
| `/vanguard/planejamento` | `Planejamento` | — | `src/pages/Planejamento.tsx` |
| `/vanguard/planejamento-marketing` | `PlanejamentoMarketing` | — | `src/pages/PlanejamentoMarketing.tsx` |
| `/vanguard/reagendar/:sessionId` | `ConsultorReagendar` | — | `src/pages/consultor/ConsultorReagendar.tsx` |
| `/vanguard/reagendar/:sessionId` | `ConsultorReagendar` | — | `src/pages/consultor/ConsultorReagendar.tsx` |
| `/vanguard/respostas` | `AdminRespostas` | — | `src/pages/admin/AdminRespostas.tsx` |
| `/vanguard/respostas` | `ConsultorRespostas` | — | `src/pages/consultor/ConsultorRespostas.tsx` |
| `/vanguard/tarefas` | `ConsultorTarefas` | — | `src/pages/consultor/ConsultorTarefas.tsx` |
| `/vanguard/trilhas` | `AdminTrilhas` | — | `src/pages/admin/AdminTrilhas.tsx` |
| `/vanguard/trilhas` | `ConsultorTrilhas` | — | `src/pages/consultor/ConsultorTrilhas.tsx` |
| `/vanguard/trilhas` | `Trilhas` | — | `src/pages/Trilhas.tsx` |
| `/vanguard/turing` | `AdminTuringEvents` | — | `src/pages/admin/AdminTuringEvents.tsx` |
| `/vanguard/turing/:eventId` | `TuringConsole` | — | `src/pages/consultor/TuringConsole.tsx` |
| `/vanguard/turing/:eventId` | `TuringTest` | — | `src/pages/TuringTest.tsx` |
| `/vanguard/usuarios` | `Navigate (redirect)` | — | — |


## 4. Camada de dados: clients, schemas e tabelas


### 4.1 Clients

Um GoTrueClient só (o `supabase` principal) é dono da sessão; os clients por schema pegam o JWT dele via callback `accessToken`.
Isso é deliberado: dois GoTrueClients no mesmo storage disputam `navigator.locks` e isso aparecia como `AbortError`/`FunctionsHttpError` em cascata no Sentry.

| Client | Schema | Arquivo | Tipos | Sessão própria? |
|---|---|---|---|---|
| `atlasClient` | `atlas` | `src/integrations/supabase/atlas-client.ts` | `atlas-types.ts` | não (herda o JWT) |
| `supabase` | `public` | `src/integrations/supabase/client.ts` | `types.ts` | sim (dono da sessão) |
| `coreClient` | `core` | `src/integrations/supabase/core-client.ts` | `core-types.ts` | não (herda o JWT) |
| `maestroClient` | `maestro` | `src/integrations/supabase/maestro-client.ts` | `maestro-types.ts` | não (herda o JWT) |
| `matchClient` | `match` | `src/integrations/supabase/match-client.ts` | `match-types.ts` | não (herda o JWT) |
| `salusClient` | `salus` | `src/integrations/supabase/salus-client.ts` | `salus-types.ts` | não (herda o JWT) |

Além deles, `src/integrations/supabase/invoke.ts` expõe `invokeEdgeFunction(name, body)`: força `getSession()` antes de chamar (o header que o supabase-js cacheia pode estar expirado
quando a aba volta do background) e promove o corpo `{ error, error_detail }` da resposta para `error.message`, senão a UI só veria “non-2xx status code”.


### 4.2 Schemas, tabelas e colunas


#### Schema `public` — 55 tabelas, 3 views, 23 funções, 4 enums

Fonte dos tipos: `src/integrations/supabase/types.ts` (gerado por `npm run db:types`; não editar à mão).

| Tabela | Colunas (nome: tipo) | Consumida por (front) | Consumida por (functions) |
|---|---|---|---|
| `brand_audit_sessions` | `ai_error`: string \| null; `ai_insights`: Json \| null; `ai_status`: string; `answers`: Json; `company_id`: string; `created_at`: string; `dimension_results`: Json \| null; `id`: string; `instagram_data`: Json \| null; `instagram_username`: string \| null; `logo_storage_path`: string \| null; `main_product`: string \| null; `marketing_planning_progress`: Json \| null; `overall_classification`: string \| null; `overall_score`: number \| null; `segment`: string \| null; `updated_at`: string; `user_id`: string; `website_url`: string \| null | `src/hooks/useBrandAudit.ts`, `src/hooks/usePlanejamentoMarketing.ts` | `generate-brand-audit-report` |
| `chat_ai_suggestions` | `company_id`: string; `confidence`: number; `created_at`: string; `detected_pillar`: string \| null; `dismissed_at`: string \| null; `dismissed_by`: string \| null; `id`: string; `is_technical`: boolean; `recommend_consultant`: boolean; `recommended_consultant_id`: string \| null; `suggested_reply`: string \| null; `trigger_message_id`: string | `src/hooks/useChatSuggestionAgent.ts` | `chat-triage-agent` |
| `chat_messages` | `attachment_name`: string \| null; `attachment_path`: string \| null; `attachment_size`: number \| null; `attachment_type`: string \| null; `company_id`: string; `content`: string \| null; `created_at`: string; `first_staff_response_at`: string \| null; `id`: string; `is_read`: boolean \| null; `read_at`: string \| null; `sender_id`: string; `sender_type`: string | `src/components/admin/AdminCSPanel.tsx`, `src/components/layout/ConsultorSidebar.tsx`, `src/components/layout/CoreIncomingMessageToaster.tsx` _+8_ | `chat-triage-agent` |
| `chat_participants` | `added_by`: string \| null; `company_id`: string; `id`: string; `joined_at`: string; `left_at`: string \| null; `role`: string; `user_id`: string | `src/components/layout/VanguardIncomingMessageToaster.tsx`, `src/hooks/core/useCoreInboxConversations.ts`, `src/hooks/useChatMessages.tsx` _+4_ | `chat-triage-agent` |
| `company_assignments` | `assigned_at`: string; `company_id`: string; `id`: string; `is_primary`: boolean \| null; `role`: Database["public"]["Enums"]["app_role"]; `user_id`: string | — | — |
| `company_contacts` | `address`: string \| null; `birth_date`: string \| null; `children`: boolean \| null; `company_id`: string; `created_at`: string; `email`: string \| null; `id`: string; `instagram_handle`: string \| null; `is_decision_maker`: boolean \| null; `is_primary`: boolean \| null; `marital_status`: string \| null; `name`: string; `notes`: string \| null; `phone`: string \| null; `profile_photo_url`: string \| null; `role`: string \| null; `updated_at`: string | `src/components/admin/EditUsuarioDialog.tsx`, `src/hooks/match/useAddMatchMember.ts`, `src/hooks/useCompanyDetails.tsx` _+4_ | `cs-validate-intake`, `generate-ai-report`, `invite-user`, `register-company` |
| `company_notes` | `company_id`: string; `content`: string; `created_at`: string; `created_by`: string; `id`: string; `is_pinned`: boolean \| null; `note_type`: string \| null; `updated_at`: string | `src/hooks/useCompanyDetails.tsx` | `delete-user` |
| `company_products` | `company_id`: string; `created_at`: string; `enrolled_at`: string; `id`: string; `product_id`: string; `status`: string; `updated_at`: string | — | — |
| `company_tasks` | `assigned_to`: string \| null; `company_id`: string; `completed_at`: string \| null; `completed_by`: string \| null; `created_at`: string; `created_by`: string; `description`: string \| null; `due_date`: string \| null; `id`: string; `priority`: string \| null; `status`: string; `title`: string; `updated_at`: string | `src/components/layout/ConsultorSidebar.tsx`, `src/components/layout/CsPendingTasksNotice.tsx`, `src/hooks/useAdminDashboard.ts` _+2_ | `delete-user` |
| `company_team_members` | `assigned_at`: string; `company_id`: string; `created_at`: string; `id`: string; `is_primary`: boolean \| null; `notes`: string \| null; `role`: string; `updated_at`: string; `user_id`: string | `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx` _+15_ | `chat-triage-agent`, `delete-user`, `register-company`, `reset-password` _+1_ |
| `company_timeline_events` | `actor_id`: string \| null; `actor_type`: string \| null; `company_id`: string; `created_at`: string; `description`: string \| null; `event_type`: string; `id`: string; `metadata`: Json \| null; `title`: string | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useCompanyDetails.tsx` _+4_ | — |
| `consultant_availability` | `consultant_id`: string; `created_at`: string \| null; `day_of_week`: number; `end_time`: string; `id`: string; `is_active`: boolean \| null; `start_time`: string | — | — |
| `consultant_blocked_times` | `block_date`: string; `consultant_id`: string; `created_at`: string; `created_by`: string \| null; `end_time`: string; `id`: string; `reason`: string \| null; `start_time`: string; `updated_at`: string | `src/hooks/academia/useAcademiaAgenda.ts`, `src/hooks/core/useCoreConsultantBlocks.ts`, `src/hooks/useAggregatedAvailability.tsx` | `assign-consultant` |
| `consultant_blocks` | `consultant_id`: string; `created_at`: string \| null; `end_datetime`: string; `id`: string; `reason`: string \| null; `start_datetime`: string | — | — |
| `consultant_date_overrides` | `consultant_id`: string; `created_at`: string \| null; `end_time`: string \| null; `id`: string; `is_available`: boolean \| null; `override_date`: string; `reason`: string \| null; `start_time`: string \| null | — | — |
| `consultant_slots` | `consultant_id`: string; `created_at`: string \| null; `end_time`: string; `id`: string; `is_available`: boolean \| null; `slot_date`: string; `start_time`: string | — | — |
| `consulting_sessions` | `ai_insights`: Json \| null; `ai_insights_original`: Json \| null; `ai_report_status`: string \| null; `ata`: Json \| null; `ata_generated_at`: string \| null; `auto_scheduled`: boolean \| null; `company_id`: string; `consultant_id`: string; `created_at`: string \| null; `end_time`: string; `executive_report`: Json \| null; `executive_report_original`: Json \| null; `executive_report_status`: string \| null; `google_calendar_event_id`: string \| null; `id`: string; `implementation_timeline`: Json \| null; `implementation_timeline_original`: Json \| null; `implementation_timeline_status`: string \| null; `kr_number`: number \| null; `meeting_artifacts_fetched_at`: string \| null; `meeting_code`: string \| null; `meeting_url`: string \| null; `notes`: string \| null; `nps_unlocked`: boolean; `nps_unlocked_at`: string \| null; `nps_unlocked_by`: string \| null; `planning_progress`: Json \| null; `recording_drive_file_id`: string \| null; `recording_status`: string \| null; `recording_url`: string \| null; `reports_published_at`: string \| null; `scheduled_by`: string \| null; `session_date`: string; `session_type`: string \| null; `start_time`: string; `status`: string \| null; `transcript_entries`: Json \| null; `transcript_status`: string \| null; `transcript_text`: string \| null; `updated_at`: string \| null | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/admin/AdminConsultantPanel.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx` _+39_ | `assign-consultant`, `create-calendar-event`, `delete-calendar-event`, `fetch-meeting-artifacts` _+5_ |
| `cs_cronograma_event_attendees` | `added_at`: string; `added_by`: string \| null; `consultant_id`: string; `event_id`: string; `id`: string | — | `assign-consultant` |
| `cs_cronograma_events` | `color`: string \| null; `created_at`: string; `description`: string \| null; `end_time`: string \| null; `event_date`: string; `id`: string; `location`: string \| null; `owner_id`: string; `start_time`: string \| null; `team`: string; `title`: string; `updated_at`: string | — | `assign-consultant` |
| `diagnostic_answers` | `adjusted_score`: number \| null; `answered_at`: string; `evidence_url`: string \| null; `evidence_verified`: boolean \| null; `id`: string; `notes`: string \| null; `question_id`: string; `raw_score`: number \| null; `session_id`: string; `value`: Json | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/admin/cliente360/ClienteRespostas.tsx`, `src/components/diagnostico/DevQuickFill.tsx` _+7_ | `generate-ai-report`, `seed-test-answers` |
| `diagnostic_block_scores` | `block_id`: string; `calculated_at`: string; `id`: string; `maturity_level`: string \| null; `raw_score`: number \| null; `session_id`: string; `weighted_score`: number \| null | `src/hooks/useResetDiagnostic.ts` | — |
| `diagnostic_blocks` | `config`: Json \| null; `created_at`: string; `description`: string \| null; `diagnostic_id`: string; `icon`: string \| null; `id`: string; `is_active`: boolean \| null; `name`: string; `order_index`: number \| null; `slug`: string; `updated_at`: string; `weight`: number \| null | `src/hooks/useDiagnosticFlow.tsx`, `src/hooks/useDiagnostics.tsx`, `src/pages/admin/AdminDiagnosticos.tsx` _+2_ | — |
| `diagnostic_questions` | `block_id`: string; `config`: Json \| null; `created_at`: string; `description`: string \| null; `evidence_description`: string \| null; `id`: string; `input_type`: string; `is_active`: boolean \| null; `is_required`: boolean \| null; `order_index`: number \| null; `requires_evidence`: boolean \| null; `text`: string; `updated_at`: string; `weight`: number \| null | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/diagnostico/DevQuickFill.tsx`, `src/hooks/useAdminDashboard.ts` _+4_ | `seed-test-answers` |
| `diagnostic_sessions` | `company_id`: string; `completed_at`: string \| null; `created_at`: string; `current_block_id`: string \| null; `current_question_index`: number \| null; `diagnostic_id`: string; `id`: string; `maturity_level`: string \| null; `metadata`: Json \| null; `notes`: string \| null; `overall_score`: number \| null; `respondent_id`: string \| null; `reviewed_at`: string \| null; `reviewed_by`: string \| null; `started_at`: string \| null; `status`: Database["public"]["Enums"]["diagnostic_status"]; `updated_at`: string | `src/components/admin/cliente360/ClienteRelatorios.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useCompanyDetails.tsx` _+6_ | `generate-ai-report`, `seed-test-answers` |
| `diagnostic_templates` | `config`: Json \| null; `created_at`: string; `description`: string \| null; `id`: string; `is_active`: boolean \| null; `name`: string; `slug`: string; `updated_at`: string; `version`: string \| null | `src/hooks/useDiagnosticFlow.tsx`, `src/hooks/useDiagnostics.tsx` | — |
| `event_consultation_bookings` | `client_email`: string \| null; `client_name`: string; `client_phone`: string \| null; `company_name`: string; `consultant`: string; `consultant_notes`: string \| null; `created_at`: string \| null; `end_time`: string; `event_date`: string; `id`: string; `monthly_revenue`: string; `pain_point`: string \| null; `start_time`: string; `status`: string \| null | `src/pages/evento/AgendaAdmin.tsx`, `src/pages/evento/AgendarConsulta.tsx` | — |
| `event_consultation_days` | `created_at`: string \| null; `event_date`: string; `id`: string; `label`: string \| null | `src/pages/evento/AgendaAdmin.tsx`, `src/pages/evento/AgendarConsulta.tsx` | — |
| `health_score_events` | `company_id`: string; `created_at`: string; `created_by`: string \| null; `delta`: number; `id`: string; `reason`: string; `reversed_at`: string \| null; `reversed_by`: string \| null; `reversed_reason`: string \| null; `source_event`: string; `source_id`: string \| null; `source_table`: string | `src/hooks/useHealthScore.ts` | — |
| `match_vanguard_interests` | `created_at`: string; `from_company_id`: string; `from_user_id`: string; `id`: string; `mutual_at`: string \| null; `notified_at`: string \| null; `read_at`: string \| null; `status`: string; `to_company_id`: string | — | — |
| `match_vanguard_profile_tags` | `created_at`: string; `profile_id`: string; `tag_id`: string | — | — |
| `match_vanguard_profiles` | `categories`: string[]; `company_id`: string; `created_at`: string; `email_contact`: string \| null; `featured_image_url`: string \| null; `id`: string; `instagram`: string \| null; `is_published`: boolean; `last_edited_by`: string \| null; `looking_for`: string \| null; `pitch`: string \| null; `price_text`: string \| null; `product_description`: string \| null; `product_name`: string \| null; `unpublished_at`: string \| null; `updated_at`: string; `website`: string \| null; `whatsapp_contact`: string \| null | — | — |
| `match_vanguard_tags` | `created_at`: string; `created_by`: string \| null; `id`: string; `name`: string; `name_normalized`: string | — | — |
| `monitoria_presencas` | `created_at`: string \| null; `id`: string; `monitoria_id`: string; `user_id`: string | `src/pages/MonitoriasSemanais.tsx` | — |
| `monitorias` | `apresentador_id`: string \| null; `created_at`: string \| null; `data`: string; `descricao`: string \| null; `horario`: string; `id`: string; `imagem_url`: string \| null; `is_active`: boolean \| null; `link`: string \| null; `material_path`: string \| null; `material_released`: boolean; `tema`: string; `updated_at`: string \| null | `src/pages/MonitoriasSemanais.tsx`, `src/pages/consultor/ConsultorMonitorias.tsx` | `create-monitoria-event` |
| `nps_questions` | `created_at`: string; `high_label`: string \| null; `id`: string; `is_active`: boolean; `is_required`: boolean; `low_label`: string \| null; `question_key`: string; `question_text`: string; `question_type`: string; `scale_max`: number \| null; `scale_min`: number \| null; `sort_order`: number; `survey_type`: string | — | — |
| `nps_surveys` | `company_id`: string; `consultant_id`: string \| null; `consulting_session_id`: string \| null; `consultoria`: number \| null; `created_at`: string; `diagnostic_session_id`: string \| null; `feedback`: string \| null; `feedback_extra`: string \| null; `id`: string; `monitoria_id`: string \| null; `program_indication`: number; `survey_type`: string; `user_id`: string | `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/cliente360/ClienteNps.tsx`, `src/components/admin/cliente360/ClientePlanejamento.tsx` _+11_ | — |
| `products` | `created_at`: string; `description`: string \| null; `id`: string; `is_active`: boolean; `logo_url`: string \| null; `name`: string; `slug`: string; `updated_at`: string | `src/hooks/maestro/useBusinessesAndProducts.ts`, `src/hooks/maestro/useMaestroOwnership.ts`, `src/hooks/maestro/useMySubscription.ts` | `maestro-planejamento`, `maestro-playbook` |
| `report_diffs` | `approved_by`: string \| null; `change_count`: number \| null; `company_id`: string \| null; `created_at`: string \| null; `diff`: Json; `diff_summary`: string \| null; `edited`: Json; `id`: string; `original`: Json; `report_type`: string; `session_id`: string | `src/components/devolutiva/DevolutivaReviewDialog.tsx`, `src/components/executive-report/ExecutiveReportReviewDialog.tsx`, `src/components/implementation-timeline/ImplementationTimelineReviewDialog.tsx` _+1_ | — |
| `staff_profiles` | `bio`: string \| null; `created_at`: string; `google_calendar_connected`: boolean \| null; `google_calendar_id`: string \| null; `google_refresh_token`: string \| null; `id`: string; `specialties`: string[] \| null; `updated_at`: string | `src/components/academia/admin/PoolConsultoresPanel.tsx`, `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminConsultantPanel.tsx` _+4_ | `core-list-cs-calendar-events`, `google-calendar-auth` |
| `trilha_aula_comments` | `aula_id`: string; `content`: string; `created_at`: string; `id`: string; `user_id`: string | `src/hooks/useTrilhas.ts` | — |
| `trilha_aula_completions` | `attempts_used`: number; `aula_id`: string; `completed_at`: string; `id`: string; `user_id`: string | `src/hooks/useTrilhas.ts` | — |
| `trilha_aula_likes` | `aula_id`: string; `created_at`: string; `id`: string; `user_id`: string | `src/hooks/useTrilhas.ts` | — |
| `trilha_aula_ratings` | `aula_id`: string; `created_at`: string; `id`: string; `rating`: number; `user_id`: string | `src/hooks/useTrilhas.ts` | — |
| `trilha_aula_video_progress` | `aula_id`: string; `created_at`: string; `id`: string; `last_updated_at`: string; `percent_watched`: number; `reached_100`: boolean; `reached_50`: boolean; `user_id`: string | `src/hooks/useTrilhas.ts` | — |
| `trilha_aulas` | `alpaclass_lesson_id`: number \| null; `created_at`: string; `description`: string \| null; `duration`: string \| null; `id`: string; `module_id`: string; `panda_video_id`: string \| null; `panda_video_url`: string; `sort_order`: number; `thumbnail_url`: string \| null; `title`: string | `src/hooks/useTrilhas.ts`, `src/pages/admin/AdminTrilhas.tsx`, `src/pages/consultor/ConsultorRespostas.tsx` _+1_ | — |
| `trilha_modulos` | `alpaclass_content_id`: number \| null; `alpaclass_module_id`: number \| null; `created_at`: string; `description`: string \| null; `id`: string; `panda_folder_id`: string \| null; `sort_order`: number; `title`: string | `src/hooks/useTrilhas.ts`, `src/pages/admin/AdminTrilhas.tsx`, `src/pages/consultor/ConsultorRespostas.tsx` _+1_ | `cs-send-client-invite` |
| `trilhas_questions` | `aula_id`: string; `config`: Json \| null; `created_at`: string; `description`: string \| null; `id`: string; `input_type`: string; `is_active`: boolean; `is_required`: boolean; `order_index`: number; `text`: string | `src/hooks/useTrilhas.ts`, `src/pages/consultor/ConsultorRespostas.tsx`, `src/pages/hub/tabs/atividades/TrilhasViewer.tsx` | — |
| `trilhas_responses` | `created_at`: string; `id`: string; `question_id`: string; `user_id`: string; `value`: Json | `src/hooks/useTrilhas.ts`, `src/pages/consultor/ConsultorRespostas.tsx`, `src/pages/hub/tabs/atividades/TrilhasViewer.tsx` | — |
| `turing_events` | `created_at`: string; `created_by`: string \| null; `ends_at`: string \| null; `id`: string; `name`: string; `reveal_at`: string \| null; `starts_at`: string \| null; `status`: string; `updated_at`: string | `src/hooks/turing/useTuringAdmin.ts`, `src/hooks/turing/useTuringParticipant.ts` | `turing-ai-reply`, `turing-event-lifecycle` |
| `turing_messages` | `audio_path`: string \| null; `content`: string \| null; `created_at`: string; `id`: string; `participant_id`: string; `sender_type`: string | `src/hooks/turing/useTuringMessages.ts`, `src/hooks/turing/useTuringQueue.ts`, `src/pages/maestro/admin/TuringTestAdmin.tsx` | `turing-ai-reply` |
| `turing_participant_state` | `participant_id`: string; `responder_recording`: boolean; `responder_status`: string \| null; `responder_typing`: boolean; `updated_at`: string | `src/hooks/turing/useTuringParticipant.ts`, `src/pages/maestro/admin/TuringTestAdmin.tsx` | `turing-ai-reply` |
| `turing_participants` | `ai_audio_count`: number; `client_user_id`: string; `event_id`: string; `id`: string; `is_lucky`: boolean; `joined_at`: string; `last_seen_at`: string \| null; `mode`: string; `persona_id`: string; `routed_human_user_id`: string \| null | `src/components/layout/ConsultorSidebar.tsx`, `src/components/maestro/activities/TuringEventActivity.tsx`, `src/hooks/turing/useTuringActiveEvent.ts` _+5_ | `turing-ai-reply` |
| `turing_personas` | `audio_mode_until`: string \| null; `avatar_url`: string \| null; `created_at`: string; `display_name`: string; `elevenlabs_voice_id`: string \| null; `event_id`: string; `human_capacity`: number; `human_user_id`: string \| null; `id`: string; `system_prompt`: string; `updated_at`: string | `src/hooks/turing/useTuringAdmin.ts`, `src/hooks/turing/useTuringParticipant.ts`, `src/pages/maestro/admin/TuringTestAdmin.tsx` | `turing-ai-reply`, `turing-assign-participants` |
| `turing_tts_quota` | `calls_used`: number; `max_calls`: number; `window_start`: string | — | `turing-tts-elevenlabs` |
| `user_onboarding` | `boas_vindas_completed`: boolean \| null; `completed_at`: string \| null; `created_at`: string; `id`: string; `modo_trabalho_completed`: boolean \| null; `palavras_ceo_completed`: boolean \| null; `sobre_programa_completed`: boolean \| null; `updated_at`: string; `user_id`: string | `src/hooks/useOnboarding.tsx` | `delete-user` |


#### Views do schema `public`

| View | Colunas |
|---|---|
| `companies` | `average_ticket`: number \| null; `business_units`: number \| null; `chat_recipient_user_id`: string \| null; `cnpj`: string \| null; `created_at`: string \| null; `current_monthly_revenue`: number \| null; `devolutiva_completed_at`: string \| null; `diagnostic_completed_at`: string \| null; `has_partners`: boolean \| null; `health_score`: number \| null; `id`: string \| null; `instagram_handle`: string \| null; `is_active`: boolean \| null; `journey_status`: Database["public"]["Enums"]["journey_status"] \| null; `linkedin_handle`: string \| null; `logo_url`: string \| null; `main_pain_points`: string \| null; `name`: string \| null; `notes`: string \| null; `number_employees`: string \| null; `onboarding_completed_at`: string \| null; `projected_annual_revenue`: number \| null; `segment`: string \| null; `services_description`: string \| null; `source`: string \| null; `tiktok_handle`: string \| null; `trading_name`: string \| null; `updated_at`: string \| null; `vanguard_expectations`: string \| null; `website`: string \| null; `years_in_business`: number \| null |
| `profiles` | `accepted_terms_at`: string \| null; `avatar_url`: string \| null; `bio`: string \| null; `company_id`: string \| null; `created_at`: string \| null; `email`: string \| null; `full_name`: string \| null; `google_calendar_connected`: boolean \| null; `google_calendar_id`: string \| null; `google_refresh_token`: string \| null; `id`: string \| null; `instagram_personal`: string \| null; `is_active`: boolean \| null; `is_active_core`: boolean \| null; `last_client_seen_at`: string \| null; `linkedin_personal`: string \| null; `phone`: string \| null; `specialties`: string[] \| null; `tiktok_personal`: string \| null; `updated_at`: string \| null |
| `user_roles` | `created_at`: string \| null; `id`: string \| null; `role`: Database["public"]["Enums"]["app_role"] \| null; `user_id`: string \| null |


#### Funções/RPCs do schema `public`

| RPC | Argumentos | Retorno | Chamada em |
|---|---|---|---|
| `can_view_profile` | — | boolean | — |
| `check_email_registered` | — | boolean | `src/pages/ForgotPassword.tsx` |
| `check_maestro_attendee` | — | boolean | — |
| `cs_adjust_health_score` | — | string | `src/hooks/useHealthScore.ts` |
| `cs_reverse_health_event` | — | undefined | `src/hooks/useHealthScore.ts` |
| `devolutiva_prompt_context` | — | Json | — |
| `ensure_consulting_session` | — | string | — |
| `get_company_products` | — | Database["public"]["Enums"]["product_name"][] | `src/hooks/useCompanyProducts.ts`, `src/hooks/useProductsByCompany.ts` |
| `get_consultant_internal_busy_times` | `p_consultant_ids`: string[]; `p_date_from`: string; `p_date_to`: string | objeto (ver tipos gerados) | `src/hooks/useAggregatedAvailability.tsx` |
| `get_maturity_by_pillar` | — | objeto (ver tipos gerados) | `src/hooks/useAdminDashboard.ts` |
| `get_my_products` | — | Database["public"]["Enums"]["product_name"][] | `src/hooks/useProductAccess.ts` |
| `grant_product_access` | `p_plan_code`: string; `p_product`: Database["public"]["Enums"]["product_name"]; `p_user_id`: string | undefined | `src/components/maestro/admin/MaestroUserList.tsx`, `src/hooks/maestro/useAdminSubscriptions.ts` |
| `has_role` | `_role`: Database["public"]["Enums"]["app_role"]; `_user_id`: string | boolean | `create-test-user`, `delete-company`, `delete-user`, `reset-password` _+4_ |
| `health_planning_entry_completed` | — | boolean | — |
| `merge_brand_audit_phase` | — | objeto (ver tipos gerados) | `generate-brand-audit-report` |
| `pipeline_company_last_logins` | — | objeto (ver tipos gerados) | `src/pages/PipelineKanban.tsx` |
| `recompute_company_health_score` | — | number | — |
| `revoke_product_access` | `p_product`: Database["public"]["Enums"]["product_name"]; `p_user_id`: string | undefined | `src/components/cadastros/CadastrosTable.tsx`, `src/hooks/maestro/useAdminSubscriptions.ts`, `src/pages/hub/tabs/UsuariosTab.tsx` |
| `turing_designate_lucky` | — | Json | `turing-assign-participants` |
| `turing_join_with_persona` | — | string | `src/hooks/turing/useTuringJoin.ts` |
| `turing_seed_default_personas` | — | number | — |
| `turing_tts_quota_consume` | — | boolean | `turing-tts-elevenlabs` |
| `update_planning_progress` | — | undefined | `src/hooks/usePlanningProgress.ts` |


#### Enums do schema `public`

| Enum | Valores |
|---|---|
| `app_role` | ["admin", "director", "consultant", "cs", "client"] |
| `diagnostic_status` | [ |
| `journey_status` | [ |
| `product_name` | ["vanguard", "maestro", "core"] |


#### Schema `shared` — 14 tabelas, 0 views, 10 funções, 1 enum

Fonte dos tipos: `src/integrations/supabase/shared-types.ts` (gerado por `npm run db:types`; não editar à mão).

| Tabela | Colunas (nome: tipo) | Consumida por (front) | Consumida por (functions) |
|---|---|---|---|
| `companies` | `average_ticket`: number \| null; `business_units`: number \| null; `chat_recipient_user_id`: string \| null; `cnpj`: string \| null; `created_at`: string; `current_monthly_revenue`: number \| null; `devolutiva_completed_at`: string \| null; `diagnostic_completed_at`: string \| null; `has_partners`: boolean \| null; `health_score`: number \| null; `id`: string; `instagram_handle`: string \| null; `is_active`: boolean \| null; `journey_status`: \| "lead" \| "qualified" \| "proposal" \| "negotiation" \| "closed_won" \| "onboarding" \| "active" \| "churn_risk" \| "churned" \| "renewed" \| "client_registered" \| "client_pending_approval" \| "client_approved_cs" \| "responding_forms" \| "responding_devolutiva" \| "devolutiva_awaiting_schedule" \| "devolutiva_scheduled" \| "devolutiva_completed" \| "devolutiva_pending_approval" \| "action_plan_kr1_doing" \| "action_plan_kr2_doing" \| "action_plan_kr3_doing" \| "action_plan_kr4_doing" \| "action_plan_kr5_doing" \| "strategic_reevaluation" \| "final_meeting_pending_schedule" \| "final_meeting_scheduled" \| "cycle_completed" \| "client_reproved_cs" \| "meeting_kr1_pending_schedule" \| "meeting_kr1_scheduled" \| "meeting_kr2_pending_schedule" \| "meeting_kr2_scheduled" \| "meeting_kr3_pending_schedule" \| "meeting_kr3_scheduled" \| "meeting_kr4_pending_schedule" \| "meeting_kr4_scheduled" \| "meeting_kr5_pending_schedule" \| "meeting_kr5_scheduled" \| "final_devolutiva"; `linkedin_handle`: string \| null; `logo_url`: string \| null; `main_pain_points`: string \| null; `name`: string; `notes`: string \| null; `number_employees`: string \| null; `onboarding_completed_at`: string \| null; `projected_annual_revenue`: number \| null; `segment`: string \| null; `services_description`: string \| null; `source`: string \| null; `tiktok_handle`: string \| null; `trading_name`: string \| null; `updated_at`: string; `vanguard_expectations`: string \| null; `website`: string \| null; `years_in_business`: number \| null | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/CreateUserDialog.tsx` _+69_ | `academia-book-devolutiva`, `academia-create-meeting`, `assign-consultant`, `atlas-enroll` _+37_ |
| `company_entitlements` | `company_id`: string; `created_at`: string; `expires_at`: string \| null; `id`: string; `plan_id`: string; `product`: "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `started_at`: string; `status`: string; `updated_at`: string | `src/components/cadastros/CadastrosTable.tsx`, `src/components/maestro/admin/MaestroUserList.tsx`, `src/hooks/match/useAddMatchMember.ts` _+5_ | — |
| `consultant_blocked_times` | `block_date`: string; `consultant_id`: string; `created_at`: string; `created_by`: string \| null; `end_time`: string; `id`: string; `product`: "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `reason`: string \| null; `start_time`: string; `updated_at`: string | `src/hooks/academia/useAcademiaAgenda.ts`, `src/hooks/core/useCoreConsultantBlocks.ts`, `src/hooks/useAggregatedAvailability.tsx` | `assign-consultant` |
| `consultant_specialties` | `created_at`: string; `specialty`: string; `user_id`: string | `src/hooks/useConsultantSpecialties.ts` | — |
| `email_change_requests` | `confirmed_at`: string \| null; `created_at`: string; `expires_at`: string; `id`: string; `new_email`: string; `old_email`: string; `token_hash`: string; `user_id`: string | — | `confirm-email-change`, `request-email-change` |
| `glossario_termos` | `categoria`: string \| null; `created_at`: string; `definicao`: string; `id`: string; `produto`: "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `termo`: string; `updated_at`: string | `src/hooks/useGlossario.ts` | — |
| `product_plans` | `allow_business_delete`: boolean; `business_limit`: number \| null; `created_at`: string; `id`: string; `is_active`: boolean; `name`: string; `product`: "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `tier`: string \| null | `src/hooks/useCheckoutOffers.ts` | — |
| `product_visibility` | `is_enabled`: boolean; `product_name`: string; `updated_at`: string; `updated_by`: string \| null | `src/hooks/useProductVisibility.ts` | — |
| `profiles` | `accepted_terms_at`: string \| null; `avatar_url`: string \| null; `bio`: string \| null; `company_id`: string \| null; `created_at`: string; `email`: string; `full_name`: string \| null; `google_calendar_connected`: boolean \| null; `google_calendar_id`: string \| null; `google_refresh_token`: string \| null; `id`: string; `instagram_personal`: string \| null; `is_active`: boolean \| null; `is_active_core`: boolean; `last_client_seen_at`: string \| null; `linkedin_personal`: string \| null; `phone`: string \| null; `specialties`: string[] \| null; `tiktok_personal`: string \| null; `updated_at`: string | `src/components/academia/admin/PoolConsultoresPanel.tsx`, `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx` _+73_ | `academia-book-devolutiva`, `academia-create-meeting`, `assign-consultant`, `atlas-enroll` _+32_ |
| `specialties` | `created_at`: string; `nome`: string; `slug`: string | — | — |
| `specialty_pillars` | `created_at`: string; `pilar`: string; `specialty_slug`: string | — | — |
| `user_roles` | `created_at`: string; `id`: string; `role`: "student" \| "admin"; `user_id`: string | — | — |
| `user_roles_v2` | `created_at`: string; `product`: "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `role`: SharedDatabase["shared"]["Enums"]["app_role_v2"]; `user_id`: string | `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/EditUsuarioDialog.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx` _+23_ | `assign-consultant`, `atlas-claim-event`, `atlas-enroll`, `chat-triage-agent` _+25_ |
| `users_companies` | `company_id`: string; `granted_at`: string; `granted_by`: string \| null; `user_id`: string | `src/components/cadastros/CadastrosTable.tsx`, `src/components/maestro/admin/MaestroUserList.tsx`, `src/hooks/atlas/useAtlasProfile.ts` _+8_ | `atlas-save-profile`, `core-manage-leader`, `core-promote-leader-to-platform`, `create-test-user` _+3_ |


#### Funções/RPCs do schema `shared`

| RPC | Argumentos | Retorno | Chamada em |
|---|---|---|---|
| `has_active_entitlement` | `_product`: \| "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `_user_id`: string | boolean | — |
| `has_any_role_v2` | `_product`: \| "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `_roles`: SharedDatabase["shared"]["Enums"]["app_role_v2"][]; `_user_id`: string | boolean | — |
| `has_role_v2` | `_product`: \| "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `_role`: SharedDatabase["shared"]["Enums"]["app_role_v2"]; `_user_id`: string | boolean | — |
| `is_match_access_change` | `_new_product`: \| "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus"; `_old_product`: \| "vanguard" \| "maestro" \| "core" \| "atlas" \| "match" \| "salus" | boolean | — |
| `map_legacy_maestro_role` | — | SharedDatabase["shared"]["Enums"]["app_role_v2"] | — |
| `map_legacy_vanguard_role` | — | SharedDatabase["shared"]["Enums"]["app_role_v2"] | — |
| `user_has_company_access` | — | boolean | — |
| `user_in_company` | — | boolean | — |
| `user_owns_company` | — | boolean | — |
| `verify_v2_sync` | — | objeto (ver tipos gerados) | — |


#### Enums do schema `shared`

| Enum | Valores |
|---|---|
| `app_role_v2` | ["admin", "consultant", "cs", "client"] |


#### Schema `core` — 17 tabelas, 0 views, 7 funções, 0 enums

Fonte dos tipos: `src/integrations/supabase/core-types.ts` (gerado por `npm run db:types`; não editar à mão).

| Tabela | Colunas (nome: tipo) | Consumida por (front) | Consumida por (functions) |
|---|---|---|---|
| `artifacts` | `artifact_type`: string; `content`: Json; `created_at`: string; `created_by`: string; `cycle_id`: string; `fase`: string; `file_url`: string \| null; `id`: string; `pilar`: string \| null; `signed_at`: string \| null; `signed_by`: string \| null; `source_meeting_id`: string \| null; `status`: string; `title`: string; `updated_at`: string | `src/hooks/core/useArtifacts.ts`, `src/hooks/core/usePerfilIdeal.ts`, `src/hooks/core/useRegenerateCoreAta.ts` _+1_ | `core-analyze-imersao`, `core-derive-signals`, `core-generate-perfil-ideal`, `generate-core-ata` _+8_ |
| `booking_tokens` | `consumed_at`: string \| null; `consumed_meeting_id`: string \| null; `created_at`: string; `cycle_id`: string; `engagement_id`: string; `expires_at`: string; `host_user_id`: string \| null; `id`: string; `leader_contact_id`: string; `opened_at`: string \| null; `purpose`: string; `superseded_at`: string \| null; `token`: string | — | `core-book-leader-interview`, `core-get-booking`, `core-resend-leader-invite`, `core-send-leader-invites` |
| `cs_pool` | `active`: boolean; `added_at`: string; `notes`: string \| null; `user_id`: string | `src/hooks/academia/useAcademiaAgenda.ts` | — |
| `cycles` | `arquitetura_published_at`: string \| null; `ciclo_maturidade`: string \| null; `completed_at`: string \| null; `consultant_user_id`: string \| null; `created_at`: string; `cs_user_id`: string \| null; `current_fase`: string; `cycle_number`: number; `engagement_id`: string; `expected_end_at`: string \| null; `id`: string; `imersao_docs_confirmed_at`: string \| null; `imersao_docs_validated_at`: string \| null; `lideres_skipped`: boolean; `pilar_principal`: string \| null; `pilar_secundario`: string \| null; `priorizacao_published_at`: string \| null; `started_at`: string; `status`: string; `updated_at`: string | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreClienteDetalhe.ts` _+5_ | `core-add-leader-contact`, `core-analyze-document`, `core-analyze-imersao`, `core-book-devolutiva` _+21_ |
| `diagnostico_pool` | `active`: boolean; `added_at`: string; `notes`: string \| null; `user_id`: string | — | — |
| `engagement_participants` | `active`: boolean; `added_at`: string; `cargo`: string \| null; `created_at`: string; `engagement_id`: string; `id`: string; `notes`: string \| null; `pilar_responsavel`: string[] \| null; `removed_at`: string \| null; `updated_at`: string; `user_id`: string | `src/hooks/core/useCoreClienteDetalhe.ts`, `src/hooks/core/useCoreEmpresas.ts`, `src/hooks/core/useCoreRole.ts` _+1_ | `core-create-meeting`, `core-manage-leader`, `core-promote-leader-contact`, `core-promote-leader-to-platform` _+3_ |
| `engagements` | `company_id`: string; `completed_at`: string \| null; `created_at`: string; `cs_user_id`: string \| null; `id`: string; `notes`: string \| null; `owner_user_id`: string; `started_at`: string \| null; `status`: string; `updated_at`: string | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreChatRecipient.ts` _+8_ | `core-add-leader-contact`, `core-analyze-imersao`, `core-book-devolutiva`, `core-book-dono-interview` _+23_ |
| `kpi_measurements` | `created_at`: string; `cycle_id`: string; `id`: string; `kpi_name`: string; `measured_at`: string; `measured_by`: string; `note`: string \| null; `pilar`: string; `status`: string; `target_value`: number \| null; `unit`: string \| null; `updated_at`: string; `value`: number | `src/hooks/core/useCorePortfolio.ts`, `src/hooks/core/useKpiMeasurements.ts` | `generate-core-pestel-completo`, `generate-core-relatorio-evolucao`, `generate-core-relatorio-final` |
| `leader_contacts` | `added_at`: string; `added_by`: string; `cargo`: string[] \| null; `created_at`: string; `email`: string; `engagement_id`: string; `full_name`: string; `id`: string; `invited_at`: string \| null; `notes`: string \| null; `phone`: string \| null; `promoted_participant_id`: string \| null; `removed_at`: string \| null; `status`: string; `updated_at`: string | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreClienteDetalhe.ts` _+4_ | `core-add-leader-contact`, `core-analyze-imersao`, `core-book-leader-interview`, `core-create-meeting` _+11_ |
| `matriz_decisao` | `computed_at`: string; `computed_by_model`: string \| null; `corte`: string \| null; `cycle_id`: string; `desempate_por_efeito_dominio`: boolean; `filtro_financeiro_by_pilar`: Json; `financeiro_score`: number \| null; `impacto_by_pilar`: Json; `indice_classificacao`: string \| null; `indice_core`: number \| null; `pilar_principal`: string \| null; `pilar_scores`: Json; `pilar_secundario`: string \| null; `sustentacao`: Json \| null; `travado`: boolean; `viabilidade`: Json \| null; `warnings`: Json | `src/hooks/core/useMatrizDecisao.ts` | `core-compute-matriz`, `core-derive-signals`, `generate-core-diagnostico`, `generate-core-pestel-completo` _+1_ |
| `meetings` | `attendance_answer`: string \| null; `attendance_marked_at`: string \| null; `attendance_marked_by`: string \| null; `consultant_user_id`: string; `created_at`: string; `cycle_id`: string; `end_time`: string; `engagement_id`: string; `extracted_at`: string \| null; `extraction`: Json \| null; `extraction_started_at`: string \| null; `extraction_status`: string \| null; `google_calendar_event_id`: string \| null; `id`: string; `kind`: string; `leader_contact_id`: string \| null; `meeting_code`: string \| null; `meeting_url`: string \| null; `notes`: string \| null; `participant_user_id`: string \| null; `pilar`: string \| null; `recording_url`: string \| null; `scheduled_by`: string; `session_date`: string; `start_time`: string; `status`: string; `title`: string; `transcript`: string \| null; `transcript_entries`: Json \| null; `transcript_pulled_at`: string \| null; `transcript_status`: string \| null; `updated_at`: string; `was_rescheduled`: boolean | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreClienteDetalhe.ts` _+5_ | `academia-book-devolutiva`, `academia-create-meeting`, `academia-delete-meeting`, `academia-fetch-meeting-artifacts` _+23_ |
| `nps_responses` | `comment`: string \| null; `created_at`: string; `cycle_id`: string; `id`: string; `respondent_user_id`: string; `score`: number | `src/hooks/core/useCorePortfolio.ts`, `src/hooks/core/useNps.ts` | `generate-core-relatorio-final` |
| `onboarding_documents` | `analysis_findings`: Json \| null; `analysis_status`: string; `analyzed_at`: string \| null; `approved_at`: string \| null; `approved_by`: string \| null; `created_at`: string; `cycle_id`: string \| null; `engagement_id`: string; `file_name`: string \| null; `file_path`: string \| null; `id`: string; `mime_type`: string \| null; `notes`: string \| null; `rejected_reason`: string \| null; `review_feedback`: string \| null; `size_bytes`: number \| null; `slot`: string; `updated_at`: string; `uploaded_at`: string; `uploaded_by`: string | `src/hooks/core/useCoreNotifications.ts`, `src/hooks/core/useOnboardingDocuments.ts`, `src/hooks/core/usePendingDocReviews.ts` | `core-analyze-document`, `core-conclude-doc-validation`, `core-confirm-imersao-docs`, `core-move-document` _+2_ |
| `perfil_ideal_area_views` | `area_id`: string; `cycle_id`: string; `id`: string; `viewed_at`: string; `viewer_user_id`: string | `src/hooks/core/usePerfilViews.ts` | — |
| `plan_action_evidence_rejections` | `created_at`: string; `cycle_id`: string; `evidence_file_paths`: string[] \| null; `evidence_note`: string \| null; `evidence_submitted_at`: string \| null; `evidence_url`: string \| null; `id`: string; `pilar`: string; `progress_id`: string; `rejected_at`: string; `rejected_by`: string \| null; `rejection_reason`: string | `src/hooks/core/usePlanProgress.ts` | — |
| `plan_action_progress` | `action_key`: string; `completed_at`: string \| null; `created_at`: string; `cycle_id`: string; `evidence_file_paths`: string[] \| null; `evidence_note`: string \| null; `evidence_rejection_reason`: string \| null; `evidence_reviewed_at`: string \| null; `evidence_reviewed_by`: string \| null; `evidence_status`: string \| null; `evidence_submitted_at`: string \| null; `evidence_url`: string \| null; `id`: string; `owner_name`: string \| null; `pilar`: string; `status`: string; `title`: string; `updated_at`: string; `week_number`: number | `src/hooks/core/useCorePortfolio.ts`, `src/hooks/core/usePlanProgress.ts` | `generate-core-relatorio-evolucao`, `generate-core-relatorio-final` |
| `subcriterio_scores` | `confidence`: string; `cycle_id`: string; `id`: string; `nota`: number; `pilar`: string; `rationale`: string \| null; `respondent_id`: string \| null; `respondent_kind`: string; `scored_at`: string; `scored_by_model`: string \| null; `subcriterio`: string | `src/hooks/core/useMatrizDecisao.ts`, `src/hooks/core/useOnboardingDocuments.ts` | `core-analyze-document`, `core-analyze-imersao`, `core-compute-matriz`, `core-conclude-doc-validation` _+6_ |


#### Funções/RPCs do schema `core`

| RPC | Argumentos | Retorno | Chamada em |
|---|---|---|---|
| `advance_fase_if_complete` | — | undefined | — |
| `compute_cs_pool_availability` | — | objeto (ver tipos gerados) | — |
| `compute_diagnostico_pool_availability` | — | objeto (ver tipos gerados) | — |
| `compute_host_availability` | — | objeto (ver tipos gerados) | — |
| `fase_complete` | — | boolean | — |
| `is_engagement_leader` | — | boolean | — |
| `is_engagement_owner` | — | boolean | — |


#### Schema `maestro` — 15 tabelas, 0 views, 1 função, 1 enum

Fonte dos tipos: `src/integrations/supabase/maestro-types.ts` — **escrito à mão**: cobre só o que o front consome, então o schema real no Postgres pode ter mais tabelas (a verdade está em `supabase/migrations/` e no ER em `Documentation/database-er/`).

| Tabela | Colunas (nome: tipo) | Consumida por (front) | Consumida por (functions) |
|---|---|---|---|
| `activity_submissions` | `id`: string; `user_id`: string; `activity_key`: string; `day`: number; `bloco_id`: number; `input`: Record&lt;string, unknown>; `output`: Record&lt;string, unknown>; `model`: string \| null; `created_at`: string; `business_id`: string \| null; `product_id`: string \| null; `status`: 'generating' \| 'completed' \| 'failed'; `error_message`: string \| null | `src/components/atlas/AtlasBlocoDocCTA.tsx`, `src/components/atlas/dia-output/DayOutputPanel.tsx`, `src/components/atlas/planejamento/AtlasPlanejamentoPanel.tsx` _+21_ | `atlas-activity-analise-vertical-horizontal`, `atlas-activity-conexao-jtbd-blueprint`, `atlas-activity-jtbd`, `atlas-activity-matriz-valor` _+77_ |
| `checkins` | `id`: string; `user_id`: string; `day_number`: number; `method`: CheckinMethod; `verified_at`: string; `metadata`: Record&lt;string, unknown> \| null; `created_at`: string; `id`: string; `user_id`: string; `day_number`: number; `method`: 'geolocation' \| 'access_code' \| 'admin_override'; `verified_at`: string; `metadata`: Record&lt;string, unknown> \| null; `created_at`: string | — | `maestro-checkin` |
| `enrollment_events` | `id`: string; `slug`: string; `name`: string; `access_code`: string; `active`: boolean; `venue_name`: string \| null; `latitude`: number \| null; `longitude`: number \| null; `radius_meters`: number \| null; `created_at`: string; `created_by`: string \| null | `src/components/maestro/admin/VenueEditor.tsx`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx` _+9_ | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event` _+1_ |
| `event_config` | `id`: string; `venue_name`: string; `latitude`: number; `longitude`: number; `radius_meters`: number; `active_day`: number; `code_secret`: string; `created_at`: string; `updated_at`: string; `id`: string; `venue_name`: string; `latitude`: number; `longitude`: number; `radius_meters`: number; `active_day`: number; `code_secret`: string; `created_at`: string; `updated_at`: string | `src/components/maestro/admin/VenueEditor.tsx`, `src/pages/maestro/admin/CodeDisplayPage.tsx`, `src/pages/maestro/admin/EventDetailPage.tsx` _+2_ | `maestro-checkin` |
| `event_enrollments` | `user_id`: string; `event_id`: string; `enrolled_at`: string | `src/hooks/maestro/useMyRetryBonus.ts`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx` _+10_ | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event` _+2_ |
| `google_reviews_analyses` | `id`: string; `user_id`: string; `search_query`: string; `place_name`: string \| null; `place_url`: string \| null; `place_id`: string \| null; `status`: AnalysisStatus; `scraped_data`: Record&lt;string, unknown> \| null; `analysis_result`: Record&lt;string, unknown> \| null; `error_message`: string \| null; `created_at`: string; `completed_at`: string \| null | `src/hooks/maestro/useGoogleReviewsAnalysis.ts` | `maestro-google-reviews-analyze`, `maestro-planejamento`, `maestro-playbook` |
| `instagram_analyses` | `id`: string; `user_id`: string; `instagram_username`: string; `status`: AnalysisStatus; `scraped_data`: Record&lt;string, unknown> \| null; `analysis_result`: Record&lt;string, unknown> \| null; `error_message`: string \| null; `created_at`: string; `completed_at`: string \| null | `src/hooks/maestro/useInstagramAnalysis.ts` | `maestro-instagram-analyze`, `maestro-instagram-feedback`, `maestro-planejamento`, `maestro-playbook` |
| `linkedin_analyses` | `id`: string; `user_id`: string; `linkedin_url`: string; `status`: AnalysisStatus; `scraped_data`: Record&lt;string, unknown> \| null; `analysis_result`: Record&lt;string, unknown> \| null; `error_message`: string \| null; `created_at`: string; `completed_at`: string \| null | `src/hooks/maestro/useLinkedInAnalysis.ts` | `maestro-linkedin-analyze`, `maestro-linkedin-feedback`, `maestro-planejamento`, `maestro-playbook` |
| `paid_subscriptions` | `user_id`: string; `granted_at`: string; `granted_by`: string \| null; `notes`: string \| null; `created_at`: string | `src/hooks/maestro/useAdminSubscriptions.ts`, `src/hooks/maestro/useMaestroOwnership.ts`, `src/pages/hub/components/ClientGrowthChart.tsx` _+2_ | `maestro-admin-grant` |
| `profiles` | `id`: string; `user_id`: string; `display_name`: string \| null; `avatar_url`: string \| null; `bio`: string \| null; `created_at`: string; `updated_at`: string | `src/components/academia/admin/PoolConsultoresPanel.tsx`, `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx` _+73_ | `academia-book-devolutiva`, `academia-create-meeting`, `assign-consultant`, `atlas-enroll` _+32_ |
| `program_state` | `id`: string; `unlocked_modules`: number[]; `updated_at`: string; `updated_by`: string \| null; `tools_unlocked`: boolean | `src/hooks/atlas/useAtlasProgramState.ts`, `src/hooks/maestro/useProgramState.ts`, `src/hooks/salus/useSalusProgramState.ts` | — |
| `saved_venues` | `id`: string; `name`: string; `latitude`: number; `longitude`: number; `radius_meters`: number; `created_at`: string | `src/pages/maestro/admin/VenueConfigPage.tsx` | — |
| `tiktok_analyses` | `id`: string; `user_id`: string; `tiktok_username`: string; `status`: AnalysisStatus; `scraped_data`: Record&lt;string, unknown> \| null; `analysis_result`: Record&lt;string, unknown> \| null; `error_message`: string \| null; `created_at`: string; `completed_at`: string \| null | `src/hooks/maestro/useTikTokAnalysis.ts` | `maestro-tiktok-analyze`, `maestro-tiktok-feedback` |
| `user_roles` | `id`: string; `user_id`: string; `role`: MaestroAppRole; `created_at`: string | — | — |
| `website_analyses` | `id`: string; `user_id`: string; `website_url`: string; `status`: AnalysisStatus; `scraped_data`: Record&lt;string, unknown> \| null; `analysis_result`: Record&lt;string, unknown> \| null; `error_message`: string \| null; `created_at`: string; `completed_at`: string \| null | `src/hooks/maestro/useWebsiteAnalysis.ts` | `maestro-planejamento`, `maestro-playbook`, `maestro-website-analyze`, `maestro-website-feedback` |


#### Funções/RPCs do schema `maestro`

| RPC | Argumentos | Retorno | Chamada em |
|---|---|---|---|
| `unlocked_days` | — | number[] | `src/hooks/maestro/useMaestroAccess.ts` |


#### Enums do schema `maestro`

| Enum | Valores |
|---|---|
| `app_role` | MaestroAppRole |


#### Schema `atlas` — 2 tabelas, 0 views, 5 funções, 1 enum

Fonte dos tipos: `src/integrations/supabase/atlas-types.ts` — **escrito à mão**: cobre só o que o front consome, então o schema real no Postgres pode ter mais tabelas (a verdade está em `supabase/migrations/` e no ER em `Documentation/database-er/`).

| Tabela | Colunas (nome: tipo) | Consumida por (front) | Consumida por (functions) |
|---|---|---|---|
| `enrollment_events` | `id`: string; `slug`: string; `name`: string; `access_code`: string; `active`: boolean; `venue_name`: string \| null; `latitude`: number \| null; `longitude`: number \| null; `radius_meters`: number \| null; `created_at`: string; `created_by`: string \| null | `src/components/maestro/admin/VenueEditor.tsx`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx` _+9_ | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event` _+1_ |
| `event_enrollments` | `user_id`: string; `event_id`: string; `enrolled_at`: string | `src/hooks/maestro/useMyRetryBonus.ts`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx` _+10_ | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event` _+2_ |


#### Funções/RPCs do schema `atlas`

| RPC | Argumentos | Retorno | Chamada em |
|---|---|---|---|
| `has_active_event` | — | boolean | `src/pages/atlas/AtlasLogin.tsx`, `src/pages/maestro/MaestroLogin.tsx`, `src/pages/salus/SalusLogin.tsx` |
| `restore_event_users_access` | — | number | `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventsAdminPage.tsx`, `src/pages/maestro/admin/EventDetailPage.tsx`, `src/pages/maestro/admin/EventsAdminPage.tsx` _+2_ |
| `revoke_event_users_access` | — | number | `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventsAdminPage.tsx`, `src/pages/maestro/admin/EventDetailPage.tsx`, `src/pages/maestro/admin/EventsAdminPage.tsx` _+2_ |
| `revoke_user_access` | — | number | `src/pages/atlas/admin/EventUsuariosPage.tsx`, `src/pages/salus/admin/EventUsuariosPage.tsx` |
| `validate_active_event_code` | — | boolean | `src/pages/atlas/AtlasLogin.tsx`, `src/pages/maestro/MaestroLogin.tsx`, `src/pages/salus/SalusLogin.tsx` |


#### Enums do schema `atlas`

| Enum | Valores |
|---|---|
| `app_role` | AtlasAppRole |


#### Schema `salus` — 2 tabelas, 0 views, 5 funções, 1 enum

Fonte dos tipos: `src/integrations/supabase/salus-types.ts` — **escrito à mão**: cobre só o que o front consome, então o schema real no Postgres pode ter mais tabelas (a verdade está em `supabase/migrations/` e no ER em `Documentation/database-er/`).

| Tabela | Colunas (nome: tipo) | Consumida por (front) | Consumida por (functions) |
|---|---|---|---|
| `enrollment_events` | `id`: string; `slug`: string; `name`: string; `access_code`: string; `active`: boolean; `venue_name`: string \| null; `latitude`: number \| null; `longitude`: number \| null; `radius_meters`: number \| null; `created_at`: string; `created_by`: string \| null | `src/components/maestro/admin/VenueEditor.tsx`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx` _+9_ | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event` _+1_ |
| `event_enrollments` | `user_id`: string; `event_id`: string; `enrolled_at`: string | `src/hooks/maestro/useMyRetryBonus.ts`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx` _+10_ | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event` _+2_ |


#### Funções/RPCs do schema `salus`

| RPC | Argumentos | Retorno | Chamada em |
|---|---|---|---|
| `has_active_event` | — | boolean | `src/pages/atlas/AtlasLogin.tsx`, `src/pages/maestro/MaestroLogin.tsx`, `src/pages/salus/SalusLogin.tsx` |
| `restore_event_users_access` | — | number | `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventsAdminPage.tsx`, `src/pages/maestro/admin/EventDetailPage.tsx`, `src/pages/maestro/admin/EventsAdminPage.tsx` _+2_ |
| `revoke_event_users_access` | — | number | `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventsAdminPage.tsx`, `src/pages/maestro/admin/EventDetailPage.tsx`, `src/pages/maestro/admin/EventsAdminPage.tsx` _+2_ |
| `revoke_user_access` | — | number | `src/pages/atlas/admin/EventUsuariosPage.tsx`, `src/pages/salus/admin/EventUsuariosPage.tsx` |
| `validate_active_event_code` | — | boolean | `src/pages/atlas/AtlasLogin.tsx`, `src/pages/maestro/MaestroLogin.tsx`, `src/pages/salus/SalusLogin.tsx` |


#### Enums do schema `salus`

| Enum | Valores |
|---|---|
| `app_role` | SalusAppRole |


#### Schema `match` — 11 tabelas, 0 views, 1 função, 0 enums

Fonte dos tipos: `src/integrations/supabase/match-types.ts` (gerado por `npm run db:types`; não editar à mão).

| Tabela | Colunas (nome: tipo) | Consumida por (front) | Consumida por (functions) |
|---|---|---|---|
| `banners` | `id`: string \| null; `title`: string \| null; `description`: string \| null; `image_url`: string \| null; `cta_label`: string \| null; `cta_url`: string \| null; `starts_at`: string \| null; `ends_at`: string \| null; `sort_order`: number \| null; `active`: boolean \| null; `created_by`: string \| null; `created_at`: string \| null; `updated_at`: string \| null | `src/hooks/match/useMatchHome.ts` | — |
| `company_recommendations` | `id`: string \| null; `from_company_id`: string \| null; `to_company_id`: string \| null; `target_name`: string \| null; `target_contact`: string \| null; `note`: string \| null; `status`: string \| null; `created_by`: string \| null; `created_at`: string \| null; `responded_at`: string \| null | `src/hooks/match/useMatchHome.ts` | — |
| `featured_companies` | `id`: string \| null; `company_id`: string \| null; `starts_at`: string \| null; `ends_at`: string \| null; `sort_order`: number \| null; `active`: boolean \| null; `notes`: string \| null; `created_by`: string \| null; `created_at`: string \| null; `updated_at`: string \| null | `src/hooks/match/useMatchHome.ts` | — |
| `industries` | `created_at`: string \| null; `created_by`: string \| null; `id`: string \| null; `name`: string \| null; `name_normalized`: string \| null | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchCatalog.ts`, `src/hooks/match/useMatchHome.ts` | — |
| `interests` | `created_at`: string \| null; `from_company_id`: string \| null; `from_user_id`: string \| null; `id`: string \| null; `mutual_at`: string \| null; `notified_at`: string \| null; `read_at`: string \| null; `status`: string \| null; `to_company_id`: string \| null | `src/hooks/match/useMatchAdminDashboard.ts`, `src/hooks/match/useMatchAdminLists.ts`, `src/hooks/match/useMatchAdminStats.ts` _+1_ | `match-notify` |
| `product_images` | `created_at`: string \| null; `id`: string \| null; `product_id`: string \| null; `sort_order`: number \| null; `url`: string \| null | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchProducts.ts` | — |
| `profile_products` | `created_at`: string \| null; `description`: string \| null; `external_url`: string \| null; `id`: string \| null; `name`: string \| null; `price`: number \| null; `profile_id`: string \| null; `sort_order`: number \| null; `updated_at`: string \| null | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchAdminLists.ts`, `src/hooks/match/useMatchProducts.ts` | `match-notify` |
| `profile_tags` | `created_at`: string \| null; `profile_id`: string \| null; `tag_id`: string \| null | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchProfiles.ts` | — |
| `profile_views` | `id`: string \| null; `profile_id`: string \| null; `viewer_user_id`: string \| null; `viewer_company_id`: string \| null; `source`: string \| null; `viewed_at`: string \| null | `src/hooks/match/useMatchHome.ts` | — |
| `profiles` | `banner_image_url`: string \| null; `categories`: string[] \| null; `company_id`: string \| null; `created_at`: string \| null; `display_name`: string \| null; `email_contact`: string \| null; `featured_image_url`: string \| null; `google_place_address`: string \| null; `google_place_id`: string \| null; `google_place_name`: string \| null; `google_place_url`: string \| null; `id`: string \| null; `industry_id`: string \| null; `instagram`: string \| null; `is_published`: boolean \| null; `last_edited_by`: string \| null; `looking_for`: string \| null; `pitch`: string \| null; `place_ra`: string \| null; `unpublished_at`: string \| null; `updated_at`: string \| null; `website`: string \| null; `whatsapp_contact`: string \| null | `src/components/academia/admin/PoolConsultoresPanel.tsx`, `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx` _+73_ | `academia-book-devolutiva`, `academia-create-meeting`, `assign-consultant`, `atlas-enroll` _+32_ |
| `tags` | `created_at`: string \| null; `created_by`: string \| null; `id`: string \| null; `name`: string \| null; `name_normalized`: string \| null | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchCatalog.ts` | — |


#### Funções/RPCs do schema `match`

| RPC | Argumentos | Retorno | Chamada em |
|---|---|---|---|
| `can_manage_match_tags` | — | boolean | — |


## 5. Endpoints — Edge Functions

São 215 endpoints em `supabase/functions/<nome>/index.ts`, servidos pelo gateway do Supabase em
`https://blrufsaciiefiujeeifn.supabase.co/functions/v1/<nome>`.

**Convenções que valem para todas:**

- **Transporte:** `POST` com corpo JSON; `OPTIONS` respondido com os headers de CORS de `_shared/cors.ts`.
- **Autenticação:** a coluna `verify_jwt` vem de `supabase/config.toml`. `false` **não** significa aberto — as funções do CORE/Maestro validam o Bearer
  dentro da própria função (`admin.auth.getUser`), porque o gateway não verifica os JWTs ES256 de usuário. Entrada sem essa linha no `config.toml` aparece
  no browser como “erro de CORS”: o gateway rejeita antes de os headers serem anexados.
- **Privilégio:** quem escreve usa `SUPABASE_SERVICE_ROLE_KEY` (ignora RLS) **depois** de identificar o chamador.
- **Erro:** corpo `{ error, error_detail? }` com status 4xx/5xx; `invokeEdgeFunction` no front promove isso para a mensagem do erro.

Cada bloco abaixo traz: para que serve (texto do cabeçalho do arquivo), como autentica, o DTO de entrada, as chaves da resposta,
o que consome (tabelas, RPCs, storage, módulos `_shared`, APIs externas, env vars) e **quem chama** — front e outras functions.


### 5.1 Índice de endpoints por produto


#### Plataforma (transversal) — 55 endpoints

Autenticação, contas, empresas, calendário, notificações e tudo que não é de um produto só.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `assign-consultant` | false | — |
| `capture-lead` | false | — |
| `chat-triage-agent` | false | — |
| `confirm-email-change` | false | BRL-202: consome o token enviado ao email ATUAL (request-email-change) e aplica a troca de email via admin API (email_confirm: true — o novo endereço não recebe link; a autorização é do dono da caixa antiga). |
| `create-calendar-event` | false | — |
| `create-monitoria-event` | _ausente no config.toml_ | — |
| `create-test-user` | false | — |
| `create-user` | false | — |
| `cs-invite-open` | false | — |
| `cs-send-client-invite` | false | — |
| `cs-validate-intake` | false | — |
| `delete-calendar-event` | false | — |
| `delete-company` | false | — |
| `delete-user` | false | — |
| `extract-meeting-datetime` | _ausente no config.toml_ | — |
| `fetch-meeting-artifacts` | false | — |
| `generate-academia-ata` | false | Rascunha a ata da devolutiva a partir da transcrição. |
| `generate-academia-relatorio` | false | Rascunha o relatório do diagnóstico da Academia a partir das notas. |
| `generate-ai-report` | false | — |
| `generate-brand-audit-report` | false | — |
| `generate-core-ata` | false | Drafts a CORE meeting ATA from a `core.meetings` transcript using Claude, and stores it as a `core.artifacts` row (artifact_type='ata_quinzenal', status='draft', source_meeting_id=&lt;meeting>). |
| `generate-core-blueprint` | false | Agent — Blueprint da Área CORE (Fase 4, por pilar). |
| `generate-core-diagnostico` | false | Agent — Diagnóstico Estrutural CORE (Fase 2) — deck de 15 slides. |
| `generate-core-mapa-decisao` | false | Agent — Mapa de Decisão CORE (Fase 3). Reads: diagnostico_estrutural_report, matriz_priorizacao, mapa_decisao (rascunho), engagement_participants. Produces: MapaDecisaoReport JSON stored as artifact `mapa_decisao_report`. |
| `generate-core-okr` | false | Agent — OKR CORE (Fase 4, por pilar). Produces: OKRReport stored as artifact `okr_report` tagged with pilar. |
| `generate-core-pestel-completo` | false | Agent — Análise PESTEL Completa (Fase 7 — Consolidação). |
| `generate-core-plano-16-semanas` | false | Agent — Plano de 16 Semanas CORE (Fase 4, por pilar). |
| `generate-core-relatorio-evolucao` | false | Agent — Relatório de Evolução Mensal (Execução Guiada · Controle). |
| `generate-core-relatorio-final` | false | Agent — Relatório Final CORE / Parecer Executivo (Fase 6 — Consolidação). |
| `generate-executive-report` | false | — |
| `generate-implementation-timeline` | false | — |
| `generate-meeting-ata` | false | — |
| `generate-mini-quiz-gap-insights` | _ausente no config.toml_ | — |
| `get-gcal-busy` | false | get-gcal-busy — AUTHENTICATED (verify_jwt=false; bearer verificado in-function). |
| `get-panda-video` | false | — |
| `google-calendar-auth` | false | — |
| `google-calendar-webhook` | _ausente no config.toml_ | — |
| `invite-core-leader` | _ausente no config.toml_ | Invite a CORE leader to an engagement. |
| `invite-user` | false | — |
| `list-course-videos` | false | Lista o que já está publicado no Panda Video e no AlpaClass, para o admin ESCOLHER um vídeo em vez de precisar saber o ID de cor. |
| `pagarme-create-order` | false | Abre um pedido na pagar.me para uma oferta do checkout público — Pix, cartão ou boleto. |
| `pagarme-order-status` | false | Consulta o estado de um pedido do checkout público. |
| `pagarme-webhook` | false | Webhook da pagar.me — é aqui que uma compra vira acesso. |
| `register-company` | false | — |
| `request-email-change` | false | BRL-202: o usuário logado pede a troca do próprio email de acesso. |
| `resend-webhook` | false | — |
| `reset-password` | false | — |
| `seed-test-answers` | false | — |
| `submit-mini-quiz` | false | — |
| `sync-alpaclass` | false | — |
| `sync-panda-videos` | false | — |
| `track-mini-quiz-progress` | false | — |
| `update-user-email` | false | — |
| `whatsapp-blast` | false | — |
| `whatsapp-webhook` | false | — |


#### CORE — 32 endpoints

Consultoria estruturada: engagements, ciclos, entrevistas (dono e líderes), imersão, matriz, devolutiva e documentos.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `core-add-leader-contact` | false | Stage-1 of the two-stage leader flow. Captures a lightweight contact (name + email + phone + optional cargo) without creating any auth.users row — this is just an interview-only contact. |
| `core-analyze-document` | false | Phase 7 of the CORE diagnostic pipeline. Takes ONE document uploaded by the dono, asks the corresponding consultant agent (operacao / pessoas / gestao / receita / financeiro) to read it via Anthropic tool calling, and writes per-subcritério notas to… |
| `core-analyze-imersao` | false | Agent — Análise de Imersão CORE (Fase 2, final da Imersão). |
| `core-book-devolutiva` | false | O cliente agenda a apresentação do Diagnóstico (devolutiva). |
| `core-book-dono-interview` | false | Authenticated counterpart to core-book-leader-interview. |
| `core-book-leader-interview` | false | core-book-leader-interview — PUBLIC (verify_jwt=false). |
| `core-classify-leader-pilar` | false | Classifies a free-text description of a leader's role into one of the 4 CORE pilares (gestao / pessoas / operacao / receita). |
| `core-compute-matriz` | false | Phase 5 of the CORE Diagnostic Pipeline. Aggregates the per-respondent subcritério notas (Phase 4 output in `core.subcriterio_scores`) into a single row per cycle on `core.matriz_decisao`: pilar averages, Índice CORE, impacto/viabilidade/sustentação and the… |
| `core-conclude-doc-validation` | false | Imersão — "Concluir validação dos documentos" do CONSULTOR. |
| `core-confirm-imersao-docs` | false | Imersão wizard — Passo 2 "Concluir esta etapa". |
| `core-create-meeting` | false | Creates a Google Calendar event with a Google Meet link for a row in `core.meetings`, then writes back `meeting_url`, `meeting_code` and `google_calendar_event_id`. |
| `core-debug-fetch-transcript` | false | — |
| `core-delete-meeting` | false | Cancels the Google Calendar event for a row in `core.meetings` and clears the meeting_url / meeting_code / google_calendar_event_id fields. |
| `core-derive-signals` | false | Deriva os sinais §A4-§A7 do CORE_Ref_Calculo.md a partir das entrevistas já extraídas (dono + líderes) e persiste no `core.matriz_decisao`. |
| `core-extract-interview` | false | Reads `core.meetings.transcript`, asks Claude to fill the structured `extraction` JSONB against the roteiro contract, and persists the result. |
| `core-fetch-meeting-artifacts` | false | Pulls the Google Meet recording + transcript for a single CORE meeting and writes the result back to core.meetings. |
| `core-generate-perfil-ideal` | false | Gera o "Perfil Ideal por Área" pra um cycle a partir da entrevista do dono: 1. |
| `core-get-booking` | false | core-get-booking — PUBLIC (verify_jwt=false). |
| `core-get-cs-availability` | false | Retorna slots disponíveis pra booking da entrevista do dono (pool) e pro reagendamento interno (agenda de um host específico). |
| `core-list-cs-calendar-events` | false | Lê eventos do Google Calendar das contas CS whitelisted pra exibir read-only dentro da agenda do CORE. |
| `core-manage-leader` | false | Gerenciamento pós-promoção de líderes definitivos do CORE. |
| `core-move-document` | false | Move um documento da Imersão de uma categoria (slot) para outra. |
| `core-poll-meeting-transcripts` | false | Cron entry-point (every 5 min, configured in 20260521180000_core_meetings_transcript_polling.sql). |
| `core-promote-leader-contact` | false | Stage-2 of the two-stage leader flow. Promotes a stage-1 core.leader_contacts row to a real platform participant by: 1. Bootstrapping an auth.users + shared.profiles row (invite email). 2. Inserting (or reactivating) a core.engagement_participants row. 3.… |
| `core-promote-leader-to-platform` | false | Promove um líder DEFINITIVO ao CORE depois da fase de Imersão. |
| `core-reopen-document` | false | Desfaz a avaliação de um documento da Imersão — aprovação OU reprovação. |
| `core-reschedule-meeting` | false | Move uma reunião do CORE pra novo dia/horário (e opcionalmente troca o consultor). |
| `core-resend-leader-invite` | false | Reenvia (ou envia pela primeira vez, se o disparo original falhou) o link de agendamento da entrevista de um líder. |
| `core-score-document` | false | Consultant document scoring — the HUMAN counterpart to the (unused) AI `core-analyze-document`. |
| `core-score-pilar` | false | Phase 4 of the CORE Diagnostic Pipeline. Reads all interview extractions for a cycle, builds an evidence pack scoped to one pilar, asks the corresponding agent consultant to assign notes 1-5 per subcritério per respondent, persists to core.subcriterio_scores. |
| `core-send-leader-invites` | false | Imersão wizard — Passo 1 "Confirmar líderes e enviar convites". |
| `core-transfer-meeting` | false | Transfere uma reunião do CORE de um host para outro (ex.: entrevista marcada com a Renata passa para a Luiza) SEM mexer em data/horário e — crucialmente — SEM trocar o Meet space: `meeting_url`/`meeting_code` ficam intactos, então a transcrição (que casa por… |


#### MaestroIA — 71 endpoints

Mentoria guiada por IA: trilha de atividades, playbook, planejamento e entregáveis por atividade.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `maestro-activity-atrito-jornada` | false | — |
| `maestro-activity-audit-10d` | false | — |
| `maestro-activity-blueprint-automacao` | false | — |
| `maestro-activity-brand-book` | _ausente no config.toml_ | — |
| `maestro-activity-brand-story` | false | — |
| `maestro-activity-cac-ltv` | false | — |
| `maestro-activity-calendario-conteudo` | false | — |
| `maestro-activity-churn-retencao` | false | — |
| `maestro-activity-cinco-formas` | false | — |
| `maestro-activity-eisenhower` | false | — |
| `maestro-activity-golden-circle` | false | — |
| `maestro-activity-governanca-ia` | false | — |
| `maestro-activity-iceberg-mapping` | false | — |
| `maestro-activity-impacto-branding` | false | — |
| `maestro-activity-jornada-cliente` | _ausente no config.toml_ | — |
| `maestro-activity-mapa-consciencia` | false | — |
| `maestro-activity-mapa-objecoes` | false | — |
| `maestro-activity-maturidade-ia` | false | — |
| `maestro-activity-mission` | false | — |
| `maestro-activity-mkt-canais-midia` | false | — |
| `maestro-activity-mkt-dashboard` | false | — |
| `maestro-activity-mkt-diagnostico-empresario` | _ausente no config.toml_ | — |
| `maestro-activity-mkt-email-nutricao` | false | — |
| `maestro-activity-mkt-ia-anuncios` | false | — |
| `maestro-activity-mkt-isca-digital` | false | — |
| `maestro-activity-mkt-stack-marketing` | false | — |
| `maestro-activity-mkt-swot` | _ausente no config.toml_ | — |
| `maestro-activity-oferta-irresistivel` | false | — |
| `maestro-activity-organograma` | false | — |
| `maestro-activity-perfil-pessoal` | _ausente no config.toml_ | — |
| `maestro-activity-persona` | false | — |
| `maestro-activity-personalidade` | false | — |
| `maestro-activity-playbook-diagnostico` | false | — |
| `maestro-activity-posicionamento` | false | — |
| `maestro-activity-prompt-estruturado` | false | — |
| `maestro-activity-prompt-initial` | false | — |
| `maestro-activity-proxima-contratacao` | false | — |
| `maestro-activity-radar-gargalos` | false | — |
| `maestro-activity-raio-x-pipeline` | false | — |
| `maestro-activity-regua-cadencia` | false | — |
| `maestro-activity-regua-pos-venda` | false | — |
| `maestro-activity-sla-mkt-vendas` | false | — |
| `maestro-activity-time-comercial` | false | — |
| `maestro-activity-tom-de-voz` | false | — |
| `maestro-activity-touchpoints` | false | — |
| `maestro-activity-valores` | false | — |
| `maestro-activity-vendas-icp` | false | — |
| `maestro-activity-vendas-script` | false | — |
| `maestro-activity-vendedor-ideal` | false | — |
| `maestro-activity-vision` | false | — |
| `maestro-activity-zmot` | false | — |
| `maestro-admin-grant` | false | — |
| `maestro-admin-update-user` | false | — |
| `maestro-checkin` | false | — |
| `maestro-enroll` | false | — |
| `maestro-google-reviews-analyze` | false | — |
| `maestro-image-proxy` | false | — |
| `maestro-instagram-analyze` | false | — |
| `maestro-instagram-feedback` | false | — |
| `maestro-linkedin-analyze` | false | — |
| `maestro-linkedin-feedback` | false | — |
| `maestro-planejamento` | false | Planejamento — standalone capstone module surfaced on the Maestro dashboard. |
| `maestro-playbook` | false | Playbook — standalone capstone module surfaced on the Maestro dashboard. |
| `maestro-tiktok-analyze` | false | — |
| `maestro-tiktok-feedback` | false | — |
| `maestro-validate-expectations` | false | AI quality check on the "O que voce espera do Maestro?" textarea do onboarding — mirror of maestro-validate-pain-points, scoped to program expectations. |
| `maestro-validate-link` | false | — |
| `maestro-validate-main-product` | false | Lightweight AI validator for the "Qual é seu principal produto?" field on the Maestro enrollment form and the editar-dados profile form. |
| `maestro-validate-pain-points` | false | AI quality check on the "Principais dores do negócio hoje?" textarea — mirror of maestro-validate-main-product, scoped to business pain points. |
| `maestro-website-analyze` | false | — |
| `maestro-website-feedback` | false | — |


#### Atlas — 15 endpoints

Programa de evento/imersão (Focus): atividades de descoberta, JTBD, blueprint, cartas do futuro.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `atlas-activity-analise-vertical-horizontal` | false | Atlas — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 · Análise Vertical e Horizontal. |
| `atlas-activity-conexao-jtbd-blueprint` | false | Atlas — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. |
| `atlas-activity-jtbd` | false | Atlas — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions (contexto, tarefa funcional, resultado emocional+social) and we ask Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z" sentence and (b) analyze whether the user's… |
| `atlas-activity-matriz-valor` | false | Atlas — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 · Matriz de Valor Percebido. |
| `atlas-activity-prompt-estruturado` | false | Atlas port of maestro-activity-prompt-estruturado. |
| `atlas-activity-prompt-initial` | false | Atlas port of maestro-activity-prompt-initial. |
| `atlas-activity-raio-x-9d` | false | Atlas — Dia 1, Bloco 2, Ferramenta 2 · As 9 dimensões do Raio-X 360°. |
| `atlas-activity-service-blueprint` | false | Atlas — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. |
| `atlas-activity-swot-area-critica` | false | Atlas — Dia 1, Bloco 2, Ferramenta 3 · SWOT aplicada à área crítica do trimestre (a dimensão de menor score no Raio-X 360°). |
| `atlas-claim-event` | false | Existing brllabs users who land on /atlas/acesso/&lt;slug> and click "Já tem uma conta?" sign in with their existing creds and then call this function with the event slug + access_code they typed at the gate. |
| `atlas-deliver-cartas-futuro` | false | Daily cron worker (configured in supabase/migrations/20260527160000_*.sql). |
| `atlas-dia-output` | false | Generates the consolidated per-DAY document from a student's saved Aplique-Agora submissions across every bloco of the day. |
| `atlas-enroll` | false | — |
| `atlas-planejamento` | false | Capstone "Plano de 30 Dias dos 3 Dias Focus". |
| `atlas-save-profile` | false | Escrita do cadastro do usuário Atlas a partir de /atlas/editar-dados. |


#### Salus — 16 endpoints

Vertical de saúde: mesmas mecânicas de atividade/dia/planejamento do Atlas, com conteúdo próprio.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `salus-activity-analise-vertical-horizontal` | false | Salus — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 · Análise Vertical e Horizontal. |
| `salus-activity-conexao-jtbd-blueprint` | false | Salus — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. |
| `salus-activity-jtbd` | false | Salus — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions (contexto, tarefa funcional, resultado emocional+social) and we ask Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z" sentence and (b) analyze whether the user's… |
| `salus-activity-matriz-bcg` | false | Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta · Matriz BCG / Portfólio em 4 Quadrantes. |
| `salus-activity-matriz-valor` | false | Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 · Matriz de Valor Percebido. |
| `salus-activity-prompt-estruturado` | false | Salus port of maestro-activity-prompt-estruturado. |
| `salus-activity-prompt-initial` | false | Salus port of maestro-activity-prompt-initial. |
| `salus-activity-raio-x-9d` | false | Salus — Dia 1, Bloco 2, Ferramenta 2 · As 9 dimensões do Raio-X 360°. |
| `salus-activity-service-blueprint` | false | Salus — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. |
| `salus-activity-swot-area-critica` | false | Salus — Dia 1, Bloco 2, Ferramenta 3 · SWOT aplicada à área crítica do trimestre (a dimensão de menor score no Raio-X 360°). |
| `salus-claim-event` | false | Existing brllabs users who land on /salus/acesso/&lt;slug> and click "Já tem uma conta?" sign in with their existing creds and then call this function with the event slug + access_code they typed at the gate. |
| `salus-deliver-cartas-futuro` | false | Daily cron worker (configured in supabase/migrations/20260527160000_*.sql). |
| `salus-dia-output` | false | Generates the consolidated per-DAY document from a student's saved Aplique-Agora submissions across every bloco of the day. |
| `salus-enroll` | false | — |
| `salus-planejamento` | false | Capstone "Plano de 30 Dias dos 3 Dias Focus". |
| `salus-save-profile` | false | Escrita do cadastro do usuário Pulso a partir de /pulso/editar-dados. |


#### Academia — 8 endpoints

Trilhas de curso e devolutiva de diagnóstico para alunos.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `academia-book-devolutiva` | false | O aluno confirma o horário da devolutiva. |
| `academia-create-meeting` | false | Cria o evento no Google Calendar com link do Meet para uma linha de `academia.meetings` e grava de volta `meeting_url`, `meeting_code` e `google_calendar_event_id`. |
| `academia-delete-meeting` | false | Cancela a reunião: apaga o evento do Google Calendar, limpa o link e marca a linha como `cancelled`. |
| `academia-fetch-meeting-artifacts` | false | Busca a transcrição de uma reunião da Academia no Google Meet e grava em `academia.meetings`. |
| `academia-get-availability` | false | Horários livres para o aluno marcar a devolutiva. |
| `academia-importar-diagnostico` | false | Academia do Gestor — lê um PDF do questionário empresarial e propõe os blocos e perguntas do diagnóstico. |
| `academia-poll-meeting-transcripts` | false | Cron de 5 em 5 minutos. Duas fases: 1. busca a transcrição das devolutivas que já aconteceram; 2. rascunha a ata das que ganharam transcrição e ainda não têm ata. |
| `academia-reschedule-meeting` | false | Move uma reunião da Academia para outro dia/horário. |


#### Match — 1 endpoint

Conexão entre empresas/consultores por critérios de perfil.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `match-notify` | false | — |


#### Checkout — 2 endpoints

Oferta, cotação, pedido e fulfillment de compra (Pagar.me).

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `checkout-offer` | false | Contexto público da página de checkout: dado o slug que a LP externa linkou, devolve tudo que a página precisa PINTAR — textos, imagem, dados do evento, meios de pagamento habilitados e a tabela de parcelas. |
| `checkout-quote` | false | Cotação do checkout: dado o que o comprador escolheu (quantidade, meio, parcelas, cupom), devolve quanto isso custa. |


#### ClickSign — 2 endpoints

Contrato assinado → extração de dados → onboarding.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `clicksign-extract-contract` | false | Fase 3 da automação ClickSign: transforma o PDF assinado (bucket contratos-clicksign, gravado pela fase 2) em dados estruturados em `automations.clicksign_contract_data`. |
| `clicksign-webhook` | false | Receives ClickSign document events and persists every verified delivery to `automations.clicksign_events` via the `public.ingest_clicksign_event` RPC (the `automations` schema is deliberately NOT exposed on PostgREST). |


#### Onboarding — 3 endpoints

Formulário público pós-contrato que cria conta e empresa.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `onboarding-form-context` | false | Fase 4 ClickSign: valida o magic link do formulário de onboarding e devolve o contexto para a página pública /onboarding/&lt;token>. |
| `onboarding-form-submit` | _ausente no config.toml_ | Fase 4 ClickSign: recebe as respostas do formulário público de onboarding. |
| `onboarding-track` | false | Pixel de rastreio do e-mail de onboarding (fase 4): o e-mail com o magic link embute &lt;img src=".../onboarding-track?l=&lt;link_id>">; quando o cliente abre o e-mail, o client de e-mail busca a imagem e este endpoint enfileira a notificação `email_visualizado`… |


#### Turing — 4 endpoints

Assistente/voz (TTS) e ferramentas de conversa.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `turing-ai-reply` | false | — |
| `turing-assign-participants` | false | — |
| `turing-event-lifecycle` | false | — |
| `turing-tts-elevenlabs` | false | — |


#### GS Engage — 2 endpoints

Integração com a plataforma de engajamento GS.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `gsengage-sync` | false | Periodic job (pg_cron) that bridges Clint → GS Engage (AI SDR): |
| `gsengage-webhook` | false | Receives GS Engage (AI SDR) events and mirrors them onto the Clint card in the IA GROWTH pipeline, so the comercial team tracks AI progress on the board they already use. |


#### Clint — 2 endpoints

CRM: webhooks de lead e mini-quiz.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `clint-mini-quiz-webhook` | false | clint-mini-quiz-webhook — avisa o CRM (Clint) a cada Mapa de Aceleração de Receita (mini quiz) concluído. |
| `clint-poll` | false | Periodic job (triggered by pg_cron) that polls Clint's API for new deals since the last seen cursor and forwards each one to the comercial WhatsApp group via uazapi. |


#### Vanguard — 2 endpoints

Produto original: diagnóstico, planejamento e acompanhamento.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `vanguard-impersonate` | false | — |
| `vanguard-poll-meeting-transcripts` | false | Cron entry-point (every 5 min, configured in 20260531010000_vanguard_transcript_polling.sql). |


### 5.2 Referência detalhada


#### `academia-book-devolutiva`

**Arquivo:** `supabase/functions/academia-book-devolutiva/index.ts` · 224 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-book-devolutiva`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> O aluno confirma o horário da devolutiva.
> 
> Tudo que a tela checou é checado de novo aqui, porque o cliente é parte
> hostil: diagnóstico concluído, os 3 dias da RN01, e o horário realmente livre
> no instante da confirmação — a lista que o aluno viu é uma foto, e entre ver e
> clicar cabe outro aluno.

**Entrada** (interface Payload):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `session_date` | string | não |  |
| `start_time` | string | não |  |
| `end_time` | string | não |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `matriculas`, `meetings`, `profiles` |
| Schemas | `academia`, `public`, `shared` |
| RPCs | `data_minima_devolutiva` |
| Módulos `_shared` | `academia-pool`, `cors` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `host_name`, `link_pendente`, `meeting_id` |
| Status HTTP | `400`, `401`, `403`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/hooks/academia/useAcademiaReunioes.ts` |


#### `academia-create-meeting`

**Arquivo:** `supabase/functions/academia-create-meeting/index.ts` · 245 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-create-meeting`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Cria o evento no Google Calendar com link do Meet para uma linha de
> `academia.meetings` e grava de volta `meeting_url`, `meeting_code` e
> `google_calendar_event_id`.
> 
> Adaptação de `core-create-meeting`, mais curta porque a Academia não tem
> ciclo, engagement, pilar nem contato de líder: os participantes são o
> professor e o aluno, e ponto.
> 
> Dois detalhes herdados que NÃO são preferência de estilo:
> 
>   - Quem cria o evento é a conta de serviço do Workspace, não o professor. O
>     host real do Meet é ela; o professor entra como convidado.
>   - O space do Meet é PRÉ-CRIADO com transcrição ligada e depois anexado ao
>     evento. Um Meet nascido do `createRequest` do Calendar vem com transcrição
>     desligada e nunca produziria transcrição para buscarmos depois.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `meeting_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `meetings`, `profiles` |
| Schemas | `academia`, `public`, `shared` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `error_detail`, `google_calendar_event_id`, `google_status`, `meeting_code`, `meeting_url` |
| Status HTTP | `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/academia/useAcademiaAgenda.ts` |


#### `academia-delete-meeting`

**Arquivo:** `supabase/functions/academia-delete-meeting/index.ts` · 118 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-delete-meeting`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Cancela a reunião: apaga o evento do Google Calendar, limpa o link e marca a
> linha como `cancelled`. A linha NÃO é apagada — o histórico do dia continua
> na agenda, riscado, porque reunião que some sem rastro é pior do que reunião
> cancelada à vista.
> 
> Adaptação de `core-delete-meeting`, com UMA diferença deliberada: aqui o
> cancelamento é STAFF-ONLY. A do CORE aceita qualquer usuário autenticado —
> ela só confere que o token é válido, sem olhar papel. Na Academia o aluno não
> tem caminho para cancelar (nem tela, nem botão), então abrir a função para
> qualquer autenticado seria dar por HTTP o que a interface não dá, num produto
> onde cancelar apaga o evento da agenda do professor.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `meeting_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `academia` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `success` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/academia/useAcademiaAgenda.ts` |


#### `academia-fetch-meeting-artifacts`

**Arquivo:** `supabase/functions/academia-fetch-meeting-artifacts/index.ts` · 247 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-fetch-meeting-artifacts`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Busca a transcrição de uma reunião da Academia no Google Meet e grava em
> `academia.meetings`.
> 
> Adaptação de `core-fetch-meeting-artifacts`, bem mais curta porque a Academia
> não tem entrevista de líder, quinzenal nem extração de roteiro — só a
> devolutiva. O que foi mantido inteiro são as três coisas que aquele arquivo
> aprendeu na marca:
> 
>   1. Uma reunião pode ter VÁRIOS conference records (alguém cai e volta).
>      `selectRelevantConferenceRecords` junta os pedaços em vez de pegar só o
>      último — pegar o último perde a maior parte da conversa.
>   2. Um transcript pode vir `FILE_GENERATED` com ZERO falas (visto em
>      produção). Marcar como pronto uma transcrição vazia manda o gerador de
>      ata para um loop de erro; aqui isso conta como "não disponível".
>   3. Sem transcrição nativa, ainda há o Doc de anotações do Gemini anexado ao
>      evento — reunião que aconteceu de verdade continua recuperável.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `meeting_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `academia` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger` |
| APIs externas | `meet.googleapis.com`, `www.googleapis.com` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `academia-get-availability`

**Arquivo:** `supabase/functions/academia-get-availability/index.ts` · 135 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-get-availability`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Horários livres para o aluno marcar a devolutiva.
> 
> Duas regras que o servidor impõe, e não confia ao browser:
> 
>   1. Só quem CONCLUIU o diagnóstico pode marcar. A tela também checa, mas a
>      tela é do cliente.
>   2. RN01 — a devolutiva é pelo menos 3 dias depois do diagnóstico. A data
>      mínima vem de `academia.data_minima_devolutiva()`, calculada sobre o
>      `completed_at` gravado no banco; quem mexer no relógio da própria
>      máquina não ganha horário mais cedo.
> 
> E os horários oferecidos são os do especialista DA DOR do aluno: a área em que
> ele foi pior no diagnóstico escolhe o professor, e só depois o rodízio reparte
> a carga entre quem cobre aquela área.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `matriculas` |
| Schemas | `academia` |
| RPCs | `data_minima_devolutiva` |
| Módulos `_shared` | `academia-pool`, `cors` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `area`, `data_minima`, `error`, `motivo`, `slots` |
| Status HTTP | `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/hooks/academia/useAcademiaReunioes.ts` |


#### `academia-importar-diagnostico`

**Arquivo:** `supabase/functions/academia-importar-diagnostico/index.ts` · 350 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-importar-diagnostico`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Academia do Gestor — lê um PDF do questionário empresarial e propõe os blocos
> e perguntas do diagnóstico.
> 
> O arquivo NUNCA passa pelo body desta function: o browser sobe direto para o
> Storage, grava o path em academia.diagnostico_importacoes e chama aqui só com
> o `import_id`. Se a invocação falhar por rede, o job fica 'pendente' e o
> painel oferece "Tentar de novo" sem re-upload.
> 
> Responde 202 na hora e faz a extração em EdgeRuntime.waitUntil: 80 perguntas
> levam minutos, e segurar a conexão do browser faz o Deno matar o worker — o
> que chega no navegador como "CORS error" fantasma.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `import_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `diagnostico_importacoes` |
| Schemas | `academia` |
| RPCs | `is_admin` |
| Módulos `_shared` | `anthropic-tool`, `cors`, `file-helpers`, `sentry` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `import` |
| Status HTTP | `202`, `400`, `401`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/academia/useImportacaoDiagnostico.ts` |


#### `academia-poll-meeting-transcripts`

**Arquivo:** `supabase/functions/academia-poll-meeting-transcripts/index.ts` · 126 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-poll-meeting-transcripts`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Cron de 5 em 5 minutos. Duas fases:
>   1. busca a transcrição das devolutivas que já aconteceram;
>   2. rascunha a ata das que ganharam transcrição e ainda não têm ata.
> 
> SOBRE AUTENTICAÇÃO — leia antes de depurar um 401.
> 
> O cron manda um segredo dedicado (`academia_poll_cron_secret` no vault), e
> NÃO o `service_role_key`. Neste projeto o valor guardado no vault com esse
> nome não bate com o env das edge functions, e o sintoma é um 401 silencioso
> que faz o job "rodar" para sempre sem efeito nenhum. O CORE já pagou esse
> custo (`core-poll-meeting-transcripts/index.ts:39-48`).

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `academia` |
| Módulos `_shared` | `cors`, `logger` |
| Env vars | `ACADEMIA_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `atas`, `buscadas`, `candidatas`, `error`, `meeting_id` |
| Status HTTP | `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `academia-reschedule-meeting`

**Arquivo:** `supabase/functions/academia-reschedule-meeting/index.ts` · 212 linhas · **Produto:** Academia

**URL:** `POST /functions/v1/academia-reschedule-meeting`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Move uma reunião da Academia para outro dia/horário. Staff-only, como no CORE
> — e pela mesma razão registrada lá: cliente remarcando trocava o link do Meet
> e derramava a transcrição na sala errada.
> 
> ESTRATÉGIA: cria o evento novo ANTES de apagar o velho. Se a ordem fosse a
> inversa, uma falha no meio deixaria a reunião sem evento nenhum na agenda de
> ninguém — o pior dos estados, porque não avisa.
> 
> O link do Meet MUDA. Isso é herdado de `academia-create-meeting`: o space é
> pré-criado com transcrição ligada, e reaproveitar o antigo exigiria anexar o
> mesmo `conferenceId` ao evento novo. O CORE faz isso só na TRANSFERÊNCIA (que
> não mexe no horário); ao remarcar, ele também gera link novo.
> 
> O horário novo é livre — não precisa estar na grade oferecida ao aluno. Quem
> remarca é a equipe, e a grade existe para o aluno escolher, não para limitar
> a equipe. O que NÃO é livre é atropelar outro compromisso: isso a checagem de
> choque impede, somando os três produtos.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `end_time` | — | — |  |
| `meeting_id` | — | — |  |
| `session_date` | — | — |  |
| `start_time` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `academia`, `shared` |
| RPCs | `horario_ocupado_da_pessoa`, `is_internal_staff` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `meeting_id`, `success` |
| Status HTTP | `400`, `401`, `403`, `404`, `409`, `500`, `502`, `503` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/academia/useAcademiaAgenda.ts` |


#### `assign-consultant`

**Arquivo:** `supabase/functions/assign-consultant/index.ts` · 726 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/assign-consultant`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cancel_session_id` | — | — |  |
| `end_time` | — | — |  |
| `kr_number` | — | — |  |
| `lock_reschedule` | — | — |  |
| `session_date` | — | — |  |
| `start_time` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `consultant_blocked_times`, `consulting_sessions`, `cs_cronograma_event_attendees`, `cs_cronograma_events`, `meetings`, `profiles`, `user_roles_v2` |
| Schemas | `core`, `shared`, `vanguard` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `company_id`, `consultant`, `consulting_session_id`, `error`, `session`, `session_id` |
| Status HTTP | `200`, `400`, `401`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/agenda/ScheduleMeetingDialog.tsx`, `src/pages/AgendarDevolutiva.tsx`, `src/pages/AgendarReuniao.tsx`, `src/pages/consultor/ConsultorReagendar.tsx` |


#### `atlas-activity-analise-vertical-horizontal`

**Arquivo:** `supabase/functions/atlas-activity-analise-vertical-horizontal/index.ts` · 273 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-analise-vertical-horizontal`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 ·
> Análise Vertical e Horizontal.
> 
> User fills (factual numbers only they can know — never invented by the AI):
>   - cmv_csv_atual / cmv_csv_benchmark: CMV/CSV % vs benchmark do setor
>   - despesas_op_atual / despesas_op_ideal: despesas operacionais % vs ideal
>   - custo_cresce_mais_rapido: 'Sim' | 'Não' (leitura horizontal 3 meses)
>   - linha_despesa_subiu: a linha de despesa que mais subiu (texto livre)
> 
> Server fetches the business_profiles context, asks Anthropic to write a
> consolidated "leitura" (diagnóstico vertical+horizontal) + principal alerta
> + 1 ação concreta de 90 dias + severidade, and persists everything to
> atlas.activity_submissions. The AI never fills the factual fields — it
> interprets the numbers the student provided.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `atlas-activity-conexao-jtbd-blueprint`

**Arquivo:** `supabase/functions/atlas-activity-conexao-jtbd-blueprint/index.ts` · 280 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-conexao-jtbd-blueprint`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. The user
> identifies where they ENTREGAM and FALHAM em entregar o JTBD; this edge
> function reads the user's prior d1-b4-jtbd and d1-b4-service-blueprint
> submissions and composes ONE concrete 30-day action that closes the
> biggest gap, anchored in the JTBD frase and the mapped pontos de falha.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `atlas-activity-jtbd`

**Arquivo:** `supabase/functions/atlas-activity-jtbd/index.ts` · 243 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-jtbd`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions
> (contexto, tarefa funcional, resultado emocional+social) and we ask
> Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z"
> sentence and (b) analyze whether the user's current communication
> (proxied by business_profiles.main_product etc.) reflects that JTBD.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `atlas-activity-matriz-valor`

**Arquivo:** `supabase/functions/atlas-activity-matriz-valor/index.ts` · 257 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-matriz-valor`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 ·
> Matriz de Valor Percebido.
> 
> User fills:
>   - quadrante_atual: PREMIUM | OPORTUNIDADE | ARMADILHA | COMMODITY
>   - por_que: 1 frase justificando o quadrante atual
>   - quadrante_desejado: quadrante alvo em 12 meses
> 
> Server fetches the business_profiles context, asks Anthropic to write
> "1 movimento concreto para sair do atual e ir para o desejado" + a short
> rationale, and persists everything to atlas.activity_submissions.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `por_que` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `atlas-activity-prompt-estruturado`

**Arquivo:** `supabase/functions/atlas-activity-prompt-estruturado/index.ts` · 181 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-prompt-estruturado`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas port of maestro-activity-prompt-estruturado. Swaps userClient schema
> to 'atlas' and drops the product/business scope helper.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/atlas/activities/EssenciaisPromptEstruturadoActivity.tsx` |


#### `atlas-activity-prompt-initial`

**Arquivo:** `supabase/functions/atlas-activity-prompt-initial/index.ts` · 168 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-prompt-initial`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas port of maestro-activity-prompt-initial. The Anthropic prompt is
> product-agnostic — it evaluates the student's prompt-engineering, nothing
> Maestro-specific. We swap the userClient schema to 'atlas' and drop the
> product/business scope helper (Atlas has no scoping).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `prompt` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/atlas/activities/EssenciaisPromptEstruturadoActivity.tsx`, `src/components/atlas/activities/EssenciaisPromptInicialActivity.tsx` |


#### `atlas-activity-raio-x-9d`

**Arquivo:** `supabase/functions/atlas-activity-raio-x-9d/index.ts` · 288 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-raio-x-9d`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas — Dia 1, Bloco 2, Ferramenta 2 · As 9 dimensões do Raio-X 360°.
> User submits 9 scores (1-5 each) covering 5 dimensões da Empresa (Marketing,
> Vendas, Pessoas, Finanças, Processos) + 4 do Empresário (Negócio, Saúde,
> Família, Propósito). Server computes total + tier, asks Anthropic for a
> narrative + 3-4 priority actions, and persists everything to
> atlas.activity_submissions.
> 
> Mirrors maestro-activity-audit-10d but with 9 dimensions, the Atlas schema,
> and the Atlas business_profiles columns (atlas_expectations etc.).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `scores` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/atlas/activities/RaioX9DActivity.tsx` |


#### `atlas-activity-service-blueprint`

**Arquivo:** `supabase/functions/atlas-activity-service-blueprint/index.ts` · 205 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-service-blueprint`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. The user
> describes the chosen journey + 3 layers (ações do cliente, frontstage,
> backstage). The edge function asks Anthropic to extract exactly 3 pontos
> de falha priorizados and one 30-day fix per pain point.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `atlas-activity-swot-area-critica`

**Arquivo:** `supabase/functions/atlas-activity-swot-area-critica/index.ts` · 357 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-activity-swot-area-critica`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Atlas — Dia 1, Bloco 2, Ferramenta 3 · SWOT aplicada à área crítica do
> trimestre (a dimensão de menor score no Raio-X 360°). The user submits a
> short description of the área crítica + 3-5 items per SWOT quadrante. The
> edge function critiques each item, generates 5 SMART action priorities for
> the critical area, and a short narrative. Mirrors maestro-activity-mkt-swot
> but is domain-agnostic (not marketing-specific) and enforces the 3-5 rule.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/atlas/activities/SwotAreaCriticaActivity.tsx` |


#### `atlas-claim-event`

**Arquivo:** `supabase/functions/atlas-claim-event/index.ts` · 149 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-claim-event`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Existing brllabs users who land on /atlas/acesso/<slug> and click "Já tem
> uma conta?" sign in with their existing creds and then call this function
> with the event slug + access_code they typed at the gate. The access_code
> is the proof-of-invite (they were physically at the event); this function
> validates it server-side and then grants Atlas access:
> 
>   • shared.product_access (atlas, granted_at=now, revoked_at=NULL)
>   • atlas.user_roles (student) — never demotes an existing admin
>   • atlas.event_enrollments (user_id, event_id)
> 
> The frontend then navigates the user to /atlas/editar-dados — the standard
> cadastro page — so they can fill in/edit their business profile.
> 
> Auth: the caller's JWT identifies the user. The function does NOT trust
> any user_id passed in the body. The shared.product_access + atlas tables
> are written with the service role to bypass RLS.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `enrollment_events`, `event_enrollments`, `user_roles_v2` |
| Schemas | `atlas`, `shared` |
| Módulos `_shared` | `cors`, `entitlements` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `event`, `user_id` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/atlas/AtlasEnrollment.tsx` |


#### `atlas-deliver-cartas-futuro`

**Arquivo:** `supabase/functions/atlas-deliver-cartas-futuro/index.ts` · 217 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-deliver-cartas-futuro`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Daily cron worker (configured in supabase/migrations/20260527160000_*.sql).
> Scans atlas.scheduled_cartas for pending rows whose send_at has passed and
> delivers each via Resend, with the student's hand-drawn signature inlined
> as an attachment (referenced by `cid:` so Gmail/Outlook don't strip it).
> 
> Authorization: pg_cron passes the shared ATLAS_DELIVER_CARTAS_CRON_SECRET
> stored in vault.decrypted_secrets (`atlas_deliver_cartas_cron_secret`).
> The service-role key is also accepted for manual/staff invocation.
> 
> No client-facing path. verify_jwt=false in config.toml.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `scheduled_cartas` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.resend.com` |
| Env vars | `ATLAS_DELIVER_CARTAS_CRON_SECRET`, `ATLAS_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `detail`, `error`, `failed`, `sent`, `swept` |
| Status HTTP | `200`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `atlas-dia-output`

**Arquivo:** `supabase/functions/atlas-dia-output/index.ts` · 2215 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-dia-output`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Generates the consolidated per-DAY document from a student's saved
> Aplique-Agora submissions across every bloco of the day. One call = one day
> = one Anthropic invocation. Replaces the older atlas-bloco-output edge
> function (which produced 13 separate per-block docs).
> 
> Contract:
>   - Requires Authorization: Bearer <jwt>.
>   - Body: { day: number }.
>   - Requires ALL aplique submissions for the day to be present;
>     otherwise returns 400 { error: 'incomplete', missing: [...] }.
>   - On success, persists ONE row to atlas.activity_submissions with
>     activity_key='atlas-dia-output', day=<dayNum>, bloco_id=0,
>     and returns { pdf_ready: true, output, submission_id }.
> 
> The aplique_agora submissions are read-only here, they are never mutated.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_definitions`, `activity_submissions` |
| Schemas | `atlas` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001`, `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `detail`, `error`, `max_tokens`, `message`, `messages`, `missing`, `model`, `output`, `pdf_ready`, `submission_id`, `system`, `tool_choice`, `tools` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/atlas/dia-output/DayOutputPanel.tsx` |
| Citada no front (wrapper/helper) | `src/lib/atlas/dia-output-sources.ts` |


#### `atlas-enroll`

**Arquivo:** `supabase/functions/atlas-enroll/index.ts` · 370 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-enroll`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `companies`, `enrollment_events`, `event_enrollments`, `profiles`, `user_roles_v2` |
| Schemas | `atlas`, `shared` |
| Módulos `_shared` | `bootstrap-account`, `br-phone`, `cors`, `entitlements`, `password`, `revenue-brackets` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `created`, `email`, `error`, `event`, `link_type`, `token_hash`, `user_id`, `valid` |
| Status HTTP | `400`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/atlas/AtlasEnrollment.tsx` |


#### `atlas-planejamento`

**Arquivo:** `supabase/functions/atlas-planejamento/index.ts` · 909 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-planejamento`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Capstone "Plano de 30 Dias dos 3 Dias Focus". Mirrors the maestro-
> planejamento structure (3 parallel Claude tool calls merged into one
> consolidated output), but reads from BOTH schemas:
>   - D1 + D3 keys from atlas.activity_submissions
>   - D2 keys from maestro.activity_submissions
> and persists a sentinel row in atlas.activity_submissions with
> activity_key='atlas-planejamento', day=0, bloco_id=0.
> 
> Contract:
>   - Requires Authorization: Bearer <jwt>.
>   - Body: {} (Atlas has no product/business scope).
>   - All 33 source submissions must exist (D1=11, D2=13, D3=9); otherwise
>     returns 400 { error: 'incomplete', missing }.
>   - Returns { submission: <row> } on success (matches useAtlasActivitySubmission).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_definitions`, `activity_submissions` |
| Schemas | `atlas`, `maestro` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `details`, `error`, `max_tokens`, `message`, `messages`, `missing`, `model`, `submission`, `system`, `tool_choice`, `tools` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/atlas/planejamento/AtlasPlanejamentoPanel.tsx`, `src/lib/atlas/planejamento-sources.ts` |


#### `atlas-save-profile`

**Arquivo:** `supabase/functions/atlas-save-profile/index.ts` · 253 linhas · **Produto:** Atlas

**URL:** `POST /functions/v1/atlas-save-profile`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Escrita do cadastro do usuário Atlas a partir de /atlas/editar-dados.
> 
> Fase 2c: o destino é shared.profiles (pessoa) + shared.companies (empresa) +
> a atividade sintética 'onboarding-atlas' (dores/expectativas, que são dado DO
> PRODUTO — BRL-295 tirou main_pain_points de shared.companies de propósito).
> atlas.business_profiles não é mais escrita.
> 
> Por que uma edge function em vez de escrever direto do front: criar empresa
> em shared.companies é privilégio de staff na RLS ("Staff can manage
> companies"), e o usuário do Atlas precisa poder criar a dele no primeiro
> preenchimento. UPDATE ele até poderia fazer (user_owns_company), mas manter
> leitura e escrita com o mesmo mapeamento num lugar só evita divergência com
> atlas-enroll.
> 
> Contrato:
>   - Requer Authorization: Bearer <jwt>. Escreve SEMPRE para o dono do token
>     (nunca aceita user_id do body).
>   - Body: mesmos campos do formulário de enrollment.
>   - Retorna { ok: true, company_id }.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `companies`, `profiles`, `users_companies` |
| Schemas | `atlas`, `shared` |
| Módulos `_shared` | `br-phone`, `cors`, `entitlements`, `revenue-brackets` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `company_id`, `error`, `ok` |
| Status HTTP | `400`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/atlas/EditarDadosPage.tsx` |


#### `capture-lead`

**Arquivo:** `supabase/functions/capture-lead/index.ts` · 101 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/capture-lead`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cargo` | — | — |  |
| `email` | — | — |  |
| `full_name` | — | — |  |
| `product_slug` | — | — |  |
| `telefone` | — | — |  |
| `utm_campaign` | — | — |  |
| `utm_content` | — | — |  |
| `utm_medium` | — | — |  |
| `utm_source` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `leads` |
| Schemas | `leads` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `id`, `success` |
| Status HTTP | `200`, `400`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `chat-triage-agent`

**Arquivo:** `supabase/functions/chat-triage-agent/index.ts` · 280 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/chat-triage-agent`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `company_id` | — | — |  |
| `message_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `chat_ai_suggestions`, `chat_messages`, `chat_participants`, `company_team_members`, `profiles`, `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `already_has_consultant`, `consultant_name`, `error`, `existing`, `max_tokens`, `messages`, `model`, `suggestion`, `system` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useChatSuggestionAgent.ts` |


#### `checkout-offer`

**Arquivo:** `supabase/functions/checkout-offer/index.ts` · 103 linhas · **Produto:** Checkout

**URL:** `POST /functions/v1/checkout-offer`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Contexto público da página de checkout: dado o slug que a LP externa linkou,
> devolve tudo que a página precisa PINTAR — textos, imagem, dados do evento,
> meios de pagamento habilitados e a tabela de parcelas.
> 
> Público de propósito: o comprador não tem sessão. Mesmo padrão do
> `core-get-booking`, que serve a página de agendamento por token sem login.
> 
> As parcelas são calculadas AQUI, não no navegador. A vitrine e a cobrança
> saem da mesma função (`checkout-pricing.ts`), então é impossível a tela
> anunciar "12x de R$ 39,69" e a fatura chegar diferente.
> 
> Não sai daqui nada que ajude a forjar uma liberação: sem plan_id, sem
> product. O que a compra concede é decidido no webhook, lendo a oferta de novo.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `checkout_offers` |
| Schemas | `shared` |
| Módulos `_shared` | `checkout-pricing`, `cors`, `logger` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `installment_options`, `offer` |
| Status HTTP | `400`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useCheckout.ts` |


#### `checkout-quote`

**Arquivo:** `supabase/functions/checkout-quote/index.ts` · 88 linhas · **Produto:** Checkout

**URL:** `POST /functions/v1/checkout-quote`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Cotação do checkout: dado o que o comprador escolheu (quantidade, meio,
> parcelas, cupom), devolve quanto isso custa.
> 
> É o que alimenta o "RESUMO DA COMPRA" e o retorno do botão de cupom. Público,
> como o resto do checkout — e sem efeito nenhum: não cria pedido, não reserva
> nada, não incrementa uso de cupom. Só calcula.
> 
> Usa exatamente a mesma função que a criação do pedido (`quoteCheckout`), então
> o que a tela mostra é o que vai ser cobrado.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `coupon_code` | string | — |  |
| `installments` | number | — |  |
| `payment_method` | string | — |  |
| `quantity` | number | — |  |
| `slug` | string | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `checkout-pricing`, `checkout-quote`, `cors`, `logger` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `coupon`, `error`, `installment_options`, `pricing` |
| Status HTTP | `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useCheckout.ts` |


#### `clicksign-extract-contract`

**Arquivo:** `supabase/functions/clicksign-extract-contract/index.ts` · 449 linhas · **Produto:** ClickSign

**URL:** `POST /functions/v1/clicksign-extract-contract` · métodos tratados: `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Fase 3 da automação ClickSign: transforma o PDF assinado (bucket
> contratos-clicksign, gravado pela fase 2) em dados estruturados em
> `automations.clicksign_contract_data`.
> 
> Invocada por pg_cron a cada 5 min (migração 20260813120000). Fluxo:
>   1. lista pendentes via RPC list_pending_contract_extractions
>      (pending/failed com attempts < 5, já com o template_key do último
>      evento do documento);
>   2. baixa o PDF do bucket (service role);
>   3. extrai o texto (unpdf/pdfjs) e roda a extração regex ancorada por
>      produto + validações determinísticas (extract.ts);
>   4. GATE: o representante extraído precisa bater com um assinante que TEM
>      evento `sign` (signature-match.ts) — sem match a linha vira `failed`
>      retryável e o e-mail de onboarding não sai;
>   5. grava via RPC record_contract_extraction com status
>      extracted | needs_review | failed.
> 
> No fim de cada run também processa as filas de e-mail: pending_send (magic
> link do form, fase 4) e onboarding_notifications (avisos internos de ação do
> cliente para o time — visualizou o e-mail / preencheu o form / 1º login).
> 
> SEGURANÇA — FAIL-CLOSED, padrão gsengage-sync: exige o bearer
> CLICKSIGN_EXTRACT_CRON_SECRET (mesmo valor no vault `clicksign_extract_
> cron_secret`, usado pelo job do cron). Sem o secret no env a função recusa
> rodar; até ambos serem setados o cron 401a como no-op inofensivo.
> Logs SEM PII: document_key, status e flags booleanas — nunca os valores
> extraídos (razão social, CPF, valores ficam só no banco).
> 
> Precisa de `[functions.clicksign-extract-contract] verify_jwt = false` no
> config.toml — o gateway não valida o bearer do pg_cron; a função valida.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `create_onboarding_form_link`, `list_pending_contract_extractions`, `list_pending_onboarding_notifications`, `list_pending_onboarding_sends`, `mark_onboarding_link_sent`, `mark_onboarding_notification_result`, `record_contract_extraction`, `record_onboarding_send_failure` |
| Módulos `_shared` | `cors`, `logger`, `onboarding-email`, `onboarding-staff-notification` |
| APIs externas | `brllabs.com.br` |
| Env vars | `CLICKSIGN_EXTRACT_CRON_SECRET`, `PUBLIC_APP_URL`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | — |


#### `clicksign-webhook`

**Arquivo:** `supabase/functions/clicksign-webhook/index.ts` · 376 linhas · **Produto:** ClickSign

**URL:** `POST /functions/v1/clicksign-webhook` · métodos tratados: `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Receives ClickSign document events and persists every verified delivery to
> `automations.clicksign_events` via the `public.ingest_clicksign_event` RPC
> (the `automations` schema is deliberately NOT exposed on PostgREST).
> 
> PHASE 2 — PDF capture, gated on the CONTRATANTE's own signature. The
> payload's download URLs are SHORT-LIVED links; the function downloads
> immediately and stores the PDF in the private `contratos-clicksign` bucket
> (path `<document_key>.pdf`), recording it in
> automations.clicksign_signed_contracts via record_clicksign_signed_contract.
> Two triggers:
>   * `sign` events — extraction does NOT wait for the document to close.
>     The delivery's PDF (signed_file_url when present, else
>     original_file_url — same contract text) is fetched IN MEMORY, the
>     representative is read from the text (extract.ts) and matched against
>     THIS event's signer (signature-match.ts). Only the contratante's own
>     signature stores the PDF and seeds the 5-min extraction cron; a
>     witness/BRL signature stores nothing. If the representative can't be
>     identified in the text (unknown product, broken PDF), the file is
>     stored anyway so the cron surfaces a visible needs_review/failed row
>     instead of a silent black hole.
>   * close events (auto_close/close/document_closed) — overwrite with the
>     FINAL fully-signed PDF (signature log included), only for documents
>     already downloaded (= contratante signed; clicksign_contract_downloaded
>     RPC). A deadline-expired close with no contratante signature stores
>     nothing. A close event may arrive without the URL (ClickSign still
>     processing) — acked normally; the later document_closed carries it.
> A failed download/upload returns 500 so ClickSign redelivers and the
> download is retried with a fresh link. Phase 3's gate remains the final
> authority for the onboarding email.
> 
> Events of interest for the business flow (contract signed by ALL parties):
>   * `auto_close`       — fired right after the LAST signature closes the doc
>   * `close`            — doc closed manually by an operator
>   * `document_closed`  — doc finalized and the signed PDF is ready for download
>   * `deadline`         — deadline reached (doc may close with PARTIAL signatures
>                          if the minimum was met — NOT the same as fully signed)
> 
> SECURITY — FAIL-CLOSED. ClickSign signs each delivery with HMAC-SHA256 over
> the RAW request body using the webhook's secret, sent as:
>   Content-Hmac: sha256=<hex digest>
> A delivery is rejected with 401 when CLICKSIGN_WEBHOOK_SECRET is unset,
> when the header is missing, or when the digest doesn't match. Payloads are
> never dumped to logs — signer PII (name, email, CPF) lives only in the DB
> row; logs carry non-PII fields (event name, document key, status, counts).
> 
> Needs `[functions.clicksign-webhook] verify_jwt = false` in config.toml —
> ClickSign sends no Supabase JWT; without the entry the gateway rejects the
> request before it ever reaches this code.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `clicksign_contract_downloaded`, `ingest_clicksign_event`, `record_clicksign_signed_contract` |
| Módulos `_shared` | `cors`, `logger` |
| Env vars | `CLICKSIGN_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | — |


#### `clint-mini-quiz-webhook`

**Arquivo:** `supabase/functions/clint-mini-quiz-webhook/index.ts` · 115 linhas · **Produto:** Clint

**URL:** `POST /functions/v1/clint-mini-quiz-webhook` · métodos tratados: `POST`

**Auth:** gateway não valida (`verify_jwt = false`)

**Para que serve:**

> clint-mini-quiz-webhook — avisa o CRM (Clint) a cada Mapa de Aceleração de
> Receita (mini quiz) concluído.
> 
> Função PRÓPRIA, à parte da `submit-mini-quiz`: aquela grava o lead e o
> resultado no banco; esta só repassa os dados do lead ao webhook de
> integração do Clint ("MINIQUIZVANGUARD"). Falhar aqui não desfaz nem atrasa
> a gravação — a tela chama as duas de forma independente.
> 
> O CORPO segue o "Mapeamento de campos" configurado no Clint:
>   tamanho_do_seu_time    → n_colaboradores     (Número de funcionários)
>   Faturamento_da_empresa → 1 Faturamento Mensal (Faturamento médio mensal)
>   área_de_atuação        → Area de atuação     (Segmento de atuação)
>   first_name             → Nome
>   phone_number           → Telefone            (E.164, +55DDDNUMERO)
> e `email`, que o Clint lista para mapear se ainda não estiver no mapeamento.
> `papel_na_empresa` (Cargo) fica de fora por decisão do usuário: o quiz não
> pergunta o cargo de quem responde.
> 
> A URL vem de CLINT_MINI_QUIZ_WEBHOOK_URL quando o secret existe; sem ele,
> vale a do webhook configurado no Clint.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `email` | — | — |  |
| `faturamento_medio` | — | — |  |
| `nome` | — | — |  |
| `numero_funcionarios` | — | — |  |
| `segmento` | — | — |  |
| `telefone` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `br-phone`, `cors`, `logger`, `sentry` |
| APIs externas | `functions-api.clint.digital` |
| Env vars | `CLINT_MINI_QUIZ_WEBHOOK_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/hooks/useMiniQuiz.ts` |


#### `clint-poll`

**Arquivo:** `supabase/functions/clint-poll/index.ts` · 818 linhas · **Produto:** Clint

**URL:** `POST /functions/v1/clint-poll`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Periodic job (triggered by pg_cron) that polls Clint's API for new deals
> since the last seen cursor and forwards each one to the comercial WhatsApp
> group via uazapi.
> 
> Clint API: https://api.clint.digital/v1
>   GET /v1/deals?created_at_start=<cursor>&limit=200&page=N
>   Auth header: api-token: <CLINT_API_KEY>
> 
> Every distinct deal is forwarded — no status filter, no phone-based dedup.
> The clint_forwarded_deals.deal_id primary key is the only idempotency gate,
> so the same deal is never sent twice but every new lead reaches the group.
> 
> Cursor: clint_sync_state.last_seen_created_at + seen_lead_ids array.
> We advance to the max created_at observed and keep the IDs of deals at
> that exact timestamp so equal-timestamp collisions don't double-fire.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `clint_forwarded_deals`, `clint_sync_state`, `whatsapp_instances` |
| RPCs | `clint_poll_acquire` |
| Módulos `_shared` | `cors`, `logger`, `uazapi` |
| APIs externas | `api.clint.digital` |
| Env vars | `CLINT_API_KEY`, `CLINT_POLL_CRON_SECRET`, `CLINT_TARGET_GROUP_JID`, `CLINT_WHATSAPP_INSTANCE_NAME`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | — |


#### `confirm-email-change`

**Arquivo:** `supabase/functions/confirm-email-change/index.ts` · 115 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/confirm-email-change`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> BRL-202: consome o token enviado ao email ATUAL (request-email-change) e
> aplica a troca de email via admin API (email_confirm: true — o novo endereço
> não recebe link; a autorização é do dono da caixa antiga).
> 
> verify_jwt = false: o link chega por email e pode ser aberto deslogado — o
> próprio token de uso único é a credencial.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `token` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `email_change_requests`, `profiles` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/pages/ConfirmarEmail.tsx` |


#### `core-add-leader-contact`

**Arquivo:** `supabase/functions/core-add-leader-contact/index.ts` · 169 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-add-leader-contact`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Stage-1 of the two-stage leader flow. Captures a lightweight contact
> (name + email + phone + optional cargo) without creating any auth.users
> row — this is just an interview-only contact.
> 
> The Imersão wizard now defers email delivery: this endpoint ONLY inserts
> the `leader_contacts` row with `invited_at = NULL`. The owner adds every
> leader, sees them in a flat list, and clicks "Confirmar líderes e enviar
> convites" which calls `core-send-leader-invites` to mint booking tokens
> and dispatch emails in one batch.
> 
> Stage-2 (creating a real platform account) happens later via
> core-promote-leader-contact, when staff decides this leader deserves
> platform access.
> 
> Authorization: caller must be `is_internal_staff()` OR the engagement's
> owner.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cargo` | — | — |  |
| `email` | — | — |  |
| `engagement_id` | — | — |  |
| `full_name` | — | — |  |
| `phone` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `cycles`, `engagements`, `leader_contacts` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/core/useLeaderContacts.ts` |


#### `core-analyze-document`

**Arquivo:** `supabase/functions/core-analyze-document/index.ts` · 502 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-analyze-document`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Phase 7 of the CORE diagnostic pipeline. Takes ONE document uploaded
> by the dono, asks the corresponding consultant agent (operacao /
> pessoas / gestao / receita / financeiro) to read it via Anthropic
> tool calling, and writes per-subcritério notas to
> `core.subcriterio_scores` with `respondent_kind='document'`.
> 
> Per `docs/core/calculo.md` §B4-B5, these document notas OUTRANK the
> narrative scores (dono + leader) at aggregation time — see
> `aggregateSubcriterio` in `_shared/core-matriz.ts`.
> 
> Body: { document_id: string }
> Auth: env service_role OR core_poll_cron_secret OR um user JWT válido
>       (staff que clicou em "Aprovar para análise" / "Re-analisar" no
>       Documentos da Imersão).
> 
> Flow:
>   1. Load document row → derive pilar from slot.
>   2. Flip analysis_status='analyzing'.
>   3. Download file from `core-documents` bucket.
>   4. Build Anthropic content block based on mime:
>        - PDF → document block (base64)
>        - image → image block (base64)
>        - xlsx/xls → SheetJS → plain-text representation
>   5. Call Sonnet 4.6 with buildScorePilarSchema(slot.pilar) as tool.
>   6. Persist subcriterio_scores rows with respondent_kind='document'.
>   7. Mirror findings into onboarding_documents.analysis_findings.
>   8. Chain core-compute-matriz so matriz updates.
> 
> Failures: analysis_status='failed' + Sentry capture. No retry loop —
> consultor re-approves to retry.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `document_id` | — | — |  |
| `reader` | — | — |  |
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `cycles`, `onboarding_documents`, `subcriterio_scores` |
| Schemas | `core` |
| Módulos `_shared` | `core-consultores/index`, `core-onboarding-slots`, `core-score-pilar-schema`, `cors`, `file-helpers`, `logger`, `parse-ai-json`, `sentry` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `MARKITDOWN_SERVICE_SECRET`, `MARKITDOWN_SERVICE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `cycle_id`, `detail`, `document_id`, `error`, `note`, `ok`, `persisted`, `pilar`, `reason`, `scores`, `skipped` |
| Status HTTP | `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `core-analyze-imersao`

**Arquivo:** `supabase/functions/core-analyze-imersao/index.ts` · 320 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-analyze-imersao`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Agent — Análise de Imersão CORE (Fase 2, final da Imersão).
> 
> Dispara quando a Imersão é concluída (consultor validou os documentos). Cruza
> o que o DONO disse (entrevista), o que os LÍDERES disseram (entrevistas) e o
> que os DADOS mostram (notas por subcritério: dono vs líder vs documento) e
> produz, via IA, duas matrizes que alimentam a tela "Imersão concluída":
> 
>   • Matriz de Coerência  — dono disse × dados mostram × coerência × risco
>   • Matriz de Validação  — dono × líder × dados × realidade × classificação
> 
> Persiste como os artifacts canônicos `matriz_coerencia` e `matriz_validacao`
> (fase imersao) — os mesmos que `generate-core-diagnostico` lê como fonte.
> Mirror do padrão de generate-core-diagnostico (auth staff + fetch Anthropic).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements`, `leader_contacts`, `meetings`, `subcriterio_scores` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `core-consultores/index`, `core-doc-context`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `coerencia`, `details`, `error`, `generated_at`, `max_tokens`, `messages`, `model`, `success`, `system`, `validacao` |
| Status HTTP | `400`, `401`, `403`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useImersaoAnalise.ts` |


#### `core-book-devolutiva`

**Arquivo:** `supabase/functions/core-book-devolutiva/index.ts` · 328 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-book-devolutiva`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> O cliente agenda a apresentação do Diagnóstico (devolutiva). Gêmea de
> core-book-dono-interview, com três diferenças que valem a function separada:
> 
>   1. Outro roster. A devolutiva é apresentada pela lista do Diagnóstico
>      (`core.diagnostico_pool`), não pelo pool de CS que conduz entrevista
>      do dono e de líderes — são times diferentes. Entre as consultoras
>      dessa lista a carga é distribuída pelo mesmo ranking (menos reuniões
>      no dia, depois na semana) que já equilibra a entrevista do dono.
>   2. Gate próprio. Imersão concluída + todas as entrevistas de líderes
>      extraídas + 15 dias desde o sign-off da Imersão. Revalidado aqui: a
>      tela é UX, o servidor é a regra.
>   3. `kind='devolutiva'` (já permitido pelo CHECK desde o schema baseline).
> 
> Etapas: valida caller → gate → recusa duplicata no ciclo → ranqueia as
> anfitriãs livres no slot → insere com retry em 23505 → core-create-meeting.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `end_time` | — | — |  |
| `engagement_id` | — | — |  |
| `meeting_url` | — | — |  |
| `session_date` | — | — |  |
| `start_time` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `cycles`, `engagements`, `meetings`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `booking-rules`, `core-devolutiva`, `cors`, `cs-pool` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `meeting_id` |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCSAvailability.ts` |


#### `core-book-dono-interview`

**Arquivo:** `supabase/functions/core-book-dono-interview/index.ts` · 277 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-book-dono-interview`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Authenticated counterpart to core-book-leader-interview. The owner
> (or staff acting on their behalf) picks a slot for the entrevista do dono.
> 
> Host: distribuído por rodízio entre as consultoras ativas do pool
> (core.cs_pool + is_active_core) via pickNextCSForSlot — a vez é de quem
> está há mais tempo sem receber uma entrevista do dono.
> Não depende de CS vinculado — cliente pode marcar assim que o CORE
> for liberado.
> 
> Etapas:
>   1. Valida caller (dono do engagement OU staff).
>   2. Recusa se já existe entrevista_dono no ciclo ativo.
>   3. Ranqueia as consultoras livres no slot (a próxima da vez primeiro,
>      já cruzando disponibilidade + GCal busy).
>   4. Insere a meeting tentando na ordem do ranking (retry em 23505) e
>      invoca core-create-meeting pro evento GCal.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `end_time` | — | — |  |
| `engagement_id` | — | — |  |
| `meeting_url` | — | — |  |
| `session_date` | — | — |  |
| `start_time` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `cycles`, `engagements`, `meetings`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `booking-rules`, `cors`, `cs-pool` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `meeting_id` |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCSAvailability.ts` |


#### `core-book-leader-interview`

**Arquivo:** `supabase/functions/core-book-leader-interview/index.ts` · 233 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-book-leader-interview`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> core-book-leader-interview — PUBLIC (verify_jwt=false).
> 
> Token-only auth. Consumes a core.booking_tokens row to create an
> entrevista_lider meeting for the leader_contact against the host CS.
> 
> Flow:
>   1. Validate token (exists, not consumed, not expired).
>   2. Re-validate the slot via core.compute_host_availability (avoids
>      two leaders racing for the same slot).
>   3. Insert core.meetings row with kind='entrevista_lider',
>      leader_contact_id, consultant_user_id=host_user_id.
>   4. Invoke core-create-meeting (service-role bearer) to provision the
>      Google Calendar event + Meet link.
>   5. Mark the token consumed.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `end_time` | — | — |  |
| `meeting_url` | — | — |  |
| `session_date` | — | — |  |
| `start_time` | — | — |  |
| `token` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `booking_tokens`, `leader_contacts`, `meetings` |
| Schemas | `core` |
| Módulos `_shared` | `booking-rules`, `cors`, `cs-pool`, `cycle-consultant` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `meeting_id` |
| Chamada pelo front (invoke direto) | `src/pages/core/PublicBookInterviewPage.tsx` |


#### `core-classify-leader-pilar`

**Arquivo:** `supabase/functions/core-classify-leader-pilar/index.ts` · 128 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-classify-leader-pilar`

**Auth:** gateway não valida (`verify_jwt = false`)

**Para que serve:**

> Classifies a free-text description of a leader's role into one of the
> 4 CORE pilares (gestao / pessoas / operacao / receita). Drives the
> "Adicionar líder" dialog on the Imersão page — submit is gated on a
> successful classification so the leader is always tied to a canonical
> pilar even though the owner types in plain Portuguese.
> 
> Fails CLOSED on Anthropic errors (the maestro validators fail open, but
> here a missing pilar would silently let the form submit with no pilar).

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `pilar`, `reason`, `valid` |
| Chamada pelo front (invoke direto) | `src/hooks/core/useClassifyLeaderPilar.ts` |


#### `core-compute-matriz`

**Arquivo:** `supabase/functions/core-compute-matriz/index.ts` · 308 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-compute-matriz`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Phase 5 of the CORE Diagnostic Pipeline. Aggregates the per-respondent
> subcritério notas (Phase 4 output in `core.subcriterio_scores`) into a
> single row per cycle on `core.matriz_decisao`: pilar averages, Índice
> CORE, impacto/viabilidade/sustentação and the final pilar
> principal/secundário decision per §A2-A9 of CORE_Ref_Calculo.
> 
> Pure compute (no AI call). Reads & writes are the only side effects.
> 
> Payload: { cycle_id: string, viabilidade?, sustentacao?, pilarSignals?,
>            donoOperador?, liderancaReal?, receitaPaused? }
> 
> The per-pilar signals field is `pilarSignals` (see `interface Body`). It
> used to be documented here as `signals`, which no caller ever read — an
> unknown key is silently ignored, so the recompute ran with no impacto and
> returned `pilar_principal: null` with no error. Keep the name in sync.
> 
> TWO MODES, decided by whether ANY decision input is present:
> 
>   full     — at least one of pilarSignals / viabilidade / sustentacao /
>              donoOperador / liderancaReal supplied. Recomputes and persists
>              everything, including the decision sections.
> 
>   partial  — none supplied (e.g. the fire-and-forget kick from
>              core-score-document / core-analyze-document, which posts only
>              { cycle_id }). Persists ONLY the score-derived columns:
>              pilar_scores, indice_core, indice_classificacao,
>              financeiro_score. The decision sections — impacto_by_pilar,
>              filtro_financeiro_by_pilar, viabilidade, sustentacao, travado,
>              corte, pilar_principal, pilar_secundario, warnings — are left
>              UNTOUCHED.
> 
> Why partial exists: those sections are derived from the signals the staff
> captured at decision time, not from `subcriterio_scores`. A recompute
> triggered by new document evidence has nothing to say about them, and the
> old behaviour (persist whatever decideMatriz returned, i.e. NULLs) silently
> erased a completed decision every time a consultant approved a document.
> The response echoes `partial: true` so callers can tell which ran.
> 
> Auth: same shape as Phase 4 (env service_role OR shared cron secret).

**Entrada** (interface Body):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | string | não |  |
| `receitaPaused` | boolean | não | Optional override — defaults to AGENT_STATUS.receita === 'paused'. |
| `viabilidade` | ViabilidadeInput | não |  |
| `sustentacao` | SustentacaoInput | não |  |
| `pilarSignals` | Partial&lt;Record&lt;Pilar, PilarSignal>> | não | Per-pilar impacto/filtro-financeiro signals. Optional. |
| `donoOperador` | boolean | não |  |
| `liderancaReal` | boolean | não |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `matriz_decisao`, `subcriterio_scores` |
| Schemas | `core` |
| Módulos `_shared` | `core-consultores/index`, `core-matriz`, `cors`, `logger`, `sentry` |
| Env vars | `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `aggregateDetails`, `computed_at`, `cycle_id`, `detail`, `error`, `ok`, `partial`, `reason`, `result`, `skipped` |
| Status HTTP | `400`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useMatrizDecisao.ts` |


#### `core-conclude-doc-validation`

**Arquivo:** `supabase/functions/core-conclude-doc-validation/index.ts` · 233 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-conclude-doc-validation`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Imersão — "Concluir validação dos documentos" do CONSULTOR. Estampa
> `core.cycles.imersao_docs_validated_at`, que é o último critério de
> `core.fase_complete('imersao')` (ver 20260729140000). É o espelho do
> `core-confirm-imersao-docs`, que é a conclusão do CLIENTE
> (`imersao_docs_confirmed_at`).
> 
> Antes desta função a fase virava sozinha na aprovação do último documento.
> Agora o consultor revisa o conjunto e fecha explicitamente.
> 
> A checagem é server-side porque o timestamp destrava a fase — um PATCH
> feito à mão não pode fechar a etapa com documento pendente. Duas condições:
> 
>   1. Todo arquivo real precisa estar avaliado — aprovado OU reprovado.
>      Reprovar é uma avaliação concluída: o consultor olhou e decidiu que o
>      documento não serve como evidência. O cliente não reenvia e o ciclo
>      segue; o reprovado só não entra na nota. Mesma regra de
>      `v_docs_validated` no gate. Markers "não possuo" (sem arquivo) não têm
>      o que avaliar.
> 
>   2. Toda aprovação precisa de ao menos uma nota. Este é o furo que
>      20260729120000 teve que limpar na mão: havia 43 documentos aprovados
>      sem nota nenhuma em prod, e como a nota de documento VENCE a narrativa
>      por §B4, esses ciclos calcularam a matriz sem a evidência de maior
>      peso. A UI já obriga a nota antes de aprovar; aqui a regra também
>      existe no servidor, para dado antigo não escapar.
> 
> Body: { engagement_id: string }
> Auth: JWT de staff interno (is_internal_staff) — quem valida é o consultor,
>       não o cliente. Difere de core-confirm-imersao-docs de propósito.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `engagement_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `cycles`, `onboarding_documents`, `subcriterio_scores` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `core-onboarding-slots`, `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `already_validated`, `approved_documents`, `code`, `error`, `message`, `ok`, `pending_slots`, `slots_validated`, `unscored`, `validated_at` |
| Status HTTP | `400`, `401`, `403`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useOnboardingDocuments.ts` |


#### `core-confirm-imersao-docs`

**Arquivo:** `supabase/functions/core-confirm-imersao-docs/index.ts` · 156 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-confirm-imersao-docs`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Imersão wizard — Passo 2 "Concluir esta etapa".
> 
> Sets `core.cycles.imersao_docs_confirmed_at = now()` for the engagement's
> active cycle ONLY if EVERY document slot is resolved — an uploaded file OR a
> "não possui" marker (not_available). The server-side check is the gate — we don't trust the
> client because a hand-crafted PATCH could otherwise flip the timestamp
> with documents missing.
> 
> Authorization: staff OR the engagement's owner.

**Entrada** (interface Payload):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `engagement_id` | string | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `cycles`, `engagements`, `onboarding_documents` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `core-onboarding-slots`, `cors` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/core/useLeaderContacts.ts` |


#### `core-create-meeting`

**Arquivo:** `supabase/functions/core-create-meeting/index.ts` · 363 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-create-meeting`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Creates a Google Calendar event with a Google Meet link for a row in
> `core.meetings`, then writes back `meeting_url`, `meeting_code` and
> `google_calendar_event_id`.
> 
> Mirrors the Vanguard `create-calendar-event` function — same Workspace
> service-account OAuth flow, same payload shape (`{ meeting_id }`), but
> targets the `core.meetings` table and joins through core.engagements
> → shared.companies for the title.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `meeting_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `cycles`, `engagement_participants`, `engagements`, `leader_contacts`, `meetings`, `profiles` |
| Schemas | `core`, `shared` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `error_detail`, `event_id`, `event_link`, `google_status`, `meeting_code`, `meeting_url`, `success` |
| Status HTTP | `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCoreMeetings.ts` |


#### `core-debug-fetch-transcript`

**Arquivo:** `supabase/functions/core-debug-fetch-transcript/index.ts` · 208 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-debug-fetch-transcript`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `core` |
| Módulos `_shared` | `cors`, `google-workspace` |
| APIs externas | `meet.googleapis.com` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `body`, `client_id`, `client_secret`, `cron_would_pick`, `cycle_id`, `error`, `http_status`, `meeting_code`, `meeting_id`, `record_count`, `records`, `workspace_refresh_token` |
| Status HTTP | `200`, `400`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `core-delete-meeting`

**Arquivo:** `supabase/functions/core-delete-meeting/index.ts` · 107 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-delete-meeting`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Cancels the Google Calendar event for a row in `core.meetings` and
> clears the meeting_url / meeting_code / google_calendar_event_id
> fields. Used when a meeting is rescheduled or cancelled.
> 
> Mirrors Vanguard's `delete-calendar-event` function.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `meeting_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `core` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `success` |
| Status HTTP | `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreMeetings.ts`, `src/hooks/core/useLeaderContacts.ts` |


#### `core-derive-signals`

**Arquivo:** `supabase/functions/core-derive-signals/index.ts` · 1281 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-derive-signals`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Deriva os sinais §A4-§A7 do CORE_Ref_Calculo.md a partir das entrevistas
> já extraídas (dono + líderes) e persiste no `core.matriz_decisao`. Depois
> encadeia `core-compute-matriz` pra recomputar pilar_principal, classes,
> travado, etc.
> 
> Pipeline:
>   1. Lê todas as meetings do cycle com extraction_status='ready'.
>   2. Monta um pacote estruturado: respostas do dono por bloco/pergunta +
>      respostas dos líderes por cargo.
>   3. Manda pro Claude (Sonnet) com CORE_REF_CALCULO_PROMPT como system +
>      instruções específicas pra preencher 4 estruturas:
>         - pilarSignals: { [pilar]: { impacto_receita, impacto_entrega,
>           dependencia_dono, efeito_dominio, filtro_financeiro } }
>         - viabilidade: { clareza, acesso, decisao, execucao, aderencia }
>         - sustentacao: { centralizacao[5], responsabilidade[5],
>           capacidade_crescimento[5] }
>         - donoOperador, liderancaReal (booleans pra §A8 — regra de corte)
>   4. Chama core-compute-matriz internamente com esses signals.
>   5. Em background (waitUntil), escreve os dois textos que o cliente lê na
>      Fase 3: a justificativa por pilar + Síntese Estratégica (artifact
>      `matriz_justificativa`) e a Árvore de Problema do pilar principal
>      (artifact `arvore_problema`). Falha aqui é não-fatal.
> 
> Auth: service_role ou CORE_POLL_CRON_SECRET.
> Body: { cycle_id: string }

**Entrada** (schema zod):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `filtro_financeiro` | z.object({ | sim |  |
| `impacto_financeiro` | z.string().min(20).max(240) | sim |  |
| `impacta_caixa` | z.boolean() | sim |  |
| `comprime_margem` | z.boolean() | sim |  |
| `libera_receita` | z.boolean() | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements`, `leader_contacts`, `matriz_decisao`, `meetings`, `subcriterio_scores` |
| Schemas | `core`, `shared` |
| Módulos `_shared` | `core-consultores/index`, `core-doc-context`, `core-ref-calculo`, `cors`, `logger`, `parse-ai-json`, `sentry` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `compute`, `computeBody`, `computeStatus`, `corte`, `cycle_id`, `desempate_por_efeito_dominio`, `detail`, `documentos_do_pilar`, `donoOperador`, `error`, `evidencia_do_pilar`, `indice_classificacao`, `indice_core`, `justificativa_only`, `liderancaReal`, `pilarSignals`, `pilar_principal`, `pilar_secundario`, `signals`, `success`, `sustentacao`, `travado`, `viabilidade` |
| Status HTTP | `400`, `401`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `core-extract-interview`

**Arquivo:** `supabase/functions/core-extract-interview/index.ts` · 738 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-extract-interview`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Reads `core.meetings.transcript`, asks Claude to fill the structured
> `extraction` JSONB against the roteiro contract, and persists the
> result. Status flips pending → processing → ready (or failed).
> 
> Migrated to Anthropic tool calling — the model is forced into a
> single tool call whose input matches a Zod-derived JSON Schema. The
> old `sanitizeExtraction` is gone: invented block_ids / question_ids /
> subcritérios are now impossible by construction.
> 
> A extração roda em BACKGROUND (`EdgeRuntime.waitUntil`): a resposta sai
> assim que a corrida é aceita e o trabalho segue depois dela. Antes rodava
> dentro do request e o gateway cortava em ~150s (504 em prod com transcripts
> longos), matando o worker antes do `catch` que gravaria `failed` — a linha
> ficava `processing` para sempre e nenhum retry a pegava de volta.
> 
> Payload: { meeting_id: string, force?: boolean }
> Returns: 202 { success, extraction_status: 'processing', queued: true }
>          | { success, extraction_status: 'processing', skipped: 'already_running' }
>          | { error }

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `force` | — | — |  |
| `meeting_id` | — | — |  |
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `leader_contacts`, `meetings` |
| Schemas | `core` |
| Módulos `_shared` | `core-extraction-schema`, `core-extraction-status`, `cors`, `logger`, `parse-ai-json`, `sentry` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `blocks`, `cycle_id`, `error`, `extraction_status`, `pilar`, `queued`, `skipped`, `success`, `summary` |
| Status HTTP | `400`, `401`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCoreMeetings.ts` |


#### `core-fetch-meeting-artifacts`

**Arquivo:** `supabase/functions/core-fetch-meeting-artifacts/index.ts` · 631 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-fetch-meeting-artifacts`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Pulls the Google Meet recording + transcript for a single CORE meeting
> and writes the result back to core.meetings. Idempotent — re-running
> a row that's already `ready` skips the API call.
> 
> Trigger: invoked by `core-poll-meeting-transcripts` (cron poller).
>          can also be invoked manually with a `meeting_id` body param.
> 
> Status semantics (core.meetings.transcript_status):
>   NULL           — never attempted
>   processing     — meeting still going or transcript still rendering
>   ready          — transcript pulled, written to .transcript + .transcript_entries
>   not_available  — meeting ended with no transcript (host never enabled it)
>   failed         — Google API returned an error; will retry on next sweep
> 
> Authorization: service_role required (the poller calls via vault secret).
> Mirrors the Vanguard `fetch-meeting-artifacts` flow but targets the
> `core.meetings` schema.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `meeting_id` | — | — |  |
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `core` |
| Módulos `_shared` | `core-extraction-status`, `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `meet.googleapis.com`, `www.googleapis.com` |
| Env vars | `CORE_POLL_CRON_SECRET`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `meeting_id`, `message`, `processed`, `results`, `role`, `success`, `type` |
| Status HTTP | `200`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCoreMeetings.ts` |


#### `core-generate-perfil-ideal`

**Arquivo:** `supabase/functions/core-generate-perfil-ideal/index.ts` · 308 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-generate-perfil-ideal`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Gera o "Perfil Ideal por Área" pra um cycle a partir da entrevista do dono:
>   1. Lê meeting `entrevista_dono` do cycle (transcript + extraction).
>   2. Chama Claude (tool-use) que retorna 4 áreas × 5 blocos descritivos.
>   3. UPSERT em `core.artifacts` com `artifact_type='perfil_ideal'`.
>      - Se status='approved' já existir, retorna 409 (consultor precisa
>        desaprovar primeiro pra evitar perder edição manual).
> 
> Payload: { cycle_id: string }
> Returns: { success, artifact_id, content, status } ou { error }
> 
> Auto-dispara via `core-extract-interview` → `kickAutoScoreAndCompute`.
> Botão "Regerar" no portal do consultor invoca direto via supabase-js.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements`, `meetings` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `logger`, `parse-ai-json`, `perfil-ideal-schema`, `sentry` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `artifact_id`, `content`, `error`, `existing_artifact_id`, `status`, `success` |
| Status HTTP | `400`, `401`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/usePerfilIdeal.ts` |


#### `core-get-booking`

**Arquivo:** `supabase/functions/core-get-booking/index.ts` · 176 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-get-booking`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> core-get-booking — PUBLIC (verify_jwt=false).
> 
> Token-only auth. Returns the minimum context the public booking page
> needs to render: greeting + company name + host first name + the list
> of available slots for the next ~21 days. Never echoes the host's
> email/full identity.
> 
> Status values:
>   pending  → token is valid and available; slots returned.
>   consumed → token already booked; show "you already booked".
>   expired  → past expires_at; show "ask for a new link".
>   missing  → token unknown.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `booking_tokens`, `companies`, `engagements`, `leader_contacts`, `profiles` |
| Schemas | `core`, `shared` |
| Módulos `_shared` | `booking-rules`, `cors`, `cs-pool`, `cycle-consultant` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/pages/core/PublicBookInterviewPage.tsx` |


#### `core-get-cs-availability`

**Arquivo:** `supabase/functions/core-get-cs-availability/index.ts` · 183 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-get-cs-availability`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Retorna slots disponíveis pra booking da entrevista do dono (pool) e pro
> reagendamento interno (agenda de um host específico).
> 
> Modos:
>   - HOST (host_user_id fornecido, só staff): agenda de UMA pessoa —
>     `compute_host_availability` + GCal dela. É o modo certo pra reagendar
>     qualquer reunião cujo host NÃO é redistribuído (entrevista de líder,
>     quinzenal, devolutiva…), porque o slot ofertado tem que ser da agenda
>     de quem vai conduzir a reunião. Tem precedência sobre os outros modos.
>   - STRICT (engagement_id fornecido): fan-out pelas consultoras ativas do
>     pool (core.cs_pool + is_active_core) com filtro GCal, mais o filtro
>     pelo consultor do ciclo (se ocupado no GCal, o slot some). O host em
>     si só é escolhido no booking, por rodízio (pickNextCSForSlot).
>   - POOL (sem engagement_id, só staff): mesmo fan-out, sem ciclo/consultor
>     vinculado. Usado pra browse global por admin/staff.
> 
> Antecedência mínima (24h, `booking-rules.ts`): aplicada a todos nos modos
> HOST/POOL (reagendamento) e no STRICT da entrevista; no STRICT da
> devolutiva só o cliente tem o corte.
> 
> Authorization: caller precisa ser `is_internal_staff()` OU o dono do
> engagement. Sem engagement_id, só staff. `host_user_id` é staff-only —
> expõe a agenda de outra pessoa.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `engagements` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `booking-rules`, `cors`, `cs-pool`, `cycle-consultant` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/core/useCSAvailability.ts`, `src/hooks/core/useCoreAgenda.ts` |


#### `core-list-cs-calendar-events`

**Arquivo:** `supabase/functions/core-list-cs-calendar-events/index.ts` · 332 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-list-cs-calendar-events`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Lê eventos do Google Calendar das contas CS whitelisted pra exibir
> read-only dentro da agenda do CORE. Feature display-only:
>   - NÃO impacta `compute_host_availability` (slots de booking ficam
>     livres mesmo se houver evento GCal sobreposto).
>   - Bloqueio de horário continua via `consultant_blocked_times` + UI
>     manual no `BlockTimeDialog`.
> 
> Auth: caller precisa passar `is_internal_staff` (admin/director/cs/consultant).
> 
> Payload: { from_iso: string, to_iso: string, user_ids?: string[], roles?: string[] }
>   - from_iso/to_iso: range de busca (ISO 8601). Recomendado 1 mês.
>   - user_ids: filtra para subset; omitido = todos os conectados dos `roles`.
>   - roles: papéis cujos calendários listar; default ["cs"] (agenda do CORE).
>     A agenda do Vanguard passa ["consultant"] pra exibir os eventos dos
>     consultores. Resolve sobre `shared.user_roles_v2` (produto vanguard).
> 
> Retorno: {
>   users: [{
>     user_id, email, full_name, connected,
>     events: [{ id, summary, description?, start, end, htmlLink?, status, all_day }]
>   }]
> }

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `profiles`, `staff_profiles`, `user_roles_v2` |
| Schemas | `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `oauth2.googleapis.com`, `www.googleapis.com` |
| Env vars | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/core/useCoreAgenda.ts` |


#### `core-manage-leader`

**Arquivo:** `supabase/functions/core-manage-leader/index.ts` · 631 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-manage-leader`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Gerenciamento pós-promoção de líderes definitivos do CORE. Três ações:
> 
>   - `update`: atualiza nome, email e/ou senha. Usado quando o dono
>     precisa corrigir cadastro do líder ou resetar acesso (esqueceu
>     senha sem ter acesso ao email, por exemplo).
>   - `block`: bloqueia o líder no engagement. Marca o
>     `engagement_participants` como inativo e revoga
>     `shared.product_access` do produto CORE. A conta `auth.users`
>     continua viva — política do produto é "nunca excluir, só bloquear".
>   - `unblock`: reverte o bloqueio. Reativa o participant e reativa
>     `product_access` do CORE. Idempotente.
> 
> Auth: staff OR engagement owner. Mesmo gate de
> `core-promote-leader-to-platform`.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `action` | — | — |  |
| `engagement_id` | — | — |  |
| `user_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `engagement_participants`, `engagements`, `leader_contacts`, `profiles`, `users_companies` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `password` |
| APIs externas | `api.resend.com`, `brllabs.com.br`, `fonts.googleapis.com` |
| Env vars | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `PUBLIC_APP_URL`, `RESEND_API_KEY`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `from`, `html`, `subject`, `to` |
| Chamada pelo front (invoke direto) | `src/hooks/core/useLeaderContacts.ts` |


#### `core-move-document`

**Arquivo:** `supabase/functions/core-move-document/index.ts` · 296 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-move-document`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Move um documento da Imersão de uma categoria (slot) para outra. Serve para
> o caso comum de o cliente subir o arquivo no lugar errado — ex.: POPs
> enviados em "Lista da equipe com funções e salários".
> 
> O arquivo no storage NÃO é movido, de propósito. `file_path` é um ponteiro
> opaco: nada no produto deriva o slot do caminho (a UI agrupa pela COLUNA
> `slot`, o download usa `file_path` verbatim). O caminho é montado como
> `<uid>/<engagement>/documentos/<slot>-<ts>-<nome>` em core-document-upload.ts,
> então o prefixo do slot fica desatualizado depois do move — é cosmético e não
> viola constraint nem policy nenhuma. Mexer no objeto seria pior: as policies
> de `core-documents` dão ao staff apenas SELECT (as de escrita são
> `foldername(name)[1] = auth.uid()`, o uid de quem SUBIU), então uma cópia
> exigiria service_role e criaria a chance de órfão/perda por um ganho zero.
> 
> Por que server-side (e não um UPDATE do client, que a RLS até permitiria):
> 
>  1. As NOTAS. O slot decide o pilar, e o pilar decide quais subcritérios
>     podem ser pontuados. `subcriterio_scores` guarda o próprio
>     pilar/subcriterio com respondent_kind='document', e por §B4 a nota de
>     documento VENCE a narrativa do dono e dos líderes. Mover um documento já
>     pontuado sem apagar as notas deixaria a evidência de maior peso somando
>     no pilar errado — o mesmo problema que a migration 20260729150000 teve
>     que consertar na mão. `authenticated` só tem SELECT nessa tabela.
>  2. O MARKER do destino. Se o slot de destino tem "não possuo", ele precisa
>     sair (senão o slot declara que o cliente não tem o documento e contém um
>     arquivo). O trigger `clear_slot_not_available` passou a cobrir UPDATE OF
>     slot em 20260729160000; aqui apagamos explicitamente também.
>  3. O SIGN-OFF. Mover muda quais slots têm arquivo, então a validação do
>     consultor deixa de estar concluída — `imersao_docs_validated_at` é limpo,
>     igual ao core-reopen-document.
> 
> O documento volta para `pending`: no destino ele tem outros subcritérios
> disponíveis, então precisa ser reavaliado de qualquer forma.
> 
> O que NÃO é tocado: `imersao_docs_confirmed_at` (a conclusão do CLIENTE).
> Se o move esvaziar a categoria de origem, ela volta a aparecer sem arquivo,
> mas a etapa do cliente continua concluída — decisão de produto, para uma
> correção do consultor não jogar trabalho de volta para o cliente. A resposta
> traz `source_slot_left_empty` para a UI avisar.
> 
> Body: { document_id: string, target_slot: string }
> Auth: JWT de staff interno (is_internal_staff).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `document_id` | — | — |  |
| `target_slot` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `cycles`, `onboarding_documents`, `subcriterio_scores` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `core-onboarding-slots`, `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `code`, `cycle_id`, `detail`, `document_id`, `error`, `from_slot`, `marker_removed`, `ok`, `scores_removed`, `sign_off_cleared`, `source_slot_left_empty`, `to_slot`, `to_slot_label` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useOnboardingDocuments.ts` |


#### `core-poll-meeting-transcripts`

**Arquivo:** `supabase/functions/core-poll-meeting-transcripts/index.ts` · 318 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-poll-meeting-transcripts`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Cron entry-point (every 5 min, configured in
> 20260521180000_core_meetings_transcript_polling.sql). Selects up to N
> past CORE meetings (any kind) still missing a transcript and invokes
> `core-fetch-meeting-artifacts` for each, then drafts ATAs for the ones
> whose transcript is ready (phase 2 → `generate-core-ata`).
> 
> Why a separate function instead of having the cron query directly?
>   - keeps the SQL cron config tiny + readable;
>   - puts retry/log policy in TS where it belongs;
>   - mirrors the fan-out shape used by Vanguard's `fetch-meeting-artifacts`
>     so the two products end up with the same operational footprint.
> 
> Authorization: service_role required (cron passes vault.decrypted_secrets).

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `core` |
| Módulos `_shared` | `core-extraction-status`, `cors`, `logger`, `sentry` |
| Env vars | `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `atasGenerated`, `error`, `extracted`, `meeting_id`, `processed`, `results`, `success` |
| Status HTTP | `200`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `core-promote-leader-contact`

**Arquivo:** `supabase/functions/core-promote-leader-contact/index.ts` · 251 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-promote-leader-contact`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Stage-2 of the two-stage leader flow. Promotes a stage-1
> core.leader_contacts row to a real platform participant by:
>   1. Bootstrapping an auth.users + shared.profiles row (invite email).
>   2. Inserting (or reactivating) a core.engagement_participants row.
>   3. Marking the source contact as status='promoted'.
> 
> Authorization: staff only.
> Guard: the contact must already have an entrevista_lider meeting with
> extraction_status='ready' (i.e., we don't grant platform access to
> leaders we haven't actually interviewed yet).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cargo` | — | — |  |
| `contact_id` | — | — |  |
| `pilar_responsavel` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `engagement_participants`, `engagements`, `leader_contacts`, `meetings` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `bootstrap-account`, `cors` |
| Env vars | `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/core/useLeaderContacts.ts` |


#### `core-promote-leader-to-platform`

**Arquivo:** `supabase/functions/core-promote-leader-to-platform/index.ts` · 493 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-promote-leader-to-platform`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Promove um líder DEFINITIVO ao CORE depois da fase de Imersão. Distinto
> do `core-send-leader-invites` (que manda convite pra agendar entrevista
> a um *candidato* sem conta): aqui o líder vira usuário pleno da
> plataforma, com acesso restrito ao produto CORE.
> 
> Pipeline por contato:
>   1. `bootstrapAccount` cria (ou reusa) auth.users + shared.profiles
>      via `kind: 'password'` com senha aleatória — não dispara email
>      do Supabase Auth, deixa a gente mandar email branded via Resend
>      depois.
>   2. UPSERT em `shared.product_access` (product='core') — reativa se
>      tinha sido revogado, garante CORE-only sem Vanguard/Maestro.
>   3. UPSERT em `core.engagement_participants` (active=true, pilar_responsavel)
>      — torna o líder "ativo" no engagement com pilar atribuído.
>   4. Se `leader_contact_id` foi passado, marca esse contato como
>      `status='promoted'` linkando ao participant.
>   5. `admin.auth.admin.generateLink({ type: 'recovery', email })` retorna
>      `properties.hashed_token` sem disparar email — usamos como senha-
>      reset link de "primeira definição" (semanticamente é primeira senha).
>      Apontamos `next=/core/reset-password` (visual CORE), reservado para
>      líderes definitivos; o `/reset-password` genérico fica com visual
>      BRL Labs para todos os outros usuários.
>   6. Envia email custom via Resend com botão "Definir senha →" apontando
>      pra `${PUBLIC_APP_URL}/auth/confirm?token_hash=...&type=recovery&next=/core/reset-password`.
> 
> Authorization: staff OR engagement owner. Espelha core-send-leader-invites.

**Entrada** (interface Payload):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `engagement_id` | string | sim |  |
| `full_name` | string | sim |  |
| `email` | string | sim |  |
| `pilar` | Pilar \| Pilar[] | sim | Single Pilar or array — a leader can own multiple pilares. |
| `phone` | string \| null | não |  |
| `leader_contact_id` | string \| null | não | Opcional: se for promoção de um contato já existente, marca como promoted. |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `cycles`, `engagement_participants`, `engagements`, `leader_contacts`, `users_companies` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `bootstrap-account`, `cors` |
| APIs externas | `api.resend.com`, `brllabs.com.br`, `fonts.googleapis.com` |
| Env vars | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `PUBLIC_APP_URL`, `RESEND_API_KEY`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `from`, `html`, `subject`, `to` |
| Chamada pelo front (invoke direto) | `src/hooks/core/useLeaderContacts.ts` |


#### `core-reopen-document`

**Arquivo:** `supabase/functions/core-reopen-document/index.ts` · 249 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-reopen-document`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Desfaz a avaliação de um documento da Imersão — aprovação OU reprovação.
> Volta `analysis_status` para 'pending' e limpa approved_by/approved_at/
> rejected_reason/review_feedback, deixando o documento na fila do consultor
> como se nunca tivesse sido avaliado.
> 
> Por que é server-side e não um UPDATE do client:
> 
> 1. As NOTAS. Aprovar grava `core.subcriterio_scores` com
>    respondent_kind='document' e respondent_id=<doc>. Por §B4 ("o dado
>    manda") essas notas VENCEM a narrativa do dono e dos líderes em
>    `aggregateSubcriterio`. Se a aprovação fosse desfeita deixando as notas,
>    elas seguiriam mandando no cálculo por um documento que não está mais
>    aprovado — o mesmo tipo de nota órfã que a lixeira em documento aprovado
>    evita. Então reabrir DELETA as notas do documento e recalcula a matriz.
>    `authenticated` só tem SELECT em subcriterio_scores; o delete precisa de
>    service_role.
> 
> 2. O gate da fase. Se o ciclo já tinha `imersao_docs_validated_at`
>    estampado, reabrir um documento significa que a validação não está mais
>    concluída — o timestamp é limpo junto. Sem isso o checklist diria
>    "validação concluída" com um documento pendente na tela.
> 
> Body: { document_id: string }
> Auth: JWT de staff interno (is_internal_staff). A escrita roda como
>       service_role, então a trava de staff mora aqui.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `document_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `cycles`, `onboarding_documents`, `subcriterio_scores` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `already_pending`, `code`, `cycle_id`, `detail`, `document_id`, `error`, `ok`, `previous_status`, `scores_removed`, `sign_off_cleared` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useOnboardingDocuments.ts` |


#### `core-reschedule-meeting`

**Arquivo:** `supabase/functions/core-reschedule-meeting/index.ts` · 508 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-reschedule-meeting`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Move uma reunião do CORE pra novo dia/horário (e opcionalmente troca o
> consultor). Estratégia "create-new-then-delete-old" pra evitar janela onde
> a reunião não exista em GCal:
> 
>   1. Cria evento GCal novo no slot novo (mesmo payload de core-create-meeting).
>   2. Se sucesso → atualiza row em core.meetings (datas, urls, consultor,
>      was_rescheduled=true).
>   3. Best-effort: deleta evento GCal antigo. Se falhar, loga mas não rolla
>      back (o que importa é o novo estar válido — o antigo pode ser
>      cancelado manualmente).
> 
> Se passo 1 falhar, nada muda. Frontend mantém a reunião original.
> 
> Payload: { meeting_id, new_date (YYYY-MM-DD), new_start (HH:MM[:SS]),
>            new_end (HH:MM[:SS]), new_consultant_user_id? (UUID) }
> 
> Entrevista do dono sem new_consultant_user_id: o host é redistribuído por
> carga entre o pool (BRL-287); os demais kinds mantêm o consultor original.
> Nesses, o novo slot passa por `findHostConflict` antes de qualquer chamada
> ao Google — choque com reunião/sessão/bloqueio do host vira 409, não um
> evento GCal órfão nem um 500 vindo do trigger.
> 
> Antecedência: o novo slot tem que estar a ≥24h de now() (booking-rules.ts),
> sem isenção para staff.
> 
> Auth: EXCLUSIVO da equipe interna (is_internal_staff). O self-service de
> reagendamento do dono foi removido — cliente remarcando (inclusive reuniões
> já ocorridas) trocava o link do Meet e derramava a transcrição na sala
> errada. O dono só agenda a 1ª entrevista, via core-book-dono-interview.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `cycles`, `engagements`, `leader_contacts`, `meetings`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `booking-rules`, `cors`, `cs-pool`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `consultant_user_id`, `end_time`, `error`, `error_detail`, `google_calendar_event_id`, `google_status`, `meeting_code`, `meeting_id`, `meeting_url`, `pg_code`, `session_date`, `start_time`, `success` |
| Status HTTP | `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCoreAgenda.ts` |


#### `core-resend-leader-invite`

**Arquivo:** `supabase/functions/core-resend-leader-invite/index.ts` · 364 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-resend-leader-invite`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Reenvia (ou envia pela primeira vez, se o disparo original falhou) o link de
> agendamento da entrevista de um líder. Acionado pelo botão "Reenviar convite"
> no card do líder, no kanban da Imersão.
> 
> Fluxo:
>   1. mint de um token NOVO em `core.booking_tokens`;
>   2. POST no Resend com o email (variant "resend");
>   3. só depois do email confirmado, invalida os tokens anteriores não
>      consumidos (`superseded_at` + `expires_at = now()`).
> 
> A ordem importa: se o Resend falhar, apagamos o token novo e o líder
> continua com o link antigo válido. Invalidar antes de enviar deixaria o
> líder sem link nenhum quando o email não sai.
> 
> Authorization: staff OR the engagement's owner. O engagement é resolvido a
> partir do contato — nunca aceito do body.

**Entrada** (interface Payload):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `leader_contact_id` | string | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `booking_tokens`, `companies`, `cycles`, `engagements`, `leader_contacts`, `meetings` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `core-booking-invite`, `cors` |
| APIs externas | `api.resend.com`, `brllabs.com.br` |
| Env vars | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `PUBLIC_APP_URL`, `RESEND_API_KEY`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `from`, `html`, `subject`, `to` |
| Chamada pelo front (invoke direto) | `src/hooks/core/useLeaderInviteStatus.ts` |


#### `core-score-document`

**Arquivo:** `supabase/functions/core-score-document/index.ts` · 238 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-score-document`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Consultant document scoring — the HUMAN counterpart to the (unused) AI
> `core-analyze-document`. When a consultant approves an onboarding
> document, they assign notas 1-5 per subcritério (the ones the document
> actually proves). This fn persists them to `core.subcriterio_scores` with
> `respondent_kind='document'` and `scored_by_model=NULL` (human-authored),
> then chains `core-compute-matriz` so the maturity calculus updates.
> 
> Per `docs/core/calculo.md` §B4-B5, document notas OUTRANK the narrative
> (dono + leader) at aggregation time — see `aggregateSubcriterio` in
> `_shared/core-matriz.ts` — and Financeiro só fica robusto com documentos.
> 
> Body: { document_id: string, scores: Array<{ subcriterio, nota, rationale? }> }
> Auth: a user JWT that resolves to internal staff. The write runs as
>       service_role (bypasses RLS), so staff enforcement lives HERE — the
>       `authenticated` role only has SELECT on core.subcriterio_scores.
> 
> Flow:
>   1. Auth: getUser(token) → is_internal_staff.
>   2. Load document → derive pilar from slot; resolve cycle_id.
>   3. Validate each subcritério ∈ pilar's set and nota ∈ 1..5.
>   4. Replace this document's rows (delete-all-then-insert) so un-scoring
>      a subcritério on re-validation removes its stale row.
>   5. Kick core-compute-matriz.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `document_id` | — | — |  |
| `scores` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `cycles`, `onboarding_documents`, `subcriterio_scores` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `core-onboarding-slots`, `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `cycle_id`, `detail`, `document_id`, `error`, `ok`, `persisted`, `pilar` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useOnboardingDocuments.ts` |


#### `core-score-pilar`

**Arquivo:** `supabase/functions/core-score-pilar/index.ts` · 450 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-score-pilar`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Phase 4 of the CORE Diagnostic Pipeline. Reads all interview
> extractions for a cycle, builds an evidence pack scoped to one pilar,
> asks the corresponding agent consultant to assign notes 1-5 per
> subcritério per respondent, persists to core.subcriterio_scores.
> 
> Payload: { cycle_id: string, pilar: 'receita'|'operacao'|'pessoas'|'gestao'|'financeiro' }
> 
> Skips when the agent is `paused` (currently only receita) — returns
> { skipped: true, reason: 'agent paused' } with HTTP 200 so callers
> can treat it as a clean no-op.
> 
> Auth: env service_role OR shared cron secret (mirrors the Phase-2
> functions). UI calls go through the user JWT path of useExtractInterview
> which already requires staff; this function is meant to be invoked
> directly by staff scripts or from another edge function.

**Entrada** (interface Body):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | string | não |  |
| `pilar` | string | não |  |
| `receitaPaused` | boolean | não | Override the default `AGENT_STATUS.receita === 'paused'` gate. Lets staff score Receita for a single cycle (e.g. a test engagement) without un-pausing the agent globally. Ignored for the other pilares. |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `leader_contacts`, `meetings`, `subcriterio_scores` |
| Schemas | `core` |
| Módulos `_shared` | `core-consultores/index`, `core-ref-calculo`, `core-score-pilar-schema`, `cors`, `logger`, `parse-ai-json`, `sentry` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `cycle_id`, `detail`, `error`, `message`, `ok`, `persisted`, `pilar`, `reason`, `rows`, `skipped` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `core-send-leader-invites`

**Arquivo:** `supabase/functions/core-send-leader-invites/index.ts` · 293 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-send-leader-invites`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Imersão wizard — Passo 1 "Confirmar líderes e enviar convites".
> 
> For every `leader_contact` in the engagement's active cycle where
> `invited_at IS NULL` and `removed_at IS NULL`:
>   1. mint a `core.booking_tokens` row (purpose = `entrevista_lider`,
>      host_user_id = engagements.cs_user_id → o CS conduz a entrevista);
>   2. POST to Resend with the booking-link email;
>   3. update `invited_at = now()`.
> 
> Per-contact try/catch — one bad address doesn't block the rest. Failures
> are returned to the caller so the UI can surface them.
> 
> Authorization: staff OR the engagement's owner. Mirrors
> core-add-leader-contact.

**Entrada** (interface Payload):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `engagement_id` | string | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `booking_tokens`, `companies`, `cycles`, `engagements`, `leader_contacts` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `core-booking-invite`, `cors` |
| APIs externas | `api.resend.com`, `brllabs.com.br` |
| Env vars | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `PUBLIC_APP_URL`, `RESEND_API_KEY`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `from`, `html`, `subject`, `to` |
| Chamada pelo front (invoke direto) | `src/hooks/core/useLeaderContacts.ts` |


#### `core-transfer-meeting`

**Arquivo:** `supabase/functions/core-transfer-meeting/index.ts` · 473 linhas · **Produto:** CORE

**URL:** `POST /functions/v1/core-transfer-meeting`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Transfere uma reunião do CORE de um host para outro (ex.: entrevista
> marcada com a Renata passa para a Luiza) SEM mexer em data/horário e —
> crucialmente — SEM trocar o Meet space: `meeting_url`/`meeting_code`
> ficam intactos, então a transcrição (que casa por `meeting_code`) e o
> link que o cliente já recebeu continuam válidos. Isso evita por
> construção o problema de "reunião em outro link" que quebrava a
> transcrição nos reagendamentos.
> 
> O host real do Meet é a conta de serviço do Workspace (dona do space);
> as consultoras são apenas attendees do evento GCal — qualquer uma do
> domínio consegue iniciar a gravação manualmente. Transferir = trocar a
> convidada no evento + trocar `consultant_user_id` na row:
> 
>   1. GET do evento GCal → troca o attendee antigo pelo novo (preservando
>      participante/líder/demais convidados) → PATCH com sendUpdates=all
>      (a antiga recebe cancelamento, a nova recebe o convite).
>      - Evento sumiu (404/410)? Recria no MESMO slot anexando o space
>        existente (conferenceId = meeting_code).
>      - Sem google_calendar_event_id (dados antigos/seed local)? Pula GCal.
>   2. UPDATE em core.meetings: só consultant_user_id + updated_at.
> 
> Se o passo GCal falhar, nada muda no banco. Se o UPDATE falhar depois do
> PATCH, best-effort desfaz o PATCH (attendees originais de volta).
> 
> Payload: { meeting_id, new_consultant_user_id }
> 
> Auth: somente staff (is_internal_staff). Cliente/dono não transfere.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `engagements`, `leader_contacts`, `meetings`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `attendees`, `consultant_user_id`, `description`, `error`, `error_detail`, `google_calendar_event_id`, `google_status`, `meeting_code`, `meeting_id`, `meeting_url`, `pg_code`, `success` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useCoreAgenda.ts` |


#### `create-calendar-event`

**Arquivo:** `supabase/functions/create-calendar-event/index.ts` · 248 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/create-calendar-event`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `consulting_sessions`, `profiles` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `event_id`, `event_link`, `meeting_code`, `meeting_url`, `reason`, `skipped`, `success` |
| Status HTTP | `200`, `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/pages/admin/AdminCadastros.tsx`, `src/pages/admin/AdminCarteiras.tsx` |


#### `create-monitoria-event`

**Arquivo:** `supabase/functions/create-monitoria-event/index.ts` · 153 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/create-monitoria-event`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `monitoria_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `monitorias`, `profiles` |
| Schemas | `vanguard` |
| Módulos `_shared` | `cors`, `google-workspace` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `meeting_url`, `success` |
| Status HTTP | `200`, `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `create-test-user`

**Arquivo:** `supabase/functions/create-test-user/index.ts` · 156 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/create-test-user`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `email` | — | — |  |
| `fullName` | — | — |  |
| `password` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `user_roles_v2`, `users_companies` |
| Schemas | `shared` |
| RPCs | `has_role` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `company_id`, `email`, `error`, `message`, `success`, `user_id` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `create-user`

**Arquivo:** `supabase/functions/create-user/index.ts` · 317 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/create-user`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `company_id` | — | — |  |
| `email` | — | — |  |
| `enrollments` | — | — |  |
| `full_name` | — | — |  |
| `password` | — | — |  |
| `phone` | — | — |  |
| `role` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `profiles`, `user_roles_v2` |
| Schemas | `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `bootstrap-account`, `br-phone`, `cors`, `entitlements`, `logger`, `password`, `sentry` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `code`, `error`, `success`, `user` |
| Status HTTP | `200`, `400`, `401`, `403`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/admin/CreateUserDialog.tsx`, `src/pages/admin/AdminEmpresas.tsx`, `src/pages/admin/AdminUsuarios.tsx` |


#### `cs-invite-open`

**Arquivo:** `supabase/functions/cs-invite-open/index.ts` · 56 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/cs-invite-open`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `client_invites` |
| APIs externas | `brllabs.com.br` |
| Env vars | `PUBLIC_APP_URL`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Status HTTP | `302` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `cs-send-client-invite`

**Arquivo:** `supabase/functions/cs-send-client-invite/index.ts` · 289 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/cs-send-client-invite`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `client_invites`, `trilha_modulos`, `user_roles_v2` |
| Schemas | `shared`, `vanguard` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.resend.com` |
| Env vars | `BRL_EDU_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `RESEND_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `email_error`, `email_status`, `error`, `from`, `html`, `invite_id`, `subject`, `success`, `to` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useClientInvites.ts` |


#### `cs-validate-intake`

**Arquivo:** `supabase/functions/cs-validate-intake/index.ts` · 436 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/cs-validate-intake`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `intake_id` | — | — |  |
| `mode` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `company_contacts`, `company_data`, `contacts_intake_pending`, `user_roles_v2` |
| Schemas | `shared`, `vanguard` |
| Módulos `_shared` | `bootstrap-account`, `cors` |
| APIs externas | `api.resend.com`, `brllabs.com.br` |
| Env vars | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `PUBLIC_APP_URL`, `RESEND_API_KEY`, `SITE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `code`, `company_id`, `contact_id`, `details`, `email_error`, `email_status`, `error`, `from`, `html`, `mode`, `subject`, `success`, `to`, `user_id` |
| Status HTTP | `400`, `401`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useContactsIntake.ts` |


#### `delete-calendar-event`

**Arquivo:** `supabase/functions/delete-calendar-event/index.ts` · 78 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/delete-calendar-event`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `consulting_sessions` |
| Módulos `_shared` | `cors`, `google-workspace` |
| APIs externas | `www.googleapis.com` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `reason`, `skipped`, `status`, `success` |
| Status HTTP | `200`, `400`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/pages/admin/AdminCarteiras.tsx` |


#### `delete-company`

**Arquivo:** `supabase/functions/delete-company/index.ts` · 113 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/delete-company`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `companyId` | — | — |  |
| `reason` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `archive_company`, `has_role` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `deletionId`, `error`, `success` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/hub/tabs/UsuariosTab.tsx` |


#### `delete-user`

**Arquivo:** `supabase/functions/delete-user/index.ts` · 143 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/delete-user`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `userIds` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `company_notes`, `company_tasks`, `company_team_members`, `profiles`, `user_onboarding`, `user_roles_v2`, `users_companies` |
| Schemas | `shared`, `vanguard` |
| RPCs | `has_role` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `results` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/admin/AdminUsuarios.tsx` |


#### `extract-meeting-datetime`

**Arquivo:** `supabase/functions/extract-meeting-datetime/index.ts` · 118 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/extract-meeting-datetime`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `lead_name` | — | — |  |
| `messages` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors` |
| APIs externas | `generativelanguage.googleapis.com` |
| Env vars | `GEMINI_API_KEY` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `contents`, `found`, `generationConfig` |
| Chamada pelo front (invoke direto) | — |


#### `fetch-meeting-artifacts`

**Arquivo:** `supabase/functions/fetch-meeting-artifacts/index.ts` · 382 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/fetch-meeting-artifacts`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `consulting_sessions` |
| Módulos `_shared` | `cors`, `google-workspace`, `logger`, `sentry` |
| APIs externas | `meet.googleapis.com`, `www.googleapis.com` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `message`, `processed`, `results`, `role`, `success`, `type` |
| Status HTTP | `200`, `400`, `401`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/meeting/MeetingArtifactsCard.tsx` |


#### `generate-academia-ata`

**Arquivo:** `supabase/functions/generate-academia-ata/index.ts` · 163 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-academia-ata`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Rascunha a ata da devolutiva a partir da transcrição.
> 
> O FORMATO É O DO VANGUARD, NÃO O DO CORE — e essa foi a única decisão de
> produto aqui. A ata do CORE tem sete seções de consultoria quinzenal
> (revisão da quinzena, análise de indicadores, diagnóstico de desvios) que não
> existem numa devolutiva de aluno. O molde do Vanguard — participantes,
> resumo, próximos passos — é o que descreve uma conversa de uma hora sobre um
> plano de estudo.
> 
> Nasce SEMPRE como rascunho. O professor lê antes de o aluno ver: é texto de
> IA sobre o negócio dele, e a regra da casa (Vanguard e CORE) é a mesma.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `force` | — | — |  |
| `meeting_id` | — | — |  |
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `meetings` |
| Schemas | `academia` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `anthropic-tool`, `cors`, `logger` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `detalhe`, `error`, `motivo`, `ok`, `skipped`, `status` |
| Status HTTP | `300`, `400`, `401`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/academia/useAcademiaAta.ts` |


#### `generate-academia-relatorio`

**Arquivo:** `supabase/functions/generate-academia-relatorio/index.ts` · 403 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-academia-relatorio`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Rascunha o relatório do diagnóstico da Academia a partir das notas.
> 
> DIVISÃO DE TRABALHO, e ela é o ponto: as NOTAS vêm prontas do banco
> (`academia.diagnostico_bloco_scores`, calculadas quando o aluno conclui) e a
> classificação em faixas é conta fixa. A IA não soma, não calcula média e não
> decide se 2,4 é "frágil" ou "crítico" — ela escreve a LEITURA daquilo. Deixar
> número por conta do modelo é como dois relatórios do mesmo 2,4 saírem
> diferentes, e o aluno que comparar com um colega vê incoerência.
> 
> O molde é o da devolutiva do Vanguard (`generate-ai-report`), com o escopo
> cortado para cinco seções — as outras oito de lá dependem de material que a
> Academia não tem: várias pessoas respondendo, perguntas que se cruzam,
> comparação entre a visão do dono e a do time.
> 
> Nasce SEMPRE como rascunho. Quem libera é gente — mesma regra das atas.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `force` | — | — |  |
| `sessao_id` | — | — |  |
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `diagnostico_bloco_scores`, `diagnostico_blocos`, `diagnostico_sessoes`, `profiles` |
| Schemas | `academia` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `anthropic-tool`, `cors`, `logger` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `detalhe`, `error`, `motivo`, `ok`, `skipped`, `status` |
| Status HTTP | `300`, `400`, `401`, `403`, `404`, `409`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/academia/useAcademiaRelatorio.ts` |


#### `generate-ai-report`

**Arquivo:** `supabase/functions/generate-ai-report/index.ts` · 1127 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-ai-report`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `company_id` | — | — |  |
| `consulting_session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `company_contacts`, `company_data`, `consulting_sessions`, `diagnostic_answers`, `diagnostic_sessions`, `user_roles_v2` |
| Schemas | `shared`, `vanguard` |
| Buckets de Storage | `diagnostic-materials` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `ai_insights`, `details`, `error`, `max_tokens`, `messages`, `model`, `success`, `system`, `tool_choice`, `tools` |
| Status HTTP | `200`, `400`, `401`, `403`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useReportGeneration.ts` |


#### `generate-brand-audit-report`

**Arquivo:** `supabase/functions/generate-brand-audit-report/index.ts` · 821 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-brand-audit-report`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `action` | — | — |  |
| `brand_audit_session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `brand_audit_sessions`, `companies`, `profiles`, `user_roles_v2` |
| Schemas | `shared`, `vanguard` |
| RPCs | `merge_brand_audit_phase` |
| Buckets de Storage | `diagnostic-materials` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `max_tokens`, `messages`, `model`, `system` |
| Chamada pelo front (invoke direto) | `src/hooks/useBrandAudit.ts` |


#### `generate-core-ata`

**Arquivo:** `supabase/functions/generate-core-ata/index.ts` · 441 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-ata`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Drafts a CORE meeting ATA from a `core.meetings` transcript using Claude,
> and stores it as a `core.artifacts` row (artifact_type='ata_quinzenal',
> status='draft', source_meeting_id=<meeting>). Mirrors the Vanguard
> `generate-meeting-ata` shape, adapted to the CORE schema + the 5-section
> CORE ATA content.
> 
> Generation is automatic: the `core-poll-meeting-transcripts` cron poller
> calls this in batch mode (no body) after pulling transcripts. A single
> meeting can also be (re)generated with `{ meeting_id }`.
> 
> Auth: service-role token (poller) OR a staff user JWT
> (admin/director/consultant/cs). verify_jwt=false in config.toml so the
> service-role Bearer from the poller isn't rejected by the gateway.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `force` | — | — |  |
| `meeting_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `engagements`, `meetings`, `user_roles_v2` |
| Schemas | `core`, `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `generated`, `max_tokens`, `messages`, `model`, `processed`, `results`, `system` |
| Status HTTP | `200`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useRegenerateCoreAta.ts` |


#### `generate-core-blueprint`

**Arquivo:** `supabase/functions/generate-core-blueprint/index.ts` · 236 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-blueprint`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Agent — Blueprint da Área CORE (Fase 4, por pilar).
> Produces: BlueprintReport stored as artifact `blueprint_report` tagged with pilar.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | — | — |  |
| `pilar` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `details`, `error`, `max_tokens`, `messages`, `model`, `report`, `success`, `system`, `wrapper` |
| Status HTTP | `400`, `401`, `403`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `generate-core-diagnostico`

**Arquivo:** `supabase/functions/generate-core-diagnostico/index.ts` · 841 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-diagnostico`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Agent — Diagnóstico Estrutural CORE (Fase 2) — deck de 15 slides.
> 
> Reads: entrevistas (dono + líderes), matriz_coerencia, matriz_validacao,
> matriz_justificativa, checklist_maturidade, diagnostico_estrutural
> (rascunho do consultor), matriz_decisao + subcriterio_scores (evidência).
> Produces: DiagnosticoEstruturalReport (wrapper version 2) persistido como
> artifact 'diagnostico_estrutural_report'.
> 
> COMO ESTE GERADOR NÃO QUEBRA:
>   1. Tool-use forçado com streaming (anthropic-tool.ts) — sem regex em
>      prosa, sem timeout de wall-clock em geração longa.
>   2. Schema zod estrito valida TUDO após o parse: contagens exatas,
>      permutação dos pilares, aritmética das perdas, faixas do cronograma,
>      destaque contido na frase.
>   3. Falhou a validação → uma passada de reparo com os erros anexados.
>      Falhou de novo → 502 com o detalhe, nunca artifact meio-quebrado.
>   4. Capa e todo número de score são montados AQUI (banco), não pela IA.
>      A matriz entra no prompt só como amarra de leitura.

**Entrada** (schema zod):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `titulo` | z.string().min(8).max(90) | sim |  |
| `texto` | z.string().min(120).max(900) | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements`, `matriz_decisao`, `profiles`, `subcriterio_scores` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `anthropic-tool`, `core-consultores/index`, `core-doc-context`, `cors`, `diagnostico-seed` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `accepted`, `error`, `status` |
| Status HTTP | `202`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/core/diagnostico/DiagnosticoReportCard.tsx` |


#### `generate-core-mapa-decisao`

**Arquivo:** `supabase/functions/generate-core-mapa-decisao/index.ts` · 304 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-mapa-decisao`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Agent — Mapa de Decisão CORE (Fase 3).
> Reads: diagnostico_estrutural_report, matriz_priorizacao, mapa_decisao (rascunho),
>        engagement_participants.
> Produces: MapaDecisaoReport JSON stored as artifact `mapa_decisao_report`.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagement_participants`, `engagements`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `priorizacao-seed` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `details`, `error`, `max_tokens`, `messages`, `model`, `report`, `success`, `system`, `wrapper` |
| Status HTTP | `400`, `401`, `403`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/pages/core/engagements/fase3/PriorizacaoPage.tsx` |


#### `generate-core-okr`

**Arquivo:** `supabase/functions/generate-core-okr/index.ts` · 341 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-okr`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Agent — OKR CORE (Fase 4, por pilar).
> Produces: OKRReport stored as artifact `okr_report` tagged with pilar.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | — | — |  |
| `pilar` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `arquitetura-seed`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `accepted`, `error`, `max_tokens`, `messages`, `model`, `status`, `system` |
| Status HTTP | `202`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/core/ArquiteturaClienteView.tsx`, `src/pages/core/engagements/fase4/ArquiteturaPage.tsx` |


#### `generate-core-pestel-completo`

**Arquivo:** `supabase/functions/generate-core-pestel-completo/index.ts` · 311 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-pestel-completo`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Agent — Análise PESTEL Completa (Fase 7 — Consolidação).
> 
> Lê: empresa (segmento), diagnóstico estrutural (sumário, contradições, causa
> raiz), mapa de decisão, blueprints (estado atual/alvo), relatório final se
> já existir, KPIs e medições. Produz: PestelCompletoReport com os metadados
> que a tela de Consolidação renderiza por dimensão (título, tipo de impacto,
> horizonte, controle, relevância 1-5, fator crítico) e as fontes citadas.
> Persistido como artifact `pestel_completo_report`.
> 
> Mesmo desenho do generate-core-relatorio-final: tool-use + zod + reparo +
> geração em background.

**Entrada** (schema zod):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `id` | z.enum(DIMENSOES) | sim |  |
| `label` | z.string().min(4).max(30) | sim |  |
| `titulo` | z.string().min(40).max(170) | sim |  |
| `panorama` | z.string().min(300).max(1100) | sim |  |
| `fatores_relevantes` | z.array(z.string().min(20).max(200)).min(2).max(5) | sim |  |
| `riscos` | z.array(z.string().min(60).max(320)).min(2).max(4) | sim |  |
| `oportunidades` | z.array(z.string().min(60).max(320)).min(2).max(4) | sim |  |
| `impacto_no_negocio` | z.enum(["baixo", "medio", "alto"]) | sim |  |
| `tipo_impacto` | z.enum(["ameaca", "oportunidade", "duplo"]) | sim |  |
| `horizonte` | z.enum(["imediato", "medio_prazo", "estrutural"]) | sim |  |
| `controle` | z.enum(["baixo", "medio", "alto"]) | sim |  |
| `relevancia` | z.number().int().min(1).max(5) | sim |  |
| `fator_critico` | z.string().min(40).max(180) | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements`, `kpi_measurements`, `matriz_decisao`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `anthropic-tool`, `cors` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `accepted`, `error`, `status` |
| Status HTTP | `202`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `generate-core-plano-16-semanas`

**Arquivo:** `supabase/functions/generate-core-plano-16-semanas/index.ts` · 351 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-plano-16-semanas`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Agent — Plano de 16 Semanas CORE (Fase 4, por pilar).
> Produces: Plano16SemanasReport stored as artifact `plano_16_semanas_report`.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cycle_id` | — | — |  |
| `pilar` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagement_participants`, `engagements`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `arquitetura-seed`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `accepted`, `error`, `messages`, `model`, `status`, `system` |
| Status HTTP | `202`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/core/ArquiteturaClienteView.tsx`, `src/pages/core/engagements/fase4/ArquiteturaPage.tsx` |


#### `generate-core-relatorio-evolucao`

**Arquivo:** `supabase/functions/generate-core-relatorio-evolucao/index.ts` · 331 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-relatorio-evolucao`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Agent — Relatório de Evolução Mensal (Execução Guiada · Controle).
> 
> Lê: fichas de KPI + medições, progresso do Plano de 16 Semanas, atas
> quinzenais, registro de reuniões e OKRs do ciclo.
> Produz: RelatorioEvolucaoReport persistido como artifact
> `relatorio_evolucao_report` (status "approved" — o consultor revisa e
> aprova no console). O relatório é mensal e não mexe na fase: o gate da
> Execução Guiada é a conclusão marcada pelo consultor (migração
> 20261009120000).
> Com `publicar: true` (botão "Atualizar relatório" do card do cliente) a
> versão nova já sai "signed" em nome de quem clicou, substituindo a anterior.
> 
> COMO NÃO QUEBRA (mesmo desenho do generate-core-relatorio-final):
>   1. Tool-use forçado com streaming — sem regex em prosa.
>   2. Schema zod valida a saída; falhou → uma passada de reparo.
>   3. Todo número é montado AQUI (banco), via _shared/evolucao-fontes.ts:
>      tabela de KPIs (ficha + última medição + tendência), contadores de
>      ação e período. A IA escreve só a prosa.
>   4. Geração em background (`waitUntil`) — a resposta sai `{accepted}` e a
>      UI acompanha pelo artifact (generated_at novo a cada geração).

**Entrada** (schema zod):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `resumo_executivo` | z.string().min(250).max(1200) | sim |  |
| `pontos_de_atencao` | z.array(z.string().min(20).max(240)).min(1).max(6) | sim |  |
| `decisoes_do_periodo` | z.array(z.string().min(15).max(240)).max(8) | sim |  |
| `agenda_proximas_semanas` | z.array(z.string().min(15).max(200)).min(2).max(8) | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements`, `kpi_measurements`, `plan_action_progress`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `anthropic-tool`, `cors`, `evolucao-fontes` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `accepted`, `error`, `status` |
| Status HTTP | `202`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/core/console/ConsoleFaseAcoes.tsx`, `src/pages/core/engagements/fase6/ControlePage.tsx` |


#### `generate-core-relatorio-final`

**Arquivo:** `supabase/functions/generate-core-relatorio-final/index.ts` · 430 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-core-relatorio-final`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Agent — Relatório Final CORE / Parecer Executivo (Fase 6 — Consolidação).
> 
> Lê: matriz de decisão, os dois checklists de maturidade (início e
> reaplicação), fichas de KPI + medições, OKRs, plano de 16 semanas (progresso),
> atas quinzenais, relatório de evolução, direcionamento,
> avaliações de liderança, NPS, e a prosa dos relatórios anteriores
> (diagnóstico, mapa de decisão, blueprints).
> Produz: RelatorioFinalReport (com as seções do Parecer Executivo) persistido
> como artifact `relatorio_final_report`.
> 
> COMO NÃO QUEBRA (mesmo desenho do generate-core-diagnostico):
>   1. Tool-use forçado com streaming — sem regex em prosa.
>   2. Schema zod valida a saída; falhou → uma passada de reparo.
>   3. Todo número de score é montado AQUI (banco), não pela IA: os scores
>      por pilar e o comparativo inicial × final entram deterministicamente;
>      a IA escreve só a leitura de cada pilar.
>   4. Geração em background (`waitUntil`) — a resposta sai `{accepted}` e a
>      UI acompanha pelo artifact.

**Entrada** (schema zod):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `sumario_executivo` | z.string().min(300).max(1500) | sim |  |
| `jornada_do_ciclo` | z.string().min(300).max(1800) | sim |  |
| `estado_inicial` | z.object({ | sim |  |
| `resumo` | z.string().min(120).max(700) | sim |  |
| `principais_gargalos` | z.array(z.string().min(15).max(200)).min(2).max(6) | sim |  |
| `estado_final` | z.object({ | sim |  |
| `resumo` | z.string().min(120).max(700) | sim |  |
| `conquistas` | z.array(z.string().min(30).max(240)).min(3).max(10) | sim |  |
| `kr` | z.string().min(10).max(220) | sim |  |
| `baseline` | z.string().max(40) | sim |  |
| `alvo` | z.string().max(40) | sim |  |
| `resultado` | z.string().max(60) | sim |  |
| `status` | z.enum(["atingido", "parcial", "nao_atingido"]) | sim |  |
| `aprendizados` | z.array(z.string().min(30).max(260)).min(3).max(8) | sim |  |
| `recomendacoes_proximo_ciclo` | z.array(z.string().min(20).max(200)).min(3).max(8) | sim |  |
| `conclusao` | z.string().min(150).max(900) | sim |  |
| `pendencias` | z.array(z.string().min(40).max(320)).min(2).max(6) | sim |  |
| `leitura_do_consultor` | z.array(z.string().min(250).max(900)).min(3).max(6) | sim |  |
| `recomendacao_proximo_ciclo` | z.object({ | sim |  |
| `pilares_candidatos` | z.object({ | sim |  |
| `titulo` | z.string().min(8).max(110) | sim |  |
| `texto` | z.string().min(150).max(900) | sim |  |
| `criterios_entrada` | z.array(z.string().min(20).max(200)).min(3).max(6) | sim |  |
| `fora_do_escopo` | z.array(z.string().min(20).max(220)).min(2).max(6) | sim |  |
| `condicao_de_risco` | z.string().min(200).max(900) | sim |  |
| `posicionamento_final` | z.string().min(120).max(500) | sim |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `artifacts`, `companies`, `cycles`, `engagements`, `kpi_measurements`, `matriz_decisao`, `meetings`, `nps_responses`, `plan_action_progress`, `profiles` |
| Schemas | `core`, `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `anthropic-tool`, `cors` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `accepted`, `error`, `status` |
| Status HTTP | `202`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/core/console/ConsoleFaseAcoes.tsx` |


#### `generate-executive-report`

**Arquivo:** `supabase/functions/generate-executive-report/index.ts` · 327 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-executive-report`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `consulting_session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `consulting_sessions`, `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `details`, `error`, `executive_report`, `max_tokens`, `messages`, `model`, `success`, `system` |
| Status HTTP | `200`, `400`, `401`, `403`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useReportGeneration.ts` |


#### `generate-implementation-timeline`

**Arquivo:** `supabase/functions/generate-implementation-timeline/index.ts` · 357 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-implementation-timeline`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `consulting_session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `consulting_sessions`, `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `details`, `error`, `implementation_timeline`, `max_tokens`, `messages`, `model`, `success`, `system` |
| Status HTTP | `200`, `400`, `401`, `403`, `404`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useReportGeneration.ts` |


#### `generate-meeting-ata`

**Arquivo:** `supabase/functions/generate-meeting-ata/index.ts` · 279 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-meeting-ata`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `session_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `consulting_sessions`, `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `processed`, `results`, `system` |
| Status HTTP | `200`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useSessionAtas.ts` |


#### `generate-mini-quiz-gap-insights`

**Arquivo:** `supabase/functions/generate-mini-quiz-gap-insights/index.ts` · 271 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/generate-mini-quiz-gap-insights`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS

**Entrada** (interface RequestBody):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `pilares` | PilarInput[] | sim |  |
| `lead` | LeadContext | não |  |

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `system`, `tool_choice`, `tools` |
| Status HTTP | `200`, `400`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/mini-quiz/MiniDevolutiva.tsx` |


#### `get-gcal-busy`

**Arquivo:** `supabase/functions/get-gcal-busy/index.ts` · 108 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/get-gcal-busy`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> get-gcal-busy — AUTHENTICATED (verify_jwt=false; bearer verificado in-function).
> 
> Expõe pro frontend as "busy ranges" do Google Calendar pessoal de um
> conjunto de usuários, pra que a agregação de disponibilidade do Vanguard
> (`useAggregatedAvailability`) consiga esconder slots em que o consultor
> está ocupado. O frontend não pode ler `staff_profiles.google_refresh_token`
> (segredo server-side), então essa função fina embrulha `fetchGCalBusyMap`.
> 
> Retorna só o par {start,end} de cada evento Busy — nunca título/descrição.
> Eventos marcados como "Livre" (transparency=transparent) já são ignorados
> por `fetchGCalBusyMap`.
> 
> Autorização (pra não virar oráculo de free/busy sobre qualquer interno):
>   - staff interno (`is_internal_staff`) → pode consultar qualquer user_id.
>   - cliente → só user_ids que sejam `consultant` (mesmo conjunto que o
>     frontend já enxerga via `shared.user_roles_v2`). Qualquer id fora
>     disso → 403.
> 
> Payload: { user_ids: string[], from_iso: string, to_iso: string }
> Retorno: { busy: { [user_id]: Array<{ start: string; end: string }> } }

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `from_iso` | — | — |  |
| `to_iso` | — | — |  |
| `user_ids` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `user_roles_v2` |
| Schemas | `shared` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `gcal-busy` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/useAggregatedAvailability.tsx` |


#### `get-panda-video`

**Arquivo:** `supabase/functions/get-panda-video/index.ts` · 85 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/get-panda-video`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors` |
| APIs externas | `api-v2.pandavideo.com.br` |
| Env vars | `PANDA_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `duration`, `duration_seconds`, `error`, `thumbnail`, `title` |
| Status HTTP | `200`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `google-calendar-auth`

**Arquivo:** `supabase/functions/google-calendar-auth/index.ts` · 233 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/google-calendar-auth` · métodos tratados: `GET`, `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `origin` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `staff_profiles` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `accounts.google.com`, `brllabs.com.br`, `oauth2.googleapis.com`, `www.googleapis.com` |
| Env vars | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `auth_url`, `error`, `origin`, `uid` |
| Status HTTP | `200`, `302`, `401`, `405` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/core/useConnectGoogleCalendar.ts` |


#### `google-calendar-webhook`

**Arquivo:** `supabase/functions/google-calendar-webhook/index.ts` · 84 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/google-calendar-webhook`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `calendar_webhook_logs` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `full_sync`, `team_member_id` |
| Status HTTP | `200` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `gsengage-sync`

**Arquivo:** `supabase/functions/gsengage-sync/index.ts` · 625 linhas · **Produto:** GS Engage

**URL:** `POST /functions/v1/gsengage-sync`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Periodic job (pg_cron) that bridges Clint → GS Engage (AI SDR):
> 
>   1. PUSH     — new deals in the Clint IA GROWTH origin are created as leads
>                 in a GS Engage cadence, starting a prospection.
>   2. PROGRESS — polls the two GS signals that have NO webhook (an inbound
>                 reply, and the EXHAUSTED terminal state) and mirrors them
>                 onto the Clint card.
> 
> Everything GS *does* emit a webhook for is handled by gsengage-webhook.
> 
> Deliberately separate from clint-poll. That function feeds the comercial
> WhatsApp group and shares one send budget across its work; folding GS pushes
> into it would let a GS Engage outage throttle WhatsApp lead delivery. The
> cost of separation is one extra Clint read per tick.
> 
> Cursor: gsengage_sync_state.last_seen_created_at + seen_deal_ids, identical
> in shape to clint_sync_state. Idempotency gate: the gsengage_synced_leads
> primary key (one row per Clint deal).

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `gsengage_sync_state`, `gsengage_synced_leads` |
| RPCs | `gsengage_sync_acquire` |
| Módulos `_shared` | `clint`, `cors`, `gsengage`, `gsengage-mapping`, `logger` |
| Env vars | `CLINT_API_KEY`, `GSENGAGE_API_KEY`, `GSENGAGE_RESPONSIBLE_ID`, `GSENGAGE_SYNC_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | — |


#### `gsengage-webhook`

**Arquivo:** `supabase/functions/gsengage-webhook/index.ts` · 373 linhas · **Produto:** GS Engage

**URL:** `POST /functions/v1/gsengage-webhook` · métodos tratados: `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Receives GS Engage (AI SDR) events and mirrors them onto the Clint card in
> the IA GROWTH pipeline, so the comercial team tracks AI progress on the board
> they already use.
> 
> Registered via POST https://api.gsengage.com/api/v1/webhooks?apiKey=…
>   { "name": "BRL Vanguard", "url": "<this function>",
>     "events": ["prospection.started","prospection.won","prospection.lost",
>                "prospection.handover","activity.finished","call.transcribed"] }
> The response carries `secret` — it is returned ONLY on creation. Store it as
> GSENGAGE_WEBHOOK_SECRET immediately or the webhook must be recreated.
> 
> SIGNATURE: GS signs each delivery with HMAC-SHA256 over the RAW body, but
> does NOT publish the header name — their own guide says "substitua pelo nome
> exato do cabeçalho de assinatura". We scan a candidate list; when no
> candidate matches we log the header NAMES (never values) and record the
> delivery WITHOUT applying it, so an unverified payload can never move a card.
> Pin the real name in SIGNATURE_HEADER_CANDIDATES once the first live
> delivery reveals it.
> 
> Needs `[functions.gsengage-webhook] verify_jwt = false` in config.toml —
> without it the gateway rejects the call before CORS headers are attached and
> it surfaces in the browser as a phantom "CORS error".

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `gsengage_synced_leads`, `gsengage_webhook_deliveries` |
| Módulos `_shared` | `clint`, `cors`, `gsengage`, `gsengage-mapping`, `logger` |
| Env vars | `CLINT_API_KEY`, `GSENGAGE_API_KEY`, `GSENGAGE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | — |


#### `invite-core-leader`

**Arquivo:** `supabase/functions/invite-core-leader/index.ts` · 206 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/invite-core-leader`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Invite a CORE leader to an engagement.
> 
> Authorization: the caller must be the OWNER of the engagement, OR be
> internal staff. Non-owner, non-staff callers are rejected.
> 
> Flow:
>   1. Validate caller & authorize.
>   2. Send Supabase Auth invite by email (creates auth.users row + dispatches email).
>   3. Upsert shared.profiles row tied to the owner's company.
>   4. Upsert core.engagement_participants row with pilar_responsavel.
> 
> All writes use service_role to bypass RLS deliberately — the authorization
> gate is the explicit checks above, not RLS.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `cargo` | — | — |  |
| `email` | — | — |  |
| `engagement_id` | — | — |  |
| `full_name` | — | — |  |
| `pilar_responsavel` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `engagement_participants`, `engagements` |
| Schemas | `core` |
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `bootstrap-account`, `cors` |
| Env vars | `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/core/useParticipants.ts` |


#### `invite-user`

**Arquivo:** `supabase/functions/invite-user/index.ts` · 188 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/invite-user`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `company_id` | — | — |  |
| `email` | — | — |  |
| `full_name` | — | — |  |
| `role` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `company_contacts`, `profiles`, `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `entitlements`, `logger`, `sentry` |
| APIs externas | `brlvanguard.lovable.app` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `message`, `success`, `user_id` |
| Status HTTP | `200`, `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `list-course-videos`

**Arquivo:** `supabase/functions/list-course-videos/index.ts` · 147 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/list-course-videos`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Lista o que já está publicado no Panda Video e no AlpaClass, para o admin
> ESCOLHER um vídeo em vez de precisar saber o ID de cor.
> 
> Proxy puro das duas APIs, product-agnostic como `get-panda-video`: serve as
> boas-vindas da Academia, o "Adicionar aula" da trilha e o que vier depois. Não
> grava nada — quem grava é a tela que chamou.
> 
> Auth: bearer + is_internal_staff, o mesmo critério de `get-panda-video`, que é
> a função irmã desta.
> Sem o `import "jsr:@supabase/functions-js/edge-runtime.d.ts"` que as outras
> functions trazem: ele só existe para tipar o global `EdgeRuntime` (que esta
> não usa) e arrasta uma cadeia de tipos que hoje quebra o `deno check` num
> `npm:openai` não resolvido. Sem ele, esta função é type-checkável de verdade.
> esm.sh, e não `jsr:`: é a convenção do CLAUDE.md, e o specifier do JSR
> arrasta dependências npm que não resolvem aqui — `deno check` morre nelas
> antes de olhar este arquivo.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |
| `source` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `is_internal_staff` |
| Módulos `_shared` | `cors`, `course-video-catalog` |
| APIs externas | `api-v2.pandavideo.com.br`, `app.alpaclass.com` |
| Env vars | `ALPACLASS_API_KEY`, `PANDA_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `grupos`, `source`, `videos` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useCourseVideoCatalog.ts` |


#### `maestro-activity-atrito-jornada`

**Arquivo:** `supabase/functions/maestro-activity-atrito-jornada/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-atrito-jornada`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/AtritoJornadaActivity.tsx` |


#### `maestro-activity-audit-10d`

**Arquivo:** `supabase/functions/maestro-activity-audit-10d/index.ts` · 284 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-audit-10d`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `scores` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/BrandingAudit10DActivity.tsx` |


#### `maestro-activity-blueprint-automacao`

**Arquivo:** `supabase/functions/maestro-activity-blueprint-automacao/index.ts` · 77 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-blueprint-automacao`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/BlueprintAutomacaoActivity.tsx` |


#### `maestro-activity-brand-book`

**Arquivo:** `supabase/functions/maestro-activity-brand-book/index.ts` · 279 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-brand-book`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/BrandBookActivity.tsx` |


#### `maestro-activity-brand-story`

**Arquivo:** `supabase/functions/maestro-activity-brand-story/index.ts` · 167 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-brand-story`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/BrandStoryActivity.tsx` |


#### `maestro-activity-cac-ltv`

**Arquivo:** `supabase/functions/maestro-activity-cac-ltv/index.ts` · 222 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-cac-ltv`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/CacLtvActivity.tsx` |


#### `maestro-activity-calendario-conteudo`

**Arquivo:** `supabase/functions/maestro-activity-calendario-conteudo/index.ts` · 195 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-calendario-conteudo`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `canal` | — | — |  |
| `empresa` | — | — |  |
| `frequencia` | — | — |  |
| `produto_principal` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/CalendarioConteudoActivity.tsx` |


#### `maestro-activity-churn-retencao`

**Arquivo:** `supabase/functions/maestro-activity-churn-retencao/index.ts` · 214 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-churn-retencao`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ChurnRetencaoActivity.tsx` |


#### `maestro-activity-cinco-formas`

**Arquivo:** `supabase/functions/maestro-activity-cinco-formas/index.ts` · 185 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-cinco-formas`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `formas` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/FiveFormsActivity.tsx` |


#### `maestro-activity-eisenhower`

**Arquivo:** `supabase/functions/maestro-activity-eisenhower/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-eisenhower`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/EisenhowerActivity.tsx` |


#### `maestro-activity-golden-circle`

**Arquivo:** `supabase/functions/maestro-activity-golden-circle/index.ts` · 139 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-golden-circle`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/GoldenCircleActivity.tsx` |


#### `maestro-activity-governanca-ia`

**Arquivo:** `supabase/functions/maestro-activity-governanca-ia/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-governanca-ia`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/GovernancaIaActivity.tsx` |


#### `maestro-activity-iceberg-mapping`

**Arquivo:** `supabase/functions/maestro-activity-iceberg-mapping/index.ts` · 209 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-iceberg-mapping`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `elements` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/IcebergMappingActivity.tsx` |


#### `maestro-activity-impacto-branding`

**Arquivo:** `supabase/functions/maestro-activity-impacto-branding/index.ts` · 161 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-impacto-branding`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `nicho` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json`, `profile` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ImpactoBrandingActivity.tsx` |


#### `maestro-activity-jornada-cliente`

**Arquivo:** `supabase/functions/maestro-activity-jornada-cliente/index.ts` · 190 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-jornada-cliente`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `stages` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/JornadaClienteActivity.tsx` |


#### `maestro-activity-mapa-consciencia`

**Arquivo:** `supabase/functions/maestro-activity-mapa-consciencia/index.ts` · 107 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mapa-consciencia`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `nicho` | — | — |  |
| `scores` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/MapaConscienciaActivity.tsx` |


#### `maestro-activity-mapa-objecoes`

**Arquivo:** `supabase/functions/maestro-activity-mapa-objecoes/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mapa-objecoes`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/MapaObjecoesActivity.tsx` |


#### `maestro-activity-maturidade-ia`

**Arquivo:** `supabase/functions/maestro-activity-maturidade-ia/index.ts` · 77 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-maturidade-ia`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/MaturidadeIaActivity.tsx` |


#### `maestro-activity-mission`

**Arquivo:** `supabase/functions/maestro-activity-mission/index.ts` · 164 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mission`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/GoldenCircleActivity.tsx`, `src/components/maestro/activities/MissionStatementActivity.tsx` |


#### `maestro-activity-mkt-canais-midia`

**Arquivo:** `supabase/functions/maestro-activity-mkt-canais-midia/index.ts` · 155 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-canais-midia`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `empresa` | — | — |  |
| `publico` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/CanaisMidiaActivity.tsx` |


#### `maestro-activity-mkt-dashboard`

**Arquivo:** `supabase/functions/maestro-activity-mkt-dashboard/index.ts` · 133 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-dashboard`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `empresa` | — | — |  |
| `ticket_medio` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/DashboardMktActivity.tsx` |


#### `maestro-activity-mkt-diagnostico-empresario`

**Arquivo:** `supabase/functions/maestro-activity-mkt-diagnostico-empresario/index.ts` · 166 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-diagnostico-empresario`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `answers` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/DiagnosticoEmpresarioActivity.tsx` |


#### `maestro-activity-mkt-email-nutricao`

**Arquivo:** `supabase/functions/maestro-activity-mkt-email-nutricao/index.ts` · 147 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-email-nutricao`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `empresa` | — | — |  |
| `produto` | — | — |  |
| `publico` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/EmailNutricaoActivity.tsx` |


#### `maestro-activity-mkt-ia-anuncios`

**Arquivo:** `supabase/functions/maestro-activity-mkt-ia-anuncios/index.ts` · 143 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-ia-anuncios`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `empresa` | — | — |  |
| `produto` | — | — |  |
| `publico` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json`, `profile` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `missing_prereqs`, `submission` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/IaAnunciosActivity.tsx` |


#### `maestro-activity-mkt-isca-digital`

**Arquivo:** `supabase/functions/maestro-activity-mkt-isca-digital/index.ts` · 176 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-isca-digital`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `user_roles_v2` |
| Schemas | `maestro`, `shared` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/IscaDigitalActivity.tsx` |


#### `maestro-activity-mkt-stack-marketing`

**Arquivo:** `supabase/functions/maestro-activity-mkt-stack-marketing/index.ts` · 160 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-stack-marketing`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `empresa` | — | — |  |
| `produto_principal` | — | — |  |
| `publico_descrito` | — | — |  |
| `ticket_medio` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/StackMarketingActivity.tsx` |


#### `maestro-activity-mkt-swot`

**Arquivo:** `supabase/functions/maestro-activity-mkt-swot/index.ts` · 305 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-mkt-swot`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/SwotMarketingActivity.tsx` |


#### `maestro-activity-oferta-irresistivel`

**Arquivo:** `supabase/functions/maestro-activity-oferta-irresistivel/index.ts` · 167 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-oferta-irresistivel`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `dor_principal` | — | — |  |
| `produto` | — | — |  |
| `publico` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `user_roles_v2` |
| Schemas | `maestro`, `shared` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/OfertaIrresistivelActivity.tsx` |


#### `maestro-activity-organograma`

**Arquivo:** `supabase/functions/maestro-activity-organograma/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-organograma`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `notes`, `roles`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/OrganogramaActivity.tsx` |


#### `maestro-activity-perfil-pessoal`

**Arquivo:** `supabase/functions/maestro-activity-perfil-pessoal/index.ts` · 179 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-perfil-pessoal`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/PerfilPessoalActivity.tsx` |


#### `maestro-activity-persona`

**Arquivo:** `supabase/functions/maestro-activity-persona/index.ts` · 189 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-persona`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/PersonaActivity.tsx` |


#### `maestro-activity-personalidade`

**Arquivo:** `supabase/functions/maestro-activity-personalidade/index.ts` · 149 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-personalidade`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/PersonalidadeActivity.tsx` |


#### `maestro-activity-playbook-diagnostico`

**Arquivo:** `supabase/functions/maestro-activity-playbook-diagnostico/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-playbook-diagnostico`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/PlaybookDiagnosticoActivity.tsx` |


#### `maestro-activity-posicionamento`

**Arquivo:** `supabase/functions/maestro-activity-posicionamento/index.ts` · 184 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-posicionamento`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/PosicionamentoActivity.tsx` |


#### `maestro-activity-prompt-estruturado`

**Arquivo:** `supabase/functions/maestro-activity-prompt-estruturado/index.ts` · 189 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-prompt-estruturado`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/PromptEstruturadoActivity.tsx` |


#### `maestro-activity-prompt-initial`

**Arquivo:** `supabase/functions/maestro-activity-prompt-initial/index.ts` · 173 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-prompt-initial`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `prompt` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/PromptEstruturadoActivity.tsx`, `src/components/maestro/activities/PromptInicialActivity.tsx` |


#### `maestro-activity-proxima-contratacao`

**Arquivo:** `supabase/functions/maestro-activity-proxima-contratacao/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-proxima-contratacao`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ProximaContratacaoActivity.tsx` |


#### `maestro-activity-radar-gargalos`

**Arquivo:** `supabase/functions/maestro-activity-radar-gargalos/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-radar-gargalos`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/RadarGargalosActivity.tsx` |


#### `maestro-activity-raio-x-pipeline`

**Arquivo:** `supabase/functions/maestro-activity-raio-x-pipeline/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-raio-x-pipeline`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/RaioXPipelineActivity.tsx` |


#### `maestro-activity-regua-cadencia`

**Arquivo:** `supabase/functions/maestro-activity-regua-cadencia/index.ts` · 109 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-regua-cadencia`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ReguaCadenciaActivity.tsx` |


#### `maestro-activity-regua-pos-venda`

**Arquivo:** `supabase/functions/maestro-activity-regua-pos-venda/index.ts` · 133 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-regua-pos-venda`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `produto` | — | — |  |
| `ticket_medio` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `missing_prereqs`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ReguaPosVendaActivity.tsx` |


#### `maestro-activity-sla-mkt-vendas`

**Arquivo:** `supabase/functions/maestro-activity-sla-mkt-vendas/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-sla-mkt-vendas`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/SlaMktVendasActivity.tsx` |


#### `maestro-activity-time-comercial`

**Arquivo:** `supabase/functions/maestro-activity-time-comercial/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-time-comercial`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/TimeComercialActivity.tsx` |


#### `maestro-activity-tom-de-voz`

**Arquivo:** `supabase/functions/maestro-activity-tom-de-voz/index.ts` · 138 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-tom-de-voz`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/TomDeVozActivity.tsx` |


#### `maestro-activity-touchpoints`

**Arquivo:** `supabase/functions/maestro-activity-touchpoints/index.ts` · 165 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-touchpoints`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `nicho` | — | — |  |
| `selected` | Record&lt;string | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/TouchpointsActivity.tsx` |


#### `maestro-activity-valores`

**Arquivo:** `supabase/functions/maestro-activity-valores/index.ts` · 230 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-valores`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `palavras_chave` | — | — |  |
| `valores` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/GoldenCircleActivity.tsx`, `src/components/maestro/activities/ValuesActivity.tsx` |


#### `maestro-activity-vendas-icp`

**Arquivo:** `supabase/functions/maestro-activity-vendas-icp/index.ts` · 110 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-vendas-icp`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ICPActivity.tsx`, `src/pages/maestro/ScriptVendasPage.tsx` |


#### `maestro-activity-vendas-script`

**Arquivo:** `supabase/functions/maestro-activity-vendas-script/index.ts` · 121 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-vendas-script`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json`, `profile` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ScriptVendasActivity.tsx` |


#### `maestro-activity-vendedor-ideal`

**Arquivo:** `supabase/functions/maestro-activity-vendedor-ideal/index.ts` · 101 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-vendedor-ideal`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/VendedorIdealActivity.tsx` |


#### `maestro-activity-vision`

**Arquivo:** `supabase/functions/maestro-activity-vision/index.ts` · 173 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-vision`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/GoldenCircleActivity.tsx`, `src/components/maestro/activities/VisionStatementActivity.tsx` |


#### `maestro-activity-zmot`

**Arquivo:** `supabase/functions/maestro-activity-zmot/index.ts` · 77 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-activity-zmot`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `maestro` |
| Módulos `_shared` | `activity-submission`, `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `submission` |
| Status HTTP | `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/activities/ZmotActivity.tsx` |


#### `maestro-admin-grant`

**Arquivo:** `supabase/functions/maestro-admin-grant/index.ts` · 259 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-admin-grant`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `paid_subscriptions`, `user_roles_v2` |
| Schemas | `maestro`, `shared` |
| RPCs | `find_user_id_by_email` |
| Módulos `_shared` | `cors`, `entitlements`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `code`, `created`, `email`, `error`, `magiclink`, `success`, `token_hash`, `user_id` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/maestro/admin/UsuariosAdminPage.tsx` |


#### `maestro-admin-update-user`

**Arquivo:** `supabase/functions/maestro-admin-update-user/index.ts` · 157 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-admin-update-user`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `email` | — | — |  |
| `password` | — | — |  |
| `userId` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `password`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `success` |
| Status HTTP | `200`, `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/maestro/admin/MaestroUserList.tsx` |


#### `maestro-checkin`

**Arquivo:** `supabase/functions/maestro-checkin/index.ts` · 177 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-checkin`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `day_number` | — | — |  |
| `method` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `checkins`, `event_config` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `distance_meters`, `error`, `max_meters`, `success`, `unlocked_days` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useMaestroAccess.ts` |


#### `maestro-enroll`

**Arquivo:** `supabase/functions/maestro-enroll/index.ts` · 382 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-enroll`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `companies`, `enrollment_events`, `event_enrollments`, `profiles`, `user_roles_v2` |
| Schemas | `maestro`, `shared` |
| Módulos `_shared` | `bootstrap-account`, `br-phone`, `cors`, `entitlements`, `password`, `revenue-brackets` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `created`, `email`, `error`, `event`, `link_type`, `step`, `token_hash`, `user_id`, `valid` |
| Status HTTP | `400`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/maestro/MaestroEnrollment.tsx` |


#### `maestro-google-reviews-analyze`

**Arquivo:** `supabase/functions/maestro-google-reviews-analyze/index.ts` · 434 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-google-reviews-analyze`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `action` | — | — |  |
| `analysis_id` | — | — |  |
| `dataset_id` | — | — |  |
| `maxReviews` | — | — |  |
| `placeId` | — | — |  |
| `placeName` | — | — |  |
| `placeUrl` | — | — |  |
| `query` | — | — |  |
| `run_id` | — | — |  |
| `searchQuery` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `google_reviews_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.apify.com` |
| Env vars | `APIFY_API_TOKEN`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useGoogleReviewsAnalysis.ts` |


#### `maestro-image-proxy`

**Arquivo:** `supabase/functions/maestro-image-proxy/index.ts` · 56 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-image-proxy`

**Auth:** gateway não valida (`verify_jwt = false`)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Status HTTP | `400`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `maestro-instagram-analyze`

**Arquivo:** `supabase/functions/maestro-instagram-analyze/index.ts` · 333 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-instagram-analyze`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `username` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `instagram_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.apify.com`, `www.instagram.com` |
| Env vars | `APIFY_API_TOKEN`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `directUrls`, `resultsLimit`, `resultsType`, `usernames` |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useInstagramAnalysis.ts` |


#### `maestro-instagram-feedback`

**Arquivo:** `supabase/functions/maestro-instagram-feedback/index.ts` · 350 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-instagram-feedback`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `analysis_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `instagram_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001`, `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `max_tokens`, `messages`, `model`, `system`, `tool_choice`, `tools` |
| Status HTTP | `429` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useInstagramAnalysis.ts` |


#### `maestro-linkedin-analyze`

**Arquivo:** `supabase/functions/maestro-linkedin-analyze/index.ts` · 355 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-linkedin-analyze`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `linkedin_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.apify.com`, `www.linkedin.com` |
| Env vars | `APIFY_API_TOKEN`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `profileUrls`, `startUrls`, `urls` |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useLinkedInAnalysis.ts` |


#### `maestro-linkedin-feedback`

**Arquivo:** `supabase/functions/maestro-linkedin-feedback/index.ts` · 349 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-linkedin-feedback`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `analysis_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `linkedin_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `max_tokens`, `messages`, `model`, `system`, `tool_choice`, `tools` |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useLinkedInAnalysis.ts` |


#### `maestro-planejamento`

**Arquivo:** `supabase/functions/maestro-planejamento/index.ts` · 1169 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-planejamento`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Planejamento — standalone capstone module surfaced on the Maestro dashboard.
> Generates a personalized 30-day implementation PDF from the student's
> attendee_profile + every submission + social analyses across Manuais 1-4.
> Not tied to any bloco; stored in activity_submissions with sentinel
> day/bloco values.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `google_reviews_analyses`, `instagram_analyses`, `linkedin_analyses`, `products`, `website_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `anthropic-tool`, `cors`, `profile` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `missing_prereqs`, `submission` |
| Status HTTP | `202`, `400`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/planejamento/PlanejamentoPanel.tsx`, `src/lib/maestro/planejamento-sources.ts`, `src/pages/hub/tabs/atividades/MaestroViewer.tsx` |


#### `maestro-playbook`

**Arquivo:** `supabase/functions/maestro-playbook/index.ts` · 858 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-playbook`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Playbook — standalone capstone module surfaced on the Maestro dashboard.
> Generates a comprehensive consolidation PDF that walks the student through
> everything they built across Manuais 1-4: 4 chapters, ~41 bloco entries,
> each with what-the-artifact-is, what-the-student-produced, and how-to-use.
> Not tied to any bloco; stored in activity_submissions with sentinel
> day/bloco values.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `google_reviews_analyses`, `instagram_analyses`, `linkedin_analyses`, `products`, `website_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `anthropic-tool`, `cors`, `profile` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `missing_prereqs`, `submission` |
| Status HTTP | `202`, `400`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/maestro/playbook/PlaybookPanel.tsx`, `src/lib/maestro/playbook-sources.ts`, `src/pages/hub/tabs/atividades/MaestroViewer.tsx` |


#### `maestro-tiktok-analyze`

**Arquivo:** `supabase/functions/maestro-tiktok-analyze/index.ts` · 383 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-tiktok-analyze`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `username` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `tiktok_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.apify.com`, `www.tiktok.com` |
| Env vars | `APIFY_API_TOKEN`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `profiles`, `resultsPerPage`, `shouldDownloadCovers`, `shouldDownloadSlideshowImages`, `shouldDownloadSubtitles`, `shouldDownloadVideos` |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useTikTokAnalysis.ts` |


#### `maestro-tiktok-feedback`

**Arquivo:** `supabase/functions/maestro-tiktok-feedback/index.ts` · 349 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-tiktok-feedback`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `analysis_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `tiktok_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `max_tokens`, `messages`, `model`, `system`, `tool_choice`, `tools` |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useTikTokAnalysis.ts` |


#### `maestro-validate-expectations`

**Arquivo:** `supabase/functions/maestro-validate-expectations/index.ts` · 87 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-validate-expectations`

**Auth:** gateway não valida (`verify_jwt = false`)

**Para que serve:**

> AI quality check on the "O que voce espera do Maestro?" textarea do
> onboarding — mirror of maestro-validate-pain-points, scoped to program
> expectations. Catches gibberish, placeholders ("teste", "asdf") and
> non-answers that pass the length check but offer no real expectation.
> 
> Fail-open: if Claude/network errors, return valid=true so a transient
> outage never blocks the onboarding.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `reason`, `valid` |
| Status HTTP | `200` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/pages/maestro/OnboardingPage.tsx` |


#### `maestro-validate-link`

**Arquivo:** `supabase/functions/maestro-validate-link/index.ts` · 740 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-validate-link`

**Auth:** gateway não valida (`verify_jwt = false`)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |
| `value` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors` |
| APIs externas | `api.apify.com`, `www.instagram.com`, `www.linkedin.com` |
| Env vars | `APIFY_API_TOKEN` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error` |
| Status HTTP | `400`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/atlas/AtlasEnrollment.tsx`, `src/pages/atlas/EditarDadosPage.tsx`, `src/pages/maestro/MaestroEnrollment.tsx`, `src/pages/salus/EditarDadosPage.tsx`, `src/pages/salus/SalusEnrollment.tsx` |


#### `maestro-validate-main-product`

**Arquivo:** `supabase/functions/maestro-validate-main-product/index.ts` · 90 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-validate-main-product`

**Auth:** gateway não valida (`verify_jwt = false`)

**Para que serve:**

> Lightweight AI validator for the "Qual é seu principal produto?" field on
> the Maestro enrollment form and the editar-dados profile form. The Zod
> schema already enforces a 5-character minimum; this catches gibberish,
> placeholders ("teste", "asdf"), and overly-vague single-word answers
> ("vendas", "consultoria") that pass the length check but offer no real
> product description.
> 
> Fail-open: if Claude/network errors, we return valid=true so a transient
> outage never blocks a save.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `reason`, `valid` |
| Status HTTP | `200` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/atlas/AtlasEnrollment.tsx`, `src/pages/atlas/EditarDadosPage.tsx`, `src/pages/maestro/MaestroEnrollment.tsx`, `src/pages/salus/EditarDadosPage.tsx`, `src/pages/salus/SalusEnrollment.tsx` |
| Citada no front (wrapper/helper) | `src/components/shared/AddCompanyDialog.tsx`, `src/components/shared/NoCompanyDialog.tsx` |


#### `maestro-validate-pain-points`

**Arquivo:** `supabase/functions/maestro-validate-pain-points/index.ts` · 92 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-validate-pain-points`

**Auth:** gateway não valida (`verify_jwt = false`)

**Para que serve:**

> AI quality check on the "Principais dores do negócio hoje?" textarea —
> mirror of maestro-validate-main-product, scoped to business pain points.
> The Zod schema enforces a 5-character minimum; this catches gibberish,
> placeholders ("teste", "asdf"), single-word answers ("dinheiro", "vendas"),
> and "no pain" deflections that pass the length check but offer no real
> description.
> 
> Fail-open: if Claude/network errors, return valid=true so a transient
> outage never blocks a save.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Módulos `_shared` | `cors`, `parse-ai-json` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `reason`, `valid` |
| Status HTTP | `200` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/atlas/AtlasEnrollment.tsx`, `src/pages/atlas/EditarDadosPage.tsx`, `src/pages/maestro/MaestroEnrollment.tsx`, `src/pages/salus/EditarDadosPage.tsx`, `src/pages/salus/SalusEnrollment.tsx` |
| Citada no front (wrapper/helper) | `src/pages/maestro/OnboardingPage.tsx` |


#### `maestro-website-analyze`

**Arquivo:** `supabase/functions/maestro-website-analyze/index.ts` · 445 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-website-analyze`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `website_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useWebsiteAnalysis.ts` |


#### `maestro-website-feedback`

**Arquivo:** `supabase/functions/maestro-website-feedback/index.ts` · 340 linhas · **Produto:** MaestroIA

**URL:** `POST /functions/v1/maestro-website-feedback`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `analysis_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `website_analyses` |
| Schemas | `maestro` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `max_tokens`, `messages`, `model`, `system`, `tool_choice`, `tools` |
| Chamada pelo front (invoke direto) | `src/hooks/maestro/useWebsiteAnalysis.ts` |


#### `match-notify`

**Arquivo:** `supabase/functions/match-notify/index.ts` · 377 linhas · **Produto:** Match

**URL:** `POST /functions/v1/match-notify`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `listing_id` | — | — |  |
| `to_company_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `interests`, `profile_products`, `profiles`, `whatsapp_instances` |
| Schemas | `match`, `shared` |
| Módulos `_shared` | `cors`, `match-templates`, `uazapi` |
| APIs externas | `api.resend.com`, `brllabs.com.br`, `wa.me` |
| Env vars | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `MATCH_EMAIL_FROM`, `PUBLIC_APP_URL`, `RESEND_API_KEY`, `SITE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `from`, `html`, `isMutual`, `notify_email_status`, `notify_whatsapp_status`, `recipientContact`, `recipientName`, `subject`, `success`, `to` |
| Status HTTP | `400`, `401`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/match/useMatchInterests.ts` |


#### `onboarding-form-context`

**Arquivo:** `supabase/functions/onboarding-form-context/index.ts` · 119 linhas · **Produto:** Onboarding

**URL:** `POST /functions/v1/onboarding-form-context` · métodos tratados: `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Fase 4 ClickSign: valida o magic link do formulário de onboarding e devolve
> o contexto para a página pública /onboarding/<token>.
> 
> POST { token, email } →
>   * o token NUNCA é armazenado nem logado: vira sha256 e a RPC
>     get_onboarding_form_context resolve tudo atomicamente (expiração,
>     uso único, DESAFIO DO E-MAIL com bloqueio no 5º erro);
>   * desafio ok → devolve produto + prefill (dados extraídos do contrato)
>     + signed upload URLs do bucket onboarding-uploads (foto/logo), já que
>     o cliente é anônimo e o bucket não tem policies.
> 
> Erros de desafio retornam 200 com {status} — o front trata; nada de
> diferenciar por HTTP status para não virar oráculo de existência de link.
> 
> Precisa de `[functions.onboarding-form-context] verify_jwt = false` — quem
> chama é a página pública com o anon key; a autenticação É o token + desafio.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `email` | — | — |  |
| `token` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `get_onboarding_form_context` |
| Módulos `_shared` | `cors`, `logger` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/pages/onboarding/OnboardingFormPage.tsx` |


#### `onboarding-form-submit`

**Arquivo:** `supabase/functions/onboarding-form-submit/index.ts` · 361 linhas · **Produto:** Onboarding

**URL:** `POST /functions/v1/onboarding-form-submit` · métodos tratados: `POST`

**Auth:** **sem entrada em `config.toml`** — no local isso responde 404/CORS · usa `service_role` (ignora RLS)

**Para que serve:**

> Fase 4 ClickSign: recebe as respostas do formulário público de onboarding.
> 
> POST { token, email, respostas } →
>   * mesmos guards do onboarding-form-context (token hasheado, expiração,
>     desafio do e-mail, bloqueio em 5 erros), atômicos na RPC
>     submit_onboarding_form;
>   * validação server-side dos campos obrigatórios mínimos por produto
>     (o front valida a lista completa; aqui é a rede contra requests
>     construídos à mão);
>   * uso único: gravou → status submitted; segunda tentativa → {status:
>     "submitted"} e nada é sobrescrito;
>   * FASE 5 — provisionamento: submissão ok cria usuário + empresa na
>     BRL Labs via register-company (com as respostas JÁ mescladas com o
>     contrato, que a RPC devolve), libera os produtos do programa contratado
>     (shared.product_bundles: vanguard → vanguard+match; iron →
>     core+match+maestro) e envia as credenciais com senha temporária por
>     e-mail.
>     CLIENTE RECORRENTE: se o e-mail e/ou o CNPJ do contrato já existirem
>     (renovação, segundo produto), nada é recriado — register-company com
>     allow_existing reaproveita conta e empresa, o usuário é vinculado a ela
>     e só os produtos do novo contrato são liberados; o e-mail vai sem senha
>     (a dele continua valendo) e o desfecho é `attached`. Best-effort: falha
>     não desfaz a submissão —
>     o desfecho fica em onboarding_form_links.provision_status para o time
>     agir. A senha só existe em memória e no e-mail — NUNCA em log/banco.
> 
> Precisa de `[functions.onboarding-form-submit] verify_jwt = false`.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `email` | — | — |  |
| `produto` | — | — |  |
| `respostas` | — | — |  |
| `token` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `enqueue_onboarding_notification`, `record_onboarding_provision`, `submit_onboarding_form` |
| Módulos `_shared` | `cors`, `logger`, `onboarding-email`, `password`, `product-grants` |
| APIs externas | `brllabs.com.br` |
| Env vars | `PUBLIC_APP_URL`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `company`, `contact`, `send_welcome_email` |
| Chamada pelo front (invoke direto) | `src/pages/onboarding/OnboardingFormPage.tsx` |


#### `onboarding-track`

**Arquivo:** `supabase/functions/onboarding-track/index.ts` · 79 linhas · **Produto:** Onboarding

**URL:** `POST /functions/v1/onboarding-track` · métodos tratados: `GET`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Pixel de rastreio do e-mail de onboarding (fase 4): o e-mail com o magic
> link embute <img src=".../onboarding-track?l=<link_id>">; quando o cliente
> abre o e-mail, o client de e-mail busca a imagem e este endpoint enfileira
> a notificação `email_visualizado` para o time (fila
> automations.onboarding_notifications, enviada pelo cron da
> clicksign-extract-contract).
> 
> `l` é o UUID da linha de onboarding_form_links — NÃO é o token secreto do
> magic link (que nunca aparece em URLs de imagem). Conhecer o UUID não dá
> acesso a nada: o pior que um UUID chutado faz é uma notificação falsa de
> "visualizou" (dedupe de 1 por link limita o ruído).
> 
> SEMPRE responde o GIF 1x1 com 200, válido ou não — um pixel que retorna
> erro vira ícone quebrado no e-mail e vaza para fora quais UUIDs existem.
> Precisa de `[functions.onboarding-track] verify_jwt = false` no config.toml:
> o client de e-mail não manda JWT.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `enqueue_onboarding_notification` |
| Módulos `_shared` | `logger` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Status HTTP | `200` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `pagarme-create-order`

**Arquivo:** `supabase/functions/pagarme-create-order/index.ts` · 291 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/pagarme-create-order`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Abre um pedido na pagar.me para uma oferta do checkout público — Pix, cartão
> ou boleto.
> 
> Público (o comprador vem de uma LP externa e não tem conta), então é o
> endpoint mais exposto da integração. As defesas, em ordem:
> 
>   1. O PREÇO É RECALCULADO AQUI. O corpo manda o que quer comprar (oferta,
>      quantidade, cupom, parcelas) — nunca valor. E o cálculo passa pela mesma
>      `quoteCheckout` que a tela usou, então não há como a cotação exibida e a
>      cobrança divergirem.
>   2. Rate limit por e-mail e por IP.
>   3. Validação de CPF/e-mail antes de falar com a pagar.me, para transformar
>      um 422 opaco de gateway em mensagem legível.
> 
> O número do cartão NUNCA passa por aqui: o browser tokeniza direto na
> pagar.me com a chave pública e manda só o `card_token`. É o que mantém o
> servidor fora do escopo PCI.
> 
> Este endpoint NÃO libera nada. Quem libera é o pagarme-webhook, e só depois
> de re-consultar o pedido.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `buyer` | — | — |  |
| `card_token` | string | — |  |
| `coupon_code` | string | — |  |
| `installments` | number | — |  |
| `lp_answers` | — | — |  |
| `offer_slug` | string | — |  |
| `payment_method` | string | — |  |
| `quantity` | number | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `payment_orders` |
| Schemas | `shared` |
| Módulos `_shared` | `checkout-quote`, `cors`, `cpf`, `logger`, `lp-answers`, `pagarme` |
| Env vars | `PAGARME_API_URL`, `PAGARME_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `boleto_line`, `boleto_url`, `charge_status`, `error`, `expires_at`, `offer_name`, `payment_method`, `pricing`, `qr_code`, `qr_code_url`, `status_token` |
| Status HTTP | `400`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useCheckout.ts` |


#### `pagarme-order-status`

**Arquivo:** `supabase/functions/pagarme-order-status/index.ts` · 78 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/pagarme-order-status`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Consulta o estado de um pedido do checkout público. É o endpoint que a página
> fica chamando enquanto o comprador não paga o Pix.
> 
> Autenticado por `status_token` — o token opaco gerado na criação do pedido e
> conhecido só por aquele browser. Mesmo padrão do /core/book/:token.
> 
> Devolve o mínimo: status, quando pagou e os dados de pagamento da tela.
> NUNCA devolve credencial de sessão: quem paga não prova ser dono do e-mail
> comprado, então o link de acesso viaja só por e-mail (pagarme-webhook).
> Nada de CPF, id da pagar.me ou qualquer coisa além do necessário pra tela.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `payment_orders` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `amount_cents`, `boleto_line`, `boleto_url`, `error`, `expires_at`, `installments`, `paid_at`, `payment_method`, `qr_code`, `qr_code_url`, `status` |
| Status HTTP | `400`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useCheckout.ts` |


#### `pagarme-webhook`

**Arquivo:** `supabase/functions/pagarme-webhook/index.ts` · 473 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/pagarme-webhook`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Webhook da pagar.me — é aqui que uma compra vira acesso.
> 
> Substitui o botão "Confirmar que o pagamento foi recebido?" que um admin
> clicava depois de alguém avisar que o dinheiro tinha caído.
> 
> A REGRA CENTRAL: o corpo do webhook NÃO é fonte da verdade. Ao receber uma
> notificação, este handler RE-CONSULTA `GET /orders/{id}` na pagar.me e só
> libera se aquela consulta — autenticada com a nossa chave secreta — disser
> que o pedido está pago. Consequência prática: um webhook forjado não libera
> nada, e a checagem de credencial abaixo é defesa em profundidade, não o
> único portão.
> 
> Idempotência em duas camadas: a PK de pagarme_webhook_deliveries (a pagar.me
> reenvia entregas) e o `localStatus` em decideFulfillment (pedido já liberado
> não libera de novo).

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `checkout_offers`, `pagarme_webhook_deliveries`, `payment_orders` |
| Schemas | `shared` |
| RPCs | `consume_checkout_coupon` |
| Módulos `_shared` | `bootstrap-account`, `checkout-email`, `checkout-fulfillment`, `cors`, `entitlements`, `gsengage`, `logger`, `pagarme`, `product-grants`, `sentry` |
| APIs externas | `brllabs.com.br` |
| Env vars | `PAGARME_API_URL`, `PAGARME_SECRET_KEY`, `PAGARME_WEBHOOK_PASSWORD`, `PAGARME_WEBHOOK_SECRET`, `PAGARME_WEBHOOK_USER`, `PUBLIC_APP_URL`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `deduped`, `error`, `granted`, `ignored`, `ok` |
| Status HTTP | `400`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `register-company`

**Arquivo:** `supabase/functions/register-company/index.ts` · 587 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/register-company`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `allow_existing` | — | — |  |
| `company` | — | — |  |
| `contact` | — | — |  |
| `referral_code` | — | — |  |
| `send_welcome_email` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `companies`, `company_contacts`, `company_team_members`, `profiles`, `referrals`, `user_roles_v2`, `users_companies`, `whatsapp_instances` |
| Schemas | `match`, `shared` |
| Módulos `_shared` | `bootstrap-account`, `br-phone`, `cors`, `logger`, `match-templates`, `password`, `sentry`, `uazapi`, `welcome-email` |
| APIs externas | `api.resend.com`, `brllabs.com.br` |
| Env vars | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `DEFAULT_CS_USER_ID`, `MATCH_EMAIL_FROM`, `PUBLIC_APP_URL`, `RESEND_API_KEY`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `company`, `error`, `from`, `html`, `subject`, `success`, `to`, `user` |
| Status HTTP | `200`, `400`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/Cadastro.tsx` |


#### `request-email-change`

**Arquivo:** `supabase/functions/request-email-change/index.ts` · 159 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/request-email-change`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> BRL-202: o usuário logado pede a troca do próprio email de acesso.
> O link de confirmação vai SOMENTE para o email ATUAL (antigo) — é o dono da
> caixa atual quem autoriza. A troca em si acontece na confirm-email-change.
> 
> verify_jwt = false no config.toml (gateway não valida JWT ES256 de usuário);
> o bearer é validado aqui dentro, como nas demais functions maestro.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `new_email` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `email_change_requests`, `profiles` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `email-change-email`, `logger`, `sentry` |
| APIs externas | `brllabs.com.br` |
| Env vars | `PUBLIC_APP_URL`, `SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/pages/Configuracoes.tsx` |


#### `resend-webhook`

**Arquivo:** `supabase/functions/resend-webhook/index.ts` · 186 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/resend-webhook` · métodos tratados: `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `email_events` |
| Env vars | `RESEND_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `event`, `success` |
| Status HTTP | `200`, `400`, `401`, `405`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `reset-password`

**Arquivo:** `supabase/functions/reset-password/index.ts` · 110 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/reset-password`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `password` | — | — |  |
| `userId` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `company_team_members`, `profiles` |
| RPCs | `has_role` |
| Módulos `_shared` | `cors`, `logger`, `password`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/components/admin/EditUsuarioDialog.tsx` |


#### `salus-activity-analise-vertical-horizontal`

**Arquivo:** `supabase/functions/salus-activity-analise-vertical-horizontal/index.ts` · 273 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-analise-vertical-horizontal`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 ·
> Análise Vertical e Horizontal.
> 
> User fills (factual numbers only they can know — never invented by the AI):
>   - cmv_csv_atual / cmv_csv_benchmark: CMV/CSV % vs benchmark do setor
>   - despesas_op_atual / despesas_op_ideal: despesas operacionais % vs ideal
>   - custo_cresce_mais_rapido: 'Sim' | 'Não' (leitura horizontal 3 meses)
>   - linha_despesa_subiu: a linha de despesa que mais subiu (texto livre)
> 
> Server fetches the business_profiles context, asks Anthropic to write a
> consolidated "leitura" (diagnóstico vertical+horizontal) + principal alerta
> + 1 ação concreta de 90 dias + severidade, and persists everything to
> salus.activity_submissions. The AI never fills the factual fields — it
> interprets the numbers the student provided.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `salus-activity-conexao-jtbd-blueprint`

**Arquivo:** `supabase/functions/salus-activity-conexao-jtbd-blueprint/index.ts` · 280 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-conexao-jtbd-blueprint`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. The user
> identifies where they ENTREGAM and FALHAM em entregar o JTBD; this edge
> function reads the user's prior d1-b4-jtbd and d1-b4-service-blueprint
> submissions and composes ONE concrete 30-day action that closes the
> biggest gap, anchored in the JTBD frase and the mapped pontos de falha.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `salus-activity-jtbd`

**Arquivo:** `supabase/functions/salus-activity-jtbd/index.ts` · 243 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-jtbd`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions
> (contexto, tarefa funcional, resultado emocional+social) and we ask
> Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z"
> sentence and (b) analyze whether the user's current communication
> (proxied by business_profiles.main_product etc.) reflects that JTBD.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `salus-activity-matriz-bcg`

**Arquivo:** `supabase/functions/salus-activity-matriz-bcg/index.ts` · 262 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-matriz-bcg`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta · Matriz BCG /
> Portfólio em 4 Quadrantes.
> 
> User submits a portfolio: a list of produtos, each with { nome, quadrante }
> where quadrante ∈ Estrela | Vaca Leiteira | Interrogação | Abacaxi.
> 
> Server computes the per-quadrant distribution (% by product count) and asks
> Anthropic for two concrete recommendations:
>   - abacaxi_descontinuar: 1 abacaxi para descontinuar (+ por quê)
>   - estrela_investir:     1 estrela para investir (+ por quê)
> using the business_profiles context. Everything is persisted to
> salus.activity_submissions.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `produtos` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `salus-activity-matriz-valor`

**Arquivo:** `supabase/functions/salus-activity-matriz-valor/index.ts` · 257 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-matriz-valor`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 ·
> Matriz de Valor Percebido.
> 
> User fills:
>   - quadrante_atual: PREMIUM | OPORTUNIDADE | ARMADILHA | COMMODITY
>   - por_que: 1 frase justificando o quadrante atual
>   - quadrante_desejado: quadrante alvo em 12 meses
> 
> Server fetches the business_profiles context, asks Anthropic to write
> "1 movimento concreto para sair do atual e ir para o desejado" + a short
> rationale, and persists everything to salus.activity_submissions.

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `por_que` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `salus-activity-prompt-estruturado`

**Arquivo:** `supabase/functions/salus-activity-prompt-estruturado/index.ts` · 181 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-prompt-estruturado`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus port of maestro-activity-prompt-estruturado. Swaps userClient schema
> to 'salus' and drops the product/business scope helper.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/salus/activities/EssenciaisPromptEstruturadoActivity.tsx` |


#### `salus-activity-prompt-initial`

**Arquivo:** `supabase/functions/salus-activity-prompt-initial/index.ts` · 168 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-prompt-initial`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus port of maestro-activity-prompt-initial. The Anthropic prompt is
> product-agnostic — it evaluates the student's prompt-engineering, nothing
> Maestro-specific. We swap the userClient schema to 'salus' and drop the
> product/business scope helper (Salus has no scoping).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `prompt` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/salus/activities/EssenciaisPromptEstruturadoActivity.tsx`, `src/components/salus/activities/EssenciaisPromptInicialActivity.tsx` |


#### `salus-activity-raio-x-9d`

**Arquivo:** `supabase/functions/salus-activity-raio-x-9d/index.ts` · 288 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-raio-x-9d`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 1, Bloco 2, Ferramenta 2 · As 9 dimensões do Raio-X 360°.
> User submits 9 scores (1-5 each) covering 5 dimensões da Empresa (Marketing,
> Vendas, Pessoas, Finanças, Processos) + 4 do Empresário (Negócio, Saúde,
> Família, Propósito). Server computes total + tier, asks Anthropic for a
> narrative + 3-4 priority actions, and persists everything to
> salus.activity_submissions.
> 
> Mirrors maestro-activity-audit-10d but with 9 dimensions, the Salus schema,
> and the Salus business_profiles columns (salus_expectations etc.).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `scores` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/salus/activities/RaioX9DActivity.tsx` |


#### `salus-activity-service-blueprint`

**Arquivo:** `supabase/functions/salus-activity-service-blueprint/index.ts` · 205 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-service-blueprint`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. The user
> describes the chosen journey + 3 layers (ações do cliente, frontstage,
> backstage). The edge function asks Anthropic to extract exactly 3 pontos
> de falha priorizados and one 30-day fix per pain point.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `salus-activity-swot-area-critica`

**Arquivo:** `supabase/functions/salus-activity-swot-area-critica/index.ts` · 356 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-activity-swot-area-critica`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Salus — Dia 1, Bloco 2, Ferramenta 3 · SWOT aplicada à área crítica do
> trimestre (a dimensão de menor score no Raio-X 360°). The user submits a
> short description of the área crítica + 3-5 items per SWOT quadrante. The
> edge function critiques each item, generates 5 SMART action priorities for
> the critical area, and a short narrative. Mirrors maestro-activity-mkt-swot
> but is domain-agnostic (not marketing-specific) and enforces the 3-5 rule.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `max_tokens`, `messages`, `model`, `submission`, `system` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/salus/activities/SwotAreaCriticaActivity.tsx` |


#### `salus-claim-event`

**Arquivo:** `supabase/functions/salus-claim-event/index.ts` · 149 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-claim-event`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Existing brllabs users who land on /salus/acesso/<slug> and click "Já tem
> uma conta?" sign in with their existing creds and then call this function
> with the event slug + access_code they typed at the gate. The access_code
> is the proof-of-invite (they were physically at the event); this function
> validates it server-side and then grants Salus access:
> 
>   • shared.product_access (salus, granted_at=now, revoked_at=NULL)
>   • salus.user_roles (student) — never demotes an existing admin
>   • salus.event_enrollments (user_id, event_id)
> 
> The frontend then navigates the user to /salus/editar-dados — the standard
> cadastro page — so they can fill in/edit their business profile.
> 
> Auth: the caller's JWT identifies the user. The function does NOT trust
> any user_id passed in the body. The shared.product_access + salus tables
> are written with the service role to bypass RLS.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `enrollment_events`, `event_enrollments`, `user_roles_v2` |
| Schemas | `salus`, `shared` |
| Módulos `_shared` | `cors`, `entitlements` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `event`, `user_id` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/salus/SalusEnrollment.tsx` |


#### `salus-deliver-cartas-futuro`

**Arquivo:** `supabase/functions/salus-deliver-cartas-futuro/index.ts` · 217 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-deliver-cartas-futuro`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Daily cron worker (configured in supabase/migrations/20260527160000_*.sql).
> Scans salus.scheduled_cartas for pending rows whose send_at has passed and
> delivers each via Resend, with the student's hand-drawn signature inlined
> as an attachment (referenced by `cid:` so Gmail/Outlook don't strip it).
> 
> Authorization: pg_cron passes the shared SALUS_DELIVER_CARTAS_CRON_SECRET
> stored in vault.decrypted_secrets (`salus_deliver_cartas_cron_secret`).
> The service-role key is also accepted for manual/staff invocation.
> 
> No client-facing path. verify_jwt=false in config.toml.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `scheduled_cartas` |
| Schemas | `salus` |
| Módulos `_shared` | `cors` |
| APIs externas | `api.resend.com` |
| Env vars | `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `RESEND_API_KEY`, `SALUS_DELIVER_CARTAS_CRON_SECRET`, `SALUS_EMAIL_FROM`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `detail`, `error`, `failed`, `sent`, `swept` |
| Status HTTP | `200`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `salus-dia-output`

**Arquivo:** `supabase/functions/salus-dia-output/index.ts` · 2212 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-dia-output`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Generates the consolidated per-DAY document from a student's saved
> Aplique-Agora submissions across every bloco of the day. One call = one day
> = one Anthropic invocation. Replaces the older salus-bloco-output edge
> function (which produced 13 separate per-block docs).
> 
> Contract:
>   - Requires Authorization: Bearer <jwt>.
>   - Body: { day: number }.
>   - Requires ALL aplique submissions for the day to be present;
>     otherwise returns 400 { error: 'incomplete', missing: [...] }.
>   - On success, persists ONE row to salus.activity_submissions with
>     activity_key='salus-dia-output', day=<dayNum>, bloco_id=0,
>     and returns { pdf_ready: true, output, submission_id }.
> 
> The aplique_agora submissions are read-only here, they are never mutated.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_definitions`, `activity_submissions` |
| Schemas | `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001`, `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `detail`, `error`, `max_tokens`, `message`, `messages`, `missing`, `model`, `output`, `pdf_ready`, `submission_id`, `system`, `tool_choice`, `tools` |
| Status HTTP | `400`, `401`, `500`, `502`, `504` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/components/salus/dia-output/DayOutputPanel.tsx` |
| Citada no front (wrapper/helper) | `src/lib/salus/dia-output-sources.ts` |


#### `salus-enroll`

**Arquivo:** `supabase/functions/salus-enroll/index.ts` · 370 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-enroll`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `companies`, `enrollment_events`, `event_enrollments`, `profiles`, `user_roles_v2` |
| Schemas | `salus`, `shared` |
| Módulos `_shared` | `bootstrap-account`, `br-phone`, `cors`, `entitlements`, `password`, `revenue-brackets` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `created`, `email`, `error`, `event`, `link_type`, `token_hash`, `user_id`, `valid` |
| Status HTTP | `400`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/salus/SalusEnrollment.tsx` |


#### `salus-planejamento`

**Arquivo:** `supabase/functions/salus-planejamento/index.ts` · 906 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-planejamento`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`)

**Para que serve:**

> Capstone "Plano de 30 Dias dos 3 Dias Focus". Mirrors the maestro-
> planejamento structure (3 parallel Claude tool calls merged into one
> consolidated output), but reads from BOTH schemas:
>   - D1 + D3 keys from salus.activity_submissions
>   - D2 keys from maestro.activity_submissions
> and persists a sentinel row in salus.activity_submissions with
> activity_key='salus-planejamento', day=0, bloco_id=0.
> 
> Contract:
>   - Requires Authorization: Bearer <jwt>.
>   - Body: {} (Salus has no product/business scope).
>   - All 73 source submissions must exist (D1=21, D2=20, D3=32); otherwise
>     returns 400 { error: 'incomplete', missing }.
>   - Returns { submission: <row> } on success (matches useSalusActivitySubmission).

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_definitions`, `activity_submissions` |
| Schemas | `maestro`, `salus` |
| Módulos `_shared` | `cors`, `profile` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-sonnet-4-6` |
| Env vars | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `SUPABASE_ANON_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `details`, `error`, `max_tokens`, `message`, `messages`, `missing`, `model`, `submission`, `system`, `tool_choice`, `tools` |
| Status HTTP | `400`, `401`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Citada no front (wrapper/helper) | `src/components/salus/planejamento/SalusPlanejamentoPanel.tsx`, `src/lib/salus/planejamento-sources.ts` |


#### `salus-save-profile`

**Arquivo:** `supabase/functions/salus-save-profile/index.ts` · 253 linhas · **Produto:** Salus

**URL:** `POST /functions/v1/salus-save-profile`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Para que serve:**

> Escrita do cadastro do usuário Pulso a partir de /pulso/editar-dados.
> 
> Fase 2c: o destino é shared.profiles (pessoa) + shared.companies (empresa) +
> a atividade sintética 'onboarding-salus' (dores/expectativas, que são dado DO
> PRODUTO — BRL-295 tirou main_pain_points de shared.companies de propósito).
> salus.business_profiles não é mais escrita.
> 
> Por que uma edge function em vez de escrever direto do front: criar empresa
> em shared.companies é privilégio de staff na RLS ("Staff can manage
> companies"), e o usuário do Pulso precisa poder criar a dele no primeiro
> preenchimento. UPDATE ele até poderia fazer (user_owns_company), mas manter
> leitura e escrita com o mesmo mapeamento num lugar só evita divergência com
> salus-enroll.
> 
> Contrato:
>   - Requer Authorization: Bearer <jwt>. Escreve SEMPRE para o dono do token
>     (nunca aceita user_id do body).
>   - Body: mesmos campos do formulário de enrollment.
>   - Retorna { ok: true, company_id }.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `activity_submissions`, `companies`, `profiles`, `users_companies` |
| Schemas | `salus`, `shared` |
| Módulos `_shared` | `br-phone`, `cors`, `entitlements`, `revenue-brackets` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `company_id`, `error`, `ok` |
| Status HTTP | `400`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/pages/salus/EditarDadosPage.tsx` |


#### `seed-test-answers`

**Arquivo:** `supabase/functions/seed-test-answers/index.ts` · 263 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/seed-test-answers`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `company_data`, `diagnostic_answers`, `diagnostic_questions`, `diagnostic_sessions` |
| Schemas | `vanguard` |
| RPCs | `has_role` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `alreadyAnswered`, `error`, `message`, `newAnswers`, `success`, `totalQuestions` |
| Status HTTP | `200`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `submit-mini-quiz`

**Arquivo:** `supabase/functions/submit-mini-quiz/index.ts` · 181 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/submit-mini-quiz`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `area_governanca` | — | — |  |
| `area_sucesso_cliente` | — | — |  |
| `cnpj` | — | — |  |
| `diferencial_empresa` | — | — |  |
| `email` | — | — |  |
| `empresa` | — | — |  |
| `estagio_geral` | — | — |  |
| `faturamento_medio` | — | — |  |
| `gargalo_principal` | — | — |  |
| `gestor_projetos` | — | — |  |
| `melhor_canal_aquisicao` | — | — |  |
| `nome` | — | — |  |
| `numero_funcionarios` | — | — |  |
| `possui_crm` | — | — |  |
| `quantos_vendedores` | — | — |  |
| `respostas` | — | — |  |
| `score_geral` | — | — |  |
| `scores` | — | — |  |
| `segmento` | — | — |  |
| `telefone` | — | — |  |
| `ticket_medio` | — | — |  |
| `trafego_pago` | — | — |  |
| `utiliza_ia` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `leads`, `mini_quiz_profile`, `mini_quiz_progress`, `mini_quiz_submissions` |
| Schemas | `leads` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `id`, `lead_id`, `success` |
| Status HTTP | `200`, `400`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useMiniQuiz.ts` |


#### `sync-alpaclass`

**Arquivo:** `supabase/functions/sync-alpaclass/index.ts` · 318 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/sync-alpaclass`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `has_role` |
| Módulos `_shared` | `cors`, `course-sync-targets` |
| APIs externas | `app.alpaclass.com` |
| Env vars | `ALPACLASS_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `aulas_skipped_no_video`, `aulas_upserted`, `contents_processed`, `drafts_skipped`, `dry_run`, `error`, `errors`, `modules_upserted`, `preview`, `success` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `sync-panda-videos`

**Arquivo:** `supabase/functions/sync-panda-videos/index.ts` · 206 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/sync-panda-videos`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `slice` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| RPCs | `has_role` |
| Módulos `_shared` | `cors`, `course-sync-targets` |
| APIs externas | `api-v2.pandavideo.com.br` |
| Env vars | `PANDA_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `aulas_added`, `aulas_updated`, `error`, `errors`, `message`, `modulos_synced`, `success` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `track-mini-quiz-progress`

**Arquivo:** `supabase/functions/track-mini-quiz-progress/index.ts` · 177 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/track-mini-quiz-progress`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `lead` | — | — |  |
| `profile` | — | — |  |
| `progress` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `leads`, `mini_quiz_profile`, `mini_quiz_progress` |
| Schemas | `leads` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `lead_id`, `success` |
| Status HTTP | `200`, `400`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/useMiniQuiz.ts` |


#### `turing-ai-reply`

**Arquivo:** `supabase/functions/turing-ai-reply/index.ts` · 405 linhas · **Produto:** Turing

**URL:** `POST /functions/v1/turing-ai-reply`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `turing_events`, `turing_messages`, `turing_participant_state`, `turing_participants`, `turing_personas` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.anthropic.com` |
| Modelos de IA | `claude-haiku-4-5-20251001` |
| Env vars | `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |
| Outras functions que ela chama | `turing-tts-elevenlabs` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `audio`, `error`, `max_tokens`, `messages`, `model`, `ok`, `system`, `temperature` |
| Status HTTP | `204`, `400`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/turing/useTuringMessages.ts` |


#### `turing-assign-participants`

**Arquivo:** `supabase/functions/turing-assign-participants/index.ts` · 125 linhas · **Produto:** Turing

**URL:** `POST /functions/v1/turing-assign-participants`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `turing_personas`, `user_roles_v2` |
| Schemas | `shared` |
| RPCs | `turing_designate_lucky` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `message` |
| Status HTTP | `400`, `401`, `403`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/turing/useTuringAdmin.ts` |


#### `turing-event-lifecycle`

**Arquivo:** `supabase/functions/turing-event-lifecycle/index.ts` · 136 linhas · **Produto:** Turing

**URL:** `POST /functions/v1/turing-event-lifecycle`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `turing_events`, `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `error`, `event_id`, `status` |
| Status HTTP | `400`, `401`, `403`, `404`, `409`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/hooks/turing/useTuringAdmin.ts` |


#### `turing-tts-elevenlabs`

**Arquivo:** `supabase/functions/turing-tts-elevenlabs/index.ts` · 157 linhas · **Produto:** Turing

**URL:** `POST /functions/v1/turing-tts-elevenlabs`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `event_id` | — | — |  |
| `participant_id` | — | — |  |
| `text` | — | — |  |
| `voice_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `turing_tts_quota` |
| RPCs | `turing_tts_quota_consume` |
| Buckets de Storage | `turing-audio` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| APIs externas | `api.elevenlabs.io` |
| Env vars | `ELEVENLABS_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `audio_path`, `detail`, `error`, `model_id`, `quota_exceeded`, `size`, `text`, `voice_settings` |
| Status HTTP | `400`, `500`, `502` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |
| Chamada por outras functions | `supabase/functions/turing-ai-reply/index.ts` |


#### `update-user-email`

**Arquivo:** `supabase/functions/update-user-email/index.ts` · 166 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/update-user-email`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `email` | — | — |  |
| `userId` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `company_team_members`, `profiles` |
| RPCs | `has_role` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | `src/components/admin/EditUsuarioDialog.tsx` |


#### `vanguard-impersonate`

**Arquivo:** `supabase/functions/vanguard-impersonate/index.ts` · 158 linhas · **Produto:** Vanguard

**URL:** `POST /functions/v1/vanguard-impersonate`

**Auth:** gateway não valida (`verify_jwt = false`) · valida o Bearer na função (`auth.getUser`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `user_id` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `event_enrollments`, `user_roles_v2` |
| Schemas | `shared` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `email`, `error`, `success`, `token_hash` |
| Status HTTP | `400`, `401`, `403`, `404`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | `src/lib/impersonation.ts` |


#### `vanguard-poll-meeting-transcripts`

**Arquivo:** `supabase/functions/vanguard-poll-meeting-transcripts/index.ts` · 234 linhas · **Produto:** Vanguard

**URL:** `POST /functions/v1/vanguard-poll-meeting-transcripts`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS) · aceita segredo de cron

**Para que serve:**

> Cron entry-point (every 5 min, configured in
> 20260531010000_vanguard_transcript_polling.sql). Makes the Vanguard
> transcript → ATA pipeline fully automatic (the equivalent of CORE's
> core-poll-meeting-transcripts), so the consultant no longer needs to mark
> a session completed or click "Buscar Gravação".
> 
> Each run:
>   1) selects up to N past sessions still missing a transcript and calls
>      `fetch-meeting-artifacts` for each (pulls the Google Meet transcript);
>   2) calls `generate-meeting-ata` in batch mode, which drafts an ATA for any
>      session whose transcript just became ready and has no ATA yet.
> 
> Authorization: pg_cron passes the vault `service_role_key` as Bearer. That
> secret can be a *different rotation* of the service-role JWT than the value
> injected as SUPABASE_SERVICE_ROLE_KEY, so a plain string compare isn't
> enough — we also accept any token whose decoded `role` claim is
> `service_role`. The inner fan-out calls use our own env service-role key,
> which fetch-meeting-artifacts / generate-meeting-ata accept directly.

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `consulting_sessions` |
| Módulos `_shared` | `cors`, `logger`, `sentry` |
| Env vars | `CORE_POLL_CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `atasGenerated`, `error`, `processed`, `results`, `session_id`, `success` |
| Status HTTP | `200`, `401`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `whatsapp-blast`

**Arquivo:** `supabase/functions/whatsapp-blast/index.ts` · 414 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/whatsapp-blast` · métodos tratados: `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada** (leitura direta do corpo):

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `campaign` | — | — |  |
| `header_image` | — | — |  |
| `template_name` | — | — |  |
| `test_nome` | — | — |  |
| `test_to` | — | — |  |

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `whatsapp_blast` |
| Schemas | `leads` |
| Módulos `_shared` | `blast-sheet`, `cors`, `focus-blast`, `logger`, `salus-blast`, `sentry`, `whatsapp` |
| Env vars | `FOCUS_AGOSTO_EDGE`, `FOCUS_AGOSTO_HEADER_IMAGE`, `SALUS_AGOSTO_HEADER_IMAGE`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `TEMPLATE_LANG_FOCUS_AGOSTO`, `TEMPLATE_LANG_SALUS_AGOSTO`, `TEMPLATE_NAME`, `TEMPLATE_NAME_FOCUS_AGOSTO`, `TEMPLATE_NAME_SALUS_AGOSTO`, `WHATSAPP_BLAST_TOKEN`, `WHATSAPP_TEMPLATE_LANG` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chaves da resposta | `campaign`, `detail`, `durationMs`, `edge`, `error`, `imported`, `messageId`, `mode`, `ok`, `result`, `skippedInvalid`, `template`, `to` |
| Status HTTP | `200`, `400`, `401`, `405`, `500` (sucesso: 200) |
| Chamada pelo front (invoke direto) | — |


#### `whatsapp-webhook`

**Arquivo:** `supabase/functions/whatsapp-webhook/index.ts` · 855 linhas · **Produto:** Plataforma (transversal)

**URL:** `POST /functions/v1/whatsapp-webhook` · métodos tratados: `GET`, `POST`

**Auth:** gateway não valida (`verify_jwt = false`) · usa `service_role` (ignora RLS)

**Entrada:** sem corpo detectável (ou lida de forma dinâmica).

**Consome:**

| O quê | Quais |
|---|---|
| Tabelas | `turbo_funnel`, `whatsapp_blast` |
| Schemas | `leads` |
| RPCs | `turbo_tag_clint_deals` |
| Módulos `_shared` | `clint`, `focus-blast`, `logger`, `salus-blast`, `sentry`, `whatsapp` |
| APIs externas | `brleducacao.com.br` |
| Env vars | `APP_SECRET`, `CLINT_API_KEY`, `CLINT_SALUS_ORIGIN_ID`, `CLINT_SALUS_STAGE_LABEL`, `FOCUS_VIDEO_DEPOIMENTO`, `FOCUS_VIDEO_RAVELL`, `LINK_TURBO`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `WHATSAPP_APP_SECRET`, `WHATSAPP_MEDIA_BASE`, `WHATSAPP_VERIFY_TOKEN` |

**Devolve / para onde vai:**

| O quê | Quais |
|---|---|
| Chamada pelo front (invoke direto) | — |


## 6. Módulos compartilhados das functions (`_shared`)

Biblioteca interna das Edge Functions: o que é regra de negócio ou integração reaproveitada mora aqui, não copiada em cada função.

| Módulo | Para que serve | Exporta | Usado por N functions | Consome |
|---|---|---|---|---|
| `academia-pool.ts` | Pool de consultores da Academia do Gestor. | `AreaDaDor`, `SlotSemHost`, `areaDaDor`, `professorDaVez`, `professorLivreNoSlot`, `professoresElegiveis`, `slotsDoProfessor` | 2 | — |
| `activity-submission.ts` | Shared scope-target plumbing for maestro-activity-* edge functions. | `ScopeFields`, `readScopeFromBody` | 51 | — |
| `anthropic-tool.ts` | Chamada única à Messages API com tool_choice forçando o tool estruturado, via STREAMING. | `AnthropicResult`, `AnthropicTool`, `AnthropicUsage`, `callAnthropicTool`, `extractJson`, `toWellFormedString` | 9 | `api.anthropic.com` |
| `arquitetura-seed.ts` | Seeds da Fase 4 (Arquitetura): a IA preenche os documentos editáveis a partir dos relatórios que ela mesma gera — o consultor revisa e aprova. | `KpisSeedContent`, `OkrSeedContent`, `PLANO_SEED_WEEKS`, `PlanoSeedContent`, `RaciSeedContent`, `SeedPilar`, `buildKpisSeed`, `buildOkrSeed` _+3_ | 2 | — |
| `blast-sheet.ts` | Leitura da planilha de contatos do whatsapp-blast. | `HeaderMatch`, `ParseResult`, `ParsedRow`, `findHeaderRow`, `parseSheet`, `parseWorkbook` | 1 | — |
| `booking-rules.ts` | Regra de antecedência mínima (24h) para bookings no CORE. | `DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO`, `LEADER_MIN_LEAD_TIME_HOURS`, `devolutivaEarliestDate`, `devolutivaUnlockDate`, `isDevolutivaDateAllowed`, `isSlotWithinLeadTime`, `slotStartMs` | 6 | — |
| `bootstrap-account.ts` | Single source of truth for "create or reuse a BRL Labs account": the auth.users row + the shared.profiles row + (optionally) a magic-link session token. | `AuthMethod`, `BootstrapError`, `BootstrapInput`, `BootstrapResult`, `BootstrapSuccess`, `bootstrapAccount`, `findAuthUserIdByEmail`, `isBootstrapError` | 10 | `tabela profiles`, `tabela users_companies` |
| `br-phone.ts` | Normalização de telefone BR para E.164 (+55DDDNUMERO), espelho de src/lib/br-phone.ts (brPhoneToE164) para uso nas edge functions (Deno). | `toE164BrPhone` | 8 | — |
| `checkout-email.ts` | E-mail de confirmação de compra do checkout público. | `PurchaseEmailParams`, `PurchaseEmailResult`, `PurchaseEmailStatus`, `buildPurchaseEmail`, `formatBrl`, `sendPurchaseEmail` | 1 | `api.resend.com`, `brllabs.com.br` |
| `checkout-fulfillment.ts` | A decisão de liberar (ou não) o acesso depois de um webhook de pagamento. | `FulfillmentDecision`, `FulfillmentOffer`, `FulfillmentOrderState`, `computeExpiresAt`, `decideFulfillment` | 1 | — |
| `checkout-pricing.ts` | Cálculo do preço do checkout. Puro, sem rede, sem banco. | `InstallmentOption`, `PaymentMethod`, `PricingBreakdown`, `PricingCoupon`, `PricingOffer`, `PricingRequest`, `PricingResult`, `buildInstallmentOptions` _+4_ | 2 | — |
| `checkout-quote.ts` | Carrega a oferta + o cupom e calcula o preço. | `LoadedCoupon`, `LoadedOffer`, `QuoteOutcome`, `QuoteParams`, `quoteCheckout` | 2 | `tabela checkout_coupons`, `tabela checkout_offers` |
| `clint.ts` | Shared Clint CRM helpers (https://api.clint.digital/v1, header `api-token`). | `CLINT_TAG_COLORS`, `ClintContact`, `ClintDealPatch`, `ClintDealRef`, `ClintLostStatus`, `ClintOrigin`, `ClintResult`, `ClintStage` _+20_ | 3 | `api.clint.digital` |
| `core-booking-invite.ts` | Convite de agendamento da entrevista de líder (CORE): geração do token e template do email. | `BookingEmailParams`, `BookingEmailVariant`, `buildBookingEmail`, `generateBookingToken` | 2 | — |
| `core-consultores/financeiro.ts` | Mirror of docs/core/consultores/financeiro.md for edge-function consumption. | `AGENT_FINANCEIRO_PROMPT` | 0 | — |
| `core-consultores/gestao.ts` | Mirror of docs/core/consultores/gestao.md for edge-function consumption. | `AGENT_GESTAO_PROMPT` | 0 | — |
| `core-consultores/index.ts` | Agent system prompts + subcritério canon for the CORE diagnostic pipeline. | `AGENT_PROMPT_BY_PILAR`, `AGENT_STATUS`, `CORE_TOM_DIAGNOSTICO`, `RECEITA_ESCOPO_NOTA`, `SUBCRITERIOS_BY_PILAR`, `SubcriterioPilar` | 6 | — |
| `core-consultores/operacao.ts` | Mirror of docs/core/consultores/operacao.md for edge-function consumption. | `AGENT_OPERACAO_PROMPT` | 0 | — |
| `core-consultores/pessoas.ts` | Mirror of docs/core/consultores/pessoas.md for edge-function consumption. | `AGENT_PESSOAS_PROMPT` | 0 | — |
| `core-consultores/receita.ts` | Mirror of docs/core/consultores/receita.md for edge-function consumption. | `AGENT_RECEITA_PROMPT` | 0 | — |
| `core-devolutiva.ts` | Devolutiva do CORE (apresentação do Diagnóstico) — regras compartilhadas entre `core-get-cs-availability` e `core-book-devolutiva`. | `DEVOLUTIVA_BLOCK_MESSAGES`, `DevolutivaBlockReason`, `DevolutivaGateFacts`, `countDiagnosticoHosts`, `evaluateDevolutivaGate` | 1 | `tabela cycles`, `tabela diagnostico_pool`, `tabela leader_contacts`, `tabela meetings` |
| `core-doc-context.ts` | Contexto textual dos documentos do ciclo para as análises de IA. | `DocumentoContexto`, `loadDocumentContext` | 3 | `tabela onboarding_documents` |
| `core-extraction-schema.ts` | Source-of-truth Zod schemas for the AI interview extraction. | `BuildExtractionSchemaOptions`, `ExtractionShape`, `LeaderCargo`, `RoteiroBlockLike`, `RoteiroDefLike`, `RoteiroQuestionLike`, `buildExtractionSchema`, `filterBlocksForCargo` _+1_ | 1 | — |
| `core-extraction-status.ts` | Cópia Deno de `src/lib/core-extraction-status.ts` — a regra de "corrida morta" da extração de entrevista. | `CORE_EXTRACTION_STALE_MS`, `extractableStatusFilter`, `isExtractionRunning`, `staleCutoffIso` | 3 | — |
| `core-matriz.ts` | Pure compute layer for the CORE matriz de decisão. | `ConfidenceFlag`, `CorteRegra`, `DecideMatrizInput`, `INDICE_WARNING_PREFIX`, `IndiceClassificacao`, `MIN_PILARES_INDICE`, `MatrizDecisao`, `PILARES_INDICE` _+26_ | 1 | — |
| `core-onboarding-slots.ts` | Deno-side lookup of `core.onboarding_documents.slot` → metadata. | `CorePilar`, `ONBOARDING_SLOT_LOOKUP`, `OnboardingSlotMeta` | 5 | — |
| `core-ref-calculo.ts` | Conteúdo do `docs/core/CORE_Ref_Calculo.md` exportado como constante string pra que edge functions com Claude (core-extract-interview, core-score-pilar, core-derive-signals) injetem como referência… | `CORE_REF_CALCULO_PROMPT` | 2 | — |
| `core-score-pilar-schema.ts` | Zod schema for `core-score-pilar`'s structured output. | `BuildScorePilarSchemaOptions`, `SUBCRITERIOS_BY_PILAR`, `ScorePilarOutput`, `SubcriterioPilar`, `buildScorePilarSchema` | 2 | — |
| `cors.ts` | CORS headers used by every browser-facing edge function in this project. | `corsHeaders` | 210 | — |
| `course-sync-targets.ts` | Para onde as funções de importação de vídeo (AlpaClass / PandaVideo) gravam. | `DEFAULT_SYNC_TARGET`, `SYNC_TARGETS`, `SyncTarget`, `resolveSyncTarget` | 2 | — |
| `course-video-catalog.ts` | Catálogo de vídeos: normaliza o que o Panda e o AlpaClass devolvem num formato só, para o admin ESCOLHER um vídeo em vez de saber o ID de cor. | `CatalogoGrupo`, `CatalogoVideo`, `DEFAULT_PANDA_WORKSPACE`, `formatDuration`, `normalizarAulasAlpa`, `normalizarConteudosAlpa`, `normalizarPastasPanda`, `normalizarVideosPanda` _+4_ | 1 | — |
| `cpf.ts` | Validação de CPF (dígito verificador). Usada pelo checkout público antes de abrir um pedido na pagar.me — o sandbox e a produção recusam CPF malformado com um 422 genérico, então validar aqui… | `formatCpf`, `isValidCnpj`, `isValidCpf`, `isValidCpfOrCnpj`, `onlyDigits` | 1 | — |
| `cs-pool.ts` | Shared CS pool helpers for Core leader/owner interview booking. | `DedupedSlot`, `FetchPoolSlotsOptions`, `HostConflict`, `PoolRpc`, `PoolSlotRow`, `fetchHostSlots`, `fetchPoolSlots`, `findHostConflict` _+3_ | 6 | `tabela consultant_blocked_times`, `tabela consulting_sessions`, `tabela meetings` |
| `cycle-consultant.ts` | Resolve o consultor vinculado a um ciclo do CORE pra alimentar o filtro de Google Calendar no booking (`cs-pool.ts` → `cycleConsultantId`). | `resolveActiveCycleConsultantIdByEngagement`, `resolveCycleConsultantId`, `resolveEngagementCsUserId` | 3 | `tabela cycles`, `tabela engagements` |
| `diagnostico-seed.ts` | Monta o rascunho do Diagnóstico Estrutural (o artifact-GATE `diagnostico_estrutural`) a partir do deck que a IA já gera (`diagnostico_estrutural_report`) — para o consultor revisar e validar em vez… | `ArvoreNodeSubset`, `DeckReportSubset`, `DiagnosticoSeedContent`, `SeedLossRow`, `SeedPilar`, `SeedProblemTreeNode`, `buildDiagnosticoSeed`, `isAiSeed` | 1 | — |
| `email-change-email.ts` | Helper compartilhado: e-mail de confirmação de TROCA DE EMAIL da conta (edge function request-email-change). | `EmailChangeEmailParams`, `EmailChangeEmailResult`, `EmailChangeEmailStatus`, `buildEmailChangeEmail`, `sendEmailChangeEmail` | 1 | `api.resend.com`, `env BRL_EDU_EMAIL_FROM`, `env CONSULTORIA_RESEND_API_KEY`, `env RESEND_API_KEY` |
| `entitlements.ts` | Helpers do modelo de entitlements por empresa (Fases 2–3 TI-390): pertença  = shared.users_companies (usuário pertence à empresa) acesso    = shared.company_entitlements (empresa tem o produto)… | `ensureMembership`, `ensureUserCompanies`, `grantEntitlement`, `grantUserProduct`, `userCompanyIds` | 11 | `tabela companies`, `tabela company_entitlements`, `tabela users_companies` |
| `evolucao-fontes.ts` | Montagem determinística do Relatório de Evolução (Execução Guiada · Controle). | `AcaoPlano`, `FichaKpi`, `KpiLinha`, `MedicaoKpi`, `PLANO_WEEKS`, `contarAcoes`, `mesReferencia`, `montarKpisDoPilar` _+3_ | 1 | — |
| `file-helpers.ts` | Shared helpers for edge functions that need to download a file from Supabase Storage and feed it to Anthropic as a content block. | `DownloadedFile`, `buildContentBlock`, `downloadStorageFile`, `guessMimeType`, `uint8ToBase64` | 2 | — |
| `focus-blast.ts` | Campanha focus_agosto — BRL FOCUS (Gestão Estratégica com IA), Brasília, 28–30 de agosto de 2026. | `FOCUS_BTN_NO`, `FOCUS_BTN_YES`, `FOCUS_CAMPAIGN`, `FOCUS_DEPOIMENTO_DRIVE_URL`, `FOCUS_TAG`, `FOCUS_T_PARTICIPAR`, `FOCUS_T_SEM_INTERESSE`, `FocusOutcome` _+4_ | 2 | `drive.google.com` |
| `gcal-busy.ts` | Busca eventos "Busy" do Google Calendar PESSOAL de um conjunto de usuários pra usar como filtro de disponibilidade no booking do CORE. | `BusyRange`, `fetchGCalBusyMap`, `slotIsoBrazil`, `slotOverlapsBusy` | 1 | `env GOOGLE_CLIENT_ID`, `env GOOGLE_CLIENT_SECRET`, `oauth2.googleapis.com`, `tabela staff_profiles`, `www.googleapis.com` |
| `google-workspace.ts` | — | `CalendarAttachment`, `EventAttendee`, `FetchLike`, `RawTranscriptEntry`, `createMeetSpaceWithTranscription`, `extractDriveFileId`, `extractMeetingCode`, `fetchAllTranscriptEntries` _+8_ | 14 | `env GOOGLE_CLIENT_ID`, `env GOOGLE_CLIENT_SECRET`, `env GOOGLE_WORKSPACE_REFRESH_TOKEN`, `meet.googleapis.com`, `oauth2.googleapis.com` _+1_ |
| `gsengage-mapping.ts` | Mapping layer between Clint (CRM / pipeline) and GS Engage (AI SDR). | `CADENCE_FIELD_KEY`, `CadenceResolution`, `GS_LOST_REASONS`, `IA_GROWTH_ORIGIN_ID`, `LOST_REASON_EXHAUSTED`, `MapResult`, `ORIGIN_ROUTINES`, `STAGE` _+6_ | 2 | — |
| `gsengage.ts` | Shared GS Engage (AI SDR) helpers — https://api.gsengage.com/api/v1 | `GsActivityType`, `GsContactPoint`, `GsLead`, `GsLeadInput`, `GsProspection`, `GsProspectionStatus`, `GsResult`, `GsRoutine` _+12_ | 3 | `api.gsengage.com` |
| `logger.ts` | — | `createLogger` | 74 | — |
| `lp-answers.ts` | As respostas que o comprador deu no formulário da LP, a caminho do pedido. | `LpAnswerValue`, `LpAnswers`, `MAX_ARRAY_ITEMS`, `MAX_KEYS`, `MAX_KEY_LENGTH`, `MAX_TOTAL_BYTES`, `MAX_VALUE_LENGTH`, `RESERVED_KEYS` _+1_ | 1 | — |
| `match-templates.ts` | Helper compartilhado: edge functions de Match leem templates editáveis pelo admin em match.notification_templates. | `RenderedTemplate`, `TemplateChannel`, `TemplateKey`, `loadAndRenderTemplate`, `renderTemplate` | 2 | `tabela notification_templates` |
| `onboarding-email.ts` | Helper compartilhado: e-mail com o magic link do formulário de onboarding pós-contrato ClickSign (fase 4). | `CredentialsEmailParams`, `OnboardingEmailParams`, `OnboardingEmailResult`, `OnboardingEmailStatus`, `ProductAccessEmailParams`, `buildCredentialsEmail`, `buildOnboardingEmail`, `buildProductAccessEmail` _+3_ | 2 | `api.resend.com`, `env BRL_EDU_EMAIL_FROM`, `env CONSULTORIA_RESEND_API_KEY`, `env RESEND_API_KEY` |
| `onboarding-staff-notification.ts` | E-mail interno de notificação de ação do cliente no onboarding pós-contrato ClickSign. | `STAFF_NOTIFICATION_RECIPIENTS`, `StaffNotificationEvent`, `StaffNotificationParams`, `StaffNotificationResult`, `buildStaffNotificationEmail`, `buildStaffNotificationSubject`, `sendStaffNotification` | 1 | `api.resend.com`, `env BRL_EDU_EMAIL_FROM`, `env CONSULTORIA_RESEND_API_KEY`, `env RESEND_API_KEY` |
| `pagarme.ts` | Cliente da API pagar.me v5 (https://docs.pagar.me/reference) — Pix, cobrança única. | `ChargeInfo`, `DEFAULT_BOLETO_DUE_DAYS`, `DEFAULT_PIX_EXPIRES_IN`, `FetchLike`, `OrderCustomer`, `OrderInput`, `PAGARME_PROD_BASE`, `PAGARME_SANDBOX_BASE` _+17_ | 2 | `api.pagar.me`, `sdx-api.pagar.me` |
| `parse-ai-json.ts` | Robust JSON extraction + Anthropic call wrapper for Maestro activity edge functions. | `AnthropicMessage`, `AnthropicToolDef`, `CallAnthropicJsonError`, `CallAnthropicJsonOptions`, `CallAnthropicJsonResult`, `CallAnthropicToolError`, `CallAnthropicToolOptions`, `CallAnthropicToolResult` _+3_ | 19 | `api.anthropic.com` |
| `password.ts` | Server-side password policy (BRL-183) — the enforcement copy. | `LEAKED_PASSWORD_MESSAGE`, `PASSWORD_MAX_BYTES`, `PASSWORD_MIN_LENGTH`, `PasswordContext`, `PasswordPolicyResult`, `checkPassword`, `isPasswordLeaked`, `validatePassword` | 9 | `api.pwnedpasswords.com` |
| `perfil-ideal-schema.ts` | Zod schema do "Perfil Ideal por Área" gerado a partir da entrevista do dono. | `PERFIL_AREA_IDS`, `PERFIL_BLOCK_KEYS`, `PerfilAreaId`, `PerfilBlockKey`, `PerfilIdealArtifactContent`, `PerfilIdealContent`, `perfilIdealSchema` | 1 | — |
| `priorizacao-seed.ts` | Semeia o documento-gate `mapa_decisao` (a "Decisão estratégica" da Priorização) a partir do relatório que a IA já gera (`mapa_decisao_report`) — o consultor revisa, ajusta e assina em vez de redigir… | `MapaDecisaoSeedContent`, `SeedPilar`, `buildMapaDecisaoSeed`, `isMapaAiSeed` | 1 | — |
| `product-grants.ts` | Conceder um PROGRAMA (bundle) a alguém: o que "comprar o IRON" ou "assinar o contrato Vanguard" significa em termos de acesso. | `ProductGrant`, `applyProductGrants`, `loadBundleGrants`, `loadOfferGrants` | 2 | `tabela event_enrollments`, `tabela paid_subscriptions`, `tabela product_bundle_items`, `tabela user_roles_v2` |
| `profile.ts` | Shared helpers for reconstructing a user's logical profile (empresa, publico, produto, ticket_medio, nicho, dores) used by activity edge functions to pre-fill context. | `PROFILE_KEY_MAPPINGS`, `fetchAtlasBusinessProfile`, `fetchLatestInputByKey`, `fetchLatestOutputByKey`, `fetchMaestroBusinessProfile`, `fetchProfileFromHistory`, `fetchSalusBusinessProfile`, `fetchWorkspaceMemberIds` _+1_ | 34 | `tabela activity_submissions`, `tabela companies`, `tabela profiles`, `tabela users_companies` |
| `revenue-brackets.ts` | Faixas de faturamento mensal (REVENUE_BRACKETS) → ponto médio numérico. | `REVENUE_BRACKET_MIDPOINTS`, `revenueBracketToNumeric` | 5 | — |
| `salus-blast.ts` | Campanha salus_agosto — constantes e classificação dos botões do template. | `MSG_SALUS_INTERESSE`, `MSG_SALUS_SEM_INTERESSE`, `SALUS_CAMPAIGN`, `SALUS_TAG`, `SalusOutcome`, `classifySalusButton` | 2 | — |
| `sentry.ts` | — | `captureError`, `flush` | 59 | `env ENVIRONMENT`, `env SENTRY_DSN` |
| `uazapi.ts` | UAZAPI WhatsApp helpers shared across edge functions. | `SendWhatsAppOptions`, `SendWhatsAppResult`, `WhatsAppInstance`, `formatPhone`, `sendWhatsApp` | 3 | — |
| `welcome-email.ts` | Helper compartilhado: e-mail de boas-vindas disparado logo após o cadastro self-service da empresa (edge function register-company). | `WelcomeEmailParams`, `WelcomeEmailResult`, `WelcomeEmailStatus`, `buildWelcomeEmail`, `sendWelcomeEmail` | 1 | `api.resend.com`, `brllabs.com.br`, `env BRL_EDU_EMAIL_FROM`, `env CONSULTORIA_RESEND_API_KEY`, `env PUBLIC_APP_URL` _+2_ |
| `whatsapp.ts` | Shared helpers for the official WhatsApp Cloud API (Meta Graph). | `ReplyButton`, `SendResult`, `TEMPLATE_LANG`, `TemplateParam`, `WhatsAppConfig`, `brPhoneVariants`, `getWhatsAppConfig`, `normalizeBrPhone` _+7_ | 2 | `env WHATSAPP_ACCESS_TOKEN`, `env WHATSAPP_GRAPH_VERSION`, `env WHATSAPP_PHONE_NUMBER_ID`, `env WHATSAPP_TEMPLATE_LANG`, `env WHATSAPP_TOKEN` _+1_ |


## 7. Camada de acesso a dados no front: hooks

Nenhum componente fala com o Supabase direto: todo acesso passa por um hook em `src/hooks`, que embala a query/mutation no React Query.
É isso que dá cache, revalidação e um ponto único para mexer na consulta. A `queryKey` é o contrato do cache — quem invalida precisa dela.


### 7.8 Hooks transversais (71)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `use-mobile.tsx` | — | `useIsMobile` | — | — | — | — | — | 0/0 |
| `use-toast.ts` | — | `reducer` | — | — | — | — | — | 0/0 |
| `useActiveCompany.ts` | Consumer-facing API around the localStorage active-company store. | `useActiveCompany` | — | — | — | — | — | 0/0 |
| `useAdminDashboard.ts` | — | `useAdminKpis`, `useAdminPipelineData`, `useAdminConsultantWorkload`, `useAdminMaturityByPillar` _+9_ | supabase · public+vanguard | `companies`, `company_tasks`, `company_team_members`, `company_timeline_events`, `consulting_sessions`, `diagnostic_answers` _+4_ | `get_maturity_by_pillar` | — | `["admin-dashboard-activity-timeline"]`, `["admin-dashboard-bottlenecks"]` _+11_ | 14/0 |
| `useAggregatedAvailability.tsx` | Largura da janela de agendamento (dias selecionáveis a partir da âncora). | `BOOKING_WINDOW_DAYS`, `computeBookingMaxDate`, `SLOT_BUFFER_MINUTES`, `FIXED_SLOTS` _+3_ | supabase · public+vanguard | `consultant_blocked_times`, `consultant_holiday_overrides`, `consulting_sessions`, `profiles`, `user_roles_v2` | `get_consultant_internal_busy_times` | `get-gcal-busy` | `['all-consultant-blocks', consultantIds, format(startDate, 'yyyy-MM-dd'), format(endDate, 'yyyy-MM-dd')]`, `['all-consultant-gcal-busy', consultantIds, fromStr, toStr]` _+3_ | 7/0 |
| `useAiFieldValidation.ts` | — | `useAiFieldValidation` | supabase · public+vanguard | — | — | — | — | 0/0 |
| `useAssignedConsultant.ts` | Fetches the consultant assigned to this company from the most recent devolutiva session. | `useAssignedConsultant` | supabase · public+vanguard | `consulting_sessions` | — | — | `["assigned-consultant", company?.id]` | 2/0 |
| `useAuth.tsx` | — | `useAuth` | supabase · public+vanguard | — | — | — | — | 0/0 |
| `useAutoAdvanceMeeting.ts` | Auto-advances journey_status when a KR or final meeting's scheduled time has passed. | `useAutoAdvanceMeeting` | supabase · public+vanguard | `companies`, `consulting_sessions` | — | — | `["company-details", company.id]`, `["planejamento-session", company.id]` | 2/0 |
| `useBrandAudit.ts` | — | `useSaveBrandAudit`, `useGenerateBrandAuditAi`, `useBrandAuditSession`, `useLatestBrandAudit` _+3_ | supabase · public+vanguard | `brand_audit_sessions` | — | `generate-brand-audit-report` | `["brand-audit-latest", company?.id]`, `["brand-audit-latest"]` _+1_ | 5/6 |
| `useCSOptions.tsx` | Mirror de `useConsultantOptions` mas filtrando por `role = 'cs'`. | `useCSOptions` | supabase · public+vanguard | `profiles`, `user_roles_v2` | — | — | `["cs-options", { includeInactive, forCore }]` | 2/0 |
| `useChatMessages.tsx` | Hook for client chat (auto uses their company). | `useClientChatMessages`, `useStaffChatMessages`, `useUnreadCompanyChats`, `useChatRecipient` _+1_ | supabase · public+vanguard | `chat_messages`, `chat_participants`, `companies`, `company_team_members`, `profiles` | `core_my_read_message_ids`, `mark_chat_messages_read_for_client`, `mark_core_chat_read` | — | `['chat-historical-left-at', companyId, product, user?.id]`, `['chat-messages', company?.id, product]` _+10_ | 10/10 |
| `useChatParticipants.ts` | Participantes do chat de uma empresa, scoped por produto. | `useChatParticipants`, `useChatHistoryCount` | supabase · public+vanguard | `chat_participants`, `profiles` | — | — | `["chat-history-count", user?.id, product]`, `["chat-participants", companyId, product]` _+4_ | 5/3 |
| `useChatRealtimeSync.ts` | — | `useChatRealtimeSync`, `ChatRealtimeSync` | supabase · public+vanguard | — | — | — | — | 2/0 |
| `useChatSuggestionAgent.ts` | — | `useChatSuggestionAgent` | supabase · public+vanguard | `chat_ai_suggestions` | — | `chat-triage-agent` | — | 0/0 |
| `useCheckout.ts` | Hooks do checkout público (pagar.me). | `useCheckoutOffer`, `useQuote`, `useCreateOrder`, `useOrderStatus` _+2_ | supabase · public+vanguard | — | — | `checkout-offer`, `checkout-quote`, `pagarme-create-order`, `pagarme-order-status` | `["checkout-offer", slug]`, `["checkout-order-status", statusToken]` _+1_ | 4/2 |
| `useCheckoutOffers.ts` | Hooks da aba Eventos — o catálogo de checkouts que a equipe interna cria. | `SELLABLE_PRODUCTS`, `productLabel`, `PAYMENT_METHOD_LABELS`, `useProductBundles` _+15_ | supabase · public+vanguard | `checkout_coupons`, `checkout_offers`, `companies`, `payment_orders`, `product_bundle_items`, `product_bundles` _+1_ | — | — | `["checkout-buyers"]`, `["checkout-coupons", offerId]` _+4_ | 12/5 |
| `useClientInvites.ts` | — | `useClientInvites`, `useSendClientInvite` | supabase · public+vanguard | `client_invites` | — | `cs-send-client-invite` | — | 4/2 |
| `useCompaniesList.ts` | Lista enxuta de empresas para pickers de CS/admin (ex.: marcar reunião pela Agenda). | `useCompaniesList` | supabase · public+vanguard | `companies` | — | — | `["companies-list"]` | 2/0 |
| `useCompany.tsx` | Hook para buscar perfil do usuário atual | `useProfile`, `useUserCompany`, `useUpdateProfile`, `useUserRole` _+2_ | supabase · public+vanguard | `companies`, `company_data`, `profiles`, `user_roles_v2` | — | — | `['company', effectiveCompanyId]`, `['profile', user?.id]` _+1_ | 6/2 |
| `useCompanyDetails.tsx` | Hook principal | `useCompanyDetails` | supabase · public+vanguard | `companies`, `company_contacts`, `company_data`, `company_notes`, `company_tasks`, `company_team_members` _+4_ | — | — | `['company-client-whatsapp', companyId]`, `['company-consulting-sessions', companyId]` _+7_ | 12/7 |
| `useCompanyProducts.ts` | Lists the products available *through a given company*, via the get_company_products RPC. | `useCompanyProducts` | supabase · public+vanguard | — | `get_company_products` | — | `["company-products", user?.id, companyId]` | 2/0 |
| `useConsultantBlocks.tsx` | — | `useConsultantBlocksRange`, `useCreateConsultantBlocks`, `useDeleteConsultantBlock` | supabase · public+vanguard | — | — | — | `["all-consultant-blocks"]`, `["all-consultant-sessions"]` _+2_ | 6/3 |
| `useConsultantHolidayOverrides.tsx` | — | `useConsultantHolidayOverridesRange`, `useCreateHolidayOverride`, `useDeleteHolidayOverride` | supabase · public+vanguard | — | — | — | `["all-consultant-holiday-overrides"]`, `[QUERY_ROOT, "range", startDate, endDate, idsKey]` _+1_ | 6/3 |
| `useConsultantOptions.tsx` | Lista consultores para seletores (bloquear horário, convidar para cronograma, adicionar ao chat, etc.). | `useConsultantOptions` | supabase · public+vanguard | `profiles`, `user_roles_v2` | — | — | `["consultant-options", { includeInactive, forCore }]` | 2/0 |
| `useConsultantSpecialties.ts` | Especialidades de um consultor — shared.consultant_specialties. | `useConsultantSpecialties`, `useAllConsultantSpecialties`, `useUpdateConsultantSpecialties` | supabase · public+vanguard | `consultant_specialties` | — | — | `["consultant-specialties", "all"]`, `["consultant-specialties", userId]` | 5/2 |
| `useConsulting.tsx` | Hook para buscar consultores ativos | `useConsultants`, `useCompanySessions`, `useDevolutivaStatus` | supabase · public+vanguard | `consulting_sessions`, `profiles`, `staff_profiles`, `user_roles_v2` | — | — | `['company-sessions', company?.id]`, `['consultants']` _+1_ | 4/0 |
| `useConsultorData.tsx` | — | `useConsultorData` | supabase · public+vanguard | `company_contacts`, `company_data`, `company_tasks`, `company_team_members`, `consulting_sessions`, `nps_surveys` | — | — | `['consultor-companies', user?.id]`, `['consultor-company-contacts', companyIds]` _+4_ | 8/2 |
| `useContactsIntake.ts` | Programa que veio do BRL Mail (Vanguard / Iron Business). | `intakeProgram`, `intakeCsResponsavel`, `useContactsIntake`, `useValidateIntake` _+1_ | supabase · public+vanguard | `companies`, `contacts_intake_pending` | — | `cs-validate-intake` | `["cadastros"]`, `["companies-picker"]` _+2_ | 5/2 |
| `useCourseVideoCatalog.ts` | Catálogo de vídeos do Panda / AlpaClass, para o admin escolher em vez de colar um ID. | `useCatalogoGrupos`, `useCatalogoVideos` | supabase · public+vanguard | — | — | `list-course-videos` | `["catalogo-video", fonte, "grupos"]`, `["catalogo-video", fonte, "videos", grupoId]` | 3/0 |
| `useCronogramMeetings.ts` | — | `useCronogramMeetings` | — | — | — | — | — | 0/0 |
| `useCsCronograma.tsx` | — | `useUserTeam`, `useMyCronogramaEvents`, `useTeamCronogramaEvents`, `useConsultantTeamEventsInMonth` _+5_ | supabase · public+vanguard | `profiles` | — | — | `["all-consultant-internal-events"]`, `[QUERY_ROOT, "consultant-team-month", key]` _+4_ | 11/5 |
| `useCsNotifications.ts` | BRL-349 — feed de notificações do CS (read-model). | `mapJourneyStatus`, `useCsNotifications` | supabase · public+vanguard | `chat_messages`, `chat_participants`, `companies`, `company_team_members`, `company_timeline_events`, `kr_evidence_review` _+1_ | — | — | `["cs-notifications", user?.id]` | 2/0 |
| `useDiagnosticFlow.tsx` | Hook para buscar todos os blocos (pilares) do diagnóstico 360 | `useDiagnosticBlocks`, `useUserDiagnosticSession`, `useDiagnosticAnswers`, `useBlockProgress` _+2_ | supabase · public+vanguard | `companies`, `diagnostic_answers`, `diagnostic_blocks`, `diagnostic_questions`, `diagnostic_sessions`, `diagnostic_templates` | — | — | `['diagnostic-answers', sessionId]`, `['diagnostic-blocks']` _+2_ | 8/5 |
| `useDiagnosticoNavegacao.ts` | Auto-avanço e atalhos de teclado ao responder um diagnóstico. | `avancaSozinho`, `respostaPorTecla`, `useDiagnosticoNavegacao` | — | — | — | — | — | 0/0 |
| `useDiagnostics.tsx` | Hook para buscar diagnóstico completo (com blocos e perguntas) | `useDiagnostic`, `useDiagnostics`, `useDiagnosticSession`, `useDiagnosticAnswers` | supabase · public+vanguard | `diagnostic_answers`, `diagnostic_blocks`, `diagnostic_questions`, `diagnostic_sessions`, `diagnostic_templates` | — | — | `['diagnostic', slug]`, `['diagnostic-answers', sessionId]` _+2_ | 8/5 |
| `useEffectiveProductAccess.ts` | Acesso EFETIVO a um produto = acesso próprio (shared.product_access, via get_my_products) ∪ acesso herdado da empresa ATIVA (get_company_products = produtos… | `useEffectiveProductAccess` | — | — | — | — | — | 0/0 |
| `useGlossario.ts` | Normaliza um termo para chave de lookup: minúsculo, sem acentos, trim. | `normalizeTermo`, `useGlossario` | supabase · public+vanguard | `glossario_termos` | — | — | `["glossario", produto]` | 2/0 |
| `useHealthScore.ts` | — | `useHealthScoreEvents`, `useAdjustHealthScore`, `useReverseHealthEvent` | supabase · public+vanguard | `health_score_events`, `profiles` | `cs_adjust_health_score`, `cs_reverse_health_event` | — | `["company-details", companyId]`, `["consultor-companies"]` | 5/3 |
| `useImpersonation.ts` | Reads the impersonation stash (set in localStorage by startImpersonation). | `useImpersonation` | — | — | — | — | — | 0/0 |
| `useInboxConversations.ts` | — | `useInboxConversations` | supabase · public+vanguard | `chat_messages`, `chat_participants`, `companies`, `company_team_members` | — | — | `["inbox-concluded-companies", user?.id]`, `["inbox-conversations", filter, activeCompanies.map((c) => c.id)]` _+2_ | 5/0 |
| `useKrEvidenceReview.ts` | A link inside a consultant feedback entry. | `hasFeedbackContent`, `krActionKey`, `useKrEvidenceReview`, `useKrEvidenceRejections` _+3_ | supabase · public+vanguard | `kr_evidence_feedback`, `kr_evidence_rejections`, `kr_evidence_review` | — | — | `["company"]` | 7/3 |
| `useKrMeetingRedirect.ts` | Single source of truth for "should the client be auto-redirected to schedule the KR meeting?". | `useKrMeetingRedirect` | supabase · public+vanguard | `consulting_sessions`, `kr_evidence_review` | — | — | `["kr-gate-completed", companyId, krNumber]` | 2/0 |
| `useKrNps.ts` | — | `useKrNps` | supabase · public+vanguard | `nps_surveys` | — | — | `["kr-nps", consultingSessionId, user?.id]`, `["kr-nps", consultingSessionId]` | 4/2 |
| `useKrPendingValidations.ts` | company_id → number of KR evidences awaiting this consultant's validation. | `useKrPendingValidations` | supabase · public+vanguard | `consulting_sessions`, `kr_evidence_review` | — | — | `["kr-pending-validations", user?.id]` | 2/0 |
| `useMapaAceleracao.ts` | Lista de leads do Mapa de Aceleração com perfil resumido, andamento e resultado. | `useMapaAceleracaoLeads`, `useMapaAceleracaoDetalhe` | supabase · public+vanguard | `leads`, `mini_quiz_profile`, `mini_quiz_progress`, `mini_quiz_submissions` | — | — | `["mapa-aceleracao", "detalhe", leadId]`, `["mapa-aceleracao", "leads"]` | 3/0 |
| `useMaterialStatuses.tsx` | Persists material statuses (uploaded / not_available) in diagnostic_sessions.metadata. | `useMaterialStatuses`, `areMaterialsResolved` | supabase · public+vanguard | `diagnostic_sessions` | — | — | `['material-statuses', sessionId]` | 4/2 |
| `useMiniQuiz.ts` | — | `useMiniQuiz` | supabase · public+vanguard | — | — | `submit-mini-quiz`, `track-mini-quiz-progress` | — | 0/0 |
| `useMonitoriaNps.ts` | — | `useMonitoriaNps` | supabase · public+vanguard | `nps_surveys` | — | — | `["monitoria-nps", monitoriaId, user?.id]`, `["monitoria-nps", monitoriaId]` | 4/2 |
| `useNotificationState.ts` | BRL-349 — estado de leitura do feed de notificações da equipe interna. | `useNotificationState` | supabase · public+vanguard | `cs_notification_state` | — | — | `["notification-state", product, user?.id]` | 4/3 |
| `useNpsSurvey.ts` | — | `useNpsSurvey` | supabase · public+vanguard | `nps_surveys` | — | — | `["nps-survey", company?.id]` | 4/2 |
| `useOkrStartDate.ts` | Fetches the date when a specific OKR phase started for a company, by querying the journey_status_change event in company_timeline_events. | `useOkrStartDate` | supabase · public+vanguard | `company_timeline_events` | — | — | `["okr-start-date", companyId, krNumber]` | 2/0 |
| `useOnboarding.tsx` | — | `useUserOnboarding`, `useCompanyOnboardingComplete`, `useOnboardingProgress`, `useUpdateOnboarding` _+1_ | supabase · public+vanguard | `user_onboarding` | `is_my_company_onboarding_complete` | — | `['company-onboarding-complete', company?.id]`, `['user-onboarding', user?.id]` | 6/3 |
| `usePendingKrNps.ts` | Lists consulting_sessions the consultant has unlocked for NPS that the current user hasn't answered yet. | `usePendingKrNps` | supabase · public+vanguard | `consulting_sessions`, `nps_surveys` | — | — | `["pending-kr-nps", company?.id, user?.id]` | 2/0 |
| `usePlanejamento.ts` | Check if a KPI entry is completed (handles both old boolean and new evidence format) | `isKpiCompleted`, `getKpiEvidence`, `getEvidenceFiles`, `computeOverallProgress` _+1_ | supabase · public+vanguard | `consulting_sessions`, `kr_evidence_review` | — | — | `["planejamento-session", company?.id]` | 4/2 |
| `usePlanejamentoMarketing.ts` | — | `usePlanejamentoMarketing` | supabase · public+vanguard | `brand_audit_sessions` | — | — | `["marketing-planning-session", company?.id]` | 4/2 |
| `usePlanningProgress.ts` | — | `useUpdatePlanningProgress` | supabase · public+vanguard | — | `update_planning_progress` | — | `["report-statuses", sessionId]` | 2/2 |
| `useProductAccess.ts` | — | `useProductAccess` | supabase · public+vanguard | — | `get_my_products` | — | `['product-access', user?.id]` | 2/0 |
| `useProductVisibility.ts` | — | `useProductVisibility`, `useIsProductVisible`, `useToggleProductVisibility` | supabase · public+vanguard | `product_visibility` | — | — | — | 4/2 |
| `useProductsByCompany.ts` | Produtos disponíveis através de CADA empresa da lista, via a mesma RPC get_company_products de useCompanyProducts (inclusive a MESMA queryKey, pra… | `useProductsByCompany` | supabase · public+vanguard | — | `get_company_products` | — | `["company-products", user?.id, companyId]` | 0/0 |
| `useReportGeneration.ts` | ── Generate Executive Report ───────────────────────────────── | `useGenerateExecutiveReport`, `useGenerateImplementationTimeline`, `useGenerateDevolutiva`, `useReportStatuses` | supabase · public+vanguard | `consulting_sessions` | — | `generate-ai-report`, `generate-executive-report`, `generate-implementation-timeline` | `["report-statuses", sessionId]` | 2/4 |
| `useRequestBrowserNotifications.ts` | BRL-348 — pede a permissão nativa de notificação ao ENTRAR no CORE (staff). | `useRequestBrowserNotifications` | — | — | — | — | — | 0/0 |
| `useResetDiagnostic.ts` | — | `useResetDiagnostic` | supabase · public+vanguard | `diagnostic_answers`, `diagnostic_block_scores`, `diagnostic_sessions` | — | — | `["carteira-diagnostic-session"]`, `["company-details"]` _+2_ | 2/2 |
| `useSessionAtas.ts` | — | `sessionAtasKey`, `useSessionAtas`, `useGenerateAta` | supabase · public+vanguard | `consulting_sessions` | — | `generate-meeting-ata` | — | 2/2 |
| `useSharedDataSync.ts` | — | `useSharedDataSync`, `SharedDataSync` | supabase · public+vanguard | — | — | — | — | 2/0 |
| `useToggleKrNps.ts` | Existing consulting_sessions.id, when one exists for this KR. | `useToggleKrNps` | supabase · public+vanguard | `company_team_members`, `consulting_sessions` | — | — | `["consulting-sessions-with-nps"]`, `["pending-kr-nps", companyId]` | 2/2 |
| `useTrilhas.ts` | ── Fetch all modulos + aulas ──────────────────────────────────── | `useTrilhaModulos`, `useAulaLikes`, `useToggleAulaLike`, `useAulaComments` _+14_ | supabase · public+vanguard | `profiles`, `trilha_aula_comments`, `trilha_aula_completions`, `trilha_aula_likes`, `trilha_aula_ratings`, `trilha_aula_video_progress` _+5_ | — | — | `["trilha-comments", aulaId]`, `["trilha-completed-aulas", profile?.id]` _+10_ | 17/9 |
| `useUnassignedClients.ts` | BRL-349 — clientes do Vanguard sem CS responsável. | `useUnassignedClientsCount`, `useClaimCompanyAsCs` | supabase · public+vanguard | `chat_messages`, `companies`, `company_team_members` | — | — | `["inbox-conversations"]`, `["inbox-linked-companies"]` _+3_ | 4/2 |
| `useUnreadTabBadge.ts` | BRL-348 — badge de não-lidas na aba do navegador. | `useUnreadTabBadge` | — | — | — | — | — | 0/0 |
| `useUserCompanies.ts` | Lists every company the current user belongs to, from BOTH association sources, de-duplicated: 1. | `useUserCompanies` | supabase · public+vanguard | `companies`, `profiles`, `users_companies` | — | — | `["user-companies", user?.id]` | 2/0 |
| `useVanguardUnreadCompanyChats.ts` | BRL-349 — empresas do consultor/CS com mensagem de cliente não lida no Vanguard. | `useVanguardUnreadCompanyChats` | supabase · public+vanguard | `chat_messages`, `chat_participants`, `company_team_members` | — | — | `["vanguard-unread-company-chats", user?.id]` | 2/0 |


### 7.1 Hooks de academia (20)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `academiaDb.ts` | Ponto ÚNICO de acesso ao schema `academia`. | `academiaTable`, `academiaRpc`, `ACADEMIA_KEY` | supabase · public+vanguard | — | — | — | — | 0/0 |
| `useAcademiaAccess.ts` | Acesso ao produto Academia do Gestor. | `useAcademiaAccess` | — | — | — | — | — | 0/0 |
| `useAcademiaAcompanhamento.ts` | — | `useAlunos`, `useTrajetoria`, `useTentativasDoAluno`, `useDiagnosticoDoAluno` | — | — | — | — | `[...ACOMP_KEY, "alunos"]`, `[...ACOMP_KEY, "diagnostico", matriculaId]` _+2_ | 5/0 |
| `useAcademiaAdmin.ts` | CRUD e reordenação do conteúdo da Academia (admin). | `useAcademiaConteudo`, `useCreateModulo`, `useUpdateModulo`, `useDeleteModulo` _+10_ | — | — | — | — | `[...ADMIN_KEY, "disciplinas"]`, `[ACADEMIA_KEY, "modulos"]` | 5/13 |
| `useAcademiaAgenda.ts` | — | `AGENDA_KEY`, `useAgendaAcademia`, `useBloqueiosAcademia`, `useCriarBloqueioAcademia` _+6_ | supabase · public+vanguard | `consultant_blocked_times`, `cs_pool`, `profiles`, `staff_profiles` | — | `academia-create-meeting`, `academia-delete-meeting`, `academia-reschedule-meeting` | `[...AGENDA_KEY, "bloqueios", de, ate]`, `[...AGENDA_KEY, "pool", papel]` _+1_ | 11/7 |
| `useAcademiaAta.ts` | Ata da devolutiva. | `ATA_KEY`, `useMinhaAta`, `useMinhasAtas`, `useAtasParaRevisar` _+4_ | supabase · public+vanguard | — | — | `generate-academia-ata` | `[...ATA_KEY, "minha"]`, `[...ATA_KEY, "minhas"]` _+1_ | 9/5 |
| `useAcademiaAvaliacoes.ts` | Avaliações da Academia: exercício dentro da videoaula, prova de módulo e prova final da trilha — um motor só, três escopos. | `useAvaliacoes`, `useQuestoesAdmin`, `useQuestoesPublicas`, `useMinhasTentativas` _+13_ | — | — | — | — | `[...AV_KEY, "questoes-admin", avaliacaoId]`, `[...AV_KEY, "questoes-admin", vars.avaliacaoId]` _+10_ | 16/13 |
| `useAcademiaBoasVindas.ts` | — | `useBoasVindasPassos`, `useBoasVindasConfirmados`, `useConfirmarPasso`, `useDesconfirmarPasso` _+3_ | — | — | — | — | `[...BV_KEY, "progresso", profile?.id]`, `[...BV_KEY, "progresso"]` _+2_ | 9/6 |
| `useAcademiaCapas.ts` | Capa da aula: enviar, aplicar em lote e remover. | `BUCKET_CAPAS`, `usePodeEditarConteudo`, `useAplicarCapa`, `useRemoverCapa` | supabase · public+vanguard | — | — | — | `[ACADEMIA_KEY, "pode-editar-conteudo"]`, `[ACADEMIA_KEY]` | 4/3 |
| `useAcademiaConclusao.ts` | Conclusão do programa e certificado. | `CONCLUSAO_KEY`, `useProgressoConclusao`, `useMeuCertificado`, `useRegistrarConclusao` | — | — | — | — | `[...CONCLUSAO_KEY, "certificado"]`, `[...CONCLUSAO_KEY, "progresso"]` _+1_ | 5/2 |
| `useAcademiaCorrecao.ts` | Fila de correção manual. | `CORRECAO_KEY`, `useFilaCorrecao`, `useRespostasDaTentativa`, `useCorrigirResposta` | — | — | — | — | `[...CORRECAO_KEY, "fila"]`, `[...CORRECAO_KEY, "respostas", tentativaId]` _+1_ | 5/2 |
| `useAcademiaDiagnostico.ts` | Blocos + perguntas numa única ida ao banco. | `useDiagnosticoBlocos`, `useDiagnosticoSessao`, `useIniciarDiagnostico`, `useDiagnosticoRespostas` _+11_ | — | — | — | — | `[...DIAG_KEY, "area-da-dor"]`, `[...DIAG_KEY, "bloco-scores", sessaoId]` _+5_ | 15/11 |
| `useAcademiaJornada.ts` | — | `ETAPA_ORDEM`, `ETAPA_LABELS`, `ETAPA_ROTA`, `useMinhaMatricula` _+3_ | — | — | — | — | `[ACADEMIA_KEY, "minha-jornada"]`, `[ACADEMIA_KEY, "minha-matricula", profile?.id]` _+1_ | 5/2 |
| `useAcademiaMateriais.ts` | Materiais de apoio: planilha modelo, livro didático, gabarito. | `ACADEMIA_MATERIALS_BUCKET`, `MATERIAL_KIND_LABELS`, `useMateriais`, `useUploadMaterial` _+3_ | supabase · public+vanguard | — | — | — | — | 7/5 |
| `useAcademiaMensagens.ts` | Chat do aluno com o time da Academia. | `MENSAGENS_KEY`, `useMinhaMatriculaId`, `useMensagens`, `useEnviarMensagem` _+7_ | supabase · public+vanguard | `profiles` | — | — | `[...MENSAGENS_KEY, matriculaId]`, `[ACADEMIA_KEY, "conversas"]` _+4_ | 12/5 |
| `useAcademiaRelatorio.ts` | O relatório do diagnóstico. | `RELATORIO_KEY`, `useMeuRelatorio`, `useRelatoriosParaRevisar`, `useGerarRelatorio` _+3_ | supabase · public+vanguard | — | — | `generate-academia-relatorio` | `[...RELATORIO_KEY, "meu"]`, `[...RELATORIO_KEY, "revisao"]` | 8/5 |
| `useAcademiaReunioes.ts` | Agendamento da devolutiva. | `useSlotsDevolutiva`, `useMinhaDevolutiva`, `useMarcarDevolutiva`, `useMinhasReunioes` | supabase · public+vanguard | — | — | — | `[...REUNIOES_KEY, "minha"]`, `[...REUNIOES_KEY, "slots"]` _+1_ | 6/2 |
| `useAcademiaSequencia.ts` | — | `SEQUENCIA_KEY`, `useSequenciaDoAluno`, `useMarcarMarcoVisto`, `useDiasDaSemana` | — | — | — | — | `[...SEQUENCIA_KEY, "semana", ancora]`, `[...SEQUENCIA_KEY, dia]` | 6/2 |
| `useAcademiaTrilha.ts` | Trilha da Academia do Gestor. | `useAcademiaDisciplinas`, `modulosDe`, `useEnsureMatricula`, `useAcademiaCompletedAulas` _+5_ | — | — | — | — | `[ACADEMIA_KEY, "completions", profile?.id]`, `[ACADEMIA_KEY, "completions"]` _+5_ | 9/3 |
| `useImportacaoDiagnostico.ts` | A proposta CRUA da IA. Nunca é reescrita — é a régua do diff. */ resultado: PayloadIA \| null; /** O que o admin editou. */ rascunho: Rascunho \| null; model:… | `TAMANHO_MAXIMO_PDF`, `useImportacaoAtual`, `useCriarImportacao`, `useReprocessarImportacao` _+3_ | supabase · public+vanguard | — | — | `academia-importar-diagnostico` | `[ACADEMIA_KEY, "diagnostico", "blocos"]` | 7/6 |


### 7.2 Hooks de atlas (7)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `useAtlasActivity.ts` | Atlas activity hooks. Three things: - useActivityDefinition(key)  — read the catalog row (title, kind, system_prompt) - useActivitySubmission(key)  — read the… | `useAtlasActivityTitles`, `useActivityDefinition`, `useActivitySubmission`, `useSaveActivitySubmission` | supabase · public+vanguard | `activity_definitions`, `activity_submissions` | — | — | `['atlas-activity-definition', activityKey]`, `['atlas-activity-submission', activityKey, user?.id]` _+2_ | 6/2 |
| `useAtlasActivitySubmission.ts` | — | `useAtlasActivitySubmission` | supabase · public+vanguard | `activity_submissions` | — | — | — | 5/2 |
| `useAtlasProfile.ts` | — | `useAtlasProfile` | supabase · public+vanguard | `activity_submissions`, `companies`, `profiles`, `users_companies` | — | — | `['atlas-my-business-profile', user?.id]` | 2/0 |
| `useAtlasProgram.ts` | Atlas (Focus 2026) doesn't have an event-vs-paid split — every Atlas user sees the full program. | `useAtlasProgram` | — | — | — | — | — | 0/0 |
| `useAtlasProgramState.ts` | Mirrors useProgramState (maestro) for the atlas schema. | `useAtlasProgramState` | supabase · public+vanguard | `program_state` | `toggle_essenciais`, `toggle_module`, `toggle_tool` | — | — | 4/4 |
| `useAtlasRole.ts` | Mirrors useMaestroRole: read shared.user_roles_v2 scoped to product='atlas'; if no row exists, call atlas.ensure_user_role() which self-heals the (entitlement… | `useAtlasRole` | supabase · public+vanguard | `user_roles_v2` | `ensure_user_role` | — | `["atlas-role", user?.id]` | 2/0 |
| `useMustCompleteAtlasSetup.ts` | Setup gate for Atlas users. | `useMustCompleteAtlasSetup` | — | — | — | — | — | 0/0 |


### 7.3 Hooks de core (40)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `useArquiteturaView.ts` | Junta tudo que a tela de Arquitetura precisa (ciclo, matriz, artefatos da Fase 4, medições de KPI, participantes) e resolve o view-model puro. | `asObject`, `useArquiteturaView` | coreClient · core | — | — | — | — | 0/0 |
| `useArtifacts.ts` | Canonical artifact types the product recognizes. | `ARTIFACT_TYPES`, `useArtifacts`, `useArtifact`, `useUpdateArtifactContent` _+5_ | coreClient · core | `artifacts` | — | — | `["core", "artifact", artifactId]`, `["core", "artifact", data.id]` | 10/6 |
| `useCSAvailability.ts` | — | `useCSAvailability`, `useBookDonoInterview`, `useDevolutivaAvailability`, `useBookDevolutiva` | — | — | — | `core-book-devolutiva`, `core-book-dono-interview`, `core-get-cs-availability` | `["core", "meetings"]`, `[...csAvailabilityKey(engagementId, "devolutiva"), days ?? null]` | 6/3 |
| `useClassifyLeaderPilar.ts` | — | `useClassifyLeaderPilar` | supabase · public+vanguard | — | — | `core-classify-leader-pilar` | — | 0/0 |
| `useConnectGoogleCalendar.ts` | Dispara o fluxo OAuth pra conectar a conta Google do usuário ao CORE/Vanguard. | `useConnectGoogleCalendar` | supabase · public+vanguard | — | — | `google-calendar-auth` | — | 2/0 |
| `useConsolidacaoView.ts` | Junta tudo que a tela de Consolidação precisa e resolve o view-model puro. | `useConsolidacaoView` | coreClient · core | — | — | — | — | 0/0 |
| `useCoreAccess.ts` | Returns whether the current user has entitlement to the CORE product. | `useCoreAccess` | — | — | — | — | — | 0/0 |
| `useCoreAgenda.ts` | Linha de reunião enriquecida que a tela /core/agenda usa: junta os dados de `core.meetings` com o nome da empresa do engagement + nomes/emails do consultor e… | `useCoreAgendaMeetings`, `staffUpcomingMeetingsKey`, `useStaffUpcomingMeetings`, `useRescheduleCoreMeeting` _+5_ | coreClient · core, supabase · public+vanguard | `companies`, `cycles`, `engagements`, `leader_contacts`, `meetings`, `profiles` | — | `core-delete-meeting`, `core-get-cs-availability`, `core-list-cs-calendar-events`, `core-reschedule-meeting` _+1_ | `["core", "agenda", "cs-availability", days, hostUserId ?? "pool",]`, `["core", "agenda"]` _+3_ | 9/4 |
| `useCoreCarteira.ts` | Ciclo ativo (mais recente) atribuído a algum staff. | `useCoreCarteira` | coreClient · core, supabase · public+vanguard | `companies`, `cycles`, `engagements`, `leader_contacts`, `meetings`, `profiles` | — | — | `["core", "carteira", user?.id]` | 2/0 |
| `useCoreChatRecipient.ts` | Resolve o "destinatário" do chat CORE pra mostrar nome + avatar no widget do cliente. | `useCoreChatRecipient` | coreClient · core, supabase · public+vanguard | `companies`, `engagements`, `profiles` | — | — | `["core-chat-recipient", companyId]` | 2/0 |
| `useCoreClienteDetalhe.ts` | Mapa user_id → {name, email, phone} pra resolver nomes dos dono/cs/consultor/participantes em uma única lookup. | `useCoreClienteDetalhe` | coreClient · core, supabase · public+vanguard | `companies`, `cycles`, `engagement_participants`, `engagements`, `leader_contacts`, `meetings` _+1_ | — | — | `["core", "cliente-detalhe", engagementId]` | 2/0 |
| `useCoreConsultantBlocks.ts` | Mirror de `useConsultantBlocks` para o portal core. | `useCoreConsultantBlocksRange`, `useCreateCoreConsultantBlock`, `useDeleteCoreConsultantBlock` | supabase · public+vanguard | `consultant_blocked_times` | — | — | `["core", "agenda"]`, `["core", "consultant_blocked_times", fromDate, untilDate, consultantIds?.join(",") ?? "all",]` _+1_ | 5/3 |
| `useCoreEmpresas.ts` | Conjunto de user_ids (cs ou consultant) que aparecem nos ciclos dessa empresa. | `useCoreEmpresas`, `useCoreEmpresa` | coreClient · core, supabase · public+vanguard | `companies`, `cycles`, `engagement_participants`, `engagements`, `leader_contacts`, `meetings` _+1_ | — | — | `["core", "empresa", companyId]`, `["core", "empresas"]` | 3/0 |
| `useCoreInboxConversations.ts` | Versão CORE-scoped do `useInboxConversations` do Vanguard. | `useCoreInboxConversations` | coreClient · core, supabase · public+vanguard | `chat_messages`, `chat_participants`, `companies`, `engagements` | `core_my_read_message_ids` | — | `["core-inbox-all-companies"]`, `["core-inbox-concluded-companies", user?.id]` _+1_ | 4/0 |
| `useCoreJourneyProgress.ts` | — | `useCoreJourneyProgress` | — | — | — | — | — | 0/0 |
| `useCoreMeetings.ts` | List all meetings for a cycle, optionally filtered by kind. | `useCoreMeetings`, `useScheduleCoreMeeting`, `QUINZENAL_DURATION_MINUTES`, `QUINZENAL_INTERVAL_DAYS` _+9_ | coreClient · core, supabase · public+vanguard | `meetings` | — | `core-create-meeting`, `core-delete-meeting`, `core-extract-interview`, `core-fetch-meeting-artifacts` | `["core", "agenda"]`, `["core", "meeting", meetingId]` _+4_ | 12/9 |
| `useCoreNotifications.ts` | BRL-349 — feed de notificações da equipe interna no CORE (read-model). | `useCoreNotifications` | coreClient · core, supabase · public+vanguard | `companies`, `cycles`, `engagements`, `meetings`, `onboarding_documents` | — | — | `["core-notifications", user.id]`, `["core-notifications", user?.id]` | 4/0 |
| `useCorePortfolio.ts` | Motivos pelos quais um cliente entra no painel de risco. | `TREND_WEEKS`, `buildPortfolioTrends`, `useCorePortfolio` | coreClient · core, supabase · public+vanguard | `companies`, `cycles`, `engagements`, `kpi_measurements`, `meetings`, `nps_responses` _+2_ | — | — | `["core", "portfolio", user?.id]` | 2/0 |
| `useCoreRole.ts` | The role a user plays inside the CORE product context. | `useCoreRole` | coreClient · core | `engagement_participants`, `engagements` | — | — | `["core", "role-lookup", user?.id, activeCompanyId]` | 2/0 |
| `useCoreUnreadCompanyChats.ts` | Companies CORE com mensagens não-lidas — pra badge "Inbox" no sidebar e pro toast de login (CoreNewMessagesNotice). | `useCoreUnreadCompanyChats` | supabase · public+vanguard | — | `core_unread_companies_for_me` | — | `["core-unread-company-chats", user?.id]` | 2/0 |
| `useCycles.ts` | Sign-off do CONSULTOR na validação dos documentos (espelho staff-side do imersao_docs_confirmed_at, que é do cliente). | `useCycles`, `useActiveCycle`, `useActiveCyclesByEngagement`, `useCreateCycle` _+6_ | coreClient · core | `cycles` | — | — | `["core", "cycles", "by-engagement"]`, `["core", "cycles"]` _+2_ | 11/7 |
| `useDevolutivaGate.ts` | — | `useDevolutivaGate` | — | — | — | — | — | 0/0 |
| `useDiagnosticoDocumento.ts` | Memória de cálculo do Relatório de Inteligência (Diagnóstico Estrutural). | `useDiagnosticoDocumento` | — | — | — | — | — | 0/0 |
| `useEngagements.ts` | Engagement enriched with resolved company and owner. | `useEngagements`, `useEngagement`, `useUpdateEngagementStaff`, `useUpdateEngagement` | coreClient · core, supabase · public+vanguard | `companies`, `engagements`, `profiles` | — | — | `["core", "agenda"]`, `["core", "carteira"]` _+6_ | 6/3 |
| `useGenerateReport.ts` | Generic hook to invoke a CORE report-generation Edge Function. | `useGenerateReport` | supabase · public+vanguard | — | — | — | `["core", "artifacts", variables.cycle_id]` | 2/2 |
| `useImersaoAnalise.ts` | Análise de Imersão — as duas matrizes que a IA gera ao final da Imersão (edge function `core-analyze-imersao`), persistidas como os artifacts canônicos `matriz_coerencia` e `matriz_validacao`. | `useMatrizCoerencia`, `useMatrizValidacao`, `useGenerateImersaoAnalise` | supabase · public+vanguard | — | — | `core-analyze-imersao` | `["core", "artifacts", cycleId]` | 2/2 |
| `useKpiMeasurements.ts` | — | `useKpiMeasurements`, `useAddKpiMeasurement`, `groupByKpi` | coreClient · core | `kpi_measurements` | — | — | `["core", "kpi_measurements", data.cycle_id]` | 4/2 |
| `useLeaderContacts.ts` | Stage-1 leader contact: a name+email+phone captured by the owner after the dono entrevista. | `useLeaderContacts`, `useAddLeaderContact`, `useSendLeaderInvites`, `useConfirmImersaoDocs` _+6_ | coreClient · core, supabase · public+vanguard | `leader_contacts` | — | `core-add-leader-contact`, `core-confirm-imersao-docs`, `core-delete-meeting`, `core-manage-leader` _+3_ | `["core", "leader-contacts", variables.engagement_id]`, `["core", "leader-invite-status", variables.engagement_id]` _+2_ | 12/10 |
| `useLeaderInviteStatus.ts` | Estado do convite de agendamento de cada líder de um engagement — o último token de `core.booking_tokens` por contato, sem o token em si. | `useLeaderInviteStatus`, `useResendLeaderInvite` | supabase · public+vanguard | — | `core_leader_invite_status` | `core-resend-leader-invite` | — | 4/2 |
| `useMatrizDecisao.ts` | Hooks for the CORE matriz de decisão (Phase 5/6). | `useMatrizDecisao`, `useSubcriterioScores`, `useComputeMatriz` | coreClient · core, supabase · public+vanguard | `matriz_decisao`, `subcriterio_scores` | — | `core-compute-matriz` | — | 5/2 |
| `useNps.ts` | — | `useNps`, `useSubmitNps`, `computeNpsScore` | coreClient · core | `nps_responses` | — | — | — | 4/2 |
| `useOnboardingDocuments.ts` | Generated row + the analysis-lifecycle columns added in `20260523120000_core_documents_analysis.sql`. | `splitSlotDocuments`, `useOnboardingDocuments`, `useUploadOnboardingDocument`, `useMarkSlotNotAvailable` _+10_ | coreClient · core, supabase · public+vanguard | `onboarding_documents`, `subcriterio_scores` | — | `core-conclude-doc-validation`, `core-move-document`, `core-reopen-document`, `core-score-document` | `["core", "cycles"]`, `["core", "matriz-decisao"]` _+3_ | 14/11 |
| `useParticipants.ts` | Generated type still calls `pilar_responsavel` a `string \| null` because `core-types.ts` is auto-regenerated. | `useParticipants`, `useInviteLeader`, `useDonoAssumePilar`, `useRemoveLeader` _+1_ | coreClient · core, supabase · public+vanguard | `engagement_participants`, `profiles` | — | `invite-core-leader` | — | 7/5 |
| `usePendingDocReviews.ts` | — | `EMPTY_PENDING_DOCS`, `fetchPendingDocsByEngagement`, `useDocReviewQueue` | coreClient · core | `cycles`, `onboarding_documents` | — | — | — | 2/0 |
| `usePerfilIdeal.ts` | Hook do Perfil Ideal por Área (CORE). | `usePerfilIdeal`, `useGeneratePerfilIdeal`, `useUpdatePerfilIdeal`, `useApprovePerfilIdeal` _+1_ | coreClient · core, supabase · public+vanguard | `artifacts` | — | `core-generate-perfil-ideal` | — | 7/5 |
| `usePerfilViews.ts` | Acompanha quais cards do Perfil Ideal o CLIENTE (dono do engagement) já abriu e viu, por ciclo. | `usePerfilViews` | coreClient · core | `perfil_ideal_area_views` | — | — | — | 4/0 |
| `usePhaseQuests.ts` | Contador dinâmico exibido ao lado do rótulo: - `entrevista_lideres`: líderes entrevistados / registrados; - `required_docs`: slots resolvidos / total… | `usePhaseQuests` | — | — | — | — | — | 0/0 |
| `usePlanProgress.ts` | Estado do ciclo de revisão da prova de execução. | `usePlanProgress`, `useSyncPlanoKanban`, `useUpdatePlanAction`, `useSubmitTaskEvidence` _+3_ | coreClient · core, supabase · public+vanguard | `plan_action_evidence_rejections`, `plan_action_progress`, `profiles` | — | — | `["core", "plan_progress", data.cycle_id]`, `["core", "plan_progress", res.cycleId]` | 8/5 |
| `useProximoPasso.ts` | Próximo passo do consultor para o ciclo ativo de um engagement — compõe as queries que o console já usa (React Query deduplica) e delega a decisão ao módulo puro `lib/core/proximo-passo.ts`. | `useProximoPasso` | coreClient · core | — | — | — | — | 0/0 |
| `useRegenerateCoreAta.ts` | Staff "Regenerar ATA": re-runs `generate-core-ata` for ONE meeting with `force:true`, overwriting that meeting's DRAFT in place (the edge function refuses to… | `useRegenerateCoreAta` | coreClient · core, supabase · public+vanguard | `artifacts` | — | `generate-core-ata` | `["core", "artifacts", cycleId]` | 2/2 |


### 7.4 Hooks de maestro (25)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `useActivityDefinitions.ts` | Activity scope catalog. Reads from the static frontend mirror (lib/maestro/activity-scopes) by default and only upgrades to the DB version once the network… | `useActivityDefinitions`, `useActivityScope` | maestroClient · maestro | `activity_definitions` | — | — | `['maestro-activity-definitions']` | 2/0 |
| `useActivityPrereqs.ts` | Spec for a single prereq, declared per activity. | `POSICIONAMENTO_SOURCE`, `ICP_SOURCE`, `PROFILE_SOURCE`, `useActivityMissingPrereqs` | — | — | — | — | — | 0/0 |
| `useActivitySkip.ts` | BRL-340: "Não possuo esses dados". | `useActivitySkip` | maestroClient · maestro | `activity_submissions` | `unskip_activity` | — | `['maestro-activity-submission', activityKey]`, `['maestro-completed-activities', user?.id]` _+1_ | 2/3 |
| `useActivitySubmission.ts` | Where the missing data should come from. The activity component renders a different CTA per `kind`: - `activity`: a "Complete X" button that navigates to the… | `useActivitySubmission` | maestroClient · maestro, supabase · public+vanguard | `activity_submissions` | — | — | `['maestro-completed-activities', user?.id]`, `['maestro-profile-context', user?.id]` | 5/2 |
| `useAdminSubscriptions.ts` | — | `useAdminSubscriptions`, `useMaestroDocCounts`, `useMaestroKpiBaseline`, `usePlansCatalog` _+2_ | maestroClient · maestro, supabase · public+vanguard | `activity_submissions`, `paid_subscriptions`, `plans`, `profiles`, `subscriptions` | `grant_product_access`, `revoke_product_access` | — | `['maestro-doc-counts']`, `['maestro-kpi-baseline']` _+2_ | 8/3 |
| `useAttendeeProfile.ts` | — | `useAttendeeProfile`, `useUpdateAttendeeProfile` | supabase · public+vanguard | `companies`, `profiles` | — | — | `['maestro-business-profile', user?.id]`, `['maestro-my-business-profile', user?.id]` | 4/2 |
| `useBusinessesAndProducts.ts` | Empresas do escopo Maestro (as mesmas de useMaestroOwnership), com os campos ricos de shared.companies traduzidos ao shape legado. | `useMyBusinesses`, `useMyProducts`, `useCreateBusiness`, `useUpdateBusiness` _+3_ | maestroClient · maestro, supabase · public+vanguard | `companies`, `products` | `create_my_company` | — | `['maestro-ownership']`, `['my-subscription']` _+3_ | 10/6 |
| `useCompletedActivities.ts` | — | `useCompletedActivities` | maestroClient · maestro | `activity_submissions` | — | — | `['maestro-completed-activities', user?.id, memberIds]` | 2/0 |
| `useGoogleReviewsAnalysis.ts` | — | `useSearchPlaces`, `useFetchReviews`, `useAnalysisHistory`, `useAnalysisById` | maestroClient · maestro, supabase · public+vanguard | `google_reviews_analyses` | — | `maestro-google-reviews-analyze` | `["maestro-google-reviews-analyses", user?.id, memberIds]`, `["maestro-google-reviews-analyses"]` _+1_ | 5/3 |
| `useInstagramAnalysis.ts` | — | `useRunAnalysis`, `useAnalysisHistory`, `useAnalysisById`, `useLatestCompletedAnalysisForHandle` _+1_ | maestroClient · maestro, supabase · public+vanguard | `instagram_analyses` | — | `maestro-instagram-analyze`, `maestro-instagram-feedback` | `["maestro-instagram-analyses", user?.id, memberIds]`, `["maestro-instagram-analyses"]` _+3_ | 7/3 |
| `useLinkedInAnalysis.ts` | — | `useRunLinkedInAnalysis`, `useLinkedInAnalysisHistory`, `useLinkedInAnalysisById`, `useGenerateLinkedInFeedback` | maestroClient · maestro, supabase · public+vanguard | `linkedin_analyses` | — | `maestro-linkedin-analyze`, `maestro-linkedin-feedback` | `["maestro-linkedin-analyses", user?.id, memberIds]`, `["maestro-linkedin-analyses"]` _+2_ | 6/3 |
| `useMaestroAccess.ts` | — | `useMaestroAccess` | maestroClient · maestro, supabase · public+vanguard | — | `unlocked_days` | `maestro-checkin` | `["maestro-unlocked-days", user?.id]`, `["maestro-unlocked-days"]` | 4/2 |
| `useMaestroOwnership.ts` | — | `useMaestroOwnership` | maestroClient · maestro, supabase · public+vanguard | `companies`, `paid_subscriptions`, `products`, `profiles`, `users_companies` | — | — | `['maestro-ownership', user?.id, memberIds, activeCompanyId]` | 2/0 |
| `useMaestroProfileContext.ts` | — | `useMaestroProfileContext` | atlasClient · atlas, maestroClient · maestro, salusClient · salus, supabase · public+vanguard | `activity_submissions`, `companies`, `profiles`, `users_companies` | — | — | `['maestro-profile-context', user?.id, memberIds]` | 2/0 |
| `useMaestroProgram.ts` | Returns the maestro program with `hidden` blocos filtered out for everyone (admins included) and `eventOnly` blocos filtered out for users who don't belong to… | `useMaestroProgram` | — | — | — | — | — | 0/0 |
| `useMaestroRole.ts` | — | `useMaestroRole` | maestroClient · maestro, supabase · public+vanguard | `user_roles_v2` | `ensure_user_role` | — | `['maestro-role', user?.id]` | 2/0 |
| `useMaestroWorkspace.ts` | Workspace compartilhado do Maestro (BRL-223 Fase 2b): sócios da mesma empresa veem e continuam as atividades uns dos outros. | `useMaestroWorkspaceMembers` | maestroClient · maestro | — | `get_workspace_member_ids` | — | `['maestro-workspace-members', user?.id]` | 2/0 |
| `useMustCompleteSetup.ts` | Setup gate for paid Maestro users (BRL-223, 13/07). | `ONBOARDING_ACTIVITY_KEY`, `useMustCompleteSetup` | maestroClient · maestro | `activity_submissions` | — | — | `['maestro-onboarding-status', user?.id]` | 2/0 |
| `useMyRetryBonus.ts` | Resolves the per-user retentativa bônus state. | `useMyRetryBonus` | maestroClient · maestro | `event_enrollments` | — | — | `['maestro-my-event-enrollment', user?.id]` | 2/0 |
| `useMySubscription.ts` | — | `useMySubscription` | maestroClient · maestro | `products`, `subscriptions` | — | — | `['my-subscription', user?.id, memberIds]` | 2/0 |
| `useProgramState.ts` | — | `useProgramState` | maestroClient · maestro | `program_state` | `toggle_event_retry_bonus`, `toggle_module`, `toggle_tool` | — | — | 4/4 |
| `useResolvedActiveTarget.ts` | — | `useResolvedActiveTarget`, `useSyncProductDeepLink` | — | — | — | — | — | 0/0 |
| `useScopedSubmissionTarget.ts` | — | `useScopedSubmissionTarget` | — | — | — | — | — | 0/0 |
| `useTikTokAnalysis.ts` | — | `useRunTikTokAnalysis`, `useTikTokHistory`, `useTikTokAnalysisById`, `useGenerateTikTokFeedback` | maestroClient · maestro, supabase · public+vanguard | `tiktok_analyses` | — | `maestro-tiktok-analyze`, `maestro-tiktok-feedback` | `["maestro-tiktok-analyses", user?.id, memberIds]`, `["maestro-tiktok-analyses"]` _+2_ | 6/3 |
| `useWebsiteAnalysis.ts` | — | `useRunWebsiteAnalysis`, `useWebsiteAnalysisHistory`, `useWebsiteAnalysisById`, `useGenerateWebsiteFeedback` | maestroClient · maestro, supabase · public+vanguard | `website_analyses` | — | `maestro-website-analyze`, `maestro-website-feedback` | `["maestro-website-analyses", user?.id, memberIds]`, `["maestro-website-analyses"]` _+2_ | 6/3 |


### 7.5 Hooks de match (21)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `index.ts` | Public barrel for the Match product hooks. | — | — | — | — | — | — | 0/0 |
| `match-helpers.ts` | — | `PROFILES_KEY`, `MY_PROFILE_KEY`, `PROFILE_BY_COMPANY_KEY`, `INTERESTS_KEY` _+8_ | matchClient · match, supabase · public+vanguard | `companies`, `industries`, `product_images`, `profile_products`, `profile_tags`, `profiles` _+1_ | — | — | — | 0/0 |
| `useAddMatchMember.ts` | Candidatos pra virar membro Match: filtrados por programa no merged data (custom_fields.programa), com company_id setado, e cuja empresa ainda NÃO tem entrada… | `useAddableMatchCandidates`, `useAddMatchMemberFromContact`, `validateExternalInput`, `useAddExternalMatchMember` | matchClient · match, supabase · public+vanguard | `companies`, `company_contacts`, `company_entitlements`, `profiles` | — | — | `["match-addable-candidates"]`, `["match-members"]` _+1_ | 5/3 |
| `useMatchAccess.ts` | Returns whether the current user has entitlement to the MATCH product. | `useMatchAccess` | — | — | — | — | — | 0/0 |
| `useMatchAdminDashboard.ts` | — | `useMatchAdminDashboard` | matchClient · match, supabase · public+vanguard | `companies`, `deals`, `interests`, `profiles`, `referrals`, `users_companies` | — | — | `["match-admin-dashboard", range.startISO, range.endISO]` | 2/0 |
| `useMatchAdminLists.ts` | Admin lê todas as referrals (sem o gate de "referrer_user_id = auth.uid()" — a policy "Staff can manage referrals" passa). | `useReferralsList`, `useAdminMatchesList`, `useUpdateMatchStatus` | matchClient · match, supabase · public+vanguard | `companies`, `interests`, `profile_products`, `profiles`, `referrals` | — | — | — | 5/2 |
| `useMatchAdminStats.ts` | Membros com acesso Match ativo (revoked_at IS NULL). | `useMatchAdminStats` | matchClient · match, supabase · public+vanguard | `company_entitlements`, `interests`, `profiles`, `referrals` | — | — | — | 2/0 |
| `useMatchBranding.ts` | — | `MATCH_BRANDING_DEFAULTS`, `useMatchBranding`, `useUpdateMatchBranding`, `useResetMatchBranding` | matchClient · match | `branding` | — | — | — | 5/3 |
| `useMatchCatalog.ts` | ========================================================================= Catálogo de tags (admin/cs/consultor)… | `useMatchTagsCatalog`, `useCreateMatchTag`, `useMatchIndustriesCatalog`, `useCreateMatchIndustry` _+1_ | matchClient · match | `industries`, `tags` | — | — | — | 7/4 |
| `useMatchClientCompany.ts` | Resolve a empresa que o cliente "está vendo" no Match. | `useMatchClientCompany` | supabase · public+vanguard | `companies` | — | — | `["match-preview-company-name", PREVIEW_COMPANY_ID]` | 2/0 |
| `useMatchDm.ts` | ============================================================================ useMatchDmThreads — lista de conversas da company logada… | `useMatchDmThreads`, `useMatchDmMessages`, `useSendMatchDm`, `useMarkDmRead` _+2_ | matchClient · match, supabase · public+vanguard | `companies`, `dm_messages`, `dm_threads`, `profiles` | — | — | `[...THREADS_KEY, myCompanyId]` | 6/4 |
| `useMatchHome.ts` | Helper compartilhado: bucketiza ISO timestamps em 7 dias (D-6 ... | `bucketLast7Days`, `useMyProfileViews`, `useLogProfileView`, `useActiveBanners` _+10_ | matchClient · match, supabase · public+vanguard | `banners`, `companies`, `company_recommendations`, `featured_companies`, `industries`, `profile_views` _+1_ | — | — | `[...BANNERS_KEY, "active"]`, `[...BANNERS_KEY, "all"]` _+4_ | 14/8 |
| `useMatchInterests.ts` | — | `useMyInterests`, `useSendMatch`, `useUnreadReceivedMatchesCount`, `useMarkMatchesRead` _+2_ | matchClient · match, supabase · public+vanguard | `interests` | `update_interest_deal` | `match-notify` | `[...INTERESTS_KEY, companyId]`, `[...UNREAD_KEY, company?.id]` | 8/5 |
| `useMatchMembers.ts` | Lista todos os membros do Match no modelo por empresa (Fase 2 TI-390): empresas com entitlement match em shared.company_entitlements (qualquer status) ×… | `useMatchMembers`, `useToggleMatchAccess`, `useMemberContact`, `useUpdateMemberContact` _+1_ | matchClient · match, supabase · public+vanguard | `companies`, `company_entitlements`, `profiles`, `users_companies` | — | — | `["match-member-contact", member.user_id, member.company_id]`, `["match-member-contact", vars.userId, vars.companyId]` | 7/4 |
| `useMatchProducts.ts` | Upsert de um único produto. Quando o produto tem `id`, faz UPDATE; sem id, INSERT. Retorna a linha resultante (com o id, novo ou existente). | `useUpsertMatchProduct`, `useDeleteMatchProduct` | matchClient · match | `product_images`, `profile_products` | — | — | — | 0/3 |
| `useMatchProfiles.ts` | — | `useMatchProfiles`, `useMyMatchProfile`, `useMatchProfileByCompany`, `useUpsertMyMatchProfile` _+2_ | matchClient · match, supabase · public+vanguard | `companies`, `profile_tags`, `profiles` | — | — | `[...MY_PROFILE_KEY, companyId]`, `[...PROFILES_KEY, opts.staffMode ? "staff" : "client"]` _+1_ | 8/3 |
| `useMatchSectionsLock.ts` | Bloqueio temporário das seções sociais do BRL Match — Empresas, Matches, Mensagens e Indicações — pra CLIENTES, enquanto os perfis das empresas são ajustados. | `MATCH_CLIENT_SECTIONS_LOCKED`, `LOCKED_MATCH_PATHS`, `useMatchSectionsLock` | — | — | — | — | — | 0/0 |
| `useMatchTeam.ts` | — | `MATCH_LEVEL_LABELS`, `MATCH_LEVEL_DESCRIPTIONS`, `useMatchTeam`, `useMyMatchLevel` _+4_ | matchClient · match, supabase · public+vanguard | `profiles`, `team` | — | — | `["users-picker"]`, `[...MY_LEVEL_KEY, user?.id]` | 8/4 |
| `useMustCreateMatchProfile.ts` | Onboarding gate for Match clients. | `useMustCreateMatchProfile` | — | — | — | — | — | 0/0 |
| `useMyReferralInfo.ts` | URL pública pra compartilhar (ex: https://app.brl/login?ref=ABC). | `useMyReferralInfo` | matchClient · match | `profiles`, `referrals` | — | — | `[...KEY, user?.id, company?.id]` | 2/0 |
| `useNotificationTemplates.ts` | — | `TEMPLATE_KEY_LABELS`, `TEMPLATE_KEY_DESCRIPTIONS`, `MATCH_EMAIL_SENDER`, `safeVarsForChannel` _+4_ | matchClient · match | `notification_templates` | — | — | — | 4/2 |


### 7.6 Hooks de salus (7)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `useMustCompleteSalusSetup.ts` | Setup gate for Salus users. | `useMustCompleteSalusSetup` | — | — | — | — | — | 0/0 |
| `useSalusActivity.ts` | Salus activity hooks. Three things: - useActivityDefinition(key)  — read the catalog row (title, kind, system_prompt) - useActivitySubmission(key)  — read the… | `useSalusActivityTitles`, `useActivityDefinition`, `useActivitySubmission`, `useSaveActivitySubmission` | supabase · public+vanguard | `activity_definitions`, `activity_submissions` | — | — | `['salus-activity-definition', activityKey]`, `['salus-activity-submission', activityKey, user?.id]` _+2_ | 6/2 |
| `useSalusActivitySubmission.ts` | — | `useSalusActivitySubmission` | supabase · public+vanguard | `activity_submissions` | — | — | — | 5/2 |
| `useSalusProfile.ts` | — | `useSalusProfile` | supabase · public+vanguard | `activity_submissions`, `companies`, `profiles`, `users_companies` | — | — | `['salus-my-business-profile', user?.id]` | 2/0 |
| `useSalusProgram.ts` | Salus (Focus 2026) doesn't have an event-vs-paid split — every Salus user sees the full program. | `useSalusProgram` | — | — | — | — | — | 0/0 |
| `useSalusProgramState.ts` | Mirrors useProgramState (maestro) for the salus schema. | `useSalusProgramState` | supabase · public+vanguard | `program_state` | `toggle_essenciais`, `toggle_module`, `toggle_tool` | — | — | 4/4 |
| `useSalusRole.ts` | Mirrors useMaestroRole: read shared.user_roles_v2 scoped to product='salus'; if no row exists, call salus.ensure_user_role() which self-heals the (entitlement… | `useSalusRole` | supabase · public+vanguard | `user_roles_v2` | `ensure_user_role` | — | `["salus-role", user?.id]` | 2/0 |


### 7.7 Hooks de turing (7)

| Hook / arquivo | Para que serve | Exporta | Client | Tabelas | RPCs | Functions | queryKey | Q/M |
|---|---|---|---|---|---|---|---|---|
| `types.ts` | — | — | — | — | — | — | — | 0/0 |
| `useTuringActiveEvent.ts` | — | `useTuringActiveEvent` | supabase · public+vanguard | `turing_participants` | — | — | `["turing-active-event", user?.id]` | 2/0 |
| `useTuringAdmin.ts` | — | `useLuckyParticipant`, `useTuringEvents`, `useTuringEventWithPersonas`, `useCreateTuringEvent` _+3_ | supabase · public+vanguard | `companies`, `profiles`, `turing_events`, `turing_participants`, `turing_personas` | — | `turing-assign-participants`, `turing-event-lifecycle` | `["turing-event", args.event_id]`, `["turing-event", eventId]` _+3_ | 9/5 |
| `useTuringJoin.ts` | — | `useJoinableTuringEvent`, `useJoinTuringPersona` | supabase · public+vanguard | — | `turing_join_with_persona`, `turing_joinable_event_for_me` | — | `["turing-active-event"]`, `["turing-joinable-event", user?.id]` _+1_ | 4/2 |
| `useTuringMessages.ts` | — | `useTuringMessages` | supabase · public+vanguard | `turing_messages` | — | `turing-ai-reply` | — | 4/2 |
| `useTuringParticipant.ts` | — | `useTuringParticipant` | supabase · public+vanguard | `turing_events`, `turing_participant_state`, `turing_participants`, `turing_personas` | — | — | — | 4/0 |
| `useTuringQueue.ts` | — | `useTuringQueue` | supabase · public+vanguard | `profiles`, `turing_messages`, `turing_participants` | — | — | — | 4/0 |


## 8. Regras de negócio: `src/lib`

Funções puras: cálculo, classificação, formatação e as regras do método. Não tocam em rede nem em React — por isso é a camada mais testada do repo
(`src/lib/__tests__`) e a que dá para auditar lendo.


### Núcleo (`src/lib`) — 60 módulos

**`src/lib/activeChat.ts`** · 26 linhas — BRL-349 — ponte leve para saber qual chat está aberto no momento.

| Função/const exportada | O que faz |
|---|---|
| `setActiveChat` | — |
| `getActiveChat` | — |

Tipos exportados: `ActiveChat`

**`src/lib/activeCompany.ts`** · 92 linhas — Reactive, localStorage-backed "active company" selection.

| Função/const exportada | O que faz |
|---|---|
| `getActiveCompanyId` | — |
| `setActiveCompanyId` | — |
| `clearActiveCompanyId` | — |
| `hasConfirmedCompanyThisSession` | — |
| `markCompanyConfirmed` | — |
| `clearCompanyConfirmation` | — |
| `useActiveCompanyId` | Reactive read of the persisted active company id for the given user. |

**`src/lib/auth-recovery.ts`** · 89 linhas — Helpers for the password-recovery flow. Pure functions so the URL handling in ResetPassword/AuthConfirm can be unit-tested without a Supabase client.

| Função/const exportada | O que faz |
|---|---|
| `parseRecoveryUrl` | — |
| `translateAuthError` | Every shape of URL a Supabase recovery email can land the user on: - `?code=...`                              → PKCE flow - `?token_hash=...&type=recovery`… |

Tipos exportados: `EmailOtpType`, `RecoveryUrlResult`

**`src/lib/br-cnpj.ts`** · 23 linhas — CNPJ brasileiro: o usuário digita com máscara ("00.000.000/0000-00") e o storage guarda só os 14 dígitos — formato alinhado com a validação do register-company e com a constraint de banco…

| Função/const exportada | O que faz |
|---|---|
| `cnpjDigits` | Só os dígitos, no máximo 14. |
| `formatCNPJ` | Só os dígitos, no máximo 14. */ export function cnpjDigits(value: string): string { return value.replace(/\D/g, "").slice(0, 14); } |
| `isValidCNPJ` | Só os dígitos, no máximo 14. */ export function cnpjDigits(value: string): string { return value.replace(/\D/g, "").slice(0, 14); } |

**`src/lib/br-phone.ts`** · 51 linhas — Formatação de telefone brasileiro pro BRL Match.

| Função/const exportada | O que faz |
|---|---|
| `formatBrPhoneInput` | Só os dígitos, removendo o prefixo 55 de números já em E.164. |
| `formatBrPhoneDisplay` | Só os dígitos, removendo o prefixo 55 de números já em E.164. |
| `brPhoneToE164` | Só os dígitos, removendo o prefixo 55 de números já em E.164. |

**`src/lib/brand-audit-scoring.ts`** · 126 linhas

| Função/const exportada | O que faz |
|---|---|
| `CLASSIFICATION_COLORS` | — |
| `CLASSIFICATION_LABELS` | — |
| `CLASSIFICATION_BG` | — |
| `CLASSIFICATION_TEXT` | — |
| `getClassification` | — |
| `computeCriterionScore` | — |
| `computeDimensionScore` | — |
| `computeOverallScore` | — |
| `OVERALL_EXPLANATIONS` | — |

**`src/lib/browser-notifications.ts`** · 82 linhas — BRL-348 — notificação NATIVA do navegador (Web Notifications API) para mensagens de clientes no CORE.

| Função/const exportada | O que faz |
|---|---|
| `notificationsSupported` | — |
| `notificationPermission` | — |
| `requestNotificationPermission` | BRL-348 — notificação NATIVA do navegador (Web Notifications API) para mensagens de clientes no CORE. |
| `showChatNotification` | BRL-348 — notificação NATIVA do navegador (Web Notifications API) para mensagens de clientes no CORE. |

**`src/lib/chat-mentions.ts`** · 97 linhas — BRL-348 — helpers de @menção do chat do CORE.

| Função/const exportada | O que faz |
|---|---|
| `MENTION_TOKEN_REGEX` | BRL-348 — helpers de @menção do chat do CORE. |
| `firstNameToken` | BRL-348 — helpers de @menção do chat do CORE. |
| `getMentionQuery` | BRL-348 — helpers de @menção do chat do CORE. |
| `applyMention` | BRL-348 — helpers de @menção do chat do CORE. |
| `resolveMentionIds` | BRL-348 — helpers de @menção do chat do CORE. |
| `splitMentionParts` | BRL-348 — helpers de @menção do chat do CORE. |

Tipos exportados: `MentionMember`

**`src/lib/chat-sound.ts`** · 41 linhas — BRL-348 — som curto de notificação do chat do CORE.

| Função/const exportada | O que faz |
|---|---|
| `playChatPing` | — |

**`src/lib/consultant-specialties.ts`** · 107 linhas

| Função/const exportada | O que faz |
|---|---|
| `ESPECIALIDADES` | Especialidades dos consultores — espelho do catálogo `shared.specialties` e do mapeamento `shared.specialty_pillars` (migração… |
| `ESPECIALIDADES_ATIVAS` | Especialidades dos consultores — espelho do catálogo `shared.specialties` e do mapeamento `shared.specialty_pillars` (migração… |
| `ESPECIALIDADE_LABELS` | — |
| `ESPECIALIDADE_PILAR` | — |
| `isEspecialidade` | — |
| `pilaresDeEspecialidades` | Especialidades dos consultores — espelho do catálogo `shared.specialties` e do mapeamento `shared.specialty_pillars` (migração… |

Tipos exportados: `Especialidade`, `PilarEspecialidade`

**`src/lib/contact-cards.ts`** · 211 linhas — Helpers para os 3 cards de detalhe do contato (Pessoal / Empresa / Programa) na página AdminEmpresaDetalhe.

| Função/const exportada | O que faz |
|---|---|
| `classifyCustomKey` | Determina em qual card uma key de custom_fields se encaixa. |
| `customFieldsByCard` | — |
| `humanizeKey` | — |
| `formatValue` | Render value pra exibição. Texto cru pra text/number; formatado pros outros. |
| `buildUrlHref` | Constrói o href clicável pra um value de formato `url` (incluindo handles soltos de instagram tipo "@fulano" ou "fulano" sem protocolo). |

Tipos exportados: `CardSection`, `CustomField`, `FieldFormat`

**`src/lib/core-consultant-attention.ts`** · 107 linhas

| Função/const exportada | O que faz |
|---|---|
| `DOC_PILARES` | — |
| `DOC_PILAR_LABELS` | — |
| `SLOT_PILAR` | "Precisa da minha atenção" — regra do BRL-208 que decide quais clientes entram no "Meu pipeline"/"Minhas empresas" de um consultor especialista. |
| `computeConsultantAttention` | — |

Tipos exportados: `AttentionReason`, `ConsultantAttention`, `ConsultantAttentionInput`, `DocPilar`

**`src/lib/core-document-upload.ts`** · 149 linhas

| Função/const exportada | O que faz |
|---|---|
| `uploadCorePdf` | Bucket-relative path (e.g. `&lt;user_id>/termo-alinhamento.pdf`). */ path: string; /** Signed URL valid for `signedUrlSeconds`. Use this to download immediately.… |
| `getCoreDocumentSignedUrl` | Bucket-relative path (e.g. `&lt;user_id>/termo-alinhamento.pdf`). */ path: string; /** Signed URL valid for `signedUrlSeconds`. Use this to download immediately.… |
| `buildCorePdfPath` | Bucket-relative path (e.g. `&lt;user_id>/termo-alinhamento.pdf`). */ path: string; /** Signed URL valid for `signedUrlSeconds`. Use this to download immediately.… |
| `uploadCoreFile` | Bucket-relative path (e.g. `&lt;user_id>/termo-alinhamento.pdf`). */ path: string; /** Signed URL valid for `signedUrlSeconds`. Use this to download immediately.… |
| `deleteCoreFile` | Bucket-relative path (e.g. `&lt;user_id>/termo-alinhamento.pdf`). */ path: string; /** Signed URL valid for `signedUrlSeconds`. Use this to download immediately.… |
| `buildOnboardingDocumentPath` | Bucket-relative path (e.g. `&lt;user_id>/termo-alinhamento.pdf`). */ path: string; /** Signed URL valid for `signedUrlSeconds`. Use this to download immediately.… |

Tipos exportados: `UploadDocumentResult`

**`src/lib/core-extraction-schema.ts`** · 205 linhas — Source-of-truth Zod schemas for the AI interview extraction.

| Função/const exportada | O que faz |
|---|---|
| `filterBlocksForCargo` | Source-of-truth Zod schemas for the AI interview extraction. |
| `filterBlocksForCargos` | Source-of-truth Zod schemas for the AI interview extraction. |
| `buildExtractionSchema` | Source-of-truth Zod schemas for the AI interview extraction. |

Tipos exportados: `BuildExtractionSchemaOptions`, `ExtractionShape`, `RoteiroBlockLike`, `RoteiroDefLike`, `RoteiroQuestionLike`

**`src/lib/core-extraction-status.ts`** · 61 linhas — Estado da extração de entrevista (`core.meetings.extraction_status`) e a regra de "corrida morta".

| Função/const exportada | O que faz |
|---|---|
| `CORE_EXTRACTION_STALE_MS` | Estado da extração de entrevista (`core.meetings.extraction_status`) e a regra de "corrida morta". |
| `CORE_EXTRACTION_POLL_MS` | Estado da extração de entrevista (`core.meetings.extraction_status`) e a regra de "corrida morta". |
| `isExtractionStale` | Estado da extração de entrevista (`core.meetings.extraction_status`) e a regra de "corrida morta". |
| `isExtractionRunning` | Estado da extração de entrevista (`core.meetings.extraction_status`) e a regra de "corrida morta". |

**`src/lib/core-matriz.ts`** · 549 linhas — Pure compute layer for the CORE matriz de decisão.

| Função/const exportada | O que faz |
|---|---|
| `aggregateSubcriterio` | Pure compute layer for the CORE matriz de decisão. |
| `computePilarScore` | Pure compute layer for the CORE matriz de decisão. |
| `MIN_PILARES_INDICE` | Pure compute layer for the CORE matriz de decisão. |
| `RECEITA_PAUSADA_WARNING` | Pure compute layer for the CORE matriz de decisão. |
| `INDICE_WARNING_PREFIX` | — |
| `isIndiceWarning` | — |
| `computeIndiceCore` | Pure compute layer for the CORE matriz de decisão. |
| `pilaresDoIndice` | Pure compute layer for the CORE matriz de decisão. |
| `pilaresForaDoIndice` | Pure compute layer for the CORE matriz de decisão. |
| `classifyIndiceCore` | — |
| `applyFiltroFinanceiro` | Pure compute layer for the CORE matriz de decisão. |
| `computeImpacto` | Pure compute layer for the CORE matriz de decisão. |
| `computeViabilidade` | Pure compute layer for the CORE matriz de decisão. |
| `computeSustentacao` | Pure compute layer for the CORE matriz de decisão. |
| `decideCorte` | Pure compute layer for the CORE matriz de decisão. |
| `decideMatriz` | Pure compute layer for the CORE matriz de decisão. |

Tipos exportados: `ConfidenceFlag`, `CorteRegra`, `DecideMatrizInput`, `IndiceClassificacao`, `MatrizDecisao`, `PilarSignal`, `SubcriterioAggregate`, `SubcriterioInput`, `SustentacaoClass`, `SustentacaoInput`, `ViabilidadeClass`, `ViabilidadeInput`

**`src/lib/core-methodology.ts`** · 569 linhas — Lógica e constantes da metodologia CORE.

| Função/const exportada | O que faz |
|---|---|
| `PILARES` | — |
| `PILAR_LABELS` | — |
| `PILAR_DESCRICOES` | — |
| `LEADER_CARGOS` | — |
| `LEADER_CARGO_LABELS` | — |
| `isLeaderCargo` | — |
| `coerceCargos` | Lógica e constantes da metodologia CORE. |
| `SUBCRITERIOS_BY_PILAR` | ========================================================================= SUBCRITÉRIOS — chave de agregação do questionário (CORE_Ref_Calculo §A2)… |
| `SUBCRITERIO_LABELS` | — |
| `SUBCRITERIO_DESCRICOES` | Lógica e constantes da metodologia CORE. |
| `PILAR_BY_SUBCRITERIO` | Lógica e constantes da metodologia CORE. |
| `SUSTENTACAO_BLOCKS` | ========================================================================= SUSTENTAÇÃO — 3 blocos de 5 critérios cada (CORE_Ref_Calculo §A7)… |
| `AGENT_STATUS` | — |
| `PILARES_INDICE` | Lógica e constantes da metodologia CORE. |
| `CICLOS_MATURIDADE` | — |
| `CICLO_LABELS` | — |
| `CICLO_FOCO` | — |
| `FASES_ORDEM` | — |
| `FASE_LABELS` | — |
| `FASE_BG_COLORS` | Bg colors usados nas badges de fase (texto branco). |
| `FASE_BORDER_COLORS` | Border-left colors p/ cards no estilo do Vanguard (border-l-4). |
| `getNextFase` | — |
| `getPreviousFase` | — |
| `adjustMaturityForEvidence` | Lógica e constantes da metodologia CORE. |
| `averageMaturity` | — |
| `suggestCicloMaturidade` | Lógica e constantes da metodologia CORE. |
| `IMPACT_SCORE_MIN` | — |
| `IMPACT_SCORE_MAX` | — |
| `VIABILITY_SCORE_MIN` | — |
| `VIABILITY_SCORE_MAX` | — |
| `REAL_PRIORITY_MAX` | — |
| `calculateImpactScore` | — |
| `calculateViabilityScore` | — |
| `calculateRealPriority` | — |
| `evaluateHypothesis` | — |
| `MAX_PILARES_POR_CICLO` | ========================================================================= DECISÃO DE PILARES — regra de no máximo 2 por ciclo… |
| `SECONDARY_THRESHOLD_PCT` | — |
| `decidePilares` | — |
| `TRILHAS_DECISAO` | — |
| `CICLO_DURATION_MONTHS` | ========================================================================= CONSTANTES OPERACIONAIS DO CICLO… |
| `REUNIAO_QUINZENAL_HOURS` | — |
| `PLANO_EXECUCAO_WEEKS` | — |
| `EXECUCAO_PISO` | Régua da taxa de execução do Plano de 16 Semanas (tom verde/âmbar/vermelho do progresso por pilar): abaixo do piso é alerta, a partir da meta está em dia. |
| `EXECUCAO_META` | — |
| `GATE_PROGRESSAO_SCORE_MIN` | Gates de progressão entre ciclos de maturidade. |
| `GATE_PROGRESSAO_EXECUCAO_PCT` | — |
| `canAdvanceToNextCiclo` | — |

Tipos exportados: `AgentStatus`, `CicloMaturidade`, `Fase`, `ImpactCriteria`, `ImpactLevel`, `LeaderCargo`, `MaturityScore`, `Pilar`, `PilarMaturity`, `PrioritizationDecision`, `PriorityHypothesis`, `PriorityResult` _+12_

**`src/lib/core-perfil.ts`** · 113 linhas — Áreas funcionais do Perfil Ideal CORE — base do questionário em docs/core/QuestionarioPerfilIdeal.pdf.

| Função/const exportada | O que faz |
|---|---|
| `PERFIL_AREAS` | — |
| `PERFIL_AREA_BY_ID` | — |
| `isPerfilAreaId` | — |
| `PERFIL_BLOCKS` | — |

Tipos exportados: `PerfilArea`, `PerfilAreaId`, `PerfilBlockKey`, `PerfilBlockMeta`

**`src/lib/core-respostas.ts`** · 173 linhas — Helpers pra renderizar Q&A das entrevistas do CORE organizadas por setor.

| Função/const exportada | O que faz |
|---|---|
| `PILAR_TABS` | — |
| `groupBlocksByPilar` | Helpers pra renderizar Q&A das entrevistas do CORE organizadas por setor. |
| `countAnsweredByPilar` | Helpers pra renderizar Q&A das entrevistas do CORE organizadas por setor. |

Tipos exportados: `BlockEntry`, `MeetingForRespostas`, `PilarTab`, `PilarTabMeta`

**`src/lib/core-score-pilar-schema.ts`** · 68 linhas — Zod schema for `core-score-pilar`'s structured output.

| Função/const exportada | O que faz |
|---|---|
| `buildScorePilarSchema` | Zod schema for `core-score-pilar`'s structured output. |

Tipos exportados: `BuildScorePilarSchemaOptions`, `ScorePilarOutput`

**`src/lib/createMyCompany.ts`** · 103 linhas

| Função/const exportada | O que faz |
|---|---|
| `parseBRLNumber` | Demais colunas de shared.companies preenchíveis pelo usuário. |
| `parseBRLInteger` | Demais colunas de shared.companies preenchíveis pelo usuário. |
| `onlyDigits` | Demais colunas de shared.companies preenchíveis pelo usuário. |
| `formatBRLInput` | Demais colunas de shared.companies preenchíveis pelo usuário. |
| `formatCNPJ` | — |
| `createMyCompany` | — |

Tipos exportados: `CreateMyCompanyInput`, `CreateMyCompanyResult`

**`src/lib/cronogram.ts`** · 177 linhas

| Função/const exportada | O que faz |
|---|---|
| `CRONOGRAM_MEETINGS` | --------------------------------------------------------------------------- Meeting definitions (7 meetings)… |
| `findSessionForMeeting` | --------------------------------------------------------------------------- Helpers --------------------------------------------------------------------------- |
| `deriveMeetingStatus` | — |
| `buildCronogram` | — |

Tipos exportados: `CronogramMeeting`, `CronogramMeetingStatus`, `MeetingDefinition`

**`src/lib/devolutiva-normalize.ts`** · 58 linhas

| Função/const exportada | O que faz |
|---|---|
| `normalizeInsight360Report` | — |

**`src/lib/edge-function-error.ts`** · 22 linhas — Extrai a mensagem de erro de uma chamada supabase.functions.invoke.

| Função/const exportada | O que faz |
|---|---|
| `edgeFunctionErrorMessage` | Extrai a mensagem de erro de uma chamada supabase.functions.invoke. |

**`src/lib/effective-access.ts`** · 69 linhas

| Função/const exportada | O que faz |
|---|---|
| `fetchEffectiveAccess` | Acesso efetivo por usuário (TI-390): shared.users_companies (pertença) ⋈ shared.company_entitlements (entitlement ativo da empresa), com o join no cliente —… |

Tipos exportados: `EffectiveAccessRow`

**`src/lib/export-csv.ts`** · 122 linhas

| Função/const exportada | O que faz |
|---|---|
| `clientsToCsv` | Escapa um valor para CSV (aspas + vírgulas + quebras de linha). |
| `lpAnswersToText` | Escapa um valor para CSV (aspas + vírgulas + quebras de linha). |
| `buyersToCsv` | Escapa um valor para CSV (aspas + vírgulas + quebras de linha). |
| `downloadCsv` | Escapa um valor para CSV (aspas + vírgulas + quebras de linha). |

**`src/lib/gcalBusy.ts`** · 44 linhas — Port de frontend dos helpers de Google Calendar busy de `supabase/functions/_shared/gcal-busy.ts`.

| Função/const exportada | O que faz |
|---|---|
| `slotIsoBrazil` | Port de frontend dos helpers de Google Calendar busy de `supabase/functions/_shared/gcal-busy.ts`. |
| `slotOverlapsBusy` | Port de frontend dos helpers de Google Calendar busy de `supabase/functions/_shared/gcal-busy.ts`. |

Tipos exportados: `BusyRange`

**`src/lib/holidays.ts`** · 71 linhas

| Função/const exportada | O que faz |
|---|---|
| `getBrazilianHolidays` | Compute Easter Sunday for a given year using the Meeus/Jones/Butcher algorithm (valid for Gregorian calendar). |
| `isHoliday` | Compute Easter Sunday for a given year using the Meeus/Jones/Butcher algorithm (valid for Gregorian calendar). |

**`src/lib/image-upload.ts`** · 96 linhas

| Função/const exportada | O que faz |
|---|---|
| `compressAvatarImage` | Compress and resize an image file for web use. |
| `uploadAvatarImage` | Compress and resize an image file for web use. |

**`src/lib/impersonation.ts`** · 171 linhas — Staff "Acessar como cliente" (BRL-46).

| Função/const exportada | O que faz |
|---|---|
| `getImpersonation` | — |
| `isImpersonating` | — |
| `startImpersonation` | Staff tokens to restore on exit. */ adminAccessToken: string; adminRefreshToken: string; /** Company we came from (kept for back-compat / fallback return… |
| `impersonateUser` | Staff tokens to restore on exit. */ adminAccessToken: string; adminRefreshToken: string; /** Company we came from (kept for back-compat / fallback return… |
| `exitImpersonation` | Staff tokens to restore on exit. */ adminAccessToken: string; adminRefreshToken: string; /** Company we came from (kept for back-compat / fallback return… |

Tipos exportados: `ImpersonationState`

**`src/lib/journey-status.ts`** · 278 linhas — Centralized client journey status definitions.

| Função/const exportada | O que faz |
|---|---|
| `JOURNEY_STATUSES` | Centralized client journey status definitions. |
| `JOURNEY_STATUS_LABELS` | — |
| `JOURNEY_STATUS_COLORS` | — |
| `JOURNEY_STATUS_BORDER_COLORS` | — |
| `JOURNEY_PHASE_GROUPINGS` | — |
| `getStatusLabel` | Centralized client journey status definitions. |
| `getStatusColor` | Centralized client journey status definitions. |
| `getStatusBorderColor` | Centralized client journey status definitions. |
| `getStatusIndex` | Centralized client journey status definitions. |
| `isStatusAtOrAfter` | Centralized client journey status definitions. |
| `isOnboardingCompleteByJourney` | Centralized client journey status definitions. |
| `isInsightCompleteByJourney` | Centralized client journey status definitions. |
| `isDevolutivaCompleteByJourney` | Centralized client journey status definitions. |
| `getJourneyProgress` | Centralized client journey status definitions. |

Tipos exportados: `JourneyStatus`

**`src/lib/lazyWithRetry.ts`** · 61 linhas

| Função/const exportada | O que faz |
|---|---|
| `lazyWithRetry` | Wrap React.lazy() so a stale-chunk failure (typically caused by a deploy invalidating bundle hashes while a tab is still open) triggers exactly one full reload. |

**`src/lib/mapa-aceleracao.ts`** · 243 linhas — Mapa de Aceleração de Receita (`/mapa-aceleracao-de-receita`) — leitura dos questionários preenchidos pelos leads, para a tela do admin.

| Função/const exportada | O que faz |
|---|---|
| `MAPA_ACELERACAO_SLUG` | — |
| `ETAPA_LABELS` | Mapa de Aceleração de Receita (`/mapa-aceleracao-de-receita`) — leitura dos questionários preenchidos pelos leads, para a tela do admin. |
| `PERFIL_CAMPOS` | Mapa de Aceleração de Receita (`/mapa-aceleracao-de-receita`) — leitura dos questionários preenchidos pelos leads, para a tela do admin. |
| `resultadoMaisRecente` | Mapa de Aceleração de Receita (`/mapa-aceleracao-de-receita`) — leitura dos questionários preenchidos pelos leads, para a tela do admin. |
| `normalizarLead` | — |
| `filtrarLeads` | — |
| `resumirLeads` | — |
| `agruparRespostas` | Mapa de Aceleração de Receita (`/mapa-aceleracao-de-receita`) — leitura dos questionários preenchidos pelos leads, para a tela do admin. |
| `nomeDoPilar` | Mapa de Aceleração de Receita (`/mapa-aceleracao-de-receita`) — leitura dos questionários preenchidos pelos leads, para a tela do admin. |
| `TOTAL_PERGUNTAS` | — |

Tipos exportados: `FiltroSituacao`, `LeadMapa`, `LeadMapaRow`, `MiniQuizPerfil`, `MiniQuizProgresso`, `MiniQuizResultado`, `PerfilCampo`, `PerguntaRespondida`, `PilarRespostas`, `ResumoMapa`, `Situacao`

**`src/lib/match-dm-upload.ts`** · 42 linhas

| Função/const exportada | O que faz |
|---|---|
| `uploadMatchDmAttachment` | — |
| `getMatchDmAttachmentUrl` | — |

Tipos exportados: `MatchDmAttachment`

**`src/lib/match-messages.ts`** · 89 linhas — Templates e builders de URL pras mensagens pré-preenchidas que o usuário dispara após dar match no BRL Match.

| Função/const exportada | O que faz |
|---|---|
| `buildMatchMessage` | — |
| `buildWhatsAppUrl` | — |
| `buildMailtoUrl` | — |

Tipos exportados: `MatchMessageTemplate`

**`src/lib/match-upload.ts`** · 89 linhas

| Função/const exportada | O que faz |
|---|---|
| `uploadMatchAsset` | Faz upload de um asset do BRL Match (logo, banner ou foto de produto) pro bucket `match-vanguard` e retorna a URL pública. |

Tipos exportados: `MatchAssetKind`

**`src/lib/meeting-ata.ts`** · 54 linhas

| Função/const exportada | O que faz |
|---|---|
| `getMeetingLabel` | Numbered meeting label rule (per client spec): - Devolutiva (session_type='devolutiva' or kr_number=null) → "Reunião 1 de 6" - OKR 1..5… |
| `formatMeetingDate` | Numbered meeting label rule (per client spec): - Devolutiva (session_type='devolutiva' or kr_number=null) → "Reunião 1 de 6" - OKR 1..5… |
| `formatShortDate` | Numbered meeting label rule (per client spec): - Devolutiva (session_type='devolutiva' or kr_number=null) → "Reunião 1 de 6" - OKR 1..5… |
| `getAtaFilename` | — |

Tipos exportados: `MeetingAta`

**`src/lib/meta-pixel.ts`** · 68 linhas — Meta (Facebook) Pixel carregado sob demanda — só nas páginas públicas de captação que chamam `trackMetaPageView`, não no app inteiro.

| Função/const exportada | O que faz |
|---|---|
| `MAPA_ACELERACAO_PIXEL_ID` | Meta (Facebook) Pixel carregado sob demanda — só nas páginas públicas de captação que chamam `trackMetaPageView`, não no app inteiro. |
| `trackMetaPageView` | Meta (Facebook) Pixel carregado sob demanda — só nas páginas públicas de captação que chamam `trackMetaPageView`, não no app inteiro. |

**`src/lib/nps.ts`** · 56 linhas — Cálculo de NPS — definição única da empresa (BRL-279).

| Função/const exportada | O que faz |
|---|---|
| `NPS_MIN_SAMPLE` | Cálculo de NPS — definição única da empresa (BRL-279). |
| `hasEnoughNpsSample` | — |
| `classifyNpsScore` | — |
| `npsFromCounts` | Cálculo de NPS — definição única da empresa (BRL-279). |
| `computeNps` | Cálculo de NPS — definição única da empresa (BRL-279). |

Tipos exportados: `NpsCategory`

**`src/lib/okr-deadlines.ts`** · 53 linhas

| Função/const exportada | O que faz |
|---|---|
| `computeOkrDeadlines` | OKR start date */ okrStartDate: Date; /** Meeting must occur by this date (start + 2 months) */ deadlineDate: Date; /** Scheduling opens regardless of task… |

Tipos exportados: `OkrDeadlineInfo`

**`src/lib/pagarme-tokenize.ts`** · 142 linhas — Tokenização de cartão no NAVEGADOR, direto na pagar.me.

| Função/const exportada | O que faz |
|---|---|
| `pagarmePublicKey` | Tokenização de cartão no NAVEGADOR, direto na pagar.me. |
| `pagarmeBaseUrl` | Tokenização de cartão no NAVEGADOR, direto na pagar.me. |
| `parseExpiry` | Tokenização de cartão no NAVEGADOR, direto na pagar.me. |
| `isPlausibleCardNumber` | Tokenização de cartão no NAVEGADOR, direto na pagar.me. |
| `tokenizeCard` | Tokenização de cartão no NAVEGADOR, direto na pagar.me. |

Tipos exportados: `CardInput`, `TokenizeResult`

**`src/lib/panda-video.ts`** · 86 linhas — Parsing de URLs/IDs do Panda Video.

| Função/const exportada | O que faz |
|---|---|
| `DEFAULT_PANDA_WORKSPACE` | Parsing de URLs/IDs do Panda Video. |
| `parsePandaInput` | Parsing de URLs/IDs do Panda Video. |
| `pandaEmbedUrl` | Parsing de URLs/IDs do Panda Video. |
| `pandaThumbnailUrl` | Parsing de URLs/IDs do Panda Video. |
| `pandaEmbedSemRetomada` | Parsing de URLs/IDs do Panda Video. |

Tipos exportados: `PandaVideoInfo`

**`src/lib/password.ts`** · 434 linhas — Política de senha da plataforma (BRL-183).

| Função/const exportada | O que faz |
|---|---|
| `PASSWORD_MIN_LENGTH` | — |
| `PASSWORD_MAX_BYTES` | Política de senha da plataforma (BRL-183). |
| `validatePassword` | Política de senha da plataforma (BRL-183). |
| `REQUIREMENT_ISSUE_IDS` | Política de senha da plataforma (BRL-183). |
| `getPasswordStrength` | Política de senha da plataforma (BRL-183). |
| `checkPasswordLeaked` | Política de senha da plataforma (BRL-183). |
| `LEAKED_PASSWORD_MESSAGE` | — |
| `passwordSchema` | Política de senha da plataforma (BRL-183). |
| `generateStrongPassword` | Política de senha da plataforma (BRL-183). |

Tipos exportados: `LeakedPasswordResult`, `PasswordContext`, `PasswordIssue`, `PasswordIssueId`, `PasswordPolicyResult`, `PasswordRequirement`, `PasswordRequirementId`, `PasswordStrength`, `PasswordStrengthLabel`

**`src/lib/planning-utils.ts`** · 56 linhas

| Função/const exportada | O que faz |
|---|---|
| `computePhaseStatus` | — |
| `computeOverallProgress` | — |
| `initializeProgress` | Ensures progress arrays match the current execucoes length per phase. |

Tipos exportados: `PhaseStatus`

**`src/lib/report-diff.ts`** · 78 linhas — Computes a structured diff between an original AI-generated report and a consultant-edited version.

| Função/const exportada | O que faz |
|---|---|
| `computeReportDiff` | — |

Tipos exportados: `DiffEntry`

**`src/lib/safeSignOut.ts`** · 28 linhas

| Função/const exportada | O que faz |
|---|---|
| `safeSignOut` | Logout à prova de falhas. O signOut() cru rejeita quando a revogação no servidor falha — sessão órfã (ex.: banco local resetado com o app aberto), auth fora… |

**`src/lib/sentry.ts`** · 192 linhas

| Função/const exportada | O que faz |
|---|---|
| `captureError` | Capture an error to Sentry with structured context. |
| `addBreadcrumb` | Capture an error to Sentry with structured context. |

**`src/lib/storage-chat.ts`** · 71 linhas

| Função/const exportada | O que faz |
|---|---|
| `uploadChatAttachment` | O bucket é parâmetro com default porque a Academia guarda anexo em bucket próprio (`academia-chat`), com RLS por matrícula em vez de por empresa — lá a… |
| `getChatAttachmentUrl` | O bucket é parâmetro com default porque a Academia guarda anexo em bucket próprio (`academia-chat`), com RLS por matrícula em vez de por empresa — lá a… |
| `downloadChatAttachment` | O bucket é parâmetro com default porque a Academia guarda anexo em bucket próprio (`academia-chat`), com RLS por matrícula em vez de por empresa — lá a… |

Tipos exportados: `ChatBucket`

**`src/lib/storage-course-materials.ts`** · 62 linhas

| Função/const exportada | O que faz |
|---|---|
| `VANGUARD_MATERIALS_BUCKET` | Bucket das Trilhas do Vanguard — default histórico destas funções. |
| `ACADEMIA_MATERIALS_BUCKET` | Bucket das Trilhas do Vanguard — default histórico destas funções. |
| `extractPath` | Bucket das Trilhas do Vanguard — default histórico destas funções. |
| `downloadCourseMaterial` | Bucket das Trilhas do Vanguard — default histórico destas funções. |

**`src/lib/storage-monitorias.ts`** · 60 linhas

| Função/const exportada | O que faz |
|---|---|
| `uploadMonitoriaFile` | Upload a file to monitorias/{monitoriaId}/{timestamp}_{prefix}_{filename} |
| `getMonitoriaFileUrl` | Upload a file to monitorias/{monitoriaId}/{timestamp}_{prefix}_{filename} / export async function uploadMonitoriaFile( monitoriaId: string, file: File,… |
| `downloadMonitoriaFile` | Upload a file to monitorias/{monitoriaId}/{timestamp}_{prefix}_{filename} / export async function uploadMonitoriaFile( monitoriaId: string, file: File,… |

**`src/lib/storage-turing.ts`** · 48 linhas

| Função/const exportada | O que faz |
|---|---|
| `uploadTuringAudio` | — |
| `getTuringAudioUrl` | — |

Tipos exportados: `TuringAudioSource`

**`src/lib/storage-url.ts`** · 56 linhas

| Função/const exportada | O que faz |
|---|---|
| `getFreshSignedUrl` | — |
| `downloadStorageFile` | Download a file from storage. Uses a signed URL with server-side Content-Disposition header so the browser's native download mechanism handles filename and… |

**`src/lib/timeline-humanize.ts`** · 181 linhas

| Função/const exportada | O que faz |
|---|---|
| `humanizeStatusReferences` | Replace any journey-status key inside a free-text string with its human-readable label. |
| `humanizeEventType` | — |
| `humanizeTimelineTitle` | Replace any journey-status key inside a free-text string with its human-readable label. |
| `humanizeTimelineDescription` | — |
| `humanizeMetadataKey` | — |
| `humanizeMetadataValue` | — |
| `shouldHideMetadataKey` | Replace any journey-status key inside a free-text string with its human-readable label. |

**`src/lib/trilha-materiais-mapping.ts`** · 117 linhas — Pure mapping logic that associates a downloaded course ebook (PDF) with the correct Trilhas class.

| Função/const exportada | O que faz |
|---|---|
| `normalize` | Accent-insensitive, lowercase, whitespace-collapsed normalization. |
| `extractNumber` | Accent-insensitive, lowercase, whitespace-collapsed normalization. |
| `slugify` | Accent-insensitive, lowercase, whitespace-collapsed normalization. |
| `COURSE_RULES` | Ordered — the first rule whose `key` appears in the folder name wins. |
| `SKIP_FOLDER_KEYWORDS` | Top-level folders to ignore entirely (duplicates / non-course groupings). |
| `resolveMaterialTarget` | Accent-insensitive, lowercase, whitespace-collapsed normalization. |

Tipos exportados: `CourseRule`, `Level`, `MaterialTarget`, `PdfDescriptor`, `ResolveStatus`

**`src/lib/turing-assignment.ts`** · 82 linhas

| Função/const exportada | O que faz |
|---|---|
| `assignParticipants` | — |
| `mulberry32` | — |

Tipos exportados: `TuringAssignment`, `TuringAssignmentPersona`

**`src/lib/useVanguardConfetti.ts`** · 131 linhas

| Função/const exportada | O que faz |
|---|---|
| `VANGUARD_CONFETTI_COLORS` | — |
| `useVanguardConfetti` | Lê a preferência do sistema no instante do disparo. |

Tipos exportados: `UseVanguardConfettiOptions`

**`src/lib/utils.ts`** · 15 linhas

| Função/const exportada | O que faz |
|---|---|
| `cn` | — |
| `formatBRL` | — |

**`src/lib/vanguard-methodology.ts`** · 271 linhas — ============================================ METODOLOGIA VANGUARD - ENGINE DE MATURIDADE ============================================

| Função/const exportada | O que faz |
|---|---|
| `IMPACTO_PILARES` | Peso de impacto por pilar (baseado na metodologia - 5 pilares) |
| `getEstagioFromLikert` | Converter média Likert (1-5) para estágio |
| `likertToPercentual` | Converter média Likert para percentual |
| `percentualToLikert` | Converter percentual para Likert |
| `aplicarValidacaoPorEvidencia` | REGRA CRÍTICA: Nota alta sem evidência = rebaixamento |
| `calcularIndicePrioridade` | Calcular índice de prioridade (Pareto) |
| `ESTAGIO_LABELS` | Labels para estágios |
| `ESTAGIO_CORES` | — |
| `ESTAGIO_BG` | — |
| `analisarMaturidade` | Análise completa baseada nos dados do diagnóstico |
| `CASO_REAL_EMPRESA` | ============================================ CASO REAL: EMPRESA TECH DISTRIBUIDORA LTDA ============================================ Empresa de distribuição… |
| `gerarAnaliseCasoReal` | Gerar análise do caso real (5 pilares) |

Tipos exportados: `AnaliseVanguard`, `EstagioMaturidade`, `IndicePrioridade`, `MaturidadePilar`

**`src/lib/vanguardCompanyData.ts`** · 25 linhas

| Função/const exportada | O que faz |
|---|---|
| `upsertVanguardCompanyData` | — |

Tipos exportados: `VanguardCompanyDataPatch`


### `src/lib/academia` — 33 módulos

**`src/lib/academia/abas-da-jornada.ts`** · 86 linhas

| Função/const exportada | O que faz |
|---|---|
| `abaLiberada` | — |
| `oQueFalta` | Quais abas estão abertas, e o que falta para as fechadas. |
| `resumoDoCadeado` | Quais abas estão abertas, e o que falta para as fechadas. |

Tipos exportados: `AbaId`, `Jornada`

**`src/lib/academia/agenda-grid.ts`** · 208 linhas

| Função/const exportada | O que faz |
|---|---|
| `gradeDoMes` | A grade do mês da agenda, e o estado de cada dia. |
| `estadoDoDia` | A grade do mês da agenda, e o estado de cada dia. |
| `reunioesDoDia` | A grade do mês da agenda, e o estado de cada dia. |
| `proximasReunioes` | A grade do mês da agenda, e o estado de cada dia. |
| `aguardandoComparecimento` | A grade do mês da agenda, e o estado de cada dia. |
| `temReuniaoAtiva` | A grade do mês da agenda, e o estado de cada dia. |
| `diaDaGrade` | A grade do mês da agenda, e o estado de cada dia. |
| `somarMinutos` | A grade do mês da agenda, e o estado de cada dia. |
| `minutosEntre` | A grade do mês da agenda, e o estado de cada dia. |

Tipos exportados: `BloqueioNaGrade`, `EstadoDoDia`, `ReuniaoNaGrade`

**`src/lib/academia/ata.ts`** · 67 linhas

| Função/const exportada | O que faz |
|---|---|
| `limparAta` | Higiene da ata antes de gravar. |
| `ataVazia` | Higiene da ata antes de gravar. |
| `ataTemResumo` | Higiene da ata antes de gravar. |

**`src/lib/academia/capa-aula.ts`** · 152 linhas

| Função/const exportada | O que faz |
|---|---|
| `capaDaAula` | A capa da aula: qual imagem vale, e em quais aulas uma aplicação em lote mexe. |
| `imagemDaAula` | A capa da aula: qual imagem vale, e em quais aulas uma aplicação em lote mexe. |
| `temCapaPropria` | A capa da aula: qual imagem vale, e em quais aulas uma aplicação em lote mexe. |
| `resumirAplicacao` | A capa da aula: qual imagem vale, e em quais aulas uma aplicação em lote mexe. |
| `alvosDoEscopo` | A capa da aula: qual imagem vale, e em quais aulas uma aplicação em lote mexe. |

Tipos exportados: `AulaComCapa`, `EscopoDaCapa`, `ImagemDaAula`, `ModoDeAplicacao`, `ModuloComAulas`, `ResumoDaAplicacao`

**`src/lib/academia/certificado.ts`** · 96 linhas

| Função/const exportada | O que faz |
|---|---|
| `POSICAO_PADRAO` | — |
| `carimbarNome` | Escreve o nome de quem concluiu em cima do PDF do certificado. |
| `baixarBytes` | Escreve o nome de quem concluiu em cima do PDF do certificado. |

Tipos exportados: `PosicaoNome`

**`src/lib/academia/diagnostico-input.ts`** · 148 linhas

| Função/const exportada | O que faz |
|---|---|
| `DIAGNOSTICO_INPUT_TYPES` | Ponte entre a linha de `academia.diagnostico_perguntas` e o `Pergunta` que os componentes de `src/components/diagnostico/` esperam. |
| `DIAGNOSTICO_INPUT_LABELS` | — |
| `TIPOS_PONTUAVEIS` | Ponte entre a linha de `academia.diagnostico_perguntas` e o `Pergunta` que os componentes de `src/components/diagnostico/` esperam. |
| `mapInputType` | Ponte entre a linha de `academia.diagnostico_perguntas` e o `Pergunta` que os componentes de `src/components/diagnostico/` esperam. |
| `toPergunta` | Ponte entre a linha de `academia.diagnostico_perguntas` e o `Pergunta` que os componentes de `src/components/diagnostico/` esperam. |
| `rawScoreDe` | Ponte entre a linha de `academia.diagnostico_perguntas` e o `Pergunta` que os componentes de `src/components/diagnostico/` esperam. |
| `respondida` | Ponte entre a linha de `academia.diagnostico_perguntas` e o `Pergunta` que os componentes de `src/components/diagnostico/` esperam. |

Tipos exportados: `DiagnosticoInputType`, `PerguntaRow`

**`src/lib/academia/erro-da-funcao.ts`** · 53 linhas — O motivo real de uma edge function ter falhado.

| Função/const exportada | O que faz |
|---|---|
| `mensagemDaFuncao` | O motivo real de uma edge function ter falhado. |

**`src/lib/academia/estado-aula.ts`** · 92 linhas — A linguagem visual dos estados de uma aula, num lugar só.

| Função/const exportada | O que faz |
|---|---|
| `estadoDaAula` | — |
| `CIRCULO_POR_ESTADO` | A linguagem visual dos estados de uma aula, num lugar só. |
| `LINHA_POR_ESTADO` | A linguagem visual dos estados de uma aula, num lugar só. |
| `legendaDoEstado` | A linguagem visual dos estados de uma aula, num lugar só. |
| `estadoDoConector` | A linguagem visual dos estados de uma aula, num lugar só. |
| `CONECTOR_POR_ESTADO` | A linguagem visual dos estados de uma aula, num lugar só. |

Tipos exportados: `EstadoAula`, `EstadoConector`

**`src/lib/academia/estado-tela-diagnostico.ts`** · 76 linhas — O que a tela do diagnóstico deve mostrar.

| Função/const exportada | O que faz |
|---|---|
| `estadoTelaDiagnostico` | — |
| `estadoDoRelatorio` | — |

Tipos exportados: `EstadoDoRelatorio`, `EstadoTelaDiagnostico`

**`src/lib/academia/gatilho-pergunta.ts`** · 70 linhas

| Função/const exportada | O que faz |
|---|---|
| `gatilhoAlcancado` | Quando as Perguntas de uma aula abrem sozinhas no meio do vídeo. |
| `descreverGatilho` | Quando as Perguntas de uma aula abrem sozinhas no meio do vídeo. |

Tipos exportados: `GatilhoDaPergunta`, `PontoDoVideo`

**`src/lib/academia/gatilho-perguntas.ts`** · 197 linhas

| Função/const exportada | O que faz |
|---|---|
| `segundosDaQuestao` | Qual pergunta do vídeo abre agora. |
| `questaoAlcancada` | Qual pergunta do vídeo abre agora. |
| `perguntasEmOrdemDeVideo` | Qual pergunta do vídeo abre agora. |
| `perguntaCruzadaNoVideo` | Qual pergunta do vídeo abre agora. |
| `perguntasCruzadasNoVideo` | Qual pergunta do vídeo abre agora. |
| `proximaPerguntaAlcancada` | Qual pergunta do vídeo abre agora. |

Tipos exportados: `PosicaoDoVideo`, `SelecaoDeCruzamento`, `SelecaoDeRevisao`, `SelecaoPorCruzamento`

**`src/lib/academia/guia-progresso.ts`** · 167 linhas — As contas do guia de progresso da faixa.

| Função/const exportada | O que faz |
|---|---|
| `disciplinaEmCurso` | As contas do guia de progresso da faixa. |
| `montarCaminho` | As contas do guia de progresso da faixa. |
| `quantosCabem` | As contas do guia de progresso da faixa. |
| `distribuir` | As contas do guia de progresso da faixa. |
| `emLinhas` | As contas do guia de progresso da faixa. |

Tipos exportados: `EstadoNo`, `ModuloDoGuia`, `NoDoCaminho`

**`src/lib/academia/importacao-diagnostico.ts`** · 274 linhas

| Função/const exportada | O que faz |
|---|---|
| `slugify` | Ponte entre o que a IA devolve e o que a prévia editável / a RPC consomem. |
| `normalizarPayloadIA` | Ponte entre o que a IA devolve e o que a prévia editável / a RPC consomem. |
| `validarRascunho` | Ponte entre o que a IA devolve e o que a prévia editável / a RPC consomem. |
| `contarPerguntas` | Ponte entre o que a IA devolve e o que a prévia editável / a RPC consomem. |
| `diffContraProposta` | Ponte entre o que a IA devolve e o que a prévia editável / a RPC consomem. |

Tipos exportados: `BlocoIA`, `BlocoRascunho`, `DiffImportacao`, `PayloadIA`, `PerguntaIA`, `PerguntaRascunho`, `ProblemaRascunho`, `Rascunho`

**`src/lib/academia/importar-atividade-html.ts`** · 141 linhas — Lê uma avaliação escrita como página HTML e devolve no formato da plataforma.

| Função/const exportada | O que faz |
|---|---|
| `importarAtividadeHtml` | — |

Tipos exportados: `AtividadeImportada`, `QuestaoImportada`

**`src/lib/academia/importar-mini-quiz.ts`** · 49 linhas

| Função/const exportada | O que faz |
|---|---|
| `montarBlocosDoMiniQuiz` | — |

Tipos exportados: `BlocoImportado`

**`src/lib/academia/inicio-do-aluno.ts`** · 319 linhas

| Função/const exportada | O que faz |
|---|---|
| `proximoPasso` | — |
| `resumirDisciplinas` | — |
| `pendencias` | A tela de Início do aluno: o próximo passo, o estado das disciplinas e o que ficou pendente. |

Tipos exportados: `AulaDoInicio`, `DisciplinaDoInicio`, `EntradaDasPendencias`, `EntradaDoPasso`, `EstadoDaDisciplina`, `Liberacao`, `ModuloDoInicio`, `Pendencia`, `ProximoPasso`, `ResumoDaDisciplina`

**`src/lib/academia/janela-flutuante.ts`** · 167 linhas — A geometria do vídeo flutuante — mover, redimensionar e não deixar sumir.

| Função/const exportada | O que faz |
|---|---|
| `LARGURA_MIN` | — |
| `LARGURA_MAX` | — |
| `limitarLargura` | — |
| `alturaDe` | A geometria do vídeo flutuante — mover, redimensionar e não deixar sumir. |
| `prenderNaTela` | A geometria do vídeo flutuante — mover, redimensionar e não deixar sumir. |
| `janelaInicial` | A geometria do vídeo flutuante — mover, redimensionar e não deixar sumir. |
| `redimensionar` | A geometria do vídeo flutuante — mover, redimensionar e não deixar sumir. |
| `lerJanela` | A geometria do vídeo flutuante — mover, redimensionar e não deixar sumir. |
| `gravarJanela` | — |

Tipos exportados: `Direcao`, `Janela`, `Viewport`

**`src/lib/academia/marca.ts`** · 20 linhas — Cores da marca em HEX — o único lugar do produto onde isso é aceitável.

| Função/const exportada | O que faz |
|---|---|
| `ACADEMIA_CONFETTI_COLORS` | Cores da marca em HEX — o único lugar do produto onde isso é aceitável. |

**`src/lib/academia/minutagem.ts`** · 88 linhas — Minutagem de vídeo: o ponto exato em que as Perguntas da aula abrem.

| Função/const exportada | O que faz |
|---|---|
| `mascararMinutagem` | Minutagem de vídeo: o ponto exato em que as Perguntas da aula abrem. |
| `parseMinutagem` | Minutagem de vídeo: o ponto exato em que as Perguntas da aula abrem. |
| `formatarMinutagem` | Minutagem de vídeo: o ponto exato em que as Perguntas da aula abrem. |
| `descreverMinutagem` | Minutagem de vídeo: o ponto exato em que as Perguntas da aula abrem. |

**`src/lib/academia/nota-de-corte.ts`** · 37 linhas

| Função/const exportada | O que faz |
|---|---|
| `CORTE_MINIMO_PROVA` | O piso de aprovação de uma PROVA, em %. |
| `notaDeCorte` | O piso de aprovação de uma PROVA, em %. |
| `textoDoCorte` | O piso de aprovação de uma PROVA, em %. |

**`src/lib/academia/numero-ptbr.ts`** · 70 linhas — Leitura e escrita de números no formato que o aluno brasileiro digita.

| Função/const exportada | O que faz |
|---|---|
| `lerNumeroPtBr` | Leitura e escrita de números no formato que o aluno brasileiro digita. |
| `formatarNumeroPtBr` | Leitura e escrita de números no formato que o aluno brasileiro digita. |

**`src/lib/academia/onda-xmb.ts`** · 279 linhas — A onda do XMB — a matemática, fora do componente.

| Função/const exportada | O que faz |
|---|---|
| `FITAS` | A onda do XMB — a matemática, fora do componente. |
| `VELOCIDADE` | A onda do XMB — a matemática, fora do componente. |
| `PERIODO` | A onda do XMB — a matemática, fora do componente. |
| `tempoReduzido` | A onda do XMB — a matemática, fora do componente. |
| `empurrao` | A onda do XMB — a matemática, fora do componente. |
| `decairForca` | A onda do XMB — a matemática, fora do componente. |
| `FORCA_DO_CURSOR` | A onda do XMB — a matemática, fora do componente. |
| `SEM_EMPURRAO` | — |
| `avancarEmpurrao` | A onda do XMB — a matemática, fora do componente. |
| `alturaDaFita` | A onda do XMB — a matemática, fora do componente. |
| `centroInclinado` | A onda do XMB — a matemática, fora do componente. |
| `deveAnimar` | A onda do XMB — a matemática, fora do componente. |

Tipos exportados: `Componente`, `Empurrao`, `Fita`

**`src/lib/academia/painel-inicial.ts`** · 67 linhas — Quais painéis da trilha nascem abertos.

| Função/const exportada | O que faz |
|---|---|
| `localizarAula` | Quais painéis da trilha nascem abertos. |
| `paineisIniciais` | — |

Tipos exportados: `PaineisIniciais`

**`src/lib/academia/palco.ts`** · 95 linhas — O palco da Academia: quais laterais estão na tela.

| Função/const exportada | O que faz |
|---|---|
| `PALCO_PADRAO` | — |
| `emFoco` | O palco da Academia: quais laterais estão na tela. |
| `alternarFoco` | O palco da Academia: quais laterais estão na tela. |
| `emTeatro` | O palco da Academia: quais laterais estão na tela. |
| `CHAVE_INDICE` | O palco da Academia: quais laterais estão na tela. |
| `CHAVE_NAV` | — |
| `lerPalco` | O palco da Academia: quais laterais estão na tela. |
| `gravarPalco` | — |

Tipos exportados: `Palco`

**`src/lib/academia/plural.ts`** · 17 linhas — Plural em português, com o zero certo.

| Função/const exportada | O que faz |
|---|---|
| `plural` | Plural em português, com o zero certo. |

**`src/lib/academia/preparacao-devolutiva.ts`** · 187 linhas — O que o aluno leva para a devolutiva, escolhido pela área em que ele foi pior.

| Função/const exportada | O que faz |
|---|---|
| `AREA_LABELS` | O que o aluno leva para a devolutiva, escolhido pela área em que ele foi pior. |
| `nomeDaArea` | O que o aluno leva para a devolutiva, escolhido pela área em que ele foi pior. |
| `PASSO_FINAL` | O que o aluno leva para a devolutiva, escolhido pela área em que ele foi pior. |
| `PREPARACAO_POR_AREA` | O que o aluno leva para a devolutiva, escolhido pela área em que ele foi pior. |
| `preparacaoPara` | O que o aluno leva para a devolutiva, escolhido pela área em que ele foi pior. |

Tipos exportados: `AreaDaDor`, `AreaEscolhida`, `Preparacao`

**`src/lib/academia/provas-da-aula.ts`** · 149 linhas

| Função/const exportada | O que faz |
|---|---|
| `provasDaAula` | — |

Tipos exportados: `DisciplinaDaTrilha`, `EntradaProvasDaAula`, `EscopoDaProva`, `ProvaDaAula`

**`src/lib/academia/questao-config.ts`** · 250 linhas

| Função/const exportada | O que faz |
|---|---|
| `INPUT_TYPES` | Contrato do `academia.questoes.config` por `input_type`. |
| `INPUT_TYPE_LABELS` | — |
| `TIPOS_DISSERTATIVOS` | Contrato do `academia.questoes.config` por `input_type`. |
| `questaoConfigSchemas` | — |
| `validarQuestaoConfig` | Contrato do `academia.questoes.config` por `input_type`. |
| `configPadrao` | Contrato do `academia.questoes.config` por `input_type`. |
| `aceitaGabarito` | Contrato do `academia.questoes.config` por `input_type`. |

Tipos exportados: `InputType`, `ValidacaoConfig`

**`src/lib/academia/reunioes-do-aluno.ts`** · 61 linhas — As conversas do aluno com a equipe, separadas no tempo.

| Função/const exportada | O que faz |
|---|---|
| `fimDaReuniao` | As conversas do aluno com a equipe, separadas no tempo. |
| `jaAconteceu` | — |
| `separarNoTempo` | As conversas do aluno com a equipe, separadas no tempo. |
| `apenasConversas` | As conversas do aluno com a equipe, separadas no tempo. |

Tipos exportados: `ReuniaoDoAluno`

**`src/lib/academia/rotulo-do-bloco.ts`** · 64 linhas — O nome do bloco do diagnóstico como o ALUNO lê nos cards de etapa.

| Função/const exportada | O que faz |
|---|---|
| `rotuloDoBloco` | O nome do bloco do diagnóstico como o ALUNO lê nos cards de etapa. |

**`src/lib/academia/separar-avaliacoes.ts`** · 84 linhas

| Função/const exportada | O que faz |
|---|---|
| `separarAvaliacoes` | — |

Tipos exportados: `AvaliacoesSeparadas`, `ContagemDaAula`

**`src/lib/academia/sequencia.ts`** · 75 linhas — Os marcos da sequência de dias.

| Função/const exportada | O que faz |
|---|---|
| `PASSO_DO_MARCO` | Os marcos da sequência de dias. |
| `ehMarco` | Os marcos da sequência de dias. |
| `proximoMarco` | Os marcos da sequência de dias. |
| `INICIAIS_DOS_DIAS` | Os marcos da sequência de dias. |
| `semanaDe` | Os marcos da sequência de dias. |

**`src/lib/academia/trajetoria.ts`** · 134 linhas — Tradução dos eventos de `academia.atividade_log` para a linha do tempo.

| Função/const exportada | O que faz |
|---|---|
| `EVENTOS_CONHECIDOS` | Tradução dos eventos de `academia.atividade_log` para a linha do tempo. |
| `rotuloEvento` | Tradução dos eventos de `academia.atividade_log` para a linha do tempo. |
| `categoriaEvento` | — |
| `eventoConhecido` | — |
| `ROTULOS_ETAPA` | Tradução dos eventos de `academia.atividade_log` para a linha do tempo. |
| `rotuloEtapa` | — |
| `percentualTrilha` | Tradução dos eventos de `academia.atividade_log` para a linha do tempo. |
| `tempoRelativo` | Tradução dos eventos de `academia.atividade_log` para a linha do tempo. |
| `DIAS_PARA_INATIVO` | Tradução dos eventos de `academia.atividade_log` para a linha do tempo. |
| `alunoInativo` | — |

Tipos exportados: `CategoriaEvento`, `EventoConhecido`


### `src/lib/atlas` — 3 módulos

**`src/lib/atlas/day2-activity-titles.ts`** · 30 linhas — Friendly titles for the 13 Day-2 Maestro-embedded activities.

| Função/const exportada | O que faz |
|---|---|
| `DAY2_ACTIVITY_TITLES` | Friendly titles for the 13 Day-2 Maestro-embedded activities. |

**`src/lib/atlas/dia-output-sources.ts`** · 103 linhas — Per-day aplique-key registry — derived from atlasProgram so it can never drift out of sync with the editorial source.

| Função/const exportada | O que faz |
|---|---|
| `ATLAS_DIA_OUTPUT_ACTIVITY_KEY` | Sentinel activity_key for the consolidated per-day document row. |
| `ATLAS_DIA_APLIQUE_KEYS` | Sentinel activity_key for the consolidated per-day document row. |
| `ATLAS_DIA_GROUPS` | Sentinel activity_key for the consolidated per-day document row. |
| `getDayApliqueKeys` | Sentinel activity_key for the consolidated per-day document row. |
| `getDayGroup` | Sentinel activity_key for the consolidated per-day document row. |

Tipos exportados: `DayApliqueGroup`, `DayBloco`

**`src/lib/atlas/planejamento-sources.ts`** · 52 linhas — Atlas Planejamento — single registry of every aplique-agora activity that feeds the consolidated 30-day plan capstone.

| Função/const exportada | O que faz |
|---|---|
| `ATLAS_PLANEJAMENTO_ACTIVITY_KEY` | — |
| `ATLAS_PLANEJAMENTO_SOURCE_KEYS` | Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day registries so the source list never drifts. |
| `ATLAS_PLANEJAMENTO_SOURCE_COUNT` | — |
| `ATLAS_PLANEJAMENTO_SOURCE_DAY` | Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day registries so the source list never drifts. |
| `ATLAS_PLANEJAMENTO_SOURCE_LABELS` | Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day registries so the source list never drifts. |


### `src/lib/core` — 24 módulos

**`src/lib/core/ajuda-cards.ts`** · 371 linhas — Catálogo de ajuda dos cards de trabalho do consultor (ícone "?" → popup).

| Função/const exportada | O que faz |
|---|---|
| `AJUDA_CARDS` | — |

Tipos exportados: `AjudaCard`, `AjudaCardId`

**`src/lib/core/arquitetura-view.ts`** · 1091 linhas — View-model da tela de Arquitetura (Fase 4) — cliente e console.

| Função/const exportada | O que faz |
|---|---|
| `fmtDiaMes` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `semanaDoCiclo` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `parseNumero` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `progressoPct` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `atingiuMeta` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `fmtValor` | — |
| `normalizeNome` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `kpiDoKr` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `isEmptyArquitetura` | View-model da tela de Arquitetura (Fase 4) — cliente e console. |
| `resolveArquiteturaView` | — |

Tipos exportados: `ArquiteturaCycleInput`, `ArquiteturaPilarInput`, `ArquiteturaViewModel`, `ArtifactMetaInput`, `BlueprintCamadaVM`, `BlueprintDraftContent`, `BlueprintNoVM`, `BlueprintVM`, `DecisaoColunaVM`, `EntregavelVM`, `GimCardVM`, `KpiDraftContent` _+14_

**`src/lib/core/booking-rules.ts`** · 124 linhas — Regra de antecedência mínima (24h) para bookings no CORE.

| Função/const exportada | O que faz |
|---|---|
| `LEADER_MIN_LEAD_TIME_HOURS` | Regra de antecedência mínima (24h) para bookings no CORE. |
| `isSlotWithinLeadTime` | Regra de antecedência mínima (24h) para bookings no CORE. |
| `slotStartMs` | Regra de antecedência mínima (24h) para bookings no CORE. |
| `earliestBookableDay` | Regra de antecedência mínima (24h) para bookings no CORE. |
| `DEVOLUTIVA_MIN_DAYS_AFTER_IMERSAO` | Regra de antecedência mínima (24h) para bookings no CORE. |
| `devolutivaUnlockDate` | Regra de antecedência mínima (24h) para bookings no CORE. |
| `devolutivaEarliestDate` | Regra de antecedência mínima (24h) para bookings no CORE. |
| `isDevolutivaDateAllowed` | Regra de antecedência mínima (24h) para bookings no CORE. |

**`src/lib/core/consolidacao-view.ts`** · 864 linhas — View-model da tela de Consolidação (Fase 6) — cliente e console.

| Função/const exportada | O que faz |
|---|---|
| `fmtDataCompleta` | View-model da tela de Consolidação (Fase 6) — cliente e console. |
| `mediaPilarChecklist` | View-model da tela de Consolidação (Fase 6) — cliente e console. |
| `buildPestel` | — |
| `isEmptyConsolidacao` | View-model da tela de Consolidação (Fase 6) — cliente e console. |
| `resolveConsolidacaoView` | — |

Tipos exportados: `AntesDepoisLinhaVM`, `ChecklistAnswerInput`, `ChecklistContentInput`, `ConsolidacaoCycleInput`, `ConsolidacaoViewModel`, `DirecionamentoCardVM`, `DirecionamentoContentInput`, `EvolucaoVM`, `ImpactoCruzadoVM`, `KpiDefInput`, `KpiEvolucaoVM`, `ParecerStatusVM` _+5_

**`src/lib/core/dense-tones.ts`** · 76 linhas — Semantic tone → Tailwind class, for the dense CORE dashboards.

| Função/const exportada | O que faz |
|---|---|
| `CHIP_TONE` | — |
| `TEXT_TONE` | — |
| `FILL_TONE` | — |
| `ACCENT_TONE` | Semantic tone → Tailwind class, for the dense CORE dashboards. |
| `SOFT_TONE` | Semantic tone → Tailwind class, for the dense CORE dashboards. |
| `BORDER_TOP_TONE` | Semantic tone → Tailwind class, for the dense CORE dashboards. |

**`src/lib/core/devolutiva-copy.ts`** · 52 linhas — Texto do estado bloqueado da devolutiva, num lugar só.

| Função/const exportada | O que faz |
|---|---|
| `DEVOLUTIVA_BLOCK_TEXT` | — |
| `DEVOLUTIVA_BLOCK_SHORT` | Texto do estado bloqueado da devolutiva, num lugar só. |
| `devolutivaCarenciaHint` | Texto do estado bloqueado da devolutiva, num lugar só. |

Tipos exportados: `DevolutivaBlockContext`

**`src/lib/core/devolutiva-gate.ts`** · 129 linhas — Quando o cliente pode agendar a devolutiva (apresentação do Diagnóstico).

| Função/const exportada | O que faz |
|---|---|
| `isLeaderInterviewed` | Quando o cliente pode agendar a devolutiva (apresentação do Diagnóstico). |
| `canScheduleDevolutiva` | — |

Tipos exportados: `DevolutivaBlockReason`, `DevolutivaGateInput`, `DevolutivaGateResult`

**`src/lib/core/diagnostico-documento.ts`** · 661 linhas — Montador do documento do Diagnóstico — a memória de cálculo.

| Função/const exportada | O que faz |
|---|---|
| `leituraCombinada` | Montador do documento do Diagnóstico — a memória de cálculo. |
| `SUBCRITERIO_PILAR_LABELS` | Montador do documento do Diagnóstico — a memória de cálculo. |
| `resolveDiagnosticoDocumento` | ───────────────────────────── Resolver ───────────────────────────── |
| `isDocumentoVazio` | Montador do documento do Diagnóstico — a memória de cálculo. |
| `diagnosticoPdfFilename` | Montador do documento do Diagnóstico — a memória de cálculo. |

Tipos exportados: `ComponenteVM`, `DiagnosticoDocumentoVM`, `ImpactoVM`, `LeituraCombinadaVM`, `OverrideVM`, `PilarScoreVM`, `ResolveDiagnosticoDocumentoInput`, `ScoreVM`, `SubcriterioVM`

**`src/lib/core/diagnostico-report-edicao.ts`** · 305 linhas — Limites e validação do Relatório de Inteligência para EDIÇÃO manual.

| Função/const exportada | O que faz |
|---|---|
| `LIMITES` | Limites e validação do Relatório de Inteligência para EDIÇÃO manual. |
| `validarRelatorio` | Limites e validação do Relatório de Inteligência para EDIÇÃO manual. |
| `objetivosDoCorte` | Limites e validação do Relatório de Inteligência para EDIÇÃO manual. |

Tipos exportados: `Limite`, `Problema`

**`src/lib/core/doc-focus-link.ts`** · 39 linhas — Deep-link "me leva até este documento" dentro da página de Empresas.

| Função/const exportada | O que faz |
|---|---|
| `DOC_FOCUS_PARAMS` | Deep-link "me leva até este documento" dentro da página de Empresas. |
| `buildDocFocusHref` | Deep-link "me leva até este documento" dentro da página de Empresas. |

**`src/lib/core/doc-validation.ts`** · 167 linhas — As regras de "o slot está resolvido?" da Imersão, puras e num lugar só.

| Função/const exportada | O que faz |
|---|---|
| `isEvaluated` | As regras de "o slot está resolvido?" da Imersão, puras e num lugar só. |
| `isNotAvailableMarker` | As regras de "o slot está resolvido?" da Imersão, puras e num lugar só. |
| `clienteAindaEnviaDocs` | As regras de "o slot está resolvido?" da Imersão, puras e num lugar só. |
| `summarizeClientDocGap` | As regras de "o slot está resolvido?" da Imersão, puras e num lugar só. |
| `tallyDocValidation` | As regras de "o slot está resolvido?" da Imersão, puras e num lugar só. |

Tipos exportados: `ClientDocGap`, `ClientDocGapInput`, `DocClientStage`, `DocValidationRow`, `DocValidationTally`

**`src/lib/core/fase-gate.ts`** · 63 linhas — O que falta para uma fase do ciclo ser liberada.

| Função/const exportada | O que faz |
|---|---|
| `computeFaseGate` | — |

Tipos exportados: `FaseGateBlock`, `FaseGateResult`

**`src/lib/core/ia-seed-mappers.ts`** · 352 linhas — Mapeadores "relatório da IA → campos do editor" usados pelo botão "Preencher com IA" dos editores-gate (Diagnóstico Estrutural e Mapa de Decisão).

| Função/const exportada | O que faz |
|---|---|
| `mapReportToDiagnostico` | — |
| `mapReportToArvore` | Mapeadores "relatório da IA → campos do editor" usados pelo botão "Preencher com IA" dos editores-gate (Diagnóstico Estrutural e Mapa de Decisão). |
| `mapReportToDecisao` | — |
| `mapReportToHipoteses` | Mapeadores "relatório da IA → campos do editor" usados pelo botão "Preencher com IA" dos editores-gate (Diagnóstico Estrutural e Mapa de Decisão). |
| `unwrapReport` | Mapeadores "relatório da IA → campos do editor" usados pelo botão "Preencher com IA" dos editores-gate (Diagnóstico Estrutural e Mapa de Decisão). |

Tipos exportados: `ArvoreNodeInput`, `ArvoreNodePreenchido`, `DecisaoPreenchida`, `DiagnosticoPreenchido`, `HipotesePreenchida`

**`src/lib/core/journey.ts`** · 124 linhas — Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase.

| Função/const exportada | O que faz |
|---|---|
| `FASE_ICONS` | — |
| `FASE_ROUTES` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |
| `FASE_RESUMO` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |
| `LEADER_FASES` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |
| `faseNumero` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |
| `TOTAL_FASES` | — |
| `faseHref` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |
| `journeyFraction` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |
| `faseAlcancada` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |
| `estadosDasFases` | Vocabulário visual da jornada CORE, compartilhado entre a sidebar, o dashboard do cliente e o cabeçalho das páginas de fase. |

**`src/lib/core/matriz-justificativa.ts`** · 131 linhas — Conteúdo do artifact `matriz_justificativa` — o texto que explica a decisão da matriz, escrito pelo `core-derive-signals` logo depois de pontuar os sinais §A4-§A8 e receber a decisão de volta do…

| Função/const exportada | O que faz |
|---|---|
| `parseMatrizJustificativa` | Conteúdo do artifact `matriz_justificativa` — o texto que explica a decisão da matriz, escrito pelo `core-derive-signals` logo depois de pontuar os sinais… |
| `isJustificativaDesatualizada` | Conteúdo do artifact `matriz_justificativa` — o texto que explica a decisão da matriz, escrito pelo `core-derive-signals` logo depois de pontuar os sinais… |

Tipos exportados: `MatrizJustificativa`, `PapelPilar`, `PilarJustificativa`, `SinteseEstrategicaVM`

**`src/lib/core/meeting-attendance.ts`** · 81 linhas — Comparecimento do cliente em entrevistas do CORE (dono/líder).

| Função/const exportada | O que faz |
|---|---|
| `ATTENDANCE_PROMPT_DELAY_MINUTES` | Comparecimento do cliente em entrevistas do CORE (dono/líder). |
| `TRANSCRIPT_LATE_THRESHOLD_HOURS` | Comparecimento do cliente em entrevistas do CORE (dono/líder). |
| `meetingEndDate` | Comparecimento do cliente em entrevistas do CORE (dono/líder). |
| `attendanceUiState` | — |

Tipos exportados: `AttendanceUiState`, `MeetingAttendanceInput`

**`src/lib/core/meeting-labels.ts`** · 26 linhas — Rótulos de exibição de `core.meetings.kind` e do status da reunião.

| Função/const exportada | O que faz |
|---|---|
| `KIND_LABELS` | Rótulos de exibição de `core.meetings.kind` e do status da reunião. |
| `MEETING_STATUS_LABELS` | Rótulos de exibição de `core.meetings.kind` e do status da reunião. |

**`src/lib/core/openLeaderMeet.ts`** · 41 linhas

| Função/const exportada | O que faz |
|---|---|
| `openLeaderMeetWithRoteiro` | Abre o Meet em nova aba e navega para o roteiro correspondente em `/core/roteiros`: - entrevista_lider → aba Líderes, filtrada pelas áreas do líder. |

**`src/lib/core/plano-kanban.ts`** · 74 linhas — Plano de 16 Semanas → cards do Kanban da Execução Guiada.

| Função/const exportada | O que faz |
|---|---|
| `planoParaKanban` | — |
| `separarSync` | Plano de 16 Semanas → cards do Kanban da Execução Guiada. |

Tipos exportados: `PlanoKanbanRow`, `PlanoSemana`

**`src/lib/core/priorizacao-view.ts`** · 694 linhas — View-model for the client-facing Priorização screen (Fase 3).

| Função/const exportada | O que faz |
|---|---|
| `VIABILIDADE_CHIP` | View-model for the client-facing Priorização screen (Fase 3). |
| `SUSTENTACAO_CHIP` | — |
| `INDICE_CHIP` | View-model for the client-facing Priorização screen (Fase 3). |
| `CORTE_LABEL` | — |
| `impactoChip` | — |
| `VIABILIDADE_CRITERIOS` | — |
| `toParagrafos` | View-model for the client-facing Priorização screen (Fase 3). |
| `resolvePriorizacaoView` | View-model for the client-facing Priorização screen (Fase 3). |

Tipos exportados: `ArvoreContent`, `ArvoreNivelVM`, `ArvoreNodeVM`, `BarVM`, `ConfiancaVM`, `MapaDecisaoContent`, `PilarEscolhidoVM`, `PilarExcluidoVM`, `PillVM`, `PriorizacaoCycleInput`, `PriorizacaoViewModel`, `ResolvePriorizacaoInput` _+3_

**`src/lib/core/proximo-passo.ts`** · 352 linhas — Próximo passo do consultor — a próxima ação HUMANA que faz o ciclo andar.

| Função/const exportada | O que faz |
|---|---|
| `questConsoleTarget` | Próximo passo do consultor — a próxima ação HUMANA que faz o ciclo andar. |
| `computeProximoPasso` | Próximo passo do consultor — a próxima ação HUMANA que faz o ciclo andar. |

Tipos exportados: `ConsoleNavTarget`, `ProximoPasso`, `ProximoPassoInput`

**`src/lib/core/report-texto.ts`** · 99 linhas — Edição de texto dos relatórios gerados: transforma qualquer report (JSON de shape livre) numa lista plana de campos de texto editáveis e aplica as alterações de volta sem tocar na estrutura —…

| Função/const exportada | O que faz |
|---|---|
| `extrairCamposDeTexto` | — |
| `aplicarCamposDeTexto` | Edição de texto dos relatórios gerados: transforma qualquer report (JSON de shape livre) numa lista plana de campos de texto editáveis e aplica as alterações… |

Tipos exportados: `CampoTexto`

**`src/lib/core/reschedule-availability.ts`** · 41 linhas — De quem é a agenda que a tela de reagendamento do CORE deve oferecer.

| Função/const exportada | O que faz |
|---|---|
| `HOST_REDISTRIBUTED_KINDS` | De quem é a agenda que a tela de reagendamento do CORE deve oferecer. |
| `availabilityHostForMeeting` | De quem é a agenda que a tela de reagendamento do CORE deve oferecer. |

Tipos exportados: `MeetingHostRef`

**`src/lib/core/toolRoutes.ts`** · 38 linhas

| Função/const exportada | O que faz |
|---|---|
| `empresaEngagementBase` | Base das ferramentas do consultor dentro da seção Empresas. |
| `useToolsContext` | Base das ferramentas do consultor dentro da seção Empresas. |


### `src/lib/maestro` — 5 módulos

**`src/lib/maestro/activity-catalog.ts`** · 70 linhas

| Função/const exportada | O que faz |
|---|---|
| `locateActivity` | — |
| `activityHref` | Build the URL for an activity. When the caller knows the user's current scope (e.g. PersonaPanel knows which empresa/produto tab is active), the matching… |
| `allActivityKeys` | All activity keys present in the program (i.e. |

Tipos exportados: `ActivityLocation`

**`src/lib/maestro/activity-dependencies.ts`** · 128 linhas — BRL-340: quais atividades CONSOMEM o resultado de outra atividade.

| Função/const exportada | O que faz |
|---|---|
| `dependentsOf` | Atividade que consome. */ activityKey: string; /** Rótulo humano, para o diálogo. */ label: string; /** 'field'  — perde o pré-preenchimento (o cliente ainda… |
| `dependentHref` | Atividade que consome. */ activityKey: string; /** Rótulo humano, para o diálogo. */ label: string; /** 'field'  — perde o pré-preenchimento (o cliente ainda… |
| `hasBlockingDependents` | Atividade que consome. */ activityKey: string; /** Rótulo humano, para o diálogo. */ label: string; /** 'field'  — perde o pré-preenchimento (o cliente ainda… |
| `CAPSTONE_LABELS` | — |
| `capstonesFor` | Atividade que consome. */ activityKey: string; /** Rótulo humano, para o diálogo. */ label: string; /** 'field'  — perde o pré-preenchimento (o cliente ainda… |
| `allDependencyKeys` | Atividade que consome. */ activityKey: string; /** Rótulo humano, para o diálogo. */ label: string; /** 'field'  — perde o pré-preenchimento (o cliente ainda… |

Tipos exportados: `ActivityDependent`, `CapstoneId`, `DependencyVia`

**`src/lib/maestro/activity-scopes.ts`** · 72 linhas — Static frontend mirror of the maestro.activity_definitions seed.

| Função/const exportada | O que faz |
|---|---|
| `ACTIVITY_SCOPES` | — |
| `SCOPE_BY_ACTIVITY_KEY` | Convenience lookup map for callers that need O(1) scope resolution. |

**`src/lib/maestro/planejamento-sources.ts`** · 111 linhas — Activities whose submissions feed the Planejamento — a 30-day implementation PDF, surfaced as a dedicated module on the Maestro dashboard.

| Função/const exportada | O que faz |
|---|---|
| `PLANEJAMENTO_SOURCE_KEYS` | Activities whose submissions feed the Planejamento — a 30-day implementation PDF, surfaced as a dedicated module on the Maestro dashboard. |
| `PLANEJAMENTO_SOURCE_LABELS` | — |
| `PLANEJAMENTO_SOURCE_COUNT` | — |
| `PLANEJAMENTO_ACTIVITY_KEY` | — |

Tipos exportados: `PlanejamentoSourceKey`

**`src/lib/maestro/playbook-sources.ts`** · 131 linhas — Activities whose submissions feed the Playbook (the capstone 30-day implementation PDF, surfaced as a dedicated module on the Maestro dashboard).

| Função/const exportada | O que faz |
|---|---|
| `PLAYBOOK_SOURCE_KEYS` | Activities whose submissions feed the Playbook (the capstone 30-day implementation PDF, surfaced as a dedicated module on the Maestro dashboard). |
| `PLAYBOOK_SOURCE_LABELS` | — |
| `PLAYBOOK_SOURCE_COUNT` | — |
| `PLAYBOOK_ACTIVITY_KEY` | — |
| `PLAYBOOK_MANUAL_TITLES` | — |
| `PLAYBOOK_MANUAL_BY_KEY` | — |

Tipos exportados: `PlaybookManualNumber`, `PlaybookSourceKey`


### `src/lib/salus` — 3 módulos

**`src/lib/salus/day2-activity-titles.ts`** · 30 linhas — Friendly titles for the 13 Day-2 Maestro-embedded activities.

| Função/const exportada | O que faz |
|---|---|
| `DAY2_ACTIVITY_TITLES` | Friendly titles for the 13 Day-2 Maestro-embedded activities. |

**`src/lib/salus/dia-output-sources.ts`** · 103 linhas — Per-day aplique-key registry — derived from salusProgram so it can never drift out of sync with the editorial source.

| Função/const exportada | O que faz |
|---|---|
| `SALUS_DIA_OUTPUT_ACTIVITY_KEY` | Sentinel activity_key for the consolidated per-day document row. |
| `SALUS_DIA_APLIQUE_KEYS` | Sentinel activity_key for the consolidated per-day document row. |
| `SALUS_DIA_GROUPS` | Sentinel activity_key for the consolidated per-day document row. |
| `getDayApliqueKeys` | Sentinel activity_key for the consolidated per-day document row. |
| `getDayGroup` | Sentinel activity_key for the consolidated per-day document row. |

Tipos exportados: `DayApliqueGroup`, `DayBloco`

**`src/lib/salus/planejamento-sources.ts`** · 52 linhas — Salus Planejamento — single registry of every aplique-agora activity that feeds the consolidated 30-day plan capstone.

| Função/const exportada | O que faz |
|---|---|
| `SALUS_PLANEJAMENTO_ACTIVITY_KEY` | — |
| `SALUS_PLANEJAMENTO_SOURCE_KEYS` | Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day registries so the source list never drifts. |
| `SALUS_PLANEJAMENTO_SOURCE_COUNT` | — |
| `SALUS_PLANEJAMENTO_SOURCE_DAY` | Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day registries so the source list never drifts. |
| `SALUS_PLANEJAMENTO_SOURCE_LABELS` | Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day registries so the source list never drifts. |


## 9. Estado global: contexts


### `src/contexts/AuthContext.tsx`

**Contrato (`AuthContextType`):**

| Campo | Tipo | Observação |
|---|---|---|
| `isAuthenticated` | boolean | Auth state |
| `isLoading` | boolean |  |
| `user` | any |  |
| `profile` | any | Profile |
| `company` | any |  |
| `role` | AppRole \| null |  |
| `isClient` | boolean | Helpers |
| `isStaff` | boolean |  |
| `isAdmin` | boolean |  |
| `isDirector` | boolean |  |
| `isConsultant` | boolean |  |
| `isCS` | boolean |  |
| `productAccess` | ProductName[] | Product access |
| `hasProduct` | (name: ProductName) => boolean |  |

| O quê | Quais |
|---|---|
| Exporta | `AuthProvider`, `useAuthContext` |
| Clients | supabase · public+vanguard |
| RPCs | `record_client_self_access` |


### `src/contexts/ClientContext.tsx`

**Contrato (`ClientContextType`):**

| Campo | Tipo | Observação |
|---|---|---|
| `state` | ClientState |  |
| `setOnboardingStatus` | (status: OnboardingStatus) => void |  |
| `setScheduledDate` | (date: string) => void |  |
| `updateDiagnosticoProgress` | (pilar: string, progress: number) => void |  |
| `saveDiagnosticoPosition` | (pilarId: string, blocoIndex: number, perguntaIndex: number, respostas: Record&lt;string, any>) => void |  |
| `clearDiagnosticoEmAndamento` | () => void |  |
| `simulateOnboardingComplete` | () => void |  |
| `setSimulationMode` | (mode: SimulationMode) => void |  |
| `resetState` | () => void |  |
| `toggleAcao` | (objetivoId: string, acaoId: string) => void | Planejamento actions |
| `updateKeyResultValue` | (objetivoId: string, krId: string, valor: number) => void |  |
| `addNota` | (objetivoId: string, texto: string) => void |  |
| `updateIndicadores` | (mes: string, indicadores: Partial&lt;IndicadorMensal>) => void |  |

| O quê | Quais |
|---|---|
| Exporta | `ClientProvider`, `useClient` |


### `src/contexts/GlossarioContext.tsx`

**Contrato (`GlossarioContextValue`):**

| Campo | Tipo | Observação |
|---|---|---|
| `lookup` | Map&lt;string, GlossarioTermo> | termo normalizado -> dados do termo |
| `regex` | RegExp \| null | regex global que casa qualquer termo conhecido (flags "giu"); null se vazio |
| `isLoading` | boolean |  |

| O quê | Quais |
|---|---|
| Exporta | `GlossarioProvider`, `useGlossarioContext` |


### `src/contexts/MaestroActiveScopeContext.tsx`

| O quê | Quais |
|---|---|
| Exporta | `MaestroActiveScopeProvider`, `useMaestroActiveScope` |


## 10. Definições estáticas: `src/data` e `src/types`

`src/data` é o conteúdo do método em código: perguntas de diagnóstico, blocos, catálogos de atividade, textos de devolutiva.
Não vem do banco porque é versionado junto com a lógica que o interpreta.

| Arquivo | Para que serve | Exporta | Tipos |
|---|---|---|---|
| `atlas/activity-fields.ts` | Auto-generated from docs/atlas/Focus_2026_Manual_Dia*.docx by temp/atlas-block-docs/_build_schema.py. | `ATLAS_ACTIVITY_FIELDS` | `AtlasActivitySchema`, `AtlasField`, `AtlasFieldType`, `AtlasSumValidator` _+1_ |
| `atlas/essenciais-ia.ts` | Atlas: Essenciais de IA module — ported from Maestro. | `essenciaisIa` | — |
| `atlas/field-validators.ts` | Atlas activity field-level validators. Each function returns an error message (string) when the value is invalid, or `null` when it's accepted. Mirrors the maestro/cadastro pattern (validateEmpresa,… | `runFieldValidator` | — |
| `atlas/marketing-vendas.ts` | — | `marketingVendas` | — |
| `atlas/program.ts` | Atlas (Focus 2026) program data — content sourced verbatim from docs/atlas/Focus_2026_Manual_Dia1_.docx and Focus_2026_Manual_Dia3.docx. | `atlasProgram` | — |
| `atlas/types.ts` | Atlas content shape is identical to Maestro — re-export so the same editorial components (BlocoHero, BlocoNavCards, ContentRenderer, ReadingProgress) render Atlas pages without any duplication. | — | — |
| `atlas/unlock-utils.ts` | — | `toLinearPosition`, `getTotalModules`, `isModuleUnlocked` | — |
| `brand-audit-data.ts` | — | `BRAND_AUDIT_DIMENSIONS` | — |
| `core/avaliacao-lideranca.ts` | Instrument da Avaliação de Maturidade de Liderança CORE. | `AVALIACAO_LIDERANCA_BLOCKS`, `computeLiderancaScore` | `LiderancaBlock` |
| `core/checklist-maturidade.ts` | — | `CHECKLIST_MATURIDADE` | `MaturityAffirmation`, `MaturityPilarSection` |
| `core/consolidacao-mock.ts` | Demo fallback da tela de Consolidação (Fase 6). | `CONSOLIDACAO_MOCK` | — |
| `core/consultores/financeiro.ts` | System prompt — Agente Consultor financeiro (CORE). | `AGENT_FINANCEIRO_PROMPT` | — |
| `core/consultores/gestao.ts` | System prompt — Agente Consultor gestao (CORE). | `AGENT_GESTAO_PROMPT` | — |
| `core/consultores/index.ts` | System prompts dos 5 agentes consultores do CORE — um por pilar. | `AGENT_PROMPT_BY_PILAR` | — |
| `core/consultores/operacao.ts` | System prompt — Agente Consultor operacao (CORE). | `AGENT_OPERACAO_PROMPT` | — |
| `core/consultores/pessoas.ts` | System prompt — Agente Consultor pessoas (CORE). | `AGENT_PESSOAS_PROMPT` | — |
| `core/consultores/receita.ts` | System prompt — Agente Consultor receita (CORE). | `AGENT_RECEITA_PROMPT` | — |
| `core/entrevista-dono-roteiro.ts` | Roteiro estruturado da Entrevista do Dono — CORE. | `INTERVIEW_PREFLIGHT`, `INTERVIEW_OUTCOMES`, `ENTREVISTA_DONO_ROTEIRO` | `InterviewBlock`, `InterviewExtraction`, `InterviewQuestion` |
| `core/entrevista-lider-roteiro.ts` | Roteiro estruturado da Entrevista do Líder — CORE. | `INTERVIEW_LIDER_PREFLIGHT`, `INTERVIEW_LIDER_OPENING`, `INTERVIEW_LIDER_CLOSING`, `INTERVIEW_LIDER_OUTCOMES`, `LEADER_MATURITY_CRITERIA`, `LEADER_MATURITY_SCALE` _+1_ | `InterviewBlock`, `InterviewLiderExtraction`, `InterviewQuestion`, `InterviewScript` |
| `core/fase-quests.ts` | Quests por fase da jornada CORE — as "etapas pequenas" que o cliente precisa concluir pra desbloquear a próxima fase. | `FASE_QUESTS` | `FaseQuestDef`, `QuestCriterion` |
| `core/mock-data.ts` | — | `coreSections` | — |
| `core/onboarding-documents.ts` | "Documentos Frios" (cold-data documents) the cliente uploads during Onboarding so the consultor walks into the entrevista with data on the table. | `ONBOARDING_SECTIONS`, `ONBOARDING_DOCUMENT_SLOTS`, `ALL_SLOT_IDS`, `ACTIVE_SLOTS`, `SLOT_LABEL` | `OnboardingDocumentSlot`, `OnboardingDocumentSlotId`, `OnboardingSection`, `OnboardingSectionId` |
| `core/priorizacao-mock.ts` | Demo fallback for the Priorização screen. | `PRIORIZACAO_MOCK` | — |
| `core/roteiro-dono.ts` | Roteiro de bolso da Entrevista do Dono — CORE (somente leitura). | `ABERTURA_DONO`, `ROTEIRO_DONO`, `ENCERRAMENTO_DONO`, `RESULTADO_ESPERADO` | `DonoBlock`, `DonoMaturity`, `DonoQuestion` |
| `core/termo-alinhamento.ts` | Source text for the CORE Termo de Alinhamento. | `TERMO_ALINHAMENTO_CLAUSES` | `TermClause` |
| `core/types.ts` | — | — | `NodeStatus`, `PathNode`, `PathSection` |
| `diagnostico-marketing.ts` | — | `diagnosticoMarketingCompleto` | — |
| `diagnostico-processos.ts` | — | `diagnosticoProcessosCompleto` | — |
| `diagnostico-vendas.ts` | — | `diagnosticoVendasCompleto` | — |
| `diagnosticos.ts` | Estrutura dos diagnósticos reais - Vanguard | `diagnosticoCompliance`, `diagnosticoPessoas`, `diagnosticoFinanceiro`, `diagnosticoVendas`, `diagnosticoProcessos`, `diagnosticoMarketing` _+4_ | `BlocoPergunta`, `Diagnostico`, `MaterialSolicitado`, `OpcaoResposta` _+2_ |
| `maestro/branding.ts` | — | `branding` | — |
| `maestro/essenciais-ia.ts` | — | `essenciaisIa` | — |
| `maestro/ia-pratica.ts` | — | `iaPratica` | — |
| `maestro/marketing.ts` | — | `marketing` | — |
| `maestro/program.ts` | — | `maestroProgram` | — |
| `maestro/prompt-library.ts` | Standalone prompt library — prompts curated for entrepreneurs, independent of the course content. | `LIBRARY_PROMPTS` | `LibraryAreaId`, `LibraryPrompt` |
| `maestro/reading-time.ts` | — | `estimateBlocoMinutes`, `countInteractiveBlocks` | — |
| `maestro/tools.ts` | — | `MAESTRO_TOOLS` | `ToolDef` |
| `maestro/types.ts` | — | — | `CategoryCard`, `ContentBlock`, `FeatureCard`, `FeatureCardAttribute` _+4_ |
| `maestro/unlock-utils.ts` | — | `toLinearPosition`, `getTotalModules`, `isModuleUnlocked`, `isToolUnlocked` | — |
| `maestro/vendas.ts` | — | `vendas` | — |
| `materiais-validacao.ts` | — | `materiaisPorPilar`, `getMateriaisPorPilar` | — |
| `mini-quiz-perguntas.ts` | Perguntas curadas para o Mini Quiz (Diagnóstico Rápido) 10 perguntas por pilar, selecionadas dos diagnósticos completos (1 por bloco temático) | `miniQuizPilares` | `MiniQuizPergunta`, `MiniQuizPilar` |
| `salus/activity-fields.ts` | Auto-generated from docs/salus/Focus_2026_Manual_Dia*.docx by temp/salus-block-docs/_build_schema.py. | `SALUS_ACTIVITY_FIELDS` | `SalusActivitySchema`, `SalusField`, `SalusFieldType`, `SalusSumValidator` _+1_ |
| `salus/essenciais-ia.ts` | Pulso: Essenciais de IA module — ported from Maestro. | `essenciaisIa` | — |
| `salus/field-validators.ts` | Pulso activity field-level validators. Each function returns an error message (string) when the value is invalid, or `null` when it's accepted. Mirrors the maestro/cadastro pattern (validateEmpresa,… | `runFieldValidator` | — |
| `salus/marketing-vendas.ts` | — | `marketingVendas` | — |
| `salus/program.ts` | Pulso (Focus 2026) program data — content sourced verbatim from docs/salus/Focus_2026_Manual_Dia1_.docx and Focus_2026_Manual_Dia3.docx. | `salusProgram` | — |
| `salus/types.ts` | Pulso content shape is identical to Maestro — re-export so the same editorial components (BlocoHero, BlocoNavCards, ContentRenderer, ReadingProgress) render Pulso pages without any duplication. | — | — |
| `salus/unlock-utils.ts` | — | `toLinearPosition`, `getTotalModules`, `isModuleUnlocked` | — |


### `src/types` — contratos compartilhados do front

**`src/types/academia-relatorio.ts`**

`ResultadoValidacao`:

| Campo | Tipo | Observação |
|---|---|---|
| `ok` | boolean |  |
| `relatorio?` | RelatorioAcademia | Preenchido quando `ok` — é o relatório já com os tipos garantidos. |
| `erro?` | string | Preenchido quando não. Nomeia o campo, para o erro ser acionável. |

**`src/types/brand-audit.ts`**

`BrandIndicator`:

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string |  |
| `label` | string |  |

`BrandCriterion`:

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string |  |
| `name` | string |  |
| `weight` | number |  |
| `indicators` | [BrandIndicator, BrandIndicator, BrandIndicator, BrandIndicator, BrandIndicator] |  |

`BrandDimension`:

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string |  |
| `name` | string |  |
| `criteria` | BrandCriterion[] |  |
| `explanations` | Record&lt;BrandClassification, string> |  |

`CriterionResult`:

| Campo | Tipo | Observação |
|---|---|---|
| `criterionId` | string |  |
| `rawSum` | number |  |
| `score` | number |  |
| `classification` | BrandClassification |  |

`DimensionResult`:

| Campo | Tipo | Observação |
|---|---|---|
| `dimensionId` | string |  |
| `dimensionName` | string |  |
| `score` | number |  |
| `classification` | BrandClassification |  |
| `criteriaResults` | CriterionResult[] |  |

`OverallResult`:

| Campo | Tipo | Observação |
|---|---|---|
| `score` | number |  |
| `classification` | BrandClassification |  |
| `dimensionResults` | DimensionResult[] |  |
| `totalIndicatorsAnswered` | number |  |
| `totalIndicators` | number |  |
| `isComplete` | boolean |  |

`AiRecommendation`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `description` | string |  |
| `priority` | "high" \| "medium" \| "low" |  |
| `impact` | string |  |

`AiDimensionAnalysis`:

| Campo | Tipo | Observação |
|---|---|---|
| `dimension_id` | string |  |
| `dimension_name` | string |  |
| `specialist_title` | string |  |
| `score` | number |  |
| `classification` | BrandClassification |  |
| `analysis` | string |  |
| `strengths` | string[] |  |
| `weaknesses` | string[] |  |
| `recommendations` | AiRecommendation[] |  |

`AiCrossDimensionInsight`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `dimensions_involved` | string[] |  |
| `description` | string |  |
| `risk_level` | "high" \| "medium" \| "low" |  |

`AiActionItem`:

| Campo | Tipo | Observação |
|---|---|---|
| `action` | string |  |
| `dimension` | string |  |
| `criterion` | string |  |
| `expected_impact` | string |  |
| `effort` | "low" \| "medium" \| "high" |  |
| `timeline` | string |  |

`AiQuickWin`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `indicator_ref` | string |  |
| `current_score` | number |  |
| `description` | string |  |

`AiUrgencySolution`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `description` | string |  |
| `reference_url?` | string |  |
| `tool_suggestion?` | string |  |

`AiUrgencyItem`:

| Campo | Tipo | Observação |
|---|---|---|
| `rank` | number |  |
| `dimension` | string |  |
| `criterion` | string |  |
| `score` | number |  |
| `urgency_level` | "critical" \| "high" \| "medium" |  |
| `justification` | string |  |
| `solution` | AiUrgencySolution |  |

`AiKeyTerm`:

| Campo | Tipo | Observação |
|---|---|---|
| `term` | string |  |
| `definition` | string |  |

`AiUrgencyRanking`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `description` | string |  |
| `items` | AiUrgencyItem[] |  |
| `strategic_insight` | string |  |
| `key_terms` | AiKeyTerm[] |  |

`AiTimelineDeliverable`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `description` | string |  |
| `reference_url?` | string |  |

`AiTimelinePhase`:

| Campo | Tipo | Observação |
|---|---|---|
| `phase` | number |  |
| `name` | string |  |
| `period` | string |  |
| `focus` | string |  |
| `deliverables` | AiTimelineDeliverable[] |  |

`AiImplementationTimeline`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `description` | string |  |
| `total_duration` | string |  |
| `phases` | AiTimelinePhase[] |  |
| `key_terms` | AiKeyTerm[] |  |

`AiStrategicDirective`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `description` | string |  |
| `expected_outcome` | string |  |

`AiStrategicConclusion`:

| Campo | Tipo | Observação |
|---|---|---|
| `title` | string |  |
| `description` | string |  |
| `directives` | AiStrategicDirective[] |  |
| `expected_result` | string |  |
| `final_recommendation` | string |  |
| `key_terms` | AiKeyTerm[] |  |

`AiLogoCriterionAnalysis`:

| Campo | Tipo | Observação |
|---|---|---|
| `criterion` | string |  |
| `finding` | string |  |
| `recommendation` | string |  |
| `rating` | "strong" \| "adequate" \| "weak" |  |

`AiLogoAnalysis`:

| Campo | Tipo | Observação |
|---|---|---|
| `overall_assessment` | string |  |
| `criteria` | AiLogoCriterionAnalysis[] |  |
| `positioning_coherence` | string |  |

`BrandAuditAiReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `executive_summary` | { |  |
| `dimensions` | AiDimensionAnalysis[] |  |
| `cross_dimension_insights` | AiCrossDimensionInsight[] |  |
| `action_plan` | { |  |
| `quick_wins` | AiQuickWin[] |  |
| `urgency_ranking?` | AiUrgencyRanking |  |
| `implementation_timeline?` | AiImplementationTimeline |  |
| `strategic_conclusion?` | AiStrategicConclusion |  |
| `logo_analysis?` | AiLogoAnalysis |  |

`BrandAuditAiInsights`:

| Campo | Tipo | Observação |
|---|---|---|
| `version` | number |  |
| `generated_at` | string |  |
| `model` | string |  |
| `report` | BrandAuditAiReport |  |

`BrandAuditSession`:

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string |  |
| `company_id` | string |  |
| `user_id` | string |  |
| `website_url` | string \| null |  |
| `logo_storage_path` | string \| null |  |
| `segment` | string \| null |  |
| `main_product` | string \| null |  |
| `answers` | IndicatorAnswers |  |
| `overall_score` | number \| null |  |
| `overall_classification` | BrandClassification \| null |  |
| `dimension_results` | DimensionResult[] \| null |  |
| `ai_insights` | BrandAuditAiInsights \| null |  |
| `ai_status` | AiStatus |  |
| `ai_error` | string \| null |  |
| `created_at` | string |  |
| `updated_at` | string |  |

**`src/types/core/ai-reports.ts`** — Base types shared by every AI-generated CORE report.

`ReportCapa`:

| Campo | Tipo | Observação |
|---|---|---|
| `empresa` | string |  |
| `data` | string; // dd/mm/yyyy |  |
| `consultor` | string \| null |  |
| `subtitulo` | string |  |

`AgentContext`:

| Campo | Tipo | Observação |
|---|---|---|
| `empresa` | string |  |
| `segmento` | string \| null |  |
| `ciclo_maturidade` | string |  |
| `fase_atual` | string |  |
| `consultor` | string \| null |  |
| `dono` | string \| null |  |

`DiagnosticoEstruturalReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `sumario` | { | Slide 2 — Sumário executivo: a jornada da empresa em 3 tempos. |
| `fluxo_sistema` | { | 3 destaques qualitativos da faixa inferior (ex.: "MOTOR COMERCIAL" / "Improvisado (8% Conv.)"). O 4º chip — SCORE CORE — é injetado pelo PDF a partir da matriz. Slide 3 — Visão estrutural: o fluxo do sistema. |
| `matriz_contradicoes` | Array&lt;{ | Os 4 pilares na ordem causal da cascata, cada um com sua etiqueta (ex.: gestao → "PONTO DE FALHA"). O box PERDA é fixo no fim. Parágrafo "Interdependência sistêmica e efeito cascata". Slide 4 — Análise de coerência: matriz de contradições (1 linha/pilar). |
| `forca_por_pilar` | Array&lt;{ | Slides 5-8 — Força de atuação, um slide por pilar. Score vem do VM. |
| `mapa_perdas` | { | Slide 9 — Mapa de perdas. Valores em R$/mês são ESTIMATIVAS da IA ancoradas nas evidências; o PDF calcula real e total por aritmética (real = potencial − Σ perdas), nunca pede o total pronto. |
| `arvore_causa_raiz` | { | Slide 10 — Árvore de causa raiz (análise textual). |
| `prioridade_foco` | { | Frase curta do banner amarelo (ex.: "AUSÊNCIA DE SISTEMA"). Slide 11 — Prioridade e foco do ciclo. O "por que este pilar entrou/ficou de fora" NÃO vive aqui: sai do artifact `matriz_justificativa` (o mesmo texto da tela de Score de Maturidade), e o quadrante sai do VM. Sobra o único conteúdo que não existe em nenhum dos dois: o que o ciclo deliberadamente NÃO fará. |
| `sistema_em_movimento` | { | Slide 12 — O sistema em movimento (cards da direita; o resto é fixo). |
| `okr` | { | Linhas do card amarelo "Sistema alinhado". Slides de OKR — um slide por objetivo. Quantidade de objetivos vem da regra de corte da matriz: 1 pilar no ciclo → 3 objetivos; 2 pilares → 2 objetivos por pilar (4 no total). Cada objetivo carrega seus KRs (3 a 5) e seus KPIs de acompanhamento (2 a 4). |
| `cronograma` | Array&lt;{ | Slide 14 — Cronograma de implementação (16 semanas). |
| `fecho` | { frase: string; destaque: string } | Slide 15 — Fecho. `destaque` é o trecho da frase pintado de amarelo; precisa ocorrer literalmente dentro de `frase`. |

`MapaDecisaoReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `contexto` | string; // por que estamos decidindo agora |  |
| `hipoteses_priorizadas` | Array&lt;{ |  |
| `decisao` | { |  |
| `ownership` | Array&lt;{ |  |
| `compromissos_das_partes` | { |  |

`BlueprintReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `pilar` | Pilar |  |
| `proposito_no_negocio` | string; // 1-2 parágrafos |  |
| `conexao_outros_pilares` | string; // 1-2 parágrafos |  |
| `estrutura_funcional` | { |  |
| `processos_criticos` | Array&lt;{ |  |
| `indicadores_gerenciais` | Array&lt;{ |  |
| `estado_atual` | string; // narrativa |  |
| `estado_alvo_fim_ciclo` | string; // narrativa |  |
| `gap_analysis` | Array&lt;{ dimensao: string; gap: string }> |  |
| `diretrizes_execucao` | string[] |  |
| `fluxo_estrutural?` | BlueprintFluxoEstrutural | Fluxo estrutural da área — o desenho que a tela de Arquitetura renderiza como camadas (Entrada → Execução e Controle → Saída e Feedback), cada uma com seus nós (R/A + critérios), a régua de etapas e o trio gargalo → intervenção → meta. Opcional: relatórios gerados antes deste campo existir caem no fallback por `processos_criticos`. |

`BlueprintFluxoNo`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string |  |
| `responsavel` | string | Quem executa (R). Nome de papel ou pessoa. |
| `aprovador` | string \| null | Quem aprova (A). `null` quando o nó não tem aprovação formal. |
| `itens` | string[] | 3-4 critérios/regras do nó, uma frase cada. |

`BlueprintFluxoCamada`:

| Campo | Tipo | Observação |
|---|---|---|
| `nome` | string | Ex.: "Entrada do sistema", "Execução e controle", "Saída e feedback". |
| `nos` | BlueprintFluxoNo[] |  |

`BlueprintFluxoEstrutural`:

| Campo | Tipo | Observação |
|---|---|---|
| `camadas` | BlueprintFluxoCamada[] |  |
| `etapas` | string[] | Fluxo resumido em etapas sequenciais (5-8 palavras curtas). |
| `gargalo_original` | { titulo: string; texto: string } |  |
| `intervencao_core` | { titulo: string; texto: string } |  |
| `meta_fim_ciclo` | { titulo: string; texto: string } |  |

`OKRReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `pilar` | Pilar |  |
| `contexto` | string; // por que esse OKR faz sentido agora |  |
| `objetivo` | { |  |
| `key_results` | Array&lt;{ |  |
| `dependencias` | string[]; // o que precisa estar em pé para atingir | Nome EXATO do KPI (ficha de KPIs do pilar) que mede este KR — é por ele que a tela de Arquitetura liga o KR à última medição e desenha o progresso. `null` quando o KR não tem KPI correspondente. |
| `sugestoes_checkpoint` | string[]; // quando e como revisar |  |

`Plano16SemanasReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `pilar` | Pilar |  |
| `visao_geral` | string |  |
| `fases` | Array&lt;{ |  |
| `riscos_principais` | Array&lt;{ fase: string; risco: string; mitigacao: string }> |  |
| `dicas_de_execucao` | string[] |  |

`RelatorioEvolucaoReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `mes_referencia` | string; // "Maio/2026" etc. |  |
| `periodo` | { inicio: string; fim: string }; // ISO dates |  |
| `resumo_executivo` | string |  |
| `progresso_por_pilar` | Array&lt;{ |  |
| `pontos_de_atencao` | string[] |  |
| `decisoes_do_periodo` | string[] |  |
| `agenda_proximas_semanas` | string[] |  |

`RelatorioFinalReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `sumario_executivo` | string |  |
| `jornada_do_ciclo` | string; // narrativa do que foi feito |  |
| `estado_inicial` | { |  |
| `estado_final` | { |  |
| `comparativo_por_pilar` | Array&lt;{ |  |
| `resultados_dos_kr` | Array&lt;{ |  |
| `aprendizados` | string[] |  |
| `recomendacoes_proximo_ciclo` | string[] |  |
| `conclusao` | string |  |
| `pendencias?` | string[] | Seções do Parecer Executivo (tela de Consolidação). Opcionais: relatórios antigos não as têm e a tela cai nos campos acima. O que ficou pendente — entrada para o próximo ciclo. |
| `leitura_do_consultor?` | string[] | Leitura qualitativa do consultor, em parágrafos. |
| `recomendacao_proximo_ciclo?` | { |  |
| `condicao_de_risco?` | string | Condição de risco — o que pode comprometer o próximo ciclo. |
| `posicionamento_final?` | string | Posicionamento do consultor ao encerrar o ciclo (citação curta). |

`PestelCompletoReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ReportCapa |  |
| `introducao` | string; // por que PESTEL agora, depois de 6 meses dentro do cliente |  |
| `dimensoes` | Array&lt;{ |  |
| `sintese_estrategica` | string | Metadados da dimensão (tela de Consolidação · aba PESTEL). Opcionais: relatórios antigos não os têm e a tela deriva o que dá dos campos acima. Manchete da dimensão (1 frase). Relevância para o negócio, 1 (baixa) a 5 (crítica). O fator crítico da dimensão, em 1 frase — vai na tabela-síntese. |
| `recomendacoes_pela_leitura_externa` | string[] |  |
| `fontes?` | string[] | Fontes citadas (ex.: "CNJ 2024", "Serasa jun/2025"). |

`AvaliacaoLiderancaContent`:

| Campo | Tipo | Observação |
|---|---|---|
| `participant_id` | string | Líder avaliado. |
| `participant_name` | string |  |
| `pilar` | Pilar \| null |  |
| `scores` | Record&lt;string, 1 \| 2 \| 3 \| 4 \| 5> | Map { affirmationId → score 1-5 }. |
| `observacoes_por_bloco` | Partial&lt;Record&lt;string, string>> | Notas qualitativas do consultor por bloco. |
| `computed` | { | Classificação calculada. |

**`src/types/devolutiva-docs.ts`** — Types for synthesized complementary documents (Relatório Executivo + Cronograma)

`RelatorioExecutivoData`:

| Campo | Tipo | Observação |
|---|---|---|
| `empresa` | string |  |
| `subtitulo` | string |  |
| `paragrafos` | string[] |  |
| `fechamento_paragrafos` | string[] |  |
| `frase_final` | string |  |

`FaseCronogramaDetalhada`:

| Campo | Tipo | Observação |
|---|---|---|
| `fase` | number |  |
| `nome` | string |  |
| `periodo` | string |  |
| `objetivo` | string |  |
| `execucoes` | string[] |  |
| `resultado_esperado` | string |  |

`CronogramaImplementacaoData`:

| Campo | Tipo | Observação |
|---|---|---|
| `empresa` | string |  |
| `fases` | FaseCronogramaDetalhada[] |  |
| `visao_final` | { |  |

`DocumentosSintetizados`:

| Campo | Tipo | Observação |
|---|---|---|
| `relatorio_executivo` | RelatorioExecutivoData |  |
| `cronograma_implementacao` | CronogramaImplementacaoData |  |

**`src/types/devolutiva.ts`** — ============================================= INSIGHT 360° ESTRATÉGICO v4 — 13-section structure =============================================

`CapaSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `empresa` | string |  |
| `subtitulo` | string; // e.g. "Insight 360° Estratégico — Diagnóstico de Maturidade Empresarial" |  |
| `marca` | string |  |
| `data` | string |  |

`PerfilEmpresaSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `descricao` | string |  |
| `proprietario` | string |  |
| `faturamento_medio` | string |  |
| `segmento` | string |  |
| `momento_estrategico` | string |  |
| `localizacao` | string |  |
| `classificacao_geral` | string; // e.g. "Fragilidade Relevante (2,87)" |  |
| `classificacao_nivel` | 'critico' \| 'fragilidade_relevante' \| 'em_desenvolvimento' \| 'estruturado' |  |
| `citacao` | string; // italic quote |  |

`ResumoExecutivoSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string |  |
| `descricao` | string |  |
| `pontos_chave` | string[]; // 3 numbered key findings |  |
| `nota_media_geral` | number |  |

`PriorizacaoLinha`:

| Campo | Tipo | Observação |
|---|---|---|
| `area` | string |  |
| `maturidade` | number |  |
| `status` | StatusMaturidade |  |
| `peso` | number |  |
| `gap` | number |  |
| `indice` | number |  |
| `ranking` | number |  |

`PriorizacaoSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string; // e.g. "Onde Investir Primeiro? A Matemática Responde" |  |
| `tabela` | PriorizacaoLinha[] |  |
| `foco_estrategico` | string |  |
| `foco_estrategico_indice` | number |  |

`RankingUrgenciaSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string; // e.g. "Ranking de Urgência de Intervenção" |  |
| `descricao` | string |  |
| `ranking` | Array&lt;{ area: string; indice: number }> |  |
| `insight_estrategico` | string |  |

`Visao360Section`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string |  |
| `diagnostico_geral` | string |  |
| `maior_gap` | { area: string; nota: number; descricao: string } |  |
| `media_geral` | number |  |
| `meta_minima` | number |  |
| `radar` | Array&lt;{ area: string; nota: number }> |  |

`GapLinha`:

| Campo | Tipo | Observação |
|---|---|---|
| `area` | string |  |
| `maturidade` | number |  |
| `gap` | number |  |
| `observacao` | string |  |

`AnaliseGapSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string |  |
| `tabela` | GapLinha[] |  |

`PontoCritico`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string |  |
| `descricao` | string |  |
| `risco` | number; // 0-10 |  |
| `nivel` | string; // "CRÍTICO" \| "ALTO" \| "MÉDIO" |  |

`PontosCriticosSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string |  |
| `pontos` | PontoCritico[] |  |

`ContradicaoInterna`:

| Campo | Tipo | Observação |
|---|---|---|
| `area` | string |  |
| `evidencia` | string |  |
| `interpretacao` | string |  |

`ContradicaoCruzada`:

| Campo | Tipo | Observação |
|---|---|---|
| `area_a` | string |  |
| `area_b` | string |  |
| `evidencia` | string |  |
| `risco` | string |  |

`PercepcaoInflada`:

| Campo | Tipo | Observação |
|---|---|---|
| `area` | string |  |
| `pontos_criticos` | string |  |
| `impacto` | string |  |

`ContradicoesSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string; // e.g. "Contradições que Travam o Crescimento" |  |
| `internas` | ContradicaoInterna[] |  |
| `cruzadas` | ContradicaoCruzada[] |  |
| `percepcao_inflada` | PercepcaoInflada[] |  |

`DiagnosticoCompletoLinha`:

| Campo | Tipo | Observação |
|---|---|---|
| `ponto_critico` | string |  |
| `risco_principal` | string |  |
| `causa_raiz` | string |  |
| `solucao_imediata` | string |  |

`DiagnosticoCompletoSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string; // e.g. "Diagnóstico Completo: Risco → Causa → Solução" |  |
| `tabela` | DiagnosticoCompletoLinha[] |  |
| `acao_imediata_30_dias` | string |  |

`KeyResult`:

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string |  |
| `descricao` | string |  |
| `meta` | string |  |
| `prazo` | string |  |

`KpiCard`:

| Campo | Tipo | Observação |
|---|---|---|
| `nome` | string |  |
| `meta` | string |  |

`ObjetivosAnuaisSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string; // creative page title e.g. "Blindar a Saúde Financeira" |  |
| `objetivo_anual` | string |  |
| `key_results` | KeyResult[] |  |
| `kpis` | KpiCard[] |  |

`FaseCronograma`:

| Campo | Tipo | Observação |
|---|---|---|
| `fase` | number |  |
| `nome` | string |  |
| `periodo` | string |  |
| `foco` | string |  |

`CronogramaSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string; // e.g. "Plano de Ação em 5 Ondas Sequenciais" |  |
| `fases` | FaseCronograma[] |  |

`ConclusaoSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `titulo` | string |  |
| `descricao` | string |  |
| `diretrizes` | Array&lt;{ titulo: string; descricao: string }>; // 3 items |  |
| `resultado_esperado` | string |  |

`Insight360Report`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | CapaSection |  |
| `perfil_empresa` | PerfilEmpresaSection |  |
| `resumo_executivo` | ResumoExecutivoSection |  |
| `priorizacao_matematica` | PriorizacaoSection |  |
| `ranking_urgencia` | RankingUrgenciaSection |  |
| `visao_360` | Visao360Section |  |
| `analise_gap` | AnaliseGapSection |  |
| `pontos_criticos` | PontosCriticosSection |  |
| `contradicoes` | ContradicoesSection |  |
| `diagnostico_completo` | DiagnosticoCompletoSection |  |
| `objetivos_anuais` | ObjetivosAnuaisSection |  |
| `cronograma` | CronogramaSection |  |
| `conclusao` | ConclusaoSection |  |

`AiInsightsReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `version` | number |  |
| `generated_at` | string |  |
| `model` | string |  |
| `report` | Insight360Report |  |

**`src/types/executive-report.ts`** — ============================================= RELATÓRIO EXECUTIVO — Narrative structure =============================================

`ExecCapaSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `empresa` | string |  |
| `data` | string |  |
| `subtitulo` | string |  |

`ExecutiveReportData`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | ExecCapaSection |  |
| `paragrafos` | string[]; // 10-16 continuous paragraphs |  |

`ExecutiveReport`:

| Campo | Tipo | Observação |
|---|---|---|
| `version` | number |  |
| `generated_at` | string |  |
| `model` | string |  |
| `report` | ExecutiveReportData |  |

**`src/types/implementation-timeline.ts`** — ============================================= CRONOGRAMA DE IMPLEMENTACAO — Phase structure =============================================

`TimelineCapaSection`:

| Campo | Tipo | Observação |
|---|---|---|
| `empresa` | string |  |
| `data?` | string; // deprecated — kept for backwards compat with existing reports |  |
| `subtitulo` | string |  |

`FaseImplementacao`:

| Campo | Tipo | Observação |
|---|---|---|
| `fase` | number |  |
| `nome` | string |  |
| `periodo` | string; // "Mes X-X" |  |
| `objetivo` | string |  |
| `execucoes` | string[]; // list of actions |  |
| `resultado_esperado` | string |  |

`VisaoFinalItem`:

| Campo | Tipo | Observação |
|---|---|---|
| `periodo` | string |  |
| `estrutura` | string |  |

`VisaoFinal`:

| Campo | Tipo | Observação |
|---|---|---|
| `itens` | VisaoFinalItem[] |  |
| `frase_final` | string |  |

`ImplementationTimelineData`:

| Campo | Tipo | Observação |
|---|---|---|
| `capa` | TimelineCapaSection |  |
| `fases` | FaseImplementacao[] |  |
| `visao_final` | VisaoFinal |  |

`ImplementationTimeline`:

| Campo | Tipo | Observação |
|---|---|---|
| `version` | number |  |
| `generated_at` | string |  |
| `model` | string |  |
| `report` | ImplementationTimelineData |  |

`EvidenceFileRef`:

| Campo | Tipo | Observação |
|---|---|---|
| `url` | string |  |
| `name` | string |  |

`KpiEvidence`:

| Campo | Tipo | Observação |
|---|---|---|
| `completed` | boolean |  |
| `description?` | string |  |
| `files?` | EvidenceFileRef[] | Lista de anexos (BRL-152 — múltiplos arquivos, até 10). |
| `file_url?` | string | Retrocompat: primeiro arquivo. Evidências antigas (1 arquivo) só têm estes campos. |
| `file_name?` | string |  |
| `completed_at?` | string |  |

`PlanningActionTool`:

| Campo | Tipo | Observação |
|---|---|---|
| `tipo` | "trilha_aula" \| "link" \| "documento" |  |
| `title` | string |  |
| `aula_id?` | string | tipo === "trilha_aula" — id da aula em vanguard.trilha_aulas (habilita tracking de progresso) |
| `panda_video_url?` | string | tipo === "trilha_aula" — snapshot da URL de embed do Panda para render sem refetch |
| `url?` | string | tipo === "link" — URL externa |
| `path?` | string | tipo === "documento" — caminho do arquivo no bucket diagnostic-materials |
| `file_type?` | string | tipo === "documento" — MIME type / tamanho (opcional, p/ exibição) |
| `file_size?` | number |  |
| `description?` | string | observação livre do consultor |

**`src/types/marketing-planning.ts`**


## 11. Páginas e componentes


### 11.1 Páginas (223)

| Arquivo | Componente | Rota | Para que serve | Hooks que usa | Functions que chama |
|---|---|---|---|---|---|
| `AgendarDevolutiva.tsx` | `AgendarDevolutiva` | `/vanguard/agendar-devolutiva` | — | `useAggregatedAvailability`, `useAuthContext`, `useUserDiagnosticSession` | `assign-consultant` |
| `AgendarReuniao.tsx` | `AgendarReuniao` | `/vanguard/agendar-reuniao/:krNumber` | — | `useAggregatedAvailability`, `useAssignedConsultant`, `useAuthContext`, `useOkrStartDate` | `assign-consultant` |
| `AuthConfirm.tsx` | `AuthConfirm` | `/auth/confirm` | — | — | — |
| `Avaliacao.tsx` | `Avaliacao` | `/vanguard/avaliacao` | — | `useClient` | — |
| `BrandAudit.tsx` | `BrandAudit` | `/vanguard/brand-audit` | — | `useAuthContext`, `useBrandAuditSession`, `useCreateDraftSession`, `useFinalizeSession`, `useGenerateBrandAuditAi` _+2_ | — |
| `Cadastro.tsx` | `Cadastro` | `/cadastro` | — | `useAuth`, `usePasswordCheck` | `register-company` |
| `Comunidade.tsx` | `Comunidade` | `/vanguard/comunidade` | — | `useClient` | — |
| `Configuracoes.tsx` | `Configuracoes` | — | — | `useAuthContext`, `usePasswordCheck` | `request-email-change` |
| `ConfirmarEmail.tsx` | `ConfirmarEmail` | `/conta/confirmar-email` | — | — | `confirm-email-change` |
| `Consultorias.tsx` | `Consultorias` | `/vanguard/consultorias` | — | `useAssignedConsultant`, `useAuthContext`, `useCronogramMeetings`, `usePendingKrNps` | — |
| `Conta.tsx` | `Conta` | `/conta` | — | `useAuthContext` | — |
| `Dashboard.tsx` | `Dashboard` | `/vanguard` | — | `useAuthContext`, `useAutoAdvanceMeeting`, `useBlockProgress`, `useCompanyDetails`, `useDevolutivaStatus` _+6_ | — |
| `Devolutiva.tsx` | `Devolutiva` | `/vanguard/devolutiva` | — | `useAuthContext`, `useDevolutivaStatus`, `useNpsSurvey`, `useReportStatuses`, `useUserDiagnosticSession` | — |
| `Diagnostico.tsx` | `Diagnostico` | `/vanguard/diagnostico` | — | `useBlockProgress`, `useOnboardingProgress`, `useUserDiagnosticSession` | — |
| `DiagnosticoIntegrado.tsx` | `DiagnosticoIntegrado` | — | — | `useAuthContext`, `useDiagnosticAnswers`, `useDiagnosticBlocks`, `useMaterialStatuses`, `useOnboardingProgress` _+1_ | — |
| `DiagnosticoMateriais.tsx` | `DiagnosticoMateriais` | `/vanguard/diagnostico/:pilar/materiais` | — | `useAuthContext`, `useMaterialStatuses`, `useUserDiagnosticSession` | — |
| `DiagnosticoMultiBloco.tsx` | `DiagnosticoMultiBloco` | `/vanguard/diagnostico/:pilar` | — | `useAuthContext`, `useDiagnosticAnswers`, `usePilarBlocks`, `useUserDiagnosticSession` | — |
| `DiagnosticoPilar.tsx` | `DiagnosticoPilar` | `/vanguard/diagnostico/:pilar/:bloco` | — | `useClient` | — |
| `DiagnosticoPilarIntegrado.tsx` | `DiagnosticoPilarIntegrado` | — | — | `useAuthContext`, `useBlock`, `useDiagnosticAnswers`, `useDiagnosticBlocks`, `useMaterialStatuses` _+1_ | — |
| `DiagnosticoRapido.tsx` | `DiagnosticoRapido` | `/mapa-aceleracao-de-receita` | — | `useMiniQuiz` | — |
| `Financeiro.tsx` | `Financeiro` | `/vanguard/financeiro` | — | `useClient` | — |
| `ForgotPassword.tsx` | `ForgotPassword` | `/forgot-password` | — | `useAuth` | — |
| `GoogleCallback.tsx` | `GoogleCallback` | `/google-callback` | — | — | — |
| `Index.tsx` | `Index` | `/home` | — | — | — |
| `Login.tsx` | `Login` | `/login` | — | `useAuth` | — |
| `MonitoriasSemanais.tsx` | `MonitoriasSemanais` | `/vanguard/monitorias` | — | `useAuthContext`, `useMonitoriaNps` | — |
| `NotFound.tsx` | `NotFound` | `/*` | — | — | — |
| `Onboarding.tsx` | `Onboarding` | `/vanguard/onboarding` | — | `useAuthContext`, `useOnboardingProgress` | — |
| `OnboardingAgendar.tsx` | `OnboardingAgendar` | `/vanguard/onboarding/agendar` | — | `useClient` | — |
| `PerfilEmpresa.tsx` | `PerfilEmpresa` | `/perfil-empresa` | — | `useAuthContext` | — |
| `PipelineKanban.tsx` | `PipelineKanban` | `/vanguard/pipeline`, `/vanguard/pipeline` | — | `useAuthContext`, `useConsultorData` | — |
| `Planejamento.tsx` | `Planejamento` | `/vanguard/planejamento` | — | `useAutoAdvanceMeeting`, `useKrEvidenceFeedback`, `useKrEvidenceReview`, `useKrMeetingRedirect`, `useOkrStartDate` _+2_ | — |
| `PlanejamentoMarketing.tsx` | `PlanejamentoMarketing` | `/vanguard/planejamento-marketing` | — | `usePlanejamentoMarketing` | — |
| `PrivacyPolicy.tsx` | `PrivacyPolicy` | `/privacy` | — | — | — |
| `ResetPassword.tsx` | `ResetPassword` | `/reset-password` | — | `usePasswordCheck` | — |
| `SelectCompany.tsx` | `SelectCompany` | `/selecionar-empresa` | — | `useActiveCompany`, `useAuthContext`, `useImpersonation`, `useProductVisibility`, `useProductsByCompany` | — |
| `SelectProduct.tsx` | `SelectProduct` | `/produtos` | — | `useActiveCompany`, `useAuthContext`, `useCompanyProducts`, `useImpersonation`, `useMaestroRole` _+2_ | — |
| `TermsOfService.tsx` | `TermsOfService` | `/terms` | — | — | — |
| `Trilhas.tsx` | `Trilhas` | `/vanguard/trilhas` | — | `useCompletedAulas`, `useTrilhaModulos` | — |
| `TuringTest.tsx` | `TuringTest` | `/vanguard/turing/:eventId` | — | `useAuthContext`, `useTuringParticipant` | — |
| `academia/AcademiaBoasVindas.tsx` | `AcademiaBoasVindas` | `/academia/boas-vindas` | — | `useBoasVindasConfirmados`, `useBoasVindasPassos`, `useConfirmarPasso`, `useDesconfirmarPasso`, `useMinhaMatricula` _+2_ | — |
| `academia/AcademiaDiagnostico.tsx` | `AcademiaDiagnostico` | — | — | `useAtualizarPosicao`, `useConcluirDiagnostico`, `useDiagnosticoBlocos`, `useDiagnosticoNavegacao`, `useDiagnosticoRespostas` _+9_ | — |
| `academia/AcademiaInicio.tsx` | `AcademiaInicio` | — | — | `useAcademiaCompletedAulas`, `useAcademiaDisciplinas`, `useAcademiaVideoProgress`, `useAuthContext`, `useAvaliacoes` _+9_ | — |
| `academia/AcademiaReunioes.tsx` | `AcademiaReunioes` | — | — | `useMarcarDevolutiva`, `useMinhaAreaDaDor`, `useMinhaDevolutiva`, `useMinhasAtas`, `useReducedMotion` _+2_ | — |
| `academia/AcademiaSuporte.tsx` | `AcademiaSuporte` | — | — | `useMeuCs`, `useMinhaMatriculaId` | — |
| `academia/AcademiaTrilha.tsx` | `AcademiaTrilha` | — | — | `useAcademiaCompletedAulas`, `useAcademiaDisciplinas`, `useAcademiaVideoProgress`, `useAuthContext`, `useAvaliacoes` _+7_ | — |
| `academia/admin/AcademiaAdminAgenda.tsx` | `AcademiaAdminAgenda` | `/academia/admin/agenda` | — | `useAgendaAcademia`, `useAuthContext`, `useBloqueiosAcademia`, `useRemoverBloqueioAcademia` | — |
| `academia/admin/AcademiaAdminAlunos.tsx` | `AcademiaAdminAlunos` | `/academia/admin/alunos` | — | `useAlunos`, `useAuthContext`, `useDiagnosticoBlocos`, `useDiagnosticoDoAluno`, `useTentativasDoAluno` _+1_ | — |
| `academia/admin/AcademiaAdminAtas.tsx` | `AcademiaAdminAtas` | `/academia/admin/atas` | — | `useAprovarAta`, `useAtasParaRevisar`, `useAuthContext`, `useGerarAta`, `useSalvarAta` | — |
| `academia/admin/AcademiaAdminConteudo.tsx` | `AcademiaAdminConteudo` | `/academia/admin/conteudo` | — | `useAcademiaConteudo`, `useAcademiaDisciplinasAdmin`, `useAuthContext`, `useAvaliacoes`, `useDeleteAula` _+8_ | — |
| `academia/admin/AcademiaAdminConversas.tsx` | `AcademiaAdminConversas` | `/academia/admin/conversas` | — | `useAuthContext`, `useConversasDoStaff`, `useMensagensRealtime` | — |
| `academia/admin/AcademiaAdminCorrecao.tsx` | `AcademiaAdminCorrecao` | `/academia/admin/correcao` | — | `useAuthContext`, `useCorrigirResposta`, `useFilaCorrecao`, `useRespostasDaTentativa` | — |
| `academia/admin/AcademiaAdminJornada.tsx` | `AcademiaAdminJornada` | `/academia/admin/jornada` | — | `useAuthContext` | — |
| `academia/admin/AcademiaAdminRelatorios.tsx` | `AcademiaAdminRelatorios` | `/academia/admin/relatorios` | — | `useAprovarRelatorio`, `useAuthContext`, `useGerarRelatorio`, `useReabrirRelatorio`, `useRelatoriosParaRevisar` _+1_ | — |
| `admin/AdminCadastros.tsx` | `AdminCadastros` | — | — | — | `create-calendar-event` |
| `admin/AdminCarteiras.tsx` | `AdminCarteiras` | `/vanguard/carteiras` | — | — | `create-calendar-event`, `delete-calendar-event` |
| `admin/AdminDashboard.tsx` | `AdminDashboard` | `/vanguard` | — | `useAdminKpis`, `useAdminPendingAlerts` | — |
| `admin/AdminDiagnosticos.tsx` | `AdminDiagnosticos` | `/vanguard/diagnosticos` | — | — | — |
| `admin/AdminEmpresaDetalhe.tsx` | `AdminEmpresaDetalhe` | `/vanguard/empresas/:id` | — | `useAuth`, `useAuthContext`, `useCompanyDetails` | — |
| `admin/AdminEmpresas.tsx` | `AdminEmpresas` | `/vanguard/empresas` | — | — | `create-user` |
| `admin/AdminKanban.tsx` | `AdminKanban` | — | — | — | — |
| `admin/AdminMapaAceleracao.tsx` | `AdminMapaAceleracao` | `/vanguard/mapa-aceleracao` | — | `useMapaAceleracaoDetalhe`, `useMapaAceleracaoLeads` | — |
| `admin/AdminMatchDashboard.tsx` | `AdminMatchDashboard` | `/match/admin` | — | `useAdminMatchesList`, `useAuthContext`, `useMatchAdminStats`, `useMatchMembers`, `useMatchProfiles` _+2_ | — |
| `admin/AdminMatchMembers.tsx` | `AdminMatchMembers` | `/match/admin/membros` | — | `useAuthContext`, `useBulkMatchAccess`, `useMatchMembers`, `useMatchProfiles`, `useMemberContact` _+2_ | — |
| `admin/AdminMatchNotifications.tsx` | `AdminMatchNotifications` | `/match/admin/notificacoes` | — | `useAuthContext`, `useNotificationTemplates`, `useUpdateNotificationTemplate` | — |
| `admin/AdminMatchProfiles.tsx` | `AdminMatchProfiles` | `/match/admin/perfis` | — | `useAuthContext`, `useCompaniesWithoutMatchProfile`, `useMatchProfiles`, `useStaffUpsertMatchProfile` | — |
| `admin/AdminMatchSettings.tsx` | `AdminMatchSettings` | — | — | `useAddMatchTeamMember`, `useAuthContext`, `useMatchBranding`, `useMatchTeam`, `useMyMatchLevel` _+5_ | — |
| `admin/AdminNps.tsx` | `AdminNps` | `/vanguard/nps`, `/vanguard/nps` | — | — | — |
| `admin/AdminRespostas.tsx` | `—` | — | — | — | — |
| `admin/AdminTrilhas.tsx` | `AdminTrilhas` | `/vanguard/trilhas` | — | `useModulosWithFolders`, `useTrilhaModulos` | — |
| `admin/AdminTuringEvents.tsx` | `AdminTuringEvents` | `/vanguard/turing` | — | `useAssignParticipants`, `useClientList`, `useCreateTuringEvent`, `useEventLifecycle`, `useLuckyParticipant` _+3_ | — |
| `admin/AdminUsuarios.tsx` | `AdminUsuarios` | — | — | — | `create-user`, `delete-user` |
| `admin/match-settings/HomeContentTab.tsx` | `HomeContentTab` | — | — | `useAllBanners`, `useAllFeaturedCompanies`, `useDeleteBanner`, `useDeleteFeatured`, `useMatchProfiles` _+2_ | — |
| `atlas/AtlasBlockContent.tsx` | `AtlasBlockContent` | `/atlas/dia/:dayNum/bloco/:blockNum` | — | `useAtlasActivityTitles`, `useAtlasProgram`, `useAtlasProgramState`, `useAtlasRole` | — |
| `atlas/AtlasDashboard.tsx` | `AtlasDashboard` | `/atlas` | — | `useAtlasProgram`, `useAtlasProgramState`, `useAtlasRole` | — |
| `atlas/AtlasEnrollment.tsx` | `AtlasEnrollment` | `/atlas/acesso/:eventSlug` | — | `useAuthContext`, `usePasswordCheck` | `atlas-claim-event`, `atlas-enroll`, `maestro-validate-link` _+2_ |
| `atlas/AtlasLogin.tsx` | `AtlasLogin` | `/atlas/login` | — | `useAuth` | — |
| `atlas/EditarDadosPage.tsx` | `AtlasEditarDadosPage` | — | — | `useAtlasProfile`, `useAuthContext`, `useMustCompleteAtlasSetup` | `atlas-save-profile`, `maestro-validate-link`, `maestro-validate-main-product` _+1_ |
| `atlas/admin/EventDetailPage.tsx` | `EventDetailPage` | — | — | `useAtlasRole` | — |
| `atlas/admin/EventUsuariosPage.tsx` | `EventUsuariosPage` | — | — | `useAtlasRole` | — |
| `atlas/admin/EventsAdminPage.tsx` | `EventsAdminPage` | — | — | `useAtlasRole` | — |
| `checkout/CheckoutPage.tsx` | `CheckoutPage` | `/checkout/:offerSlug` | Checkout público. É a página que as LPs externas linkam: https://app.brllabs.../checkout/&lt;slug-da-oferta> | `useCheckoutOffer`, `useCountdown`, `useCreateOrder`, `useOrderStatus`, `useQuote` | — |
| `consultor/CarteiraClientePanel.tsx` | `CarteiraClientePanel` | — | — | `useGenerateDevolutiva`, `useGenerateExecutiveReport`, `useGenerateImplementationTimeline`, `useReportStatuses` | — |
| `consultor/ConsultorAgenda.tsx` | `ConsultorAgenda` | `/vanguard/agenda`, `/vanguard/agenda` | — | `useAuthContext`, `useConsultantBlocksRange`, `useConsultantHolidayOverridesRange`, `useConsultantTeamEventsInMonth`, `useConsultorData` _+4_ | — |
| `consultor/ConsultorCadastros.tsx` | `ConsultorCadastros` | — | — | — | — |
| `consultor/ConsultorCarteira.tsx` | `ConsultorCarteira` | `/vanguard/carteira` | — | `useAuthContext`, `useConsultorData` | — |
| `consultor/ConsultorCarteiras.tsx` | `ConsultorCarteiras` | — | — | `useAuthContext` | — |
| `consultor/ConsultorDashboard.tsx` | `ConsultorDashboard` | `/vanguard` | — | `useAuthContext`, `useConsultantNps`, `useConsultorData` | — |
| `consultor/ConsultorEmpresaDetalhe.tsx` | `ConsultorEmpresaDetalhe` | `/vanguard/empresa/:id` | — | `useAuthContext`, `useCompanyDetails`, `useStaffChatMessages` | — |
| `consultor/ConsultorEmpresas.tsx` | `ConsultorEmpresas` | `/vanguard/empresas` | — | `useAuthContext`, `useConsultorData`, `useKrPendingValidations` | — |
| `consultor/ConsultorInbox.tsx` | `ConsultorInbox` | `/vanguard/inbox` | — | `useAuthContext`, `useClaimCompanyAsCs`, `useInboxConversations`, `useIsMobile`, `useUnassignedClientsCount` | — |
| `consultor/ConsultorKanban.tsx` | `ConsultorKanban` | — | — | `useAuthContext`, `useConsultorData` | — |
| `consultor/ConsultorMatch.tsx` | `ConsultorMatch` | — | — | — | — |
| `consultor/ConsultorMetricas.tsx` | `ConsultorMetricas` | `/vanguard/metricas` | — | `useConsultorData` | — |
| `consultor/ConsultorMonitorias.tsx` | `ConsultorMonitorias` | `/vanguard/monitorias` | — | `useAuthContext` | — |
| `consultor/ConsultorNotificacoes.tsx` | `ConsultorNotificacoes` | `/vanguard/notificacoes` | BRL-349 — feed de notificações do CS (Vanguard). | `useAuthContext`, `useCsNotifications` | — |
| `consultor/ConsultorReagendar.tsx` | `ConsultorReagendar` | `/vanguard/reagendar/:sessionId`, `/vanguard/reagendar/:sessionId` | — | `useAggregatedAvailability` | `assign-consultant` |
| `consultor/ConsultorRespostas.tsx` | `ConsultorRespostas` | `/vanguard/respostas` | — | `useResetDiagnostic` | — |
| `consultor/ConsultorTarefas.tsx` | `ConsultorTarefas` | `/vanguard/tarefas` | — | `useConsultorData` | — |
| `consultor/ConsultorTrilhas.tsx` | `ConsultorTrilhas` | `/vanguard/trilhas` | — | `useTrilhaModulos` | — |
| `consultor/CsCronograma.tsx` | `CsCronograma` | `/vanguard/cronograma` | — | `useAuthContext`, `useConsultantOptions`, `useCreateCronogramaEvent`, `useDeleteCronogramaEvent`, `useLeaveCronogramaEvent` _+4_ | — |
| `consultor/TuringConsole.tsx` | `TuringConsole` | `/vanguard/turing/:eventId` | — | `useTuringEventWithPersonas`, `useTuringParticipant`, `useTuringQueue` | — |
| `core/CoreAgenda.tsx` | `CoreAgenda` | `/core/agenda` | — | `useAuthContext`, `useCSOptions`, `useConnectGoogleCalendar`, `useConsultantHolidayOverridesRange`, `useConsultantOptions` _+8_ | — |
| `core/CoreCarteira.tsx` | `CoreCarteira` | `/core/carteira` | — | `useAuthContext`, `useConsultantSpecialties`, `useCoreCarteira` | — |
| `core/CoreDashboard.tsx` | `CoreDashboard` | `/core` | — | `useAuthContext`, `useCoreRole` | — |
| `core/CoreEmpresaDetalhe.tsx` | `CoreEmpresaDetalhe` | `/core/empresas/:companyId` | — | `useActiveCycle`, `useAuthContext`, `useCoreEmpresa`, `useCoreJourneyProgress`, `useOutlet` | — |
| `core/CoreEmpresas.tsx` | `CoreEmpresas` | `/core/empresas` | — | `useAuthContext`, `useConsultantSpecialties`, `useCoreEmpresas` | — |
| `core/CoreEquipe.tsx` | `CoreEquipe` | `/core/equipe` | — | — | — |
| `core/CoreInbox.tsx` | `CoreInbox` | `/core/inbox` | Inbox CORE — versão da `ConsultorInbox` (Vanguard) scopada pro CORE. | `useCoreInboxConversations`, `useIsMobile` | — |
| `core/CoreLearningPath.tsx` | `CoreLearningPath` | `/produtos/core` | — | — | — |
| `core/CoreNotificacoes.tsx` | `CoreNotificacoes` | `/core/notificacoes` | BRL-349 — feed de notificações da equipe interna no CORE. | `useAuthContext`, `useCoreNotifications` | — |
| `core/CorePerguntasLideres.tsx` | `CorePerguntasLideres` | `/core/roteiros` | — | `useAuthContext` | — |
| `core/CorePipeline.tsx` | `CorePipeline` | `/core/pipeline` | — | `useAuthContext`, `useConsultantSpecialties`, `useCoreCarteira` | — |
| `core/CoreReagendar.tsx` | `CoreReagendar` | `/core/agenda/reagendar/:meetingId` | — | `useAuthContext`, `useCsAvailability`, `useRescheduleCoreMeeting` | — |
| `core/CoreResetPassword.tsx` | `CoreResetPassword` | `/core/reset-password` | — | `usePasswordCheck` | — |
| `core/PublicBookInterviewPage.tsx` | `PublicBookInterviewPage` | — | — | — | `core-book-leader-interview`, `core-get-booking` |
| `core/engagements/EngagementDetail.tsx` | `EngagementDetail` | — | — | `useActiveCycle`, `useArtifactByType`, `useArtifacts`, `useAuthContext`, `useCoreJourneyProgress` _+4_ | — |
| `core/engagements/EngagementsList.tsx` | `EngagementsList` | — | — | `useActiveCycle`, `useActiveCyclesByEngagement`, `useCoreRole`, `useEngagements`, `usePhaseQuests` | — |
| `core/engagements/MapaCorePage.tsx` | `MapaCorePage` | — | — | `useActiveCycle`, `useArtifactByType`, `useArtifacts`, `usePlanProgress` | — |
| `core/engagements/fase1/AgendarEntrevistaDonoPage.tsx` | `AgendarEntrevistaDonoPage` | — | — | `useBookDonoInterview`, `useCSAvailability`, `useEngagement` | — |
| `core/engagements/fase1/DiagnosticoInicialPage.tsx` | `DiagnosticoInicialPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useCoreMeetings`, `useEngagement` | — |
| `core/engagements/fase1/DiagnosticoPage.tsx` | `DiagnosticoPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useAuthContext`, `useCoreRole`, `useEngagement` _+2_ | — |
| `core/engagements/fase1/DocumentosFriosPage.tsx` | `DocumentosFriosPage` | — | — | `useActiveCycle`, `useApproveDocument`, `useAuthContext`, `useConcludeDocValidation`, `useConsultantSpecialties` _+12_ | — |
| `core/engagements/fase1/EntrevistaRoteiroPage.tsx` | `EntrevistaRoteiroPage` | — | — | `useCoreRole` | — |
| `core/engagements/fase1/ImersaoPage.tsx` | `ImersaoPage` | — | — | `useActiveCycle`, `useAddLeaderContact`, `useAreaFilter`, `useArtifactByType`, `useCancelCoreMeeting` _+16_ | — |
| `core/engagements/fase1/LideresPage.tsx` | `LideresPage` | — | — | `useCoreRole`, `useEngagement`, `useInviteLeader`, `useParticipants`, `useRemoveLeader` | — |
| `core/engagements/fase1/MatrizesPage.tsx` | `MatrizesPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useCoreRole`, `useSignArtifact`, `useUpsertArtifact` | — |
| `core/engagements/fase1/MeuPilarPage.tsx` | `MeuPilarPage` | — | — | `useActiveCycle`, `useAuthContext`, `useCoreMeetings`, `useCoreRole` | — |
| `core/engagements/fase1/TermoAlinhamentoPage.tsx` | `TermoAlinhamentoPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useAuthContext`, `useCoreRole`, `useEngagement` _+2_ | — |
| `core/engagements/fase1/imersaoModel.ts` | `getLeaderStage` | — | Modelo puro (sem React/JSX) da Imersão — extraído de `ImersaoPage.tsx` para ser reaproveitado tanto pela página do cliente quanto pelo painel do consultor (`ImersaoPanel`). | — | — |
| `core/engagements/fase2/AgendarDevolutivaPage.tsx` | `AgendarDevolutivaPage` | — | — | `useAuthContext`, `useBookDevolutiva`, `useDevolutivaAvailability`, `useDevolutivaGate`, `useEngagement` | — |
| `core/engagements/fase2/DiagnosticoEstruturalPage.tsx` | `DiagnosticoEstruturalPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useCoreRole`, `useDiagnosticoDocumento`, `useEngagement` _+3_ | — |
| `core/engagements/fase2/ScoreMaturidadePage.tsx` | `ScoreMaturidadePage` | — | — | `useActiveCycle`, `useArtifactByType`, `useCoreRole`, `useDiagnosticoDocumento`, `useEngagement` _+3_ | — |
| `core/engagements/fase3/ArvoreProblemaPage.tsx` | `ArvoreProblemaPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useAuthContext`, `useSignArtifact`, `useUpsertArtifact` | — |
| `core/engagements/fase3/PriorizacaoPage.tsx` | `PriorizacaoPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useAuthContext`, `useDonoAssumePilar`, `useEngagement` _+9_ | — |
| `core/engagements/fase4/ArquiteturaPage.tsx` | `ArquiteturaPage` | — | — | `useActiveCycle`, `useArquiteturaView`, `useArtifactByType`, `useArtifacts`, `useAuthContext` _+7_ | — |
| `core/engagements/fase5/AtaQuinzenalPage.tsx` | `AtaQuinzenalPage` | — | — | `useActiveCycle`, `useCoreRole` | — |
| `core/engagements/fase5/ChecklistsPage.tsx` | `ChecklistsPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useAuthContext`, `useCoreRole`, `usePlanProgress` _+2_ | — |
| `core/engagements/fase5/ConvidarLiderDefinitivoPage.tsx` | `ConvidarLiderDefinitivoPage` | — | — | `useActiveCycle`, `useAuthContext`, `useBlockLeader`, `useClassifyLeaderPilar`, `useCoreMeetings` _+8_ | — |
| `core/engagements/fase5/ExecucaoGuiadaPage.tsx` | `ExecucaoGuiadaPage` | — | — | `useActiveCycle`, `useArtifacts`, `useAuthContext`, `useCoreMeetings`, `useCoreRole` _+3_ | — |
| `core/engagements/fase5/GuiaImplementacaoPage.tsx` | `GuiaImplementacaoPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useAuthContext`, `useCoreRole`, `usePlanProgress` _+1_ | — |
| `core/engagements/fase5/KanbanPage.tsx` | `KanbanPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useAuthContext`, `useCoreRole`, `useEvidenceRejections` _+7_ | — |
| `core/engagements/fase6/ControlePage.tsx` | `ControlePage` | — | — | `useActiveCycle`, `useAddKpiMeasurement`, `useArtifactByType`, `useArtifacts`, `useAuthContext` _+3_ | — |
| `core/engagements/fase6/RegistroReunioesPage.tsx` | `RegistroReunioesPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useArtifacts`, `useCoreRole`, `useToolsContext` _+1_ | — |
| `core/engagements/fase6/RelatorioEvolucaoPage.tsx` | `RelatorioEvolucaoPage` | — | — | `useActiveCycle`, `useArtifacts`, `useKpiMeasurements`, `usePlanProgress` | — |
| `core/engagements/fase7/AvaliacaoLiderancaPage.tsx` | `AvaliacaoLiderancaPage` | — | — | `useActiveCycle`, `useArtifacts`, `useCoreRole`, `useEngagement`, `useParticipants` _+2_ | — |
| `core/engagements/fase7/ComparativoFinalPage.tsx` | `ComparativoFinalPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useArtifacts`, `useKpiMeasurements` | — |
| `core/engagements/fase7/ConsolidacaoPage.tsx` | `ConsolidacaoPage` | — | — | `useAuthContext`, `useConsolidacaoView`, `useNps`, `useSubmitNps` | — |
| `core/engagements/fase7/DirecionamentoPage.tsx` | `DirecionamentoPage` | — | — | `useActiveCycle`, `useArtifactByType`, `useCoreRole`, `useToolsContext`, `useUpsertArtifact` | — |
| `core/engagements/fase7/ScoreFinalPage.tsx` | `ScoreFinalPage` | — | — | `useActiveCycle`, `useArtifactByType` | — |
| `core/engagements/perfil/PerfilAreaPage.tsx` | `PerfilAreaPage` | — | — | `useCoreJourneyProgress`, `useCoreRole`, `usePerfilIdeal`, `usePerfilViews` | — |
| `core/engagements/perfil/PerfilIndexPage.tsx` | `PerfilIndexPage` | — | — | `useCoreJourneyProgress`, `useCoreRole`, `usePerfilIdeal`, `usePerfilViews` | — |
| `evento/AgendaAdmin.tsx` | `AgendaAdmin` | `/evento/agenda` | — | — | — |
| `evento/AgendarConsulta.tsx` | `AgendarConsulta` | `/evento/agendar` | — | — | — |
| `eventos/EventosPage.tsx` | `EventosPage` | `/eventos` | Aba Eventos — onde os checkouts nascem. | `useAuthContext`, `useCheckoutBuyers`, `useCheckoutOffersAdmin`, `useDeleteCoupon`, `useOfferCoupons` _+6_ | — |
| `hub/HubPage.tsx` | `HubPage` | `/hub` | — | `useAuthContext` | — |
| `hub/components/ChangeBadge.tsx` | `ChangeBadge` | — | — | — | — |
| `hub/components/ClientGrowthChart.tsx` | `ClientGrowthChart` | — | — | — | — |
| `hub/components/DashboardWidget.tsx` | `DashboardWidget` | — | — | — | — |
| `hub/components/KpiCard.tsx` | `KpiCard` | — | — | — | — |
| `hub/components/SemCsWidgets.tsx` | `CoreSemCsWidget` | — | — | — | — |
| `hub/components/Sparkline.tsx` | `Sparkline` | — | — | — | — |
| `hub/hooks/useHubDashboard.ts` | `useHubDashboard` | — | — | `useHubDashboard` | — |
| `hub/hubNav.tsx` | `getHubTabs` | — | — | — | — |
| `hub/tabs/AtividadesTab.tsx` | `AtividadesTab` | — | — | `useAtividadesClients`, `useAuthContext` | — |
| `hub/tabs/CadastrosTab.tsx` | `CadastrosTab` | — | — | — | — |
| `hub/tabs/CockpitTab.tsx` | `CockpitTab` | — | — | `useAuthContext`, `useConsultorData`, `useCorePortfolio`, `useKrPendingValidations` | — |
| `hub/tabs/ConfiguracoesTab.tsx` | `ConfiguracoesTab` | — | — | `useAuthContext` | — |
| `hub/tabs/OnboardingRespostasTab.tsx` | `OnboardingRespostasTab` | — | Aba "Onboarding" do Hub (/hub#onboarding) — admin e CS. | `useAuthContext` | — |
| `hub/tabs/UsuariosTab.tsx` | `UsuariosTab` | — | — | `useAuthContext` | `delete-company` |
| `hub/tabs/VisaoGeralTab.tsx` | `VisaoGeralTab` | — | — | `useAuthContext` | — |
| `hub/tabs/atividades/AtlasViewer.tsx` | `AtlasViewer` | — | — | — | — |
| `hub/tabs/atividades/EventProductViewer.tsx` | `EventProductViewer` | — | — | — | — |
| `hub/tabs/atividades/MaestroViewer.tsx` | `MaestroViewer` | — | — | — | — |
| `hub/tabs/atividades/PulsoViewer.tsx` | `PulsoViewer` | — | — | — | — |
| `hub/tabs/atividades/TrilhasViewer.tsx` | `TrilhasViewer` | — | — | — | — |
| `hub/tabs/atividades/shared.tsx` | `useAtividadesClients` | — | — | `useAtividadesClients` | — |
| `hub/tabs/configuracoes/PerfilSettings.tsx` | `PerfilSettings` | — | — | `useAuthContext`, `useConnectGoogleCalendar`, `useConsultantSpecialties` | — |
| `hub/tabs/configuracoes/SistemaSettings.tsx` | `SistemaSettings` | — | — | `useProductVisibility`, `useToggleProductVisibility` | — |
| `hub/tabs/visao-geral/CoreSubTab.tsx` | `CoreSubTab` | — | — | `useAuthContext` | — |
| `hub/tabs/visao-geral/GeralSubTab.tsx` | `GeralSubTab` | — | — | `useAdminActivityTimeline`, `useAdminPendingAlerts`, `useAdminUpcomingSessions`, `useAuthContext`, `useHubDashboard` | — |
| `hub/tabs/visao-geral/MaestroSubTab.tsx` | `MaestroSubTab` | — | — | `useAdminSubscriptions`, `useAuthContext`, `useMaestroDocCounts`, `useMaestroKpiBaseline` | — |
| `hub/tabs/visao-geral/VanguardSubTab.tsx` | `VanguardSubTab` | — | — | `useAdminKpis`, `useAuthContext`, `useHubDashboard` | — |
| `maestro/BibliotecaPrompts.tsx` | `BibliotecaPrompts` | — | — | — | — |
| `maestro/BlockContent.tsx` | `BlockContent` | — | — | `useCompletedActivities`, `useMaestroProgram`, `useMaestroRole`, `useProgramState` | — |
| `maestro/Dashboard.tsx` | `MaestroDashboard` | `/maestro` | — | `useCompletedActivities`, `useMaestroProgram`, `useMaestroRole`, `useProgramState` | — |
| `maestro/DayOverview.tsx` | `DayOverview` | — | — | `useMaestroProgram`, `useMaestroRole`, `useProgramState` | — |
| `maestro/MaestroEnrollment.tsx` | `MaestroEnrollment` | `/maestro/acesso/:eventSlug` | — | `usePasswordCheck` | `maestro-enroll`, `maestro-validate-link`, `maestro-validate-main-product` _+1_ |
| `maestro/MaestroLogin.tsx` | `MaestroLogin` | `/maestro/login` | — | `useAuth` | — |
| `maestro/MeusNegociosPage.tsx` | `MeusNegociosPage` | — | — | `useActiveCompany`, `useCompanyProducts`, `useCreateProduct`, `useDeleteProduct`, `useMaestroActiveScope` _+5_ | — |
| `maestro/OnboardingPage.tsx` | `OnboardingPage` | — | — | `useAuthContext`, `useLiveFieldValidation` | — |
| `maestro/ScriptVendasPage.tsx` | `ScriptVendasPage` | — | — | `useActivitySubmission`, `useAuthContext`, `useHasProduto` | — |
| `maestro/VendedorIdealPage.tsx` | `VendedorIdealPage` | — | — | — | — |
| `maestro/admin/AssinaturasAdminPage.tsx` | `AssinaturasAdminPage` | — | — | `useAdminSubscriptions`, `useAssignPlan`, `useCancelSubscription`, `useMaestroRole`, `usePlansCatalog` | — |
| `maestro/admin/CodeDisplayPage.tsx` | `CodeDisplayPage` | — | — | `useMaestroRole` | — |
| `maestro/admin/EventDetailPage.tsx` | `EventDetailPage` | — | — | `useMaestroRole`, `useProgramState` | — |
| `maestro/admin/EventUsuariosPage.tsx` | `EventUsuariosPage` | — | — | `useMaestroRole` | — |
| `maestro/admin/EventsAdminPage.tsx` | `EventsAdminPage` | — | — | `useMaestroRole` | — |
| `maestro/admin/TuringTestAdmin.tsx` | `TuringTestAdmin` | — | — | `useAuthContext`, `useMaestroRole`, `useTuringParticipant` | — |
| `maestro/admin/UsuariosAdminPage.tsx` | `UsuariosAdminPage` | — | — | `useMaestroRole` | `maestro-admin-grant` |
| `maestro/admin/VenueConfigPage.tsx` | `VenueConfigPage` | — | — | `useMaestroRole`, `useMap` | — |
| `maestro/google-reviews/GoogleReviewsAnalysis.tsx` | `GoogleReviewsAnalysis` | — | — | `useAnalysisById`, `useAnalysisHistory`, `useFetchReviews` | — |
| `maestro/instagram/InstagramAnalysis.tsx` | `InstagramAnalysis` | — | — | `useAnalysisById`, `useAnalysisHistory`, `useAttendeeProfile`, `useGenerateFeedback`, `useMaestroRole` _+2_ | — |
| `maestro/linkedin/LinkedInAnalysis.tsx` | `LinkedInAnalysis` | — | — | `useAttendeeProfile`, `useGenerateLinkedInFeedback`, `useLinkedInAnalysisById`, `useLinkedInAnalysisHistory`, `useMaestroRole` _+2_ | — |
| `maestro/tiktok/TikTokAnalysis.tsx` | `TikTokAnalysis` | — | — | `useAttendeeProfile`, `useGenerateTikTokFeedback`, `useMaestroRole`, `useRunTikTokAnalysis`, `useTikTokAnalysisById` _+1_ | — |
| `maestro/website/WebsiteAnalysis.tsx` | `WebsiteAnalysis` | — | — | `useAttendeeProfile`, `useGenerateWebsiteFeedback`, `useMaestroRole`, `useRunWebsiteAnalysis`, `useUpdateAttendeeProfile` _+2_ | — |
| `match/MatchExplore.tsx` | `MatchExplore` | `/match/empresas` | — | — | — |
| `match/MatchHome.tsx` | `MatchHome` | `/match` | — | `useActiveBanners`, `useAuthContext`, `useMarkMatchesRead`, `useMatchClientCompany`, `useMatchSectionsLock` _+5_ | — |
| `match/MatchIndicacoes.tsx` | `MatchIndicacoes` | `/match/indicacoes` | — | `useAuthContext`, `useCreateRecommendation`, `useMatchClientCompany`, `useMatchProfiles`, `useMyRecommendations` _+1_ | — |
| `match/MatchMatches.tsx` | `MatchMatches` | `/match/matches` | — | `useCancelMatch`, `useMarkMatchesRead`, `useMatchClientCompany`, `useMyInterests`, `useSendMatch` | — |
| `match/MatchMessages.tsx` | `MatchMessages` | `/match/mensagens` | — | `useAuthContext`, `useMarkDmRead`, `useMatchDmMessages`, `useMatchDmThreads`, `useOpenOrCreateDmThread` _+1_ | — |
| `match/MatchProfile.tsx` | `MatchProfile` | `/match/perfil` | — | `useAuthContext`, `useMyMatchProfile`, `useUpsertMyMatchProfile` | — |
| `match/MatchRecommendations.tsx` | `MatchRecommendations` | `/match/recomendacoes` | — | — | — |
| `onboarding/OnboardingFormPage.tsx` | `OnboardingFormPage` | — | Página pública do formulário de onboarding pós-contrato ClickSign (fase 4). | — | `onboarding-form-context`, `onboarding-form-submit` |
| `onboarding/onboarding-fields.ts` | `IRON_SECTIONS` | — | Definições de campos do formulário público de onboarding pós-contrato (fase 4 ClickSign), por produto — espelham os Typeforms originais (work-logs 2026-08-13 campos-type-form-usuarios.md). | — | — |
| `salus/EditarDadosPage.tsx` | `SalusEditarDadosPage` | — | — | `useAuthContext`, `useMustCompleteSalusSetup`, `useSalusProfile` | `maestro-validate-link`, `maestro-validate-main-product`, `maestro-validate-pain-points` _+1_ |
| `salus/SalusBlockContent.tsx` | `SalusBlockContent` | `/pulso/dia/:dayNum/bloco/:blockNum` | — | `useSalusActivityTitles`, `useSalusProgram`, `useSalusProgramState`, `useSalusRole` | — |
| `salus/SalusDashboard.tsx` | `SalusDashboard` | `/pulso` | — | `useSalusProgram`, `useSalusProgramState`, `useSalusRole` | — |
| `salus/SalusEnrollment.tsx` | `SalusEnrollment` | `/pulso/acesso/:eventSlug` | — | `useAuthContext`, `usePasswordCheck` | `maestro-validate-link`, `maestro-validate-main-product`, `maestro-validate-pain-points` _+2_ |
| `salus/SalusLogin.tsx` | `SalusLogin` | `/pulso/login` | — | `useAuth` | — |
| `salus/admin/EventDetailPage.tsx` | `EventDetailPage` | — | — | `useSalusRole` | — |
| `salus/admin/EventUsuariosPage.tsx` | `EventUsuariosPage` | — | — | `useSalusRole` | — |
| `salus/admin/EventsAdminPage.tsx` | `EventsAdminPage` | — | — | `useSalusRole` | — |


### 11.2 Componentes de domínio (599 em 37 pastas)

`src/components/ui` (primitivos shadcn/Radix) fica de fora: é design system, não domínio.

| Pasta | Arquivos | O que vive ali | Hooks mais usados |
|---|---|---|---|
| `(raiz)` | 2 | — | `useImpersonation` |
| `academia` | 54 | — | `useReducedMotion`, `useAuthContext`, `useMinhasTentativas`, `useQuestoesPublicas` |
| `admin` | 42 | Espelho, no frontend, do `supabase/functions/_shared/course-sync-targets.ts`. | `useAuthContext`, `useCompanyDetails`, `useGenerateDevolutiva`, `useGenerateExecutiveReport` |
| `agenda` | 2 | — | `useAuthContext`, `useConsultantOptions`, `useCreateConsultantBlocks`, `useAggregatedAvailability` |
| `atlas` | 19 | Atlas brand tokens, mirroring `.atlas-theme.dark` from src/index.css so the PDF and the live web UI stay visually… | `useAtlasRole`, `useActivityDefinition`, `useActivitySubmission`, `useSaveActivitySubmission` |
| `booking` | 1 | — | — |
| `brand-audit` | 11 | — | — |
| `cadastros` | 5 | Lista canônica de produtos BRL Labs usada na aba Cadastros (tabela de liberação, convites e badges). | `useContactsIntake`, `useClientInvites`, `useValidateIntake`, `useSendClientInvite` |
| `calls` | 1 | — | — |
| `chat` | 3 | — | `useAuthContext`, `useChatRecipient`, `useClientChatMessages` |
| `coach` | 2 | — | — |
| `consultor` | 1 | — | — |
| `conta` | 2 | — | `useAuthContext`, `usePasswordCheck` |
| `core` | 106 | A tela de Arquitetura (Fase 4), como função pura do view-model. | `useAuthContext`, `useArtifactByType`, `useArtifacts`, `useCoreMeetings` |
| `dashboard` | 3 | — | — |
| `devolutiva` | 9 | — | `useAuthContext`, `useKrNps`, `useNpsSurvey` |
| `diagnostico` | 21 | — | `useDragControls`, `useVanguardConfetti` |
| `executive-report` | 2 | — | `useAuthContext` |
| `implementation-timeline` | 4 | — | `useAuthContext`, `useTrilhaModulos` |
| `inbox` | 9 | BRL-348 — dropdown de autocomplete de @menção. | `useAuthContext`, `useChatParticipants`, `useConsultantOptions`, `useChatSuggestionAgent` |
| `layout` | 31 | BRL-348 — aviso AO VIVO de mensagem nova pro staff do CORE. | `useAuthContext`, `useProductVisibility`, `useCoreUnreadCompanyChats`, `useBlockProgress` |
| `maestro` | 144 | Central catalog of "copy-and-paste" prompts for each interactive activity. | `useScopedSubmissionTarget`, `useActivityMissingPrereqs`, `useMaestroRole`, `useAuthContext` |
| `match` | 38 | Brand glyphs (official logo paths) for the Match contact/links section. | `useAuthContext`, `useMatchBranding`, `useUnreadReceivedMatchesCount`, `useUnreadDmTotal` |
| `meeting` | 3 | — | `useAuthContext` |
| `meeting-ata` | 4 | — | `useAuthContext`, `useGenerateAta`, `useSessionAtas` |
| `mini-quiz` | 9 | — | `useVanguardConfetti` |
| `monitoria` | 1 | — | `useMonitoriaNps` |
| `notifications` | 1 | BRL-349 — feed de notificações da equipe interna (apresentação). | — |
| `onboarding` | 5 | — | `useClient`, `useCompleteOnboardingStep`, `useUserOnboarding` |
| `planejamento` | 15 | — | `useVanguardConfetti`, `useUpdateAulaVideoProgress` |
| `planejamento-estrategico` | 2 | — | — |
| `reports` | 1 | — | — |
| `salus` | 19 | Design tokens for the Pulso per-day PDF. Same values as the legacy bloco-output tokens — Pulso Mindful Blue on dark… | `useSalusRole`, `useActivityDefinition`, `useActivitySubmission`, `useSaveActivitySubmission` |
| `shared` | 13 | — | `useAiFieldValidation`, `useIsMobile`, `useGlossarioContext`, `useAuthContext` |
| `tasks` | 1 | — | — |
| `trilhas` | 10 | — | `useAulaQuestionsCompleted`, `useAddAulaComment`, `useAulaComments`, `useAulaRating` |
| `turing` | 3 | — | `useTuringMessages`, `useUpsertPersona` |


## 12. Integrações externas

Levantado pelos hosts que aparecem em `fetch(...)` e em URLs literais das functions e dos módulos `_shared`.
A última coluna é a **união** das env vars das functions daquela linha — serve para achar o segredo, não como afirmação de que toda variável listada é usada naquela chamada.

| Host | Quem fala com ele | Env vars das functions dessa linha (união) |
|---|---|---|
| `accounts.google.com` | `google-calendar-auth` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| `api-v2.pandavideo.com.br` | `get-panda-video`, `list-course-videos`, `sync-panda-videos` | `ALPACLASS_API_KEY`, `PANDA_API_KEY` |
| `api.anthropic.com` | `_shared/anthropic-tool.ts`, `_shared/parse-ai-json.ts`, `atlas-activity-analise-vertical-horizontal`, `atlas-activity-conexao-jtbd-blueprint`, `atlas-activity-jtbd`, `atlas-activity-matriz-valor` _+78_ | `ANTHROPIC_API_KEY`, `ANTHROPIC_API_KEY_SALUS`, `CORE_POLL_CRON_SECRET` |
| `api.apify.com` | `maestro-google-reviews-analyze`, `maestro-instagram-analyze`, `maestro-linkedin-analyze`, `maestro-tiktok-analyze`, `maestro-validate-link` | `APIFY_API_TOKEN` |
| `api.clint.digital` | `_shared/clint.ts`, `clint-poll` | `CLINT_API_KEY`, `CLINT_POLL_CRON_SECRET`, `CLINT_TARGET_GROUP_JID`, `CLINT_WHATSAPP_INSTANCE_NAME` |
| `api.elevenlabs.io` | `turing-tts-elevenlabs` | `ELEVENLABS_API_KEY` |
| `api.gsengage.com` | `_shared/gsengage.ts` | — |
| `api.pagar.me` | `_shared/pagarme.ts` | — |
| `api.pwnedpasswords.com` | `_shared/password.ts` | — |
| `api.resend.com` | `_shared/checkout-email.ts`, `_shared/email-change-email.ts`, `_shared/onboarding-email.ts`, `_shared/onboarding-staff-notification.ts`, `_shared/welcome-email.ts`, `atlas-deliver-cartas-futuro` _+9_ | `ATLAS_DELIVER_CARTAS_CRON_SECRET`, `ATLAS_EMAIL_FROM`, `BRL_EDU_EMAIL_FROM`, `COMPANY_EMAIL_FROM` _+9_ |
| `app.alpaclass.com` | `list-course-videos`, `sync-alpaclass` | `ALPACLASS_API_KEY`, `PANDA_API_KEY` |
| `brleducacao.com.br` | `whatsapp-webhook` | `APP_SECRET`, `CLINT_API_KEY`, `CLINT_SALUS_ORIGIN_ID`, `CLINT_SALUS_STAGE_LABEL` _+6_ |
| `brllabs.com.br` | `_shared/checkout-email.ts`, `_shared/welcome-email.ts`, `clicksign-extract-contract`, `core-manage-leader`, `core-promote-leader-to-platform`, `core-resend-leader-invite` _+9_ | `CLICKSIGN_EXTRACT_CRON_SECRET`, `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM` _+12_ |
| `brlvanguard.lovable.app` | `invite-user` | — |
| `drive.google.com` | `_shared/focus-blast.ts` | — |
| `fonts.googleapis.com` | `_shared/core-booking-invite.ts`, `core-manage-leader`, `core-promote-leader-to-platform` | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `CORE_EMAIL_FROM`, `PUBLIC_APP_URL` _+2_ |
| `functions-api.clint.digital` | `clint-mini-quiz-webhook` | `CLINT_MINI_QUIZ_WEBHOOK_URL` |
| `generativelanguage.googleapis.com` | `extract-meeting-datetime` | `GEMINI_API_KEY` |
| `graph.facebook.com` | `_shared/whatsapp.ts` | — |
| `meet.googleapis.com` | `_shared/google-workspace.ts`, `academia-fetch-meeting-artifacts`, `core-debug-fetch-transcript`, `core-fetch-meeting-artifacts`, `fetch-meeting-artifacts` | `CORE_POLL_CRON_SECRET` |
| `oauth2.googleapis.com` | `_shared/gcal-busy.ts`, `_shared/google-workspace.ts`, `core-list-cs-calendar-events`, `google-calendar-auth` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| `sdx-api.pagar.me` | `_shared/pagarme.ts` | — |
| `wa.me` | `match-notify` | `COMPANY_EMAIL_FROM`, `CONSULTORIA_RESEND_API_KEY`, `MATCH_EMAIL_FROM`, `PUBLIC_APP_URL` _+2_ |
| `www.googleapis.com` | `_shared/gcal-busy.ts`, `_shared/google-workspace.ts`, `academia-create-meeting`, `academia-delete-meeting`, `academia-fetch-meeting-artifacts`, `academia-reschedule-meeting` _+11_ | `CORE_POLL_CRON_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| `www.instagram.com` | `maestro-instagram-analyze`, `maestro-validate-link` | `APIFY_API_TOKEN` |
| `www.linkedin.com` | `maestro-linkedin-analyze`, `maestro-validate-link` | `APIFY_API_TOKEN` |
| `www.tiktok.com` | `maestro-tiktok-analyze` | `APIFY_API_TOKEN` |


### 12.1 Uso de IA (110 functions)

| Function | Modelo | Para quê |
|---|---|---|
| `academia-importar-diagnostico` | `claude-sonnet-4-6` | Academia do Gestor — lê um PDF do questionário empresarial e propõe os blocos e perguntas do diagnóstico. |
| `atlas-activity-analise-vertical-horizontal` | `claude-haiku-4-5-20251001` | Atlas — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 · Análise Vertical e Horizontal. |
| `atlas-activity-conexao-jtbd-blueprint` | `claude-haiku-4-5-20251001` | Atlas — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. |
| `atlas-activity-jtbd` | `claude-haiku-4-5-20251001` | Atlas — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions (contexto, tarefa funcional, resultado emocional+social) and we ask Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z" sentence and (b) analyze whether the user's… |
| `atlas-activity-matriz-valor` | `claude-haiku-4-5-20251001` | Atlas — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 · Matriz de Valor Percebido. |
| `atlas-activity-prompt-estruturado` | `claude-haiku-4-5-20251001` | Atlas port of maestro-activity-prompt-estruturado. |
| `atlas-activity-prompt-initial` | `claude-haiku-4-5-20251001` | Atlas port of maestro-activity-prompt-initial. |
| `atlas-activity-raio-x-9d` | `claude-haiku-4-5-20251001` | Atlas — Dia 1, Bloco 2, Ferramenta 2 · As 9 dimensões do Raio-X 360°. |
| `atlas-activity-service-blueprint` | `claude-haiku-4-5-20251001` | Atlas — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. |
| `atlas-activity-swot-area-critica` | `claude-haiku-4-5-20251001` | Atlas — Dia 1, Bloco 2, Ferramenta 3 · SWOT aplicada à área crítica do trimestre (a dimensão de menor score no Raio-X 360°). |
| `atlas-dia-output` | `claude-haiku-4-5-20251001`, `claude-sonnet-4-6` | Generates the consolidated per-DAY document from a student's saved Aplique-Agora submissions across every bloco of the day. |
| `atlas-planejamento` | `claude-sonnet-4-6` | Capstone "Plano de 30 Dias dos 3 Dias Focus". |
| `chat-triage-agent` | `claude-haiku-4-5-20251001` | — |
| `core-analyze-document` | `claude-sonnet-4-6` | Phase 7 of the CORE diagnostic pipeline. Takes ONE document uploaded by the dono, asks the corresponding consultant agent (operacao / pessoas / gestao / receita / financeiro) to read it via Anthropic tool calling, and writes per-subcritério notas to… |
| `core-analyze-imersao` | `claude-sonnet-4-6` | Agent — Análise de Imersão CORE (Fase 2, final da Imersão). |
| `core-classify-leader-pilar` | `claude-haiku-4-5-20251001` | Classifies a free-text description of a leader's role into one of the 4 CORE pilares (gestao / pessoas / operacao / receita). |
| `core-derive-signals` | `claude-sonnet-4-6` | Deriva os sinais §A4-§A7 do CORE_Ref_Calculo.md a partir das entrevistas já extraídas (dono + líderes) e persiste no `core.matriz_decisao`. |
| `core-extract-interview` | `claude-haiku-4-5-20251001` | Reads `core.meetings.transcript`, asks Claude to fill the structured `extraction` JSONB against the roteiro contract, and persists the result. |
| `core-generate-perfil-ideal` | `claude-sonnet-4-6` | Gera o "Perfil Ideal por Área" pra um cycle a partir da entrevista do dono: 1. |
| `core-score-pilar` | `claude-sonnet-4-6` | Phase 4 of the CORE Diagnostic Pipeline. Reads all interview extractions for a cycle, builds an evidence pack scoped to one pilar, asks the corresponding agent consultant to assign notes 1-5 per subcritério per respondent, persists to core.subcriterio_scores. |
| `generate-academia-ata` | `claude-sonnet-4-6` | Rascunha a ata da devolutiva a partir da transcrição. |
| `generate-academia-relatorio` | `claude-sonnet-4-6` | Rascunha o relatório do diagnóstico da Academia a partir das notas. |
| `generate-ai-report` | `claude-sonnet-4-6` | — |
| `generate-brand-audit-report` | `claude-sonnet-4-6` | — |
| `generate-core-ata` | `claude-sonnet-4-6` | Drafts a CORE meeting ATA from a `core.meetings` transcript using Claude, and stores it as a `core.artifacts` row (artifact_type='ata_quinzenal', status='draft', source_meeting_id=&lt;meeting>). |
| `generate-core-blueprint` | `claude-sonnet-4-6` | Agent — Blueprint da Área CORE (Fase 4, por pilar). |
| `generate-core-diagnostico` | `claude-sonnet-4-6` | Agent — Diagnóstico Estrutural CORE (Fase 2) — deck de 15 slides. |
| `generate-core-mapa-decisao` | `claude-sonnet-4-6` | Agent — Mapa de Decisão CORE (Fase 3). Reads: diagnostico_estrutural_report, matriz_priorizacao, mapa_decisao (rascunho), engagement_participants. Produces: MapaDecisaoReport JSON stored as artifact `mapa_decisao_report`. |
| `generate-core-okr` | `claude-sonnet-4-6` | Agent — OKR CORE (Fase 4, por pilar). Produces: OKRReport stored as artifact `okr_report` tagged with pilar. |
| `generate-core-pestel-completo` | `claude-sonnet-4-6` | Agent — Análise PESTEL Completa (Fase 7 — Consolidação). |
| `generate-core-plano-16-semanas` | `claude-sonnet-4-6` | Agent — Plano de 16 Semanas CORE (Fase 4, por pilar). |
| `generate-core-relatorio-evolucao` | `claude-sonnet-4-6` | Agent — Relatório de Evolução Mensal (Execução Guiada · Controle). |
| `generate-core-relatorio-final` | `claude-sonnet-4-6` | Agent — Relatório Final CORE / Parecer Executivo (Fase 6 — Consolidação). |
| `generate-executive-report` | `claude-sonnet-4-6` | — |
| `generate-implementation-timeline` | `claude-sonnet-4-6` | — |
| `generate-meeting-ata` | `claude-sonnet-4-6` | — |
| `generate-mini-quiz-gap-insights` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-atrito-jornada` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-audit-10d` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-blueprint-automacao` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-brand-book` | `claude-sonnet-4-6` | — |
| `maestro-activity-brand-story` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-cac-ltv` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-calendario-conteudo` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-churn-retencao` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-cinco-formas` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-eisenhower` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-golden-circle` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-governanca-ia` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-iceberg-mapping` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-impacto-branding` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-jornada-cliente` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mapa-consciencia` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mapa-objecoes` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-maturidade-ia` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mission` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-canais-midia` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-dashboard` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-diagnostico-empresario` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-email-nutricao` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-ia-anuncios` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-isca-digital` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-stack-marketing` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-mkt-swot` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-oferta-irresistivel` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-organograma` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-perfil-pessoal` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-persona` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-personalidade` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-playbook-diagnostico` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-posicionamento` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-prompt-estruturado` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-prompt-initial` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-proxima-contratacao` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-radar-gargalos` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-raio-x-pipeline` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-regua-cadencia` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-regua-pos-venda` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-sla-mkt-vendas` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-time-comercial` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-tom-de-voz` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-touchpoints` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-valores` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-vendas-icp` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-vendas-script` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-vendedor-ideal` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-vision` | `claude-haiku-4-5-20251001` | — |
| `maestro-activity-zmot` | `claude-haiku-4-5-20251001` | — |
| `maestro-instagram-feedback` | `claude-haiku-4-5-20251001`, `claude-sonnet-4-6` | — |
| `maestro-linkedin-feedback` | `claude-haiku-4-5-20251001` | — |
| `maestro-planejamento` | `claude-sonnet-4-6` | Planejamento — standalone capstone module surfaced on the Maestro dashboard. |
| `maestro-playbook` | `claude-sonnet-4-6` | Playbook — standalone capstone module surfaced on the Maestro dashboard. |
| `maestro-tiktok-feedback` | `claude-haiku-4-5-20251001` | — |
| `maestro-validate-expectations` | `claude-haiku-4-5-20251001` | AI quality check on the "O que voce espera do Maestro?" textarea do onboarding — mirror of maestro-validate-pain-points, scoped to program expectations. |
| `maestro-validate-main-product` | `claude-haiku-4-5-20251001` | Lightweight AI validator for the "Qual é seu principal produto?" field on the Maestro enrollment form and the editar-dados profile form. |
| `maestro-validate-pain-points` | `claude-haiku-4-5-20251001` | AI quality check on the "Principais dores do negócio hoje?" textarea — mirror of maestro-validate-main-product, scoped to business pain points. |
| `maestro-website-feedback` | `claude-haiku-4-5-20251001` | — |
| `salus-activity-analise-vertical-horizontal` | `claude-haiku-4-5-20251001` | Salus — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 · Análise Vertical e Horizontal. |
| `salus-activity-conexao-jtbd-blueprint` | `claude-haiku-4-5-20251001` | Salus — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. |
| `salus-activity-jtbd` | `claude-haiku-4-5-20251001` | Salus — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions (contexto, tarefa funcional, resultado emocional+social) and we ask Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z" sentence and (b) analyze whether the user's… |
| `salus-activity-matriz-bcg` | `claude-haiku-4-5-20251001` | Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta · Matriz BCG / Portfólio em 4 Quadrantes. |
| `salus-activity-matriz-valor` | `claude-haiku-4-5-20251001` | Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 · Matriz de Valor Percebido. |
| `salus-activity-prompt-estruturado` | `claude-haiku-4-5-20251001` | Salus port of maestro-activity-prompt-estruturado. |
| `salus-activity-prompt-initial` | `claude-haiku-4-5-20251001` | Salus port of maestro-activity-prompt-initial. |
| `salus-activity-raio-x-9d` | `claude-haiku-4-5-20251001` | Salus — Dia 1, Bloco 2, Ferramenta 2 · As 9 dimensões do Raio-X 360°. |
| `salus-activity-service-blueprint` | `claude-haiku-4-5-20251001` | Salus — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. |
| `salus-activity-swot-area-critica` | `claude-haiku-4-5-20251001` | Salus — Dia 1, Bloco 2, Ferramenta 3 · SWOT aplicada à área crítica do trimestre (a dimensão de menor score no Raio-X 360°). |
| `salus-dia-output` | `claude-haiku-4-5-20251001`, `claude-sonnet-4-6` | Generates the consolidated per-DAY document from a student's saved Aplique-Agora submissions across every bloco of the day. |
| `salus-planejamento` | `claude-sonnet-4-6` | Capstone "Plano de 30 Dias dos 3 Dias Focus". |
| `turing-ai-reply` | `claude-haiku-4-5-20251001` | — |


## 13. Fluxos ponta a ponta


### 13.1 Login e escolha de produto

A sessão é do GoTrue; o papel vem de `user_roles` e a empresa ativa de `shared.companies`. Sem empresa confirmada, o app força `/selecionar-empresa` antes de `/produtos`.

```mermaid
sequenceDiagram
  actor U as Usuário
  participant APP as SPA (AuthContext)
  participant GT as GoTrue
  participant PG as Postgres (RLS)
  U->>APP: e-mail + senha
  APP->>GT: signInWithPassword
  GT-->>APP: JWT + session
  APP->>PG: select user_roles / profiles / companies
  PG-->>APP: papel + empresas
  APP-->>U: /selecionar-empresa → /produtos → portal do produto
```


### 13.2 Compra (checkout)

`checkout-offer` e `checkout-quote` são públicos e sem efeito colateral; o pedido e o fulfillment passam por Pagar.me e concedem acesso ao produto.

```mermaid
sequenceDiagram
  actor C as Comprador
  participant UI as /checkout/:offerSlug
  participant QO as checkout-offer
  participant QQ as checkout-quote
  participant OR as checkout-order
  participant PM as Pagar.me
  participant PG as Postgres
  C->>UI: abre a oferta
  UI->>QO: slug
  QO-->>UI: oferta + meios + parcelas
  C->>UI: quantidade / cupom / parcelas
  UI->>QQ: quote
  QQ-->>UI: pricing + installment_options
  C->>UI: finalizar
  UI->>OR: dados do pedido
  OR->>PM: cria cobrança
  PM-->>OR: status / pix / boleto
  OR->>PG: pedido + concessão de produto
  OR-->>UI: confirmação
```


### 13.3 Contrato assinado → onboarding → conta

O webhook da ClickSign dispara a extração do contrato; o link público de onboarding usa desafio de e-mail (não exige login) e cria conta + empresa no fim.

```mermaid
sequenceDiagram
  participant CS as ClickSign
  participant WH as clicksign-webhook
  participant EX as clicksign-extract-contract
  participant PG as Postgres
  actor CL as Cliente
  participant OB as /onboarding/:token
  participant OS as onboarding-submit
  CS->>WH: evento de documento assinado
  WH->>EX: extrai dados do PDF
  EX->>PG: grava contrato + prefill
  PG-->>CL: e-mail com link do formulário
  CL->>OB: abre o link
  OB->>OS: desafio de e-mail
  OS-->>OB: prefill travado do contrato
  CL->>OB: responde o wizard
  OB->>OS: respostas
  OS->>PG: cria conta, empresa e acesso ao produto
```


### 13.4 Diagnóstico Vanguard → devolutiva

As respostas são salvas pelo front; o motor do método (`src/lib/vanguard-methodology.ts`) calcula notas ajustadas e brutas, e a devolutiva é gerada por IA em edge function.

```mermaid
flowchart LR
  Q["Perguntas em src/data"] --> F["Form do diagnóstico"]
  F -->|respostas + evidências| PG[("Postgres")]
  PG --> M["vanguard-methodology.ts<br/>5 pilares · Likert 1-5<br/>evidência fraca derruba nota ≥4 para 3<br/>PPI = (5 - nota) × impacto"]
  M --> D["Devolutiva · edge function + Claude"]
  D --> PDF["Relatório / PDF"]
```


### 13.5 CORE: entrevistas → extração → notas → matriz

Pipeline em fases, cada uma uma function: agenda e grava a reunião, transcreve, extrai por bloco, pontua por pilar e consolida a matriz do ciclo.

```mermaid
flowchart TB
  A["core-book-dono-interview<br/>core-book-leader-interview"] --> B["core-create-meeting<br/>Google Calendar + Meet"]
  B --> C["core-poll-meeting-transcripts<br/>core-fetch-meeting-artifacts"]
  C --> D["core-extract-interview<br/>Claude + schema zod"]
  D --> E["core-score-pilar<br/>nota 1-5 por subcritério"]
  E --> F["core-compute-matriz<br/>core-derive-signals"]
  F --> G["Devolutiva e documentos do ciclo"]
```


## 14. CI/CD, deploy e migrations


### `.github/workflows/ci.yml`

| Campo | Valor |
|---|---|
| Nome | CI/CD |
| Dispara em | `push: branches: [main, dev] pull_request: branches: [main, dev]` |
| Jobs | `push`, `pull_request`, `test` |
| Comandos | `npm ci`, `npm run lint`, `npm run test:coverage`, `npm run build` |


### `.github/workflows/deploy-supabase.yml`

| Campo | Valor |
|---|---|
| Nome | Deploy Supabase (migrations + edge functions) |
| Dispara em | `push: branches: [main]` |
| Jobs | `push`, `edge-functions` |
| Comandos | — |

**Front:** quem publica é a integração Git do Netlify, que builda do repo com o `netlify.toml` da raiz. O workflow de CI **não** faz deploy do front — só verifica (lint + testes + build).

**Migrations:** o caminho padrão é merge em `main`, e a integração Supabase↔GitHub aplica. Aplicar direto em produção (`supabase db push`) só com aprovação explícita,
porque descasa o histórico de migrations do repo e trava os pushes seguintes.

**Edge functions:** `npm run deploy:functions -- <nome>`, ou o workflow `deploy-supabase.yml`, que descobre pelo diff do push quais funções mudaram e sobe só essas.

**Auth:** nunca `supabase config push` — o bloco `[auth]` do `config.toml` tem valores de desenvolvimento (`site_url = http://localhost:8080`) e sobrescrever isso em produção quebra todo e-mail de recuperação de senha.


## 15. Apêndice: índice reverso


### 15.1 Tabela → quem consome

| Tabela | Functions | Arquivos do front |
|---|---|---|
| `activity_definitions` | `atlas-dia-output`, `atlas-planejamento`, `salus-dia-output`, `salus-planejamento` | `src/hooks/atlas/useAtlasActivity.ts`, `src/hooks/maestro/useActivityDefinitions.ts`, `src/hooks/salus/useSalusActivity.ts`, `src/pages/hub/tabs/atividades/EventProductViewer.tsx` |
| `activity_submissions` | `atlas-activity-analise-vertical-horizontal`, `atlas-activity-conexao-jtbd-blueprint`, `atlas-activity-jtbd`, `atlas-activity-matriz-valor`, `atlas-activity-prompt-estruturado`, `atlas-activity-prompt-initial`, `atlas-activity-raio-x-9d`, `atlas-activity-service-blueprint` _+73_ | `src/components/atlas/AtlasBlocoDocCTA.tsx`, `src/components/atlas/dia-output/DayOutputPanel.tsx`, `src/components/atlas/planejamento/AtlasPlanejamentoPanel.tsx`, `src/components/maestro/planejamento/PlanejamentoPanel.tsx`, `src/components/maestro/playbook/PlaybookPanel.tsx`, `src/components/salus/SalusBlocoDocCTA.tsx` _+18_ |
| `activity_submissions_archive` | — | `src/pages/hub/tabs/atividades/shared.tsx` |
| `artifacts` | `core-analyze-imersao`, `core-derive-signals`, `core-generate-perfil-ideal`, `generate-core-ata`, `generate-core-blueprint`, `generate-core-diagnostico`, `generate-core-mapa-decisao`, `generate-core-okr` _+4_ | `src/hooks/core/useArtifacts.ts`, `src/hooks/core/usePerfilIdeal.ts`, `src/hooks/core/useRegenerateCoreAta.ts`, `src/pages/core/engagements/fase1/TermoAlinhamentoPage.tsx` |
| `banners` | — | `src/hooks/match/useMatchHome.ts` |
| `booking_tokens` | `core-book-leader-interview`, `core-get-booking`, `core-resend-leader-invite`, `core-send-leader-invites` | — |
| `brand_audit_sessions` | `generate-brand-audit-report` | `src/hooks/useBrandAudit.ts`, `src/hooks/usePlanejamentoMarketing.ts` |
| `branding` | — | `src/hooks/match/useMatchBranding.ts` |
| `calendar_webhook_logs` | `google-calendar-webhook` | — |
| `chat_ai_suggestions` | `chat-triage-agent` | `src/hooks/useChatSuggestionAgent.ts` |
| `chat_messages` | `chat-triage-agent` | `src/components/admin/AdminCSPanel.tsx`, `src/components/layout/ConsultorSidebar.tsx`, `src/components/layout/CoreIncomingMessageToaster.tsx`, `src/components/layout/VanguardIncomingMessageToaster.tsx`, `src/hooks/core/useCoreInboxConversations.ts`, `src/hooks/useChatMessages.tsx` _+5_ |
| `chat_participants` | `chat-triage-agent` | `src/components/layout/VanguardIncomingMessageToaster.tsx`, `src/hooks/core/useCoreInboxConversations.ts`, `src/hooks/useChatMessages.tsx`, `src/hooks/useChatParticipants.ts`, `src/hooks/useCsNotifications.ts`, `src/hooks/useInboxConversations.ts` _+1_ |
| `checkins` | `maestro-checkin` | — |
| `checkout_coupons` | — | `src/hooks/useCheckoutOffers.ts` |
| `checkout_offers` | `checkout-offer`, `pagarme-webhook` | `src/hooks/useCheckoutOffers.ts` |
| `client_invites` | `cs-invite-open`, `cs-send-client-invite` | `src/hooks/useClientInvites.ts` |
| `clint_forwarded_deals` | `clint-poll` | — |
| `clint_sync_state` | `clint-poll` | — |
| `companies` | `academia-book-devolutiva`, `academia-create-meeting`, `assign-consultant`, `atlas-enroll`, `atlas-save-profile`, `core-analyze-imersao`, `core-book-devolutiva`, `core-book-dono-interview` _+33_ | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/CreateUserDialog.tsx`, `src/components/admin/EditUsuarioDialog.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/components/admin/cliente360/ClientePlanejamento.tsx` _+66_ |
| `company_contacts` | `cs-validate-intake`, `generate-ai-report`, `invite-user`, `register-company` | `src/components/admin/EditUsuarioDialog.tsx`, `src/hooks/match/useAddMatchMember.ts`, `src/hooks/useCompanyDetails.tsx`, `src/hooks/useConsultorData.tsx`, `src/pages/PipelineKanban.tsx`, `src/pages/admin/AdminMatchMembers.tsx` _+1_ |
| `company_data` | `cs-validate-intake`, `generate-ai-report`, `seed-test-answers` | `src/components/admin/EditUsuarioDialog.tsx`, `src/hooks/useCompany.tsx`, `src/hooks/useCompanyDetails.tsx`, `src/hooks/useConsultorData.tsx`, `src/lib/vanguardCompanyData.ts`, `src/pages/PerfilEmpresa.tsx` |
| `company_entitlements` | — | `src/components/cadastros/CadastrosTable.tsx`, `src/components/maestro/admin/MaestroUserList.tsx`, `src/hooks/match/useAddMatchMember.ts`, `src/hooks/match/useMatchAdminStats.ts`, `src/hooks/match/useMatchMembers.ts`, `src/lib/effective-access.ts` _+2_ |
| `company_notes` | `delete-user` | `src/hooks/useCompanyDetails.tsx` |
| `company_recommendations` | — | `src/hooks/match/useMatchHome.ts` |
| `company_tasks` | `delete-user` | `src/components/layout/ConsultorSidebar.tsx`, `src/components/layout/CsPendingTasksNotice.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useCompanyDetails.tsx`, `src/hooks/useConsultorData.tsx` |
| `company_team_members` | `chat-triage-agent`, `delete-user`, `register-company`, `reset-password`, `update-user-email` | `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/components/inbox/ChatParticipantsPopover.tsx`, `src/components/layout/ConsultorSidebar.tsx`, `src/components/layout/VanguardIncomingMessageToaster.tsx` _+12_ |
| `company_timeline_events` | — | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useCompanyDetails.tsx`, `src/hooks/useCsNotifications.ts`, `src/hooks/useOkrStartDate.ts`, `src/pages/AgendarReuniao.tsx` _+1_ |
| `consultant_blocked_times` | `assign-consultant` | `src/hooks/academia/useAcademiaAgenda.ts`, `src/hooks/core/useCoreConsultantBlocks.ts`, `src/hooks/useAggregatedAvailability.tsx` |
| `consultant_holiday_overrides` | — | `src/hooks/useAggregatedAvailability.tsx` |
| `consultant_specialties` | — | `src/hooks/useConsultantSpecialties.ts` |
| `consulting_sessions` | `assign-consultant`, `create-calendar-event`, `delete-calendar-event`, `fetch-meeting-artifacts`, `generate-ai-report`, `generate-executive-report`, `generate-implementation-timeline`, `generate-meeting-ata` _+1_ | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/admin/AdminConsultantPanel.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/components/admin/cliente360/ClienteDiagnostico.tsx`, `src/components/admin/cliente360/ClienteNps.tsx`, `src/components/admin/cliente360/ClientePlanejamento.tsx` _+36_ |
| `contacts_intake_pending` | `cs-validate-intake` | `src/hooks/useContactsIntake.ts` |
| `cs_cronograma_event_attendees` | `assign-consultant` | — |
| `cs_cronograma_events` | `assign-consultant` | — |
| `cs_notification_state` | — | `src/hooks/useNotificationState.ts` |
| `cs_pool` | — | `src/hooks/academia/useAcademiaAgenda.ts` |
| `cycles` | `core-add-leader-contact`, `core-analyze-document`, `core-analyze-imersao`, `core-book-devolutiva`, `core-book-dono-interview`, `core-conclude-doc-validation`, `core-confirm-imersao-docs`, `core-create-meeting` _+17_ | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreClienteDetalhe.ts`, `src/hooks/core/useCoreEmpresas.ts`, `src/hooks/core/useCoreNotifications.ts`, `src/hooks/core/useCorePortfolio.ts` _+2_ |
| `deals` | — | `src/hooks/match/useMatchAdminDashboard.ts` |
| `diagnostic_answers` | `generate-ai-report`, `seed-test-answers` | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/admin/cliente360/ClienteRespostas.tsx`, `src/components/diagnostico/DevQuickFill.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useDiagnosticFlow.tsx`, `src/hooks/useDiagnostics.tsx` _+4_ |
| `diagnostic_block_scores` | — | `src/hooks/useResetDiagnostic.ts` |
| `diagnostic_blocks` | — | `src/hooks/useDiagnosticFlow.tsx`, `src/hooks/useDiagnostics.tsx`, `src/pages/admin/AdminDiagnosticos.tsx`, `src/pages/consultor/CarteiraClientePanel.tsx`, `src/pages/consultor/ConsultorRespostas.tsx` |
| `diagnostic_questions` | `seed-test-answers` | `src/components/admin/AdminCarteiraClientePanel.tsx`, `src/components/diagnostico/DevQuickFill.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useDiagnosticFlow.tsx`, `src/hooks/useDiagnostics.tsx`, `src/pages/admin/AdminDiagnosticos.tsx` _+1_ |
| `diagnostic_sessions` | `generate-ai-report`, `seed-test-answers` | `src/components/admin/cliente360/ClienteRelatorios.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useCompanyDetails.tsx`, `src/hooks/useDiagnosticFlow.tsx`, `src/hooks/useDiagnostics.tsx`, `src/hooks/useMaterialStatuses.tsx` _+3_ |
| `diagnostic_templates` | — | `src/hooks/useDiagnosticFlow.tsx`, `src/hooks/useDiagnostics.tsx` |
| `diagnostico_bloco_scores` | `generate-academia-relatorio` | — |
| `diagnostico_blocos` | `generate-academia-relatorio` | — |
| `diagnostico_importacoes` | `academia-importar-diagnostico` | — |
| `diagnostico_sessoes` | `generate-academia-relatorio` | — |
| `dm_messages` | — | `src/hooks/match/useMatchDm.ts` |
| `dm_threads` | — | `src/hooks/match/useMatchDm.ts` |
| `email_change_requests` | `confirm-email-change`, `request-email-change` | — |
| `email_events` | `resend-webhook` | — |
| `engagement_participants` | `core-create-meeting`, `core-manage-leader`, `core-promote-leader-contact`, `core-promote-leader-to-platform`, `generate-core-mapa-decisao`, `generate-core-plano-16-semanas`, `invite-core-leader` | `src/hooks/core/useCoreClienteDetalhe.ts`, `src/hooks/core/useCoreEmpresas.ts`, `src/hooks/core/useCoreRole.ts`, `src/hooks/core/useParticipants.ts` |
| `engagements` | `core-add-leader-contact`, `core-analyze-imersao`, `core-book-devolutiva`, `core-book-dono-interview`, `core-confirm-imersao-docs`, `core-create-meeting`, `core-derive-signals`, `core-generate-perfil-ideal` _+19_ | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreChatRecipient.ts`, `src/hooks/core/useCoreClienteDetalhe.ts`, `src/hooks/core/useCoreEmpresas.ts`, `src/hooks/core/useCoreInboxConversations.ts` _+5_ |
| `enrollment_events` | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event`, `salus-enroll` | `src/components/maestro/admin/VenueEditor.tsx`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx`, `src/pages/atlas/admin/EventsAdminPage.tsx`, `src/pages/hub/tabs/UsuariosTab.tsx`, `src/pages/maestro/admin/EventDetailPage.tsx` _+6_ |
| `event_config` | `maestro-checkin` | `src/components/maestro/admin/VenueEditor.tsx`, `src/pages/maestro/admin/CodeDisplayPage.tsx`, `src/pages/maestro/admin/EventDetailPage.tsx`, `src/pages/maestro/admin/EventsAdminPage.tsx`, `src/pages/maestro/admin/VenueConfigPage.tsx` |
| `event_consultation_bookings` | — | `src/pages/evento/AgendaAdmin.tsx`, `src/pages/evento/AgendarConsulta.tsx` |
| `event_consultation_days` | — | `src/pages/evento/AgendaAdmin.tsx`, `src/pages/evento/AgendarConsulta.tsx` |
| `event_enrollments` | `atlas-claim-event`, `atlas-enroll`, `maestro-enroll`, `salus-claim-event`, `salus-enroll`, `vanguard-impersonate` | `src/hooks/maestro/useMyRetryBonus.ts`, `src/pages/atlas/admin/EventDetailPage.tsx`, `src/pages/atlas/admin/EventUsuariosPage.tsx`, `src/pages/atlas/admin/EventsAdminPage.tsx`, `src/pages/hub/tabs/UsuariosTab.tsx`, `src/pages/hub/tabs/atividades/EventProductViewer.tsx` _+7_ |
| `featured_companies` | — | `src/hooks/match/useMatchHome.ts` |
| `glossario_termos` | — | `src/hooks/useGlossario.ts` |
| `google_reviews_analyses` | `maestro-google-reviews-analyze`, `maestro-planejamento`, `maestro-playbook` | `src/hooks/maestro/useGoogleReviewsAnalysis.ts` |
| `gsengage_sync_state` | `gsengage-sync` | — |
| `gsengage_synced_leads` | `gsengage-sync`, `gsengage-webhook` | — |
| `gsengage_webhook_deliveries` | `gsengage-webhook` | — |
| `health_score_events` | — | `src/hooks/useHealthScore.ts` |
| `images` | — | `src/lib/image-upload.ts`, `src/pages/admin/AdminMatchSettings.tsx` |
| `industries` | — | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchCatalog.ts`, `src/hooks/match/useMatchHome.ts` |
| `instagram_analyses` | `maestro-instagram-analyze`, `maestro-instagram-feedback`, `maestro-planejamento`, `maestro-playbook` | `src/hooks/maestro/useInstagramAnalysis.ts` |
| `interests` | `match-notify` | `src/hooks/match/useMatchAdminDashboard.ts`, `src/hooks/match/useMatchAdminLists.ts`, `src/hooks/match/useMatchAdminStats.ts`, `src/hooks/match/useMatchInterests.ts` |
| `kpi_measurements` | `generate-core-pestel-completo`, `generate-core-relatorio-evolucao`, `generate-core-relatorio-final` | `src/hooks/core/useCorePortfolio.ts`, `src/hooks/core/useKpiMeasurements.ts` |
| `kr_evidence_feedback` | — | `src/hooks/useKrEvidenceReview.ts` |
| `kr_evidence_rejections` | — | `src/hooks/useKrEvidenceReview.ts` |
| `kr_evidence_review` | — | `src/hooks/useCsNotifications.ts`, `src/hooks/useKrEvidenceReview.ts`, `src/hooks/useKrMeetingRedirect.ts`, `src/hooks/useKrPendingValidations.ts`, `src/hooks/usePlanejamento.ts` |
| `leader_contacts` | `core-add-leader-contact`, `core-analyze-imersao`, `core-book-leader-interview`, `core-create-meeting`, `core-derive-signals`, `core-extract-interview`, `core-get-booking`, `core-manage-leader` _+7_ | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreClienteDetalhe.ts`, `src/hooks/core/useCoreEmpresas.ts`, `src/hooks/core/useLeaderContacts.ts`, `src/pages/core/CorePerguntasLideres.tsx` _+1_ |
| `leads` | `capture-lead`, `submit-mini-quiz`, `track-mini-quiz-progress` | `src/hooks/useMapaAceleracao.ts` |
| `linkedin_analyses` | `maestro-linkedin-analyze`, `maestro-linkedin-feedback`, `maestro-planejamento`, `maestro-playbook` | `src/hooks/maestro/useLinkedInAnalysis.ts` |
| `matriculas` | `academia-book-devolutiva`, `academia-get-availability` | — |
| `matriz_decisao` | `core-compute-matriz`, `core-derive-signals`, `generate-core-diagnostico`, `generate-core-pestel-completo`, `generate-core-relatorio-final` | `src/hooks/core/useMatrizDecisao.ts` |
| `meetings` | `academia-book-devolutiva`, `academia-create-meeting`, `academia-delete-meeting`, `academia-fetch-meeting-artifacts`, `academia-poll-meeting-transcripts`, `academia-reschedule-meeting`, `assign-consultant`, `core-analyze-imersao` _+19_ | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreCarteira.ts`, `src/hooks/core/useCoreClienteDetalhe.ts`, `src/hooks/core/useCoreEmpresas.ts`, `src/hooks/core/useCoreMeetings.ts`, `src/hooks/core/useCoreNotifications.ts` _+2_ |
| `mini_quiz_profile` | `submit-mini-quiz`, `track-mini-quiz-progress` | `src/hooks/useMapaAceleracao.ts` |
| `mini_quiz_progress` | `submit-mini-quiz`, `track-mini-quiz-progress` | `src/hooks/useMapaAceleracao.ts` |
| `mini_quiz_submissions` | `submit-mini-quiz` | `src/hooks/useMapaAceleracao.ts` |
| `monitoria_presencas` | — | `src/pages/MonitoriasSemanais.tsx` |
| `monitorias` | `create-monitoria-event` | `src/pages/MonitoriasSemanais.tsx`, `src/pages/consultor/ConsultorMonitorias.tsx` |
| `notification_templates` | — | `src/hooks/match/useNotificationTemplates.ts` |
| `nps_responses` | `generate-core-relatorio-final` | `src/hooks/core/useCorePortfolio.ts`, `src/hooks/core/useNps.ts` |
| `nps_surveys` | — | `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/cliente360/ClienteNps.tsx`, `src/components/admin/cliente360/ClientePlanejamento.tsx`, `src/hooks/useAdminDashboard.ts`, `src/hooks/useConsultorData.tsx`, `src/hooks/useCsNotifications.ts` _+8_ |
| `onboarding_documents` | `core-analyze-document`, `core-conclude-doc-validation`, `core-confirm-imersao-docs`, `core-move-document`, `core-reopen-document`, `core-score-document` | `src/hooks/core/useCoreNotifications.ts`, `src/hooks/core/useOnboardingDocuments.ts`, `src/hooks/core/usePendingDocReviews.ts` |
| `pagarme_webhook_deliveries` | `pagarme-webhook` | — |
| `paid_subscriptions` | `maestro-admin-grant` | `src/hooks/maestro/useAdminSubscriptions.ts`, `src/hooks/maestro/useMaestroOwnership.ts`, `src/pages/hub/components/ClientGrowthChart.tsx`, `src/pages/hub/hooks/useHubDashboard.ts`, `src/pages/maestro/admin/UsuariosAdminPage.tsx` |
| `payment_orders` | `pagarme-create-order`, `pagarme-order-status`, `pagarme-webhook` | `src/hooks/useCheckoutOffers.ts` |
| `perfil_ideal_area_views` | — | `src/hooks/core/usePerfilViews.ts` |
| `plan_action_evidence_rejections` | — | `src/hooks/core/usePlanProgress.ts` |
| `plan_action_progress` | `generate-core-relatorio-evolucao`, `generate-core-relatorio-final` | `src/hooks/core/useCorePortfolio.ts`, `src/hooks/core/usePlanProgress.ts` |
| `plans` | — | `src/hooks/maestro/useAdminSubscriptions.ts` |
| `product_bundle_items` | — | `src/hooks/useCheckoutOffers.ts` |
| `product_bundles` | — | `src/hooks/useCheckoutOffers.ts` |
| `product_images` | — | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchProducts.ts` |
| `product_plans` | — | `src/hooks/useCheckoutOffers.ts` |
| `product_visibility` | — | `src/hooks/useProductVisibility.ts` |
| `products` | `maestro-planejamento`, `maestro-playbook` | `src/hooks/maestro/useBusinessesAndProducts.ts`, `src/hooks/maestro/useMaestroOwnership.ts`, `src/hooks/maestro/useMySubscription.ts` |
| `profile_products` | `match-notify` | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchAdminLists.ts`, `src/hooks/match/useMatchProducts.ts` |
| `profile_tags` | — | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchProfiles.ts` |
| `profile_views` | — | `src/hooks/match/useMatchHome.ts` |
| `profiles` | `academia-book-devolutiva`, `academia-create-meeting`, `assign-consultant`, `atlas-enroll`, `atlas-save-profile`, `chat-triage-agent`, `confirm-email-change`, `core-book-devolutiva` _+28_ | `src/components/academia/admin/PoolConsultoresPanel.tsx`, `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/AdminConsultantPanel.tsx`, `src/components/admin/EditUsuarioDialog.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx` _+70_ |
| `program_state` | — | `src/hooks/atlas/useAtlasProgramState.ts`, `src/hooks/maestro/useProgramState.ts`, `src/hooks/salus/useSalusProgramState.ts` |
| `referrals` | `register-company` | `src/hooks/match/useMatchAdminDashboard.ts`, `src/hooks/match/useMatchAdminLists.ts`, `src/hooks/match/useMatchAdminStats.ts`, `src/hooks/match/useMyReferralInfo.ts` |
| `report_diffs` | — | `src/components/devolutiva/DevolutivaReviewDialog.tsx`, `src/components/executive-report/ExecutiveReportReviewDialog.tsx`, `src/components/implementation-timeline/ImplementationTimelineReviewDialog.tsx`, `src/components/meeting-ata/AtaReviewDialog.tsx` |
| `saved_venues` | — | `src/pages/maestro/admin/VenueConfigPage.tsx` |
| `scheduled_cartas` | `atlas-deliver-cartas-futuro`, `salus-deliver-cartas-futuro` | — |
| `staff_profiles` | `core-list-cs-calendar-events`, `google-calendar-auth` | `src/components/academia/admin/PoolConsultoresPanel.tsx`, `src/components/admin/AdminCSPanel.tsx`, `src/components/admin/AdminConsultantPanel.tsx`, `src/hooks/academia/useAcademiaAgenda.ts`, `src/hooks/useConsulting.tsx`, `src/pages/core/CoreAgenda.tsx` _+1_ |
| `subcriterio_scores` | `core-analyze-document`, `core-analyze-imersao`, `core-compute-matriz`, `core-conclude-doc-validation`, `core-derive-signals`, `core-move-document`, `core-reopen-document`, `core-score-document` _+2_ | `src/hooks/core/useMatrizDecisao.ts`, `src/hooks/core/useOnboardingDocuments.ts` |
| `subscriptions` | — | `src/hooks/maestro/useAdminSubscriptions.ts`, `src/hooks/maestro/useMySubscription.ts` |
| `tags` | — | `src/hooks/match/match-helpers.ts`, `src/hooks/match/useMatchCatalog.ts` |
| `team` | — | `src/hooks/match/useMatchTeam.ts` |
| `tiktok_analyses` | `maestro-tiktok-analyze`, `maestro-tiktok-feedback` | `src/hooks/maestro/useTikTokAnalysis.ts` |
| `trilha_aula_comments` | — | `src/hooks/useTrilhas.ts` |
| `trilha_aula_completions` | — | `src/hooks/useTrilhas.ts` |
| `trilha_aula_likes` | — | `src/hooks/useTrilhas.ts` |
| `trilha_aula_ratings` | — | `src/hooks/useTrilhas.ts` |
| `trilha_aula_video_progress` | — | `src/hooks/useTrilhas.ts` |
| `trilha_aulas` | — | `src/hooks/useTrilhas.ts`, `src/pages/admin/AdminTrilhas.tsx`, `src/pages/consultor/ConsultorRespostas.tsx`, `src/pages/hub/tabs/atividades/TrilhasViewer.tsx` |
| `trilha_materiais` | — | `src/hooks/useTrilhas.ts` |
| `trilha_modulos` | `cs-send-client-invite` | `src/hooks/useTrilhas.ts`, `src/pages/admin/AdminTrilhas.tsx`, `src/pages/consultor/ConsultorRespostas.tsx`, `src/pages/hub/tabs/atividades/TrilhasViewer.tsx` |
| `trilhas_questions` | — | `src/hooks/useTrilhas.ts`, `src/pages/consultor/ConsultorRespostas.tsx`, `src/pages/hub/tabs/atividades/TrilhasViewer.tsx` |
| `trilhas_responses` | — | `src/hooks/useTrilhas.ts`, `src/pages/consultor/ConsultorRespostas.tsx`, `src/pages/hub/tabs/atividades/TrilhasViewer.tsx` |
| `trilhas_responses_archive` | — | `src/pages/hub/tabs/atividades/shared.tsx` |
| `turbo_funnel` | `whatsapp-webhook` | — |
| `turing_events` | `turing-ai-reply`, `turing-event-lifecycle` | `src/hooks/turing/useTuringAdmin.ts`, `src/hooks/turing/useTuringParticipant.ts` |
| `turing_messages` | `turing-ai-reply` | `src/hooks/turing/useTuringMessages.ts`, `src/hooks/turing/useTuringQueue.ts`, `src/pages/maestro/admin/TuringTestAdmin.tsx` |
| `turing_participant_state` | `turing-ai-reply` | `src/hooks/turing/useTuringParticipant.ts`, `src/pages/maestro/admin/TuringTestAdmin.tsx` |
| `turing_participants` | `turing-ai-reply` | `src/components/layout/ConsultorSidebar.tsx`, `src/components/maestro/activities/TuringEventActivity.tsx`, `src/hooks/turing/useTuringActiveEvent.ts`, `src/hooks/turing/useTuringAdmin.ts`, `src/hooks/turing/useTuringParticipant.ts`, `src/hooks/turing/useTuringQueue.ts` _+2_ |
| `turing_personas` | `turing-ai-reply`, `turing-assign-participants` | `src/hooks/turing/useTuringAdmin.ts`, `src/hooks/turing/useTuringParticipant.ts`, `src/pages/maestro/admin/TuringTestAdmin.tsx` |
| `turing_tts_quota` | `turing-tts-elevenlabs` | — |
| `user_onboarding` | `delete-user` | `src/hooks/useOnboarding.tsx` |
| `user_roles_v2` | `assign-consultant`, `atlas-claim-event`, `atlas-enroll`, `chat-triage-agent`, `core-list-cs-calendar-events`, `create-test-user`, `create-user`, `cs-send-client-invite` _+21_ | `src/components/admin/AdminCarteirasCS.tsx`, `src/components/admin/EditUsuarioDialog.tsx`, `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/components/admin/cliente360/ChatRecipientConfig.tsx`, `src/components/admin/cliente360/ImpersonateClientButton.tsx`, `src/components/core/CoreCarteirasView.tsx` _+20_ |
| `users_companies` | `atlas-save-profile`, `core-manage-leader`, `core-promote-leader-to-platform`, `create-test-user`, `delete-user`, `register-company`, `salus-save-profile` | `src/components/cadastros/CadastrosTable.tsx`, `src/components/maestro/admin/MaestroUserList.tsx`, `src/hooks/atlas/useAtlasProfile.ts`, `src/hooks/maestro/useMaestroOwnership.ts`, `src/hooks/maestro/useMaestroProfileContext.ts`, `src/hooks/match/useMatchAdminDashboard.ts` _+5_ |
| `website_analyses` | `maestro-planejamento`, `maestro-playbook`, `maestro-website-analyze`, `maestro-website-feedback` | `src/hooks/maestro/useWebsiteAnalysis.ts` |
| `whatsapp_blast` | `whatsapp-blast`, `whatsapp-webhook` | — |
| `whatsapp_instances` | `clint-poll`, `match-notify`, `register-company` | — |


### 15.2 Endpoint → quem chama

| Endpoint | Chamadores |
|---|---|
| `academia-book-devolutiva` | `src/hooks/academia/useAcademiaReunioes.ts` |
| `academia-create-meeting` | `src/hooks/academia/useAcademiaAgenda.ts` |
| `academia-delete-meeting` | `src/hooks/academia/useAcademiaAgenda.ts` |
| `academia-fetch-meeting-artifacts` | — |
| `academia-get-availability` | `src/hooks/academia/useAcademiaReunioes.ts` |
| `academia-importar-diagnostico` | `src/hooks/academia/useImportacaoDiagnostico.ts` |
| `academia-poll-meeting-transcripts` | — |
| `academia-reschedule-meeting` | `src/hooks/academia/useAcademiaAgenda.ts` |
| `assign-consultant` | `src/components/agenda/ScheduleMeetingDialog.tsx`, `src/pages/AgendarDevolutiva.tsx`, `src/pages/AgendarReuniao.tsx`, `src/pages/consultor/ConsultorReagendar.tsx` |
| `atlas-activity-analise-vertical-horizontal` | — |
| `atlas-activity-conexao-jtbd-blueprint` | — |
| `atlas-activity-jtbd` | — |
| `atlas-activity-matriz-valor` | — |
| `atlas-activity-prompt-estruturado` | `src/components/atlas/activities/EssenciaisPromptEstruturadoActivity.tsx` |
| `atlas-activity-prompt-initial` | `src/components/atlas/activities/EssenciaisPromptEstruturadoActivity.tsx`, `src/components/atlas/activities/EssenciaisPromptInicialActivity.tsx` |
| `atlas-activity-raio-x-9d` | `src/components/atlas/activities/RaioX9DActivity.tsx` |
| `atlas-activity-service-blueprint` | — |
| `atlas-activity-swot-area-critica` | `src/components/atlas/activities/SwotAreaCriticaActivity.tsx` |
| `atlas-claim-event` | `src/pages/atlas/AtlasEnrollment.tsx` |
| `atlas-deliver-cartas-futuro` | — |
| `atlas-dia-output` | `src/components/atlas/dia-output/DayOutputPanel.tsx`, `src/lib/atlas/dia-output-sources.ts` |
| `atlas-enroll` | `src/pages/atlas/AtlasEnrollment.tsx` |
| `atlas-planejamento` | `src/components/atlas/planejamento/AtlasPlanejamentoPanel.tsx`, `src/lib/atlas/planejamento-sources.ts` |
| `atlas-save-profile` | `src/pages/atlas/EditarDadosPage.tsx` |
| `capture-lead` | — |
| `chat-triage-agent` | `src/hooks/useChatSuggestionAgent.ts` |
| `checkout-offer` | `src/hooks/useCheckout.ts` |
| `checkout-quote` | `src/hooks/useCheckout.ts` |
| `clicksign-extract-contract` | — |
| `clicksign-webhook` | — |
| `clint-mini-quiz-webhook` | `src/hooks/useMiniQuiz.ts` |
| `clint-poll` | — |
| `confirm-email-change` | `src/pages/ConfirmarEmail.tsx` |
| `core-add-leader-contact` | `src/hooks/core/useLeaderContacts.ts` |
| `core-analyze-document` | — |
| `core-analyze-imersao` | `src/hooks/core/useImersaoAnalise.ts` |
| `core-book-devolutiva` | `src/hooks/core/useCSAvailability.ts` |
| `core-book-dono-interview` | `src/hooks/core/useCSAvailability.ts` |
| `core-book-leader-interview` | `src/pages/core/PublicBookInterviewPage.tsx` |
| `core-classify-leader-pilar` | `src/hooks/core/useClassifyLeaderPilar.ts` |
| `core-compute-matriz` | `src/hooks/core/useMatrizDecisao.ts` |
| `core-conclude-doc-validation` | `src/hooks/core/useOnboardingDocuments.ts` |
| `core-confirm-imersao-docs` | `src/hooks/core/useLeaderContacts.ts` |
| `core-create-meeting` | `src/hooks/core/useCoreMeetings.ts` |
| `core-debug-fetch-transcript` | — |
| `core-delete-meeting` | `src/hooks/core/useCoreAgenda.ts`, `src/hooks/core/useCoreMeetings.ts`, `src/hooks/core/useLeaderContacts.ts` |
| `core-derive-signals` | — |
| `core-extract-interview` | `src/hooks/core/useCoreMeetings.ts` |
| `core-fetch-meeting-artifacts` | `src/hooks/core/useCoreMeetings.ts` |
| `core-generate-perfil-ideal` | `src/hooks/core/usePerfilIdeal.ts` |
| `core-get-booking` | `src/pages/core/PublicBookInterviewPage.tsx` |
| `core-get-cs-availability` | `src/hooks/core/useCSAvailability.ts`, `src/hooks/core/useCoreAgenda.ts` |
| `core-list-cs-calendar-events` | `src/hooks/core/useCoreAgenda.ts` |
| `core-manage-leader` | `src/hooks/core/useLeaderContacts.ts` |
| `core-move-document` | `src/hooks/core/useOnboardingDocuments.ts` |
| `core-poll-meeting-transcripts` | — |
| `core-promote-leader-contact` | `src/hooks/core/useLeaderContacts.ts` |
| `core-promote-leader-to-platform` | `src/hooks/core/useLeaderContacts.ts` |
| `core-reopen-document` | `src/hooks/core/useOnboardingDocuments.ts` |
| `core-reschedule-meeting` | `src/hooks/core/useCoreAgenda.ts` |
| `core-resend-leader-invite` | `src/hooks/core/useLeaderInviteStatus.ts` |
| `core-score-document` | `src/hooks/core/useOnboardingDocuments.ts` |
| `core-score-pilar` | — |
| `core-send-leader-invites` | `src/hooks/core/useLeaderContacts.ts` |
| `core-transfer-meeting` | `src/hooks/core/useCoreAgenda.ts` |
| `create-calendar-event` | `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/pages/admin/AdminCadastros.tsx`, `src/pages/admin/AdminCarteiras.tsx` |
| `create-monitoria-event` | — |
| `create-test-user` | — |
| `create-user` | `src/components/admin/CreateUserDialog.tsx`, `src/pages/admin/AdminEmpresas.tsx`, `src/pages/admin/AdminUsuarios.tsx` |
| `cs-invite-open` | — |
| `cs-send-client-invite` | `src/hooks/useClientInvites.ts` |
| `cs-validate-intake` | `src/hooks/useContactsIntake.ts` |
| `delete-calendar-event` | `src/components/admin/cliente360/AtribuirEquipeModal.tsx`, `src/pages/admin/AdminCarteiras.tsx` |
| `delete-company` | `src/pages/hub/tabs/UsuariosTab.tsx` |
| `delete-user` | `src/pages/admin/AdminUsuarios.tsx` |
| `extract-meeting-datetime` | — |
| `fetch-meeting-artifacts` | `src/components/meeting/MeetingArtifactsCard.tsx` |
| `generate-academia-ata` | `src/hooks/academia/useAcademiaAta.ts` |
| `generate-academia-relatorio` | `src/hooks/academia/useAcademiaRelatorio.ts` |
| `generate-ai-report` | `src/hooks/useReportGeneration.ts` |
| `generate-brand-audit-report` | `src/hooks/useBrandAudit.ts` |
| `generate-core-ata` | `src/hooks/core/useRegenerateCoreAta.ts` |
| `generate-core-blueprint` | — |
| `generate-core-diagnostico` | `src/components/core/diagnostico/DiagnosticoReportCard.tsx` |
| `generate-core-mapa-decisao` | `src/pages/core/engagements/fase3/PriorizacaoPage.tsx` |
| `generate-core-okr` | `src/components/core/ArquiteturaClienteView.tsx`, `src/pages/core/engagements/fase4/ArquiteturaPage.tsx` |
| `generate-core-pestel-completo` | — |
| `generate-core-plano-16-semanas` | `src/components/core/ArquiteturaClienteView.tsx`, `src/pages/core/engagements/fase4/ArquiteturaPage.tsx` |
| `generate-core-relatorio-evolucao` | `src/components/core/console/ConsoleFaseAcoes.tsx`, `src/pages/core/engagements/fase6/ControlePage.tsx` |
| `generate-core-relatorio-final` | `src/components/core/console/ConsoleFaseAcoes.tsx` |
| `generate-executive-report` | `src/hooks/useReportGeneration.ts` |
| `generate-implementation-timeline` | `src/hooks/useReportGeneration.ts` |
| `generate-meeting-ata` | `src/hooks/useSessionAtas.ts` |
| `generate-mini-quiz-gap-insights` | `src/components/mini-quiz/MiniDevolutiva.tsx` |
| `get-gcal-busy` | `src/hooks/useAggregatedAvailability.tsx` |
| `get-panda-video` | — |
| `google-calendar-auth` | `src/hooks/core/useConnectGoogleCalendar.ts` |
| `google-calendar-webhook` | — |
| `gsengage-sync` | — |
| `gsengage-webhook` | — |
| `invite-core-leader` | `src/hooks/core/useParticipants.ts` |
| `invite-user` | — |
| `list-course-videos` | `src/hooks/useCourseVideoCatalog.ts` |
| `maestro-activity-atrito-jornada` | `src/components/maestro/activities/AtritoJornadaActivity.tsx` |
| `maestro-activity-audit-10d` | `src/components/maestro/activities/BrandingAudit10DActivity.tsx` |
| `maestro-activity-blueprint-automacao` | `src/components/maestro/activities/BlueprintAutomacaoActivity.tsx` |
| `maestro-activity-brand-book` | `src/components/maestro/activities/BrandBookActivity.tsx` |
| `maestro-activity-brand-story` | `src/components/maestro/activities/BrandStoryActivity.tsx` |
| `maestro-activity-cac-ltv` | `src/components/maestro/activities/CacLtvActivity.tsx` |
| `maestro-activity-calendario-conteudo` | `src/components/maestro/activities/CalendarioConteudoActivity.tsx` |
| `maestro-activity-churn-retencao` | `src/components/maestro/activities/ChurnRetencaoActivity.tsx` |
| `maestro-activity-cinco-formas` | `src/components/maestro/activities/FiveFormsActivity.tsx` |
| `maestro-activity-eisenhower` | `src/components/maestro/activities/EisenhowerActivity.tsx` |
| `maestro-activity-golden-circle` | `src/components/maestro/activities/GoldenCircleActivity.tsx` |
| `maestro-activity-governanca-ia` | `src/components/maestro/activities/GovernancaIaActivity.tsx` |
| `maestro-activity-iceberg-mapping` | `src/components/maestro/activities/IcebergMappingActivity.tsx` |
| `maestro-activity-impacto-branding` | `src/components/maestro/activities/ImpactoBrandingActivity.tsx` |
| `maestro-activity-jornada-cliente` | `src/components/maestro/activities/JornadaClienteActivity.tsx` |
| `maestro-activity-mapa-consciencia` | `src/components/maestro/activities/MapaConscienciaActivity.tsx` |
| `maestro-activity-mapa-objecoes` | `src/components/maestro/activities/MapaObjecoesActivity.tsx` |
| `maestro-activity-maturidade-ia` | `src/components/maestro/activities/MaturidadeIaActivity.tsx` |
| `maestro-activity-mission` | `src/components/maestro/activities/GoldenCircleActivity.tsx`, `src/components/maestro/activities/MissionStatementActivity.tsx` |
| `maestro-activity-mkt-canais-midia` | `src/components/maestro/activities/CanaisMidiaActivity.tsx` |
| `maestro-activity-mkt-dashboard` | `src/components/maestro/activities/DashboardMktActivity.tsx` |
| `maestro-activity-mkt-diagnostico-empresario` | `src/components/maestro/activities/DiagnosticoEmpresarioActivity.tsx` |
| `maestro-activity-mkt-email-nutricao` | `src/components/maestro/activities/EmailNutricaoActivity.tsx` |
| `maestro-activity-mkt-ia-anuncios` | `src/components/maestro/activities/IaAnunciosActivity.tsx` |
| `maestro-activity-mkt-isca-digital` | `src/components/maestro/activities/IscaDigitalActivity.tsx` |
| `maestro-activity-mkt-stack-marketing` | `src/components/maestro/activities/StackMarketingActivity.tsx` |
| `maestro-activity-mkt-swot` | `src/components/maestro/activities/SwotMarketingActivity.tsx` |
| `maestro-activity-oferta-irresistivel` | `src/components/maestro/activities/OfertaIrresistivelActivity.tsx` |
| `maestro-activity-organograma` | `src/components/maestro/activities/OrganogramaActivity.tsx` |
| `maestro-activity-perfil-pessoal` | `src/components/maestro/activities/PerfilPessoalActivity.tsx` |
| `maestro-activity-persona` | `src/components/maestro/activities/PersonaActivity.tsx` |
| `maestro-activity-personalidade` | `src/components/maestro/activities/PersonalidadeActivity.tsx` |
| `maestro-activity-playbook-diagnostico` | `src/components/maestro/activities/PlaybookDiagnosticoActivity.tsx` |
| `maestro-activity-posicionamento` | `src/components/maestro/activities/PosicionamentoActivity.tsx` |
| `maestro-activity-prompt-estruturado` | `src/components/maestro/activities/PromptEstruturadoActivity.tsx` |
| `maestro-activity-prompt-initial` | `src/components/maestro/activities/PromptEstruturadoActivity.tsx`, `src/components/maestro/activities/PromptInicialActivity.tsx` |
| `maestro-activity-proxima-contratacao` | `src/components/maestro/activities/ProximaContratacaoActivity.tsx` |
| `maestro-activity-radar-gargalos` | `src/components/maestro/activities/RadarGargalosActivity.tsx` |
| `maestro-activity-raio-x-pipeline` | `src/components/maestro/activities/RaioXPipelineActivity.tsx` |
| `maestro-activity-regua-cadencia` | `src/components/maestro/activities/ReguaCadenciaActivity.tsx` |
| `maestro-activity-regua-pos-venda` | `src/components/maestro/activities/ReguaPosVendaActivity.tsx` |
| `maestro-activity-sla-mkt-vendas` | `src/components/maestro/activities/SlaMktVendasActivity.tsx` |
| `maestro-activity-time-comercial` | `src/components/maestro/activities/TimeComercialActivity.tsx` |
| `maestro-activity-tom-de-voz` | `src/components/maestro/activities/TomDeVozActivity.tsx` |
| `maestro-activity-touchpoints` | `src/components/maestro/activities/TouchpointsActivity.tsx` |
| `maestro-activity-valores` | `src/components/maestro/activities/GoldenCircleActivity.tsx`, `src/components/maestro/activities/ValuesActivity.tsx` |
| `maestro-activity-vendas-icp` | `src/components/maestro/activities/ICPActivity.tsx`, `src/pages/maestro/ScriptVendasPage.tsx` |
| `maestro-activity-vendas-script` | `src/components/maestro/activities/ScriptVendasActivity.tsx` |
| `maestro-activity-vendedor-ideal` | `src/components/maestro/activities/VendedorIdealActivity.tsx` |
| `maestro-activity-vision` | `src/components/maestro/activities/GoldenCircleActivity.tsx`, `src/components/maestro/activities/VisionStatementActivity.tsx` |
| `maestro-activity-zmot` | `src/components/maestro/activities/ZmotActivity.tsx` |
| `maestro-admin-grant` | `src/pages/maestro/admin/UsuariosAdminPage.tsx` |
| `maestro-admin-update-user` | `src/components/maestro/admin/MaestroUserList.tsx` |
| `maestro-checkin` | `src/hooks/maestro/useMaestroAccess.ts` |
| `maestro-enroll` | `src/pages/maestro/MaestroEnrollment.tsx` |
| `maestro-google-reviews-analyze` | `src/hooks/maestro/useGoogleReviewsAnalysis.ts` |
| `maestro-image-proxy` | — |
| `maestro-instagram-analyze` | `src/hooks/maestro/useInstagramAnalysis.ts` |
| `maestro-instagram-feedback` | `src/hooks/maestro/useInstagramAnalysis.ts` |
| `maestro-linkedin-analyze` | `src/hooks/maestro/useLinkedInAnalysis.ts` |
| `maestro-linkedin-feedback` | `src/hooks/maestro/useLinkedInAnalysis.ts` |
| `maestro-planejamento` | `src/components/maestro/planejamento/PlanejamentoPanel.tsx`, `src/lib/maestro/planejamento-sources.ts`, `src/pages/hub/tabs/atividades/MaestroViewer.tsx` |
| `maestro-playbook` | `src/components/maestro/playbook/PlaybookPanel.tsx`, `src/lib/maestro/playbook-sources.ts`, `src/pages/hub/tabs/atividades/MaestroViewer.tsx` |
| `maestro-tiktok-analyze` | `src/hooks/maestro/useTikTokAnalysis.ts` |
| `maestro-tiktok-feedback` | `src/hooks/maestro/useTikTokAnalysis.ts` |
| `maestro-validate-expectations` | `src/pages/maestro/OnboardingPage.tsx` |
| `maestro-validate-link` | `src/pages/atlas/AtlasEnrollment.tsx`, `src/pages/atlas/EditarDadosPage.tsx`, `src/pages/maestro/MaestroEnrollment.tsx`, `src/pages/salus/EditarDadosPage.tsx`, `src/pages/salus/SalusEnrollment.tsx` |
| `maestro-validate-main-product` | `src/components/shared/AddCompanyDialog.tsx`, `src/components/shared/NoCompanyDialog.tsx`, `src/pages/atlas/AtlasEnrollment.tsx`, `src/pages/atlas/EditarDadosPage.tsx`, `src/pages/maestro/MaestroEnrollment.tsx`, `src/pages/salus/EditarDadosPage.tsx`, `src/pages/salus/SalusEnrollment.tsx` |
| `maestro-validate-pain-points` | `src/pages/atlas/AtlasEnrollment.tsx`, `src/pages/atlas/EditarDadosPage.tsx`, `src/pages/maestro/MaestroEnrollment.tsx`, `src/pages/maestro/OnboardingPage.tsx`, `src/pages/salus/EditarDadosPage.tsx`, `src/pages/salus/SalusEnrollment.tsx` |
| `maestro-website-analyze` | `src/hooks/maestro/useWebsiteAnalysis.ts` |
| `maestro-website-feedback` | `src/hooks/maestro/useWebsiteAnalysis.ts` |
| `match-notify` | `src/hooks/match/useMatchInterests.ts` |
| `onboarding-form-context` | `src/pages/onboarding/OnboardingFormPage.tsx` |
| `onboarding-form-submit` | `src/pages/onboarding/OnboardingFormPage.tsx` |
| `onboarding-track` | — |
| `pagarme-create-order` | `src/hooks/useCheckout.ts` |
| `pagarme-order-status` | `src/hooks/useCheckout.ts` |
| `pagarme-webhook` | — |
| `register-company` | `src/pages/Cadastro.tsx` |
| `request-email-change` | `src/pages/Configuracoes.tsx` |
| `resend-webhook` | — |
| `reset-password` | `src/components/admin/EditUsuarioDialog.tsx` |
| `salus-activity-analise-vertical-horizontal` | — |
| `salus-activity-conexao-jtbd-blueprint` | — |
| `salus-activity-jtbd` | — |
| `salus-activity-matriz-bcg` | — |
| `salus-activity-matriz-valor` | — |
| `salus-activity-prompt-estruturado` | `src/components/salus/activities/EssenciaisPromptEstruturadoActivity.tsx` |
| `salus-activity-prompt-initial` | `src/components/salus/activities/EssenciaisPromptEstruturadoActivity.tsx`, `src/components/salus/activities/EssenciaisPromptInicialActivity.tsx` |
| `salus-activity-raio-x-9d` | `src/components/salus/activities/RaioX9DActivity.tsx` |
| `salus-activity-service-blueprint` | — |
| `salus-activity-swot-area-critica` | `src/components/salus/activities/SwotAreaCriticaActivity.tsx` |
| `salus-claim-event` | `src/pages/salus/SalusEnrollment.tsx` |
| `salus-deliver-cartas-futuro` | — |
| `salus-dia-output` | `src/components/salus/dia-output/DayOutputPanel.tsx`, `src/lib/salus/dia-output-sources.ts` |
| `salus-enroll` | `src/pages/salus/SalusEnrollment.tsx` |
| `salus-planejamento` | `src/components/salus/planejamento/SalusPlanejamentoPanel.tsx`, `src/lib/salus/planejamento-sources.ts` |
| `salus-save-profile` | `src/pages/salus/EditarDadosPage.tsx` |
| `seed-test-answers` | — |
| `submit-mini-quiz` | `src/hooks/useMiniQuiz.ts` |
| `sync-alpaclass` | — |
| `sync-panda-videos` | — |
| `track-mini-quiz-progress` | `src/hooks/useMiniQuiz.ts` |
| `turing-ai-reply` | `src/hooks/turing/useTuringMessages.ts` |
| `turing-assign-participants` | `src/hooks/turing/useTuringAdmin.ts` |
| `turing-event-lifecycle` | `src/hooks/turing/useTuringAdmin.ts` |
| `turing-tts-elevenlabs` | `supabase/functions/turing-ai-reply/index.ts` |
| `update-user-email` | `src/components/admin/EditUsuarioDialog.tsx` |
| `vanguard-impersonate` | `src/lib/impersonation.ts` |
| `vanguard-poll-meeting-transcripts` | — |
| `whatsapp-blast` | — |
| `whatsapp-webhook` | — |


### 15.3 Endpoints sem chamador no repo

Não significa morto: webhook de terceiro, cron, script manual ou chamada por URL montada em runtime não aparecem como `invoke("nome")`.
Serve como ponto de partida para limpeza.

| Endpoint | verify_jwt | Para que serve |
|---|---|---|
| `academia-fetch-meeting-artifacts` | false | Busca a transcrição de uma reunião da Academia no Google Meet e grava em `academia.meetings`. |
| `academia-poll-meeting-transcripts` | false | Cron de 5 em 5 minutos. Duas fases: 1. busca a transcrição das devolutivas que já aconteceram; 2. rascunha a ata das que ganharam transcrição e ainda não têm ata. |
| `atlas-activity-analise-vertical-horizontal` | false | Atlas — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 · Análise Vertical e Horizontal. |
| `atlas-activity-conexao-jtbd-blueprint` | false | Atlas — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. |
| `atlas-activity-jtbd` | false | Atlas — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions (contexto, tarefa funcional, resultado emocional+social) and we ask Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z" sentence and (b) analyze whether the user's… |
| `atlas-activity-matriz-valor` | false | Atlas — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 · Matriz de Valor Percebido. |
| `atlas-activity-service-blueprint` | false | Atlas — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. |
| `atlas-deliver-cartas-futuro` | false | Daily cron worker (configured in supabase/migrations/20260527160000_*.sql). |
| `capture-lead` | false | — |
| `clicksign-extract-contract` | false | Fase 3 da automação ClickSign: transforma o PDF assinado (bucket contratos-clicksign, gravado pela fase 2) em dados estruturados em `automations.clicksign_contract_data`. |
| `clicksign-webhook` | false | Receives ClickSign document events and persists every verified delivery to `automations.clicksign_events` via the `public.ingest_clicksign_event` RPC (the `automations` schema is deliberately NOT exposed on PostgREST). |
| `clint-poll` | false | Periodic job (triggered by pg_cron) that polls Clint's API for new deals since the last seen cursor and forwards each one to the comercial WhatsApp group via uazapi. |
| `core-analyze-document` | false | Phase 7 of the CORE diagnostic pipeline. Takes ONE document uploaded by the dono, asks the corresponding consultant agent (operacao / pessoas / gestao / receita / financeiro) to read it via Anthropic tool calling, and writes per-subcritério notas to… |
| `core-debug-fetch-transcript` | false | — |
| `core-derive-signals` | false | Deriva os sinais §A4-§A7 do CORE_Ref_Calculo.md a partir das entrevistas já extraídas (dono + líderes) e persiste no `core.matriz_decisao`. |
| `core-poll-meeting-transcripts` | false | Cron entry-point (every 5 min, configured in 20260521180000_core_meetings_transcript_polling.sql). |
| `core-score-pilar` | false | Phase 4 of the CORE Diagnostic Pipeline. Reads all interview extractions for a cycle, builds an evidence pack scoped to one pilar, asks the corresponding agent consultant to assign notes 1-5 per subcritério per respondent, persists to core.subcriterio_scores. |
| `create-monitoria-event` | — | — |
| `create-test-user` | false | — |
| `cs-invite-open` | false | — |
| `extract-meeting-datetime` | — | — |
| `generate-core-blueprint` | false | Agent — Blueprint da Área CORE (Fase 4, por pilar). |
| `generate-core-pestel-completo` | false | Agent — Análise PESTEL Completa (Fase 7 — Consolidação). |
| `get-panda-video` | false | — |
| `google-calendar-webhook` | — | — |
| `gsengage-sync` | false | Periodic job (pg_cron) that bridges Clint → GS Engage (AI SDR): |
| `gsengage-webhook` | false | Receives GS Engage (AI SDR) events and mirrors them onto the Clint card in the IA GROWTH pipeline, so the comercial team tracks AI progress on the board they already use. |
| `invite-user` | false | — |
| `maestro-image-proxy` | false | — |
| `onboarding-track` | false | Pixel de rastreio do e-mail de onboarding (fase 4): o e-mail com o magic link embute &lt;img src=".../onboarding-track?l=&lt;link_id>">; quando o cliente abre o e-mail, o client de e-mail busca a imagem e este endpoint enfileira a notificação `email_visualizado`… |
| `pagarme-webhook` | false | Webhook da pagar.me — é aqui que uma compra vira acesso. |
| `resend-webhook` | false | — |
| `salus-activity-analise-vertical-horizontal` | false | Salus — Dia 3, Bloco 1 (Finanças do Empresário), Ferramenta 2 · Análise Vertical e Horizontal. |
| `salus-activity-conexao-jtbd-blueprint` | false | Salus — Dia 1, Bloco 4 · Conexão JTBD × Service Blueprint. |
| `salus-activity-jtbd` | false | Salus — Dia 1, Bloco 4 · JTBD do Cliente. The user supplies 3 dimensions (contexto, tarefa funcional, resultado emocional+social) and we ask Anthropic to (a) compose the canonical "Quando X, eu quero Y, para Z" sentence and (b) analyze whether the user's… |
| `salus-activity-matriz-bcg` | false | Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta · Matriz BCG / Portfólio em 4 Quadrantes. |
| `salus-activity-matriz-valor` | false | Salus — Dia 3, Bloco 2 (Precificação Estratégica), Ferramenta 2 · Matriz de Valor Percebido. |
| `salus-activity-service-blueprint` | false | Salus — Dia 1, Bloco 4 · Service Blueprint da Jornada-Chave. |
| `salus-deliver-cartas-futuro` | false | Daily cron worker (configured in supabase/migrations/20260527160000_*.sql). |
| `seed-test-answers` | false | — |
| `sync-alpaclass` | false | — |
| `sync-panda-videos` | false | — |
| `vanguard-poll-meeting-transcripts` | false | Cron entry-point (every 5 min, configured in 20260531010000_vanguard_transcript_polling.sql). |
| `whatsapp-blast` | false | — |
| `whatsapp-webhook` | false | — |

