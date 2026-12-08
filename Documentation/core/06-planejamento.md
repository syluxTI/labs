# CORE: planejamento e andamento

> **Público:** área gestora e equipe técnica.
> **Revisado em:** 2026-09-18 · **Fonte:** protótipos e specs em `docs/core/` (`core-platform-v2.html`, `core-platform (4).html`, `agents/*.md`, `calculo.md`), `docs/architecture/brllabs-remediation-plan.md`, histórico do git (294 commits do CORE), branches remotas e o código.
> **Importante:** não há um backlog formal versionado. O "planejado" abaixo foi **reconstruído** a partir dos protótipos, das specs dos agentes, dos tickets citados nos commits (BRL-xxx) e do código. O que é dedução está marcado como _(inferido)_.

## Legenda

✅ Concluído · 🟡 Em andamento · ⏳ Pendente · 🚫 Abandonado ou substituído · ❓ Indeterminado

## Resumo

| Status | Itens | O que significa |
|---|---|---|
| ✅ Concluído | 113 | Implementado e presente na `main`. Não quer dizer "sem bugs": ver [04-status.md](04-status.md). |
| 🟡 Em andamento | 6 | Começado, mas incompleto ou parado numa branch não mergeada. |
| ⏳ Pendente | 8 | Previsto e nunca iniciado. |
| 🚫 Abandonado | 16 | Implementado e depois removido, ou substituído por outra solução. |
| ❓ Indeterminado | 3 | Sem evidência suficiente para classificar. |

- **Atividade:** o CORE foi construído entre **16/04/2026** e **10/09/2026**, data do último commit do módulo. Desde então, a equipe está em Academia, Maestro e Vanguard.
- **Quando as fases ficaram operáveis:**
  - fases 1 a 4: desde julho/agosto;
  - **fases 5, 6 e 7: só no início de setembro/2026.** Antes disso, não fechavam pela interface, porque os geradores de relatório não existiam ou não tinham o botão de aprovar;
  - **o ciclo ainda não fecha por completo:** não há como medir de novo o "depois" (checklist final) nem abrir o Ciclo 2.

---

## 1. Linha do tempo

| Data | Marco |
|---|---|
| 16/04/2026 | Schema `core` criado (esqueleto). |
| 22/04 | **MVP**: layout, páginas por fase, 13 PDFs, 5 agentes de IA (blueprint, diagnóstico, mapa, OKR, plano). |
| 29–30/04 | Reuniões com Google Meet, extração de entrevista por IA, Termo como gate, Kanban com evidência. |
| 12/05 | Líderes em duas etapas (contato → link público de agendamento), rodízio de CS. |
| 14–18/05 | Documentos da Imersão, wizard da Imersão. A fase "Onboarding" é criada e removida. |
| 19–21/05 | Agenda do CS, carteira, empresas, pipeline. **Pipeline do Diagnóstico inteiro em um dia**: canon de subcritérios, 5 agentes consultores, notas por pilar, Matriz de Decisão. |
| 22/05 | **Avanço automático de fase por trigger** (BRL-8). Líder em vários pilares (BRL-28). |
| 23–26/05 | Perfil Ideal por IA, chat cliente ↔ staff, sinais da matriz derivados das entrevistas (BRL-34). |
| 01–04/06 | Atas por IA, reuniões quinzenais, dashboard de carteira do staff, visões por papel. |
| 08/06 | Histórico de migrations colapsado no baseline de produção. |
| 15–20/06 | Proteção contra agendamento duplicado (BRL-91), transcrição automática no Meet. |
| 06–09/07 | Transcrição com recuperação automática, especialidades de consultor (BRL-5/208), **console do consultor em Empresas** (BRL-195). |
| 15–23/07 | "Não possuo" nos documentos (BRL-314), **pilar Receita ativado**, chat em grupo (BRL-348), notificações (BRL-349). |
| 26–29/07 | **Nota humana de documentos**, validação da Imersão, "fase só abre quando a anterior fecha". |
| 04/08 | **Relatório de Inteligência** (deck de 15 slides), OKR com vários objetivos, reenvio de convite. |
| 13–20/08 | Cliente agenda a devolutiva, lista de apresentadores do Diagnóstico, rodízio de consultoras. |
| 26/08 | Telas de Arquitetura e Consolidação com dados reais. Criados os geradores de Relatório Final e PESTEL. |
| 03–04/09 | **IA escreve primeiro, humano revisa** (Diagnóstico, Priorização, Arquitetura). Checklist sai do gate. **PESTEL desligado, Blueprint removido.** |
| 08/09 | Relatórios em segundo plano, console guiado, **fases 6 e 7 operáveis** (gerador do Relatório de Evolução). |
| 10/09 | Plano aprovado vira Kanban automaticamente. **Último commit do CORE.** |

---

## 2. Itens planejados por área

### 2.1 Fundação e plataforma

| Item | Status | Observação |
|---|---|---|
| Schema `core`, cliente e tipos | ✅ | Tipos com import quebrado (`DT-01`). |
| Layout, rotas e menu do CORE | ✅ | |
| 7 fases com avanço automático por trigger (BRL-8) | ✅ | |
| Gate sequencial + "voltar fase" pelo consultor | ✅ | |
| Console do consultor em Empresas (BRL-195) + banner "Próximo passo" | ✅ | |
| Visões por papel (Consultor / CS / Cliente) | ✅ | |
| Ciclos de maturidade (3) | ✅ | Escolha manual do consultor. A metodologia previa derivar do Índice. |
| Liberação cria engagement e ciclo; entitlements por empresa (TI-390) | ✅ | |
| Staff acessa a conta do cliente sem trocar senha (BRL-46) | ✅ | |
| Busca ⌘K, ajuda contextual "?" | ✅ | |
| Navegação manual de fase | 🚫 | Substituída pelo avanço automático. |

### 2.2 Fases previstas no protótipo que ficaram fora

| Item | Status | Observação |
|---|---|---|
| Fase 0: Pré-venda | 🚫 | Coberta fora do CORE pelo Hub, ClickSign e checkout _(inferido)_. |
| Fase 1: Onboarding | 🚫 | Existiu de 12 a 18/05. Virou o Termo de Alinhamento dentro da Imersão. |
| Termo de Alinhamento | ✅ | |

### 2.3 Fase 1: Imersão

| Item | Status | Observação |
|---|---|---|
| Wizard da Imersão (entrevista → líderes → documentos) | ✅ | |
| Roteiros de entrevista do dono (10 blocos) e do líder (9 blocos) | ✅ | |
| Agendamento da entrevista do dono (pool, 24 h, rodízio) | ✅ | |
| Líderes em duas etapas, vários pilares por líder, reenvio de convite | ✅ | |
| Documentos Frios por pilar, "não possuo", contador (BRL-27/314/341) | ✅ | |
| Validação dos documentos pelo consultor (nota, feedback, mover, reabrir, concluir) | ✅ | "Concluir" com erro (`BUG-01`). |
| Transcrição automática (Meet + cron + fallback Gemini) | ✅ | Cron fora do repositório (`OPS-01`). |
| Extração das entrevistas por IA | ✅ | |
| **Correção do escopo por cargo na extração do líder** | 🟡 | Na branch `fix/core-transcriptions-lider-scoping-extraction` (11/07), **não mergeada**. O bug segue na `main` (`BUG-04`). |
| Matrizes de Coerência e Validação | ✅ | Geradas automaticamente ao fechar a Imersão. |
| Checklist de Maturidade do dono | ✅ | Existe, mas deixou de ser obrigatório. |
| Perfil Ideal por área | ✅ | |
| Análise de documento por IA | 🚫 | Substituída pela nota do consultor (26/07). A função continua publicada. |

### 2.4 Fase 2: Diagnóstico

| Item | Status | Observação |
|---|---|---|
| Canon de subcritérios (5×5) + prompts dos 5 agentes consultores | ✅ | |
| Notas por pilar via IA, Matriz de Decisão (§A2–A9), sinais das entrevistas (BRL-34) | ✅ | |
| Financeiro como validador (fora da média) | ✅ | |
| Memória de cálculo e contradições na tela | ✅ | |
| Diagnóstico Estrutural (editor + seed da IA) | ✅ | |
| Relatório de Inteligência (deck de 15 slides, com aprovação antes do cliente) | ✅ | |
| Agendamento da devolutiva pelo cliente | ✅ | |
| Mapa de Perdas | 🟡 | Existe como aba e slide. A tela própria, com evolução semanal, prevista no protótipo, não foi feita _(inferido)_. |
| Receita "pausada" | 🚫 | Ativada em 21/07 como Marketing + Comercial. |
| Checklist como gate do Diagnóstico | 🚫 | Removido em 03/09: travava 17 de 18 ciclos. |
| Análise PESTEL | 🚫 | Criada em 26/08 e desligada em 03/09. |

### 2.5 Fase 3: Priorização

| Item | Status | Observação |
|---|---|---|
| Viabilidade, Sustentação, travamento, corte | ✅ | |
| Hipóteses de gargalo (impacto × viabilidade) | ✅ | Usa um modelo diferente da matriz (`BUG-12`). |
| Árvore de Problema (+ preenchimento por IA) | ✅ | |
| Mapa de Decisão (IA escreve, consultor assina) | ✅ | |
| Dono de cada pilar (o dono pode assumir) | ✅ | |
| Tela da Priorização para o cliente | ✅ | |

### 2.6 Fase 4: Arquitetura

| Item | Status | Observação |
|---|---|---|
| OKR por pilar (vários objetivos) | ✅ | |
| KPIs (fórmula, base, meta) | ✅ | |
| Matriz RACI | ✅ | |
| Plano de 16 Semanas (4×4) | ✅ | Gate da fase. |
| Tela da Arquitetura para o cliente | ✅ | |
| Blueprint da Área | 🚫 | Removido em 04/09. Na spec era um dos 3 instrumentos centrais. A função continua publicada. |
| Playbook da Área | ⏳ | Previsto no protótipo, nunca iniciado. |

### 2.7 Fase 5: Execução Guiada

| Item | Status | Observação |
|---|---|---|
| Kanban com provas de execução (aprovar/rejeitar, histórico) | ✅ | |
| Plano aprovado → Kanban automático | ✅ | Desde 10/09. |
| Bloqueio de pilares fora do foco | ✅ | |
| Checklists de tarefas e Guia de Implementação | ✅ | Preenchimento manual. |
| Convite do líder definitivo | ✅ | |
| Reuniões quinzenais (uma por vez) + atas por IA | ✅ | |
| Checkpoint do Mês 3 | ✅ | |
| Templates (entregável do protótipo) | ❓ | Não localizado. |

### 2.8 Fase 6: Controle

| Item | Status | Observação |
|---|---|---|
| Painel de KPIs e medições | ✅ | |
| Registro de Reuniões | ✅ | |
| Relatório de Evolução (gerador + aprovação) | ✅ | Só desde 08/09. Antes, o botão chamava uma função inexistente. |
| Alertas de desvio no dashboard | ✅ | |
| Painel Financeiro transversal (margem, caixa, precificação) | ⏳ | Previsto no protótipo. |

### 2.9 Fase 7: Consolidação

| Item | Status | Observação |
|---|---|---|
| Relatório Final + encerramento do ciclo | ✅ | Com problemas de cálculo (`BUG-08`). |
| Tela de Consolidação (Evolução / Parecer) | ✅ | |
| Avaliação de Liderança | ✅ | |
| Direcionamento para o próximo ciclo | ✅ | |
| NPS de fim de ciclo | ✅ | |
| **Antes × Depois / Score Final (nova medição)** | 🟡 | As telas existem, mas **nenhuma grava o checklist final**. Sem ele, o "depois" não é medido. |
| **Abrir o Ciclo 2** | ⏳ | Não há ação para criar o próximo ciclo; o sistema só marca o engagement como concluído. |

### 2.10 Telas de gestão

| Item | Status | Observação |
|---|---|---|
| Dashboard de carteira, Carteiras, Empresas, Pipeline | ✅ | |
| Equipe (ativar/desativar, transferir reuniões antes, especialidades) | ✅ | |
| Agenda (reagendar, bloqueios, transferir, Google) | ✅ | |
| Inbox / chat em grupo (BRL-348), notificações (BRL-349) | ✅ | |
| Roteiros de entrevista | ✅ | |
| Dashboard do cliente e Mapa do CORE | ✅ | |
| **Notificações de mensagem não lida e de etapa concluída (BRL-381)** | 🟡 | Branch `ti/brl-349-notificacoes-core` (23/07), não mergeada. |
| Tela "Decisões do Ciclo" | ⏳ | Prevista no protótipo v2. Coberta em parte pela narrativa da Priorização. |
| `/core/cadastros`, aba Cronograma, "consultor responsável pelo cliente" | 🚫 | Removidos. O consultor passou a ser atribuído por especialidade. |
| Aba "IA" estilo NotebookLM (conversar com os documentos) | 🚫 | Só a interface foi feita (mockup), sem backend. |
| Vitrine antiga `/produtos/core` | ❓ | Mantida "para a prévia", com dados fictícios. |

### 2.11 Integrações

| Item | Status | Observação |
|---|---|---|
| Google Meet: criar/excluir salas, transcrição | ✅ | |
| **Transcrição imutável depois de capturada** | 🟡 | Só na branch de 11/07. Na `main`, ela é só somente leitura na tela. |
| **Rollback + alerta quando o Meet falha na criação** | 🟡 | Na mesma branch, não mergeado. |
| Google Calendar do staff (OAuth, filtro de ocupado) | ✅ | |
| E-mail (Resend), MarkItDown, Anthropic, Sentry | ✅ | |
| Liberação do CORE pelo contrato (ClickSign / checkout) | ✅ | Transversal. |
| GS Engage | ❓ | Não pertence ao CORE (é SDR de IA do Vanguard). |

### 2.12 Requisitos não funcionais

| Item | Status | Observação |
|---|---|---|
| Testes unitários e de componente | ✅ | ~51 arquivos. Fases 5–7 descobertas. |
| Proteção contra agendamento duplicado | ✅ | |
| Performance (geração em segundo plano, Realtime) | ✅ | |
| Organização das migrations | ✅ | |
| Esconder do cliente o uso de IA | ✅ | |
| **Isolamento por produto no servidor** (staff de outro produto não ler o CORE) | ⏳ | Risco nº 1 do plano de remediação. Há uma migration experimental na branch `big-test-zone`, não mergeada (`SEG-09`). |
| Unificar `core.meetings` × `consulting_sessions` e `leader_contacts` × `company_contacts` | ⏳ | Plano de remediação, fase 3. |
| Remover código morto (Blueprint, PESTEL, NotebookLM…) | ⏳ | `DT-05`. |
| Documentação do CORE | ✅ | Este conjunto de documentos (18/09/2026). |

---

## 3. Trabalho parado em branches não mergeadas

| Branch | Último commit | Conteúdo | Recomendação |
|---|---|---|---|
| `origin/fix/core-transcriptions-lider-scoping-extraction` | 11/07/2026 | Corrige a extração do líder (só os blocos do cargo), transcrição imutável, rollback e alerta quando o Meet falha | **Retomar.** Corrige o `BUG-04`, que está ativo em produção. |
| `origin/ti/brl-349-notificacoes-core` | 23/07/2026 | BRL-381: notificações de mensagem e de etapa concluída | Decidir se ainda interessa; possivelmente abandonada. |
| `origin/origin/big-test-zone` | 08/09/2026 | Escopo de produto por conta (fecha "staff do Vanguard lê o CORE") | Revisar como correção de segurança (`SEG-09`). |
| `origin/fix/reschedule_core` | 18/06/2026 | Mostrar o erro 409 ao reagendar | Pode apagar: já foi substituída pelo BRL-107 _(inferido)_. |

As demais branches do CORE foram mergeadas por squash. `origin/core`, `dev`, `hmg` e `dsv` não têm nada do CORE que falte na `main`.

---

## 4. Onde a implementação divergiu do planejado

1. **9 fases viraram 7.** Pré-venda e Onboarding saíram. A numeração dos protótipos (fases 7 e 8 = Controle e Consolidação) não bate com a do sistema (6 e 7).
2. **Blueprint da Área eliminado.** Na spec ele era central ("sem Blueprint, OKR e RACI o ciclo vira consultoria de opinião"). A Arquitetura ficou com OKR, KPIs, RACI e Plano.
3. **PESTEL** criado e desligado em uma semana.
4. **Checklist de Maturidade** deixou de ser obrigatório. As notas passaram a vir só das entrevistas e dos documentos.
5. **Receita** estava prevista como "pausada" e está ativa.
6. **Dois modelos de viabilidade** convivem: 5–25 na matriz e 3–9 no editor de hipóteses (`BUG-12`).
7. **Quem escreve primeiro.** As specs dos agentes previam a IA polindo o texto do consultor. Desde setembro, a IA escreve primeiro e o consultor revisa e assina.
8. **O Diagnóstico agora prescreve.** A spec dizia "não prescreva solução no Diagnóstico", mas o Relatório de Inteligência traz foco, OKR e cronograma propostos.
9. **Documentos** seriam analisados por IA; a nota passou a ser do consultor.
10. **Quinzenais:** o protótipo previa datas fixas; o sistema faz uma de cada vez, e a transcrição fecha a reunião.
11. **Ciclo de maturidade:** a metodologia derivava do Índice; o sistema deixa a escolha para o consultor.
12. **Quem conduz as entrevistas:** o protótipo dizia "o CS conduz a Imersão". Na prática, a consultora conduz a do dono (rodízio) e o CS as dos líderes.
13. **Mockups que embasaram as telas de Arquitetura e Consolidação** (`arquitetura-palomares(4).html`, `consolidacao.html`) nunca foram versionados.

---

## 5. Tickets referenciados no código

| Ticket | Assunto | Status |
|---|---|---|
| BRL-5 / BRL-208 | Especialidades do consultor → carteira e pipeline por pilar | ✅ |
| BRL-8 | Avanço automático de fase | ✅ |
| BRL-27 / BRL-314 / BRL-341 | Documentos por pilar, "não possuo", contador | ✅ |
| BRL-28 / BRL-32 | Líder em vários pilares; cargo como lista | ✅ |
| BRL-29 | Aba "Respostas" das entrevistas | ✅ |
| BRL-34 | Sinais da matriz derivados das entrevistas | ✅ |
| BRL-37 | Etapas por fase no Mapa do CORE | ✅ _(inferido)_ |
| BRL-46 | Staff acessa a conta do cliente | ✅ |
| BRL-59 / BRL-339 | Google Calendar na agenda; bloqueio respeitado | ✅ |
| BRL-60 | 24 h de antecedência para o cliente | ✅ |
| BRL-71 | Acesso de staff não conta no pipeline | ✅ |
| BRL-91 | Host da entrevista de líder = CS; anti-duplicidade | ✅ |
| BRL-101 / BRL-107 | 401 intermitente; mostrar o erro real | ✅ (parcial, ver `DT-03`) |
| BRL-108 | Filtros por ciclo e fase | ✅ |
| BRL-121 / BRL-287 | Ativar/desativar staff; mais consultoras na entrevista do dono | ✅ |
| BRL-183 | Política de senha forte | ✅ |
| BRL-195 | Console do consultor em Empresas | ✅ |
| BRL-221/222/223/224/335 | Consolidação do banco (agenda unificada, papéis v2) | ✅ |
| BRL-240 | Quinzenal uma por vez | ✅ |
| BRL-279 | Cálculo do NPS | ✅ |
| BRL-337 | Reunião remarcada indevidamente | ✅ _(inferido)_ |
| BRL-348 / BRL-349 | Chat em grupo; feed de notificações | ✅ |
| **BRL-381** | Notificações de mensagem e de etapa concluída | 🟡 branch não mergeada |
| TI-390 / TI-505 | Entitlements por empresa; validade do contrato | ✅ |

**Em aberto sem ticket:** o escopo por cargo na extração do líder, o isolamento por produto no servidor, a abertura do Ciclo 2 e a nova medição, e todos os itens de [05-erros-conhecidos.md](05-erros-conhecidos.md).

---

## 6. Próximos passos sugeridos

Esta é uma proposta para a gestão priorizar, a partir do status e do catálogo de erros:

| Prioridade | Item | Por quê |
|---|---|---|
| 1 | Corrigir as brechas críticas de segurança (`SEG-01` a `SEG-05`) | Exposição de dados e contas de clientes. |
| 2 | Corrigir `BUG-01`, `BUG-02` e `BUG-03`, e mergear a correção do `BUG-04` | Afetam o consultor no dia a dia e a qualidade das notas. |
| 3 | Decidir a metodologia da Centralização (`BUG-05`) | Pode mudar o foco recomendado dos clientes. |
| 4 | Versionar o cron e o bucket (`OPS-01`, `OPS-02`) e corrigir o deploy de `_shared` (`OPS-04`) | Sem isso, um ambiente novo não funciona e correções podem não chegar à produção. |
| 5 | Fechar o ciclo: tela do checklist final (nova medição) e abertura do Ciclo 2 | Nenhum cliente consegue completar o ciclo com o "antes × depois". |
| 6 | Isolamento por produto (`SEG-09`) e revisão da RLS (`SEG-02`, `SEG-11`, `SEG-12`) | Risco nº 1 do plano de remediação. |
| 7 | Testes das Fases 5–7 e das permissões por papel (`DT-04`); corrigir os tipos (`DT-01`) | Reduz regressões nas áreas mais novas. |
| 8 | Limpar o código e as funções mortas (`DT-05`) | Menos superfície de ataque e menos confusão. |
