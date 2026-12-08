# Runbook — fusão das contas All Vida (Karen) + correção do e-mail

**Data:** 2026-07-25 · **Migração:** `supabase/migrations/20260725210000_allvida_merge_contas_karen.sql`

A cliente KAREN DANTAS SOARES DE LIMA (All Vida) tem duas contas criadas com 30 min de diferença em
2026-04-23. A primeira nasceu com um typo no e-mail (`.com.be`) e carrega o vínculo comercial; a
segunda nasceu do evento Maestro com o e-mail correto e é onde ela de fato trabalhou.

| | conta A (**sobrevivente**) | conta B (**aposentada**) |
|---|---|---|
| uuid | `16825461-9177-46c6-aad4-ccdd5fdd4523` | `60c9d109-f65c-4a2f-ab91-18e0ba5254e7` |
| e-mail hoje | `diretoria@allvida.com.be` ← typo | `diretoria@allvida.com.br` |
| tem | engagement CORE `08d71f42`, acessos core/match/maestro | 56 subs Maestro, PSA 360, 14+4 Pulso, 20 Atlas |

**Resultado esperado:** uma conta só — `16825461…` com e-mail `diretoria@allvida.com.br`, contendo
CORE + Maestro + Pulso. A conta B fica desativada como rollback por ~30 dias.

O trabalho tem **duas metades**, e a segunda **não pode** ser feita por SQL.

---

## Parte 1 — dados (migração SQL)

Aplicada pelo caminho padrão do repo: **merge na `main`** (a integração Supabase↔GitHub aplica).
Conferir depois com `npx supabase migration list --linked` (colunas Local e Remote devem bater).

Já validada localmente (ver "Como foi testada" no fim).

## Parte 2 — troca de e-mail (admin API — **nunca** por SQL)

`auth.identities` guarda o e-mail em **duas** colunas (`email` e `identity_data->>'email'`). Um
`UPDATE auth.users` direto deixa `identities` obsoleto e pode quebrar o login. A troca tem que passar
pelo GoTrue, via a edge function já existente **`update-user-email`** (ela faz
`auth.admin.updateUserById(…, { email, email_confirm: true })` e sincroniza `shared.profiles.email`).

São **três chamadas nesta ordem** — cada uma libera o endereço da seguinte, porque
`auth.users.email` é único:

| # | conta | de | para |
|---|---|---|---|
| 1 | **B** `60c9d109…` | `diretoria@allvida.com.br` | `diretoria+dup20260725@allvida.com.be` |
| 2 | **A** `16825461…` | `diretoria@allvida.com.be` | **`diretoria@allvida.com.br`** ← a correção |
| 3 | **B** `60c9d109…` | `diretoria+dup20260725@allvida.com.be` | `diretoria@allvida.com.be` |

### Opção 1 — pela UI (preferida)

`/admin/usuarios` → localizar a usuária → **Editar** (`EditUsuarioDialog`) → alterar o e-mail.
Repetir para cada uma das três linhas da tabela acima, na ordem.

### Opção 2 — via GoTrue admin API (service_role)

**A edge function `update-user-email` NÃO serve com a service_role key.** Ela chama
`supabaseAdmin.auth.getUser(token)` e depois `has_role(caller,'admin')` — precisa de um JWT de
*usuário* admin. A service_role key não é token de usuário e não passa nessa checagem.

Com a service_role key o caminho é a admin API do GoTrue direto. Os triggers do banco cobrem o
resto: `sync_profile_email_on_auth_change` → `shared.sync_profile_email_from_auth()` atualiza
`shared.profiles.email` **e** `public.company_contacts.email` (casando `lower(cc.email) =
lower(OLD.email)` dentro da empresa do usuário), e o GoTrue cuida de `auth.identities`
(`email` + `identity_data->>'email'`).

```bash
SR=$(grep -m1 '^SUPABASE_SERVICE_ROLE=' .env | cut -d= -f2-)   # nunca ecoar
SUPABASE_URL="https://blrufsaciiefiujeeifn.supabase.co"

setmail() {  # $1 = userId, $2 = novo e-mail
  curl -sS -X PUT "$SUPABASE_URL/auth/v1/admin/users/$1" \
    -H "apikey: $SR" -H "Authorization: Bearer $SR" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$2\",\"email_confirm\":true}"
}

setmail 60c9d109-f65c-4a2f-ab91-18e0ba5254e7 "diretoria+dup20260725@allvida.com.be"  # 1
setmail 16825461-9177-46c6-aad4-ccdd5fdd4523 "diretoria@allvida.com.br"              # 2 <- a correção
setmail 60c9d109-f65c-4a2f-ab91-18e0ba5254e7 "diretoria@allvida.com.be"              # 3
```

Conferir entre cada chamada; um erro de e-mail duplicado significa que a anterior não liberou o
endereço — parar e investigar, não insistir.

### Opção 3 — via curl na edge function (JWT de admin)

```bash
SUPABASE_URL="https://blrufsaciiefiujeeifn.supabase.co"
ADMIN_JWT="<access_token de um usuário admin>"

call() {  # $1 = userId, $2 = novo e-mail
  curl -sS -X POST "$SUPABASE_URL/functions/v1/update-user-email" \
    -H "Authorization: Bearer $ADMIN_JWT" \
    -H "Content-Type: application/json" \
    -d "{\"userId\":\"$1\",\"email\":\"$2\"}"
  echo
}

call 60c9d109-f65c-4a2f-ab91-18e0ba5254e7 "diretoria+dup20260725@allvida.com.be"   # 1
call 16825461-9177-46c6-aad4-ccdd5fdd4523 "diretoria@allvida.com.br"               # 2  <- a correção
call 60c9d109-f65c-4a2f-ab91-18e0ba5254e7 "diretoria@allvida.com.be"               # 3
```

> O body é `{ userId, email }` — conferido em `supabase/functions/update-user-email/index.ts:43`.
> Um **409** na chamada 2 significa que a 1 não liberou o endereço — parar e conferir; não insistir.

### Efeitos automáticos (verificados, não precisa fazer à mão)

- `sync_profile_email_on_auth_change` atualiza `shared.profiles.email` nas três chamadas.
- Na **chamada 2**, `sync_company_contact_email_on_auth_change` também corrige o contato
  `d54cfeac` (KAREN, SÓCIA, `is_primary`) da empresa `4b195981` de `.com.be` → `.com.br`. Desejado.

### Opcional — banir a conta B no GoTrue

O passo 5 da migração (acessos revogados + `is_active=false`) já barra o uso pela aplicação. Para
reforçar no nível do login, com a **service-role key** (não existe edge function pra isso):

```bash
curl -sS -X PUT "$SUPABASE_URL/auth/v1/admin/users/60c9d109-f65c-4a2f-ab91-18e0ba5254e7" \
  -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" -d '{"ban_duration":"876000h"}'
```

---

## Ordem e janela

Migração primeiro, verificar, e-mails **logo em seguida** — de preferência na mesma janela. As duas
contas tiveram login em 2026-07-25; entre um passo e outro, se ela entrar em B, verá Maestro e Pulso
vazios. **Avisar o CS antes.**

## Verificação pós-execução

```sql
-- 1. e-mails consistentes nas 3 fontes (nenhuma linha = tudo certo)
select u.id, u.email as auth_email, i.email as ident_email,
       i.identity_data->>'email' as ident_data_email, p.email as profile_email
  from auth.users u
  join auth.identities i on i.user_id = u.id
  join shared.profiles p on p.id = u.id
 where u.id in ('16825461-9177-46c6-aad4-ccdd5fdd4523','60c9d109-f65c-4a2f-ab91-18e0ba5254e7')
   and (u.email <> i.email or u.email <> i.identity_data->>'email' or u.email <> p.email);

-- 2. conta B não pode sobrar em nenhuma coluna uuid fora de shared.*/quarantine.*
--    (mesma varredura que levantou o inventário; esperado: zero linhas)
select c.table_schema||'.'||c.table_name as tbl, c.column_name,
       (xpath('/row/c/text()', query_to_xml(
          format('select count(*) as c from %I.%I where %I = %L', c.table_schema, c.table_name,
                 c.column_name, '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'), false, true, '')))[1]::text::int as n
  from information_schema.columns c
  join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name
   and t.table_type='BASE TABLE'
 where c.table_schema in ('atlas','core','leads','maestro','match','public','salus','vanguard')
   and c.data_type='uuid';
-- filtrar n > 0
```

3. **Teste real:** login em `diretoria@allvida.com.br` → `/maestro` mostra PSA 360 e as 56
   atividades; `/pulso` mostra as 14; o CORE (engagement `08d71f42`) segue na empresa com CNPJ.

## ✅ EXECUTADO — 2026-07-26

**Parte 1 (dados):** PR [#165](https://github.com/GitBRL/brllabs/pull/165) mergeado em `main`
(squash `60bf0eeb`); a integração aplicou `20260725210000` em prod (Local e Remote batendo em
`migration list --linked`).

**Parte 2 (e-mail):** as 3 chamadas rodaram pela admin API do GoTrue (service_role), na ordem, e a
conta B ficou banida (`banned_until` 2126). Estado final conferido:

| conta | auth.users | auth.identities | identity_data | shared.profiles | consistente |
|---|---|---|---|---|---|
| A `16825461` | `diretoria@allvida.com.br` | idem | idem | idem | ✅ |
| B `60c9d109` | `diretoria@allvida.com.be` | idem | idem | idem | ✅ (banida, `is_active=false`) |

Conteúdo na conta A: 56 Maestro, 14 Pulso (+4 archive), 2 Instagram, 1 site, 1 enrollment, 1
business_profile, 1 produto (PSA 360 na empresa canônica). 0 submissões apontando para a empresa
duplicada. Atlas: 0 vivas, 20 em quarentena. Empresa órfã `d0dffcd7` removida. Engagement CORE
`08d71f42` intacto na conta A. `company_contacts` da Karen (SÓCIA, primary) migrou para `.com.br`
via trigger. Acessos ativos em A: core, maestro, match, **salus**. Conta B: 0 acessos ativos.

### Descoberta durante a verificação: `dw_product_access_to_company_products`

Depois da fusão, a conta B ficou com **0** linhas em `shared.company_products` (tinha 2 em
`4069d883`), o que **não** é efeito desta migração — o passo 7 só mexe em `d0dffcd7`.

A causa é o trigger `dw_product_access_to_company_products` (AFTER INSERT OR UPDATE em
`shared.product_access`): quando `revoked_at` deixa de ser NULL ele **apaga** a linha espelho em
`company_products`; quando é NULL, insere. Ou seja, o passo 5 (revogar os acessos de B) derrubou o
espelho pela própria regra da plataforma. É o comportamento correto, e é **auto-reversível**:
desrevogar o `product_access` de B recria as linhas pelo mesmo trigger. O mesmo trigger é o que
criou sozinho o `company_products` de `salus` para a conta A.

## Rollback

A conta B **não é deletada** — segue existindo, só desativada e banida.
Para reativar: `ban_duration: "none"` na admin API + `is_active=true` + desrevogar `product_access`
(o `company_products` volta sozinho pelo trigger acima).

1. **E-mails:** as mesmas 3 chamadas na ordem inversa (A volta a `.com.be`, B volta a `.com.br`).
2. **Dados:** `quarantine._allvida_movidos_20260725` tem as PKs de todas as linhas que trocaram de
   dono (79 no teste local) — `update … set user_id = '60c9d109…' where id in (…)` por tabela.
   O `company_id` das 18 submissões Maestro volta de `4b195981` para `4069d883`.
3. **Maestro:** restaurar `paid_subscriptions` → `subscriptions` → `products` (nesta ordem, por causa
   da FK) a partir de `quarantine._allvida_maestro_*_20260725`.
4. **Atlas:** reinserir de `quarantine._allvida_atlas_*_20260725`.
5. **Acessos:** `quarantine._allvida_shared_access_20260725` tem o jsonb de todas as linhas `shared.*`
   das duas contas antes da fusão.

## Expurgo (~30 dias, a partir de 2026-08-24)

Passado o período sem incidente: `drop table quarantine._allvida_*_20260725` e hard-delete da conta B.

> ⚠️ **Não usar a edge function `delete-user` sem revisar.** Ela apaga `profiles` **antes** de
> `auth.users`, e várias FKs de `core.*` são `NO ACTION`/`RESTRICT` — uma falha no meio deixa a conta
> num meio-termo irrecuperável.

---

## Como foi testada (2026-07-25, stack local)

1. `npm run supabase:reset` com a migração no lugar → **no-op limpo**
   (`contas ausentes — verificação pulada`), replay completo sem erro.
2. Fixture reproduzindo a forma exata de prod (56/14/4/20 linhas, stub em A, PSA 360 em B, as duas
   empresas duplicadas, `company_subscriber_id(canônica) = A`) → migração rodou fim a fim, todas as
   asserções do passo 8 passaram.
2b. **Contagens variáveis:** com uma atividade Maestro e uma Pulso a mais na conta B (57/15), a
   migração passou igual. As verificações são de **conservação** (`A_depois = A_antes + B_antes`,
   capturado no passo 0), não números fixos — uma versão anterior cravava 56/14 no arquivo e teria
   abortado sozinha, já que a cliente segue produzindo atividades entre o levantamento e o deploy.
   Teste negativo: apagando 1 linha da conta A, a verificação aborta com
   `ficou com 56 linha(s) na conta A; esperado 57`.
3. Conferência independente do resultado: 56 Maestro + 14 Pulso (+4 archive) + 2 IG + 1 site + 1
   enrollment + 1 business_profile na conta A; 1 produto (PSA 360, empresa canônica); 18 submissões
   com `company_id` reescrito para a canônica; 0 linhas Atlas vivas e 20 em quarentena; B com 0
   acessos ativos e `is_active=false`; engagement CORE intacto em A; empresa órfã `d0dffcd7` removida.
4. **Contraprova da armadilha de FK:** apagar `maestro.paid_subscriptions` de B *antes* de mover o
   produto **destrói o PSA 360 e anula `product_id` das 56 submissões**. É exatamente o que a ordem
   dos passos 1a→1d evita.
5. Reexecução da migração sobre o banco já fundido → **idempotente** (no-op, contagens preservadas).
