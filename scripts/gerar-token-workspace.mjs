import http from "node:http";

const PORT = Number(process.env.OAUTH_PORT ?? 53682);
const REDIRECT_URI = `http://localhost:${PORT}/oauth2callback`;
const SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/meetings.space.created",
  "https://www.googleapis.com/auth/drive",
];

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const conta = process.argv[2] ?? "consultoria@brleducacao.com.br";

if (!clientId || !clientSecret) {
  console.error("Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no ambiente antes de rodar.");
  process.exit(1);
}

const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: REDIRECT_URI,
  response_type: "code",
  scope: SCOPES.join(" "),
  access_type: "offline",
  prompt: "consent",
  hd: "brleducacao.com.br",
  login_hint: conta,
}).toString();

async function trocarCode(code) {
  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT_URI,
    }),
  });
  const body = await resp.json();
  if (!resp.ok) {
    throw new Error(`Troca do code falhou: ${resp.status} ${JSON.stringify(body)}`);
  }
  return body;
}

async function identificarConta(accessToken) {
  const resp = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) return null;
  const cal = await resp.json();
  return cal.id ?? null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname !== "/oauth2callback") {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("not found");
    return;
  }

  const erro = url.searchParams.get("error");
  const code = url.searchParams.get("code");

  if (erro || !code) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Falha na autorizacao: ${erro ?? "code ausente"}`);
    console.error(`Falha na autorizacao: ${erro ?? "code ausente"}`);
    process.exitCode = 1;
    server.close();
    return;
  }

  try {
    const token = await trocarCode(code);
    const email = await identificarConta(token.access_token);

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Autorizado. Volte ao terminal.");

    console.log("");
    console.log(`Conta autorizada: ${email ?? "(nao identificada)"}`);
    console.log(`Escopos concedidos: ${token.scope}`);
    console.log("");

    if (!token.refresh_token) {
      console.error(
        "O Google nao devolveu refresh_token. Remova o acesso do app em myaccount.google.com/permissions com essa conta e rode de novo.",
      );
      process.exitCode = 1;
      return;
    }

    console.log("GOOGLE_WORKSPACE_REFRESH_TOKEN:");
    console.log(token.refresh_token);
  } catch (e) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(String(e));
    console.error(String(e));
    process.exitCode = 1;
  } finally {
    server.close();
  }
});

server.listen(PORT, () => {
  console.log(`Redirect URI que precisa estar cadastrado no OAuth client: ${REDIRECT_URI}`);
  console.log("");
  console.log(`Abra esta URL no navegador logado como ${conta}:`);
  console.log("");
  console.log(authUrl.toString());
  console.log("");
});
