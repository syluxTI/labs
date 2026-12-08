# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev              # Dev server at http://localhost:8080
npm run build            # Production build (vite build, SWC transpiles TS — no tsc)
npm run build:dev        # Dev build (--mode development)
npm run lint             # ESLint
npm run typecheck        # tsc -b — o typecheck REAL (nunca `npx tsc --noEmit`: a raiz não checa nada)
npm run test             # Run all tests (vitest)
npm run test:watch       # Tests in watch mode
npm run test:coverage    # Tests with V8 coverage
npx vitest run src/lib/__tests__/utils.test.ts  # Run a single test file
npm run entregaveis:montar   # regera public/academia/entregaveis/*.html a partir de pages/*.html
./scripts/progresso.sh log "<rótulo>" "<mensagem>"   # registre marcos curtos em pt-BR (o usuário acompanha em ./scripts/acompanhar.sh)
```

## Architecture

Multi-role SaaS platform (BRL Vanguard) for business maturity diagnostics built with React 18 + TypeScript + Vite, backed by Supabase (Auth, PostgreSQL, Edge Functions).

### Roles & Portals

Five roles (`admin`, `director`, `consultant`, `cs`, `client`) with three layout shells in `src/components/layout/` routing to separate portals. Auth state and role checks live in `src/contexts/AuthContext.tsx`. Pages are in `src/pages/` with admin and consultant subdirectories.

### Core Business Logic

`src/lib/vanguard-methodology.ts` — the maturity analysis engine:
- 5 pillars: Pessoas, Financeiro, Vendas, Processos, Marketing
- 4 maturity stages: Sobrevivencia → Intuicao → Estruturacao → Escala
- Likert 1-5 scoring with evidence validation — high scores (>=4) without evidence are downgraded to 3
- Pareto Priority Index: `(5 - score) * impact` for bottleneck identification
- Both adjusted and brute scores are calculated and compared

### Data Flow

Components → custom hooks (`src/hooks/`) → TanStack React Query → Supabase client (`src/integrations/supabase/`). Static diagnostic question definitions live in `src/data/`. Client-side state (onboarding, diagnostic progress, planning) is managed via `src/contexts/ClientContext.tsx`.

### Diagnostic System

6 diagnostics (Compliance, Pessoas, Financeiro, Vendas, Processos, Marketing) organized hierarchically: Diagnostico → BlocoPergunta → Pergunta, with MaterialSolicitado for evidence. Question types include: `escala`, `escolha_unica`, `escolha_multipla`, `texto`, `numero`, `moeda`, `percentual`, `sim_nao`, `sim_nao_explicar`, `lista`, `tabela`, `funnel`, `journey_stages`/`jornada`, `ferramentas_area`/`tools_by_area`, `mapeamento_areas`.

### UI Stack

shadcn/ui (Radix primitives) + Tailwind CSS with a custom design system. Theme uses CSS variables defined in `src/index.css` with pillar-specific colors (estrategia, pessoas, lideranca, receita, processos, marketing, financeiro) and status colors (pending, completed, blocked, active). Dark mode via class toggle. The `@/` path alias maps to `./src/`.

### Estados de carregamento — skeleton, nunca "Carregando..."

**Todo componente que mostra conteúdo vindo do banco renderiza um skeleton com a FORMA do conteúdo enquanto a query não resolve.** Isso vale para componentes novos também — é a regra padrão da UI, não um extra.

Proibido no lugar do conteúdo: o texto "Carregando...", um spinner solto, `return null` (faz a tela saltar quando o dado chega) e renderizar a lista vazia como se não houvesse nada.

As composições prontas estão em `src/components/shared/Skeletons.tsx` — use-as em vez de montar `Array.from(...).map(<Skeleton/>)` à mão:

| Componente | Para |
| --- | --- |
| `SkeletonLines` | parágrafo, descrição, legenda |
| `SkeletonRows` | lista ou linhas de tabela |
| `SkeletonCards` | grade de cards (`columns` 1–4; um `grid-cols-*` no `className` descarta o preset, para grade fixa) |
| `SkeletonChat` | histórico de mensagens (bolhas alternadas) |
| `SkeletonFields` | formulário / selects de diálogo |
| `SkeletonChips` | etiquetas, badges, contadores |
| `SkeletonText` | um valor inline (número, subtítulo) |

Todas aceitam `className` e `label` (o que o leitor de tela anuncia; o default é "Carregando"). O skeleton deve ter mais ou menos a altura e a contagem do conteúdo real — um `h-40` onde vem um card de 40px faz a tela pular do mesmo jeito.

**Spinner continua certo para progresso de uma ação**: salvar, subir arquivo, gerar relatório, carregar áudio/PDF, e dentro de botões (`<Loader2 className="animate-spin" />`). Ali não existe forma a imitar — o que importa é "estou trabalhando".

### Supabase

- **Client:** `src/integrations/supabase/client.ts` is auto-generated with hardcoded Supabase URL and anon key — do not edit manually.
- **Types:** `src/integrations/supabase/types.ts` is auto-generated from the database schema — do not edit manually.
- **Migrations:** `supabase/migrations/` contains SQL migration files with timestamp-based naming. RBAC is implemented via a `user_roles` table with `has_role()` and `is_internal_staff()` helper functions. The DB schema defines more granular roles than the frontend uses (adds `manager`, `commercial`, `marketing`, `financial`).
- **Edge Functions:** 12 Deno-based functions in `supabase/functions/` (user CRUD, calendar integration, AI report generation, lead capture, etc.). They use the Supabase admin client and import from `https://esm.sh/`.

## Entregáveis da Academia — páginas HTML dentro do `main`

Os entregáveis não baixam mais PDF: cada um abre **dentro do `<main>`** da Academia, sem rota — a maioria como página HTML num iframe, e Demonstrações Financeiras como componente React (ver abaixo). `PainelEntregavel` monta num portal no `body` e mede o `<main>` via o contexto `AreaPrincipal`; a coreografia de expandir e fechar é GSAP, carregado em chunk próprio só quando o painel abre.

As páginas são **apps standalone** (CSS global em `:root` e `*`, `100vh`, `position: fixed`, `window.print`, `contenteditable`, listeners globais) e por isso rodam num **iframe**, não inline — embutidas direto, os estilos delas vazariam para a plataforma inteira e o `100vh`/`sticky` brigaria com o shell.

- **Fonte:** `pages/*.html` (editável à mão). **Gerado:** `public/academia/entregaveis/<slug>.html`, por `npm run entregaveis:montar` (`scripts/montar-entregaveis.mjs`). Nunca edite o arquivo de `public/` à mão: rode o script. Ele falha de propósito quando uma troca esperada não é encontrada na fonte, para a remoção de dado mocado não sumir em silêncio depois de um update da página.
- **Login e persistência:** `public/academia/entregaveis/ponte.js`, injetado no `<head>` de cada página. Troca `localStorage`, `window.storage` e `window.claude.use("user" | "db" | "downloads")` por postMessage com o pai, que grava em `academia.entregavel_dados` (um jsonb por `matricula_id` + `entregavel_id`). Não há segundo login: identidade e permissão vêm da sessão BRL Labs.
- As páginas foram escritas para o runtime de Artifacts do Claude, então o shim precisa imitar aquele contrato **exatamente**. Em especial o `db` devolve um snapshot (`snap.exists`, `snap.data()`, e `q.docs` / `q.empty` na coleção); devolver o objeto cru faz o Plano Estratégico cair no modo "salvo neste navegador" e avisar o aluno que os dados podem se perder.
- O script de cada página é adiado (`type="text/brl-adiado"`) e só roda quando a ponte o reinjeta: depois de a sessão chegar **e depois do `DOMContentLoaded`**. O `postMessage` do pai pode chegar antes de o `<body>` terminar de ser parseado, e aí os scripts adiados ainda não estão no DOM — o sintoma é a página abrir completamente vazia.
- Um entregável pode ter `pagina` (iframe), `componente` (React nativo), `anexos` (download) ou nada. Hoje `playbook-comercial` é componente mais o .docx do modelo, `calendario-editorial` tem página e um PDF, `demonstracoes-financeiras` é componente, e `diagnostico-final` não tem conteúdo. `temConteudo()` em `src/data/academia/entregaveis.ts` é o que decide se o cartão abre.
- O cartão (`CartaoEntregavel`) tem um botão **Abrir link** em verde claro (tokens `--academia-verde-claro*` em `src/index.css`) que chama o mesmo `abrir()` do cartão: expande o painel na própria página, não abre aba nova.

### Indicadores Comerciais — o playbook deixou de ter planilha

`playbook-comercial` abre o painel de indicadores do funil (`src/components/academia/entregaveis/comercial/`), que substituiu o anexo `.xlsx`. O `.docx` do modelo de playbook continua como anexo.

- **Portado de uma planilha**, não inventado: a fonte é `pages/planilha-indicadores-comerciais.xlsx` (abas Configurações, Lançamentos SDR/Closer e os painéis SDR, Closer e Geral). `src/lib/academia/comercial/engine.ts` reproduz as fórmulas — `NETWORKDAYS` com feriados, os `SUMIFS` por pessoa dentro do mês, as taxas do funil e a tendência (`realizado ÷ dias decorridos × dias do mês`). `__tests__/engine.test.ts` trava os números contra os da planilha.
- **É um playground, não um registro**: o estado vive só em memória (`useState`), começa com os dados de exemplo da planilha e se perde ao fechar o painel. Não há tabela, RPC nem `localStorage` — de propósito. Se um dia virar acompanhamento de verdade, o caminho é o schema `entregaveis`, como as outras três páginas.
- **Taxas sobre os totais, nunca média das pessoas**: é o que a planilha faz na linha TOTAL DO TIME, e inverter isso muda o número.
- **Ligações não são degrau do funil.** São esforço (2.174 ligações para 249 leads no exemplo); como degrau, a barra estoura o trilho e a conversão não quer dizer nada. A planilha também não calcula conversão para elas.
- **Animações:** GSAP (revelar seções, flash das células recalculadas via `--cx-flash`) e anime.js v5 (contadores dos KPIs, stagger das linhas, barras do funil, traço do gráfico de ritmo). Tudo passa por `semMovimento()` e por `import()` dinâmico.
- **O cabeçalho é estático de propósito.** Teve um campo de partículas em three.js e manchas de aurora animadas por GSAP; os dois saíram a pedido. O que sobrou de `.cx-aurora` é só o degradê parado, que dá profundidade à faixa sem mover nada atrás do título. Com isso o three.js deixou de ser importado em qualquer lugar do `src/` e sumiu do build — a dependência continua no `package.json` sem uso.
- **CSS:** `comercial.css`, toda regra sob `.cx-app`, tokens `--cx-*` mapeados para os da plataforma — mesmo contrato do `demonstracoes.css`.

### Demonstrações Financeiras — o único entregável que NÃO é iframe

É o Questionário de Demonstrações Financeiras (porte do projeto `qadf`), componente React de verdade: `src/components/academia/entregaveis/demonstracoes/` (`Questionario` + `Tabela`, `Painel`, `graficos`, `ImportarDre`, `ui`) sobre `src/lib/academia/demonstracoes/` (`engine`, `importaDre`, `lerPdf`, `salvador`). `PainelEntregavel` carrega por `lazy()` pelo mapa `CONTEUDOS`, e com `componente` ele desliga a ponte, o `entregavel_dados` e o skeleton do iframe.

- **Por que não iframe:** a página não é um app de Artifacts com `localStorage` e script inline, é código nosso. Sem iframe ela usa a sessão, o tema e o React Query da plataforma direto — e o custo é ter de escopar o CSS.
- **Layout de palco duplo:** `.df-palco` é um grid de duas colunas — `Lancamentos` (a coluna sticky onde se digita) e o `<main>` com as análises. Os dois NÃO se fundem: desde `Tabela.tsx` ser só leitura, campo nenhum vive dentro de tabela de análise; quem digita é só o dock. Abaixo de 1180px o dock vira uma faixa sticky no topo, recolhível pela chave.
- **O dock segue a leitura:** um IntersectionObserver nas `section[id^='df-']` guarda a seção visível (`ABA_DA_SECAO`) e troca a aba do dock para o grupo que alimenta aquela análise — Balanço, DRE ou Orçamento. Clicar numa aba FIXA a escolha (`abaFixada`) e aparece o link "Acompanhar a seção que estou lendo" para voltar ao automático.
- **Ligação nos dois sentidos:** cada `<tr>` de conta leva `data-conta`; clicar nela abre a aba certa e põe o foco no campo (`data-input`), e focar um campo faz as linhas daquela conta pulsarem nas tabelas. É o que substitui ter o input dentro da tabela.
- **Animações (`animacoes.ts`, GSAP sob demanda):** `usePulsoDosCalculos` compara o mapa de valores entre renders e anima só as células que mudaram (`--df-flash`), `realcaConta` faz o eco da linha (`--df-eco`), `useRevelarSecoes` revela as seções ao entrar na viewport, `useAurora` move as manchas do cabeçalho em loop lento e `useEntradaDasLinhas` dá o stagger na troca de aba. Tudo passa por `semMovimento()` (`prefers-reduced-motion`) e pelo mesmo `import("gsap")` já usado no `PainelEntregavel`. Não há three.js aqui: o peso não se pagaria num entregável.
- **CSS:** `demonstracoes.css`, toda regra sob `.df-app`, tokens próprios renomeados para `--df-*` e mapeados para os tokens da plataforma (`--background`, `--card`, `--brl-primary`, `--brl-band`...). Os nomes do projeto original (`--muted`, `--accent`) colidiam com o design system e por isso não ficaram. O container é o `.df-app` (`height: 100%; overflow-y: auto`), e é nele que o `sticky` da navegação e do dock se ancora; `--df-altura` (um ResizeObserver em `useAlturaDoPalco`) é o que limita a altura do dock, porque `100vh` aqui mediria a janela, não o `<main>` da Academia. A navegação de seções é `scrollIntoView`, não `href="#id"`, que mudaria a rota do SPA.
- **O que ficou de fora do porte:** todo o lado admin do `qadf` (login próprio, cadastro de empresas, acompanhamento, CSV) e o fluxo de enviar/reabrir o questionário, que só fazia sentido com um admin para reabrir. Sobra o preenchimento do cliente, salvo sozinho.
- **Salvamento:** `criaSalvador` (fora do React) agenda a gravação 800 ms depois da última tecla, serializa uma gravação por vez e tenta de novo em 5 s quando falha; o estado dele aparece na navegação ("Salvando…", "Salvo às HH:MM"). Carga por `useDemonstracoes` (React Query, `staleTime: Infinity`); leitura que falha **não** abre o questionário, para o autosave não gravar um estado vazio em cima do que estava salvo.
- **Importar DRE (PDF):** o PDF é lido no navegador (`pdfjs-dist` por import dinâmico, como em `PosicionadorNome`) e não sai da máquina. `importaDre.ts` não toca no DOM — é o lugar de mexer na leitura das linhas e na apuração.
- **A DFC é pelo MÉTODO DIRETO (CPC 03 (R2), item 18a).** `dfcVals()` deriva as classes brutas pelo caminho do item 19(b), ajustando a DRE pela variação da conta patrimonial: recebimentos de clientes = `rb − Δclientes`; pagamentos a fornecedores = `−(cmv + Δestoques) + Δfornecedores`; despesas operacionais = `−desp − ΔoutAC + ΔoutPC`; tributos = `−ded + Δobrig`. Soma tudo em `CGO` (caixa gerado pelas operações) e só então entram juros recebidos/pagos e IR, em linhas próprias, como no exemplo da norma e no item 34A.
  - **A conciliação não é opcional.** O item 20A obriga quem usa o método direto a publicar a conciliação entre lucro líquido e FCO — é a tabela `CONC` / `tConc()`, que é o antigo método indireto. `dfcVals().conc` **tem de ser igual** a `.FCO`; há teste para isso, e a álgebra garante (os termos se cancelam exatamente). Mexer em uma das pontas sem mexer na outra quebra a demonstração.
  - **Limite conhecido do plano de contas:** sem conta separada de juros a pagar e de IR a recolher, essas duas linhas saem pelo valor de competência da DRE, e o que foi provisionado e não pago fica dentro de Δobrig/ΔoutPC. O mesmo vale para os impostos sobre vendas, que dividem linha com as obrigações trabalhistas. A página diz isso ao aluno em vez de fingir precisão.

### Schema `entregaveis` — armazenamento relacional, sem localStorage

Plano Estratégico, Organograma e o Questionário de Demonstrações Financeiras **não usam `localStorage`**. Elas gravam em tabelas relacionais do schema `entregaveis`, ancoradas em `user_id` (`auth.users`), com `company_id` resolvido por `entregaveis.minha_empresa()` a partir de `shared.users_companies`.

- **Tabelas:** `plano_estrategico` + `plano_swot|objetivos|metas|pendencias|acoes|meses`; `organograma` + `organograma_marcacoes|areas|pessoas|nos`; `demonstracoes` + `demonstracoes_saldos|textos`. Enums em vez de texto livre onde a página já usava slugs (`swot_quadrante`, `plano_kpi`, `plano_origem`, `plano_prioridade`, `maturidade`, `org_grupo`, `org_no_kind`). Em `demonstracoes_saldos` cada linha é uma conta do plano fixo do engine, com `ano0`, `ano1` e (nas contas da DRE) `orcado`, guardados como TEXTO: é o que a pessoa digitou, e normalizar para número apagaria o que ela vê na tela ao recarregar.
- **RLS:** só existe policy de SELECT (a própria linha, ou staff interno via `entregaveis.pode_ver_tudo()`). **Não há policy de insert, update ou delete**: toda escrita passa pelas funções `entregaveis.salvar_*`, que são `security definer` e usam `auth.uid()`. Um cliente não consegue escrever na linha de outro nem forjando o `plano_id`.
- **Transporte:** `ler_<pagina>()` devolve um jsonb com o formato exato do objeto de estado que a página já usava, e `salvar_<pagina>(p jsonb)` faz upsert do cabeçalho mais delete+insert das filhas numa transação. O jsonb é só a fronteira da API; o dado em repouso é relacional e consultável.
- **Páginas:** marcadas com `modo: "relacional"` em `scripts/montar-entregaveis.mjs`, o que injeta `window.BRL_MODO="relacional"` (desliga o atalho de storage da ponte) e o `tema-academia.css`. Elas falam com `window.BRL_DADOS.carregar() / .salvar() / .salvarAgora()`, que a ponte traduz em mensagens `ler`/`salvar` para o pai, e o pai chama a RPC via `useEntregavelRelacional`.
- **Páginas que seguem no modelo de documento:** Plano de Negócios e Calendário Editorial continuam em `academia.entregavel_dados` (um jsonb por matrícula). Nada delas vai para o `localStorage` também: a ponte guarda em memória e persiste no banco.
- **Demonstrações Financeiras não passa pela ponte:** sendo componente React, ela chama `academia.ler_demonstracoes` / `academia.salvar_demonstracoes` direto pelo client (`useDemonstracoes`), sem `rpcsDoEntregavel` e sem `useEntregavelRelacional`.

**Passo manual em produção, fácil de esquecer:** schema novo precisa ser exposto no PostgREST. O `config.toml` já lista `entregaveis` (vale para a stack local), mas **em produção é preciso adicionar `entregaveis` em Dashboard › Settings › API › Exposed schemas**. Sem isso, toda chamada volta `PGRST106`. É também por isso que a API pública sai por cascas em `academia` (`20261203100000_entregaveis_rpcs_via_academia.sql`), que é um schema já exposto.

### Design system das páginas (`tema-academia.css`)

Folha única em `public/academia/entregaveis/tema-academia.css`, carregada depois do `<style>` de cada página para ganhar na cascata. Define os tokens `--ae-*` (espelho dos tokens de `.academia-theme` em `src/index.css`), a Sora servida de `/fonts/`, e estiliza elementos crus (`input`, `select`, `table`, `button`, `h1..h4`) — o que só é seguro porque cada página roda isolada no seu iframe. As páginas foram **mapeadas, não reescritas**: o `:root` de cada uma aponta para os tokens do tema, e o CSS que já existia obedece. Utilitárias: `ae-vidro`, `ae-stepper`, `ae-stepper-item`, `ae-progresso`, `ae-ajuda`, `ae-exemplo`, `ae-num`, `ae-faixa`.

Claro e escuro vêm do atributo `data-tema` que a ponte põe no `<html>` do iframe, a partir do tema resolvido da plataforma.

## Testing

Tests use Vitest + React Testing Library with JSDOM environment. Test files go in `__tests__/` directories alongside their source. Coverage targets business-critical code: `src/lib/`, `src/data/`, `src/hooks/`, `src/contexts/`. The `src/components/ui/` directory is excluded from coverage.

See `docs/testing.md` for the test pyramid, shared utilities in `src/test/utils.tsx` (`renderWithProviders`, factories), and the triage rubric for augmenting weak tests.

## TypeScript

The project uses loose TypeScript settings (`strictNullChecks: false`, `noImplicitAny: false`). Type checking is **not** part of the build pipeline — SWC transpiles without type-checking, so `npm run build` passing says nothing about types.

**Use `npm run typecheck` (`tsc -b`). Do NOT use `npx tsc --noEmit`.**

The root `tsconfig.json` is solution-style: `"files": []` plus references to `tsconfig.app.json` / `tsconfig.node.json`. A bare `npx tsc --noEmit` therefore compiles **zero files**, prints nothing and exits 0 — it looks like a clean typecheck and checks nothing. `tsc -b` follows the references and is the real check (`npx tsc --noEmit -p tsconfig.app.json` also works, app-only).

There is a **large pre-existing backlog** (~1040 errors as of 2026-08-04, mostly `src/App.tsx`, admin panels and generated Supabase table typings), so `npm run typecheck` exits non-zero on a clean tree — it is not a green/red gate today. To check whether *your* change added errors, filter to the files you touched:

```bash
npm run typecheck 2>&1 | grep -E "caminho/do/seu/arquivo|outro/arquivo"
```

The real regression nets are `npm run test` (vitest — the PDF render tests catch runtime breakage that types would have caught) and `npm run lint`.

## Texto gerado por IA — nunca travessão

Toda chamada a um modelo (edge functions e prompts que o aluno copia no front) leva a regra de estilo da BRL Labs: **nenhum travessão (" — ") ou meia-risca em texto produzido por IA**. Não escreva a regra à mão em cada prompt: passe o `system` por `comRegrasDeEstilo()` de `supabase/functions/_shared/estilo-ia.ts` (os helpers `anthropic-tool` e `parse-ai-json` já fazem isso e ainda passam o resultado por `semTravessao()`, a rede de segurança que troca o que escapou por vírgula). No front, `src/lib/ia/estilo-ia.ts` faz o mesmo para `PromptBlock` e a Biblioteca de Prompts. Function nova que chama a API sem o helper deve usar `system: comRegrasDeEstilo(...)`.

## Language

The application UI and data are in Brazilian Portuguese. Code identifiers, comments, and commit messages may mix Portuguese and English.

## Local Supabase stack

Full local stack (Postgres + Auth + Edge Functions + Studio) runs in Docker via the Supabase CLI. Use this when iterating on edge functions or migrations — avoids breaking production and avoids the "CORS error" masquerade you get when calling a missing/misconfigured prod function.

```bash
npm run supabase:start    # first run pulls ~3GB of images; later runs take ~20s
npm run supabase:status   # URLs + keys
npm run supabase:stop     # tears down containers
npm run supabase:reset    # wipes local db + reapplies every migration
```

The three `src/integrations/supabase/*.ts` client files prefer `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` when present (from `.env.local`), falling back to the BRL-Labs production URL/key. To point the frontend at the local stack, copy `.env.local.example` → `.env.local`, paste the local anon key from `supabase:status`, and restart Vite.

Edge functions run automatically inside `supabase start`. For Anthropic-backed functions, put `ANTHROPIC_API_KEY=...` in **`supabase/functions/.env`** before invoking them.

The filename matters and the failure is silent: the CLI (v2.98) loads only `supabase/functions/.env` into the edge-runtime container — **`.env.local` is ignored**, and the function just reports the key as missing. The env is read at `supabase start`, so after editing it you need a full `npx supabase stop && npm run supabase:start` — restarting the container alone doesn't pick it up.

Same restart rule for **adding a new edge function**: the routing table is built from `config.toml` at `supabase start`, so a brand-new function answers `404 Function not found` until the stack is fully restarted (`docker restart` of the runtime is not enough).

**Editing an EXISTING function** has the inverse rule: a pooled worker may keep serving the old module from cache (the symptom is the old behavior persisting across invocations, e.g. a zod limit you just changed still firing). `docker restart supabase_edge_runtime_blrufsaciiefiujeeifn` is enough — no full stack restart needed.

Edge functions are **outside `npm run typecheck`** (`tsconfig.app.json` includes only `src`). To type-check one, use `deno check supabase/functions/<name>/index.ts` — it catches real errors the runtime doesn't, e.g. passing a `db: { schema: "..." }` client where a helper expects the default-schema type. Note that `maestro-playbook` / `maestro-planejamento` currently fail `deno check` on an unrelated dependency (`npm:openai` types inside `@supabase/functions-js`).

When adding a new edge function, add a `[functions.<name>] verify_jwt = false` entry to `supabase/config.toml` — the maestro functions all verify the bearer token themselves in-function because the Supabase gateway can't verify the ES256 user JWTs. Missing this entry surfaces as a "CORS error" in the browser (the gateway rejects the request before the function's CORS headers are attached).

Deploy a specific function to production explicitly with `npm run deploy:functions -- <name>`; don't rely on a git push to deploy edge-function code.

## Agendas (Vanguard + CORE) e Google Calendar

- Every meeting event is created by the Workspace service account (`ti@brleducacao.com.br`, `_shared/google-workspace.ts`); consultants are only **attendees**. Vanguard → `create-calendar-event`; CORE → `core-create-meeting` / `core-reschedule-meeting` / `core-transfer-meeting`.
- **Gestores da consultoria** (`shared.consultoria_gestores`) are invited to every Vanguard and CORE meeting. Any code that builds an attendee list must pass it through `withGestores` (`_shared/consultoria-gestores.ts`). Marking/unmarking goes through the `consultoria-gestores` function (admin), which also syncs future events with `sendUpdates=none`.
- Bulk move of a person's future meetings: `transfer-agendas` (admin; dry-run first, then only the previewed `ids`). UI: "Transferir agendas futuras" in `AdminConsultantPanel`.
- Vanguard Agenda (`ConsultorAgenda`): CS, consultant and admin schedule (Nova reunião → `assign-consultant` with `company_id`), reschedule (`assign-consultant` with `cancel_session_id`, moves the same row) and cancel (`cancel-consulting-session`). The role list lives in `_shared/vanguard-reunioes.ts`. Cancelling deletes the Google event and moves the company's `journey_status` back from "…scheduled" to "…awaiting/pending schedule" for that meeting (`jornadaAposCancelar`), so the client can book again.
- The local stack has no `GOOGLE_WORKSPACE_REFRESH_TOKEN`, so Google steps fail by design — test DB paths with meetings that have no `google_calendar_event_id`.
- The organizer account (owner of `GOOGLE_WORKSPACE_REFRESH_TOKEN`) is the inbox that receives every invite, Meet link, recording and transcript notice, and the Drive that holds them. To change it: `docs/google-workspace-conta-organizadora.md` (scopes, `scripts/gerar-token-workspace.mjs`, `core-debug-fetch-transcript` `{"mode":"whoami"}`, and what breaks for meetings the previous account created).
- No local `deno`: `docker run --rm -v "$PWD":/app:ro -w /app denoland/deno:alpine-2.1.4 deno check --no-lock supabase/functions/<name>/index.ts` (`--no-lock`: the repo lockfile is v5, newer than Deno 2.1). Same for `deno test`.

## Vanguard — chat da equipe e saída de alguém da equipe

- **The Vanguard client chat belongs to the whole team** (like CORE since BRL-348): Inbox "Todas"/"Não lidas", the new-message toast, the red dots and the Notificações chat card cover every company, not just the logged-in person's portfolio. Only the "Inbox" filter stays portfolio + `chat_participants`. Previews come from the RPC `vanguard_chat_inbox` (one row per company — fetching every message hits PostgREST's 1000-row cap). Don't re-scope alerts to `company_team_members`: swapping the principal consultant used to hide the conversation from whoever was talking to the client.
- **A consultant's Vanguard portfolio is derived from `consulting_sessions.consultant_id`** (Empresas list, Admin › Carteiras), plus `company_team_members` role `consultant` in the consultant's list. Nothing may leave a company with nobody: removing a team member (Hub › Usuários › Equipe › lixeira) opens `HerancaResponsabilidadesDialog`, which moves future meetings via `transfer-agendas` and then calls `delete-user` with `successorId` → `offboard_staff_user(p_user_id, p_successor_id)` hands portfolio, Vanguard meeting history, chat recipient, CORE engagement/active cycles, Academia CS and open tasks to the successor (it refuses without one when there is something to inherit). People who already left (no staff role, or `profiles.is_active = false`) and still hold companies show up in the notice at the top of Admin › Carteiras (`responsabilidades_pendentes` / `reatribuir_responsabilidades`).

## BRL Match PWA (`/m`)

Installable mobile app for Match — and the source of the Match web's screens (see below). Separate Vite entry: `m.html` → `src/match-app/` (own router with basename `/m`, own manifest `public/m/manifest.webmanifest` and service worker `public/m/sw.js`, scope `/m/`). Guide: `docs/Match/pwa.md`.

- The entry file must NOT be `match.html` — Vite and Netlify serve `/match` from `match.html` ("clean URLs") and the PWA would replace the Match web app. Routing: `public/_redirects` (`/m/* → /m.html`) and the `matchPwaRoutes` plugin in `vite.config.ts` for dev/preview.
- Reuses `src/hooks/match/*`; import hooks from their files, not the `@/hooks/match` barrel (keeps admin code out of the PWA bundle). `clsx`/`tailwind-merge` have their own manual chunk — otherwise `clsx` lands in the recharts chunk and every page downloads recharts + @xyflow.
- DB enforces Match access since `20261019120000`: a RESTRICTIVE policy (`shared.has_product_access(uid,'match')`) on every `match.*` table except `branding`, plus the `match-dm`/`match-vanguard` buckets.
- Push: `_shared/match-push.ts` (npm:web-push, VAPID secrets `MATCH_VAPID_*`), sent by `match-notify` and `match-dm-notify`. Headless Playwright can't test push in the default (incognito) context — use `launchPersistentContext`.
- Local test users: `scripts/seed-match-pwa-teste.sql` (A/B matchable, C onboarding, D no access; contacts `@example.invalid`).
- **The Match web (`/match`) renders the PWA's own screens** (`src/match-app/screens/*`), so a change there changes both products. Screens never hard-code a path: they ask `useMatchNav()` (`src/match-app/lib/nav.tsx`) — `PWA_NAV` is the default (`/descobrir`, `/conversas/:id`…), `MatchLayout` provides `WEB_NAV` (`/match`, `/match/mensagens/:id`…). Use `platform` (`"pwa" | "web"`) for the few differences (push/install items, sign-out target, "Clique"/"Toque").
- Web shell: `MatchSidebar` (desktop; icons only between 768–1024px) + `MatchBottomNav` (phone, main tabs only) + `MatchChatDock` (desktop chat mini-windows, LinkedIn-style; `MatchWebNavProvider` sets `nav.openThread` so every "open chat" goes through `useGoToThread()` and lands in a window instead of navigating). Skip/undo (`match.swipes`) is PWA-only: the web Descobrir is a grid with Ver perfil / Dar Match and `useDiscover({ ignorePasses: true })`. Desktop pages wrap a screen in `MatchColumn` (`src/pages/match/MatchWebScreens.tsx`); Descobrir has its own desktop grid (`MatchDescobrir.tsx`) and Conversas a split view. Screen heights use `min-h-[var(--match-screen-min,100dvh)]` / `h-[var(--match-screen-full,100dvh)]` — the PWA falls back to the viewport, the web layout measures its content area into `--match-main-h`.
- Admin pages (`/match/admin/*`) keep their own components; the full profile editor (`MatchProfileEditor`, sector/tags/program for staff) lives only in admin.
- Sectors & interests (guide: `docs/Match/interesses-e-avisos.md`): the company sets its own sector (`profiles.industry_id`, client-editable) and interest sectors (`match.profile_interest_sectors`) in onboarding step 3, in Editar perfil › Setor e interesses, or via `SectorsPrompt` (shown once to pre-existing profiles). First publish with a sector → trigger `match.kick_new_company_alerts` (vault `match_alerts_secret`) → `match-interest-alerts` (push + WhatsApp with the buttons Match / Recomendar / Ignorar, `sendWhatsAppMenu`). Clicks come back through the uazapi instance webhook to `match-whatsapp-webhook` (button id `brlmatch:<m|r|i>:<alert id>`): Match → `_shared/match-send.ts` (same as `match-notify`), Recomendar → replies with a link to Indicações (`/m/perfil/indicacoes?indicar=<company>`), Ignorar → `ignored_at` (leaves the Descobrir top).
- Match WhatsApp (`_shared/match-whatsapp.ts`): every Match WhatsApp notice (`match-send`, `register-company` referral, `match-interest-alerts`) goes through the uazapi instance the admin picks in Match › Configurações › WhatsApp (`match.whatsapp_settings` → `public.whatsapp_instances`; edge function `match-whatsapp-settings` also registers instances, the webhook and sends a test). No instance chosen → WhatsApp off (`skipped_not_configured`). Never use `whatsapp_instances.limit(1)` for Match — that picked a 503ing instance and broke the notices from Jul–Oct 2026.

## Production mirror (`infra/prod-mirror/`)

A second, isolated Supabase stack (project_id `brllabs-prod-mirror`, ports 554xx — API :55421, DB :55422, Studio :55423) holding a restored dump of production plus the Storage files. Driven by `npm run mirror -- dump|up|restore|storage|status|down`; the front points to it only via `npm run dev:mirror` (:8081). Plain `npm run dev` keeps pointing at production. Full guide: `infra/prod-mirror/README.md`.

`restore --dev` / `storage --dev` load the same dump into the **dev** stack instead (data only — schema stays from migrations; a preflight aborts on any table/column drift; the previous dev data is backed up to `dumps/dev-backup-*`). After that, the dev DB holds real customer data and `npm run supabase:reset` wipes it. After restarting the dev stack, run `npm run mirror -- protect --dev` (the prod DNS sinkhole lives in the containers).

- Prod runs newer Auth/Storage than the CLI default, so their internal tables have extra columns; the dev stack pins prod's versions in `supabase/.temp/gotrue-version` / `storage-version` (gitignored). The preflight reports this as `auth.*`/`storage.*` drift.
- Prod has legacy rows violating `NOT VALID` CHECK constraints (e.g. `companies_cnpj_format_chk`); both restore paths drop those constraints for the load and re-add them `NOT VALID` in the same transaction (`sql/notvalid-*.sql`).
- Prod-only tables in `quarantine` (manual backups from data fixes) are skipped by `restore --dev`.

- It holds **real customer data** — `infra/prod-mirror/{.env,dumps,storage-cache}` are gitignored; never copy them out.
- `restore` neutralizes everything that could act on prod: unschedules cron, skips the `pg_net` queue, disables HTTP-calling triggers (listed in `mirror_meta.disabled_triggers`), and sinkholes the prod host inside the db/edge containers. Keep those steps when changing the scripts.
- The standard `supabase db dump` skips `auth`/`storage` schemas; `dump` also runs `db dump -s auth,storage` and `sql/platform_extras.py` turns it into guarded create-if-missing statements for their policies (e.g. the hand-made `core-documents` bucket policies) and project triggers on `auth.users`.
- Prod credentials: either `npx supabase login` (dump uses a temporary login role via a prod-linked workdir `infra/prod-mirror/.prod-link/`, kept separate so neither the repo nor the mirror workdir is linked to prod; service_role comes from `projects api-keys`) or URL+password in `infra/prod-mirror/.env`.

## Auth config — never `supabase config push`

**Do not run `supabase config push` against prod.** It pushes the *entire* `supabase/config.toml` to the linked project, and the `[auth]` block here holds **local-dev values** — `site_url = "http://localhost:8080"`, localhost `additional_redirect_urls`, `enable_confirmations = false`. A wholesale push would overwrite prod's `site_url` with localhost and **break every password-reset / magic-link email**. The CLI (v2.98) has no `--dry-run` to preview the diff.

`config.toml` is the **local stack** config (and the written source-of-truth for the intended policy). The GitHub integration deploys migrations + edge functions on merge but does **not** apply this `[auth]` block. Production auth settings (password min length / requirements, Leaked Password Protection, `jwt_expiry`, refresh-token rotation, rate limits) are applied via the **Dashboard** (Authentication) or the **Management API** (`PATCH /v1/projects/{ref}/config/auth` with surgical fields) — never `config push`. Read current state with `GET .../config/auth` or `get_advisors(security)`.

The BRL-183 password policy (min 10 chars, complexity, common/leaked/personal blocklists, HIBP) is enforced in prod by the **edge functions** (`supabase/functions/_shared/password.ts`) regardless of the GoTrue config — that layer is the real gate; `config.toml` / the dashboard toggle are defense-in-depth.

## Migrations — production deploy policy

**Default path: merge to `main`.** Production schema changes should normally reach prod by merging the migration file into `main` — the Supabase↔GitHub integration applies it on merge. This keeps the prod migration-history table in sync with the repo.

**Never apply a migration directly to production (`supabase db push`, or any direct DDL / SQL-editor change against project `blrufsaciiefiujeeifn`) without ALWAYS asking the user first and getting an explicit yes.** Direct pushes are allowed, but only as a deliberate, user-approved action — never automatically or on your own initiative. Before pushing, warn that bypassing `main` can make the prod migration-history table diverge from the repo (after which `supabase db push` aborts with `Remote migration versions not found in local migrations directory` until the history is repaired).

Workflow for a schema change:
1. Add the migration file under `supabase/migrations/` and test it locally (`npm run supabase:reset` replays everything from scratch — the real correctness check).
2. _(Optional)_ Open a PR; validate on the Supabase preview branch the integration creates.
3. Merge to `main` → the migration is applied to prod automatically. Confirm with `npx supabase migration list --linked` (Local and Remote columns should match).

`supabase db push` against a **local stack** or a **preview branch** (`--db-url <branch-pooler-url>`) is fine to run freely. Against the linked **prod** project, only after the explicit confirmation described above.
