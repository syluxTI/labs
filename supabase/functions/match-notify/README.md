# match-notify

Disparada quando um membro clica em "Dar Match" num anúncio do BRL Match.

## Fluxo

1. Cria/upserta row em `match.interests` (status `pending` → `mutual` se reciprocidade).
2. **Email** pro dono via Resend (template renderizado de `match.notification_templates`).
3. **WhatsApp** pro dono via **uazapi** (instance em `public.whatsapp_instances`).
4. Grava resultado em `match.interests.notify_email_status` / `notify_whatsapp_status` pra audit.

Notificações são best-effort — falhas não bloqueiam o `interest` criado.

## Env vars

| Nome | Obrigatório | Default | Usado pra |
|---|---|---|---|
| `RESEND_API_KEY` ou `CONSULTORIA_RESEND_API_KEY` | sim | — | Auth Resend |
| `MATCH_EMAIL_FROM` ou `COMPANY_EMAIL_FROM` | não | `BRL Match <noreply@mail.brleducacao.com.br>` | Header `From:` |
| `PUBLIC_APP_URL` ou `SITE_URL` | não | `https://brllabs.com.br` | Base pra `matches_url` |

WhatsApp não usa env var — o edge function lê instance de `public.whatsapp_instances` (mesmo padrão das outras funções uazapi do projeto).

## CTA do email (mailto)

O email enviado pro dono tem botão "Responder para {sender_name}" apontando pra:

```
mailto:<sender_email>?subject=BRL%20Match%20%E2%80%94%20<listing_title>
```

Ao clicar, abre o cliente de email nativo do dono já endereçado ao sender, com subject `BRL Match — <título do anúncio>` pré-preenchido. O conteúdo do email é configurável pelo admin em `/match/admin/notificacoes` (templates `match_received` e `match_mutual`).

Link de fallback "Ver no BRL Match" fica no rodapé pra caso o dono prefira responder via app.

## CTA do WhatsApp (wa.me)

A mensagem WhatsApp enviada pro dono inclui um link wa.me pré-composto apontando pro sender:

```
https://wa.me/<sender_phone_digits>?text=Oi%20{sender_name},%20vi%20seu%20interesse...
```

Ao clicar, abre WhatsApp já endereçado pro sender com mensagem inicial referenciando o anúncio. O template do WhatsApp tem `{{wa_me_link}}` interpolado no body — admin pode editar o texto ao redor em `/match/admin/notificacoes`.

## Variáveis disponíveis nos templates

Email (templates structured: `title`, `intro`, `cta_label`, `footer_note`):

- `{{sender_name}}` — Nome do membro que deu match
- `{{sender_company}}` — Empresa do sender
- `{{matches_url}}` — `/match/matches` no BRL Match
- `{{reply_mailto_url}}` — mailto: pré-composto pro dono responder ao sender (usado automaticamente pelo CTA)

WhatsApp (body livre):

- `{{sender_name}}`, `{{sender_company}}`
- `{{product_text}}` — linha "📦 Sobre: <produto>" ou vazia
- `{{contacts_text}}` — bloco com WhatsApp e email do sender
- `{{wa_me_link}}` — link wa.me pro CTA "Falar com {sender_name} agora"
- `{{matches_url}}` — fallback pra responder no app

## Audit

Após cada disparo, escreve em `match.interests`:

- `notify_email_status` — `sent` \| `skipped_no_email` \| `failed:<motivo>` (ex.: `failed:no_resend_key`, `failed:resend_502`, `failed:no_template`)
- `notify_whatsapp_status` — `sent` \| `skipped_no_phone` \| `failed:<motivo>` (ex.: `failed:no_template`, `failed:no_whatsapp_instance`, `failed:uazapi_returned_error`)

Consultar via:

```sql
SELECT id, from_company_id, to_company_id, listing_id, status,
       notify_email_status, notify_whatsapp_status, created_at
FROM match.interests
ORDER BY created_at DESC
LIMIT 50;
```

## Telefones

Edge function aceita telefone em qualquer formato e normaliza via `formatPhone()` em `_shared/uazapi.ts` (strip não-dígitos, adiciona `55` se faltar). O input do MatchProfileEditor valida E.164 (`^\+\d{10,15}$`) pra deixar consistente, mas dados legados em outros formatos continuam funcionando.
