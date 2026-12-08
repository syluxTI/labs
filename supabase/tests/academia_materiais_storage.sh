#!/usr/bin/env bash
# Regressão da falha corrigida em `20260811170000_academia_materiais_admin.sql`.
#
#   bash supabase/tests/academia_materiais_storage.sh
#
# Precisa do stack local no ar. NÃO rode contra produção.
#
# Por que é shell e não SQL: `storage.objects` tem trigger que proíbe DML direto
# ("Direct deletion from storage tables is not allowed"), então o cenário não é
# montável em psql. E é melhor assim — o vazamento acontecia pela API, que é o
# que um aluno curioso usaria: pedir a listagem do bucket e baixar o que achasse.
#
# A falha: a policy de leitura do bucket era só
# `bucket_id = 'academia-materiais' AND academia.has_access()`. A RLS da tabela
# escondia o gabarito, mas o ARQUIVO ficava legível — e a listagem entregava o
# caminho de bandeja. Agora a policy exige um material visível apontando para o
# objeto.
set -euo pipefail

U="${SUPABASE_URL:-http://127.0.0.1:54321}"
PUB="${SUPABASE_PUBLISHABLE_KEY:-sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH}"
SEC="${SUPABASE_SECRET_KEY:-sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz}"
DB="${SUPABASE_DB_CONTAINER:-supabase_db_blrufsaciiefiujeeifn}"
SENHA="SenhaDeTeste#2026"

psql() { docker exec -i "$DB" psql -U postgres -d postgres -q "$@"; }
falhas=0
checar() { # nome, esperado, obtido
  if [ "$2" = "$3" ]; then printf '  ok   %s\n' "$1"
  else printf '  FALHOU  %s\n        esperado: %s\n        obtido:   %s\n' "$1" "$2" "$3"; falhas=$((falhas+1)); fi
}

criar_usuario() { # email -> id
  curl -s -X POST "$U/auth/v1/admin/users" -H "apikey: $SEC" -H "Authorization: Bearer $SEC" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"$SENHA\",\"email_confirm\":true}" >/dev/null || true
  psql -tc "SELECT id FROM auth.users WHERE email='$1';" | tr -d ' \n'
}
token() {
  curl -s -X POST "$U/auth/v1/token?grant_type=password" -H "apikey: $PUB" \
    -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"$SENHA\"}" \
    | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))"
}
listar() { # token, prefixo -> nomes separados por vírgula
  curl -s -X POST "$U/storage/v1/object/list/academia-materiais" -H "apikey: $PUB" \
    -H "Authorization: Bearer $1" -H "Content-Type: application/json" \
    -d "{\"prefix\":\"$2\",\"limit\":100}" \
    | python3 -c "import sys,json;d=json.load(sys.stdin);print(','.join(sorted(o['name'] for o in d)) if isinstance(d,list) else 'ERRO')"
}
baixar() { # token, caminho -> código HTTP
  curl -s -o /dev/null -w "%{http_code}" "$U/storage/v1/object/academia-materiais/$2" \
    -H "apikey: $PUB" -H "Authorization: Bearer $1"
}

echo "== preparando =="
ADMIN_ID=$(criar_usuario "admin.stg@test.local")
ALUNO_ID=$(criar_usuario "aluno.stg@test.local")

psql <<SQL >/dev/null
INSERT INTO shared.profiles (id,email,full_name)
VALUES ('$ADMIN_ID','admin.stg@test.local','Admin Stg'), ('$ALUNO_ID','aluno.stg@test.local','Aluno Stg')
ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.user_roles_v2 (user_id,product,role) VALUES ('$ADMIN_ID','vanguard','admin') ON CONFLICT DO NOTHING;
INSERT INTO shared.companies (id,name) VALUES ('dddddddd-0000-0000-0000-0000000000d1','Empresa Stg') ON CONFLICT (id) DO NOTHING;
INSERT INTO shared.users_companies (company_id,user_id) VALUES ('dddddddd-0000-0000-0000-0000000000d1','$ALUNO_ID') ON CONFLICT DO NOTHING;
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"$ADMIN_ID","role":"authenticated"}';
SELECT public.grant_company_product('dddddddd-0000-0000-0000-0000000000d1','academia');
COMMIT;
DELETE FROM academia.materiais WHERE file_path LIKE 'teste-stg/%';
DELETE FROM academia.modulos WHERE title='Módulo Stg';
INSERT INTO academia.modulos (id,title,sort_order,is_published)
VALUES ('eeeeeeee-0000-0000-0000-0000000000e1','Módulo Stg',90,true)
ON CONFLICT (id) DO NOTHING;
SQL

TOK_ADMIN=$(token "admin.stg@test.local")
TOK_ALUNO=$(token "aluno.stg@test.local")
PDF=$(mktemp /tmp/stg-XXXX.pdf); printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n' > "$PDF"

subir() { curl -s -o /dev/null -X POST "$U/storage/v1/object/academia-materiais/$1" \
  -H "apikey: $PUB" -H "Authorization: Bearer $TOK_ADMIN" -H "Content-Type: application/pdf" \
  --data-binary "@$PDF"; }
apagar() { curl -s -o /dev/null -X DELETE "$U/storage/v1/object/academia-materiais/$1" \
  -H "apikey: $PUB" -H "Authorization: Bearer $TOK_ADMIN"; }

for f in visivel.pdf gabarito.pdf rascunho.pdf orfao.pdf; do apagar "teste-stg/$f"; done
for f in visivel.pdf gabarito.pdf rascunho.pdf orfao.pdf; do subir "teste-stg/$f"; done

# `orfao.pdf` não recebe linha em materiais de propósito: é o caso dos PDFs de
# `diagnostico-import/`, que também estavam legíveis para o aluno.
psql <<SQL >/dev/null
INSERT INTO academia.materiais (modulo_id,kind,title,file_path,file_name,is_published,sort_order) VALUES
 ('eeeeeeee-0000-0000-0000-0000000000e1','pratico','Visível','teste-stg/visivel.pdf','visivel.pdf',true,0),
 ('eeeeeeee-0000-0000-0000-0000000000e1','gabarito','Gabarito','teste-stg/gabarito.pdf','gabarito.pdf',true,1),
 ('eeeeeeee-0000-0000-0000-0000000000e1','livro','Rascunho','teste-stg/rascunho.pdf','rascunho.pdf',false,2);
SQL

echo "== aluno matriculado =="
checar "lista só o material publicado e não-gabarito" "visivel.pdf" "$(listar "$TOK_ALUNO" 'teste-stg/')"
checar "baixa o material visível"                     "200"         "$(baixar "$TOK_ALUNO" 'teste-stg/visivel.pdf')"
checar "NÃO baixa o gabarito"                         "400"         "$(baixar "$TOK_ALUNO" 'teste-stg/gabarito.pdf')"
checar "NÃO baixa material despublicado"              "400"         "$(baixar "$TOK_ALUNO" 'teste-stg/rascunho.pdf')"
checar "NÃO baixa arquivo sem linha em materiais"     "400"         "$(baixar "$TOK_ALUNO" 'teste-stg/orfao.pdf')"

echo "== admin =="
checar "lista os quatro" "gabarito.pdf,orfao.pdf,rascunho.pdf,visivel.pdf" "$(listar "$TOK_ADMIN" 'teste-stg/')"
checar "baixa o gabarito" "200" "$(baixar "$TOK_ADMIN" 'teste-stg/gabarito.pdf')"

echo "== publicar o rascunho libera o arquivo junto =="
psql -c "UPDATE academia.materiais SET is_published=true WHERE file_path='teste-stg/rascunho.pdf';" >/dev/null
checar "aluno passa a baixar" "200" "$(baixar "$TOK_ALUNO" 'teste-stg/rascunho.pdf')"

rm -f "$PDF"
echo
if [ "$falhas" -eq 0 ]; then echo "tudo certo"; else echo "$falhas verificação(ões) falharam"; exit 1; fi
