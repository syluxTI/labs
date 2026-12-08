# Google Forms (chamados de TI) → Linear

Integração que transforma cada resposta do formulário de chamados de TI em um **card no
time TI do Linear**, para a equipe acompanhar e atender os chamados pelo Linear.

- **Como funciona:** um Google Apps Script vinculado à planilha de respostas dispara a cada
  envio do formulário (gatilho *Ao enviar formulário*) e cria o issue chamando a API GraphQL
  do Linear. O link do card é gravado de volta numa coluna `Linear` da planilha.
- **Fonte:** [`Code.gs`](./Code.gs) (este é o código versionado; o que roda de fato é a cópia
  colada no editor Apps Script da planilha).

## Recursos

| Item | Valor |
| --- | --- |
| Form | `https://docs.google.com/forms/d/1GRirUbCQdFz1CMhisdqyc89nxiQdn09y6Q1C2AtWkLc/edit` |
| Planilha | `https://docs.google.com/spreadsheets/d/1YCc1AQGeYxOWIDDMVmxPuvVR1XEan5FdP18xC4hOJY4/edit` |
| Conta operadora (Google) | `ti@brleducacao.com.br` (dona do form + planilha) |
| Time Linear | **TI** — `53a9d2de-62ff-4009-9fd1-9428bee6d2a4` |
| Label dos chamados | **Chamado** — `2b839f4e-130f-4258-9ec7-3a3c2680a320` |

## Pré-requisitos (✅ já feitos)

- [x] Propriedade do Form + planilha transferida para `ti@brleducacao.com.br`.
- [x] `ti@brleducacao.com.br` convidado e ativo no workspace do Linear.
- [x] Label **Chamado** criada no time TI.

## Setup do script (logado como `ti@brleducacao.com.br`)

1. **Gerar a API key do Linear:** Linear → Settings → Security & access →
   **Personal API keys** → *Create key*. Copie a chave.
2. **Abrir o editor:** na planilha → menu **Extensões → Apps Script**.
3. **Colar o código:** substitua o conteúdo de `Code.gs` pelo desta pasta. Salve.
4. **Configurar as Script Properties:** ⚙️ *Project Settings* → *Script Properties* →
   *Add script property*:

   | Property | Valor |
   | --- | --- |
   | `LINEAR_API_KEY` | _(a chave do passo 1)_ — **obrigatório** |
   | `LINEAR_TEAM_ID` | `53a9d2de-62ff-4009-9fd1-9428bee6d2a4` |
   | `DEFAULT_LABEL_ID` | `2b839f4e-130f-4258-9ec7-3a3c2680a320` |
   | `NOTIFY_EMAIL` | `ti@brleducacao.com.br` |

   > Apenas `LINEAR_API_KEY` é obrigatória; as outras têm default no código, mas defini-las
   > deixa tudo explícito.

5. **Criar o gatilho:** no editor, ícone de relógio (**Triggers**) → *Add trigger*:
   - Função: `onFormSubmitToLinear`
   - Origem do evento: **From spreadsheet**
   - Tipo de evento: **On form submit**

   Ao salvar, o Google pede autorização — aceite os escopos (planilha, envio de requisições
   externas e e-mail). É normal aparecer o aviso "app não verificado"; como você é o dono,
   siga em *Avançado → Acessar (não seguro)*.

## Teste

1. **Validar credenciais:** no editor, selecione a função `runSelfTest` e clique em *Run*.
   Deve criar um card **"Chamado TI — teste de integração (runSelfTest)"** no time TI
   (pode arquivar/excluir depois).
2. **Fluxo real:** envie uma resposta de teste pelo formulário e confirme:
   - novo card no time TI com todos os campos na descrição;
   - a coluna `Linear` da planilha preenchida com `IDENT — url` do card.
3. **Aviso de falha (opcional):** troque temporariamente a `LINEAR_API_KEY` por um valor
   inválido e envie uma resposta → deve chegar um e-mail de aviso em `NOTIFY_EMAIL`.
   Restaure a chave correta em seguida.

## Comportamento

- **Título:** `Chamado TI — <assunto/problema>` (cai para o solicitante, e depois para a
  data, se o formulário não tiver esses campos). A heurística está em `buildTitle_` e é fácil
  de ajustar quando quiser mapear um campo específico.
- **Descrição:** todos os campos preenchidos, na ordem das colunas, como
  `**Pergunta:** resposta`. Carimbo de data/hora e a coluna `Linear` são ignorados.
- **Label:** aplica `DEFAULT_LABEL_ID` se definida; caso contrário, card sem label.
- **Erros:** registrados em *Executions* (Apps Script) e enviados por e-mail para
  `NOTIFY_EMAIL`, para nenhum chamado se perder silenciosamente.

## Manutenção

Editou o `Code.gs` aqui no repo? Recopie o conteúdo para o editor Apps Script da planilha
(não há deploy automático — o repo guarda só a fonte de referência). O sentido inverso vale
também: se alguém ajustar o script no editor, espelhe a mudança aqui.
