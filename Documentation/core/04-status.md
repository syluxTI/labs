# CORE: o que funciona e o que está quebrado

> **Público:** área gestora, admins do CORE e equipe técnica.
> **Revisado em:** 2026-09-18 · **Fonte:** commit `1ed151d5` (branch `Docs`, igual à `main`).
> O detalhe de cada problema, com arquivo e linha, está em [05-erros-conhecidos.md](05-erros-conhecidos.md). Os códigos entre parênteses (ex.: `BUG-01`) apontam para lá.

## Resumo executivo

- **A base do CORE está sólida.**
  - Todos os testes automáticos passam: 556 testes do CORE e 2.134 do projeto inteiro.
  - O site compila sem erro.
  - O lint não acusa erros.
  - Todas as telas e funções que o sistema chama existem.
  - O motor de cálculo (notas, Índice CORE, Matriz de Decisão) está coberto por testes, inclusive com dados reais de produção.
- **Três funcionalidades usadas no dia a dia estão quebradas:**
  1. **"Concluir validação" dos documentos** sempre mostra erro, embora a validação seja gravada (`BUG-01`).
  2. **O confronto Dono × Líder** do Score de Maturidade nunca aparece (`BUG-02`).
  3. **O botão "Recalcular"** da Matriz de Decisão sempre falha (`BUG-03`).
- **O ponto mais urgente é segurança, não funcionalidade.** Há 5 brechas críticas (`SEG-01` a `SEG-05`):
  - uma função de debug aberta na internet;
  - clientes que conseguem avançar fases e "assinar" documentos direto pela API;
  - um dono de empresa que consegue mexer em contas de outras pessoas;
  - qualquer usuário logado que consegue criar ou cancelar reuniões de outros clientes.
- **As fases finais (5, 6 e 7) só ficaram operáveis no início de setembro/2026** e quase não têm testes. Ainda faltam peças para fechar o ciclo por completo: não há como registrar o checklist final nem abrir o Ciclo 2. Ver [06-planejamento.md](06-planejamento.md).
- **Uma decisão de metodologia está pendente:** a Centralização pode estar somando no sentido errado no cálculo de Sustentação (`BUG-05`).

**Contagem por área (33 áreas):** ✅ 8 funcionando · ⚠️ 21 com ressalvas · ❌ 4 quebradas.

## O que "funcionando" quer dizer aqui

| Símbolo | Critério |
|---|---|
| ✅ **Funcionando** | Os testes automáticos da área passam, todas as peças (tela → função → banco) existem e estão ligadas, e não há erro conhecido que afete o uso. |
| ⚠️ **Com ressalvas** | Funciona, mas tem um erro conhecido de menor impacto, depende de integração externa que não pôde ser testada, ou quase não tem teste. |
| ❌ **Quebrado** | Há evidência concreta de que não funciona ou de que expõe dados: teste de tipo que acusa o erro, código que chama algo inexistente ou brecha confirmada. |

> **Limite importante:** esta avaliação não usou o sistema em produção nem simulou um cliente real de ponta a ponta. "Funcionando" significa verificado por testes e pela leitura do código, não "usado e aprovado em produção". As integrações externas (Google, Anthropic, Resend, MarkItDown) não foram exercitadas.

---

## Situação por área

### Entrada, acesso e navegação

| Área | Status | Observação |
|---|---|---|
| Login, papéis e menu lateral por papel | ⚠️ | Funciona para quem usa pelo menu. Porém o bloqueio de fase e a exigência do Termo existem só no menu: digitando a URL, o cliente abre fases bloqueadas. `?demo=1` mostra dados fictícios ao cliente. `SEG-15` |
| Liberação do CORE para uma empresa (Hub → Cadastros → Liberar) | ✅ | Cria o engagement e o ciclo 1 automaticamente. Revogar o CORE não corta o acesso aos dados (`SEG-12`). |
| Vitrine antiga `/produtos/core` | ⚠️ | Mostra dados fictícios e o botão voltar leva a uma página inexistente. Ninguém chega nela pelos menus. `BUG-26` |

### Fase 1: Imersão

| Área | Status | Observação |
|---|---|---|
| Termo de Alinhamento (assinatura do dono + PDF) | ✅ | Funciona. A exigência de assinar antes de seguir só vale na tela inicial do engagement (`SEG-15`). |
| Agendamento da entrevista do dono (rodízio de consultoras) | ⚠️ | A lógica está testada. Depende do Google Calendar, que não foi testado. |
| Cadastro de líderes, convite por e-mail e agendamento público pelo líder | ⚠️ | Funciona. Um mesmo link pode gerar duas entrevistas se usado ao mesmo tempo (`BUG-06`), e os convites podem sair em dobro (`BUG-23`). |
| Envio de documentos pelo cliente, incluindo "não possuo" | ✅ | Testado (`doc-validation`, `useOnboardingDocuments`, `imersaoModel`). |
| Avaliação dos documentos pelo consultor (aprovar com nota, reprovar, mover, reabrir) | ⚠️ | Funciona e está testado. Foi a área mais instável do período, com cerca de 13 correções entre julho e agosto. O CS consegue aprovar, embora devesse ser somente leitura (`SEG-15`). |
| **"Concluir validação" dos documentos** | ❌ | Sempre mostra erro depois de gravar a validação. `BUG-01` |
| Transcrição automática das entrevistas e extração das respostas por IA | ⚠️ | A lógica está testada. O agendamento automático (cron) não está no repositório (`OPS-01`). O horário do poller provavelmente está errado em ~3h (`BUG-07`). O líder é avaliado em todos os pilares, não só no dele (`BUG-04`). |
| Matrizes de Coerência e Validação (análise da Imersão por IA) | ⚠️ | Não verificado em execução, porque depende da Anthropic. A resposta da IA não é validada. |
| Perfil Ideal por área (gerado por IA) | ⚠️ | Não testado. Regenerar apaga as edições do consultor em rascunho (`BUG-10`). |

### Fase 2: Diagnóstico

| Área | Status | Observação |
|---|---|---|
| Motor de cálculo: notas, Índice CORE, Matriz de Decisão | ✅ | Cerca de 100 testes, inclusive com dados reais de produção. Falta a decisão de metodologia sobre a Centralização (`BUG-05`). |
| **Botão "Recalcular" da matriz** | ❌ | Sempre falha (erro de permissão). O recálculo automático, disparado pelo servidor, funciona. `BUG-03` |
| Relatório de Inteligência (deck de 15 slides) e Diagnóstico Estrutural | ✅ | Revisão, PDF e preenchimento por IA testados. Se a IA falhar, a tela não avisa (`BUG-09`). |
| **Score de Maturidade: confronto Dono × Líder** | ❌ | O confronto nunca aparece e nenhum gargalo é apontado. As notas do dono aparecem normalmente. `BUG-02` |
| Agendamento da devolutiva (apresentação do Diagnóstico) | ✅ | Regras de liberação e carência de 15 dias testadas. |

### Fases 3 e 4: Priorização e Arquitetura

| Área | Status | Observação |
|---|---|---|
| Priorização (matriz, decisão, Árvore de Problema, Mapa de Decisão, publicação) | ⚠️ | Testada. Dois modelos de cálculo diferentes aparecem na mesma tela (`BUG-12`), e a tela do cliente não confere se a Priorização foi publicada (`SEG-15`). |
| Arquitetura (OKR, KPIs, RACI, Plano de 16 Semanas, publicação) | ✅ | Testada. O gerador do Plano pode estourar o tempo limite em ciclos grandes (`BUG-14`, provável). |

### Fases 5, 6 e 7: Execução, Controle e Consolidação

| Área | Status | Observação |
|---|---|---|
| Execução Guiada: Kanban, provas de execução, checklists, guia, reuniões quinzenais, atas | ⚠️ | Só a sincronização Plano → Kanban tem teste. As telas funcionam, mas não têm testes. A geração de atas pode voltar a travar depois de 1.000 atas (`BUG-15`, provável). |
| Checkpoint do Mês 3 | ⚠️ | Preenchimento manual, sem testes. |
| Controle: painel de KPIs e Relatório de Evolução | ⚠️ | O gerador do relatório só existe desde 08/09/2026, e as telas não têm testes. |
| Consolidação: Parecer, NPS e encerramento do ciclo | ✅ | A tela é testada. O gerador do Relatório Final tem problemas de cálculo (ver a próxima linha). |
| Relatório Final: comparativo antes × depois | ⚠️ | Compara escalas diferentes e mostra "0" quando falta dado (`BUG-08`). Nenhuma tela grava o checklist final, então o "depois" não é medido. |
| Avaliação de Liderança, Score Final, Direcionamento | ⚠️ | As telas existem, mas não têm testes. |

### Telas de gestão (staff)

| Área | Status | Observação |
|---|---|---|
| Dashboard, Carteiras, Empresas, Pipeline | ⚠️ | Parte da lógica é testada (`useCorePortfolio`, atenção do consultor). As telas em si não têm testes. |
| Equipe (ativar/desativar staff, listas de agendamento) | ⚠️ | Funciona. A tela não checa se o usuário é admin (`SEG-15`). |
| Agenda: reagendar, transferir, bloquear horário, Google Agenda | ⚠️ | A lógica é testada. Reagendar aceita reuniões canceladas (`BUG-16`), e transferir ignora bloqueios (`BUG-17`). Depende do Google. |
| Inbox, chat com o cliente, notificações | ⚠️ | As peças existem, mas não há testes específicos do CORE. |

### Segurança, infraestrutura e qualidade

| Área | Status | Observação |
|---|---|---|
| **Autenticação das funções do servidor** | ❌ | Função de debug aberta (`SEG-01`). Funções que aceitam qualquer login (`SEG-05`, `SEG-07`). Chamada à IA sem login (`SEG-08`). |
| Regras de acesso do banco (RLS) | ⚠️ | Todas as tabelas têm RLS, mas as regras deixam o cliente mudar fases (`SEG-02`, crítica), dão ao staff de outros produtos acesso ao CORE (`SEG-09`) e deixam anônimos ler a agenda (`SEG-10`). |
| Publicação das funções (deploy) | ⚠️ | Mudar só um helper compartilhado não republica as funções que o usam (`OPS-04`). O cron e o bucket de documentos não estão versionados (`OPS-01`, `OPS-02`). |
| Verificação de tipos (TypeScript) | ⚠️ | 477 erros no CORE, quase todos por um único import errado. Isso não afeta o uso, mas esconde bugs reais (`DT-01`). |

---

## Destaque: lista "funcionando" × "quebrado"

**✅ Funcionando (evidência forte):**
1. Liberação do CORE para a empresa (criação automática do engagement e do ciclo).
2. Termo de Alinhamento.
3. Envio de documentos pelo cliente.
4. Motor de cálculo (Índice CORE e Matriz de Decisão, como especificado).
5. Relatório de Inteligência e Diagnóstico Estrutural (revisão e PDF).
6. Agendamento da devolutiva.
7. Arquitetura (OKR, KPIs, RACI, Plano e publicação).
8. Tela de Consolidação (Parecer, NPS e encerramento).

Também funcionam, porque os testes passam, o avanço automático de fase e o banner "Próximo passo" do console. No entanto, o avanço pode ser forçado pelo cliente via API (`SEG-02`).

**❌ Quebrado:**
1. "Concluir validação" dos documentos (`BUG-01`).
2. Confronto Dono × Líder no Score de Maturidade (`BUG-02`).
3. Botão "Recalcular" da Matriz de Decisão (`BUG-03`).
4. Autenticação das funções do servidor, com brechas críticas (`SEG-01`, `SEG-05`, `SEG-07`, `SEG-08`).

---

## Limitações desta avaliação

- **Sem teste em execução:**
  - o app não foi usado, a stack local do Supabase não foi subida e nenhuma função foi chamada;
  - não existem testes de integração do CORE (só de checkout e de papéis).
- **Estado de produção não verificado:**
  - quais versões das funções estão publicadas;
  - a configuração real de `verify_jwt`;
  - os segredos configurados;
  - os jobs agendados;
  - as regras reais do bucket de documentos.
- **Integrações externas não exercitadas:** Anthropic, Google Calendar/Meet/Drive, Resend e MarkItDown.
- **Permissões por papel não testadas contra o banco.** As brechas de RLS foram identificadas lendo as migrations.
- **Ambiente:** Node 22 (o CI usa Node 20) e Deno 2.9.7, sobre uma cópia limpa (`git archive`) do commit analisado.

## Como a avaliação foi feita (para refazer)

```bash
npm run test          # 177 arquivos, 2134 testes — todos passaram
npm run lint          # CORE: 0 erros, 29 avisos
npm run typecheck 2>&1 | grep -c "core"   # 477 erros no CORE (ver DT-01)
for f in supabase/functions/core-* supabase/functions/generate-core-* supabase/functions/invite-core-leader; do
  deno check "$f/index.ts"; done   # 35 passam; falhas: 1 bug real (BUG-01) + 6 só de tipo
npx vite build        # passa
```
