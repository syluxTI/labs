/**
 * pagar.me FALSA para desenvolvimento e testes E2E do checkout — sem chaves
 * reais, sem tocar a pagar.me de verdade.
 *
 * Reproduz os 3 endpoints que o checkout usa:
 *   POST /core/v5/tokens?appId=pk_…  → tokeniza cartão (chamado pelo BROWSER)
 *   POST /core/v5/orders             → cria pedido (edge function, Basic auth)
 *   GET  /core/v5/orders/:id         → re-consulta que o webhook faz p/ liberar
 *
 * E endpoints de CONTROLE, para dirigir os testes/manual:
 *   GET  /__status?v=paid|pending|failed  → o que a re-consulta vai reportar
 *   GET  /__requests                      → tudo que a fake recebeu (auditoria)
 *   POST /__reset                         → limpa pedidos e requests
 *
 * Uso (dev / browser E2E):
 *   node scripts/pagarme-fake-gateway.mjs            # porta 8788
 *   PORT=9999 node scripts/pagarme-fake-gateway.mjs
 *
 * Para o front tokenizar contra ela: VITE_PAGARME_PUBLIC_KEY=pk_test_fake +
 * VITE_PAGARME_API_URL=http://127.0.0.1:8788/core/v5 no .env.local.
 * Para as edge functions: PAGARME_SECRET_KEY=sk_test_fake +
 * PAGARME_API_URL=http://<gateway-do-docker>:8788/core/v5 no functions/.env.local.
 *
 * O binding é 0.0.0.0 para o container do edge-runtime alcançar via o IP de
 * gateway da rede docker.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 8788);

/** Status que a re-consulta (GET /orders/:id) vai reportar. Alavanca do teste. */
let remoteStatus = process.env.STATUS ?? "paid";
const orders = new Map();
const requests = [];

const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const url = new URL(req.url, "http://x");
    const send = (code, obj) => {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      });
      res.end(JSON.stringify(obj));
    };

    if (req.method === "OPTIONS") return send(200, {});
    requests.push({ method: req.method, path: url.pathname, at: Date.now() });

    // ── Controle ──────────────────────────────────────────────────────────
    if (url.pathname === "/__status") {
      if (url.searchParams.get("v")) remoteStatus = url.searchParams.get("v");
      return send(200, { status: remoteStatus });
    }
    if (url.pathname === "/__requests") return send(200, { requests });
    if (req.method === "POST" && url.pathname === "/__reset") {
      orders.clear();
      requests.length = 0;
      remoteStatus = "paid";
      return send(200, { ok: true });
    }

    // ── Tokenização (browser, chave pública na query) ─────────────────────
    if (req.method === "POST" && url.pathname === "/core/v5/tokens") {
      if (!url.searchParams.get("appId")?.startsWith("pk_")) {
        return send(401, { message: "missing public key" });
      }
      const parsed = JSON.parse(body || "{}");
      const number = String(parsed.card?.number ?? "");
      return send(200, {
        id: `token_FAKE${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
        type: "card",
        card: { last_four_digits: number.slice(-4) || "4485", brand: "Visa" },
      });
    }

    // ── Pedidos (edge function, Basic auth) ───────────────────────────────
    if (!(req.headers.authorization ?? "").startsWith("Basic ")) {
      return send(401, { message: "unauthorized" });
    }

    if (req.method === "POST" && url.pathname === "/core/v5/orders") {
      const p = JSON.parse(body || "{}");
      const payment = p.payments?.[0] ?? {};
      const method = payment.payment_method ?? "pix";
      const id = `or_FAKE${Math.random().toString(36).slice(2, 12).toUpperCase()}`;

      const tx =
        method === "pix"
          ? {
              qr_code: `00020101021226840014br.gov.bcb.pix-${id}`,
              qr_code_url: `http://localhost:${PORT}/qrcode/${id}`,
              expires_at: new Date(Date.now() + 3600_000).toISOString(),
              status: "waiting_payment",
            }
          : method === "boleto"
            ? {
                url: `http://localhost:${PORT}/boleto/${id}`,
                line: "34191.79001 01043.510047 91020.150008 1 96010000039700",
                due_at: new Date(Date.now() + 3 * 86400_000).toISOString(),
                status: "generated",
              }
            : {
                installments: payment.credit_card?.installments ?? 1,
                card: { brand: "Visa", last_four_digits: "4485" },
                status: "captured",
              };

      const order = {
        id,
        status: "pending",
        amount: p.items?.[0]?.amount ?? 0,
        metadata: p.metadata ?? {},
        charges: [
          {
            id: `ch_FAKE${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
            status: "pending",
            payment_method: method,
            last_transaction: tx,
          },
        ],
      };
      orders.set(id, order);
      return send(200, order);
    }

    const m = url.pathname.match(/^\/core\/v5\/orders\/(.+)$/);
    if (req.method === "GET" && m) {
      const order = orders.get(m[1]);
      if (!order) return send(404, { message: "not found" });
      // A re-consulta reporta o status corrente controlado por /__status.
      return send(200, { ...order, status: remoteStatus });
    }

    send(404, { message: "not found" });
  });
});

server.listen(PORT, "0.0.0.0", () =>
  console.log(`fake pagar.me on :${PORT} (status=${remoteStatus})`),
);
