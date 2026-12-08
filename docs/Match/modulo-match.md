# BRL Match: como funciona

> **Público:** equipe BRL (gestão, CS, consultores) e desenvolvedores. A Parte 1 não exige conhecimento técnico; a Parte 2 explica a estrutura por dentro, em linguagem simples. **Revisado em:** 2026-10-19. **Fonte:** código da plataforma (commit `5ea1f068`) e estrutura do banco de produção. Os números citados são de 16/10/2026.

## Resumo em uma página

O **BRL Match** é a rede de negócios entre as empresas clientes da BRL. Cada empresa monta uma **vitrine** (o perfil) com logo, apresentação, produtos e contatos. As outras empresas navegam pelas vitrines e, quando se interessam, **dão Match**. Quando as duas empresas dão Match uma na outra, vira um **Match mútuo** e elas podem conversar dentro da plataforma. No fim, cada match pode ser marcado como **Negócio feito**, com o valor vendido.

O slogan do produto resume a ideia: **Conecta · Impulsiona · Fatura**.

| Em 16/10/2026 | Quantidade |
|---|---|
| Empresas com acesso ao Match | 244 |
| Perfis criados (publicados / rascunho) | 191 (126 / 65) |
| Produtos e serviços cadastrados | 231 |
| Matches enviados (mútuos) | 132 (32) |
| Visualizações de perfil registradas | 311 |

---

# Parte 1 — Explicação simples

## 1. Quem pode usar

- **Empresas com o Match liberado.** O Match vem incluído nos pacotes **Vanguard** e **Iron Business**. Também pode ser comprado avulso (Pix) ou liberado manualmente pela equipe BRL.
- **O acesso é da empresa, não da pessoa.** Todas as pessoas vinculadas à empresa na plataforma entram no Match automaticamente. Não existe tela para o cliente convidar colegas.
- **A equipe BRL** (admin, diretor, consultor e CS) sempre tem acesso.
- **No primeiro acesso**, se a empresa ainda não tem perfil, a pessoa é levada direto para a tela de criar o perfil.

Existem três tipos de membro, chamados de **Programa**: **Vanguard**, **Iron Business** e **Cliente Produto** (clientes externos que pagam só pelo Match).

## 2. A jornada do usuário

```mermaid
flowchart LR
  A[Entra no Match] --> B[Cria o perfil<br/>da empresa]
  B --> C[Publica o perfil]
  C --> D[Explora as<br/>outras empresas]
  D --> E[Dá Match numa<br/>empresa ou produto]
  E --> F{A outra empresa<br/>também deu Match?}
  F -- Não --> G[Fica aguardando retorno]
  F -- Sim --> H[Match mútuo]
  H --> I[Conversa no Match<br/>ou no WhatsApp]
  I --> J[Marca o resultado:<br/>Negócio feito / Não fechou]
```

O menu do Match tem seis áreas: **Início**, **Empresas**, **Matches**, **Mensagens**, **Indicações** e **Minha empresa**.

## 3. O que o usuário preenche no perfil

O perfil fica em **Minha empresa → Editar perfil**. Quase tudo é opcional. Para **publicar**, a empresa precisa informar pelo menos um **WhatsApp** ou um **e-mail**.

### Identidade visual

| Campo | Como funciona |
|---|---|
| **Banner** | Imagem de capa, recortada no formato 3:1 (ideal 1200×400). JPG, PNG ou WEBP, até 5 MB. |
| **Logo** | Imagem quadrada, até 5 MB. |

As imagens são comprimidas automaticamente antes de subir.

### Apresentação

| Campo | Como funciona |
|---|---|
| **Nome no BRL Match** | Até 80 caracteres. Se ficar vazio, aparece o nome da empresa. |
| **Pitch curto** | Uma frase sobre a empresa, até 200 caracteres. |

### Produtos e serviços

A empresa pode cadastrar quantos produtos quiser. Cada um tem:

| Campo | Como funciona |
|---|---|
| **Fotos** | Até 8, quadradas. A primeira é a **principal** (dá para trocar). |
| **Nome** | Até 80 caracteres. Produto sem nome é descartado ao salvar. |
| **Preço** | Em reais, sem centavos. Em branco = sem preço exibido. |
| **Categoria** (obrigatória) | Uma de 25 opções fixas, de "Consultoria" a "Outros". |
| **Status** | **Ativo** (aparece para todos), **Pausado** ou **Arquivado** (ficam escondidos). |
| **Descrição** | Até 280 caracteres. |
| **Link do produto** | Endereço que começa com `http://` ou `https://`. Vira o botão "Comprar produto". |

Cada produto tem o próprio botão **Salvar produto**.

### Contato e links

| Campo | Como funciona |
|---|---|
| **WhatsApp** | Digitado no formato brasileiro, por exemplo (61) 98385-9034. |
| **E-mail** | E-mail comercial da empresa. |
| **Site** e **Instagram** | Opcionais. Se vazios, o Match usa os que estão no cadastro da empresa. |
| **Localização no Google Maps** | A plataforma busca a empresa no Google Maps (pode levar até 2 minutos) e escolhe o melhor resultado. Para empresas de Brasília, a **Região Administrativa** (RA) é descoberta sozinha a partir do endereço. |

### Publicar

Uma chave **Publicar perfil no BRL Match** coloca o perfil na vitrine. Antes disso, ele é um **rascunho**, visto só pela própria empresa, pela equipe BRL e por empresas com quem já existe um match. Antes de salvar, o botão **Visualizar perfil** mostra como o card e o pop-up vão aparecer para os outros.

### O que a equipe BRL preenche

| Campo | Quem preenche |
|---|---|
| **Indústria** (o "segmento" usado no filtro) | Admin, CS ou consultor |
| **Categorias** (tags, até 5) | Admin, CS ou consultor |
| **Programa** (Vanguard, Iron Business, Cliente Produto) | Só admin |

### O que vem pronto

- Nome, nome fantasia, logo, site e Instagram do **cadastro da empresa** servem de reserva quando o perfil não tem esses dados.
- Cada empresa ganha um **código de indicação** próprio quando o perfil é criado.

## 4. Como os matches funcionam

- **Dar Match** é avisar a uma empresa que você tem interesse nela. Pode ser na empresa como um todo ou num produto específico.
- A empresa que recebe é avisada por **e-mail** e **WhatsApp** e vê o match em **Matches → Recebidos**. Na plataforma Vanguard, aparece também um aviso: "Uma empresa deu match com você no BRL Match!".
- Logo depois de dar Match, aparece a janela **"Deu Match!"**, com um botão para mandar uma mensagem pronta no WhatsApp da outra empresa.
- **Match mútuo:** se as duas empresas dão Match uma na outra, o sistema transforma os dois em **Match mútuo** sozinho. Aí aparece o botão **Conversar no Match**.
- **Cancelar:** só quem enviou pode cancelar. Se o match era mútuo, o lado da outra empresa volta para "aguardando retorno".
- **Resultado:** em cada match, as empresas podem marcar **Pendente**, **Negócio feito** (informando o valor em R$) ou **Não fechou**.
- **Contatos:** WhatsApp e e-mail de um perfil **publicado** aparecem para todos os membros, no card da empresa. Não é preciso ter match mútuo para vê-los.

A tela **Matches** separa tudo em três abas: **Recebidos**, **Enviados** e **Mútuos**.

## 5. Mensagens

- Só existem entre empresas com **match mútuo**.
- Aceitam **texto** (até 4.000 caracteres), **áudio** gravado no navegador (até 5 minutos) e **imagem** (até 25 MB, com legenda opcional).
- As mensagens chegam na hora, e quem enviou vê "lida" quando a outra empresa abre a conversa.

## 6. Indicações

São dois mecanismos diferentes:

1. **Link de convite.** Cada empresa tem um link próprio em **Minha empresa → Suas indicações**. Quando alguém se cadastra na plataforma por esse link, a indicação é registrada e a empresa recebe um aviso por e-mail e WhatsApp. O cartão mostra os contadores **Convidados** e **Converteram**.
2. **Indicar uma empresa para alguém de fora.** Em **Indicações → Nova indicação**, a empresa escolhe uma empresa do Match e informa para quem a está indicando (nome, contato e observação). A empresa indicada recebe a indicação e pode **aceitar** ou **recusar**.

## 7. A tela inicial

- **Indicadores:** visualizações do perfil (com a variação da semana), matches recebidos aguardando resposta e indicações pendentes.
- **Atividade:** gráfico dos últimos 7 dias de visualizações, matches e indicações.
- **Empresas destaque:** espaços pagos, agendados pela equipe BRL.
- **Listas rápidas:** matches pendentes e indicações pendentes, com atalhos para responder.
- **Espaço patrocinado:** banners agendados pela equipe BRL.

## 8. O que a equipe BRL faz

| Área | O que permite |
|---|---|
| **Painel** (`/match/admin`) | Rankings (mais deu match, mais indicou, mais vendeu), gráficos de matches, indicações e vendas, composição da base (Vanguard, Iron, Clientes Produto) e listas detalhadas. Só admin. |
| **Membros** | Liberar ou revogar o acesso de cada empresa (ao liberar, pede para confirmar que o pagamento foi recebido), editar contatos e **adicionar membros**: Vanguard e Iron a partir dos contatos cadastrados; Cliente Produto por formulário. |
| **Empresas** (perfis) | Ver publicados e rascunhos, criar perfil para empresas que ainda não têm, editar qualquer perfil. |
| **Notificações** | Editar os textos de e-mail e WhatsApp enviados em cada evento. Só admin. |
| **Configurações** | Equipe do Match (níveis super admin, admin e moderador), identidade visual (logos, cores, slogan) e conteúdo da tela inicial (banners e empresas destaque). |

A equipe BRL também pode usar o **Modo Cliente**, que mostra o Match como um cliente vê, usando uma empresa de teste.

---

# Parte 2 — Explicação técnica (de forma simples)

## 9. Visão geral da arquitetura

O Match é uma parte da plataforma BRL Labs, e não um sistema separado. Ele usa o mesmo login, o mesmo cadastro de empresas e a mesma infraestrutura (Supabase). Os dados próprios do Match ficam num "compartimento" separado do banco: o schema **`match`**.

```mermaid
flowchart TB
  subgraph Navegador["Navegador (React)"]
    UI[Telas do Match<br/>src/pages/match<br/>src/components/match]
    H[Hooks<br/>src/hooks/match]
  end
  subgraph Supabase
    AUTH[Login<br/>Auth]
    API[API do banco<br/>PostgREST]
    DB[(Postgres<br/>schema match<br/>+ shared)]
    RT[Tempo real<br/>Realtime]
    ST[Arquivos<br/>Storage]
    EF[Edge Functions<br/>match-notify<br/>register-company]
  end
  subgraph Externos["Serviços externos"]
    RS[Resend<br/>e-mail]
    WA[uazapi<br/>WhatsApp]
  end
  UI --> H
  H --> API --> DB
  H --> AUTH
  H --> ST
  H --> EF
  RT -. mensagens novas .-> H
  DB --> RT
  EF --> DB
  EF --> RS
  EF --> WA
```

- **Telas:** `src/pages/match/` e `src/components/match/`.
- **Regras de tela e acesso a dados:** os hooks em `src/hooks/match/` usam o cliente `matchClient` (`src/integrations/supabase/match-client.ts`), que fala com o schema `match` usando o mesmo login da plataforma.
- **Ações sensíveis** passam por **edge functions** (pequenos programas no servidor): `match-notify` registra o match e dispara os avisos; `register-company` registra indicações no cadastro.

### Telas e endereços

| Endereço | Tela |
|---|---|
| `/match` | Início (indicadores, atividade, destaques, pendências) |
| `/match/empresas` | Explorar empresas (busca, filtros, cards, perfil, produto) |
| `/match/matches` | Matches recebidos, enviados e mútuos |
| `/match/mensagens` | Conversas |
| `/match/indicacoes` | Indicações recebidas e enviadas |
| `/match/perfil` | Minha empresa (ver e editar o perfil, link de convite) |
| `/match/recomendacoes` | Página reservada ("em breve"), fora do menu |
| `/match/admin/...` | Painel, membros, empresas, notificações e configurações da equipe BRL |

## 10. Como o acesso é controlado

O acesso tem três camadas:

1. **Liberação do produto.** Fica em `shared.company_entitlements`: uma linha com `product = 'match'` (plano `match:standard`) e status ativo ou em teste para a empresa. Ela é criada pelos pacotes Vanguard/Iron, pelo checkout via Pix ou manualmente. Um gatilho no banco só deixa **admin, diretor ou CS** mexer nessa liberação.
2. **Tela.** O `MatchLayout` (`src/components/layout/MatchLayout.tsx`) confere, nesta ordem: se a pessoa está logada; se tem o produto Match (`useMatchAccess`); se o Match não foi desligado globalmente; se a empresa já tem perfil (senão, manda criar); e se alguma seção está travada (a trava existe, mas está desligada).
3. **Banco (RLS).** Cada tabela tem regras que o próprio banco aplica em toda consulta. Em geral: um **usuário ativo** lê e altera o que é da **própria empresa**, lê os perfis **publicados** das outras, e a **equipe BRL** vê tudo.

## 11. Estrutura de dados

O schema `match` tem **19 tabelas**. Todas se ligam ao resto da plataforma só por duas tabelas: a empresa (`shared.companies`) e o usuário (`auth.users`).

| Grupo | Tabela | Para que serve |
|---|---|---|
| **Vitrine** | `profiles` | Um perfil por empresa: nome, pitch, imagens, contatos, Google Maps, RA, programa, publicado ou rascunho, código de indicação. |
| | `profile_products` | Produtos e serviços do perfil: nome, descrição, preço, link, categoria, status. |
| | `product_images` | Fotos de cada produto (a de menor ordem é a principal). |
| | `industries` | Catálogo de indústrias (o "segmento" do filtro). |
| | `tags` e `profile_tags` | Catálogo de categorias e a ligação com os perfis (até 5 por perfil). |
| **Conexões** | `interests` | Cada "Dar Match": quem enviou, para quem, produto (opcional), status, resultado do negócio, valor e situação dos avisos. |
| | `dm_threads` | Uma conversa por par de empresas. |
| | `dm_messages` | Mensagens: texto e/ou anexo (áudio ou imagem), lida ou não. |
| **Indicações** | `referrals` | Cadastros feitos pelo link de convite. |
| | `company_recommendations` | Indicações de uma empresa do Match para alguém de fora. |
| **Métricas** | `profile_views` | Cada vez que alguém abre o perfil de outra empresa. |
| | `deals` | Vendas confirmadas (hoje não é preenchida; veja a seção 17). |
| **Administração** | `team` | Equipe do Match e seus níveis (super admin, admin, moderador). |
| | `branding` | Identidade visual (logos, cores, slogan). Uma linha só. |
| | `banners` e `featured_companies` | Conteúdo agendado da tela inicial. |
| | `notification_templates` | Textos dos avisos (3 eventos × e-mail e WhatsApp). |
| | `discounts` | Reservada para uma fase futura, sem uso. |

As tabelas principais e como se ligam:

```mermaid
erDiagram
  COMPANIES ||--o| PROFILES : "tem uma vitrine"
  PROFILES ||--o{ PROFILE_PRODUCTS : "lista"
  PROFILE_PRODUCTS ||--o{ PRODUCT_IMAGES : "tem fotos"
  PROFILES ||--o{ PROFILE_TAGS : "recebe"
  TAGS ||--o{ PROFILE_TAGS : "classifica"
  INDUSTRIES ||--o{ PROFILES : "agrupa"
  COMPANIES ||--o{ INTERESTS : "envia / recebe match"
  PROFILE_PRODUCTS ||--o{ INTERESTS : "match em produto"
  COMPANIES ||--o{ DM_THREADS : "conversa em par"
  DM_THREADS ||--o{ DM_MESSAGES : "contém"
  COMPANIES ||--o{ COMPANY_RECOMMENDATIONS : "indica / é indicada"
  PROFILES ||--o{ PROFILE_VIEWS : "é visualizado"
```

### Regras gravadas no próprio banco

- Um perfil **publicado** precisa ter WhatsApp ou e-mail.
- Uma empresa não pode dar Match nela mesma, nem dar Match duas vezes na mesma empresa.
- **Negócio feito** exige um valor.
- Uma mensagem tem até 4.000 caracteres e não pode ser vazia, a não ser que tenha anexo.
- Um perfil tem no máximo **5 categorias**.
- O link do produto precisa começar com `http://` ou `https://`.

## 12. Como um match acontece por dentro

```mermaid
sequenceDiagram
  participant U as Empresa A (navegador)
  participant F as match-notify (servidor)
  participant B as Banco (match.interests)
  participant N as Resend / uazapi
  U->>F: Dar Match na empresa B (opcional: produto)
  F->>F: Confere o login e se o produto é da empresa B
  F->>B: Grava o interesse A → B
  B->>B: Gatilho: já existe B → A? Então os dois viram "mútuo"
  F->>B: Lê o status final (mútuo ou não)
  F->>N: Envia e-mail e WhatsApp para B (texto "recebido" ou "mútuo")
  F->>B: Guarda se cada aviso saiu ou falhou
  F-->>U: Resposta (mútuo?, nome e contatos de B)
  U->>U: Mostra a janela "Deu Match!" / "Match Mútuo!"
```

- O cliente **não grava** o match direto no banco. Só a função `match-notify` pode gravar, e ela usa uma credencial de servidor.
- O "mútuo" é decidido por um **gatilho** (`detect_mutual_match`): quando um match chega, se já existir o match no sentido contrário, os dois viram `mutual`.
- Ao **cancelar**, outro gatilho (`revert_mutual_on_cancel`) devolve o lado da outra empresa para `pending`.
- O **resultado do negócio** é gravado pela função do banco `update_interest_deal`, que só aceita pedidos das duas empresas envolvidas ou da equipe BRL.
- Os **avisos** são "melhor esforço": se o e-mail ou o WhatsApp falhar, o match continua valendo e a falha fica registrada.

Situações (`status`) de um match: `pending` (aguardando), `mutual` (mútuo), `contacted` e `dismissed`. As duas últimas só podem ser definidas pela equipe BRL no painel.

## 13. Mensagens por dentro

- A conversa (`dm_threads`) guarda o par de empresas sempre na mesma ordem, para não existirem duas conversas do mesmo par.
- O banco **só deixa criar** a conversa se as duas empresas tiverem match mútuo (função `companies_are_mutually_matched`).
- As mensagens novas chegam na hora pelo **Realtime** do Supabase.
- Os anexos ficam no bucket privado `match-dm`, numa pasta por conversa. Para abrir, a plataforma gera um link temporário, válido por 1 hora.

## 14. Arquivos

| Bucket | Acesso | O que guarda | Limite |
|---|---|---|---|
| `match-vanguard` | Público (qualquer um com o link vê) | Logos, banners e fotos de produtos, numa pasta por empresa. Só a própria empresa ou a equipe BRL gravam ali. | 5 MB, imagens. A plataforma converte para WEBP antes de subir. |
| `match-dm` | Privado (links temporários) | Áudios e imagens das conversas, numa pasta por conversa. Só as duas empresas e a equipe BRL acessam. | 25 MB |

O nome `match-vanguard` vem da época em que o Match era só para clientes Vanguard. Ele foi mantido porque os endereços das imagens já estão gravados nos perfis.

## 15. Indicações por dentro

- **Código de convite:** gerado por um gatilho quando o perfil é criado, com 8 caracteres. O link é `/login?ref=CÓDIGO`, que leva ao cadastro.
- **Cadastro pelo link:** a função `register-company` encontra a empresa dona do código, grava a indicação em `referrals` já como `joined` e avisa por e-mail e WhatsApp, usando o texto do evento "Indicação cadastrada".
- **Indicação para alguém de fora:** é gravada em `company_recommendations` e tem os estados `pending`, `accepted` e `declined`.

## 16. Busca, destaques e "recomendações"

- **Não existe algoritmo de recomendação.** A página "Recomendações" é um espaço reservado, marcado como "em breve".
- A **busca** e os **filtros** rodam no navegador. A busca procura no nome, segmento, indústria, RA, endereço, pitch, produtos e categorias. Os filtros são **Indústria** e **RA**.
- A lista de empresas aparece em **ordem alfabética**.
- As **empresas destaque** são espaços pagos, agendados pela equipe BRL em `featured_companies`.

## 17. Pontos de atenção (estado em 19/10/2026)

Comportamentos do código atual que vale conhecer (ou corrigir):

| Ponto | O que acontece |
|---|---|
| Contador de matches não lidos | Não zera para clientes. A tela tenta marcar como lido, mas o banco só permite essa alteração à equipe BRL. |
| Atalhos sem efeito | "Responder", na Início, e o card de destaque abrem as telas, mas não a conversa ou o perfil certos. "Ir para Explorar", em Matches vazios, volta para a Início. |
| Abrir conversa | Só pela janela que aparece logo depois do match mútuo. A aba Mútuos e o perfil não têm botão "Conversar". |
| Match em produto pelo perfil | O botão "Match" no card de produto dentro do perfil não registra qual produto foi. Pelo detalhe do produto, registra. |
| Vendas no painel | O painel soma `match.deals`, que nada preenche. O "Negócio feito" do cliente fica em `interests`. |
| Envio do match | A função usa a empresa **mais antiga** do usuário, não a que está selecionada na tela. Também não confere se o perfil de destino está publicado nem se quem envia tem o produto Match. |
| Regras só na tela | O banco não confere se a empresa tem o produto Match (só a tela confere). Campos "só admin", como o Programa, são protegidos apenas na tela. |
| Campo "Procura" | Aparece no card da empresa, mas o editor de perfil não tem esse campo. |
| Indicações por link | "Convidados" e "Converteram" sempre mostram o mesmo número, e o crédito vai para o membro mais antigo da empresa, não para quem compartilhou o link. |
| Permissões desencontradas | As telas de banners, destaques e identidade visual pedem admin global, mas o banco pede nível admin na equipe do Match. Um admin que não está na equipe vê a tela, mas não consegue salvar. |
| Tipos do código | O arquivo `src/integrations/supabase/match-types.ts` está desatualizado: faltam tabelas e colunas novas. |

## 18. Glossário

| Termo | Significado |
|---|---|
| **Dar Match** | Sinalizar interesse numa empresa ou num produto dela. |
| **Match mútuo** | As duas empresas deram Match uma na outra. Libera a conversa. |
| **Perfil publicado / rascunho** | Publicado aparece na vitrine para todos os membros. Rascunho só é visto pela própria empresa, pela equipe BRL e por quem já tem match com ela. |
| **Programa** | Tipo de membro: Vanguard, Iron Business ou Cliente Produto. |
| **RA** | Região Administrativa do Distrito Federal, descoberta pelo endereço do Google Maps. |
| **Liberação (entitlement)** | Registro que diz que uma empresa tem acesso a um produto da BRL, como o Match. |
| **Schema** | Um compartimento do banco de dados. O Match usa o schema `match`. |
| **RLS** | Regras de segurança aplicadas pelo próprio banco em cada consulta. |
| **Edge function** | Pequeno programa que roda no servidor para ações sensíveis, como registrar um match. |
| **Bucket** | Pasta de arquivos no Storage (armazenamento) da plataforma. |
| **Gatilho (trigger)** | Regra do banco que roda sozinha quando um dado muda, como transformar dois matches em mútuo. |
