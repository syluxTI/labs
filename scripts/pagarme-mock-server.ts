/**
 * pagar.me falsa, para exercitar o checkout de ponta a ponta sem mover dinheiro.
 *
 * O checkout resolve a base da API por `PAGARME_API_URL` (veja
 * `_shared/pagarme.ts#resolveBaseUrl`), então apontar as edge functions para cá
 * troca a pagar.me de verdade por este processo — e nada mais muda no caminho:
 * as mesmas funções, o mesmo banco, o mesmo webhook.
 *
 * O que ela responde:
 *   POST /core/v5/orders        cria um pedido "pendente" com QR de mentira
 *   GET  /core/v5/orders/:id    devolve o pedido; o STATUS é controlável
 *   POST /_control/pay/:id      marca como pago (é o "cliente pagou")
 *   GET  /_control/orders       lista o que foi criado, para o teste conferir
 *
 * O controle é explícito de propósito: a re-consulta feita pelo webhook é o
 * portão que autoriza a liberação, então o teste precisa poder dizer "agora
 * está pago" e "continua pendente" separadamente — é assim que se prova que um
 * webhook forjado não libera nada.
 *
 * Uso:  npx tsx scripts/pagarme-mock-server.ts [porta]
 */
import { createServer } from "node:http";

const PORT = Number(process.argv[2] ?? 8899);

interface MockOrder {
  id: string;
  code?: string;
  status: string;
  amount?: number;
  charges: Array<Record<string, unknown>>;
  metadata?: Record<string, unknown>;
}

const orders = new Map<string, MockOrder>();
let seq = 0;
// `payment_orders.pagarme_order_id` é UNIQUE. Um contador que recomeça do 1 a
// cada execução colide com os ids da execução anterior, o UPDATE falha e o
// pedido fica sem id — sintoma confuso e culpa do harness, não do produto.
const RUN = Date.now().toString(36);

function json(res: import("node:http").ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(payload);
}

function readBody(req: import("node:http").IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const path = url.pathname;
  const method = req.method ?? "GET";

  // ── Criação do pedido ─────────────────────────────────────────────────────
  if (method === "POST" && path.endsWith("/orders")) {
    const raw = await readBody(req);
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(raw);
    } catch { /* deixa vazio: o teste inspeciona o que chegou */ }

    seq += 1;
    const id = `or_mock${RUN}${String(seq).padStart(4, "0")}`;
    const payments = (payload.payments ?? []) as Array<Record<string, unknown>>;
    const method0 = String(payments[0]?.payment_method ?? "pix");

    // A forma da charge varia por meio de pagamento — o `extractCharge` do
    // repo lê campos diferentes em cada um, então o mock precisa refletir isso.
    const lastTransaction: Record<string, unknown> =
      method0 === "pix"
        ? {
            qr_code: "00020126580014BR.GOV.BCB.PIX-MOCK",
            qr_code_url: `http://localhost:${PORT}/qr/${id}.png`,
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
          }
        : method0 === "boleto"
          ? {
              url: `http://localhost:${PORT}/boleto/${id}.html`,
              line: "34191.79001 01043.510047 91020.150008 1 99999999999999",
              due_at: new Date(Date.now() + 3 * 86400_000).toISOString(),
            }
          : {
              card: { brand: "Visa", last_four_digits: "4242" },
              installments: Number(
                (payments[0]?.credit_card as Record<string, unknown>)?.installments ?? 1,
              ),
              status: "captured",
            };

    const order: MockOrder = {
      id,
      code: String(payload.code ?? ""),
      // Cartão aprova na hora; Pix e boleto ficam aguardando pagamento.
      status: method0 === "credit_card" ? "paid" : "pending",
      amount: Number((payload.items as Array<Record<string, unknown>>)?.[0]?.amount ?? 0),
      metadata: (payload.metadata ?? {}) as Record<string, unknown>,
      charges: [
        {
          id: `ch_mock${RUN}${String(seq).padStart(4, "0")}`,
          status: method0 === "credit_card" ? "paid" : "pending",
          payment_method: method0,
          last_transaction: lastTransaction,
        },
      ],
    };
    orders.set(id, order);
    console.log(`[mock] POST /orders → ${id} (${method0}, status ${order.status})`);
    return json(res, 200, order);
  }

  // ── Re-consulta: é ela que autoriza a liberação no webhook ────────────────
  const getMatch = path.match(/\/orders\/(or_[A-Za-z0-9]+)$/);
  if (method === "GET" && getMatch) {
    const order = orders.get(getMatch[1]);
    if (!order) return json(res, 404, { message: "not found" });
    console.log(`[mock] GET /orders/${order.id} → ${order.status}`);
    return json(res, 200, order);
  }

  // ── Controle do teste ─────────────────────────────────────────────────────
  const payMatch = path.match(/\/_control\/pay\/(or_[A-Za-z0-9]+)$/);
  if (method === "POST" && payMatch) {
    const order = orders.get(payMatch[1]);
    if (!order) return json(res, 404, { message: "not found" });
    order.status = "paid";
    order.charges[0].status = "paid";
    console.log(`[mock] pedido ${order.id} marcado como PAGO`);
    return json(res, 200, order);
  }

  // O oposto de pagar: o pedido morre na pagar.me. É diferente de "uma cobrança
  // falhou" — é isso que a re-consulta precisa devolver para o pedido ser
  // marcado como falho do nosso lado.
  const failMatch = path.match(/\/_control\/fail\/(or_[A-Za-z0-9]+)$/);
  if (method === "POST" && failMatch) {
    const order = orders.get(failMatch[1]);
    if (!order) return json(res, 404, { message: "not found" });
    order.status = "canceled";
    order.charges[0].status = "failed";
    console.log(`[mock] pedido ${order.id} marcado como CANCELADO`);
    return json(res, 200, order);
  }

  if (method === "GET" && path === "/_control/orders") {
    return json(res, 200, [...orders.values()]);
  }

  console.log(`[mock] ${method} ${path} → 404`);
  return json(res, 404, { message: "mock: rota não mapeada" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[mock] pagar.me falsa ouvindo em http://0.0.0.0:${PORT}`);
});
