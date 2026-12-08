# Banco de dados: MER e DER

[`modelo-entidade-relacionamento.pdf`](modelo-entidade-relacionamento.pdf) documenta o banco Supabase da plataforma:

- **DER conceitual** (notação de Chen), um por schema;
- **DER lógico** (pé de galinha), um por domínio funcional;
- **MER / dicionário de dados**: o que cada tabela representa, todos os atributos, restrições e relacionamentos;
- apêndices com referências entre schemas, enums e índice de tabelas.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `fonte/schema.json` | Catálogo extraído do Postgres local (tabelas, colunas, FKs, UNIQUE, CHECK, enums). Gerado, não editar. |
| `fonte/descricoes.json` | Textos de negócio: resumo e domínios de cada schema, modelo conceitual, descrição de cada tabela e coluna. Editado à mão. |
| `scripts/docs-database-er.mjs` | Gerador do PDF. |

## Atualizar depois de novas migrations

```bash
npm run supabase:start            # stack local com todas as migrations aplicadas
npm run docs:db -- --refresh      # re-extrai fonte/schema.json e regera o PDF
```

Ao terminar, o gerador lista as tabelas sem descrição e as que não estão em nenhum domínio. Complete `fonte/descricoes.json` e rode `npm run docs:db` (sem `--refresh`) para regerar o PDF.
