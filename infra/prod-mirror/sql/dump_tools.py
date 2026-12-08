#!/usr/bin/env python3
"""Ferramentas sobre o data.sql (supabase db dump --data-only --use-copy),
usadas por `mirror.sh restore --dev`.

  dump_tools.py schemas <data.sql>
      Schemas que têm dados no dump (um por linha).

  dump_tools.py missing <data.sql>
      Gera o SQL que, rodado no destino, lista as tabelas do dump que não
      existem lá ("schema.tabela", uma por linha).

  Nos comandos abaixo, cada item pulado é um schema inteiro ("quarantine") ou
  uma tabela ("quarantine._backup_x").

  dump_tools.py check <data.sql> [schema_pulado ...]
      Gera o SQL que, rodado no destino, lista o que não encaixa: tabela ou
      coluna que só existe na origem, ou coluna obrigatória (NOT NULL sem
      default) que só existe no destino. Schemas pulados não são checados.

  dump_tools.py tables <data.sql> [schema_pulado ...]
      Tabelas do dump (fora dos schemas pulados), separadas por vírgula, para
      o TRUNCATE.

  dump_tools.py filter <data.sql> [schema_pulado ...]
      Reemite o data.sql sem os blocos COPY e setval dos schemas pulados.
"""
import re
import signal
import sys

# Se o psql abortar no meio (ex.: erro na carga), sai calado em vez de traceback.
signal.signal(signal.SIGPIPE, signal.SIG_DFL)

COPY = re.compile(r'^COPY "((?:[^"]|"")+)"\."((?:[^"]|"")+)" \((.*)\) FROM stdin;$')
SETVAL = re.compile(r"""^SELECT pg_catalog\.setval\('"((?:[^"]|"")+)"\.""")
COL = re.compile(r'"((?:[^"]|"")+)"')


def unq(name: str) -> str:
    return name.replace('""', '"')


def lit(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def copies(path):
    """(schema, tabela, [colunas]) de cada bloco COPY."""
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("COPY "):
                m = COPY.match(line.rstrip("\n"))
                if m:
                    s, t, cols = m.groups()
                    yield unq(s), unq(t), [unq(c) for c in COL.findall(cols)]


class Skip:
    def __init__(self, items):
        self.schemas = {i for i in items if "." not in i}
        self.tables = {tuple(i.split(".", 1)) for i in items if "." in i}

    def __contains__(self, st):
        s, t = st
        return s in self.schemas or (s, t) in self.tables


def cmd_missing(path):
    rows = sorted({(s, t) for s, t, _ in copies(path)})
    if not rows:
        print("SELECT NULL WHERE false;")
        return
    vals = ",".join("(%s,%s)" % (lit(s), lit(t)) for s, t in rows)
    print(f"SELECT s || '.' || t FROM (VALUES {vals}) d(s, t) "
          "WHERE to_regclass(quote_ident(s) || '.' || quote_ident(t)) IS NULL;")


def cmd_schemas(path):
    for s in sorted({s for s, _, _ in copies(path)}):
        print(s)


def cmd_tables(path, skip):
    seen = sorted({(s, t) for s, t, _ in copies(path) if (s, t) not in skip})
    print(",".join('"%s"."%s"' % (s.replace('"', '""'), t.replace('"', '""')) for s, t in seen))


def cmd_check(path, skip):
    rows = [
        "(%s,%s,%s)" % (lit(s), lit(t), lit(c))
        for s, t, cols in copies(path)
        if (s, t) not in skip
        for c in cols
    ]
    if not rows:
        print("SELECT NULL WHERE false;")
        return
    print(f"""
WITH d(s, t, c) AS (VALUES {",".join(rows)}),
falta_tabela AS (
  SELECT DISTINCT 'tabela só na origem: ' || s || '.' || t AS problema FROM d
  WHERE to_regclass(quote_ident(s) || '.' || quote_ident(t)) IS NULL),
falta_coluna AS (
  SELECT 'coluna só na origem: ' || s || '.' || t || '.' || c FROM d
  WHERE to_regclass(quote_ident(s) || '.' || quote_ident(t)) IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM information_schema.columns ic
                    WHERE ic.table_schema = d.s AND ic.table_name = d.t AND ic.column_name = d.c)),
obrigatoria AS (
  SELECT 'coluna obrigatória só no destino: ' || ic.table_schema || '.' || ic.table_name || '.' || ic.column_name
  FROM information_schema.columns ic
  JOIN (SELECT DISTINCT s, t FROM d) dt ON dt.s = ic.table_schema AND dt.t = ic.table_name
  WHERE ic.is_nullable = 'NO' AND ic.column_default IS NULL AND ic.is_generated = 'NEVER'
    AND ic.identity_generation IS NULL
    AND NOT EXISTS (SELECT 1 FROM d WHERE d.s = ic.table_schema AND d.t = ic.table_name AND d.c = ic.column_name))
SELECT * FROM falta_tabela UNION ALL SELECT * FROM falta_coluna UNION ALL SELECT * FROM obrigatoria;""")


def cmd_filter(path, skip):
    out = sys.stdout
    skipping = False
    with open(path, encoding="utf-8", errors="surrogateescape") as f:
        for line in f:
            if skipping:
                if line.rstrip("\n") == "\\.":
                    skipping = False
                continue
            if line.startswith("COPY "):
                m = COPY.match(line.rstrip("\n"))
                if m and (unq(m.group(1)), unq(m.group(2))) in skip:
                    skipping = True
                    continue
            elif line.startswith("SELECT pg_catalog.setval("):
                m = SETVAL.match(line)
                if m and unq(m.group(1)) in skip.schemas:
                    continue
            out.write(line)


def main():
    cmd, path, *items = sys.argv[1:]
    skip = Skip(items)
    if cmd == "schemas":
        cmd_schemas(path)
    elif cmd == "missing":
        cmd_missing(path)
    elif cmd == "tables":
        cmd_tables(path, skip)
    elif cmd == "check":
        cmd_check(path, skip)
    elif cmd == "filter":
        sys.stdout.reconfigure(encoding="utf-8", errors="surrogateescape")
        cmd_filter(path, skip)
    else:
        sys.exit(f"comando desconhecido: {cmd}")


if __name__ == "__main__":
    main()
