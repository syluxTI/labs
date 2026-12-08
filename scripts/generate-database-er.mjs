import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const config = fs.readFileSync(path.join(root, "supabase/config.toml"), "utf8");
const projectId = config.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
const schemaBlock = config.match(/^schemas\s*=\s*\[([\s\S]*?)\]/m)?.[1];
const schemas = [...(schemaBlock ?? "").matchAll(/"([a-zA-Z0-9_]+)"/g)].map((match) => match[1]);

if (!projectId || schemas.length === 0) {
  throw new Error("Não foi possível identificar project_id e schemas em supabase/config.toml.");
}

const sql = `
WITH app_tables AS (
  SELECT c.oid, n.nspname AS schema_name, c.relname AS table_name,
         obj_description(c.oid, 'pg_class') AS description
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p')
    AND n.nspname = ANY(ARRAY[${schemas.map((schema) => `'${schema}'`).join(",")}])
), table_data AS (
  SELECT t.schema_name, t.table_name, t.description,
         COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
             'name', a.attname,
             'type', format_type(a.atttypid, a.atttypmod),
             'nullable', NOT a.attnotnull,
             'default', pg_get_expr(d.adbin, d.adrelid),
             'primaryKey', EXISTS (
               SELECT 1 FROM pg_constraint k
               WHERE k.conrelid = t.oid AND k.contype = 'p' AND a.attnum = ANY(k.conkey)
             ),
             'foreignKey', EXISTS (
               SELECT 1 FROM pg_constraint k
               WHERE k.conrelid = t.oid AND k.contype = 'f' AND a.attnum = ANY(k.conkey)
             )
           ) ORDER BY a.attnum)
           FROM pg_attribute a
           LEFT JOIN pg_attrdef d ON d.adrelid = t.oid AND d.adnum = a.attnum
           WHERE a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
         ), '[]'::jsonb) AS columns
  FROM app_tables t
), relation_agg AS (
  SELECT jsonb_agg(jsonb_build_object(
    'name', f.conname,
    'sourceSchema', sn.nspname,
    'sourceTable', s.relname,
    'sourceColumns', (
      SELECT jsonb_agg(a.attname ORDER BY k.ordinality)
      FROM unnest(f.conkey) WITH ORDINALITY k(attnum, ordinality)
      JOIN pg_attribute a ON a.attrelid = f.conrelid AND a.attnum = k.attnum
    ),
    'sourceOptional', (
      SELECT bool_and(NOT a.attnotnull)
      FROM unnest(f.conkey) k(attnum)
      JOIN pg_attribute a ON a.attrelid = f.conrelid AND a.attnum = k.attnum
    ),
    'oneToOne', EXISTS (
      SELECT 1 FROM pg_constraint u
      WHERE u.conrelid = f.conrelid AND u.contype IN ('p', 'u') AND u.conkey = f.conkey
    ),
    'targetSchema', tn.nspname,
    'targetTable', target.relname,
    'targetColumns', (
      SELECT jsonb_agg(a.attname ORDER BY k.ordinality)
      FROM unnest(f.confkey) WITH ORDINALITY k(attnum, ordinality)
      JOIN pg_attribute a ON a.attrelid = f.confrelid AND a.attnum = k.attnum
    )
  ) ORDER BY sn.nspname, s.relname, f.conname)
  FROM pg_constraint f
  JOIN pg_class s ON s.oid = f.conrelid
  JOIN pg_namespace sn ON sn.oid = s.relnamespace
  JOIN pg_class target ON target.oid = f.confrelid
  JOIN pg_namespace tn ON tn.oid = target.relnamespace
  WHERE f.contype = 'f' AND sn.nspname = ANY(ARRAY[${schemas.map((schema) => `'${schema}'`).join(",")}])
)
SELECT jsonb_build_object(
  'migration', (SELECT max(version)::text FROM supabase_migrations.schema_migrations),
  'tables', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'schema', schema_name, 'name', table_name, 'description', description, 'columns', columns
    ) ORDER BY schema_name, table_name)
    FROM table_data
  ), '[]'::jsonb),
  'relationships', COALESCE((SELECT * FROM relation_agg), '[]'::jsonb)
)::text;
`;

const raw = execFileSync(
  "docker",
  ["exec", `supabase_db_${projectId}`, "psql", "-U", "postgres", "-d", "postgres", "-XAtc", sql],
  { encoding: "utf8" },
).trim();
const database = JSON.parse(raw);
const tablesBySchema = new Map(schemas.map((schema) => [schema, []]));
for (const table of database.tables) tablesBySchema.get(table.schema)?.push(table);

const keyColumns = new Map();
for (const table of database.tables) {
  for (const column of table.columns) {
    column.foreignKey = database.relationships.some(
      (relation) => relation.sourceSchema === table.schema
        && relation.sourceTable === table.name
        && relation.sourceColumns.includes(column.name),
    );
    if (column.primaryKey || column.foreignKey) keyColumns.set(`${table.schema}.${table.name}`, true);
  }
}

const alias = (schema, table) => `${schema}__${table}`.replace(/[^a-zA-Z0-9_]/g, "_");
const mermaidType = (type) => type.replace(/[^a-zA-Z0-9_]/g, "_").replace(/_+/g, "_");
const md = (value) => String(value ?? "-").replace(/\|/g, "\\|").replace(/[\r\n]+/g, "<br>");
const tick = (value) => `\`${String(value).replace(/`/g, "\\`")}\``;
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(new Date());
const lines = [
  "# Modelo Entidade-Relacionamento do Supabase",
  "",
  `Documento gerado em ${date} a partir do banco PostgreSQL local da stack Supabase \`${projectId}\`.`,
  "",
  `**Migrations aplicadas:** ${database.migration ?? "não identificadas"}  `,
  `**Escopo:** ${schemas.length} schemas expostos pela API, ${database.tables.length} tabelas e ${database.relationships.length} chaves estrangeiras.  `,
  "**Fonte:** catálogo PostgreSQL da instância local; não representa uma consulta à produção.",
  "",
  "## Modelo Entidade-Relacionamento (MER)",
  "",
  "Este é o modelo lógico extraído do banco: cada tabela representa uma entidade, cada coluna representa um atributo, e as chaves primárias e estrangeiras identificam entidades e relacionamentos. A nulabilidade e as restrições únicas das FKs fundamentam as cardinalidades apresentadas. O catálogo ao final registra os atributos, tipos, nulabilidade, defaults e papéis de chave encontrados.",
  "",
  "## Diagramas Entidade-Relacionamento (DER)",
  "",
  "Cada diagrama apresenta as entidades e relações declaradas por chaves estrangeiras no respectivo schema. Referências entre schemas são apresentadas em uma seção própria.",
  "",
];

for (const schema of schemas) {
  const tables = tablesBySchema.get(schema) ?? [];
  if (tables.length === 0) continue;
  const schemaRelations = database.relationships.filter(
    (relation) => relation.sourceSchema === schema && relation.targetSchema === schema,
  );
  lines.push(`## Diagrama: schema ${schema}`, "", "```mermaid", "erDiagram");

  for (const table of tables) {
    const identity = `${schema}.${table.name}`;
    const keyAttrs = table.columns.filter((column) => column.primaryKey || column.foreignKey);
    const attrs = keyAttrs.length > 0 ? keyAttrs : table.columns.slice(0, 1);
    lines.push(`  entity "${identity}" as ${alias(schema, table.name)} {`);
    for (const column of attrs) {
      const tags = [column.primaryKey ? "PK" : "", column.foreignKey ? "FK" : ""].filter(Boolean).join(",");
      lines.push(`    ${mermaidType(column.type)} ${column.name.replace(/[^a-zA-Z0-9_]/g, "_")}${tags ? ` ${tags}` : ""}`);
    }
    lines.push("  }");
  }

  for (const relation of schemaRelations) {
    const parent = alias(relation.targetSchema, relation.targetTable);
    const child = alias(relation.sourceSchema, relation.sourceTable);
    const left = relation.sourceOptional ? "|o" : "||";
    const right = relation.oneToOne ? "o|" : "o{";
    const label = `${relation.sourceColumns.join(", ")} -> ${relation.targetColumns.join(", ")}`;
    lines.push(`  ${parent} ${left}--${right} ${child} : "${label}"`);
  }
  lines.push("```", "");
}

const crossSchemaRelations = database.relationships.filter(
  (relation) => relation.sourceSchema !== relation.targetSchema,
);
lines.push("## Referências entre schemas", "");
if (crossSchemaRelations.length === 0) {
  lines.push("Não há FKs entre os schemas listados.", "");
} else {
  lines.push("| Origem | Colunas de origem | Destino | Colunas de destino | Cardinalidade declarada |", "| --- | --- | --- | --- | --- |");
  for (const relation of crossSchemaRelations) {
    const cardinality = relation.oneToOne ? "0..1" : "0..N";
    lines.push(`| ${tick(`${relation.sourceSchema}.${relation.sourceTable}`)} | ${md(relation.sourceColumns.join(", "))} | ${tick(`${relation.targetSchema}.${relation.targetTable}`)} | ${md(relation.targetColumns.join(", "))} | ${cardinality} |`);
  }
  lines.push("");
}

lines.push("## Catálogo de entidades e atributos", "");
lines.push("`PK` indica chave primária; `FK` indica participação em chave estrangeira. A cardinalidade indicada nos diagramas deriva da nulabilidade da FK e da existência de chave única correspondente.", "");
for (const schema of schemas) {
  const tables = tablesBySchema.get(schema) ?? [];
  if (tables.length === 0) continue;
  lines.push(`### Schema ${schema}`, "", "| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |", "| --- | --- | --- | --- | --- | --- |");
  for (const table of tables) {
    for (const column of table.columns) {
      const keys = [column.primaryKey ? "PK" : "", column.foreignKey ? "FK" : ""].filter(Boolean).join(", ") || "-";
      lines.push(`| ${tick(table.name)} | ${tick(column.name)} | ${tick(column.type)} | ${column.nullable ? "sim" : "não"} | ${keys} | ${md(column.default ? tick(column.default) : "-")} |`);
    }
    if (table.description) lines.push(`| ${tick(table.name)} | descrição | ${md(table.description)} | - | - | - |`);
  }
  lines.push("");
}

const outputDir = path.join(root, "Documentation", "database-er");
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, "modelo-er.md"), `${lines.join("\n")}\n`);
execFileSync(process.execPath, [path.join(root, "scripts/docs-pdf.mjs"), outputDir], { stdio: "inherit" });
console.log(`PDF gerado em ${path.join(outputDir, "PDF", "modelo-er.pdf")}`);