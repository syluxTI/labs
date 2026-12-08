#!/usr/bin/env python3
"""Converte o schema dump de auth/storage (supabase db dump -s auth,storage) no
SQL do que o dump padrão deixa de fora por morar nos schemas da plataforma:

  • policies (RLS) — ex.: as do bucket core-documents, criadas à mão em prod;
  • triggers do projeto em tabelas desses schemas — ex.: em auth.users.

Cada comando só cria o objeto se ele ainda não existir no destino (o que já
existe — inclusive os triggers do próprio Storage — fica como está) e, se
falhar por outro motivo (ex.: versão do Storage diferente), vira WARNING em
vez de abortar.

Uso: platform_extras.py <auth-storage.schema.sql>  > platform-extras.sql
"""
import re
import sys

START = re.compile(r"^CREATE (POLICY|(OR REPLACE )?TRIGGER) ")
NAME = re.compile(r'^CREATE (POLICY|TRIGGER) ("(?:[^"]|"")+")')


def guarded(stmt: str) -> str:
    stmt = re.sub(r"^CREATE OR REPLACE TRIGGER", "CREATE TRIGGER", stmt)
    kind, name = NAME.match(stmt).groups()
    label = f"{kind.lower()} {name}".replace("'", "''")
    return (
        "DO $mirror$ BEGIN\n"
        f"  EXECUTE $stmt${stmt}$stmt$;\n"
        "EXCEPTION\n"
        "  WHEN duplicate_object THEN NULL;\n"
        f"  WHEN others THEN RAISE WARNING '{label}: %', SQLERRM;\n"
        "END $mirror$;"
    )


def main(path: str) -> None:
    buf = None
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if buf is None:
                if not START.match(line):
                    continue
                buf = [line]
            else:
                buf.append(line)
            if buf[-1].rstrip().endswith(";"):
                print(guarded("\n".join(buf).rstrip().rstrip(";")))
                buf = None


if __name__ == "__main__":
    main(sys.argv[1])
