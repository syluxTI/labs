#!/usr/bin/env bash
# TI-505 — Backfill de vigencia_meses nos contratos ClickSign já extraídos.
#
# Por que um script, e não re-enfileirar a extração: re-rodar a fase 3 numa
# linha antiga reavalia o gate de assinatura (migração 20260820120000) e
# derrubaria para `failed` contratos extraídos antes do gate existir. Aqui o
# PDF é lido FORA do banco e o UPDATE toca só vigencia_meses.
#
# O que faz:
#   1. baixa cada PDF do bucket contratos-clicksign (login do `supabase link`);
#   2. extrai a cláusula de vigência com as MESMAS âncoras do extract.ts
#      (IRON: "validade deste contrato ... será de N meses";
#       Vanguard: "disponibilizado pelo prazo de N (…) meses, contados");
#   3. gera vigencia-updates.sql com um UPDATE por contrato encontrado.
#
# Uso (na raiz do repo, com pdftotext instalado):
#   ./scripts/backfill-vigencia-contratos.sh
#   # revisar o SQL gerado e aplicar em prod:
#   npx supabase db query --linked -f /tmp/backfill-vigencia/vigencia-updates.sql
#
# Idempotente: os UPDATEs têm guarda `vigencia_meses is null`.

set -euo pipefail
cd "$(dirname "$0")/.."

WORKDIR="${1:-/tmp/backfill-vigencia}"
mkdir -p "$WORKDIR/pdf" "$WORKDIR/txt"
OUT="$WORKDIR/vigencia-updates.sql"

command -v pdftotext >/dev/null || { echo "pdftotext não encontrado (apt install poppler-utils)"; exit 1; }

echo "-- TI-505: backfill de automations.clicksign_contract_data.vigencia_meses" > "$OUT"
echo "-- gerado por scripts/backfill-vigencia-contratos.sh em $(date -Iseconds)" >> "$OUT"

npx supabase storage ls ss:///contratos-clicksign/ --experimental --linked \
  | tr -d '\r' | grep -oE '[^ ]+\.pdf' | sort -u | while IFS= read -r pdf; do
  key="${pdf%.pdf}"
  dest="$WORKDIR/pdf/$pdf"
  txt="$WORKDIR/txt/$key.txt"

  if [ ! -s "$dest" ]; then
    npx supabase storage cp "ss:///contratos-clicksign/$pdf" "$dest" --experimental --linked >/dev/null
  fi
  pdftotext "$dest" "$txt" 2>/dev/null || { echo "-- $key: pdftotext falhou" >> "$OUT"; continue; }

  # Mesma normalização do extract.ts: whitespace colapsado.
  flat="$(tr '\n' ' ' < "$txt" | tr -s ' ')"

  meses="$(printf '%s' "$flat" \
    | grep -oiE 'validade deste contrato[^.]{0,120}ser[aá] de [0-9]{1,3} *(\([^)]+\) *)?meses' \
    | grep -oE '[0-9]{1,3}' | tail -1 || true)"
  if [ -z "$meses" ]; then
    meses="$(printf '%s' "$flat" \
      | grep -oiE 'disponibilizado pelo prazo de [0-9]{1,3} *(\([^)]+\) *)?meses[, ]+contados' \
      | grep -oE '[0-9]{1,3}' | head -1 || true)"
  fi

  if [ -n "$meses" ] && [ "$meses" -ge 1 ] && [ "$meses" -le 120 ]; then
    printf "update automations.clicksign_contract_data set vigencia_meses = %s where document_key = '%s' and vigencia_meses is null;\n" \
      "$meses" "$key" >> "$OUT"
    echo "ok  $key -> $meses meses"
  else
    echo "-- $key: cláusula de vigência não encontrada (revisar manualmente)" >> "$OUT"
    echo "??  $key -> sem cláusula"
  fi
done

echo
echo "SQL gerado em $OUT — revisar e aplicar com:"
echo "  npx supabase db query --linked -f $OUT"
