# Maestro › Métricas

Aba do Maestro que conecta a conta de mídia da empresa (Meta Business, Google Ads ou Google Analytics GA4), importa os últimos 7/30/90 dias e cruza com o que o aluno declarou nas atividades (Dashboard de Marketing, CAC e LTV, churn).

## Fluxo

1. **Escolha da plataforma** (`MetricasPanel` › `PlatformPicker`): três cards; cada pessoa tem no máximo uma conexão por plataforma.
2. **SSO** (`ConnectCard`): aviso para entrar com a conta que administra o Business Suite / Workspace da empresa, não a pessoal. O botão chama `maestro-metrics-oauth` (POST) e abre a `auth_url` num popup.
3. **Callback**: a plataforma volta no GET de `maestro-metrics-oauth`, que troca o código por tokens, descobre as contas/propriedades, grava `maestro.metric_connections` + `metric_connection_secrets` e redireciona para `/maestro/metricas/callback`. Se a autorização não enxerga nenhuma conta, a conexão nasce `needs_account` e a UI pede para entrar com a conta certa.
4. **Importação**: `maestro-metrics-sync` (POST `{connectionId, accountId?, days?}`) lê a plataforma, normaliza para `MetricSnapshot` (`src/lib/maestro/metricas.ts`) e grava em `maestro.metric_snapshots`.
5. **Dashboard cruzado**: KPIs, série diária (`MetricasChart`, recharts sob demanda), campanhas/canais e a tabela "Plataforma × Maestro" com os insights de `crossAnalyze` (determinístico, sem IA).
6. **IA do Maestro**: o último snapshot de cada plataforma do workspace entra no contexto das gerações (ver abaixo).

## Onde a IA usa os números

`supabase/functions/_shared/maestro-metrics-context.ts` lê o último snapshot de cada plataforma do workspace (`fetchMetricsContext(userClient, workspaceIds, companyId)`), respeitando a RLS e o escopo da empresa ativa (conexões sem `company_id` valem para qualquer empresa), e devolve um bloco de texto (`describeSnapshot`) com tráfego, investimento, leads, compras, receita, ROAS, período anterior, campanhas e plataformas. Snapshot importado há mais de 45 dias vai marcado como desatualizado.

| Function | Como entra |
| --- | --- |
| `maestro-planejamento` | Seção "Metricas reais das plataformas conectadas" no payload das três chamadas; regra `METRICS_PROMPT_RULE` no `BASE_RULES` (baseline dos KPIs = número real). |
| `maestro-playbook` | Mesma seção no frame e no capítulo 2 (Marketing); regra nas `SHARED_RULES`. |
| `maestro-activity-mkt-dashboard` | Payload vira "declarado × real"; `cpl_atual` e `gargalo_confirmado` com os números reais. |
| `maestro-activity-cac-ltv` | CAC real da mídia paga (investimento da plataforma ÷ compras) ao lado do declarado. |
| `maestro-activity-mkt-canais-midia` | Alocação de orçamento parte das campanhas/plataformas que já convertem. |

Sem plataforma conectada, o bloco diz "(nenhuma plataforma de midia conectada)" e a regra manda não inventar número de plataforma. A lista do que o front mostra está em `METRICS_CONSUMERS` (`src/lib/maestro/metricas.ts`).

## Sincronização automática

`maestro-metrics-sync` tem um modo cron: corpo vazio com `Authorization: Bearer <MAESTRO_METRICS_CRON_SECRET>` (ou a service role) reimporta 30 dias de todas as conexões `connected` com conta escolhida. A migration `20261111120000_maestro_metricas_sync_semanal.sql` agenda o job `maestro-metrics-sync-weekly` (segunda 06:00 UTC) lendo o secret do vault `maestro_metrics_cron_secret`. Pré-requisitos em prod: o secret no vault **e** em `supabase secrets set MAESTRO_METRICS_CRON_SECRET=...`; sem eles o job responde 401 e nada acontece.

## O que é lido

| Plataforma | Fonte | Totais |
| --- | --- | --- |
| Meta | `act_<id>/insights` (Marketing API v26) | spend, impressions, clicks, inline_link_clicks, reach, leads (lead / mensagem iniciada / contato), conversas, visitas à página, compras e valor; por campanha (`level=campaign`, com objetivo) e por plataforma (`breakdowns=publisher_platform`) |
| Google Ads | `googleAds:search` (GAQL v18) | cost, impressions, clicks, conversions, conversions_value; por campanha |
| GA4 | `runReport` (Data API v1beta) | sessions, totalUsers, keyEvents, engagementRate, purchaseRevenue; por canal |

## Segredos (supabase secrets)

| Nome | Para quê |
| --- | --- |
| `META_APP_ID`, `META_APP_SECRET` | App do Meta for Developers com produto **Marketing API** e Login do Facebook. Redirect URI: `https://<projeto>.supabase.co/functions/v1/maestro-metrics-oauth`. Escopos: `ads_read`, `business_management`, `read_insights` (precisam de App Review para contas fora do app). |
| `METRICS_GOOGLE_CLIENT_ID`, `METRICS_GOOGLE_CLIENT_SECRET` | OAuth client (tipo Web) **externo** no Google Cloud, separado do client do Calendar (que é interno ao Workspace). Mesmo redirect URI acima. APIs habilitadas: Google Ads API, Google Analytics Data API, Google Analytics Admin API. |
| `GOOGLE_ADS_DEVELOPER_TOKEN` | Developer token da conta MCC da BRL (Google Ads › Central de API). Sem ele o Google Ads não lista nem lê contas. |

Sem o segredo, o POST de `maestro-metrics-oauth` devolve 503 com a mensagem "integração ainda não configurada", e a UI mostra esse texto.

## Tokens

- Meta: token de longa duração (~60 dias). `maestro-metrics-sync` troca por um novo (`fb_exchange_token` com o próprio token de longa duração) quando faltam menos de 10 dias para vencer; com a sincronização semanal, a conexão se mantém sozinha. Se a troca falhar e o token já venceu, a conexão vira `expired` e a UI pede reconexão.
- Google: refresh token (`access_type=offline`, `prompt=consent`); `maestro-metrics-sync` renova quando faltam menos de 2 minutos para vencer.
- `metric_connection_secrets` tem RLS ligada sem policy: só a service_role lê.

## Local

As functions precisam dos segredos em `supabase/functions/.env` e de um redirect URI local (`http://127.0.0.1:54321/functions/v1/maestro-metrics-oauth`) cadastrado nos apps. Como as plataformas exigem HTTPS no Meta, o fluxo completo costuma só funcionar em produção; a migração e a UI (estados vazio/needs_account/expired) testam-se localmente.
