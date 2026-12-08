#!/usr/bin/env bash
# Espelho da produção em Docker (stack Supabase completa, separada do dev).
#
#   mirror.sh dump      Dump da produção → dumps/<data>/ (roles, schema, dados, extras)
#   mirror.sh up        Sobe o stack do espelho nas versões da produção
#   mirror.sh restore   Recria o banco do espelho a partir de dumps/latest
#   mirror.sh restore --dev [dir]   Troca os DADOS do banco de dev (supabase:start)
#                       pelos do dump (o schema continua o das migrations)
#   mirror.sh storage   Copia os arquivos do Storage da produção (--dry-run: só totais;
#                       --dev: para o Storage do stack de dev)
#   mirror.sh protect [--dev]  Reaplica o bloqueio de DNS da produção nos containers
#                       (perde-se quando o stack reinicia; o resto fica no banco)
#   mirror.sh status    URLs e chaves do espelho
#   mirror.sh psql      Abre o psql no banco do espelho
#   mirror.sh down      Para o espelho (os dados ficam no volume Docker)
#
# Credenciais da produção: OU o login do CLI (npx supabase login — o dump usa um
# papel temporário e a service_role vem da API da conta), OU infra/prod-mirror/.env
# com URL+senha do banco (veja .env.example). MIRROR_ENV_FILE=<arquivo> usa outro .env.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
DUMPS="$HERE/dumps"
SUPABASE="$REPO/node_modules/.bin/supabase"
PROJECT_ID="brllabs-prod-mirror"
DB_CONTAINER="supabase_db_${PROJECT_ID}"
EDGE_CONTAINER="supabase_edge_runtime_${PROJECT_ID}"
PROD_HOST="blrufsaciiefiujeeifn.supabase.co"
RESTORED_MARK="$HERE/supabase/.temp/mirror-restored"
PROD_REF="${PROD_HOST%%.*}"
# Workdir só para ler a produção pelo login do CLI (fica "linkado" a prod).
# Separado do repo e do espelho, para nenhum comando deles alcançar prod.
LINKDIR="$HERE/.prod-link"
DEV_PROJECT_ID="$(sed -n 's/^project_id = "\(.*\)"/\1/p' "$REPO/supabase/config.toml")"

# Aponta os helpers (psql_admin, sinkhole…) para o stack de dev.
use_dev_stack() {
  DB_CONTAINER="supabase_db_${DEV_PROJECT_ID}"
  EDGE_CONTAINER="supabase_edge_runtime_${DEV_PROJECT_ID}"
}

log() { printf '\033[1;34m▸\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m✗\033[0m %s\n' "$*" >&2; exit 1; }

supa() { (cd "$HERE" && "$SUPABASE" --workdir "$HERE" "$@"); }

load_env() {
  local file="${MIRROR_ENV_FILE:-$HERE/.env}"
  if [[ -f "$file" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$file"
    set +a
  fi
  # Valores do modelo (.env.example) contam como não preenchidos.
  [[ "${PROD_DB_URL:-}" == *REGIAO* ]] && PROD_DB_URL=""
  : "${PROD_SUPABASE_URL:=https://${PROD_HOST}}"
}

# Comandos de conta do CLI rodam no workdir isolado (senão o CLI sobe até o
# supabase/ do repo e grava cache do projeto de prod lá).
supa_link() {
  mkdir -p "$LINKDIR/supabase"
  [[ -f "$LINKDIR/supabase/config.toml" ]] \
    || printf 'project_id = "brllabs-prod-link"\n' > "$LINKDIR/supabase/config.toml"
  (cd "$LINKDIR" && "$SUPABASE" --workdir "$LINKDIR" "$@")
}

cli_logged_in() { supa_link projects list > /dev/null 2>&1; }

# Prepara o workdir linkado a prod (sem senha: o CLI usa um papel temporário).
prepare_link() {
  if [[ "$(cat "$LINKDIR/supabase/.temp/project-ref" 2>/dev/null)" != "$PROD_REF" ]]; then
    log "Vinculando o workdir de leitura ao projeto $PROD_REF…"
    supa_link link --project-ref "$PROD_REF" < /dev/null || die "Falha ao vincular ao projeto $PROD_REF."
  fi
}

# service_role da produção: do .env ou, com o login do CLI, da API da conta.
ensure_service_key() {
  [[ -n "${PROD_SERVICE_ROLE_KEY:-}" ]] && return 0
  cli_logged_in || return 0
  PROD_SERVICE_ROLE_KEY="$(supa_link projects api-keys --project-ref "$PROD_REF" -o json 2>/dev/null \
    | python3 -c 'import sys,json; print(next((k["api_key"] for k in json.load(sys.stdin) if k.get("name") == "service_role"), ""))' 2>/dev/null || true)"
  export PROD_SERVICE_ROLE_KEY
}

# URL do banco de origem com a senha já codificada (nunca é impressa).
source_db_url() {
  [[ -n "${PROD_DB_URL:-}" ]] || die "PROD_DB_URL não definido no .env."
  if [[ "$PROD_DB_URL" == *"[YOUR-PASSWORD]"* ]]; then
    [[ -n "${PROD_DB_PASSWORD:-}" ]] || die "PROD_DB_URL tem [YOUR-PASSWORD]: defina PROD_DB_PASSWORD."
    local enc
    enc="$(PW="$PROD_DB_PASSWORD" python3 -c 'import os, urllib.parse; print(urllib.parse.quote(os.environ["PW"], safe=""))')"
    printf '%s' "${PROD_DB_URL/\[YOUR-PASSWORD\]/$enc}"
  else
    printf '%s' "$PROD_DB_URL"
  fi
}

# Cliente Postgres em container (o host não tem psql/pg_dump).
pg_image() {
  local img
  img="$(docker images --format '{{.Repository}}:{{.Tag}}' | grep -m1 'supabase/postgres:17' || true)"
  printf '%s' "${img:-public.ecr.aws/supabase/postgres:17.6.1.143}"
}
psql_source() {
  docker run --rm -i --network host -e DBURL="$SRC_URL" "$(pg_image)" \
    sh -c 'exec psql "$DBURL" -X -v ON_ERROR_STOP=1 "$@"' sh "$@"
}
psql_mirror() {
  docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 "$@"
}
# Superusuário do espelho (restore precisa de session_replication_role).
# A senha é a padrão do stack local do CLI, não um segredo.
psql_admin() {
  docker exec -i -e PGPASSWORD=postgres "$DB_CONTAINER" \
    psql -U supabase_admin -d postgres -X -v ON_ERROR_STOP=1 "$@"
}

service_version() {
  # $1 = caminho do endpoint, $2 = filtro python sobre a resposta
  local key="${PROD_SERVICE_ROLE_KEY:-}"
  [[ -n "$key" ]] || return 0
  local -a headers=(-H "apikey: $key" -H "Accept: application/openapi+json")
  [[ "$key" == eyJ* ]] && headers+=(-H "Authorization: Bearer $key")
  curl -fsS --max-time 15 "${headers[@]}" "$PROD_SUPABASE_URL$1" 2>/dev/null \
    | python3 -c "$2" 2>/dev/null || true
}

mirror_running() { docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; }

# Defesa em profundidade: dentro dos containers do espelho, o host da produção
# resolve para lugar nenhum (pg_net, cron ou edge function não alcançam prod).
# Hosts que agem sobre pessoas/sistemas reais. Com dados de prod no banco, uma
# edge function local mandaria WhatsApp/e-mail de verdade (o token da uazapi
# vem do próprio banco) — por isso eles também ficam bloqueados.
EXTERNAL_HOSTS=(
  api.resend.com          # e-mail
  graph.facebook.com      # WhatsApp Cloud API
  api.clint.digital       # CRM
  api.gsengage.com        # CRM
  api.pagar.me            # pagamentos
)

sinkhole() {
  local c h
  local -a hosts=("$PROD_HOST" "${EXTERNAL_HOSTS[@]}")
  # Instâncias de WhatsApp (uazapi) cadastradas no banco restaurado. Host sem
  # ponto é container da rede local do Docker (ex.: uma uazapi falsa de teste),
  # não um servidor da internet: fica de fora.
  if docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
    while read -r h; do [[ -n "$h" && "$h" == *.* ]] && hosts+=("$h"); done < <(
      docker exec "$DB_CONTAINER" psql -U postgres -d postgres -At -c \
        "SELECT DISTINCT regexp_replace(api_url, '^https?://([^/:]+).*$', '\\1')
           FROM public.whatsapp_instances WHERE api_url IS NOT NULL" 2>/dev/null)
  fi
  for c in "$DB_CONTAINER" "$EDGE_CONTAINER"; do
    docker ps --format '{{.Names}}' | grep -qx "$c" || continue
    for h in "${hosts[@]}"; do
      docker exec -u root "$c" sh -c \
        "grep -q ' $h\$' /etc/hosts || echo '0.0.0.0 $h' >> /etc/hosts" \
        || log "aviso: não consegui bloquear $h em $c"
    done
  done
}

write_front_env() {
  local api anon
  api="$(supa status -o env 2>/dev/null | sed -n 's/^API_URL="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')"
  anon="$(supa status -o env 2>/dev/null | sed -n 's/^ANON_KEY="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')"
  [[ -n "$api" && -n "$anon" ]] || return 0
  cat > "$REPO/.env.mirror" <<EOF
# Gerado por infra/prod-mirror/mirror.sh — front apontando para o ESPELHO.
# Use: npm run dev:mirror  (http://localhost:8081). O npm run dev normal não lê este arquivo.
VITE_SUPABASE_URL=$api
VITE_SUPABASE_ANON_KEY=$anon
EOF
}

cmd_dump() {
  load_env
  local -a from
  local pgver
  if [[ -n "${PROD_DB_URL:-}" ]]; then
    SRC_URL="$(source_db_url)"
    from=(--db-url "$SRC_URL")
    log "Conectando na origem pela URL do .env…"
    pgver="$(psql_source -At -c 'SHOW server_version' | awk '{print $1}')" || die "Falha ao conectar no banco de origem."
  elif cli_logged_in; then
    log "Conectando na produção pelo login do CLI…"
    prepare_link
    from=(--linked --workdir "$LINKDIR")
    pgver="$(cat "$LINKDIR/supabase/.temp/postgres-version" 2>/dev/null || true)"
  else
    die "Sem credenciais da produção. Rode 'npx supabase login' (recomendado) ou preencha $HERE/.env."
  fi
  ensure_service_key
  log "Postgres da origem: ${pgver:-?}"

  local ts out
  ts="$(date +%Y%m%d-%H%M%S)"
  out="$DUMPS/$ts"
  mkdir -p "$out"
  chmod 700 "$DUMPS" "$out"

  local gotrue storage rest
  gotrue="$(service_version /auth/v1/health 'import sys,json; print(json.load(sys.stdin)["version"])')"
  storage="$(service_version /storage/v1/version 'import sys; v=sys.stdin.read().strip(); print(v if v.startswith("v") else "v"+v)')"
  rest="$(service_version /rest/v1/ 'import sys,json; print("v"+json.load(sys.stdin)["info"]["version"])')"
  [[ -n "$gotrue$storage$rest" ]] || log "aviso: sem PROD_SERVICE_ROLE_KEY as versões dos serviços não serão fixadas."
  cat > "$out/versions.env" <<EOF
DUMPED_AT=$(date -Iseconds)
SOURCE_URL=$PROD_SUPABASE_URL
PG_SERVER_VERSION=$pgver
PG_MAJOR=${pgver%%.*}
GOTRUE_VERSION=$gotrue
STORAGE_VERSION=$storage
REST_VERSION=$rest
EOF
  log "Versões: auth=${gotrue:-?} storage=${storage:-?} rest=${rest:-?}"

  log "Dump dos roles…"
  "$SUPABASE" db dump "${from[@]}" --role-only -f "$out/roles.sql"
  log "Dump do schema…"
  "$SUPABASE" db dump "${from[@]}" -f "$out/schema.sql"
  log "Dump dos dados (pode demorar)…"
  "$SUPABASE" db dump "${from[@]}" --data-only --use-copy \
    -x net.http_request_queue -x net._http_response -x cron.job_run_details \
    -f "$out/data.sql"
  log "Policies e triggers de auth/storage…"
  "$SUPABASE" db dump "${from[@]}" -s auth,storage -f "$out/auth-storage.schema.sql"
  python3 "$HERE/sql/platform_extras.py" "$out/auth-storage.schema.sql" > "$out/platform-extras.sql"

  chmod 600 "$out"/*
  ln -sfn "$ts" "$DUMPS/latest"
  log "Dump pronto em $out"
  du -sh "$out"/* | sed 's/^/    /'
}

# supabase/config.toml = config.base.toml + [functions.*] do repo + versões do último dump.
gen_config() {
  local versions="$DUMPS/latest/versions.env"
  local cfg="$HERE/supabase/config.toml"
  cp "$HERE/supabase/config.base.toml" "$cfg"
  {
    printf '\n# ── [functions.*] copiadas de supabase/config.toml do repo ──\n'
    awk '/^\[functions\./{f=1} f' "$REPO/supabase/config.toml"
  } >> "$cfg"

  mkdir -p "$HERE/supabase/.temp"
  if [[ -f "$versions" ]]; then
    # shellcheck disable=SC1090
    source "$versions"
    [[ -n "${PG_MAJOR:-}" ]] && sed -i "s/^major_version = .*/major_version = $PG_MAJOR/" "$cfg"
    [[ -n "${GOTRUE_VERSION:-}" ]] && printf '%s' "$GOTRUE_VERSION" > "$HERE/supabase/.temp/gotrue-version"
    [[ -n "${STORAGE_VERSION:-}" ]] && printf '%s' "$STORAGE_VERSION" > "$HERE/supabase/.temp/storage-version"
    [[ -n "${REST_VERSION:-}" ]] && printf '%s' "$REST_VERSION" > "$HERE/supabase/.temp/rest-version"
    log "Versões fixadas pelo último dump: pg ${PG_MAJOR:-?}, auth ${GOTRUE_VERSION:-?}, storage ${STORAGE_VERSION:-?}, rest ${REST_VERSION:-?}"
  else
    log "Sem dump ainda: subindo com as versões padrão do CLI."
  fi
}

cmd_up() {
  gen_config
  start_stack
  if [[ -f "$RESTORED_MARK" ]]; then
    cmd_status
  else
    log "Espelho no ar SEM a API (o banco ainda está vazio). Próximo passo: mirror.sh restore"
  fi
}

# A API (PostgREST) não sobe com o banco vazio — ela exige os schemas expostos
# (shared, core…), que só existem depois do restore. Até lá, sobe sem ela.
start_stack() {
  log "Subindo o espelho (projeto $PROJECT_ID)…"
  if [[ -f "$RESTORED_MARK" ]]; then
    supa start || die "Falha ao subir. Se o volume do banco foi apagado, rode: mirror.sh restore"
  else
    supa start -x postgrest
  fi
  sinkhole
  write_front_env
}

cmd_restore() {
  if [[ "${1:-}" == "--dev" ]]; then
    shift
    cmd_restore_dev "$@"
    return
  fi
  local d="$DUMPS/latest"
  [[ -f "$d/data.sql" ]] || die "Nenhum dump em $d. Rode: mirror.sh dump"
  mirror_running || die "O espelho não está rodando. Rode: mirror.sh up"

  # Sem a API durante o restore: o reset deixa o banco sem os schemas dela.
  rm -f "$RESTORED_MARK"
  supa stop > /dev/null
  gen_config
  supa start -x postgrest > /dev/null
  log "Recriando o banco do espelho do zero…"
  supa db reset
  sinkhole

  log "Restaurando roles + schema + dados (transação única)…"
  {
    cat "$d/roles.sql"
    cat "$d/schema.sql"
    echo "SET session_replication_role = replica;"
    cat "$HERE/sql/notvalid-drop.sql"
    cat "$d/data.sql"
    cat "$HERE/sql/notvalid-restore.sql"
  } | psql_admin -q --single-transaction > /dev/null

  log "Policies e triggers de auth/storage…"
  psql_admin -q < "$d/platform-extras.sql"

  log "Neutralizando cron, pg_net e triggers que chamam a produção…"
  psql_admin -q -At < "$HERE/sql/sanitize.sql"
  date -Iseconds > "$RESTORED_MARK"
  log "Reiniciando o espelho com a API…"
  supa stop > /dev/null
  start_stack

  log "Restore concluído. Conferência:"
  psql_mirror -c "
    SELECT 'usuários (auth.users)' AS item, count(*)::text AS total FROM auth.users
    UNION ALL SELECT 'empresas (shared.companies)', count(*)::text FROM shared.companies
    UNION ALL SELECT 'objetos do storage (registros)', count(*)::text FROM storage.objects
    UNION ALL SELECT 'triggers desligados', count(*)::text FROM mirror_meta.disabled_triggers;"
}

# Banco de dev: o schema vem das migrations do repo, então só os DADOS são
# trocados. Antes, uma checagem compara tabelas/colunas do dump com as do dev
# e para sem alterar nada se houver diferença. Os dados atuais do dev vão para
# dumps/dev-backup-<data>/ (volte com: mirror.sh restore --dev <esse dir>, ou
# npm run supabase:reset para migrations + seed).
cmd_restore_dev() {
  local d="${1:-$DUMPS/latest}"
  local tools="$HERE/sql/dump_tools.py"
  [[ -f "$d/data.sql" ]] || die "Nenhum dump em $d. Rode: mirror.sh dump"
  use_dev_stack
  mirror_running || die "O stack de dev não está rodando. Rode: npm run supabase:start"

  # Ficam de fora, com aviso: schemas que não existem no dev e, no schema
  # quarantine (área de backups avulsos de correções feitas em prod), as
  # tabelas que não existem no dev. Tabela faltando em qualquer outro schema
  # continua barrando o restore na checagem abaixo.
  local -a skip=()
  local item
  while read -r item; do
    [[ -n "$item" ]] || continue
    [[ "$(psql_admin -At -c "SELECT to_regnamespace('$item') IS NULL")" == "t" ]] && skip+=("$item")
  done < <(python3 "$tools" schemas "$d/data.sql")
  while read -r item; do
    [[ "$item" == quarantine.* ]] && skip+=("$item")
  done < <(python3 "$tools" missing "$d/data.sql" | psql_admin -At)
  if (( ${#skip[@]} )); then
    log "Ficam de fora (só existem na origem): ${skip[*]}"
  fi

  log "Conferindo se as tabelas/colunas do dump existem no dev…"
  local problems
  problems="$(python3 "$tools" check "$d/data.sql" "${skip[@]}" | psql_admin -At)"
  if [[ -n "$problems" ]]; then
    printf '%s\n' "$problems" | sed 's/^/    /' >&2
    die "O dump não encaixa no schema do dev (acima). Nada foi alterado. Alinhe as migrations/versões dos serviços ou use o espelho separado (mirror.sh up/restore)."
  fi

  local backup
  backup="$DUMPS/dev-backup-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$backup"
  chmod 700 "$DUMPS" "$backup"
  log "Backup dos dados atuais do dev → $backup"
  (cd "$REPO" && "$SUPABASE" db dump --local --data-only --use-copy \
      -x net.http_request_queue -x net._http_response -x cron.job_run_details \
      -f "$backup/data.sql") > /dev/null 2>&1 || die "Falha no backup do dev. Nada foi alterado."
  chmod 600 "$backup/data.sql"

  log "Trocando os dados do dev pelos do dump (transação única)…"
  {
    echo "SET session_replication_role = replica;"
    echo "SET client_min_messages TO warning;"
    cat "$HERE/sql/notvalid-drop.sql"
    echo "TRUNCATE $(python3 "$tools" tables "$d/data.sql" "${skip[@]}") CASCADE;"
    python3 "$tools" filter "$d/data.sql" "${skip[@]}"
    cat "$HERE/sql/notvalid-restore.sql"
  } | psql_admin -q --single-transaction > /dev/null

  if [[ -f "$d/platform-extras.sql" ]]; then
    log "Policies e triggers de auth/storage…"
    psql_admin -q < "$d/platform-extras.sql"
  fi
  log "Neutralizando cron, pg_net e triggers que chamam a produção…"
  psql_admin -q -At < "$HERE/sql/sanitize.sql" > /dev/null
  psql_admin -q -c "NOTIFY pgrst, 'reload schema';" > /dev/null
  sinkhole

  log "Banco de dev populado. Conferência:"
  psql_admin -c "
    SELECT 'usuários (auth.users)' AS item, count(*)::text AS total FROM auth.users
    UNION ALL SELECT 'empresas (shared.companies)', count(*)::text FROM shared.companies
    UNION ALL SELECT 'objetos do storage (registros)', count(*)::text FROM storage.objects
    UNION ALL SELECT 'triggers desligados', count(*)::text FROM mirror_meta.disabled_triggers;"
  log "Para voltar: mirror.sh restore --dev $backup  (ou npm run supabase:reset)"
}

cmd_storage() {
  load_env
  ensure_service_key
  [[ -n "${PROD_SERVICE_ROLE_KEY:-}" ]] || die "Sem a service_role da produção: rode 'npx supabase login' ou preencha PROD_SERVICE_ROLE_KEY no .env."
  local envs
  local -a passthru=()
  local a
  for a in "$@"; do
    if [[ "$a" == "--dev" ]]; then use_dev_stack; else passthru+=("$a"); fi
  done
  set -- "${passthru[@]+"${passthru[@]}"}"
  mirror_running || die "O banco de destino ($DB_CONTAINER) não está rodando."
  if [[ "$DB_CONTAINER" == *"$DEV_PROJECT_ID" ]]; then
    envs="$(cd "$REPO" && "$SUPABASE" status -o env 2>/dev/null)"
  else
    envs="$(supa status -o env 2>/dev/null)"
  fi
  MIRROR_API_URL="$(sed -n 's/^API_URL="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p' <<< "$envs")" \
  MIRROR_SERVICE_ROLE_KEY="$(sed -n 's/^SERVICE_ROLE_KEY="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p' <<< "$envs")" \
  MIRROR_DB_CONTAINER="$DB_CONTAINER" \
  PROD_SUPABASE_URL="$PROD_SUPABASE_URL" PROD_SERVICE_ROLE_KEY="$PROD_SERVICE_ROLE_KEY" \
    node "$HERE/copy-storage.mjs" "$@"
}

cmd_status() {
  supa status
  [[ -f "$REPO/.env.mirror" ]] && log "Front no espelho: npm run dev:mirror → http://localhost:8081"
}

case "${1:-}" in
  dump)    shift; cmd_dump "$@" ;;
  up)      shift; cmd_up "$@" ;;
  restore) shift; cmd_restore "$@" ;;
  storage) shift; cmd_storage "$@" ;;
  status)  shift; cmd_status ;;
  protect) shift; [[ "${1:-}" == "--dev" ]] && use_dev_stack
           mirror_running || die "O banco ($DB_CONTAINER) não está rodando."
           sinkhole; log "Produção e serviços externos bloqueados em $DB_CONTAINER e $EDGE_CONTAINER." ;;
  psql)    shift; docker exec -it "$DB_CONTAINER" psql -U postgres -d postgres "$@" ;;
  down)    shift; supa stop "$@" ;;
  *)       sed -n '2,13p' "$0"; exit 1 ;;
esac
