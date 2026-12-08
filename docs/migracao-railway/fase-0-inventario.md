# Migração para o Railway: inventário da Fase 0

Levantado em 25/11/2026, para quem vai executar as Fases 1 a 5. Tudo o que veio
de produção foi lido uma vez, só leitura, e congelado em arquivos; nada aqui
exige acessar a produção de novo, a não ser os itens marcados **[pessoa]**, que
dependem de alguém com acesso ao painel.

Números de referência da produção: banco de 1,7 GB; 1.224 usuários (0
identidades OAuth); 2.380 arquivos (855 MB) em 18 buckets; 12 jobs no pg_cron; 6
segredos no vault; 19 tabelas no realtime; 235 edge functions publicadas.
Extensões: `citext`, `pg_cron`, `pg_net`, `pg_stat_statements`, `pgcrypto`,
`supabase_vault`, `uuid-ossp`. Versões: Postgres `supabase/postgres`
**17.6.1.063**, GoTrue **v2.197.0**, Storage **v1.80.2**. A chave pública do
front é a anon legada (JWT HS256); os tokens de usuário são ES256.

Contagens por bucket e por coluna marcadas com "(dev)" vêm do banco de dev, que
tem os dados de produção de 16/10/2026: servem de ordem de grandeza, não de
número exato.

---

## 1. Segredos das edge functions

O código lê 86 nomes por `Deno.env.get` (mais 1 na função `turing-transcribe`,
que só existia em produção). A produção tem 38 cadastrados, dos quais 7 a
própria plataforma injeta. Legenda: **Prod** = cadastrado em produção;
**Plat.** = fornecido pela plataforma Supabase; **Padrão** = o código tem valor
de reserva quando o segredo falta.

| Segredo | Prod | Plat. | Padrão no código | Quem lê / observação |
|---|---|---|---|---|
| `ACADEMIA_POLL_CRON_SECRET` | sim | não | não | `academia-poll-meeting-transcripts`; mesmo valor do vault `academia_poll_cron_secret` |
| `ALPACLASS_API_KEY` | sim | não | não | `list-course-videos`, `sync-alpaclass` |
| `ANTHROPIC_API_KEY` | sim | não | não | funções de IA (`atlas-*`, `maestro-*`, `academia-importar-diagnostico`...) e reserva das `salus-*` |
| `ANTHROPIC_API_KEY_SALUS` | não | não | sim: cai em `ANTHROPIC_API_KEY` | 12 funções `salus-*` |
| `APIFY_API_TOKEN` | sim | não | não | `maestro-*-analyze`, `maestro-validate-link` |
| `APP_SECRET` | não | não | sim: só é lido se faltar `WHATSAPP_APP_SECRET` (cadastrado) | `whatsapp-webhook` |
| `ATLAS_DELIVER_CARTAS_CRON_SECRET` | não | não | **não** | `atlas-deliver-cartas-futuro` (ver 1.1) |
| `ATLAS_EMAIL_FROM` | não | não | sim: `CORE_EMAIL_FROM`, depois remetente fixo | `atlas-deliver-cartas-futuro` |
| `BRL_EDU_EMAIL_FROM` | não | não | sim: `noreply@mail.brleducacao.com.br` | `_shared/*-email.ts`, `cs-send-client-invite` |
| `CLICKSIGN_EXTRACT_CRON_SECRET` | sim | não | não | `clicksign-extract-contract`; mesmo valor do vault |
| `CLICKSIGN_WEBHOOK_SECRET` | sim | não | não | `clicksign-webhook` (HMAC) |
| `CLINT_API_KEY` | sim | não | não | `clint-poll`, `gsengage-sync`, `gsengage-webhook`, `whatsapp-webhook` |
| `CLINT_MINI_QUIZ_WEBHOOK_URL` | não | não | sim: URL fixa do webhook do Clint | `clint-mini-quiz-webhook` |
| `CLINT_POLL_CRON_SECRET` | sim | não | não | `clint-poll`; mesmo valor do vault |
| `CLINT_SALUS_ORIGIN_ID` | não | não | sim: UUID fixo | `whatsapp-webhook` |
| `CLINT_SALUS_STAGE_LABEL` | não | não | sim: `NOVO LEAD` | `whatsapp-webhook` |
| `CLINT_TARGET_GROUP_JID` | não | não | sim: grupo fixo | `clint-poll` |
| `CLINT_WHATSAPP_INSTANCE_NAME` | não | não | sim: `Comercial - Automação` | `clint-poll` |
| `COMPANY_EMAIL_FROM` | não | não | sim: remetente fixo | `_shared/match-send.ts`, `core-*-leader*`, `cs-validate-intake`, `register-company` |
| `CONSULTORIA_RESEND_API_KEY` | sim | não | não (reserva: `RESEND_API_KEY`, não cadastrada) | todo e-mail enviado pelo Resend |
| `CORE_EMAIL_FROM` | não | não | sim: remetente fixo | `core-*-leader*`, `*-deliver-cartas-futuro` |
| `CORE_POLL_CRON_SECRET` | sim | não | não | `core-poll-meeting-transcripts`, `vanguard-poll-meeting-transcripts`, `core-analyze-*`, `core-compute-matriz`, `generate-core-*`, `core-backfill-transcript` |
| `DEFAULT_CS_USER_ID` | não | não | sim: UUID fixo | `register-company` |
| `ELEVENLABS_API_KEY` | sim | não | não | `turing-tts-elevenlabs` |
| `ENVIRONMENT` | não | não | sim: `production` | `_shared/sentry.ts` |
| `FOCUS_AGOSTO_EDGE` | não | não | sim: `mm_lite` | `whatsapp-blast` |
| `FOCUS_AGOSTO_HEADER_IMAGE` | não | não | sim: `${SUPABASE_URL}/storage/v1/object/public/whatsapp-media/...` | `whatsapp-blast` |
| `FOCUS_VIDEO_DEPOIMENTO` | não | não | sim: base de mídia (ver `WHATSAPP_MEDIA_BASE`) | `whatsapp-webhook` |
| `FOCUS_VIDEO_RAVELL` | não | não | sim: base de mídia | `whatsapp-webhook` |
| `GEMINI_API_KEY` | não | não | **não** | `extract-meeting-datetime` (ver 1.1) |
| `GOOGLE_ADS_DEVELOPER_TOKEN` | não | não | **não** | `_shared/maestro-metrics.ts` (ver 1.1) |
| `GOOGLE_CLIENT_ID` | sim | não | não | `_shared/google-workspace.ts`, `_shared/gcal-busy.ts`, `google-calendar-auth`, `core-list-cs-calendar-events` |
| `GOOGLE_CLIENT_SECRET` | sim | não | não | idem |
| `GOOGLE_WORKSPACE_REFRESH_TOKEN` | sim | não | não | `_shared/google-workspace.ts` (todas as agendas) |
| `GSENGAGE_API_KEY` | sim | não | não | `gsengage-sync`, `gsengage-webhook` |
| `GSENGAGE_RESPONSIBLE_ID` | não | não | sim: opcional | `gsengage-sync` |
| `GSENGAGE_SYNC_CRON_SECRET` | sim | não | não | `gsengage-sync`; mesmo valor do vault |
| `GSENGAGE_WEBHOOK_SECRET` | sim | não | não | `gsengage-webhook` |
| `LINK_TURBO` | não | não | sim: `https://brleducacao.com.br/turbo/` | `whatsapp-webhook` |
| `MAESTRO_METRICS_CRON_SECRET` | não | não | **não** | `maestro-metrics-sync` (ver 1.1) |
| `MARKITDOWN_SERVICE_SECRET` | não | não | opcional (só vale com a URL) | `core-analyze-document` |
| `MARKITDOWN_SERVICE_URL` | não | não | sim: sem ela, a conversão é pulada | `core-analyze-document` |
| `MATCH_ALERTS_SECRET` | não | não | **não** (`""` recusa toda chamada) | `match-interest-alerts` (ver 1.1) |
| `MATCH_EMAIL_FROM` | não | não | sim: `COMPANY_EMAIL_FROM`, depois fixo | `_shared/match-send.ts`, `register-company` |
| `MATCH_VAPID_PRIVATE_KEY` | não | não | **não** | `_shared/match-push.ts` (ver 1.1) |
| `MATCH_VAPID_PUBLIC_KEY` | não | não | **não** | idem |
| `MATCH_VAPID_SUBJECT` | não | não | sim: `https://brllabs.com.br` | idem |
| `MATCH_WHATSAPP_WEBHOOK_URL` | não | não | sim: `${SUPABASE_URL}/functions/v1/match-whatsapp-webhook` | `_shared/match-whatsapp.ts` |
| `META_APP_ID` | não | não | **não** | `maestro-metrics-oauth`, `_shared/maestro-metrics.ts` (ver 1.1) |
| `META_APP_SECRET` | não | não | **não** | idem |
| `METRICS_GOOGLE_CLIENT_ID` | não | não | **não** | idem |
| `METRICS_GOOGLE_CLIENT_SECRET` | não | não | **não** | idem |
| `PAGARME_API_URL` | não | não | sim: API oficial | `pagarme-create-order`, `pagarme-webhook` |
| `PAGARME_SECRET_KEY` | sim | não | não | idem |
| `PAGARME_WEBHOOK_PASSWORD` | sim | não | não | `pagarme-webhook` (Basic) |
| `PAGARME_WEBHOOK_SECRET` | não | não | opcional: alternativa HMAC ao Basic, que está cadastrado | `pagarme-webhook` |
| `PAGARME_WEBHOOK_USER` | sim | não | não | `pagarme-webhook` (Basic) |
| `PANDA_API_KEY` | sim | não | não | `get-panda-video`, `list-course-videos`, `sync-panda-videos` |
| `PUBLIC_APP_URL` | não | não | sim: `SITE_URL`, depois `https://brllabs.com.br` | links de e-mail (16 arquivos; corrigido na revisão, eram 12) |
| `RESEND_API_KEY` | não | não | não precisa: reserva de `CONSULTORIA_RESEND_API_KEY` | idem |
| `RESEND_WEBHOOK_SECRET` | não | não | **não** (sem ele, aceita sem checar assinatura) | `resend-webhook` (ver 1.1) |
| `SALUS_AGOSTO_HEADER_IMAGE` | não | não | sim: `${SUPABASE_URL}/storage/v1/object/public/whatsapp-media/...` | `whatsapp-blast` |
| `SALUS_DELIVER_CARTAS_CRON_SECRET` | não | não | **não** | `salus-deliver-cartas-futuro` (ver 1.1) |
| `SALUS_EMAIL_FROM` | não | não | sim: `CORE_EMAIL_FROM`, depois fixo | `salus-deliver-cartas-futuro` |
| `SENTRY_DSN` | não | não | **não** | `_shared/sentry.ts` (ver 1.1) |
| `SITE_URL` | não | não | sim: `https://brllabs.com.br`; em `invite-core-leader` e `core-promote-leader-contact` é `""` e o convite cai no `site_url` do Auth | links de e-mail |
| `SUPABASE_ANON_KEY` | sim | **sim** | não | quase todas |
| `SUPABASE_SERVICE_ROLE_KEY` | sim | **sim** | não | quase todas |
| `SUPABASE_URL` | sim | **sim** | não | quase todas; também monta links públicos (ver seção 5.5) |
| `TEMPLATE_LANG_FOCUS_AGOSTO` | não | não | sim: `pt_BR` | `whatsapp-blast` |
| `TEMPLATE_LANG_SALUS_AGOSTO` | não | não | sim: `pt_BR` | `whatsapp-blast` |
| `TEMPLATE_NAME` | sim | não | sim: `salus_sao_paulo_junho` | `whatsapp-blast` |
| `TEMPLATE_NAME_FOCUS_AGOSTO` | não | não | sim: `focus_ago` | `whatsapp-blast` |
| `TEMPLATE_NAME_SALUS_AGOSTO` | não | não | sim: `salus_agosto` | `whatsapp-blast` |
| `VANGUARD_CHAT_EMAIL_CRON_SECRET` | não | não | **não** | `vanguard-chat-email-notify` (ver 1.1) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | não | não | n/a | só nos testes `*/index.test.ts`; não roda no servidor |
| `VITE_SUPABASE_URL` | não | não | n/a | idem |
| `WHATSAPP_ACCESS_TOKEN` | não | não | não precisa: reserva de `WHATSAPP_TOKEN` (cadastrado) | `_shared/whatsapp.ts` |
| `WHATSAPP_APP_SECRET` | sim | não | não | `whatsapp-webhook` (assinatura da Meta) |
| `WHATSAPP_BLAST_TOKEN` | sim | não | não | `whatsapp-blast` |
| `WHATSAPP_GRAPH_VERSION` | não | não | sim: `v21.0` | `_shared/whatsapp.ts` |
| `WHATSAPP_MEDIA_BASE` | não | não | sim: `${SUPABASE_URL}/storage/v1/object/public/whatsapp-media` | `whatsapp-webhook` |
| `WHATSAPP_PHONE_NUMBER_ID` | sim | não | não | `_shared/whatsapp.ts` |
| `WHATSAPP_TEMPLATE_LANG` | não | não | sim: `pt_BR` | `_shared/whatsapp.ts`, `whatsapp-blast` |
| `WHATSAPP_TOKEN` | sim | não | não | `_shared/whatsapp.ts` |
| `WHATSAPP_VERIFY_TOKEN` | sim | não | não | `whatsapp-webhook` (desafio GET da Meta) |
| `OPENAI_API_KEY` | não | não | **não** | `turing-transcribe`, função que só existia em produção (ver 1.1) |

### 1.1 Lidos sem cadastro e sem padrão: o que está desligado hoje

Não é erro da migração: é o estado atual da produção. A conclusão vem da
leitura do código; onde diz "provável", confirme no log da função antes de
decidir.

| Segredo(s) faltando | Função | Efeito em produção hoje |
|---|---|---|
| `VANGUARD_CHAT_EMAIL_CRON_SECRET` | `vanguard-chat-email-notify` | O job `vanguard-chat-aviso-email-5min` roda a cada 5 min e a função responde 401, a não ser que o valor no vault seja a própria service role. Provável: o aviso por e-mail de mensagem não lida do chat Vanguard nunca saiu. A migration `20261028130000` já avisa: "o job roda, mas não envia nada". |
| `MAESTRO_METRICS_CRON_SECRET` | `maestro-metrics-sync` | Mesmo caso no job semanal `maestro-metrics-sync-weekly` (segunda, 06:00 UTC). A sincronização disparada pelo app, com o token do usuário, não depende dele. |
| `META_APP_ID`, `META_APP_SECRET`, `METRICS_GOOGLE_CLIENT_ID`, `METRICS_GOOGLE_CLIENT_SECRET`, `GOOGLE_ADS_DEVELOPER_TOKEN` | `maestro-metrics-oauth`, `_shared/maestro-metrics.ts` | Maestro › Métricas: conectar Meta Ads, GA4 ou Google Ads não abre (sem URL de autorização ou erro "não configurado"). O recurso inteiro está desligado; por isso o job semanal também não teria o que sincronizar. |
| `MATCH_ALERTS_SECRET` | `match-interest-alerts` | Toda chamada recebe 401 (`secretEquals` recusa segredo vazio). Os avisos de "empresa nova do seu interesse" e de produto novo (push + WhatsApp com botões) não saem. |
| `MATCH_VAPID_PUBLIC_KEY`, `MATCH_VAPID_PRIVATE_KEY` | `_shared/match-push.ts` (`match-notify`, `match-dm-notify`) | Push do Match não sai: `ensureVapid()` devolve `false` e a função segue sem push. |
| `ATLAS_DELIVER_CARTAS_CRON_SECRET`, `SALUS_DELIVER_CARTAS_CRON_SECRET` | `atlas-deliver-cartas-futuro`, `salus-deliver-cartas-futuro` | Não há job no cron de produção para elas e o segredo não existe: as cartas para o futuro agendadas só saem com chamada manual usando a service role. |
| `GEMINI_API_KEY` | `extract-meeting-datetime` | Chama a Gemini com `key=undefined` e falha. Nenhum código do repo chama essa função. |
| `OPENAI_API_KEY` | `turing-transcribe` | Responde "OPENAI_API_KEY not configured". Nenhum chamador no repo. |
| `SENTRY_DSN` | `_shared/sentry.ts` | Sentry desligado em todas as edge functions. O cadastrado é `VITE_SENTRY_DSN`, que nenhuma função lê: provável nome trocado. |
| `RESEND_WEBHOOK_SECRET` | `resend-webhook` | Não desliga recurso, abre brecha: aceita qualquer POST sem verificar a assinatura Svix (o README da função pede o segredo antes de ir ao ar). |
| `MARKITDOWN_SERVICE_URL` / `_SECRET` | `core-analyze-document` | Conversão por serviço externo pulada, degradação prevista no código. A função está sem chamador ativo (migration `20260724130000`). |

**Regra para o Railway:** cadastrar exatamente os mesmos nomes e valores de
hoje, nenhum a mais. Cadastrar qualquer um dos segredos acima liga um recurso
que hoje está desligado, e isso muda o comportamento para cliente. É decisão
separada (seção 6), fora da migração.

### 1.2 Cadastrados em produção que o código não lê

| Segredo | Observação |
|---|---|
| `CLAUDE_DIGEST_PROBE` | sem uso no repo; parece resto de teste |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | sem uso; as agendas usam o refresh token da conta organizadora (`GOOGLE_WORKSPACE_REFRESH_TOKEN`) |
| `LINK_INSCRICAO` | sem uso; o código lê `LINK_TURBO` (que não está cadastrado e cai no padrão) |
| `VITE_SENTRY_DSN` | sem uso nas funções; o front lê essa variável no build do Netlify, não dos segredos das funções |
| `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS` | da plataforma; o código não lê nenhum dos quatro |

Para o Railway, o mínimo a recriar são os 27 cadastrados que o código lê (os
31 nossos menos os 4 acima) mais os 3 da plataforma que o código lê
(`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), que lá
passam a ser variáveis nossas.

---

## 2. O que só existe no painel do Supabase (exportar à mão) [pessoa]

Nada disto vem no dump do banco. O `supabase/config.toml` do repo tem valores
de **dev local** (`site_url = http://localhost:8080`, confirmação de e-mail
desligada): não serve de fonte para produção. Leitura recomendada:
`GET https://api.supabase.com/v1/projects/blrufsaciiefiujeeifn/config/auth`
(Management API, só leitura) e salvar o JSON **fora do repo**, junto com prints
das telas abaixo.

### 2.1 Auth

- [ ] **URL Configuration:** `site_url` e a lista de redirect URLs
      (`uri_allow_list`). O front continua em `brllabs.com.br`, mas a lista
      precisa ir inteira para o GoTrue do Railway.
- [ ] **Sessões e JWT:** expiração do JWT (`jwt_exp`), rotação de refresh token
      ligada e intervalo de reuso, limite de tempo e inatividade de sessão,
      sessão única por usuário.
- [ ] **Política de senha:** tamanho mínimo, caracteres exigidos, proteção de
      senha vazada (HIBP). Lembrete: a política BRL-183 é aplicada de verdade
      nas edge functions (`_shared/password.ts`); a do GoTrue é a segunda
      camada.
- [ ] **Limites (rate limits):** e-mails por hora, login/cadastro, verificação
      de OTP, refresh de token, SMS/anônimo se houver.
- [ ] **Provedor de e-mail:** cadastro aberto ou fechado, confirmação de
      e-mail, troca de e-mail segura, validade e tamanho do OTP, frequência
      mínima entre e-mails.
- [ ] **Provedores externos:** confirmar que nenhum está ligado (0 identidades
      OAuth em produção).
- [ ] **MFA, CAPTCHA e Auth Hooks:** anotar se algum está configurado.
- [ ] **SMTP:** host, porta, usuário, remetente e nome. A senha do SMTP não
      volta pela API: buscar na origem (provável Resend) ou gerar nova.
- [ ] **Templates de e-mail:** os 6 (convite, confirmação, recuperação, magic
      link, troca de e-mail, reautenticação), corpo e assunto. No GoTrue
      self-hosted, cada template é lido de uma URL (`GOTRUE_MAILER_TEMPLATES_*`),
      então os HTML vão precisar de um endereço próprio.

### 2.2 JWT e chaves de assinatura

- [ ] **Segredo JWT legado (HS256).** Copiar do painel (JWT Keys › Legacy JWT
      Secret). É ele que assina a anon key embutida no front, a service role e
      os tokens que as abas abertas e as landing pages já têm. O Railway
      precisa usar **o mesmo** segredo, senão o front publicado para de
      funcionar na virada. Não revogar o legado no Supabase antes da virada.
- [ ] **Chaves de assinatura ES256 (tokens de usuário).** A chave privada atual
      é do Supabase e não é exportável. Para ninguém precisar entrar de novo:
      1. gerar um par ES256 (P-256) nosso, em formato JWK, numa máquina local
         (por exemplo `npx supabase gen signing-key --algorithm ES256`, se a
         versão do CLI tiver o comando; senão, openssl e conversão para JWK);
         guardar a privada no cofre;
      2. no painel (JWT Keys › Signing keys), **importar** essa chave como
         chave reserva (standby);
      3. esperar a chave aparecer no JWKS público
         (`/auth/v1/.well-known/jwks.json`) e os caches expirarem (pelo menos
         uns 20 minutos), e então **rotacionar**: a nossa vira a atual e a do
         Supabase passa a "usada antes" (ainda é aceita na verificação);
      4. esperar expirarem todos os tokens assinados pela chave antiga (a
         expiração do JWT, com folga). A partir daí todo token válido foi
         assinado pela nossa chave, que o GoTrue do Railway vai usar.
      Fazer isso bem antes da Fase 4. Os serviços do Railway precisam aceitar
      as duas chaves ao mesmo tempo: HS256 legado (anon e service role) e ES256
      nosso (usuários). Ver seção 5.3.

### 2.3 Valores dos segredos das funções

- [ ] O Supabase não devolve valores, só um resumo (digest) por nome em
      `supabase secrets list`. Buscar cada valor na origem: console da
      Anthropic, Apify, ElevenLabs, Panda, AlpaClass; painel da Clicksign,
      Pagar.me, Meta (WhatsApp) e Clint; Google Cloud Console e
      `scripts/gerar-token-workspace.mjs` para o refresh token
      (ver `docs/google-workspace-conta-organizadora.md`).
- [ ] `GSENGAGE_WEBHOOK_SECRET`: o GS Engage só mostra o segredo na criação do
      webhook. Sem o valor guardado, o caminho é criar outro webhook (seção 4).
- [ ] Os `*_CRON_SECRET` cadastrados (academia, clicksign, clint, core,
      gsengage) têm par no vault com o mesmo valor, quando o nome existe lá (a
      Academia, com certeza). Quem tem acesso ao banco de produção pode lê-los
      de `vault.decrypted_secrets`, o que garante env e vault iguais.
- [ ] Conferência sem expor valor: o digest do `secrets list` é o SHA-256 do
      valor (confirmar); comparar com o SHA-256 do valor recolhido.

### 2.4 Outras telas

- [ ] **API:** schemas expostos e `extra_search_path` (o repo usa `public`,
      `shared`, `maestro`, `core`, `leads`, `match`, `atlas`, `salus`,
      `vanguard`, `academia`; confirmar no painel) e o máximo de linhas por
      resposta (1000; há código que conta com esse teto, ver o RPC
      `vanguard_chat_inbox` no CLAUDE.md).
- [ ] **Storage:** limite global de upload e se a transformação de imagem está
      ligada.
- [ ] **Database:** configurações de Postgres alteradas pelo painel e
      parâmetros por papel (`select rolname, rolconfig from pg_roles where
      rolconfig is not null`), conexões externas (BI, scripts) que usem a
      connection string ou o pooler, restrições de rede e SSL.
- [ ] **Vault:** quais são os 6 nomes (`select name from vault.secrets`) e seus
      valores. Ver seção 3.4.
- [ ] **Região do projeto** (Settings › General), para comparar a latência
      com a região escolhida no Railway.

---

## 3. Objetos do banco que só existiam em produção

### 3.1 Buckets

18 buckets em produção; 12 são criados por migrations ativas. Os 6 abaixo não
estão em nenhuma migration ativa:

| Bucket | Público | Limite | Origem | Objetos (dev) | Uso no código |
|---|---|---|---|---|---|
| `core-documents` | não | sem limite | criado à mão em produção | 558 / 344 MB | `src/lib/core-document-upload.ts`, `core-analyze-document` |
| `diagnostic-materials` | não | 50 MB | migrations arquivadas (antes do baseline de 08/06) | 232 / 129 MB | upload de materiais do diagnóstico, `src/lib/storage-url.ts` |
| `documents` | não | sem limite | à mão | 0 | nenhum |
| `images` | **sim** | 5 MB | à mão | 85 / 67 MB | `src/lib/image-upload.ts`, Match |
| `monitorias` | não | 20 MB | migrations arquivadas | 20 / 3 MB | `src/lib/storage-monitorias.ts` |
| `turing-audio` | não | 25 MB | migrations arquivadas | 13 / 2 MB | `src/lib/storage-turing.ts`, `turing-tts-elevenlabs` |

O baseline (`20260608000000`) saiu de `supabase db dump`, que não leva o schema
`storage`; por isso esses buckets e suas policies ficaram fora do repo. Das 64
policies de `storage.objects`, 28 não estavam em nenhuma migration: a migration
`20261125161000_sincroniza_drift_producao.sql` (outra entrega desta fase) as
cria só se faltarem. As linhas de `storage.buckets` ficam fora dela, por serem
dado. Atenção ao maior limite: `academia-materiais` aceita 100 MB
(104857600 bytes).

### 3.2 Jobs do pg_cron (12)

| Job | Agenda (UTC) | Tipo | Está em migration ativa? |
|---|---|---|---|
| `academia-poll-meeting-transcripts` | `*/5` | HTTP | sim (`20260819120000`), mas o comando tem o **token literal** no texto (ver abaixo) |
| `auto-schedule-kr-meetings` | `0 6 * * *` | SQL | não |
| `clicksign-extract-contract-5min` | `*/5` | HTTP, vault | sim (`20260813120000`) |
| `clint-poll-every-3-min` | `* * * * *` (a cada minuto, apesar do nome) | HTTP, vault | não |
| `core-poll-meeting-transcripts` | `*/5` | HTTP, vault | não (só nas arquivadas) |
| `devolutiva-response-reminders` | `0 8 * * *` | SQL | não (só nas arquivadas) |
| `gsengage-sync-every-min` | `* * * * *` | HTTP, vault | sim (`20260730210100`) |
| `health-score-daily-decay` | `0 3 * * *` | SQL | não (só nas arquivadas) |
| `maestro-expira-<usuário>` | `6 19 27 11 *` | SQL, uma vez | não: criado à mão para um acesso de teste; roda em 27/11 e se desagenda |
| `maestro-metrics-sync-weekly` | `0 6 * * 1` | HTTP, vault | sim (`20261111120000`) |
| `vanguard-chat-aviso-email-5min` | `*/5` | HTTP, vault | sim (`20261028130000`) |
| `vanguard-poll-meeting-transcripts` | `*/5` | HTTP, vault | não (só nas arquivadas) |

- Os 8 jobs HTTP chamam `https://blrufsaciiefiujeeifn.supabase.co/functions/v1/<função>`
  escrito por extenso. A migration `20261125161100_url_funcoes_centralizada.sql`
  (outra entrega desta fase) troca isso por `shared.url_da_funcao()`, que lê a
  base do segredo `edge_functions_base_url` no vault; sem o segredo, a URL é a
  de hoje. O mesmo vale para os triggers `core.kick_analise_imersao`,
  `match.kick_new_company_alerts` e `match.kick_new_product_alerts`.
- O job da Academia foi agendado com o valor do segredo **copiado para dentro
  do comando**. Consequências: o dump leva esse segredo em texto puro, e trocar
  o segredo exige reagendar o job. O ideal é o job ler do vault como os outros.
  *(Conferido na revisão:)* `20261125161100` troca só a URL (via
  `cron.alter_job` sobre o comando vivo) e mantém o token literal de propósito,
  para não pôr o segredo no git. A troca para o vault continua pendente (seção 6).
- Só 5 dos 12 estão em migrations ativas, e o da Academia só é agendado se o
  segredo já estiver no vault. Quem montar o banco a partir das migrations fica
  sem os outros; o dump completo traz todos (tabela `cron.job`).

### 3.3 Realtime (19 tabelas)

Todas as 19 tabelas da publicação `supabase_realtime` estão cobertas por
migrations (baseline, `20260617120002`, `20260804170000`, `20260814180000` e
`20261112144821_imov_realtime.sql`, desta branch). Um caso curioso:
`quarantine._shared_product_access_fase2_20260730` está na publicação porque é a
antiga `shared.product_access`, movida inteira para `quarantine` em
`20260730150000` e que levou junto a participação na publicação. Ninguém assina
esse canal; removê-la é decisão (seção 6). O front só usa `postgres_changes`
(nada de broadcast ou presence com canal privado), então o Realtime não depende
de policies em `realtime.messages`.

### 3.4 Vault

Os nomes que o banco usa são 9 (`academia_poll_cron_secret`,
`clicksign_extract_cron_secret`, `clint_poll_cron_secret`,
`core_poll_cron_secret`, `gsengage_sync_cron_secret`,
`maestro_metrics_cron_secret`, `vanguard_chat_email_cron_secret`,
`match_alerts_secret`, `match_alerts_function_url`), mais o novo
`edge_functions_base_url`. Em produção existem 6, e não sabemos quais [pessoa].
*(Adicionado na revisão:)* se `match_alerts_function_url` existir em produção,
ele tem prioridade sobre `edge_functions_base_url` nos dois triggers do Match
(`coalesce(v_url, shared.url_da_funcao(...))`): na virada, apagar ou atualizar
os dois juntos.
**O vault não sobrevive ao dump:** os valores são cifrados com uma chave raiz
que é do servidor (na imagem `supabase/postgres`, o arquivo
`/etc/postgresql-custom/pgsodium_root.key`, criado no primeiro boot). No
Railway, recriar cada segredo com `vault.create_secret` usando os valores
recolhidos.

### 3.5 O dump completo carrega tudo isso?

Usando o mesmo pipeline do espelho (`infra/prod-mirror/mirror.sh dump`: roles
+ schema + dados + `platform-extras.sql`), já testado com a imagem
`supabase/postgres`:

| Objeto | Vem no dump? | Observação |
|---|---|---|
| `storage.buckets` e `storage.objects` (registros) | sim, nos dados | os **arquivos** não: copiar à parte (seção 5.4) |
| policies de `storage.objects` | sim, via `platform-extras.sql` | o `db dump` padrão pula o schema `storage` |
| triggers do projeto em `auth.users` | sim, via `platform-extras.sql` | idem |
| `cron.job` | sim, nos dados | começam a rodar assim que o restore termina: ver o alerta abaixo |
| publicação `supabase_realtime` | sim, no schema | |
| `auth.users`, sessões e refresh tokens | sim, nos dados | **não** aplicar no Railway o passo 4 do `sanitize.sql` do espelho, que derruba sessões; sem as sessões, todo mundo teria que entrar de novo |
| vault | **não** | recriar à mão (3.4) |
| fila do `pg_net` e `cron.job_run_details` | excluídos de propósito | |
| `supabase_migrations.schema_migrations` | conferir | a Fase 5 (`db push --db-url`) precisa do histórico |

**Alerta: jobs e triggers rodando nos dois lugares.** No ensaio (Fases 2 e 3),
o banco do Railway restaurado tem os 12 jobs ativos e os triggers que chamam
edge functions apontando para a **produção**. Na mesma transação do restore:
`select cron.alter_job(jobid, active := false) from cron.job;`, e manter
`edge_functions_base_url` apontando para as funções do próprio Railway (ou para
lugar nenhum). As funções do ensaio não podem ter os segredos reais de WhatsApp,
e-mail e pagamento, ou falam com cliente de verdade. *(Ampliado na revisão:)*
isso vale para todo provedor externo. `GOOGLE_WORKSPACE_REFRESH_TOKEN` cria e
apaga eventos reais na agenda da conta organizadora (ex.:
`cleanup-ended-meetings`), `CLINT_*` e a uazapi mandam mensagem em grupo,
`GSENGAGE_*` grava no CRM, `CLICKSIGN_*` mexe em contratos e
`ANTHROPIC_API_KEY`, Apify e ElevenLabs geram custo. Usar valores falsos ou de
sandbox. O banco do ensaio tem dados reais de cliente: valem as mesmas regras do
espelho (nada sai de lá, acesso só de quem já tem acesso à produção). O espelho resolve isso com
`sanitize.sql` e o bloqueio de DNS; o Railway precisa do equivalente.

**O que conferir depois do restore** (no banco do Railway, contra os números do
dump final):

```sql
select count(*) from storage.buckets;                                          -- 18
select count(*), pg_size_pretty(sum((metadata->>'size')::bigint))
  from storage.objects;                                                        -- ~2.380 / ~855 MB
select count(*) from pg_policies
 where schemaname = 'storage' and tablename = 'objects';                       -- 64
select jobname, active from cron.job order by 1;                               -- 12 (11 se o maestro-expira já rodou), todos inativos até a virada
select count(*) from pg_publication_tables where pubname = 'supabase_realtime'; -- 19
select name from vault.secrets order by 1;                                     -- os 6 + edge_functions_base_url
select count(*) from auth.users;                                               -- ~1.224
select count(*) from auth.refresh_tokens where not revoked;                    -- igual ao de produção no dump
select extname, extversion from pg_extension order by 1;                       -- as 7 extensões
select count(*) from net.http_request_queue;                                   -- 0
```

---

## 4. Webhooks e URLs externas

Premissa do plano: na Fase 1 entra um domínio próprio (proxy) na frente do
Supabase. Cada cadastro externo troca
`https://blrufsaciiefiujeeifn.supabase.co/functions/v1/<função>` por
`https://<domínio do proxy>/functions/v1/<função>`. Enquanto o proxy repassa ao
Supabase nada muda para ninguém; na virada só o destino do proxy muda.

### 4.1 As 8 funções webhook

| Função | Quem chama | Onde está cadastrada | Autenticação | Na Fase 1 |
|---|---|---|---|---|
| `clicksign-webhook` | Clicksign | painel da Clicksign › Configurações › Webhooks | HMAC com `CLICKSIGN_WEBHOOK_SECRET` | Trocar a URL. Conferir se editar mantém o segredo; se for preciso criar outro webhook, atualizar o segredo junto. |
| `clint-mini-quiz-webhook` | **o nosso front** (`src/hooks/useMiniQuiz.ts`), não um provedor | nada a cadastrar fora: a função repassa ao Clint (URL fixa no código ou `CLINT_MINI_QUIZ_WEBHOOK_URL`) | nenhuma | Muda junto com a URL do front. |
| `google-calendar-webhook` | Google Calendar (canais `events.watch`) | canais criados pela API, com o endereço da função | o Google não manda JWT | Provavelmente **morto hoje**: em produção a função está com `verify_jwt = true`, então o gateway recusa toda notificação do Google, e nenhum código do repo cria canais. Confirmar no log; se estiver morto, nada a migrar. |
| `gsengage-webhook` | GS Engage | API do GS Engage (`POST /api/v1/webhooks`) | HMAC com `GSENGAGE_WEBHOOK_SECRET`, que só vem na criação | Criar um webhook novo com a URL do proxy, guardar o segredo novo e trocar `GSENGAGE_WEBHOOK_SECRET` no mesmo momento; depois apagar o antigo (reentregas são deduplicadas pela PK `delivery_id`). |
| `match-whatsapp-webhook` | uazapi (instância do Match) | Match › Configurações › WhatsApp › "Ativar webhook" (`match-whatsapp-settings`) | token da instância | Cadastrar `MATCH_WHATSAPP_WEBHOOK_URL` com a URL do proxy e clicar "Ativar webhook" de novo. Tráfego hoje é baixo, porque os avisos do Match estão desligados (1.1). |
| `pagarme-webhook` | Pagar.me | painel da Pagar.me › Webhooks (ver `docs/checkout.md`) | Basic com `PAGARME_WEBHOOK_USER` / `_PASSWORD` | Trocar a URL mantendo as credenciais. Seguro: a função reconsulta o pedido na Pagar.me e a Pagar.me reenvia o que falhar. |
| `resend-webhook` | Resend | painel do Resend › Webhooks (ver `supabase/functions/resend-webhook/README.md`) | Svix, mas o segredo não está cadastrado | Trocar a URL do endpoint. |
| `whatsapp-webhook` | Meta (WhatsApp Cloud API) | Meta for Developers › app › WhatsApp › Configuração (Callback URL + Verify token) | desafio GET com `WHATSAPP_VERIFY_TOKEN`; assinatura com `WHATSAPP_APP_SECRET` | Trocar o Callback URL. A Meta valida a URL nova na hora com um GET (`hub.challenge`): o proxy tem que repassar GET com a query string intacta. É uma URL só por app, então a troca é atômica. |

### 4.2 Outras URLs que apontam para o host do Supabase

- **Redirecionamentos de OAuth:** `google-calendar-auth` usa
  `${SUPABASE_URL}/functions/v1/google-calendar-auth`, cadastrado no OAuth
  client do Google (`GOOGLE_CLIENT_ID`). Incluir a URL do proxy nos redirects
  autorizados **antes** de trocar. `maestro-metrics-oauth` tem o mesmo padrão
  (apps Meta e Google de métricas), mas hoje está desligado (1.1).
- **Links em e-mails já enviados:** `cs-invite-open?token=...` (convite do CS),
  o pixel `onboarding-track?l=...` e os links dos e-mails do Auth apontam para
  `blrufsaciiefiujeeifn.supabase.co`. Esse host não passa pelo nosso proxy:
  esses links param de funcionar quando o Supabase for desligado.
  *(Precisado na revisão:)*
  - Nos links de login, depende de como cada um é montado. Apontam para o host
    do Supabase: o `{{ .ConfirmationURL }}` dos templates do Auth, o link de
    acesso do e-mail de compra (`pagarme-webhook` monta
    `${SUPABASE_URL}/auth/v1/verify?token=...`) e o `action_link` que
    `maestro-admin-grant` devolve para o admin repassar. Não dependem do host:
    `cs-validate-intake`, que manda `<front>/auth/confirm?token_hash=...`, e os
    `*-enroll`, que devolvem o `token_hash` ao próprio navegador. Conferir nos
    6 templates (seção 2.1) qual dos dois formatos cada um usa. Esses links
    vencem em horas (validade do OTP), então a virada só afeta os emitidos
    pouco antes dela.
  - Na Fase 1, o `SUPABASE_URL` das funções continua sendo o do Supabase:
    a plataforma injeta esse valor e não deixa trocar, e nomes com prefixo
    `SUPABASE_` são reservados. Por isso o problema vale para **todo** link
    montado por função até a virada, e não só para os que já foram enviados.
    São 9 arquivos: `cs-send-client-invite`, `clicksign-extract-contract`,
    `google-calendar-auth`, `maestro-metrics-oauth`, `_shared/match-whatsapp.ts`,
    `whatsapp-webhook`, `whatsapp-blast`, `pagarme-webhook` (link de acesso) e
    `onboarding-form-context` (URL assinada de upload, que o navegador usa na
    hora). Para encurtar essa janela, a Fase 1 pode criar um segredo próprio
    (ex.: `API_PUBLIC_URL`), lido com reserva em `SUPABASE_URL`, o que não muda
    nada enquanto o segredo não for cadastrado.
- **Mídia entregue à Meta:** cabeçalhos dos templates e vídeos do funil
  (`whatsapp-blast`, `whatsapp-webhook`) são montados com
  `${SUPABASE_URL}/storage/v1/object/public/whatsapp-media/...`. A Meta busca o
  arquivo na hora do envio.
- **Banco:** os 8 jobs HTTP e os 3 triggers da seção 3.2. Depois da migration
  de URL centralizada, a troca é um único `vault.update_secret` em
  `edge_functions_base_url`. *(Precisado na revisão:)* o valor certo no
  Railway é o endereço interno das funções, não o domínio do proxy (7.2).
- **URLs absolutas do Storage gravadas em linhas** (dev): 838 linhas, todas de
  buckets públicos: `match.product_images.url` (441),
  `match.profiles.featured_image_url` (146), `match.profiles.banner_image_url`
  (145), `public.company_contacts.profile_photo_url` (58),
  `academia.aulas.capa_url` (37), `shared.profiles.avatar_url` (10),
  `match.branding.logo_url` (1). Precisam de um `update` trocando o host pelo
  do proxy (na Fase 1, com o proxy já de pé). Uma das `avatar_url` aponta para
  o bucket **privado** `diagnostic-materials` e já não abre hoje.
- **Front:** os 6 clients em `src/integrations/supabase/` (`client`,
  `core-client`, `maestro-client`, `atlas-client`, `salus-client`,
  `match-client`) caem em `https://blrufsaciiefiujeeifn.supabase.co` quando
  `VITE_SUPABASE_URL` não existe, que é o caso do build de produção. Além
  deles: `src/pages/ResetPassword.tsx`, `src/pages/core/CoreResetPassword.tsx`
  e 4 telas do Maestro com a URL fixa (`InstagramSummary.tsx`,
  `InstagramAnalysis.tsx`, `LinkedInAnalysis.tsx`, `TikTokAnalysis.tsx`), o
  regex de `src/components/ui/avatar.tsx` (seção 5.6) e a classificação de
  URLs em `src/lib/sentry.ts`. *(Precisado na revisão:)* `ResetPassword` e
  `CoreResetPassword` seguem `VITE_SUPABASE_URL` como os clients. Só as 4
  telas do Maestro têm a URL fixa sem variável e precisam de mudança de
  código. Em `src/lib/sentry.ts`, além das categorias de breadcrumb,
  `tracePropagationTargets: [/^\//, /supabase\.co/]` deixa de casar com o
  domínio do proxy. Nada quebra: os cabeçalhos `sentry-trace`/`baggage` só
  deixam de ir para a API e o rastreamento distribuído some. Se o domínio novo
  entrar nessa lista, o gateway do Railway precisa aceitar esses dois
  cabeçalhos no CORS (seção 7.5).
- **Sessão do usuário no navegador:** o supabase-js guarda a sessão em
  `localStorage` com uma chave derivada do host da URL
  (`sb-blrufsaciiefiujeeifn-auth-token`). Se a URL do front mudar para o proxy
  sem fixar `auth.storageKey` com esse mesmo nome, **todo mundo é deslogado**.
  Fixar a chave é parte obrigatória da Fase 1. *(Corrigido na revisão:)* basta
  fazer isso em `client.ts`, o único que guarda a sessão. Os outros 5 clients
  usam `persistSession: false` e pegam o token dele por `accessToken`. A
  limpeza de `src/lib/safeSignOut.ts` procura chaves `sb-*-auth-token` e
  continua compatível com o nome fixado. O verificador PKCE
  (`<storageKey>-code-verifier`, usado por `exchangeCodeForSession` em
  `ResetPassword`) acompanha a mesma chave.
- **Proxy:** precisa repassar WebSocket (`/realtime/v1/websocket`), os
  cabeçalhos `apikey` e `Authorization` e corpos de até 100 MB (limite do
  bucket `academia-materiais`). Se for Cloudflare, o teto de corpo nos planos
  Free e Pro é exatamente 100 MB.

---

## 5. Decisões técnicas para o Railway

### 5.1 Postgres

- Imagem `supabase/postgres:17.6.1.063`, a mesma de produção. **Não usar
  17.6.1.106**: no dev local ela dá segfault ("permission denied" ao chamar
  função com EXECUTE revogado).
- Serviço do Railway a partir da imagem, com **volume** persistente montado no
  diretório de dados.
- A chave raiz do vault (`/etc/postgresql-custom/pgsodium_root.key`) fica
  **fora** do diretório de dados e é gerada se não existir. Num container
  recriado sem ela, o vault fica ilegível sem aviso. Ela precisa estar no
  volume (ou vir de variável/arquivo fixo) e ter cópia no cofre.
- Configurações que a imagem já traz e que é preciso conferir:
  `shared_preload_libraries` (pg_cron, pg_net, pg_stat_statements),
  `cron.database_name`, `wal_level = logical` e slots de replicação (o Realtime
  depende), `max_wal_senders`.
- Porta 5432 só na rede privada do Railway. Acesso administrativo por TCP proxy
  com lista de IPs ou `railway connect`. Senhas dos papéis internos
  (`authenticator`, `supabase_auth_admin`, `supabase_storage_admin`...) geradas
  e guardadas no cofre.

### 5.2 Backups (três camadas, mais o teste)

1. **Backups do volume do Railway** (agendados): restauração rápida do disco
   inteiro. Protege contra erro de operação, não contra perda da conta.
2. **wal-g** para restauração a um ponto no tempo: base backup diário +
   arquivamento contínuo de WAL (`archive_mode = on`,
   `archive_command = 'wal-g wal-push %p'`, `archive_timeout` de 60 s) num
   bucket S3/R2 **separado** do bucket do Storage, de preferência em outra
   conta, com credencial que grava mas não apaga e retenção de 14 a 30 dias. A
   imagem 17.6.1.106 que temos local **não traz o binário** (só um
   `wal-g.conf` comentado); conferir na 063 e, se faltar, usar imagem derivada
   (`FROM supabase/postgres:17.6.1.063` + wal-g em versão fixa).
3. **pg_dump diário** em formato custom, guardado em outro provedor. Serve para
   recuperar uma tabela isolada e para alimentar o espelho
   (`infra/prod-mirror/`).
4. **Teste de restauração** (Fase 5): restaurar um ponto no tempo num serviço
   temporário e o pg_dump no espelho, antes de cancelar o Supabase.

Monitorar: disco, falha do `archive_command` (WAL acumulando) e o slot de
replicação do Realtime (se o Realtime cair, o slot segura WAL e enche o disco).

### 5.3 Versões fixas

Nunca `latest`. Atualização só por PR, testada no espelho.

| Serviço | Versão | Origem |
|---|---|---|
| Postgres | `supabase/postgres:17.6.1.063` | produção |
| GoTrue (Auth) | `v2.197.0` | produção |
| Storage | `v1.80.2` | produção |
| PostgREST | `v14.5` | último dump do espelho (16/10); reconferir antes da Fase 2 |
| Realtime | a definir | versão de produção não levantada |
| Edge runtime | a definir | o dev local usa `v1.73.13`; fixar a que passar nos testes |
| imgproxy (se adotado) | a definir | |

GoTrue e Storage guardam o próprio histórico de migrations no banco
(`auth.schema_migrations`, `storage.migrations`): rodar uma versão diferente da
de produção sobre o dump é o que mais quebra. Os serviços que validam JWT
(PostgREST, Storage, Realtime, edge runtime) precisam aceitar o HS256 legado e o
ES256 nosso ao mesmo tempo (seção 2.2). No PostgREST isso é um JWKS com as duas
chaves em `PGRST_JWT_SECRET`; nos outros, conferir a variável certa na versão
fixada.

O GoTrue atrás de proxy precisa do cabeçalho com o IP real do cliente
(`GOTRUE_RATE_LIMIT_HEADER`, por exemplo `X-Forwarded-For`). Sem ele, todos os
usuários parecem vir do mesmo IP e o limite de login por IP (30 por hora no
`config.toml`) trava a plataforma inteira. *(Adicionado na revisão:)* o limite
mais apertado é o de refresh de token (`token_refresh = 150` a cada 5 min), e o
mesmo risco existe já na Fase 1, com o Auth do Supabase atrás do proxy (7.2).
O cabeçalho só vale se o proxy sobrescrever o valor que vem do cliente, senão
qualquer um forja o IP e escapa do limite.

### 5.4 Storage com backend S3/R2

- `STORAGE_BACKEND=s3`, bucket privado no R2 (sem custo de saída) ou S3, com
  endpoint, região (`auto` no R2), path style e `TENANT_ID` fixos.
- `FILE_SIZE_LIMIT` global de pelo menos `104857600` (100 MB,
  `academia-materiais`). O padrão do self-hosted costuma ser 50 MB e
  quebraria esse bucket.
- Cópia dos arquivos: reaproveitar `infra/prod-mirror/copy-storage.mjs`, que lê
  a lista do banco de destino, baixa da produção, sobe pela API do Storage novo
  com upsert e restaura o dono original de cada objeto. Ele retoma de onde
  parou, então a cópia da virada só leva o que é novo. Não gravar direto no
  bucket: o Storage organiza as chaves do seu próprio jeito.

### 5.5 Edge functions

- `SUPABASE_URL` nas funções tem que ser a **URL pública** (o domínio do
  proxy), não a interna do Railway. O código monta com ela links que saem para
  fora: convite do CS, pixel do onboarding, redirect do OAuth do Google, webhook
  do Match na uazapi, mídia do WhatsApp.
  *(Adicionado na revisão:)* o custo disso é que tudo o que as funções fazem
  com `SUPABASE_URL` passa pelo proxy e volta: os `createClient` (364
  chamadas, ou seja, toda consulta ao banco feita por função) e as chamadas de
  uma função a outra (21 arquivos, ex.: `assign-consultant` →
  `generate-ai-report`, `core-poll-meeting-transcripts` → `generate-core-ata`).
  Isso pega o teto de tempo do proxy (seção 7.2) e as regras de bot dele, e
  aumenta a latência. São duas saídas. (a) Aceitar e medir no ensaio. (b)
  `SUPABASE_URL` interno (rede privada do Railway) mais um segredo próprio
  para os 9 arquivos que montam URL pública (seção 4.2), que é uma mudança de
  código pequena e pode entrar na Fase 1 sem efeito em produção.
- O roteador do edge runtime self-hosted não lê o `verify_jwt` por função do
  `config.toml`. As 10 funções sem entrada no `config.toml`, que em produção
  rodam com `verify_jwt = true` (`create-monitoria-event`,
  `extract-meeting-datetime`, `generate-mini-quiz-gap-insights`,
  `google-calendar-webhook`, `invite-core-leader`,
  `maestro-activity-brand-book`, `maestro-activity-jornada-cliente`,
  `maestro-activity-mkt-diagnostico-empresario`, `maestro-activity-mkt-swot`,
  `maestro-activity-perfil-pessoal`), estão sendo ajustadas em outra entrega
  desta fase. Fora delas, `onboarding-form-submit`, `turing-transcribe` e
  `maestro-activity-plano-30-dias` também estão com `verify_jwt = true` em
  produção (13 no total, de 235).

### 5.6 Transformação de imagem: imgproxy ou ajustar o uso

Há um único uso: `optimizeAvatarSrc` em `src/components/ui/avatar.tsx`, que
reescreve URLs públicas `https://*.supabase.co/storage/v1/object/public/...`
para `/storage/v1/render/image/public/...?width=128&height=128&resize=cover`
(`AvatarImage` aparece em cerca de 130 linhas do `src/`).

- **Opção A, imgproxy no Railway:** Storage com
  `ENABLE_IMAGE_TRANSFORMATION=true` e `IMGPROXY_URL` apontando para um serviço
  imgproxy de versão fixa. Mantém o comportamento, custa mais um serviço.
- **Opção B, sem imgproxy:** o regex só reconhece `*.supabase.co`; com as URLs
  no domínio do proxy, o avatar passa a carregar a imagem original. Os buckets
  públicos de imagem limitam a 5 MB e a média em `match-vanguard` é de cerca de
  65 KB (dev). Ajustar `avatar.tsx` para não reescrever.

Em qualquer caso, na Fase 1 o regex tem que reconhecer também o domínio do
proxy (que repassa `render/image` ao Supabase), senão os avatares perdem o
redimensionamento já na troca de URL, antes da virada.

---

## 6. Pendências que precisam de uma pessoa

1. **Exportar o Auth e as telas da seção 2** (Management API + prints) e
   guardar fora do repo. Inclui a senha do SMTP e os 6 templates.
2. **Copiar o segredo JWT legado** e executar o procedimento das chaves ES256
   (2.2) com antecedência. Definir quem guarda a chave privada.
3. **Recolher os valores** dos 27 segredos usados (2.3) e decidir se os 4 não
   lidos (1.2) somem.
4. **Vault:** listar os 6 nomes de produção e recolher os valores.
   *(Corrigido na revisão:)* `edge_functions_base_url` não deve ser criado na
   Fase 1 apontando para o proxy, porque os jobs de 120 s e 300 s esbarrariam
   no teto de tempo do proxy e nas regras de bot (7.2). Em produção ele fica
   sem valor (os jobs seguem chamando `supabase.co` direto). No Railway, ele é
   criado no restore com o endereço interno das funções.
5. **Recursos desligados hoje (1.1):** a recomendação é migrar como está (não
   ligar nada) e abrir uma tarefa para cada um: aviso por e-mail do chat
   Vanguard, métricas do Maestro, avisos e push do Match, cartas para o futuro,
   Sentry nas funções, assinatura do webhook do Resend.
6. **Google Agenda:** confirmar pelo log que `google-calendar-webhook` não
   recebe nada hoje e que não há canais ativos.
7. **Domínio e provedor do proxy**, certificados e DNS. Se for Cloudflare,
   aceitar o teto de 100 MB por requisição.
8. **Região do Railway** comparada com a região atual do Supabase (latência
   para os usuários no Brasil).
9. **Contas e acessos:** plano do Railway com backups, dois buckets S3/R2 (um
   para o Storage, outro para backups em conta separada), quem tem acesso a
   cada um.
10. **imgproxy ou avatar sem transformação** (5.6).
11. **Job da Academia com token literal:** aprovar a troca para leitura do
    vault (e, se o dump já circulou, rotacionar o segredo). A migration
    `20261125161100` mantém o literal (conferido na revisão).
12. **Links antigos em e-mails** (convites do CS, pixel do onboarding, e-mails
    do Auth) param na virada: aceitar, ou reenviar convites pendentes depois.
13. **Fixar `auth.storageKey` no front** (4.2) antes de trocar a URL: aprovar a
    mudança de código da Fase 1 (só em `client.ts`; corrigido na revisão).
14. **Limpezas opcionais:** tirar `quarantine._shared_product_access_fase2_20260730`
    da publicação do realtime; decidir sobre o bucket `documents` (vazio, sem
    uso); revisar as policies largas de `chat-attachments` e as duplicadas de
    `monitorias` (já apontadas na migration de drift).

*Adicionado na revisão:*

15. **Deploy automático na `main` (7.1), antes do merge desta fase:** decidir
    se o merge pode publicar as 20 funções desta branch em produção, ou se o
    workflow fica desligado durante a migração.
16. **IP real atrás do proxy (7.2):** confirmar com o Supabase qual cabeçalho
    o Auth usa como IP do cliente, ou optar pelo Custom Domain do Supabase.
    Sem isso, a Fase 1 pode derrubar sessões por limite de taxa.
17. **Duração das funções (7.2):** tirar dos logs a duração máxima por função
    em 30 dias. Toda função chamada pelo front que passa de 90 s é risco já
    na Fase 1, se o proxy tiver teto de 100 s.
18. **Chamadores fora do repo (7.3):** levantar pelos logs quem chama a API e
    as funções sem vir do front (landing pages, agendadores, automações,
    outras instâncias da uazapi) e trocar a URL deles na Fase 1.
19. **`SUPABASE_URL` das funções no Railway (5.5):** URL pública, com ida e
    volta pelo proxy, ou URL interna mais um segredo próprio para links.
20. **`precificacao` e `htmltest` (7.5):** decidir se continuam publicadas,
    porque no Railway passariam a servir HTML de verdade no domínio novo.

---

## 7. Adicionado na revisão: o que faltava para as Fases 1 e 2

### 7.1 Deploy automático das funções a cada merge na `main`

- `.github/workflows/deploy-supabase.yml` roda em todo push na `main` e publica
  em produção (`supabase functions deploy "$fn" --project-ref
  blrufsaciiefiujeeifn`) cada função cuja pasta mudou no merge. Ele está
  ativo: rodou com sucesso em 23/11 e falhou em 24 e 25/11 (histórico do
  GitHub Actions). O CLAUDE.md diz para não contar com o push para publicar
  função, mas o workflow existe e publica.
- **Efeito no PR desta fase:** o merge publica em produção as 10 funções
  ajustadas (verify_jwt) e as 10 que só existiam em produção e agora têm
  pasta no repo (`cleanup-ended-meetings`, `core-backfill-transcript`,
  `core-cleanup-orphan-events`, `htmltest`,
  `maestro-activity-diagnostico-comercial`, `maestro-activity-okrs-branding`,
  `maestro-activity-plano-30-dias`, `match-vanguard-notify`, `precificacao`,
  `turing-transcribe`). Mesmo com a mesma lógica, cada bundle novo resolve de
  novo `@supabase/supabase-js@2` e os outros imports sem versão fixa (7.5).
  Antes do merge, escolher entre três caminhos: aceitar e acompanhar os
  logs, separar em PRs menores ou desligar o workflow durante a migração.
- O filtro ignora mudanças em `_shared/`, então elas não republicam as funções
  que importam o arquivo. Em produção, funções publicadas em datas diferentes
  podem rodar versões diferentes do mesmo `_shared`. No Railway, a imagem sai
  inteira de um commit, então diferença de comportamento no ensaio pode vir
  daí. `version` e `updated_at` de cada função estão no levantamento das
  funções de produção.
- Da Fase 2 à Fase 5, todo merge publica funções no Supabase e não no Railway,
  e a integração GitHub↔Supabase aplica migrations só no Supabase. Na virada:
  congelar merges de função e migration, e ter o pipeline do Railway pronto,
  ou este workflow desligado, antes do primeiro merge seguinte. Senão, o
  próximo merge vai para o banco antigo.
- O workflow instala o CLI com `version: latest`. Fixar a versão.

### 7.2 Proxy da Fase 1: requisitos que faltavam

- **IP real do usuário.** Com o proxy na frente, o Supabase pode passar a ver
  o IP do proxy em vez do IP de cada usuário. Os limites por IP do Auth
  passariam então a somar todo mundo. No `config.toml`, `token_refresh = 150`
  a cada 5 min por IP. Com cerca de 1.200 usuários e JWT de 1 h, só os
  refreshes dão na ordem de 100 a cada 5 min no horário comercial, fora login
  e verificação de OTP (30). Se estourar, o Auth responde 429 e as sessões
  caem. Os valores de produção saem do export da seção 2.1. Antes de apontar o
  front, confirmar com o suporte do Supabase, ou num teste, qual cabeçalho o
  Auth hospedado usa como IP do cliente e se aceita o que o proxy manda. O
  Supabase também fica atrás da Cloudflare, e uma requisição saída de um
  Worker da Cloudflare não chega com o IP do usuário como origem.
  **Alternativa a avaliar:** o add-on Custom Domain do próprio Supabase. Nele,
  o tráfego chega direto do usuário e o IP se mantém. Conferir na documentação
  se o Auth passa a montar os links com o domínio próprio. Nesse caso, a
  virada vira uma troca de DNS com TTL baixo, e não uma troca de destino no
  proxy.
- **Host:** o proxy precisa reescrever o Host e o SNI para
  `blrufsaciiefiujeeifn.supabase.co`, porque um CNAME simples para o host do
  Supabase não funciona. O Realtime e o Storage acham o projeto pelo host.
- **Cache desligado** em todo o domínio da API, Storage incluído. O Storage
  manda `Cache-Control: max-age=3600` nos objetos (é o padrão de upload do
  supabase-js), e um cache compartilhado na frente guardaria as respostas por
  URL. O proxy também não pode responder OPTIONS sozinho: o preflight tem que
  chegar ao Supabase.
- **Sem desafio de navegador:** no domínio da API, desligar proteção de bot,
  regras de WAF com desafio e checagem de integridade do navegador. Webhooks
  (Meta, Pagar.me, Clicksign, GS Engage, Resend, uazapi), o `pg_net` e as
  chamadas entre servidores não resolvem desafio.
- **Teto de tempo de resposta:** na Cloudflare (Free, Pro e Business), a
  conexão cai com 524 depois de 100 s sem resposta, e o Supabase deixa a
  função rodar mais tempo. Uma função chamada direto pelo front que hoje passa
  de 100 s (geração de relatório por IA, por exemplo) começaria a falhar já na
  Fase 1 [pessoa: duração máxima por função nos logs]. Os jobs com timeout
  longo (`maestro-metrics-sync` com 300 s, `clicksign-extract-contract` com
  120 s) não podem passar pelo proxy. Por isso, na Fase 1
  `edge_functions_base_url` continua sem valor, e na virada aponta para o
  endereço **interno** das funções no Railway, não para o domínio do proxy.
- **Repasse fiel:** GET, HEAD, POST, PUT, PATCH, DELETE e OPTIONS, query string
  intacta (o `hub.challenge` da Meta e o `apikey` do WebSocket vão nela) e
  downloads grandes do Storage em streaming.
- **Se for um Worker:** o plano gratuito para em 100 mil requisições por dia,
  e a API da plataforma passa disso. Usar o plano pago.

### 7.3 Quem chama o Supabase de fora do repo [pessoa]

Um chamador externo com `blrufsaciiefiujeeifn.supabase.co` gravado para de
funcionar na virada. Pior: se as funções do Supabase continuarem publicadas
durante a volta atrás (Fase 5), ele segue rodando lá contra o banco antigo,
que é o "jobs nos dois lugares" fora do pg_cron.

Funções sem nenhum chamador no repo (nem front, nem outra função, nem job ou
trigger), que são candidatas a chamador externo:

| Função | Provável chamador |
|---|---|
| `capture-lead` | formulário de landing page (site externo com URL e anon key gravadas) |
| `precificacao` | link público da calculadora, compartilhado fora |
| `cleanup-ended-meetings` | agendador externo (não há job no banco), sem autenticação nenhuma |
| `whatsapp-blast` | disparo manual com `WHATSAPP_BLAST_TOKEN` |
| `htmltest`, `match-vanguard-notify`, `invite-user`, `create-test-user`, `seed-test-answers`, `core-debug-fetch-transcript`, `core-backfill-transcript`, `core-cleanup-orphan-events` | teste, legado ou manutenção manual |

Das 39 funções sem chamador no repo, ficam fora da tabela os 5 webhooks de
provedor (4.1), `clint-poll` (chamada pelo job de produção) e outras 21 que
parecem recursos que saíram do app, e não chamadores externos:

- 11 `atlas-activity-*`/`salus-activity-*` (JTBD, matriz de valor, service
  blueprint e afins);
- as 3 atividades do Maestro que saíram em abril/2026;
- `generate-core-blueprint` e `generate-core-pestel-completo` ("segue
  deployada, sem superfície", segundo `ConsoleFaseAcoes.tsx`);
- as 2 `*-deliver-cartas-futuro` (1.1);
- `create-monitoria-event`, `extract-meeting-datetime` e `turing-transcribe`.

Mesmo assim, incluir essas funções na consulta de log abaixo.

O que fazer: nos logs de Edge Functions e do API Gateway (30 dias), listar as
invocações dessas funções e as requisições à API que não vêm do front (sem
`Origin` de `brllabs.com.br`), com User-Agent e IP. Para cada chamador
encontrado, trocar a URL para o domínio do proxy na Fase 1. Entram também:

- integrações de BI, planilhas ou automação que usem a REST com a anon ou a
  service role;
- os scripts em `scripts/*.ts`, que caem em `supabase.co` quando
  `SUPABASE_URL` não está no ambiente;
- as instâncias da uazapi: são 3 em `public.whatsapp_instances` (contagem do
  dev), e só a do Match tem o webhook gerenciado pelo código. Conferir no
  painel da uazapi se alguma outra tem webhook para `*.supabase.co`;
- as variáveis do site no Netlify. O build de produção depende de
  `VITE_SUPABASE_URL` **não** existir, então é preciso conferir se nenhuma
  integração Supabase↔Netlify injeta variáveis no build.

### 7.4 Front na Fase 1: conferido, sem pendência

- **Sem CSP:** nem `public/_headers`, nem `netlify.toml`, nem os HTML
  restringem `connect-src`. Não há nada a liberar para o domínio novo.
- **Service worker do PWA** (`public/m/sw.js`): não intercepta outra origem
  (`url.origin !== self.location.origin`), então não guarda resposta da API e
  não muda. O **push do Match** manda caminho relativo no payload e usa os
  serviços de push do navegador, sem depender do host do Supabase. Hoje ele
  está desligado (1.1).
- **CORS das funções** (`_shared/cors.ts`): `Allow-Origin: *` e lista
  explícita de cabeçalhos, sem depender de domínio.
- **Abas e PWA antigos:** o bundle velho continua falando com `supabase.co` até
  a página recarregar. O SW do `/m` busca na rede primeiro ao navegar. Fazer a
  Fase 1 semanas antes da virada; uma aba aberta desde antes da Fase 1 e nunca
  recarregada quebra na virada.

### 7.5 Railway (Fase 2): itens que faltavam

- **Gateway e CORS:** no Supabase, quem responde ao CORS de REST, Auth e
  Storage é a plataforma. No Railway, o gateway (Kong ou outro) precisa
  aceitar no preflight os cabeçalhos que o front manda:
  - `apikey`, `authorization`, `x-client-info` e `content-type`;
  - `accept-profile`/`content-profile` (327 usos de `.schema(...)` no front,
    fora os testes);
  - `prefer`, `range` e `x-upsert` (uploads com `upsert: true`);
  - `x-supabase-api-version`, `sentry-trace` e `baggage`.

  Também precisa expor `Content-Range`, que as 46 consultas com
  `count: 'exact'` leem. Teste no ensaio: abrir o app apontado para o Railway
  e procurar erro de CORS no console.
- **Realtime self-hosted é multi-tenant:** a conexão é ligada a um tenant pelo
  host da requisição, e a configuração do tenant (segredo JWT, limites) fica
  no banco do próprio Realtime. Conferir três coisas: que o gateway entrega a
  conexão ao tenant certo; que o tenant aceita HS256 e ES256 (2.2); e que os
  limites (usuários simultâneos, joins e eventos por segundo, canais por
  cliente) não ficam abaixo dos de hoje, porque os valores de exemplo do
  self-hosted são baixos.
- **Edge runtime:**
  - **Imports sem versão fixa:** há 234 imports de `@supabase/supabase-js@2`
    (113 por esm.sh e 121 por jsr) e `https://deno.land/x/sentry/index.mjs`
    sem versão nenhuma (em `_shared/sentry.ts`, importado por 65 funções). No
    Supabase, cada deploy congelou a versão do dia. No Railway, fixar as
    versões (import map e lockfile) e baixar tudo no build da imagem, sem
    depender de esm.sh ou deno.land a cada cold start.
  - **Limites do roteador principal:** tempo de relógio e memória não podem
    ficar menores que os de produção. Os 9 usos de `EdgeRuntime.waitUntil`
    (trabalho que continua depois da resposta) dependem disso.
  - **HTML:** no domínio `supabase.co`, o Supabase serve como `text/plain` a
    resposta `text/html` de um GET de função (proteção contra phishing;
    conferir na documentação). O self-hosted não faz isso, então `precificacao`
    e `htmltest` passariam a renderizar uma página no domínio novo.
  - **Ambiente:** passar só os segredos da seção 1, sem herdar variáveis do
    `.env` de exemplo do self-hosted. Lá `SITE_URL` vale
    `http://localhost:3000`, e no nosso código ele é base de link em 18
    arquivos: 16 como reserva de `PUBLIC_APP_URL` e 2 direto
    (`invite-core-leader` e `core-promote-leader-contact`, seção 1).
- **Tokens já emitidos:** os JWT de hoje têm
  `iss = https://blrufsaciiefiujeeifn.supabase.co/auth/v1`. Conferir no ensaio
  que nenhum serviço do Railway (GoTrue no refresh, Storage, Realtime) exige
  um `iss` igual ao novo `API_EXTERNAL_URL`.
- **O que não precisa:** nenhuma função abre conexão direta com o Postgres
  (não há driver, e `SUPABASE_DB_URL` não é lido), então o pooler só serve
  para acesso externo (2.4). O repo não tem Auth Hook: nenhuma migration cria
  função de hook. Conferir no painel mesmo assim (2.1).

### 7.6 O que a revisão conferiu nos números

- **Segredos:** 86 nomes no código (87 com `OPENAI_API_KEY`) e 38
  cadastrados, 7 deles da plataforma. 30 linhas têm Prod = sim (27 nossos e 3
  da plataforma). Os marcados como sem cadastro e sem padrão foram abertos no
  código e confirmados: `VANGUARD_CHAT_EMAIL_CRON_SECRET`,
  `MATCH_ALERTS_SECRET` (`secretEquals` recusa segredo vazio),
  `MATCH_VAPID_*`, `SENTRY_DSN`, `ATLAS_DELIVER_CARTAS_CRON_SECRET`,
  `MAESTRO_METRICS_CRON_SECRET` e `RESEND_WEBHOOK_SECRET`.
- **Buckets, policies, jobs e realtime:** 6 de 18 buckets fora das migrations
  ativas; 28 de 64 policies, todas cobertas por `20261125161000`; 5 de 12
  jobs em migrations ativas; 19 de 19 tabelas do realtime cobertas.
- **URLs absolutas:** uma varredura de todas as colunas texto e json do banco
  de dev (fora dos schemas de sistema, `auth.users` incluído) achou só as 7
  colunas e as 838 linhas de 4.2.
- **Não conferidos:** os números de cabeçalho que não estão nos arquivos
  levantados (1,7 GB, 1.224 usuários, 855 MB e 6 segredos no vault). Vieram do
  levantamento do plano.
