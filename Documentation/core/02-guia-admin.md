# CORE: guia do administrador

> **Público:** usuários admin e diretores do CORE, com utilidade também para consultores e CS.
> **Revisado em:** 2026-09-18 · **Fonte:** telas em `src/pages/core/` e `src/components/core/` (commit `1ed151d5`).
> Os nomes de botões e menus estão **exatamente como aparecem na tela**. Para entender o porquê das regras, veja [01-visao-geral.md](01-visao-geral.md).

## 1. Quem vê o quê

### Menu lateral (fora de um cliente)

| Item do menu | Admin | Diretor | Consultor | CS |
|---|---|---|---|---|
| Dashboard | ✅ | ✅ | ✅ | ✅ |
| Agenda | ✅ | — | ✅ | ✅ |
| Carteiras | ✅ | — | ✅ | ✅ |
| Inbox | ✅ | — | ✅ | ✅ |
| Notificações | ✅ | — | ✅ | ✅ |
| Roteiros | — | — | ✅ | ✅ |
| Empresas | ✅ | ✅ | ✅ | ✅ |
| Pipeline | ✅ | ✅ | ✅ | ✅ |
| Equipe | ✅ | — | — | — |
| Visão do Cliente | ✅ | ✅ | ✅ | ✅ |

> Algumas telas escondidas no menu ainda abrem digitando a URL (ex.: Equipe e Inbox). Isso está registrado como `SEG-15` em [05-erros-conhecidos.md](05-erros-conhecidos.md).

### Permissões de edição

- **Admin, diretor e consultor** editam os consoles e as ferramentas de fase.
- **CS é somente leitura** (selo "Modo somente-leitura (CS)"), com uma exceção: pode agendar reuniões com líderes.
- **O staff nunca assina pelo cliente.** O Termo de Alinhamento só pode ser assinado pelo dono.
- **O staff abre qualquer fase**, mesmo as bloqueadas para o cliente.

### Dentro de um cliente (acompanhamento)

Ao abrir um engagement, o menu mostra: Dashboard, Mapa do CORE, as 7 fases e Perfil (este liberado a partir do Diagnóstico). Use **"Voltar para Acompanhamento"** para sair.

## 2. Onde as coisas ficam

| Tela | Para que serve |
|---|---|
| **Dashboard** | Visão de toda a carteira. KPIs: Clientes ativos, Em onboarding, Encerrados, Execução média, NPS, Precisam de atenção. Painel de riscos: tarefas bloqueadas, atrasos, KPI crítico, NPS baixo, cliente parado. Tabela de clientes com exportação CSV e filtros por CS, fase, ciclo e período. "Clientes sem CS responsável", que permite vincular um CS. |
| **Empresas** | Lista de empresas com CORE, com busca por nome, nome fantasia ou CNPJ. Ao abrir uma empresa: abas Visão geral, Acompanhamentos, Reuniões, Respostas, Atas. **Acompanhamentos** traz o **console do consultor**, onde cada fase é operada. |
| **Carteiras** | Clientes por CS ("Minha carteira" / "Equipe") ou por especialidade do consultor. O admin vê todos. Clicar num card abre o painel: Info, Acompanhamento, Reuniões, Equipe, Respostas, Perfil. |
| **Pipeline** | Quadro somente leitura, com os clientes por fase. |
| **Agenda** | Calendário das reuniões do CORE, bloqueios de horário e agenda Google. O admin alterna entre "Agenda Consultores" e "Agenda CS". |
| **Equipe** | Consultores e CS com as empresas de cada um. É onde se ativa ou desativa staff e se configuram as listas de agendamento. |
| **Inbox** | Chat com os clientes, com filtros Inbox, Todas, Não lidas e Concluídos. |
| **Notificações** | Reuniões agendadas pelo cliente e documentos enviados. |
| **Visão do Cliente** | Lista de acompanhamentos, com filtros Onboarding, Ativos, Pausados e Encerrados, para ver o que o cliente vê. |
| **Buscar cliente… ⌘K** | Atalho para abrir qualquer cliente. |

## 3. Tarefas de administração

### 3.1 Liberar o CORE para uma empresa

A liberação é feita **fora do CORE**, no Hub:

1. Hub → aba **Cadastros** (visível para admin, diretor e CS).
2. Localize a empresa e clique em **Liberar** no produto CORE.
3. A mensagem "Produto liberado para o cliente." confirma a liberação.

O sistema cria automaticamente o acompanhamento (engagement) e o ciclo 1, na fase Imersão, e escolhe um CS pelo critério "menos clientes ativos". Os usuários são criados no Hub, aba Usuários.

> A liberação também pode vir do fluxo de contrato (programa que inclui o CORE), sem ação manual.

### 3.2 Vincular ou trocar o CS de um cliente

1. **Empresas** → abra a empresa.
2. Em **"Equipe responsável"**, clique em **Vincular CS** ou **Trocar CS**.
3. Escolha a pessoa e clique em **Salvar**.

Pelo Dashboard: **"Clientes sem CS responsável"** lista quem está sem CS, e é possível vincular dali.

> Sem CS vinculado, os líderes **não conseguem** agendar entrevista: o link mostra "Aguardando equipe BRL".

### 3.3 Ativar, desativar e configurar a equipe

1. **Equipe** → aba **Consultores** ou **Customer Success** → **Perfil** da pessoa.
2. **Ativo no CORE:** liga ou desliga a pessoa no CORE.
3. **Listas de agendamento:**
   - **"Entrevista do dono":** a pessoa entra no rodízio das entrevistas de dono.
   - **"Apresentação do Diagnóstico":** a pessoa entra no rodízio das devolutivas.
   - Para receber agendamentos, a pessoa precisa estar ativa **e** com a agenda Google conectada.
4. **Para desativar alguém com reuniões futuras:** o diálogo "Desativar {nome} no CORE" exige clicar em **Transferir** em cada reunião antes de liberar o botão **Desativar**.
5. **Especialidades do consultor** (pilares): definem a "Minha carteira" e o Pipeline dele. Um consultor sem especialidade vê a mensagem "Peça a um admin para configurar seus pilares em Equipe → Perfil."

> ⚠️ **A lista "Apresentação do Diagnóstico" começa vazia.** Enquanto ninguém estiver nela, o cliente recebe "sem apresentadores configurados" ao tentar agendar a devolutiva.

### 3.4 Agenda da equipe

- **Conectar Google Agenda:** cada pessoa conecta a própria agenda. Horários ocupados no Google deixam de ser oferecidos.
- **Bloquear horário:** cria um bloqueio manual (férias, compromisso). Nenhuma reunião pode ser marcada em cima dele.
- **Feriados:** **Desbloquear** / **Voltar a bloquear**.
- **Em uma reunião:**
  - **Entrar**;
  - **Reagendar** → "Reagendar reunião?" → **Continuar** → escolha o novo horário. A entrevista do dono é redistribuída pelo rodízio;
  - **Transferir** troca o responsável mantendo o mesmo link do Meet.
- **Comparecimento:** depois da reunião, responda **"Sim, compareceu"** ou **"Não compareceu"** quando o sistema perguntar.

## 4. Operando um cliente, fase a fase

Todo o trabalho do consultor fica em **Empresas → (empresa) → Acompanhamentos**. O console mostra:
- a **"Jornada no ciclo"**, com um chip por fase;
- o banner **"Próximo passo"**, que diz a próxima ação pendente;
- os painéis de cada fase.

Quando não há pendências, o banner mostra: "Fase em dia: nada pendente…".

Os documentos gerados por IA usam sempre o mesmo cartão:
- **Gerar relatório** / **Regerar relatório**;
- **Revisar texto**;
- **Baixar PDF**;
- **Aprovar e fechar a fase**: ele é o fechamento da fase, que avança na hora;
- **Reabrir para edição**.

> Se a geração não terminar em cerca de 8 minutos, a tela para de esperar **sem avisar** (`BUG-09`). Nesse caso, clique em Regerar ou peça ajuda à equipe técnica.

### Fase 1: Imersão

| Passo | Quem | Como |
|---|---|---|
| Termo de Alinhamento | Dono | O dono assina. O staff vê "Aguardando assinatura do dono". |
| Entrevista do dono | Dono ou staff | O dono agenda em "Escolha um horário". O staff pode usar "Agendar entrevista do dono" para horários fora da grade. |
| Líderes | Dono ou staff | **Adicionar líder** → nome, e-mail, telefone e pilar → **Adicionar e enviar email**. Ou **"Não tenho líder no momento"**. O quadro mostra: Convite enviado → Entrevista agendada → Entrevista concluída. Ações: **Reenviar convite** e **Remover líder**. |
| Documentos | Dono | O dono envia os arquivos ou marca "não possui" e clica em **Concluir esta etapa**. |
| Validar documentos | Consultor | Em cada arquivo: **Aprovar**, que exige ao menos uma nota de 1 a 5 nos subcritérios; **Reprovar**, com comentário; **Mover** para outra categoria; ou **Reabrir avaliação**, que apaga as notas daquele documento. |
| Concluir validação | Consultor | **Concluir validação dos documentos**, liberado quando "Todos os documentos avaliados" e "Todo aprovado com nota" estiverem cumpridos. ⚠️ Hoje o botão mostra erro, mas a validação é gravada: confira recarregando a página (`BUG-01`). |
| Respostas das entrevistas | Consultor | Em "Respostas": **Buscar transcrição**, **Re-extrair respostas**. |
| Análise da Imersão | Consultor | É gerada automaticamente ao fechar a Imersão. **Gerar análise com IA** / **Regerar análise** refaz a análise. |
| Perfil Ideal | Consultor | Carteira → cliente → aba **Perfil**: **Gerar perfil ideal**, editar, **Aprovar**. O cliente só vê depois de aprovado. |

### Fase 2: Diagnóstico

1. **Relatório de Inteligência:** exige a matriz calculada. **Gerar relatório** também preenche o Diagnóstico Estrutural. Revise e clique em **Aprovar e liberar ao cliente**.
2. **Diagnóstico Estrutural** (abas Resumo, Leitura por Pilar, Mapa de Perdas, Árvore de Problemas): revise e clique em **Validar diagnóstico**. Isso fecha a fase.
3. **Auditoria:** mostra as notas que a IA deu em cada entrevista e as notas dos documentos, para conferência.
4. A **devolutiva** é agendada pelo cliente quando as regras permitem. O staff pode agendar sem essas restrições.

> ⚠️ O botão **Recalcular** da matriz não funciona hoje (`BUG-03`). A matriz é recalculada automaticamente quando entram novas notas.

### Fase 3: Priorização

1. **Ciclo de maturidade:** **Definir ciclo** (opcional).
2. **Relatório do Mapa de Decisão:** gerar também preenche a Matriz e a Decisão para revisão.
3. **Aba Matriz:** revise as hipóteses e clique em **Finalizar Matriz**.
4. **Aba Decisão:**
   - pilar principal, pilar secundário (opcional), justificativa, riscos e próximos passos;
   - **Ownership por pilar**, se for o caso "o dono assume o pilar";
   - **Assinar Mapa de Decisão**, que exige o pilar principal e a matriz finalizada.
5. **Publicar para o cliente**, que exige o Mapa assinado.

### Fase 4: Arquitetura

1. Escolha o **Pilar em edição**.
2. **Relatório do OKR:** gerar também preenche OKR, KPIs e RACI.
3. **Relatório do Plano de 16 Semanas.**
4. Aprove nas abas, nesta ordem: **Aprovar OKR** (exige KRs completos) → **Aprovar KPIs** → **Aprovar RACI** → **Aprovar plano**. Aprovar o plano fecha a fase.
5. **Publicar** para o cliente.

### Fase 5: Execução Guiada

- **Líderes definitivos:** em cada pilar do ciclo, escolha uma opção:
  - **"O dono assume este pilar"**;
  - **"Reaproveitar da Imersão"**;
  - **"Cadastrar líder novo"**, que cria o login e envia o e-mail.

  Depois, gerencie cada líder com **Reenviar convite**, **Editar**, **Bloquear** ou **Desbloquear**.
- **Reuniões quinzenais:** **Agendar reunião quinzenal**, uma de cada vez. Na reunião: **Marcar concluída**, **Reagendar** ou **Cancelar reunião**.
- **Atas:** são geradas da transcrição. Em "Atas para revisão", use **Revisar** e depois **Aprovar**.
- **Kanban:**
  - aprove ou rejeite as provas enviadas pelos líderes;
  - **Sincronizar com o plano** traz o plano para o quadro, se precisar.
- **Checkpoint do Mês 3:** escolha a decisão (seguir, seguir com plano de correção, pausa formal ou encerramento antecipado) e clique em **Submeter checkpoint**. Isso fecha a fase.

### Fase 6: Controle

- Medições de KPI: **Medir** → **Registrar medição**.
- **Relatório de Evolução:** gerar, revisar e clicar em **Aprovar e fechar a fase**.

### Fase 7: Consolidação

- **Relatório Final:** gerar, revisar e aprovar. Isso fecha a fase.
- Ferramentas opcionais: **Avaliação de Maturidade de Liderança** e **Direcionamento** (até 2 pilares novos para o próximo ciclo).
- **Encerrar ciclo** → "Encerrar o ciclo?" marca o acompanhamento como concluído.

> Ainda não é possível **abrir o Ciclo 2** nem registrar o checklist final de maturidade pela interface. Ver [06-planejamento.md](06-planejamento.md).

## 5. O que o cliente e o líder veem

- **Dono:**
  - entra direto no próprio acompanhamento;
  - antes de assinar o Termo, é levado a ele;
  - vê o Dashboard (alertas e tarefas da semana), o Mapa do CORE e as fases liberadas;
  - tem um chat flutuante com a "Equipe CORE".
- **Líder (antes da Execução):** não tem login. Recebe o e-mail e agenda pela página pública do link: "Entrevista CORE" → **Confirmar entrevista**. O link pode aparecer como:
  - **inválido**;
  - **já usado**;
  - **substituído**, quando foi reenviado;
  - **expirado**, depois de 14 dias;
  - **"Aguardando equipe BRL"**, quando não há CS vinculado.
- **Líder definitivo (Execução):**
  - define a senha pelo link do e-mail;
  - vê Dashboard, Mapa, Execução Guiada, Controle e Consolidação;
  - no Kanban, trabalha só no próprio pilar e envia provas; não conclui tarefas.

## 6. Problemas conhecidos que afetam a operação

| O que acontece | Como contornar | Referência |
|---|---|---|
| "Concluir validação" mostra erro | A validação foi gravada. Recarregue a página para confirmar e não clique de novo. | `BUG-01` |
| "Recalcular" a matriz falha | Não é necessário: a matriz se recalcula quando entram notas. | `BUG-03` |
| O confronto Dono × Líder não aparece no Score de Maturidade | Sem contorno. Use a aba Auditoria para ver as notas dos líderes. | `BUG-02` |
| O relatório de IA "some" sem terminar | Clique em Regerar. Se persistir, acione a equipe técnica, porque o erro fica só no log. | `BUG-09` |
| Regerar o Perfil Ideal apaga as edições | Aprove o perfil depois de editar: o status aprovado fica protegido. | `BUG-10` |
| O convite do líder pela tela antiga "Líderes" falha | Use o fluxo da Imersão (Adicionar líder) ou o da Execução (Líder definitivo). | `OPS-05` |

A lista completa está em [05-erros-conhecidos.md](05-erros-conhecidos.md).
