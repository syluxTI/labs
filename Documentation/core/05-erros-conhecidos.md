# CORE: erros conhecidos

> **Público:** equipe técnica (correção) e área gestora (priorização).
> **Revisado em:** 2026-09-18 · **Fonte:** commit `1ed151d5` (branch `Docs`, igual à `main`).
> **Como foi levantado:** leitura do código, `deno check`, `tsc -b`, `eslint`, `vitest` e revisão das migrations. Não houve teste em produção. Cada item informa se foi **confirmado** (reproduzido por ferramenta ou visto no código sem ambiguidade) ou **provável** (dedução da leitura, sem execução).

Este é o catálogo completo dos problemas encontrados. O resumo por área, em linguagem de negócio, está em [04-status.md](04-status.md).

## Como ler

| Gravidade | Significado |
|---|---|
| 🔴 **Crítica** | Brecha de segurança explorável ou perda/corrupção de dados. Corrigir antes de qualquer outra coisa. |
| 🟠 **Alta** | Uma funcionalidade usada no dia a dia não funciona ou produz resultado errado. |
| 🟡 **Média** | Funciona, mas com falha em cenário específico, risco operacional ou brecha de menor alcance. |
| ⚪ **Baixa** | Inconsistência, mensagem errada ou dívida técnica sem impacto imediato no usuário. |

Os IDs seguem o tipo do problema: `SEG` segurança, `BUG` defeito funcional, `OPS` operação e infraestrutura, `DT` dívida técnica.

## Resumo

| Gravidade | Segurança | Bugs | Operação | Dívida técnica | Total |
|---|---|---|---|---|---|
| 🔴 Crítica | 5 | 0 | 0 | 0 | **5** |
| 🟠 Alta | 5 | 5 | 1 | 1 | **12** |
| 🟡 Média | 5 | 12 | 4 | 3 | **24** |
| ⚪ Baixa | 2 | 9 | 1 | 5 | **17** |

### Ordem de correção sugerida

1. **Primeiro, segurança crítica:** SEG-01 (função de debug aberta), SEG-02 (cliente pula fases pela API), SEG-03 e SEG-04 (dono mexe em contas de terceiros) e SEG-05 (reuniões de outros clientes).
2. **Depois, os bugs que o consultor sente no dia a dia:** BUG-01 (erro ao concluir validação), BUG-02 (confronto Dono × Líder), BUG-03 (botão Recalcular) e BUG-04 (notas de líder fora do cargo). A correção do BUG-04 já existe numa branch.
3. **Uma decisão de metodologia:** BUG-05 (sentido da Centralização na Sustentação).
4. **O restante, por gravidade.**

---

## 1. Segurança

### SEG-01 🔴 Função de debug exposta na internet, sem autenticação
- **Onde:** `supabase/functions/core-debug-fetch-transcript/index.ts` (o arquivo inteiro não lê o header `Authorization`) + `supabase/config.toml` (`verify_jwt = false`).
- **O que acontece:** qualquer pessoa, mesmo sem login, pode:
  - `mode: "fingerprint"`: obter tamanho, 4 primeiros e 4 últimos caracteres de `GOOGLE_CLIENT_SECRET` e `GOOGLE_WORKSPACE_REFRESH_TOKEN` (linhas 29-35);
  - `trigger_create_meeting`: criar eventos no Google Calendar, com e-mail aos convidados, para qualquer `meeting_id` (linhas 143-158);
  - `trigger_extract`, `trigger_derive_signals` e `trigger_perfil_ideal`: disparar chamadas caras de IA com a **service role** e sobrescrever extração, matriz e artefatos (linhas 37-74 e 160-175);
  - `probe_full`: ler dados das conferências do Meet.
- **Situação:** confirmado no código. Não verifiquei se a função está publicada em produção; ela é publicável, porque tem entrada no `config.toml`.
- **Correção sugerida:** remover a função de produção (`supabase functions delete core-debug-fetch-transcript`) ou exigir service role no início do handler. Tirar o modo `fingerprint`.

### SEG-02 🔴 Cliente consegue pular fases e aprovar o próprio trabalho escrevendo direto na API
- **Onde:** políticas de RLS de `core.cycles`, `core.artifacts`, `core.meetings`, `core.onboarding_documents` e `core.plan_action_progress` (`supabase/migrations/20260608000000_baseline_prod_schema.sql` e `20260630130000_core_dynamic_company_co_owners.sql`).
- **O que acontece:** o dono e os co-donos (qualquer membro da empresa) têm `UPDATE` sem restrição de coluna em `core.cycles` e acesso total às outras tabelas. Usando a API do Supabase com o próprio login, eles podem:
  - mudar `cycles.current_fase`;
  - preencher `imersao_docs_validated_at`, que deveria ser o aval do consultor;
  - marcar artefatos como `signed`, inclusive os que liberam a mudança de fase (Diagnóstico Estrutural, Mapa de Decisão, Plano de 16 Semanas);
  - aprovar documentos (`analysis_status='approved'`) e provas de execução (`evidence_status='approved'`).

  As checagens das edge functions (`core-conclude-doc-validation`, `core-confirm-imersao-docs`) ficam contornáveis.
- **Situação:** confirmado nas migrations. A exploração não foi testada.
- **Correção sugerida:** tirar do dono o `UPDATE` direto nas colunas de controle (GRANT por coluna ou trigger `BEFORE UPDATE` que barre mudanças feitas por quem não é staff) e restringir o `status='signed'` de artefatos aos casos em que o dono de fato assina (Termo).

### SEG-03 🔴 Dono de uma empresa pode trocar e-mail e senha de contas de outras pessoas
- **Onde:** `supabase/functions/core-manage-leader/index.ts:424-443` (ação `update`).
- **O que acontece:** o dono pode alterar e-mail e **senha** em `auth.users` de qualquer `user_id` que seja participante do engagement, e o `email_confirm: true` dispensa a confirmação por e-mail. A conta é global: se essa pessoa também for staff ou dona de outra empresa, a conta dela é tomada. `block` e `unblock` também não impedem que o alvo seja o próprio dono ou alguém do staff.
- **Situação:** confirmado no código. A exploração não foi testada.
- **Correção sugerida:** só permitir alterar credenciais de contas criadas pelo fluxo de líder e que não tenham papel de staff nem outras empresas. Trocar e-mail sempre com confirmação.

### SEG-04 🔴 Dono pode vincular qualquer conta existente à própria empresa
- **Onde:**
  - `supabase/functions/core-promote-leader-to-platform/index.ts` (reaproveita a conta existente; `leader_contact_id` não é validado nas linhas 382-391);
  - `supabase/functions/invite-core-leader/index.ts`;
  - `supabase/functions/core-promote-leader-contact/index.ts`.
- **O que acontece:** o dono informa o e-mail de qualquer conta, seja de outro cliente ou do staff. A função:
  - sobrescreve nome e telefone da conta;
  - cria vínculo com a empresa do dono (`shared.users_companies`), o que dá acesso ao CORE dela;
  - envia um link de redefinição de senha para essa conta.

  Além disso, o `leader_contact_id` de **outro** engagement pode ser marcado como promovido.
- **Situação:** confirmado no código.
- **Correção sugerida:** recusar e-mails que já pertençam a staff ou a outra empresa, a menos que um staff confirme. Validar que o `leader_contact_id` pertence ao `engagement_id` do pedido. Não sobrescrever o perfil de contas existentes.

### SEG-05 🔴 Qualquer usuário logado cria ou cancela reuniões de outros clientes
- **Onde:** `core-create-meeting/index.ts:49-66` e `core-delete-meeting/index.ts:26-43`.
- **O que acontece:** as duas funções aceitam **qualquer** login válido, sem conferir papel nem vínculo com a reunião. Quem souber um `meeting_id` pode gerar eventos e convites por e-mail (`sendUpdates=all`) ou cancelar a reunião de outro cliente, e os convidados recebem o e-mail de cancelamento.
- **Situação:** confirmado no código.
- **Correção sugerida:** exigir staff, ou que o usuário seja dono ou participante do engagement da reunião.

### SEG-06 🟠 Gravações das entrevistas ficam públicas no Google Drive
- **Onde:** `core-fetch-meeting-artifacts/index.ts:164-175`.
- **O que acontece:** a função muda o compartilhamento da gravação para `{type: "anyone", role: "reader"}`: qualquer pessoa com o link assiste às entrevistas com dono e líderes, que contêm dados sensíveis da empresa. A função também aceita qualquer usuário logado, embora o cabeçalho diga "service_role required".
- **Correção sugerida:** compartilhar só com o domínio ou com os participantes e exigir staff ou service role.

### SEG-07 🟠 Qualquer usuário logado dispara a cadeia de IA e sobrescreve a matriz
- **Onde:** `core-extract-interview/index.ts:99-116` e `core-analyze-document/index.ts:123-144`.
- **O que acontece:** qualquer usuário logado, inclusive um cliente, pode chamar essas funções. Com `force: true`, dispara a cadeia completa: extração, nota dos 5 pilares, sinais e Perfil Ideal. Isso gera custo de IA e sobrescreve a matriz e os artefatos de qualquer ciclo.
- **Correção sugerida:** restringir a staff ou service role.

### SEG-08 🟠 Endpoint que chama a Anthropic sem nenhuma autenticação
- **Onde:** `core-classify-leader-pilar/index.ts:63-127`.
- **O que acontece:** qualquer pessoa na internet pode chamar a função e consumir créditos da Anthropic (até 500 caracteres por chamada, sem limite de taxa).
- **Correção sugerida:** exigir login de dono ou staff.

### SEG-09 🟠 Staff de qualquer produto tem acesso total ao CORE
- **Onde:** `public.is_internal_staff()` → `shared.is_staff_v2()`: qualquer papel diferente de `client` em **qualquer** produto (baseline).
- **O que acontece:** um admin ou CS do Maestro, Atlas, Salus ou Academia lê e escreve em todas as tabelas `core.*`. O plano de remediação já apontava isso como risco nº 1.
- **Situação:** confirmado. Uma correção experimental existe na branch `origin/big-test-zone` (`20260908140000_escopo_de_produto.sql`), não mergeada.
- **Correção sugerida:** policies do CORE usarem `has_product_access(uid, 'core')` junto do teste de staff.

### SEG-10 🟠 Funções do banco executáveis por visitantes anônimos
- **Onde:**
  - `core.compute_host_availability`, `core.compute_cs_pool_availability` e `core.compute_diagnostico_pool_availability`: SECURITY DEFINER, sem `REVOKE ... FROM PUBLIC` (`20260828120000`, `20260720120000`, `20260813140000`);
  - `core.advance_fase_if_complete` e `public` NPS (baseline).
- **O que acontece:**
  - qualquer visitante, mesmo sem login, lista a agenda e os UUIDs da equipe;
  - `advance_fase_if_complete` não verifica autorização: qualquer usuário logado chama para qualquer ciclo, e isso pode disparar a análise de IA da Imersão;
  - qualquer usuário logado insere NPS em qualquer ciclo (`nps_responses: self insert` só confere o `respondent_user_id`).
- **Correção sugerida:** `REVOKE EXECUTE ... FROM PUBLIC, anon` nessas funções, checagem de acesso dentro de `advance_fase_if_complete` e policy de NPS exigindo vínculo com o ciclo.

### SEG-11 🟡 Líder promovido ganha permissão de dono
- **Onde:** `core.is_engagement_owner` (`20260730150000`) aceita qualquer membro da empresa, e a promoção do líder o põe em `shared.users_companies`. Além disso, a policy `core.participants: leader update own` deixa o líder alterar o próprio `pilar_responsavel`.
- **O que acontece:** as restrições "líder só mexe no próprio pilar" (artefatos, KPIs, Kanban) não valem, porque o líder passa pelas policies de dono.
- **Correção sugerida:** distinguir dono de líder em `is_engagement_owner` e bloquear a edição de `pilar_responsavel` pelo próprio líder.

### SEG-12 🟡 Revogar o CORE não corta o acesso aos dados
- **Onde:** nenhuma policy de `core.*` usa `core.has_access()`. `revoke_company_product('core')` não altera o engagement (`20260812210000`).
- **O que acontece:** a empresa perde o CORE na interface, mas os membros continuam lendo e escrevendo os dados `core.*` pela API.

### SEG-13 🟡 Staff consegue ler a agenda pessoal de administradores
- **Onde:** `core-list-cs-calendar-events/index.ts:198-210`.
- **O que acontece:** o parâmetro `roles` não tem lista de valores permitidos. Qualquer staff pede `roles: ["admin"]` e lê título, descrição e link dos eventos pessoais do Google Calendar dos admins e diretores conectados.

### SEG-14 🟡 OAuth do Google Calendar vulnerável a troca de vínculo e a redirecionamento aberto
- **Onde:** `supabase/functions/google-calendar-auth/index.ts:65-67`, `93-116` (função compartilhada, chamada pelo CORE).
- **O que acontece:** o `state` do OAuth é `base64({uid, origin})`, sem assinatura. Dá para concluir o OAuth com a própria conta Google gravando o token no perfil de outro staff. O `origin` não é validado, o que abre um redirect aberto. O `hd=brleducacao.com.br` limita o ataque a contas do domínio.

### SEG-15 🟡 Controles de acesso que existem só na interface
- **Onde (frontend):**
  - `?demo=1` mostra dados **fictícios** para qualquer usuário, inclusive clientes: `PriorizacaoPage.tsx:201-208`, `ConsolidacaoPage.tsx:45-47`;
  - o bloqueio de fase só existe no menu lateral (`CoreSidebar.tsx:458-474`): digitando a URL, o cliente abre uma fase bloqueada;
  - a exigência de assinar o Termo só é aplicada em `EngagementDetail.tsx:58-65`: links diretos pulam o Termo;
  - `/core/equipe` e `/core/inbox` não checam papel; só o menu os esconde;
  - a visão da Priorização para o cliente não confere `priorizacao_published_at`: só mostra "em revisão" quando não há dado nenhum (`PriorizacaoPage.tsx:298-299`);
  - o CS aprova e reprova documentos, embora o console mostre "somente leitura (CS)" (`ImersaoPage.tsx:856`).
- **Correção sugerida:** levar essas regras para o servidor (RLS e edge functions) e, na interface, checar nas próprias páginas.

### SEG-16 ⚪ E-mails de funcionários embutidos no código do site
- **Onde:** `src/hooks/core/useCoreAgenda.ts:329-333` (`CORE_GCAL_WHITELIST_EMAILS`, exportado e nunca usado).
- **Correção:** apagar a constante.

### SEG-17 ⚪ Código aceita tokens de link de agendamento como oráculo
- **Onde:** `core-get-booking`: responde `status: "missing"` para token inexistente, sem limite de taxa. O risco é baixo, porque o token tem 24 bytes aleatórios (`_shared/core-booking-invite.ts:113-119`).

---

## 2. Bugs funcionais

### BUG-01 🟠 "Concluir validação" dos documentos sempre mostra erro
- **Onde:** `supabase/functions/core-conclude-doc-validation/index.ts:210` e `:219` usam `hasFile.size`, mas `hasFile` não existe mais. A declaração foi removida no commit `a0fdd5ff` (2026-08-11).
- **O que o usuário vê:** o consultor clica em "Concluir validação", a validação **é gravada**, mas a função quebra logo depois (`ReferenceError`) e devolve 500. A tela mostra "Não foi possível concluir a validação". Um segundo clique responde "já validado".
- **Situação:** confirmado (`deno check`: TS2304). O bug está em `main`, `dev`, `core` e `hmg`.
- **Correção:** trocar `hasFile.size` por uma contagem dos documentos avaliados (ou remover os dois campos) e publicar a função.

### BUG-02 🟠 O "Confronto Dono × Líder" do Score de Maturidade não funciona
- **Onde:** `src/pages/core/engagements/fase2/ScoreMaturidadePage.tsx:125`: `p.pilar_responsavel as Pilar`.
- **O que o usuário vê:** desde maio (BRL-28), `pilar_responsavel` é uma **lista** de pilares, mas a tela ainda trata como valor único. O líder aparece sempre com 0 de 0 respostas, a diferença para o dono nunca é calculada e **nenhum gargalo é sinalizado**. Líderes com mais de um pilar ficam sem rótulo.
- **Situação:** confirmado (`tsc` TS2352, que se perde entre os erros de tipo; ver DT-01).
- **Correção:** iterar sobre cada pilar do líder.

### BUG-03 🟠 Botão "Recalcular" da Matriz de Decisão sempre falha
- **Onde:** `src/hooks/core/useMatrizDecisao.ts:159` (chama com o login do usuário) × `supabase/functions/core-compute-matriz/index.ts:93-108` (aceita só service role ou o segredo do cron).
- **O que o usuário vê:** "Falha ao recalcular matriz", sempre (401).
- **Situação:** confirmado no código.
- **Correção:** aceitar login de staff na função (checando `is_internal_staff`) ou passar o recálculo por outra função que já aceite staff.

### BUG-04 🟠 Entrevista de líder é avaliada em todos os pilares, não só no cargo dele
- **Onde:** `supabase/functions/core-extract-interview/prompts.ts` marca os blocos do roteiro de líder com `pilar:`, mas `filterBlocksForCargos` (`_shared/core-extraction-schema.ts:163-172`) lê `pilares`. O filtro nunca exclui nada.
- **O que acontece:** todo líder é extraído e pontuado nos 9 blocos (todas as áreas), mesmo respondendo só pela dele. Isso distorce as notas por subcritério, que alimentam a matriz.
- **Situação:** confirmado no código. **A correção já existe** na branch `origin/fix/core-transcriptions-lider-scoping-extraction` (commit `66b3f375`, 2026-07-11), parada e não mergeada.
- **Correção:** trazer a correção da branch (ou só renomear `pilar` → `pilares: [...]` no espelho Deno) e reprocessar as extrações afetadas.

### BUG-05 🟠 Possível inversão da Centralização no cálculo de Sustentação (decisão de metodologia)
- **Onde:** `docs/core/CORE_Ref_Calculo.md:98-102` define "Centralização: nota 5 = muito centralizado = risco" e, ao mesmo tempo, `SUSTENTAÇÃO = Centralização + Responsabilidade + Capacidade`, em que um total maior significa **mais** sustentável. O código segue a spec (`_shared/core-matriz.ts:376-379`, e o prompt de `core-derive-signals:334` pede 5 = muito centralizado).
- **O que acontece:** uma empresa muito centralizada **ganha** pontos de Sustentação. Isso pode mudar a faixa (crítica/frágil/funcional/sustentável), o "travamento" e o corte (1 ou 2 pilares, 3 a 5 KRs).
- **Situação:** confirmado que spec e código somam sem inverter. **Falta a metodologia decidir** se a Centralização deveria entrar invertida (6 − nota).
- **Correção:** se confirmada a inversão, aplicar `6 − nota` nos 5 critérios de Centralização (nos dois espelhos de `core-matriz.ts`) e recalcular as matrizes.

### BUG-06 🟡 Um mesmo link de convite pode gerar duas entrevistas de líder
- **Onde:** `core-book-leader-interview/index.ts:199-215`.
- **O que acontece:** o token é "consumido" sem conferir quantas linhas foram atualizadas. Duas requisições simultâneas criam duas reuniões. Quando a função desfaz uma reunião, o evento e o convite do Google já enviados **não** são apagados.

### BUG-07 🟡 Poller de transcrições compara horário UTC com horário de Brasília (provável)
- **Onde:** `core-poll-meeting-transcripts/index.ts:88-90`.
- **O que acontece:** a data e a hora "de agora" saem em UTC, enquanto as reuniões são gravadas em horário de Brasília. O poller pode pedir a transcrição cerca de 3 horas antes da reunião acontecer, e depois das 21h as reuniões do dia são tratadas como passadas. O retry de 7 dias atenua, mas gasta chamadas à API do Meet.

### BUG-08 🟡 Relatório Final compara escalas diferentes e mostra 0 como se fosse medido
- **Onde:** `generate-core-relatorio-final/index.ts:231-239`, `:376`.
- **O que acontece:**
  - o score inicial vem da matriz (entrevistas e documentos), mas o final vem do checklist reaplicado;
  - sem dado, o valor vira `0`;
  - sem checklist final (e não existe tela que o grave, ver [06-planejamento.md](06-planejamento.md)), o final fica igual ao inicial e a variação mostra "0", como se nada tivesse mudado.

### BUG-09 🟡 Falhas na geração de relatórios por IA são silenciosas
- **Onde:** todos os `generate-core-*` em background, e `ReportActions.tsx:105-116`.
- **O que acontece:**
  - quando a IA ou a validação falham, só há registro em log. A tela consulta o relatório por 8 minutos e depois desiste **sem mensagem**;
  - as escritas em `core.artifacts` não conferem o erro, e a função responde "sucesso" mesmo quando nada foi gravado;
  - chamada direto pela API, a função pode sobrescrever um relatório **já assinado**; só a tela esconde o botão.

### BUG-10 🟡 Regenerar o Perfil Ideal apaga a edição do consultor
- **Onde:** `core-generate-perfil-ideal/index.ts:236-247`.
- **O que acontece:** a cadeia automática roda a cada entrevista extraída (dono e cada líder) e sobrescreve o conteúdo em rascunho ou revisão, perdendo o que o consultor editou. Só o status `approved` fica protegido.

### BUG-11 🟡 Notas apagadas antes de gravar as novas, sem transação
- **Onde:** `core-score-pilar/index.ts:320-339`, `core-score-document/index.ts:167-185`, `core-move-document`.
- **O que acontece:** se o insert falhar depois do delete, o pilar ou o documento fica sem nota. Em `core-score-pilar`, a saída da IA também **não é validada** em execução (o comentário diz que "o schema garante", mas a chamada não usa `strict` nem zod).

### BUG-12 🟡 Dois modelos de priorização convivem na mesma tela
- **Onde:** `src/lib/core-methodology.ts` (viabilidade com 3 critérios de 1–3, faixa 3–9; secundário entra com ≥60% do principal), usado no editor de hipóteses (`PriorizacaoPage.tsx:96-97, 518-526`), e `src/lib/core-matriz.ts` (viabilidade com 5 critérios de 1–5, faixa 5–25; secundário é o 2º maior impacto), usado na matriz gravada.
- **O que acontece:** números e recomendações diferentes podem aparecer para o mesmo cliente.

### BUG-13 🟡 Regras de quantidade de KRs não batem entre os geradores
- **Onde:**
  - §A8 do cálculo: 3, 4 ou 5 KRs conforme o corte;
  - `generate-core-diagnostico:58-62`: 3 a 5 KRs por objetivo, trata `2pilares-5krs` igual a `2pilares-4krs`;
  - `generate-core-okr:28`: 3 a 5 KRs no principal e 2 a 3 no secundário, independente do corte.
- **O que acontece:** também há duas fontes de "pilar principal": o diagnóstico usa `matriz_decisao.pilar_principal`, e OKR e Mapa usam `cycles.pilar_principal` (escolha do consultor).

### BUG-14 🟡 Geradores com risco de estourar tempo limite (provável)
- **Onde:** `generate-core-mapa-decisao` (ainda síncrona) e `generate-core-plano-16-semanas` (16k tokens sem streaming).
- **O que acontece:** o problema é o mesmo que já fez as outras geradoras passarem a rodar em segundo plano: o gateway corta em cerca de 150 s e o runtime em cerca de 400 s.

### BUG-15 🟡 Atas podem voltar a parar de ser geradas (provável)
- **Onde:** `generate-core-ata/index.ts:362-367`.
- **O que acontece:** a lista de atas existentes é lida sem paginação, e o PostgREST limita a 1.000 linhas. Passando de 1.000 atas, reuniões que já têm ata voltam para a fila e ocupam as 4 vagas por execução. É o mesmo sintoma do incidente de 27/07/2026. A função também usa uma regra de permissão diferente das outras (papéis do produto *vanguard*, sem `director`).

### BUG-16 🟡 Reagendamento aceita reunião cancelada ou concluída
- **Onde:** `core-reschedule-meeting/index.ts:393`.
- **O que acontece:** o status atual não é verificado. Uma reunião `cancelled` ou `completed` volta a `scheduled`. A regra das 24 h citada em `booking-rules` também não é aplicada aqui, e o novo host não é validado como staff.

### BUG-17 🟡 Transferência de reunião ignora bloqueios de agenda
- **Onde:** `core-transfer-meeting/index.ts:172-187`.
- **O que acontece:** o conflito só é checado contra `core.meetings`. Bloqueios manuais e sessões do Vanguard são ignorados, e o novo host não precisa ser staff. Se a atualização no banco falhar depois de recriar o evento, o evento fica órfão.

### BUG-18 ⚪ "Não tenho líderes" não atualiza a tela
- **Onde:** `src/hooks/core/useCycles.ts:168-169` invalida `["core","engagement"]` e `["core","leader_contacts"]`, mas as chaves reais são `["core","engagements"]` e `["core","leader-contacts"]`.

### BUG-19 ⚪ Progresso do plano conta tarefas canceladas como pendentes
- **Onde:** `src/hooks/core/usePlanProgress.ts:391`.

### BUG-20 ⚪ Promoção de líder não usa o cargo como pilar
- **Onde:** `core-promote-leader-contact/index.ts:147-151`: `cargo` virou lista (`text[]`), mas o código ainda espera texto. O pilar de fallback nunca é preenchido.

### BUG-21 ⚪ Mensagem contraditória ao concluir o envio de documentos
- **Onde:** `core-confirm-imersao-docs/index.ts:128`.
- **O que acontece:** a mensagem diz que documentos reprovados "precisam ser reenviados", mas a lógica conta reprovado como resolvido. Os documentos também são filtrados por engagement, não por ciclo: no ciclo 2, os do ciclo 1 já satisfazem a regra.

### BUG-22 ⚪ `core-create-meeting` não é idempotente
- **O que acontece:** cada chamada cria outra sala Meet e outro evento, e os anteriores ficam órfãos.

### BUG-23 ⚪ Convites de líderes podem sair em dobro
- **Onde:** `core-send-leader-invites`.
- **O que acontece:** não há proteção contra duplo clique (diferente do reenvio, que tem intervalo mínimo de 10 min). Um comentário também contradiz o comportamento do código (linhas 273-277).

### BUG-24 ⚪ Regra das 24 horas lida em UTC (provável)
- **Onde:** `_shared/booking-rules.ts:28`.
- **O que acontece:** o horário de Brasília é interpretado como UTC, e a antecedência mínima efetiva fica em cerca de 27 h.

### BUG-25 ⚪ Prompts e cabeçalhos desatualizados
- **Onde e o quê:**
  - `core-analyze-imersao` diz "notas 0–5" (a escala é 1–5);
  - o cabeçalho de `generate-core-ata` fala em 5 seções (são 7);
  - o prompt de `generate-core-diagnostico:312` cita `foco_texto`/`manutencao_texto`, que não existem no schema;
  - vários comentários dizem que "Receita está pausada", mas ela está ativa.

### BUG-26 ⚪ Vitrine `/produtos/core` com dados fictícios e botão quebrado
- **Onde:** `src/pages/core/CoreLearningPath.tsx` (usa `mock-data.ts`, rota sem guarda).
- **O que acontece:** o botão voltar leva a `/select-product`, que não existe.

---

## 3. Operação e infraestrutura

### OPS-01 🟠 O agendamento (cron) do poller de transcrições não está no repositório
- **O que acontece:** o job `core-poll-meeting-transcripts` (a cada 5 min) só existe no arquivo morto `supabase/migrations_archive_20260608/20260521210000_...`. Um ambiente novo (preview, stack local ou reset) **não busca transcrições**: sem elas não há extração, nota nem matriz.
- **Correção:** criar uma migration ativa com o `cron.schedule` (lendo o segredo do vault).

### OPS-02 🟡 Bucket `core-documents` e suas regras de acesso fora das migrations
- **O que acontece:** o bucket foi criado à mão em produção. A stack local não tem o bucket, e as policies reais não estão versionadas nem revisadas.

### OPS-03 🟡 Trigger do banco chama a produção a partir de qualquer ambiente
- **Onde:** `core.kick_analise_imersao` (`20260804190000`) tem a URL de produção fixa.
- **O que acontece:** em preview ou local, com o segredo no vault, a análise da Imersão é disparada **em produção**.

### OPS-04 🟡 Mudar só um helper compartilhado não republica as funções
- **Onde:** `.github/workflows/deploy-supabase.yml` ignora `_shared/`.
- **O que acontece:** uma correção em `_shared/core-matriz.ts`, por exemplo, não chega a produção até alguém mexer em cada função que a usa ou publicar manualmente.

### OPS-05 🟡 `invite-core-leader` sem entrada no `config.toml` (provável "CORS error")
- **O que acontece:** é a única função do CORE sem `verify_jwt = false`. Pelo que o CLAUDE.md descreve, o botão "Convidar" da tela legada de Líderes (`/core/engagements/:id/lideres`) falha no navegador. Não verificado em execução.

### OPS-06 ⚪ Segredos não documentados
- **O que acontece:** não existe `.env.example`. Os segredos `CORE_POLL_CRON_SECRET`, `MARKITDOWN_SERVICE_URL/SECRET`, `GOOGLE_CLIENT_ID/SECRET`, `GOOGLE_WORKSPACE_REFRESH_TOKEN`, `CORE_EMAIL_FROM`, `COMPANY_EMAIL_FROM`, `PUBLIC_APP_URL`, `SITE_URL` e `ENVIRONMENT` não aparecem em nenhum documento. A lista por função está em [03-tecnica.md](03-tecnica.md#segredos-e-variáveis-de-ambiente).

---

## 4. Dívida técnica

### DT-01 🟠 Os tipos do CORE estão desligados na prática
- **Onde:** `src/integrations/supabase/core-client.ts:2` importa `CoreDatabase`, que não existe (`core-types.ts` exporta `Database`). Mais 14 hooks fazem o mesmo import.
- **Impacto:** **477 dos 1.013 erros** do `npm run typecheck` são do CORE, e o `tsc` fica inútil ali. Foi isso que escondeu o BUG-02.
- **Correção:** `import type { Database as CoreDatabase } from './core-types'`. É uma mudança de uma linha que deve eliminar a maior parte dos erros e revelar os reais.

### DT-02 🟡 Cópias manuais entre frontend e edge functions
- **Onde:**
  - `src/lib/core-matriz.ts` ↔ `_shared/core-matriz.ts`;
  - schemas de extração;
  - prompts dos consultores (`src/data/core/consultores/*`, sem uso);
  - `SUBCRITERIOS_BY_PILAR` em pelo menos 5 lugares;
  - `COOLDOWN_MINUTES`, `CHECKLIST_IDS`;
  - critérios de fase em `fase_complete` (SQL), `fase-quests.ts` e `doc-validation.ts`.
- **Risco:** uma cópia muda e a outra não. O BUG-04 nasceu exatamente assim.

### DT-03 🟡 Renovação do login inconsistente nas chamadas às funções
- **Onde:** só `useCoreAgenda` e `useCSAvailability` usam `invokeEdgeFunction`, que renova o token. As outras ~30 chamadas usam `supabase.functions.invoke` direto e podem dar 401 em abas que ficaram em segundo plano (BRL-101).

### DT-04 🟡 Pouca cobertura de testes nas fases finais
- **O que falta:** não há testes para as páginas das Fases 5, 6 e 7 (exceto Consolidação), Perfil, Inbox, Notificações, `CoreLayout`/`CoreSidebar` (permissões por papel), `useCoreRole`, `useCycles`, `useLeaderContacts` e `useCoreMeetings`. Também não há testes SQL do CORE.

### DT-05 ⚪ Código morto
- **Módulos nunca importados:**
  - `CoreDocumentosIATab.tsx`, `ConsoleNavegador.tsx`, `PestelTab.tsx`, `BlueprintFluxo.tsx`, `BlueprintPdf.tsx`, `PestelCompletoPdf.tsx`;
  - `useCoreChatRecipient.ts`, `lib/core-score-pilar-schema.ts`, `src/data/core/consultores/*`.
- **Funções publicadas sem uso:** `generate-core-blueprint`, `generate-core-pestel-completo`, `core-analyze-document`.
- **Rotas sem link:** `/meu-pilar`; e o menu CORE do Hub, que nunca é montado.

### DT-06 ⚪ Tipos gerados e documentação desatualizados
- `types.ts` ainda tem `consultant_blocked_times` (tabela removida) e não tem as RPCs `core_*`.
- `shared-types.ts` não tem `academia`.
- `docs/architecture/database.md` diz que o schema `core` está vazio.

### DT-07 ⚪ Arquivos grandes demais
- `ImersaoPage.tsx` (2.661 linhas), `DocumentosFriosPage.tsx` (1.943), `ArquiteturaPage.tsx` (1.757), `PriorizacaoPage.tsx` (1.520), `KanbanPage.tsx` (1.454), `ConvidarLiderDefinitivoPage.tsx` (1.392), `CoreAgenda.tsx` (1.225).

### DT-08 ⚪ Dois conceitos de "pool de CS" e três fluxos de criação de líder
- **Pool:** `core.pick_next_cs()` escolhe o CS por papel, ignorando `core.cs_pool`, enquanto a disponibilidade usa `cs_pool`.
- **Criação de líder:** existem três fluxos, com comportamentos diferentes: `invite-core-leader`, `core-promote-leader-contact` e `core-promote-leader-to-platform`.

### DT-09 ⚪ Histórico de migrations com referências quebradas e dados fixos
- **Referências quebradas:** migrations citadas nos comentários não existem no repositório (`20260626160000`, `20260626170000`), o que sugere histórico de produção divergente.
- **Dados fixos:** migrations de dados trazem e-mails de funcionários e IDs de clientes.
