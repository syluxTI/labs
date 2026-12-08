# Espelho da produção (Docker)

Cópia local e isolada da produção do BRL Labs: banco de dados completo, login (Auth), API, Storage com os arquivos, Edge Functions e Studio. Tudo roda em Docker, em um stack Supabase **separado** do stack de dev (`npm run supabase:start`), e os dois podem rodar ao mesmo tempo.

É o primeiro passo da migração do banco para um ambiente definitivo (RDS, Railway ou Azure, ainda a definir). O dump gerado aqui é o mesmo que vai alimentar esse ambiente.

| Serviço | Espelho | Dev (para comparar) |
|---|---|---|
| API / Auth / Storage / Functions | http://127.0.0.1:55421 | :54321 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:55422/postgres` | :54322 |
| Studio | http://127.0.0.1:55423 | :54323 |
| E-mails do Auth (Mailpit) | http://127.0.0.1:55424 | :54324 |
| Front (`npm run dev:mirror`) | http://localhost:8081 | :8080 (aponta para prod) |

## ⚠️ Dados pessoais

O espelho contém **dados reais de clientes**: nomes, e-mails, hashes de senha, documentos enviados. Trate esta máquina como um ambiente de produção (LGPD):

- `.env`, `dumps/` e `storage-cache/` estão no `.gitignore`. Nunca os copie para fora da máquina nem anexe em chat ou issue.
- Quando não precisar mais, apague tudo (veja [Remover tudo](#remover-tudo)).

## Primeira vez

Pré-requisitos: Docker, Node e `npm install` já rodado na raiz do repo. As imagens do Supabase são as mesmas do stack de dev.

1. **Credenciais.** O jeito mais simples é o login do CLI, uma vez por máquina:
   ```bash
   npx supabase login   # abre o navegador; confirme e cole o código de verificação no terminal
   ```
   Com o login, o `dump` conecta na produção com um papel temporário, sem a senha do banco, e busca a service_role pela API da sua conta. O vínculo com a produção fica num diretório só de leitura (`.prod-link/`, fora do git), separado do repositório e do espelho.

   Alternativa sem login: copie `.env.example` para `.env` e preencha:
   - `PROD_DB_URL`: botão **Connect** → **Session pooler**. Cole a URI como está, com `[YOUR-PASSWORD]`.
   - `PROD_DB_PASSWORD`: a senha do banco.
   - `PROD_SERVICE_ROLE_KEY`: **Project Settings → API Keys** (service_role ou secret key).

2. **Dump da produção** (só leitura):
   ```bash
   npm run mirror -- dump
   ```
   Gera `dumps/<data>/` com `roles.sql`, `schema.sql`, `data.sql`, `platform-extras.sql` e `versions.env` (versões do Postgres, Auth, Storage e API da produção). `dumps/latest` aponta para o mais recente.

3. **Subir o espelho e restaurar:**
   ```bash
   npm run mirror -- up        # na 1ª vez sobe sem a API (o banco ainda está vazio)
   npm run mirror -- restore   # carrega o dump e reinicia com a API
   ```
   O `restore` termina com uma conferência (usuários, empresas, arquivos, triggers desligados).

4. **Arquivos do Storage:**
   ```bash
   npm run mirror -- storage --dry-run   # só mostra quantos arquivos e o tamanho
   npm run mirror -- storage             # baixa da produção e envia ao espelho
   ```
   Os arquivos ficam em cache em `storage-cache/`. Se cair no meio, rode de novo: o que já foi baixado não é baixado outra vez. Para copiar um bucket só, use `--bucket=core-documents`.

5. **Front apontando para o espelho:**
   ```bash
   npm run dev:mirror   # http://localhost:8081
   ```
   Os usuários entram com **a mesma senha da produção**.

## Popular o banco de dev em vez do espelho

Para ter os dados da produção no banco de desenvolvimento (`npm run supabase:start`, porta 54322), sem subir um segundo stack:

```bash
npm run mirror -- dump
npm run mirror -- restore --dev
npm run mirror -- storage --dev --dry-run   # depois sem --dry-run para copiar os arquivos
```

- **Só os dados são trocados.** A estrutura continua a das migrations do repositório.
- **Checagem prévia:** antes de alterar qualquer coisa, o comando compara as tabelas e colunas do dump com as do dev. Se a produção tiver algo que o dev não tem, ou o dev exigir uma coluna que a produção não preenche, ele lista as diferenças e para sem alterar nada. Nesse caso, alinhe as migrations ou use o espelho separado.
- **Backup:** os dados atuais do dev são salvos em `dumps/dev-backup-<data>/`. Para voltar, use `npm run mirror -- restore --dev infra/prod-mirror/dumps/dev-backup-<data>`, ou `npm run supabase:reset` para voltar às migrations e ao seed.
- **Proteções:** as mesmas do espelho (cron, `pg_net`, triggers, bloqueio de DNS, sessões). As contas de teste do seed (`cliente.teste` etc.) somem, porque passam a valer os usuários da produção.
- **Cuidado com o reset:** `npm run supabase:reset` apaga os dados da produção do dev.
- **Depois de reiniciar o stack de dev** (`supabase stop/start`), rode `npm run mirror -- protect --dev`. O bloqueio de DNS da produção fica nos containers e se perde no reinício. As demais proteções ficam gravadas no banco.
- **Versões:** a produção roda Auth e Storage mais novos que o padrão do CLI. Para os dados encaixarem, o dev passa a usar as mesmas versões, fixadas em `supabase/.temp/gotrue-version` e `storage-version`, fora do git. Se a checagem acusar tabelas ou colunas de `auth`/`storage`, atualize esses arquivos com as versões de `dumps/latest/versions.env` e reinicie o stack.
- **Schema `quarantine`:** as tabelas dele que só existem na produção (backups avulsos de correções de dados) não são levadas.

## Atualizar o espelho

```bash
npm run mirror -- dump && npm run mirror -- restore && npm run mirror -- storage
```

O `restore` apaga o banco do espelho e recria a partir de `dumps/latest`. A cópia de arquivos reaproveita o cache e só baixa o que for novo.

## O espelho nunca age sobre a produção

O banco da produção tem cron jobs e triggers que chamam Edge Functions da produção por URL. Um espelho ingênuo dispararia essas chamadas, e as funções mandariam e-mails e fariam mudanças em dados reais. Por isso:

1. **Cron jobs** são todos desligados no restore.
2. **A fila do `pg_net`** (requisições HTTP pendentes) não é copiada.
3. **Triggers que fazem HTTP** (pg_net, database webhooks) ou citam o host da produção são desligados e listados em `mirror_meta.disabled_triggers`.
4. **Segredos do Vault** não vêm no dump, então nenhuma chamada sai autenticada.
5. **Bloqueio de DNS:** dentro dos containers do banco e das Edge Functions, `blrufsaciiefiujeeifn.supabase.co` não resolve. O `up` e o `restore` reaplicam isso a cada subida.
6. **E-mails do Auth** (recuperação de senha etc.) caem no Mailpit local.
7. **Sessões** copiadas da produção são apagadas.

As Edge Functions do espelho são as do repo (`supabase/functions`, via link simbólico) e usam o `supabase/functions/.env` local. Elas **não** têm os segredos da produção (Resend, Google etc.), então o que depende deles falha no espelho, como esperado.

## O que o dump padrão do Supabase perde, e como foi coberto

O `supabase db dump` não inclui os schemas da plataforma (`auth`, `storage`). Por isso o `dump` também exporta esses dois schemas, e o `sql/platform_extras.py` gera o `platform-extras.sql`, que só cria no destino o que estiver faltando:

- as **policies (RLS) do Storage**, inclusive as do `core-documents`, que foram criadas à mão em produção e não estão nas migrations;
- os **triggers do projeto em `auth.users`** (ex.: `sync_profile_email_on_auth_change`).

O `up` fixa no espelho as **mesmas versões** de Auth, Storage e API da produção (lidas no dump), para as tabelas internas desses serviços terem as mesmas colunas.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run mirror -- dump` | Dump da produção para `dumps/<data>/` |
| `npm run mirror -- up` | Sobe o espelho |
| `npm run mirror -- restore` | Recria o banco do espelho a partir de `dumps/latest` |
| `npm run mirror -- storage [--dry-run] [--bucket=x]` | Copia os arquivos do Storage |
| `npm run mirror -- status` | URLs e chaves do espelho |
| `npm run mirror -- psql` | psql no banco do espelho |
| `npm run mirror -- down` | Para o espelho (os dados ficam no volume Docker) |

Para usar outro arquivo de credenciais: `MIRROR_ENV_FILE=/caminho/.env npm run mirror -- dump`.

## Remover tudo

```bash
npm run mirror -- down --no-backup                         # para e apaga os volumes Docker
rm -rf infra/prod-mirror/{dumps,storage-cache,.env} .env.mirror
```

## Próximo passo: RDS, Railway ou Azure

O `roles.sql` + `schema.sql` + `data.sql` deste dump são o ponto de partida da migração. Antes de escolher o destino, considere:

- **O app depende de serviços do Supabase além do banco**: Auth (login), API (PostgREST), Storage e Edge Functions. Levar só o Postgres para RDS, Railway ou Azure exige rodar esses serviços em outro lugar (Supabase self-hosted apontando para o banco externo) ou trocá-los.
- **Extensões:** o banco usa `pg_cron`, `pg_net`, `supabase_vault`, `pg_graphql`, `pgcrypto`, `uuid-ossp` e `pg_stat_statements`. `pg_net` (as chamadas HTTP dos triggers e crons), `supabase_vault` (os segredos) e `pg_graphql` são do Supabase e não existem no RDS nem no Azure Database for PostgreSQL. Lá, essas partes precisam ser reescritas. Na Railway, dá para rodar a própria imagem `supabase/postgres`, que já traz tudo.
- **Roles:** as policies dependem dos papéis `anon`, `authenticated` e `service_role` e da função `auth.uid()`.

Este espelho serve para testar cada uma dessas mudanças sem risco para a produção.
