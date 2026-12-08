-- =========================================================================
-- Respostas do formulário da LP viajam junto com a compra
--
-- As landing pages fazem perguntas antes de mandar a pessoa pro checkout
-- (faturamento, nº de funcionários, maior desafio…). Essa informação morria
-- na LP: o que chegava aqui era só nome, e-mail e telefone, porque é só isso
-- que o checkout sabia ler da URL.
--
-- Agora a LP acrescenta as respostas ao link (mesma convenção do
-- `?name=&email=&tel=` que já existia) e o checkout manda tudo que não
-- reconhece para esta coluna. Nenhuma integração nova do lado da LP.
--
-- JSONB e não colunas: cada LP pergunta uma coisa diferente, e as perguntas
-- mudam a cada campanha. Uma coluna por pergunta viraria uma migration por
-- campanha.
--
-- O QUE ESTA COLUNA NÃO É: fonte de verdade. Vem de `pagarme-create-order`,
-- que é público e sem autenticação — qualquer um posta o que quiser ali. É
-- declaração do comprador. Preço, produto liberado e prazo continuam sendo
-- decididos a partir da oferta, no servidor. Os limites de tamanho (chaves,
-- valores, total) estão em `_shared/lp-answers.ts`, testados no vitest.
-- =========================================================================

ALTER TABLE shared.payment_orders
  ADD COLUMN IF NOT EXISTS lp_answers JSONB;

COMMENT ON COLUMN shared.payment_orders.lp_answers IS
  'Respostas do formulário da LP, como vieram na URL do checkout. Entrada pública e NÃO VERIFICADA — declaração do comprador, nunca base para conceder acesso ou calcular preço. Saneada em _shared/lp-answers.ts (máx. 40 chaves, 500 chars por valor, 8 KB no total).';

-- Staff lê junto do resto do pedido, na aba Clientes. Segue de fora do GRANT
-- tudo que é credencial (status_token) — este é dado de cadastro, não de acesso.
GRANT SELECT (lp_answers) ON shared.payment_orders TO authenticated;

-- Sem índice: hoje a coluna é lida junto do pedido, para exibir. Se algum dia
-- aparecer filtro por resposta ("quem respondeu faturamento > 1M"), um GIN em
-- jsonb_path_ops resolve — mas índice que ninguém consulta só custa escrita.
