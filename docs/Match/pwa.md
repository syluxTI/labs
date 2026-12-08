# BRL Match PWA (`/m`)

> **Público:** equipe de produto e desenvolvedores. **Revisado em:** 2026-10-22.

O BRL Match tem um app instalável no celular em **`/m`** (ex.: `https://brllabs.com.br/m`). A experiência é a de um "Tinder de negócios": a empresa vê um cartão por vez, arrasta para a direita para dar Match e para a esquerda para pular (e o **Voltar** desfaz o pulo), e conversa como no WhatsApp.

**O Match web (`/match`) usa as mesmas telas do app**, com a mesma cara e as mesmas funções. No computador, tem um menu lateral, o Descobrir em grade (cartões com Ver perfil / Dar Match), as conversas lado a lado na página de Conversas, como no WhatsApp Web, e o chat em mini janelas em qualquer página, como no LinkedIn e no Facebook. **Pular (e o Voltar) é só do app.** Detalhes em [Match web](#match-web-match).

## O que o cliente encontra

| Aba | O que faz |
|---|---|
| **Descobrir** | Cartões das empresas, um por vez. Arrastar para a direita = Dar Match; para a esquerda = Pular (a empresa some por 30 dias); **Voltar** traz de volta a última empresa pulada (até 20 na sessão; não desfaz Match, que já avisou a outra empresa); tocar = perfil completo. No topo, empresas em destaque em formato de "stories". Botão de busca. |
| **Matches** | Recebidos (com resposta em um toque), Mútuos (com botão Conversar e registro do negócio) e Enviados (com opção de cancelar). |
| **Conversas** | Lista no estilo WhatsApp. Os novos matches sem conversa aparecem no topo. O chat aceita texto, áudio e foto, com confirmação de leitura. |
| **Perfil** | Perfil no estilo Instagram: números, produtos, edição em passos curtos, indicações, notificações, instalar o app e trocar de empresa. |

Mais três peças:
- **"Deu Match!"** em tela cheia quando o match vira mútuo.
- **Primeiro acesso guiado**: 3 telas de apresentação, depois logo → apresentação → contato → primeiro produto → publicar.
- **Notificações push** de novo match, match mútuo e nova mensagem. No iPhone, só com o app instalado (iOS 16.4+).

## Quem entra

- O login é o mesmo do BRL Labs (e-mail e senha).
- Só entram empresas com o **Match liberado** (`shared.company_entitlements`, produto `match`, ativo ou em teste), além da equipe BRL.
- Se a empresa ativa não tem o Match e outra empresa do usuário tem, o app troca para ela sozinho.
- **A regra também vale no banco:** a migration `20261019120000` adiciona uma policy RESTRICTIVE em todas as tabelas do schema `match` (exceto `branding`) e nos buckets `match-dm`/`match-vanguard`. Isso vale para o Match web também. Antes, só a tela conferia.

## Como funciona por dentro

- **Entrada própria:** `m.html` → `src/match-app/main.tsx`. Só carrega o código do Match (~414 KB compactado, contra ~1,8 MB do app principal). Tem manifesto (`public/m/manifest.webmanifest`) e service worker (`public/m/sw.js`) restritos a `/m/`, por isso instala **só o Match**.
- **O arquivo não pode se chamar `match.html`:** Vite e Netlify servem `/match` com `match.html` quando ele existe, e o PWA tomaria o lugar do Match web.
- **Rotas:** `public/_redirects` manda `/m` e `/m/*` para `m.html`. No `vite dev`/`preview`, o plugin `matchPwaRoutes` do `vite.config.ts` faz o mesmo.
- **Cache:** o service worker guarda só a "casca" do app e os arquivos versionados. Dados de clientes nunca ficam em cache.
- **Dados novos:** `match.swipes` (pulos), `match.push_subscriptions` e `match.notification_prefs` (push), e a função `match.mark_received_interests_read`, que conserta o contador de não lidos que nunca zerava.
- **Edge functions:**
  - `match-notify` (v9): usa a empresa selecionada na tela, exige acesso ao Match, não aceita match em perfil não publicado (exceto resposta) e manda push.
  - `match-dm-notify` (nova): manda o push de nova mensagem.
  - Helper compartilhado: `_shared/match-push.ts`.
- **Esqueci a senha:** reaproveita o link `/reset-password` do site, que já é aceito pelo Auth. Ao terminar, volta para `/m/entrar` (`src/lib/match-pwa-return.ts`).

## Match web (`/match`)

O site usa as telas do app (`src/match-app/screens`), então uma mudança numa tela vale para os dois.

| Endereço | O que é |
|---|---|
| `/match` | **Descobrir** (página inicial). Banner patrocinado (Configurações › Home cliente), destaques em "stories" e os cartões do app em grade, com Ver perfil e Dar Match. Sem Pular: aparecem todas as empresas a quem você ainda não deu match, inclusive as puladas no app. No celular, a grade fica em uma coluna. |
| `/match/buscar?q=` | Busca de empresas. `/match/empresas?q=` (endereço antigo) redireciona para cá. |
| `/match/empresa/:id` | Página da empresa: Dar Match, Conversar, Cancelar match, contatos, produtos. |
| `/match/matches` | Recebidos / Mútuos / Enviados, com o registro do negócio. |
| `/match/mensagens[/:id]` | Conversas. No computador, a lista e o chat lado a lado. Enter envia, Shift+Enter quebra a linha. A foto aparece em prévia antes de sair. Os links antigos `?t=` e `?with=` continuam funcionando. |
| `/match/indicacoes` | Convite por link e indicações recebidas e enviadas. |
| `/match/perfil[/editar…]` | Perfil e edição em passos curtos. "Match no celular" (`/match/perfil/app`) explica como instalar o app. |
| `/match/bem-vindo` | Primeiro acesso guiado. Cliente sem perfil vem para cá. |
| `/match/admin/*` | Admin do Match (grupo "Administração" do menu, só para admin). |
| *(qualquer página, no computador)* | **Mini janelas de chat**: botão flutuante com as não lidas → lista → cada conversa numa janela presa ao rodapé (minimizar, tela cheia, fechar), até 3 lado a lado conforme a largura. "Conversar", "Mandar mensagem" e os novos matches abrem a janela sem sair da página. As janelas continuam abertas ao trocar de página e ao recarregar. Não aparece no celular, na página de Conversas, no cadastro guiado nem com as seções sociais travadas. |

**Por dentro:**
- **Endereços:** as telas pedem os endereços em `useMatchNav()` (`src/match-app/lib/nav.tsx`). O app usa `PWA_NAV` e o site usa `WEB_NAV`.
- **Abrir conversa:** usa `useGoToThread()`. No site (computador), `openThread` abre a mini janela (`src/components/match/chat-dock/`). Sem ele, navega para a conversa.
- **Altura:** a altura de cada tela vem de variáveis CSS. No app, a referência é a tela inteira. No site, o layout mede a área de conteúdo.
- **O que fica só no admin:**
  - o editor completo de perfil, com setor, tags e programa, que só a equipe edita;
  - os painéis de gráficos.
- **O que saiu da antiga página inicial:**
  - os números foram para o Perfil;
  - os pendentes foram para Matches e Indicações;
  - o banner foi para o Descobrir;
  - o gráfico de atividade e o simulador de match do admin saíram.

## Para colocar no ar

1. **Segredos de push nas edge functions de produção.** O par VAPID gerado está em `supabase/functions/.env`, que fica fora do git:
   ```bash
   npx supabase secrets set --project-ref blrufsaciiefiujeeifn \
     MATCH_VAPID_PUBLIC_KEY=... MATCH_VAPID_PRIVATE_KEY=... MATCH_VAPID_SUBJECT=https://brllabs.com.br
   ```
   A chave pública também está em `src/match-app/config.ts`, e as duas precisam ser do mesmo par. Sem os segredos, o app funciona normalmente, mas sem push.
2. **Merge no `main`.** A integração aplica a migration e publica as edge functions `match-notify` e `match-dm-notify`. A Netlify publica `m.html`, `public/m/` e as regras novas.
3. **Conferir em produção:** abrir `/m` no celular, instalar, entrar com uma conta de empresa com Match, ativar as notificações.

## Testar localmente

- **Usuários de teste:** `scripts/seed-match-pwa-teste.sql` cria quatro usuários, todos com senha `Teste1234!`:

  | Usuário | Situação |
  |---|---|
  | A e B | com Match e perfil |
  | C | com Match, sem perfil (primeiro acesso guiado) |
  | D | sem Match (tela de bloqueio) |

  Os contatos são fictícios (`@example.invalid`).
- **Front apontando para o banco local, sem mexer no `npm run dev` normal:**
  ```bash
  VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=<anon local> npx vite --port 8082
  # http://localhost:8082/m
  ```
- **Cuidado: o banco de dev tem dados de produção.** Rode `npm run mirror -- protect --dev` depois de reiniciar o stack. Isso bloqueia a produção e os serviços de mensageria (uazapi, Resend…) dentro dos containers, para um teste local nunca mandar WhatsApp ou e-mail a clientes reais.
- **Ícones:** `python3 scripts/match-pwa-icons.py` gera de novo a partir da marca oficial.
