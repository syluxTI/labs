# Setores, interesses, avisos de nova empresa e de produto, e WhatsApp do Match

Cada empresa do BRL Match informa:

- **o próprio setor** (Tecnologia, Saúde, Alimentação e bebidas…);
- **os setores com que quer fazer negócio** (até 10);
- **os produtos que procura** (opcional): categorias de produto (até 10, a mesma lista do cadastro de produto) e palavras-chave livres (até 15).

Quando uma empresa **publica o perfil pela primeira vez**, as empresas que marcaram o setor dela como interesse recebem um aviso:

- **WhatsApp**, com três botões:
  - **Match**: dá o match sem abrir o app;
  - **Recomendar**: responde com o link para indicar a empresa nova para alguém;
  - **Ignorar**: encerra o aviso;
- **push** no app (`/m`);
- a empresa nova aparece **no topo do Descobrir**, com a etiqueta "Do seu interesse". Fica lá por 30 dias ou até a empresa responder com Match ou Ignorar.

Quando uma empresa publicada **cadastra um produto** que casa com a categoria ou com uma palavra-chave que outra marcou, a interessada recebe o mesmo aviso (WhatsApp com os três botões, push e topo do Descobrir), com o produto e o motivo ("Você marcou a palavra-chave *páprica*"). Regras:

- **No máximo um aviso por par de empresas a cada 24 h.** Quem cadastra o catálogo inteiro de uma vez gera um aviso só, e quem acabou de receber o aviso de nova empresa não recebe o de produto em seguida.
- **Palavra-chave** casa com o nome e a descrição do produto, sem acento e por palavra inteira: "páprica" casa com "PAPRICA PICANTE"; "pap" não.
- Avisa no cadastro do produto e quando um produto pausado volta a ficar ativo. Produtos cadastrados antes de a empresa publicar o perfil são anunciados no primeiro publish.
- **Match** e **Ignorar** pelo WhatsApp valem para todos os avisos em aberto daquele par (empresa e produtos).

Todo WhatsApp do Match sai pela instância uazapi escolhida pelo admin em **Match › Configurações › WhatsApp** (veja abaixo). Isso vale para:

- o aviso de nova empresa;
- match recebido;
- match mútuo;
- indicação cadastrada.

## Onde a empresa informa os setores

| Quem | Onde |
|---|---|
| Empresa nova | Cadastro guiado (`/m/bem-vindo`, `/match/bem-vindo`), passo 3 de 6 "Com quem vocês querem fazer negócio?" |
| Empresa que já tinha perfil | Um aviso aparece no próximo acesso (app e web). "Agora não" adia por 3 dias naquele aparelho. |
| Qualquer empresa | Perfil › Editar perfil › **Setor e interesses** (setores e, logo abaixo, "Que produtos vocês procuram?") |
| Empresa que já tinha setores | O mesmo aviso aparece uma vez com a novidade dos produtos. "Agora não" encerra a novidade naquele aparelho. |

A lista de setores é o catálogo `match.industries`. A migration semeia 27 setores. A equipe cria e remove setores pelo editor de perfil do admin.

## O que cada botão faz

| Botão | No Match | Resposta no WhatsApp |
|---|---|---|
| **Match** | Cria o match, igual ao "Dar Match" do app: a empresa nova recebe e-mail, WhatsApp e push. Se for recíproco, vira match mútuo. | "Pronto! Avisamos a {empresa}…" (ou "É Match! 🎉" se for mútuo) |
| **Recomendar** | Nada ainda: a pessoa indica pelo app. | Link `/m/perfil/indicacoes?indicar=<empresa>`, que abre "Nova indicação" com a empresa já escolhida. A empresa nova vê a indicação em **Indicações recebidas**. |
| **Ignorar** | Encerra o aviso. A empresa nova sai do topo do Descobrir, mas continua no Descobrir normal. | "Tudo bem! A {empresa} não vai mais aparecer em destaque…" |

- **Botões que não aparecem:** no WhatsApp Web e em alguns aparelhos os botões não aparecem. Digitar **Match**, **Recomendar** ou **Ignorar** vale para o aviso em aberto mais recente daquele número.
- **Quem pode responder:** o número que responde precisa ser o WhatsApp do perfil avisado. A comparação usa os 8 últimos dígitos, porque alguns aparelhos mandam o número sem o nono dígito.
- **Em nome de quem:** o Match pelo WhatsApp sai em nome de quem editou o perfil por último (se ainda tiver acesso ao Match). Se não, sai em nome de outro usuário da empresa com acesso.

## Match › Configurações › WhatsApp (admin)

Disponível para o admin da plataforma e para admin ou super admin da equipe do Match.

1. **Instância:** escolha uma instância uazapi já cadastrada ou **Cadastrar outra instância** (nome, URL do servidor uazapi e token da instância).
   - Antes de salvar, a conexão é testada.
   - A tela mostra se o número está conectado.
   - "Nenhuma" desliga o WhatsApp do Match: os avisos ficam com `skipped_not_configured`, e push e e-mail continuam.
2. **Respostas dos botões:** **Ativar webhook** cadastra na instância o webhook do Match (`match-whatsapp-webhook`, evento `messages`), por onde voltam os cliques. Os outros webhooks da mesma instância (Disparos, n8n…) continuam como estão.
3. **Mensagem de teste:** manda uma mensagem curta para um número.
4. **Mensagens que saem por WhatsApp:** lista cada mensagem e se está ligada. Os textos, e o liga/desliga de cada uma, ficam em **Notificações**.

Recomendação: um número só para o BRL Match. Se a instância for compartilhada (ex.: "Comercial - Automação"), todas as mensagens que chegam nela passam pelo webhook do Match. Ele só age nos botões e nas três palavras acima, e ignora o resto.

O token das instâncias fica em `public.whatsapp_instances` e só é lido pelas edge functions; ele nunca vai para o navegador.

## Como funciona por dentro

```
match.profile_products (ativo, perfil publicado)
  └─ trigger match.kick_new_product_alerts ── net.http_post { product_id } ──▶ match-interest-alerts
        └─ match.claim_product_interest_alerts: quem casa (categoria / palavra-chave),
           com acesso ao Match e sem aviso do par nas últimas 24 h → new_company_alerts (kind = produto)
           → push + uazapi, template "new_product_interest", mesmos botões

match.profiles (publicado + com setor, ainda não anunciado)
  └─ trigger match.kick_new_company_alerts ── net.http_post ──▶ edge function match-interest-alerts
        ├─ match.new_company_alert_runs: marca a empresa como anunciada (uma vez só)
        ├─ match.new_company_alerts: um aviso por empresa interessada
        ├─ push (tipo "matches")
        └─ uazapi POST /send/menu pela instância do Match:
             template "new_company_interest" + botões brlmatch:<m|r|i>:<id do aviso>
                └─ clique ──▶ webhook da instância ──▶ edge function match-whatsapp-webhook
                       (valida o token da instância no evento; Match usa _shared/match-send.ts)
```

| Peça | Onde |
|---|---|
| Instância do Match | `match.whatsapp_settings.instance_id` → `public.whatsapp_instances` (`_shared/match-whatsapp.ts`, `loadMatchWhatsAppInstance`) |
| Tela de configuração | edge function `match-whatsapp-settings` |
| Cliques repetidos | `match.whatsapp_processed` guarda o id de cada mensagem já tratada |

- **Quem já estava publicado** quando a migration rodou entra como já anunciado. O deploy não dispara avisos de empresas antigas.
- **Despublicar e publicar de novo** não avisa de novo.
- **O texto do WhatsApp** é o template **Nova empresa do interesse** (ou **Produto do interesse**), em Admin › Notificações. Desligar o template desliga o WhatsApp desse aviso; o push e o Descobrir continuam.
- **Interesses de produto:** `match.profile_interest_product_categories` e `match.profile_interest_keywords`. A comparação usa `match.normalizar_termo` (minúsculas, sem acento).

Para auditar:

- avisos de nova empresa e de produto: `match.new_company_alerts` (`kind` = `empresa` | `produto`; no de produto, `product_id`, `matched_by`, `matched_term`; e `push_status`, `whatsapp_status`, `matched_at`, `ignored_at`) e `match.new_company_alert_runs` (`recipients`);
- match recebido ou mútuo: `match.interests.notify_whatsapp_status`;
- indicações: `match.company_recommendations`.

## Para colocar no ar

| O quê | Onde |
|---|---|
| Migrations `20261023150000_match_setores_interesses_avisos.sql`, `20261026120000_match_whatsapp_config.sql` e `20261028140000_match_interesse_produtos.sql` | merge no `main`. Confirme no check-run "Supabase Preview" (ver CLAUDE.md). |
| Segredo do trigger | vault `match_alerts_secret` = edge secret `MATCH_ALERTS_SECRET` (mesmo valor) |
| Edge functions | `match-interest-alerts` (também o aviso de produto), `match-whatsapp-webhook`, `match-whatsapp-settings`, `match-notify` e `register-company` (as duas últimas passam a usar a instância do Match) |
| Configuração | um admin escolhe a instância em Match › Configurações › WhatsApp e clica **Ativar webhook** |

Até o admin escolher a instância, nenhum WhatsApp do Match sai. Antes desta mudança, o Match usava "qualquer" instância (`whatsapp_instances.limit(1)`): caía na "Comercial - Auditorio", que respondia 503, e os avisos de match falharam de julho a outubro de 2026.

Sem `match_alerts_secret` no vault, o trigger só registra um WARNING: publicar o perfil nunca falha, mas ninguém é avisado.

## Testar localmente

1. **Edge functions:** em `supabase/functions/.env`, defina `MATCH_ALERTS_SECRET` e `PUBLIC_APP_URL`. Depois, reinicie o stack inteiro e rode `npm run mirror -- protect --dev`.
2. **Vault do banco local:** crie `match_alerts_secret` (mesmo valor de `MATCH_ALERTS_SECRET`) e `match_alerts_function_url` = `http://supabase_kong_blrufsaciiefiujeeifn:8000/functions/v1/match-interest-alerts`. O trigger, por padrão, chama a URL de produção.
3. **uazapi falsa:** use um container na rede `supabase_network_blrufsaciiefiujeeifn` (ex.: `fake-uazapi:8099`) e cadastre-o como instância na tela. O `protect --dev` bloqueia o host de toda instância com ponto no nome. Por isso, **nunca escolha no dev as instâncias reais** que vieram do dump de produção.
4. **Usuários de teste:** use os de `scripts/seed-match-pwa-teste.sql`. Para o WhatsApp, dê ao perfil de teste um número fictício.
