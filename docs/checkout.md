# Checkout — como funciona

Venda direta na BRL Labs: a landing page manda o comprador para `/checkout/<slug>`, ele paga, e a conta e o acesso nascem sozinhos. Substituiu o botão manual em que um admin clicava "confirmar que o pagamento foi recebido" depois de alguém avisar que o dinheiro tinha caído.

Este documento é a fonte da verdade sobre o comportamento. Quando o código e este texto discordarem, o código está certo e o texto está velho — corrija-o.

---

## 1. O catálogo

Uma linha de `shared.checkout_offers` é uma **oferta vendável**. O `slug` é o que vai na URL que a LP linka, e o `amount_cents` é a única fonte do preço.

Cada oferta libera **uma de duas coisas**, nunca as duas e nunca nenhuma:

| coluna | quando |
|---|---|
| `bundle_id` | vende um **programa** (Vanguard, IRON) |
| `product` + `plan_id` | vende um **produto avulso** (um ingresso de evento, por exemplo) |

A constraint `checkout_offers_grant_target_check` garante o XOR no banco. Oferta que não sabe o que libera é cobrança sem entrega, e o Postgres recusa antes que vire venda.

### Programas

`shared.product_bundles` + `shared.product_bundle_items` respondem "o que este programa libera":

| programa | libera |
|---|---|
| `vanguard` | `vanguard:standard`, `match:standard` |
| `iron` | `core:standard`, `match:standard`, `maestro:pro` |

O id é textual (`iron`, `vanguard`) e não UUID de propósito: é exatamente o `produto` que o `clicksign-extract-contract` deduz do PDF do contrato. Isso deixa **os dois caminhos de venda lerem a mesma tabela** — a assinatura de contrato (`onboarding-form-submit`) e a compra no checkout (`pagarme-webhook`). Antes o mapa vivia cravado em código dentro de uma delas; duas cópias divergem em silêncio no dia em que um programa muda.

**Quem edita:** ninguém, pela tela. O staff só lê. Mudar o que o IRON libera muda o acesso de todo mundo que comprar dali em diante — passa por migration, que fica no histórico e no code review.

---

## 2. O contrato com a landing page

A LP monta o link do checkout e pode mandar tudo o que já sabe:

```
/checkout/iron
  ?name=Rodrigo+Nunes
  &email=rodrigo@beta.com
  &tel=11987654321
  &faturamento=500k-1m
  &funcionarios=25
  &maior_desafio=processos
  &utm_source=meta&utm_campaign=iron-agosto
```

| parâmetro | destino |
|---|---|
| `name`, `email`, `tel` | preenchem o formulário (o comprador ainda pode corrigir) |
| **todo o resto** | vira `payment_orders.lp_answers` (JSONB) |

Nenhuma integração nova é necessária do lado da LP — só o link muda. Chave repetida (`?areas=vendas&areas=marketing`) vira lista.

As respostas são gravadas na **abertura** do pedido, não no pagamento. É de propósito: carrinho abandonado com formulário respondido é lead, e jogá-lo fora seria desperdício.

### Limites

`pagarme-create-order` é público e sem autenticação, então `lp_answers` é a fronteira entre a internet e uma coluna JSONB. Os tetos vivem em `supabase/functions/_shared/lp-answers.ts`:

| limite | valor |
|---|---|
| chaves | 40 |
| tamanho da chave | 64 caracteres |
| tamanho do valor | 500 caracteres (trunca, não descarta) |
| itens numa múltipla escolha | 20 |
| JSON total | 8 KB, contados em **bytes** |

Campos que o checkout já trata (`name`, `cpf`, `cupom`…) são descartados mesmo se vierem no meio das respostas: seriam uma segunda cópia, possivelmente divergente, do que o comprador confirmou na tela de pagamento. Nada aproveitável grava `NULL`, não `{}`.

**`lp_answers` é declaração do comprador, não fato verificado.** Não influencia preço, produto liberado ou prazo.

---

## 3. O fluxo da compra

```
LP → /checkout/<slug>
      │
      ├─ checkout-offer      vitrine: textos, preço, meios, tabela de parcelas
      ├─ checkout-quote      recotação a cada mudança (quantidade, cupom, parcelas)
      │
      └─ pagarme-create-order
           1. valida comprador (CPF/CNPJ, e-mail, token do cartão)
           2. RECALCULA o preço no servidor
           3. rate limit por e-mail e por IP
           4. INSERT em payment_orders (status pending) + lp_answers
           5. POST /orders na pagar.me
           6. UPDATE com pagarme_order_id, QR/boleto/cartão
           → devolve QR ou linha digitável + status_token

comprador paga
      │
      └─ pagarme-webhook  (a pagar.me notifica)
           1. dedup pela PK de pagarme_webhook_deliveries
           2. confere a credencial (Basic auth)
           3. acha o pedido
           4. RE-CONSULTA GET /orders/{id} na pagar.me   ← o portão
           5. decideFulfillment
           6. bootstrapAccount: cria ou reaproveita a conta
           7. entitlement + papel por produto (+ coorte do Maestro pago)
           8. marca o pedido como paid
           9. consome o cupom
          10. envia o e-mail de acesso e registra o desfecho
```

A página fica em polling via `pagarme-order-status`, usando o `status_token`, e vira sozinha quando o pagamento confirma.

---

## 4. As invariantes de segurança

Estas não são detalhes de implementação. São o motivo de o sistema não ser explorável, e mexer nelas exige entender o que se perde.

### O preço vem do servidor

O navegador manda **o que** quer comprar (oferta, quantidade, cupom, parcelas). **Quanto custa** é decidido em `_shared/checkout-quote.ts`, lendo a oferta do banco. Valor no corpo do request é ignorado — senão o comprador se dá desconto.

### A re-consulta é o único portão

O corpo do webhook **não** é fonte da verdade. Ao receber a notificação, o handler re-consulta `GET /orders/{id}` na pagar.me, autenticado com a nossa chave secreta, e só libera se **aquela** consulta disser que está pago.

Consequência: um webhook forjado não libera nada. A checagem de Basic auth é defesa em profundidade, não o portão.

Quando a re-consulta **falha** (indisponibilidade), o pedido não é liberado **e não é marcado como falho** — pode muito bem estar pago, só não deu para confirmar agora. Marcar `failed` ali apagaria uma compra legítima.

E "uma cobrança falhou" não é "o pedido morreu": `charge.payment_failed` sobre um pedido que a pagar.me ainda dá como `pending` deixa a linha em `pending`, porque no Pix o cliente ainda pode pagar.

### O id do pedido muda de lugar por evento

Confirmado nos payloads reais:

| evento | `data.id` | `data.order.id` |
|---|---|---|
| `order.created`, `order.paid` | `or_…` | ausente |
| `charge.*` | `ch_…` | `or_…` |
| `order_item.created` | `oi_…` | `or_…` |

Por isso `data.order.id` vem primeiro. Um `data.id ?? data.order.id` nunca alcança o segundo termo (data.id nunca é nulo) e faz todo `charge.*` procurar o pedido por um id que não é dele.

### A rede do metadata

`pagarme-create-order` grava a linha **antes** de chamar a pagar.me e só preenche `pagarme_order_id` depois da resposta. Existe uma janela em que a linha existe e o id não.

No Pix é inofensivo. No **cartão** não: a aprovação é imediata e o `order.paid` pode cair aí dentro — e responder 200 faz a pagar.me parar de reenviar. Cliente cobrado, sem acesso, sem retentativa.

Por isso a criação manda `metadata.payment_order_id`, e o webhook usa esse id como segunda chave quando o primeiro não acha nada (validado como UUID antes de ir para a query, e com backfill do `pagarme_order_id` para as entregas seguintes casarem direto). Metadata apontando para o pedido de outra pessoa não libera: quem autoriza continua sendo a re-consulta.

### Idempotência, em duas camadas

1. A PK de `pagarme_webhook_deliveries` é o hook id — a pagar.me reenvia entregas, e INSERT com conflito significa "já processei".
2. `decideFulfillment` recusa quando o pedido local já está `paid`.

### O acesso viaja só por e-mail

O magic link **não** volta pela tela de status e **não** é guardado no pedido. Se voltasse, pagar a oferta mais barata usando o e-mail de outra pessoa viraria invasão da conta dela. As colunas `magic_link_token`/`magic_link_sent_at` existiram e foram removidas por isso (migration `20260818154000`).

### Quem lê o quê

`payment_orders` é **service-role only** por padrão. O staff ganhou `SELECT` **por coluna** — `status_token` fica de fora, porque lê-lo permitiria entrar na conta de um cliente pagante. Anônimo não lê nada: o comprador não tem sessão, e a página pública fala com edge functions, nunca com o client anon.

---

## 5. O que uma compra concede

Três escritas, e as três importam:

| tabela | o que é |
|---|---|
| `shared.company_entitlements` | **o gate real** — a empresa tem o produto |
| `shared.user_roles_v2` | o papel do usuário *dentro* do produto (`client`) |
| `maestro.paid_subscriptions` | marcador de coorte, só no Maestro pago |

Papel sem entitlement não abre nada. Entitlement sem papel deixa o comprador entrar sem função no produto que acabou de pagar — era o que faltava no checkout antes.

O Maestro pago só marca a coorte para planos pagos (`maestro:event` fica de fora) e é pulado se o usuário já está em `maestro.event_enrollments`: as duas coortes são exclusivas por trigger, e insistir derrubaria a liberação inteira.

**Cliente recorrente funciona.** `bootstrapAccount` com `on_existing: "reuse"` reaproveita a conta; o entitlement é concedido em todas as empresas do usuário; papel existente nunca é rebaixado.

### Prazo de acesso

**Não existe hoje.** Todo acesso comprado é sem prazo (`expires_at` nulo).

A coluna `access_days` e o `computeExpiresAt` continuam no código — são a base de quando a expiração for implementada —, mas o campo saiu da tela de edição e o formulário grava `null` sempre. Enquanto a regra comercial não existir, um campo editável seria a única forma de reintroduzir prazo por acidente (migration `20260826120000`).

---

## 6. O e-mail de acesso — o que ele é e o que não é

**Ele não libera acesso.** Quando sai, o produto já está na conta há alguns milissegundos. A ordem é: re-consulta autoriza → conta e empresa → entitlement e papel → pedido marcado como pago → **e só então** o e-mail.

O que ele carrega é um **atalho de login**: um magic link que loga sem senha, de uso único. É best-effort — se a Resend estiver fora, o log registra e o acesso concedido **não é desfeito**.

### Mas para um comprador NOVO ele é a única porta prática

Aqui está a parte que não é óbvia. Quando a conta não existe, `bootstrapAccount` a cria com **uma senha aleatória que ninguém conhece** (`crypto.randomUUID()` duas vezes, gerada em memória e descartada). O e-mail já nasce confirmado, mas senha utilizável não existe.

Então o comprador novo tem exatamente duas portas:

| porta | canal |
|---|---|
| magic link do e-mail de compra | Resend (API) |
| "Esqueci minha senha" → define uma senha | Resend (**SMTP**) |

As duas passam pela Resend. Não são canais independentes.

| situação | e-mail não chegou |
|---|---|
| **já era cliente** | irrelevante — tem senha, entra pelo login |
| **conta nova** | bloqueio: acesso concedido no banco e nenhuma porta aberta |

### Como o time descobre

O desfecho do envio é gravado no pedido (`email_status`: `sent` \| `failed` \| `skipped`) e a aba Clientes avisa. Antes disso o resultado morria num log, a tela mostrava "acesso liberado" em verde, e o comprador ficava trancado do lado de fora sem que nada indicasse.

`NULL` não é falha — é pedido anterior à coluna, ou ainda não liberado. A tela não o trata como problema.

---

## 7. Operação: a aba Eventos

`/eventos`, staff only. Duas visões:

**Eventos** — o catálogo. Criar oferta, definir preço e meios de pagamento, escolher programa ou produto avulso, ativar/desativar, gerenciar cupons, copiar o link para a LP.

**Clientes** — quem comprou o quê, atravessando as ofertas. Contato completo, produtos abertos em chips, respostas da LP, busca, filtro por evento e exportação CSV.

### Os dois alertas

| alerta | o que significa | o que fazer |
|---|---|---|
| **pago sem acesso liberado** | `paid_at` sem `granted_at`. O dinheiro entrou e a liberação não concluiu. | Investigar o log do `pagarme-webhook`. Não é normal. |
| **liberado sem o e-mail de acesso** | `email_status` = `failed` ou `skipped`. | Reenviar ou ligar. Se for conta nova, ele não entra sozinho. |

### "Paguei e não recebi o e-mail"

**Não reprocesse o pagamento. Não conceda o acesso na mão.** Ele já tem.

- Cliente antigo → entrar em `brllabs.com.br/login` com a senha dele.
- Conta nova → `brllabs.com.br/login` → "Esqueci minha senha", com o e-mail da compra. A conta existe e já está confirmada.

---

## 8. Configuração

### Secrets (produção)

| nome | para quê |
|---|---|
| `PAGARME_SECRET_KEY` | chamar a pagar.me. `sk_test_*` = sandbox, `sk_*` = **produção** |
| `PAGARME_WEBHOOK_USER` / `_PASSWORD` | Basic auth das entregas |
| `PAGARME_API_URL` | *(opcional)* sobrescreve a base da API — é o que aponta o stack local para a pagar.me falsa |
| `CONSULTORIA_RESEND_API_KEY` | e-mail de acesso |

Sem credencial de webhook configurada a função **segue processando** e registra `sem_credencial_configurada`. Não é fatal — a re-consulta é o portão —, mas deixa o endpoint aberto a POST de qualquer origem.

A nota de cada entrega fica em `pagarme_webhook_deliveries.note`: `verified:basic`, `basic_incorreto`, `credencial_ausente_na_requisicao` ou `sem_credencial_configurada`.

### No painel da pagar.me

URL: `https://blrufsaciiefiujeeifn.supabase.co/functions/v1/pagarme-webhook`

Eventos: `order.paid` no mínimo. Vale assinar `charge.payment_failed` e `order.canceled` para que pedido morto seja marcado como falho em vez de ficar "aguardando" na tela.

### config.toml

`pagarme-create-order`, `pagarme-order-status`, `pagarme-webhook`, `checkout-offer` e `checkout-quote` precisam de `verify_jwt = false`. O comprador não tem sessão. Sem essa entrada, o gateway rejeita antes de a função responder e o navegador mostra um "erro de CORS" opaco.

---

## 9. Testar sem mover dinheiro

```bash
npm run checkout:mock      # pagar.me falsa (scripts/pagarme-mock-server.ts)
npm run checkout:e2e       # servidor: 96 verificações
npm run checkout:e2e:ui    # navegador: comprar pela tela (precisa de npm run dev)
```

O mock é apontado por `PAGARME_API_URL` em `supabase/functions/.env`, então o que roda são **as mesmas edge functions**, o mesmo banco e as mesmas migrations — só o outro lado do HTTP muda.

O que estes roteiros cobrem e o vitest não cobriria: a re-consulta como único portão (webhook forjado não libera), o GRANT por coluna sob RLS de staff, a corrida do `pagarme_order_id`, e o magic link **seguido** até o redirect.

**O que eles não cobrem:** a pagar.me real em cartão — 3DS, antifraude, captura assíncrona. Antes de abrir uma venda nova de cartão, uma transação real de R$ 1,00 fecha o ciclo.

---

## 10. Mapa dos arquivos

| arquivo | papel |
|---|---|
| `supabase/functions/checkout-offer/` | vitrine pública. Nunca devolve `product`/`plan_id`/`bundle_id` |
| `supabase/functions/checkout-quote/` | recotação |
| `supabase/functions/pagarme-create-order/` | abre o pedido e chama a pagar.me |
| `supabase/functions/pagarme-order-status/` | polling da página, por `status_token` |
| `supabase/functions/pagarme-webhook/` | **onde uma compra vira acesso** |
| `_shared/checkout-quote.ts` | preço, cupom, parcelas |
| `_shared/checkout-fulfillment.ts` | `decideFulfillment` — pura, testada no vitest |
| `_shared/product-grants.ts` | o que um programa libera, e como conceder |
| `_shared/lp-answers.ts` | sanitização das respostas da LP |
| `_shared/checkout-email.ts` | o e-mail de acesso |
| `src/pages/checkout/CheckoutPage.tsx` | a página pública |
| `src/pages/eventos/EventosPage.tsx` | aba Eventos + Clientes |
| `src/hooks/useCheckout.ts` | hooks da página pública |
| `src/hooks/useCheckoutOffers.ts` | hooks da aba Eventos |

---

## 11. Decisões que parecem estranhas, e por quê

**A vitrine não diz o que a compra libera.** `checkout-offer` omite `product`, `plan_id` e `bundle_id` de propósito. O que a compra concede é decidido no webhook, lendo a oferta de novo — nada que trafegue até o navegador ajuda a forjar uma liberação.

**Cupom é consumido só quando o dinheiro entra.** Contar no momento da tentativa deixaria um cupom limitado esgotado por gente que abriu o checkout e nunca pagou.

**`is_active` do programa não filtra a concessão.** É filtro de vitrine. Aplicá-lo na liberação faria um contrato já assinado deixar de liberar acesso porque alguém desativou o programa para novas vendas — some o acesso e não aparece erro nenhum.

**Oferta paga sem produto definido não vira `failed`.** O dinheiro entrou de verdade; o defeito é de catálogo. Marcar `failed` esconderia uma compra legítima que precisa ser resolvida na mão.

**Um plano por produto no programa.** A PK `(bundle_id, product)` é regra de negócio: `company_entitlements` é único por `(company_id, product)`, e dois planos do mesmo produto colidiriam lá — qual venceria dependeria da ordem de iteração.
