#!/usr/bin/env bash
# Popula a Academia do Gestor com conteúdo de demonstração no stack LOCAL.
#
#   npm run seed:academia
#   npm run seed:academia -- cliente.teste@vanguard.com.br
#
# Sem argumento: só cria o conteúdo (boas-vindas, diagnóstico, módulos, aulas,
# exercício e provas). Com um e-mail: também libera o produto para a empresa
# desse usuário, usando a MESMA RPC que a aba "Liberar acesso" do Hub usa — o
# que exercita o caminho real, em vez de escrever entitlement na mão.
#
# NÃO aponte para produção.
set -euo pipefail

DB="${SUPABASE_DB_CONTAINER:-supabase_db_blrufsaciiefiujeeifn}"
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EMAIL="${1:-}"

if ! docker ps --format '{{.Names}}' | grep -qx "$DB"; then
  echo "O banco local não está no ar. Rode 'npm run supabase:start' antes." >&2
  exit 1
fi

psql() { docker exec -i "$DB" psql -U postgres -d postgres "$@"; }

echo "Criando conteúdo de demonstração…"
psql -q < "$RAIZ/supabase/seed-academia-demo.sql"

if [ -z "$EMAIL" ]; then
  echo
  echo "Pronto. Para liberar o produto a um cliente:"
  echo "  npm run seed:academia -- email-do-cliente@exemplo.com"
  echo "…ou pelo Hub → Liberar acesso."
  exit 0
fi

echo
echo "Liberando a Academia para $EMAIL…"

# O grant é POR EMPRESA, e a RPC exige um chamador admin/CS — daí resolvermos
# um admin qualquer para assinar a operação, em vez de rodar como postgres (que
# não passa pela checagem de papel e não testaria nada).
psql -v ON_ERROR_STOP=1 -q <<SQL
DO \$\$
DECLARE
  v_user    uuid;
  v_company uuid;
  v_admin   uuid;
BEGIN
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower('$EMAIL');
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Nenhum usuário com o e-mail %', '$EMAIL';
  END IF;

  SELECT company_id INTO v_company FROM shared.users_companies WHERE user_id = v_user LIMIT 1;
  IF v_company IS NULL THEN
    RAISE EXCEPTION 'O usuário % não está vinculado a nenhuma empresa; a Academia é liberada por empresa.', '$EMAIL';
  END IF;

  SELECT user_id INTO v_admin FROM shared.user_roles_v2
   WHERE product = 'vanguard' AND role = 'admin' LIMIT 1;
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'Nenhum admin no banco local para assinar o grant.';
  END IF;

  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  PERFORM public.grant_company_product(v_company, 'academia');
END
\$\$;
SQL

psql -q -c "
SELECT p.email, c.name AS empresa,
       ce.status::text AS entitlement,
       m.status::text  AS matricula,
       m.etapa::text   AS etapa,
       academia.has_access(p.id) AS acesso
  FROM shared.profiles p
  JOIN shared.users_companies uc ON uc.user_id = p.id
  JOIN public.companies c ON c.id = uc.company_id
  LEFT JOIN shared.company_entitlements ce ON ce.company_id = c.id AND ce.product = 'academia'
  LEFT JOIN academia.matriculas m ON m.user_id = p.id
 WHERE lower(p.email) = lower('$EMAIL');"

echo "Entre com esse usuário em http://localhost:8080 — o card aparece em /produtos."
