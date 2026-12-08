# Documentação da plataforma BRL Labs

Esta pasta reúne a documentação por **módulo** da plataforma, voltada a três públicos: **equipe técnica**, **área gestora** e **usuários admin**. Cada módulo tem uma pasta própria com a mesma estrutura, para que a mesma informação esteja sempre no mesmo lugar.

## Módulos

| Módulo | Pasta | Situação |
|---|---|---|
| **CORE**: programa de consultoria estruturada em 7 fases | [core/](core/README.md) | ✅ Documentado em 2026-09-18 |
| Vanguard | — | ⏳ A documentar |
| Maestro | — | ⏳ A documentar |
| Match | — | ⏳ A documentar |
| Academia | — | ⏳ A documentar |
| Hub / Cadastros / Checkout | — | ⏳ A documentar |

## Estrutura padrão de um módulo

Use a mesma estrutura ao documentar os próximos módulos:

```
Documentation/<modulo>/
├── README.md               índice + "por onde começar" por público
├── 01-visao-geral.md       o que é, para quem, fluxo, regras de negócio, glossário   → gestão, admins
├── 02-guia-admin.md        como operar pela interface, tarefa por tarefa             → admins
├── 03-tecnica.md           arquitetura, código, banco, integrações, deploy, testes   → técnica
├── 04-status.md            o que funciona / com ressalvas / quebrado, por área        → todos
├── 05-erros-conhecidos.md  catálogo de problemas com ID, gravidade e correção         → técnica, gestão
├── 06-planejamento.md      concluído / em andamento / pendente / abandonado           → gestão, técnica
└── api/
    ├── openapi.yaml        referência de API (Swagger / OpenAPI 3.0.3)               → técnica
    └── index.html          visualizador Swagger UI
```

## Convenções

- **Idioma:** português do Brasil. Nomes de arquivos, tabelas, funções e botões ficam exatamente como estão no código ou na tela.
- **Cabeçalho obrigatório** em cada documento: público, data da revisão e commit analisado.
- **Evidência:** toda afirmação de status aponta para arquivo e linha, commit ou teste. Deduções que não foram verificadas são marcadas como _(inferido)_ ou "provável".
- **Legenda única de status:**
  - ✅ Funcionando / Concluído
  - ⚠️ Com ressalvas
  - ❌ Quebrado
  - 🟡 Em andamento
  - ⏳ Pendente
  - 🚫 Abandonado ou substituído
  - ❓ Indeterminado
- **Gravidade dos erros:** 🔴 Crítica · 🟠 Alta · 🟡 Média · ⚪ Baixa. IDs por tipo: `SEG-` (segurança), `BUG-` (funcional), `OPS-` (operação), `DT-` (dívida técnica). Os IDs são por módulo.
- **Diagramas:** Mermaid dentro do Markdown (renderiza no GitHub e no VS Code).
- **Atualização:** `04-status`, `05-erros-conhecidos` e `06-planejamento` envelhecem rápido. Revise-os a cada release relevante do módulo e atualize a data. Quando um erro for corrigido, marque-o como ✅ com o commit ou PR em vez de apagar, para manter o histórico.

## Versão em PDF

A pasta [PDF/](PDF/) tem toda esta documentação em PDF, com a mesma estrutura de pastas. Os links entre documentos apontam para os PDFs, e o `openapi.yaml` de cada módulo vira `api/openapi.pdf`, uma referência de API legível.

**Os PDFs são gerados; não os edite à mão.** Depois de alterar qualquer `.md` ou `openapi.yaml`, gere de novo:

```bash
npm run docs:pdf        # lê Documentation/ e reescreve Documentation/PDF/
```

- **Requisitos:** Google Chrome ou Chromium instalado, detectado automaticamente ou informado em `CHROME_PATH`. Para os emojis de status aparecerem, a fonte Noto Color Emoji precisa estar instalada.
- **Código:** o gerador fica em `scripts/docs-pdf.mjs`. Ele renderiza os diagramas Mermaid, e os fluxogramas horizontais muito largos são redesenhados na vertical para caber no A4.

## Ver o Swagger de um módulo

```bash
npx serve Documentation       # ou: python3 -m http.server -d Documentation 8081
# abrir /<modulo>/api/
```

Abrir `index.html` direto pelo navegador (`file://`) não funciona, porque ele precisa carregar o `openapi.yaml` por HTTP.
