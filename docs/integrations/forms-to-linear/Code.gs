/**
 * Google Forms (chamados de TI) → Linear
 * ---------------------------------------
 * Apps Script ligado à planilha de respostas do formulário de chamados de TI.
 * A cada envio do formulário, cria um card no time TI do Linear com todos os
 * campos da resposta e grava o link do card de volta na planilha.
 *
 * Setup completo no README.md desta pasta. Resumo:
 *   1. Cole este arquivo em Extensões → Apps Script da planilha (conta ti@).
 *   2. Project Settings → Script Properties:
 *        LINEAR_API_KEY    (obrigatório) — Personal API key do Linear (conta ti@)
 *        LINEAR_TEAM_ID    (opcional)    — default abaixo (time TI)
 *        DEFAULT_LABEL_ID  (opcional)    — label "Chamado" do time TI
 *        NOTIFY_EMAIL      (opcional)    — e-mail de aviso em caso de falha
 *   3. Triggers → Add trigger → função onFormSubmitToLinear,
 *        evento "From spreadsheet → On form submit".
 *   4. Rode runSelfTest() uma vez para validar a API key.
 */

// Defaults — sobrescrevíveis via Script Properties.
var DEFAULT_TEAM_ID = '53a9d2de-62ff-4009-9fd1-9428bee6d2a4'; // time TI
var DEFAULT_NOTIFY_EMAIL = 'ti@brleducacao.com.br';
var LINEAR_ENDPOINT = 'https://api.linear.app/graphql';
var LINEAR_COLUMN = 'Linear'; // coluna onde o link do card é gravado
// Cabeçalhos ignorados ao montar a descrição (metadados, não são respostas).
var IGNORE_HEADERS_RE = /^(carimbo de data\/hora|timestamp|linear)$/i;

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  var apiKey = props.getProperty('LINEAR_API_KEY');
  if (!apiKey) throw new Error('Script Property "LINEAR_API_KEY" não definida.');
  return {
    apiKey: apiKey,
    teamId: props.getProperty('LINEAR_TEAM_ID') || DEFAULT_TEAM_ID,
    labelId: props.getProperty('DEFAULT_LABEL_ID') || '',
    notifyEmail: props.getProperty('NOTIFY_EMAIL') || DEFAULT_NOTIFY_EMAIL,
  };
}

/**
 * Gatilho "Ao enviar formulário" (instalável, vinculado à planilha).
 * `e.values` = valores na ordem das colunas; `e.range` = linha recém-inserida.
 */
function onFormSubmitToLinear(e) {
  var cfg = getConfig_();
  try {
    if (!e || !e.range) {
      throw new Error('Evento sem range — execute pelo gatilho "Ao enviar formulário".');
    }
    var sheet = e.range.getSheet();
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    var values = e.values || [];

    // Monta a lista de campos preenchidos, preservando a ordem das colunas.
    var fields = [];
    for (var i = 0; i < headers.length; i++) {
      var h = (headers[i] || '').trim();
      var v = values[i] != null ? String(values[i]).trim() : '';
      if (!h || IGNORE_HEADERS_RE.test(h) || !v) continue;
      fields.push({ header: h, value: v });
    }

    var input = {
      teamId: cfg.teamId,
      title: buildTitle_(fields, e),
      description: buildDescription_(fields),
    };
    if (cfg.labelId) input.labelIds = [cfg.labelId];

    var issue = createLinearIssue_(cfg.apiKey, input);
    writeBack_(sheet, e.range.getRow(), headers, issue);
    console.log('Card criado: ' + issue.identifier + ' (' + issue.url + ')');
    return issue;
  } catch (err) {
    console.error('Falha ao criar card no Linear: ' + ((err && err.stack) || err));
    notifyFailure_(cfg.notifyEmail, err, e);
    throw err; // re-lança para o erro aparecer no histórico de execuções do gatilho
  }
}

/** Título field-agnostic: usa um campo de assunto/problema, senão o solicitante, senão a data. */
function buildTitle_(fields, e) {
  var subject = pick_(fields, /assunto|problema|descri|t[íi]tulo|chamado|solicita|d[úu]vida/i);
  var requester = pick_(fields, /nome|solicitante|\bname\b|e-?mail/i);
  var title = 'Chamado TI';
  if (subject) title += ' — ' + truncate_(subject, 80);
  else if (requester) title += ' — ' + truncate_(requester, 60);
  else title += ' — ' + ((e && e.values && e.values[0]) || new Date().toLocaleString('pt-BR'));
  return title;
}

function pick_(fields, re) {
  for (var i = 0; i < fields.length; i++) {
    if (re.test(fields[i].header)) return fields[i].value;
  }
  return '';
}

/** Descrição em markdown: uma linha "**Pergunta:** resposta" por campo. */
function buildDescription_(fields) {
  return fields
    .map(function (f) { return '**' + f.header + ':** ' + f.value; })
    .join('\n\n');
}

/** Cria o issue via GraphQL. Lança erro com detalhe em qualquer falha. */
function createLinearIssue_(apiKey, input) {
  var query =
    'mutation IssueCreate($input: IssueCreateInput!) {' +
    '  issueCreate(input: $input) { success issue { id identifier url } }' +
    '}';
  var resp = UrlFetchApp.fetch(LINEAR_ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: apiKey }, // chave pessoal vai direto, sem "Bearer"
    payload: JSON.stringify({ query: query, variables: { input: input } }),
    muteHttpExceptions: true,
  });
  var code = resp.getResponseCode();
  var body = resp.getContentText();
  if (code < 200 || code >= 300) throw new Error('Linear HTTP ' + code + ': ' + body);
  var json = JSON.parse(body);
  if (json.errors) throw new Error('Linear GraphQL: ' + JSON.stringify(json.errors));
  var result = json.data && json.data.issueCreate;
  if (!result || !result.success) throw new Error('issueCreate success=false: ' + body);
  return result.issue;
}

/** Grava "IDENT — url" na coluna "Linear" (cria o cabeçalho na primeira vez). */
function writeBack_(sheet, row, headers, issue) {
  var col = 0;
  for (var i = 0; i < headers.length; i++) {
    if ((headers[i] || '').trim().toLowerCase() === LINEAR_COLUMN.toLowerCase()) {
      col = i + 1;
      break;
    }
  }
  if (col === 0) {
    col = sheet.getLastColumn() + 1;
    sheet.getRange(1, col).setValue(LINEAR_COLUMN);
  }
  sheet.getRange(row, col).setValue(issue.identifier + ' — ' + issue.url);
}

/** Rede de segurança: avisa por e-mail se um chamado não virar card. */
function notifyFailure_(email, err, e) {
  if (!email) return;
  try {
    var body =
      'Um chamado do formulário NÃO virou card no Linear.\n\n' +
      'Erro: ' + ((err && err.message) || err) + '\n\n' +
      'Respostas recebidas:\n' + JSON.stringify((e && e.namedValues) || {}, null, 2);
    MailApp.sendEmail(email, '[Chamados TI] Falha ao criar card no Linear', body);
  } catch (mailErr) {
    console.error('Falha também ao enviar e-mail de aviso: ' + mailErr);
  }
}

function truncate_(s, n) {
  s = String(s).replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/**
 * Teste manual — valida a API key criando um card real no time TI.
 * Não depende do layout da planilha. Rode uma vez após configurar as Properties;
 * depois pode arquivar/excluir o card de teste no Linear.
 */
function runSelfTest() {
  var cfg = getConfig_();
  var input = {
    teamId: cfg.teamId,
    title: 'Chamado TI — teste de integração (runSelfTest)',
    description:
      'Card de teste criado por **runSelfTest** para validar a integração ' +
      'Google Forms → Linear.\n\nPode arquivar/excluir.',
  };
  if (cfg.labelId) input.labelIds = [cfg.labelId];
  var issue = createLinearIssue_(cfg.apiKey, input);
  Logger.log('Self-test OK: ' + issue.identifier + ' (' + issue.url + ')');
  return issue;
}
