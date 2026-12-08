# Trocar a conta organizadora das reuniões (Google Workspace)

## Por que os convites, documentos e transcrições caem numa caixa específica

Nenhum e-mail de destino está escrito no código. Todas as edge functions que criam
reunião (`create-calendar-event`, `core-create-meeting`, `academia-create-meeting`,
`create-monitoria-event`, `core-reschedule-meeting`, `core-transfer-meeting`,
`transfer-agendas`, `consultoria-gestores`) chamam
`getWorkspaceAccessToken()` de `supabase/functions/_shared/google-workspace.ts`, que
troca o secret `GOOGLE_WORKSPACE_REFRESH_TOKEN` por um access token, e então criam o
evento em `calendars/primary` dessa conta.

Consequência: a conta dona desse refresh token é a **organizadora** de toda reunião e
a **dona** do espaço do Meet (criado com transcrição automática ligada em
`createMeetSpaceWithTranscription`). É para a caixa dela que o Google manda o convite,
o link, o aviso de gravação e o "sua transcrição está pronta", e é no Drive dela que o
documento de transcrição e o arquivo de gravação são salvos.

Para que isso passe a ser `consultoria@brleducacao.com.br`, basta gerar um refresh
token novo com essa conta e substituir o secret. Não há mudança de código envolvida.

## Escopos que o token precisa

A união do que as functions usam com esse token:

| Escopo | Usado por |
| --- | --- |
| `https://www.googleapis.com/auth/calendar` | criar, ler, editar e apagar eventos em `calendars/primary` |
| `https://www.googleapis.com/auth/meetings.space.created` | criar o espaço do Meet e ler `conferenceRecords`, `transcripts`, `transcriptEntries`, `recordings` |
| `https://www.googleapis.com/auth/drive` | exportar o documento de transcrição, ler `webViewLink` da gravação e abrir a permissão de leitura dela (`POST /files/{id}/permissions`) |

O escopo `drive.readonly` não serve: `core-fetch-meeting-artifacts` escreve permissão
no arquivo da gravação para o time poder rever.

## Pré-requisitos da conta nova

- `consultoria@brleducacao.com.br` tem que ser conta do Workspace `brleducacao.com.br`
  (o OAuth client é interno ao domínio e o fluxo manda `hd=brleducacao.com.br`).
- A licença dela precisa permitir gravação e transcrição do Meet (Business Standard
  ou superior). Sem isso o espaço é criado, mas nenhuma transcrição é gerada e todo
  diagnóstico do CORE que depende dela para.

## Procedimento

### 1. Liberar o redirect local no OAuth client

No Google Cloud Console, no mesmo OAuth client de onde vêm `GOOGLE_CLIENT_ID` e
`GOOGLE_CLIENT_SECRET`, adicione em **Authorized redirect URIs**:

```
http://localhost:53682/oauth2callback
```

Isso é só para a geração do token. Pode ser removido depois.

### 2. Gerar o refresh token da conta nova

```bash
GOOGLE_CLIENT_ID=<client id> GOOGLE_CLIENT_SECRET=<client secret> \
  node scripts/gerar-token-workspace.mjs consultoria@brleducacao.com.br
```

O script imprime a URL de autorização. Abra num navegador logado como
`consultoria@brleducacao.com.br`, aceite os três escopos, e ele devolve no terminal:

- a conta que de fato autorizou (lida de `calendars/primary`, serve de conferência);
- os escopos concedidos;
- o `GOOGLE_WORKSPACE_REFRESH_TOKEN`.

Se o Google não devolver `refresh_token`, é porque a conta já tinha autorizado o app.
Remova o acesso em `myaccount.google.com/permissions` com essa conta e rode de novo.

### 3. Substituir o secret em produção

```bash
./node_modules/supabase/bin/supabase.exe secrets set \
  GOOGLE_WORKSPACE_REFRESH_TOKEN=<token novo> --project-ref blrufsaciiefiujeeifn
```

Guarde o token antigo antes de sobrescrever: é o único caminho de volta para as
reuniões já criadas pela conta anterior.

### 4. Conferir

```bash
curl -s -X POST \
  https://blrufsaciiefiujeeifn.supabase.co/functions/v1/core-debug-fetch-transcript \
  -H "Authorization: Bearer <service role key>" \
  -H "Content-Type: application/json" \
  -d '{"mode":"whoami"}'
```

`organizer_account` deve voltar `consultoria@brleducacao.com.br` e `scopes` deve
listar `calendar`, `meetings.space.created` e `drive`. Depois disso, crie uma reunião
de teste e confirme que o convite saiu da conta nova.

## O que quebra ao trocar o token

As functions acessam evento por `calendars/primary/events/{id}`, e o espaço do Meet
só é legível por quem o criou. Então, para tudo que a conta antiga criou:

| Operação | Efeito após a troca |
| --- | --- |
| Reagendar, transferir ou cancelar reunião antiga | `404` no Calendar |
| Puxar transcrição e gravação de reunião antiga | sem acesso ao `conferenceRecord` |
| Ata e extração que dependem da transcrição | não geram |

Reuniões **futuras já agendadas** entram nessa lista: o evento e o espaço do Meet
delas já pertencem à conta antiga. Precisam ser canceladas e recriadas pela
plataforma depois da troca, ou ficarão sem transcrição.

Se em algum momento o volume de reuniões presas na conta antiga for grande o bastante
para isso doer, o caminho é um segundo secret (`GOOGLE_WORKSPACE_REFRESH_TOKEN_LEGACY`)
escolhido em `getWorkspaceAccessToken()` quando a reunião for anterior à troca. Hoje
não vale o custo.
