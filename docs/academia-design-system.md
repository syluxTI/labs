# Design system da Academia Empresarial do Gestor

Documento de referência do produto Academia (rotas `/academia/*`). Descreve o que
está **no código hoje**, com os arquivos de origem, para que uma tela nova nasça
parecida com as que já existem e um rebrand não exija caçar valores pelo
repositório.

Arquivos que governam o produto:

| Papel | Arquivo |
| --- | --- |
| Cor, superfícies e animações de CSS | `src/index.css` (bloco `ACADEMIA DO GESTOR Theme`, `.academia-aurora`, `.academia-vidro*`, `.academia-sol*`, keyframes das folhas) |
| Shell e escopo do tema | `src/components/layout/AcademiaLayout.tsx` |
| Navegação | `src/components/layout/AcademiaSidebar.tsx` |
| Estados de aula | `src/lib/academia/estado-aula.ts` |
| Cores fora do DOM (confete) | `src/lib/academia/marca.ts` |
| Componentes do produto | `src/components/academia/` |
| Telas do aluno | `src/pages/academia/` |
| PDFs | `src/components/academia/pdf/` |

---

## 1. Marca

Verde `#233f26`, com os cinzas `#686868` (apoio) e `#2b2b2b` (tinta escura).

Logos em `src/assets/academia/`, em doze arquivos: `horizontal` e `vertical`,
cada um nas versões `padrão`, `branca`, `branca-colorida`, `cinza` e `preta`,
mais `simbolo` e `simbolo-branca`.

A sidebar monta **duas imagens** e alterna por CSS (`dark:hidden` /
`hidden dark:block`), em vez de escolher em JS: o fundo da barra vai de 98% de
luminosidade no claro para 5% no escuro, e o verde da marca desapareceria no
segundo.

O símbolo (`academia-simbolo.png`) aparece na travessia entre telas
(`TransicaoAcademia`) e no aviso "Agora é sua vez" (`AvisoSuaVez`).

---

## 2. Cor: um ponto único

Todo o produto vive escopado em `.academia-theme`, classe que o
`AcademiaLayout` aplica **duas vezes**: no `<div>` raiz da shell e, por efeito,
no `<html>` enquanto o layout está montado. O espelho no `<html>` existe porque
os portais do Radix (Dialog, Sheet, Popover) montam em `document.body`, fora da
árvore React, e sem ele herdariam o tema de outro produto. É removido no
unmount.

**Nenhum componente da Academia tem hex fixo.** As telas usam `brl-primary`,
`primary`, `brl-band` e os neutros. Trocar os valores do bloco rebranda o
produto inteiro. Há duas exceções declaradas, as duas por renderizarem fora do
CSS: `src/lib/academia/marca.ts` (confete em `<canvas>`) e os PDFs
(`@react-pdf` renderiza fora do DOM).

### Tokens do tema

```css
.academia-theme {
  --primary: 126 29% 19%;
  --primary-foreground: 0 0% 100%;
  --ring: 126 29% 19%;
  --sidebar-primary: 126 29% 19%;
  --sidebar-ring: 126 29% 19%;
  --brl-primary: 126 29% 19%;
  --brl-primary-hover: 126 29% 14%;
  --muted-foreground: 0 0% 41%;
  --brl-band: 126 29% 19%;
  --brl-band-foreground: 0 0% 100%;
  --academia-aurora: 126 45% 18%;
  --academia-varredura: 0 0% 72%;
}
```

Os neutros (`background`, `card`, `border`, `radius`, etc.) **não** são
redeclarados: herdam de `:root` / `.dark`. Duplicá-los criaria divergência
silenciosa no dia em que o design system global mudar.

`--muted-foreground` desce de 45% para 41% porque esse valor é o `#686868`
exato do logo. É cor de marca, não do design system.

### Tema escuro

```css
.academia-theme.dark, .dark .academia-theme {
  --primary: 126 29% 42%;
  --brl-primary: 126 29% 42%;
  --brl-primary-hover: 126 29% 36%;
  --muted-foreground: 0 0% 65%;
  --brl-band: 126 29% 24%;
  --academia-aurora: 126 38% 26%;
  --academia-varredura: 0 0% 45%;
}
```

O verde da marca a 19% de luminosidade praticamente some contra um fundo quase
preto: vira um borrão em barra de progresso e em botão. O acento clareia para
42%, mesmo matiz.

Na prática esse bloco raramente é alcançado: só `CoreLayout` e `HubShell` põem
`dark` no `<html>`, e ambos removem no unmount. Ele existe para o dia em que
for.

### Por que `brl-band` e `academia-varredura` são tokens próprios

Ambos são **superfície**, não acento, e por isso não podem herdar
`--brl-primary`:

- `--brl-band` é o fundo dos cabeçalhos da jornada. Se herdasse o primary, no
  escuro subiria para 42% e texto branco pequeno em cima cairia para ~3,4:1 de
  contraste, que reprova. A faixa continua escura nos dois temas (19% no claro,
  24% no escuro).
- `--academia-varredura` é a cor do fundo animado. Herdando o primary, no escuro
  o fundo ficaria forte justamente onde deve sumir.

`--academia-varredura` e `--academia-aurora` têm nomes parecidos e a separação é
o ponto: `--academia-aurora` alimenta os seis usos dentro dos
`.academia-vidro` (degradês e sombras dos cartões, cujo contraste já está
calibrado contra aquele verde), e `--academia-varredura` pinta só o fundo.

---

## 3. Tipografia

A Academia **não declara `font-family`**. Ao contrário de `.core-theme`,
`.match-theme`, `.brl-shell` e `.talentos-theme`, que fixam Sora (ou Plus Jakarta
Sans), o produto herda a `font-sans` padrão do Tailwind, ou seja a pilha de
sistema. O `tailwind.config.ts` registra Sora apenas como utilitário opcional
(`font-sora`), e nenhum arquivo da Academia o usa.

Isto é o estado atual do código, registrado aqui como fato: se a identidade
tipográfica da plataforma precisar valer para a Academia, a mudança é uma linha
`font-family` no bloco `.academia-theme`.

### Escala em uso

Contagem real nas telas e componentes do produto:

| Classe | Usos | Papel |
| --- | --- | --- |
| `text-sm` | 233 | corpo padrão do produto |
| `text-xs` | 179 | apoio, legendas, contagens |
| `text-base` | 31 | corpo em destaque |
| `text-lg` | 21 | título de cartão |
| `text-[11px]` | 19 | etiqueta em caixa alta |
| `text-[10px]` | 17 | microetiqueta |
| `text-xl` | 13 | título de tela (`FaixaJornada`: `text-xl md:text-2xl`) |
| `text-2xl` / `text-3xl` | 6 cada | números e marcos |
| `text-4xl` / `text-5xl` | 3 / 1 | nota do diagnóstico, certificado |

Etiqueta de seção tem forma fixa:
`text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground`
(variante da sidebar: `tracking-wider`, `text-sidebar-foreground/60`).

Número que o aluno lê como medida usa `tabular-nums` sempre
(`font-variant-numeric`). Sem isso cada dígito tem largura própria e o texto
dança enquanto o valor muda.

---

## 4. Forma e espaço

`--radius` é o global `0.5rem`, herdado sem alteração. O produto usa:

| Raio | Usos | Onde |
| --- | --- | --- |
| `rounded-lg` | 110 | padrão de caixa e linha de lista |
| `rounded-xl` | 65 | cartões de vidro e faixas |
| `rounded-full` | 56 | nós do caminho, selos, chips |
| `rounded-md` | 14 | itens da sidebar, botões pequenos |

Container por tela, todos com `mx-auto` e `p-4 md:p-6`:

| Tela | Largura |
| --- | --- |
| `AcademiaInicio` | `max-w-6xl` |
| `AcademiaBoasVindas`, `AcademiaSuporte` | `max-w-4xl` |
| `AcademiaDiagnostico` | `max-w-3xl` |
| `AcademiaReunioes` | `max-w-5xl` |
| `AcademiaEntregaveis` | `max-w-7xl` |
| `AcademiaTrilha` | sem container: duas colunas sangradas |

O `<main>` da shell **não tem padding**, de propósito: a trilha precisa de uma
coluna de módulos colada na borda. O padding é responsabilidade de cada página.

---

## 5. Superfícies

### A varredura (`.academia-aurora`)

Fundo ambiente: uma área verde atravessando a tela da esquerda para a direita,
ancorada no viewport, montada no **layout** e não na página (as telas do aluno
dividem a mesma faixa, e um fundo só na trilha criaria degrau ao navegar).

Mecânica, que é o que a mantém sem salto no laço:

- `repeating-linear-gradient(100deg, …)` com período fixo em **pixels** (2000px
  ao longo do eixo) e oito paradas de `--academia-varredura` com alfas de 0,12 a
  0,42.
- `transform: translate3d` de exatamente `2000 / sen(100°) = 2030,9px`, ou seja
  um período inteiro, em qualquer tamanho de janela. `background-position` em
  porcentagem não fecha o ciclo porque o gradiente é inclinado e o eixo cresce
  com a altura da caixa.
- A camada é esticada 2100px para cada lado no JSX (`-inset-x-[2100px]`) para o
  deslocamento não descobrir a borda; o pai tem `overflow-hidden` e
  `relative isolate` (o `isolate` é o que mantém o `-z-10` atrás do conteúdo da
  coluna sem escapar para trás do `<body>`).
- As paradas **não** são simétricas: o verde forte fica num platô largo
  (340px a 960px). Com pico estreito o fundo lia como listra passando; com platô,
  lê como área atravessando a tela.
- Período maior que a maioria das janelas, de propósito: numa tela de 1440px o
  aluno vê uma área entrando e saindo, não um padrão repetindo. Duração de 40s
  mantém o ritmo de ~50px/s.
- `transform` em vez de `background-position` porque compõe na GPU em vez de
  repintar um gradiente de tela cheia por quadro.

`prefers-reduced-motion` desliga a animação e mantém a cor
(`useReducedMotion` do framer não alcança animação de CSS, daí o media query no
próprio arquivo).

### O vidro (`.academia-vidro`)

Os cartões que flutuam sobre a varredura. O dialeto pedido foi "Frutiger Aero,
só que verde": vidro molhado, brilho no topo, fio de luz na borda. Três camadas,
todas em `background-image` e nenhuma em pseudo-elemento, porque camada de fundo
pinta abaixo do conteúdo por definição, enquanto um `::before` pintaria por cima
do texto e obrigaria a mexer em `z-index` de cada filho.

1. Brilho branco no topo que **corta seco em 46%**. O corte é a assinatura:
   degradê suave até embaixo lê como cartão desbotado, o corte lê como reflexo.
2. Lavagem verde diagonal (`160deg`, `--academia-aurora` de 0,10 a 0,02), para o
   vidro pegar a cor do fundo em vez de ficar cinza.
3. `backdrop-filter: blur(14px) saturate(160%)`. O `saturate` é o que faz a
   varredura atrás parecer água colorida e não borrão cinza.

Mais `border: 1px solid hsl(0 0% 100% / 0.6)` e três sombras, incluindo
`inset 0 1px 0` de branco a 75% (o fio de luz).

O piso é legibilidade: `--card` a **78%**, e não os 55% a 60% de um vidro de
verdade, é o mínimo que mantém `muted-foreground` acima de 4,5:1 quando o pico
da varredura passa por trás do cartão. No escuro cai para 72%, o brilho branco
vira um fio (0,10 / 0,04) e a borda desce para 12%, senão 60% de branco desenha
um contorno duro.

Como o `saturate` no backdrop obriga o navegador a promover a camada, o efeito
fica nos **poucos** cartões que ficam sobre a varredura, não em toda superfície
do produto. Contagem atual nos componentes: 22 usos de `.academia-vidro`, 9 de
`.academia-vidro-verde` e 1 de `.academia-vidro-fino`, em 13 arquivos.

#### Variantes

| Classe | Opacidade do card | Para que |
| --- | --- | --- |
| `.academia-vidro` | 78% claro / 72% escuro | cartão padrão sobre a varredura |
| `.academia-vidro-verde` | 90% / 88% | cartão que se anuncia como convite (a devolutiva, no fim do diagnóstico). Mais opaca de propósito: ali o texto é miúdo, e a transparência que embeleza um painel grande apaga um parágrafo pequeno. Borda em `brl-primary/0.35` |
| `.academia-vidro-fino` | 62% / 58% | superfície cujo conteúdo carrega o próprio fundo (o chat, onde o texto vive em balões opacos). **Sem** o brilho: o corte em 46% funciona num cartão baixo, mas numa superfície alta vira faixa atravessando o meio da conversa. No lugar dele, lavagem verde chapada (duas paradas iguais) |

Não usar o vidro fino em cartão de texto corrido: lá os 78% são o piso.

#### Degradação

Dois fallbacks, ambos tornando o cartão sólido:

- `@supports not (backdrop-filter: blur(1px))`: sem o desfoque o cartão ficaria
  translúcido sobre a varredura crua, ou seja texto sobre fundo animado.
- `@media (prefers-reduced-transparency: reduce)`: quem pede menos
  transparência no sistema recebe o cartão sólido. O brilho fica, porque é cor e
  não transparência.

### O sol da aula atual (`.academia-sol`)

Brilho giratório que marca qual é a aula da vez, em `AulaThumb`. É um
`conic-gradient` animado por `@property --brl-sol-angulo` (4s linear), com halo
pulsando em 2,6s.

O gradiente é um **facho**, não uma volta de verdes parecidos: `#233f26` →
`#46914d` → `#8fd39a` → `#eafff0` no pico (80deg) e de volta ao escuro até
185deg, depois chapado. Espalhar o brilho pelos 360° dá luminância quase
constante: gira, mas ninguém vê girar.

Com `prefers-reduced-motion` a animação para e o halo fica em `opacity: 0.5`. O
destaque permanece: tirar a indicação junto com o movimento puniria o ajuste de
acessibilidade.

---

## 6. Estados

`src/lib/academia/estado-aula.ts` é a linguagem visual dos estados, num lugar
só, porque a trilha e o índice do curso são telas diferentes que precisam
concordar (um item concluído de um lado e disponível do outro é bug de
percepção).

A regra, numa linha:

```
sólido = aja agora      tinta = já foi      cinza = travado
```

Com uma marca verde, usar o verde genérico do Tailwind para "concluída" põe dois
verdes competindo e nenhum significa nada. E **concluída recua de propósito**: se
ficasse sólida como a próxima aula, o aluno perderia de vista onde continuar,
que é a única pergunta que ele faz ao abrir a trilha.

| Estado | Círculo do ícone | Linha |
| --- | --- | --- |
| `atual` | `bg-brl-primary text-white shadow-sm` | `border-brl-primary bg-brl-primary/5` |
| `disponivel` | `bg-brl-primary/10 text-brl-primary` | `border-border bg-card hover:bg-muted/50` |
| `concluida` | `bg-brl-primary/10 text-brl-primary` | `border-border bg-card hover:bg-muted/50` |
| `bloqueada` | `bg-muted text-muted-foreground` | `border-border bg-muted/30 cursor-not-allowed` |

Só a atual ganha borda colorida: é o alvo do clique.

O trecho de linha **entre** duas aulas tem estado próprio
(`feito` / `ativo` / `inerte`), e existe no máximo um `ativo` por trilha, porque
existe uma só aula `atual`. É isso que faz a animação apontar um lugar em vez de
virar enfeite.

Legenda de apoio sai de `legendaDoEstado()`, e a duração vem sempre acompanhada
de "de vídeo": `12:30` solto embaixo de um título lê como horário de aula ao
vivo.

---

## 7. Componentes do produto

Em `src/components/academia/`. O produto usa 42 imports de `ui/button` e apenas
**2** de `ui/card`: a caixa da Academia é `div` + `academia-vidro`, não
`<Card>`. Variantes de botão em uso: `outline` (74), `ghost` (53),
`secondary` (6), `link` e `destructive` (1 cada); o botão de ação principal é o
default, em `brl-primary`.

| Componente | O que é |
| --- | --- |
| `FaixaJornada` | cabeçalho verde das telas do aluno: título, resumo, ação, barra de progresso sangrada até as bordas e um `detalhe` opcional que expande. Centrado. Usa `brl-band` |
| `CartaoProximoPasso` | o cartão que responde "de onde eu continuo?". Um bloco dominante com **um** botão, no dialeto da EBAC |
| `TrilhaDeAulas` | lista de aulas com miniatura, conectores e dados (duração, anexos, provas) |
| `AulaThumb` | miniatura do vídeo, em `heroi` ou `linha`, com queda de três níveis para a capa (`thumbnail_url` → derivada do Panda → bloco neutro com play) |
| `GuiaDeProgresso` | o caminho do aluno no dialeto do Duolingo, deitado, dentro da faixa. Mostra **só** a disciplina em curso; passo de 56px por nó |
| `OndaXmb` | a onda do XMB no rodapé do cartão de disciplina. Canvas, seis fitas translúcidas compostas em `lighter` |
| `StepperDaParada` | passos das perguntas de uma parada do vídeo, em cartão de vidro |
| `SeloConquista` | disco de conquista, em dois tamanhos |
| `MarcoDaSequencia` | overlay de cada cinco dias seguidos de acesso, com confete e asterisco girando |
| `AsteriscoBRL` | o asterisco da BRL em contorno, SVG de 30 vértices, `currentColor` |
| `NumeroQueConta` | número que conta de zero até o valor, com `tabular-nums` |
| `AvisoSuaVez` | interstício "Agora é sua vez" antes da atividade, com virada em perspectiva |
| `AnimacaoDownload` | seta e partículas nas quatro fases do download (`ocioso`, `gerando`, `pronto`, `erro`) |
| `MiniPlayerDock` | berço do vídeo: em fluxo ou flutuando como janelinha arrastável e redimensionável |
| `TransicaoAcademia` | as travessias entre telas (folhas de caderno, lápis) |
| `PalcoAcademia` | contexto de quais laterais estão na tela, e o botão de foco |

Três decisões desses componentes que valem como regra geral:

- **`AsteriscoBRL` é SVG e não a imagem.** De `vanguard-asterisk.webp` dá para
  tirar halo (`drop-shadow`) ou silhueta (`mask-image`), mas não contorno. O
  caminho é a união exata de cinco barras cruzando o centro a cada 36°, com
  `meia-largura / raio = 0,151`, confirmado traçando a borda da arte por 3600
  raios. É um `path` só porque cinco retângulos com `stroke` desenhariam também
  as arestas internas e o asterisco viraria teia. `vector-effect:
  non-scaling-stroke` mantém o traço fino em qualquer tamanho.
- **`MiniPlayerDock` recebe `children` e não renderiza player nenhum.** Mover um
  `<iframe>` de lugar no DOM recarrega o documento de dentro dele e o vídeo volta
  ao segundo zero; como a ideia é responder a atividade **enquanto** assiste,
  isso mataria o recurso. O iframe fica sempre no mesmo ponto da árvore React e o
  que muda são as classes e o `style` do berço. Se o componente criasse o player,
  quem o usasse em dois lugares teria dois players.
- **`OndaXmb` é o primeiro laço contínuo de `requestAnimationFrame` do
  repositório**, então o ciclo de vida dele é o padrão a copiar: para em quatro
  situações, componente desmontado, cartão fora da tela, aba escondida e
  `prefers-reduced-motion`. Laço que continua quando ninguém está vendo não
  aparece na tela, aparece na bateria.

---

## 8. Movimento

Curva padrão: `cubic-bezier(0.16, 1, 0.3, 1)`, declarada como `SUAVE` nos
componentes (17 ocorrências). Desacelera no fim, então o movimento "chega" em
vez de parar seco.

**Transição de página** (`PageTransition`, usado pela shell com
`AnimatePresence mode="wait"`): entra com `opacity 0 → 1`, `y 12 → 0`, 0,22s
`easeOut`; sai com `y 0 → -8`, 0,12s `easeIn`. A saída é mais rápida porque em
`mode="wait"` os dois tempos se somam antes de a próxima tela aparecer.

A chave da transição é a **seção**, não o caminho inteiro
(`location.pathname.split("/")[2]`): com o caminho completo, abrir uma aula
desmontaria e remontaria a trilha, matando a transição interna em que a
miniatura cresce e vira o player.

**Travessias** (`TransicaoAcademia`), em `TEMPOS`:

| Estilo | Entrada | Cobertura | Saída | Quando |
| --- | --- | --- | --- | --- |
| `folhas` | 620ms | 320ms | 620ms | entrar numa aula |
| `lapis` | 560ms | 240ms | 420ms | abrir a atividade de dentro da aula |

Cinco folhas, cascata de 70ms entre elas. O detalhe que faz funcionar: o
`navigate` roda no instante em que a tela está **coberta**, o que põe a troca de
tela e o começo do carregamento do iframe atrás das folhas. O `PandaVideoPlayer`
monta o iframe sem `onLoad` e sem placeholder, então sem a cobertura o aluno
veria um retângulo vazio até o Panda responder.

As folhas animam por **CSS** e não pelo framer: o framer escreve `style` a cada
quadro na thread principal, que aqui está ocupada trocando de rota e montando o
player. Animação de `transform` em CSS o Chrome entrega ao compositor, outra
thread. É a diferença entre ficar fluido num PC rápido e ficar fluido em
qualquer PC. O mesmo motivo move o giro do asterisco em `MarcoDaSequencia`.

**Conquista**: o `SeloConquista` entra de `scale: 0, rotate: -180` com spring
`stiffness 150 / damping 15` e `delay 0.15`, atrás de um halo desfocado. A
gramática vem do `PillarCompletion` do Vanguard, de propósito: reusar faz
"conquista" parecer a mesma coisa em toda a plataforma. Duas diferenças, cor por
token em vez de hex, e nada infinito.

### Nada de movimento perpétuo

Regra da casa, escrita no `SeloConquista`: tela que o aluno reabre todo dia não
tem `repeat: Infinity`, porque movimento perpétuo cansa e vira ruído. O selo
entra, assenta e para.

Três exceções, cada uma justificada no próprio arquivo:

1. O brilho que percorre a parte preenchida da barra em `FaixaJornada`, pedido
   para a barra dizer que o curso está em andamento. Fica discreto, com
   `repeatDelay: 1.4` entre passagens, senão vira estroboscópio na periferia da
   visão de quem lê.
2. A varredura do fundo e o sol da aula atual, que são ambiente.
3. O asterisco de `MarcoDaSequencia`, que aparece uma vez a cada cinco dias,
   fica alguns segundos e sai.

### Movimento reduzido

Dos 22 arquivos da Academia que animam com `framer-motion`, 18 tratam
`useReducedMotion`; as exceções são `AcademiaAulaPane`, `AtividadePlayer`,
`ChatPainel` e `TrilhaDeAulas`. O padrão é **manter a informação e tirar o
movimento**, nunca esconder conteúdo:

- `NumeroQueConta` nasce no valor final.
- `SeloConquista` renderiza o disco parado.
- `PageTransition` mantém o wrapper (a cadeia de altura depende dele) e não
  anima nada.
- `AulaThumb` mantém o brilho da aula atual, parado.
- `AvisoSuaVez` encurta de 3000ms para 1500ms e abre direto.

---

## 9. Acessibilidade

O produto tem um conjunto de regras que foram **pagas com medição** e não devem
ser revertidas por gosto. Todas estão comentadas no código de origem:

| Regra | Medida que a justifica |
| --- | --- |
| Faixa e cartão de passo usam `brl-band`, nunca `brl-primary` | no escuro o primary clareia para 42% e texto branco pequeno cai para ~3,4:1 |
| Texto direto sobre a varredura usa `foreground` cheio, nunca `muted-foreground` nem opacidade | sobre o pico, `foreground/80` cai para ~4,2:1 |
| Cartões sobre a varredura usam `bg-card/85` ou mais (e o vidro, 78%) | a 70% o pico atravessava o cartão e o `muted-foreground` de dentro caía para ~4,4:1 |
| Texto de apoio sobre a onda em `text-white/90`, nunca `/75` | no pior cruzamento das fitas o rótulo caía para 3,87:1 |
| Cartão com onda cresce por baixo (`pb-16`) em vez de `py-6` | a onda compõe em `lighter`, ou seja soma as fitas onde se cruzam: o título caiu de 7,09:1 para 1,66:1 quando dividiu espaço com elas |
| Gatilho do progresso com `py-2` no celular | medido, o chip tinha 24px de altura, e é o único caminho para o progresso |
| Alças do mini player com 12px nas bordas e 20px nos cantos | com 6px e 12px exigiam pontaria, e redimensionamento que exige pontaria lê como "não dá para redimensionar" |

Mais: `role="progressbar"` com `aria-valuenow` e `aria-label` na barra da faixa,
`aria-hidden` em toda camada decorativa (varredura, halo, partículas, asterisco),
`SheetTitle` e `SheetDescription` em `sr-only` na gaveta de navegação, e
`role="status" aria-live="polite"` no aviso "Agora é sua vez".

---

## 10. Shell e navegação

```
AcademiaLayout (.academia-theme, h-screen overflow-hidden)
├── TransicaoAcademiaProvider
│   └── PalcoAcademiaProvider
│       └── Shell
│           ├── MarcoDaSequencia        (overlay, mora no layout)
│           ├── AcademiaSidebar         (w-64, fixa só em xl+)
│           ├── aba de retorno          (borda esquerda, quando a nav está recolhida)
│           ├── Sheet                   (a mesma sidebar como gaveta, abaixo de xl)
│           └── coluna de conteúdo      (relative isolate)
│               ├── .academia-aurora    (-z-10)
│               ├── header mobile       (xl:hidden)
│               └── main overflow-auto  → PageTransition → Outlet
```

Decisões de layout que importam ao desenhar uma tela nova:

- `h-screen overflow-hidden` na shell, e **não** `min-h-screen`: quem rola é o
  `<main>`. Com altura só mínima a shell crescia com o conteúdo, o `<main>` nunca
  rolava por dentro e a página inteira rolava junto, levando a sidebar e o índice
  do curso para fora da tela.
- A navegação vira gaveta abaixo de **`xl` (1280px)**, não de `md`. O índice do
  curso, do outro lado da trilha, já colapsava em `xl`: entre 768px e 1280px uma
  gaveta existia e a outra não, e num notebook a barra fixa comia 256px de uma
  tela que a trilha já divide em duas colunas.
- Recolher a navegação é escolha do aluno, só existe a partir de `xl`, e **não**
  anima largura (o índice do curso anima). A navegação é a moldura do produto
  inteiro e desaparece no meio de uma troca de página com alguma frequência: uma
  cortina de 280ms a cada navegação vira tique.
- A volta é uma aba fina na borda esquerda, centralizada na altura, com
  `academia-vidro`. No topo do conteúdo ela cairia em cima do cabeçalho de cada
  página.
- O `PalcoAcademia` existe porque as duas laterais moram em componentes
  diferentes (a navegação é do shell, o índice é da trilha) e o botão de foco,
  que fica no vídeo, mexe nas duas. A lógica fica em `lib/academia/palco.ts`, com
  teste; o contexto só liga ao React. Fora do provider o palco é a tela completa
  e os controles não fazem nada, em vez de lançar erro.
- O pop-up de marco e a garantia de matrícula moram no **layout**, não na tela de
  Início: o aluno pode entrar direto na trilha por um link, e o Início é uma das
  telas trancadas no primeiro dia.

### Sidebar

`w-64`, `h-full`, `border-r`, sobre `bg-sidebar-background`. Item de navegação:

```
flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors
ativo:   bg-sidebar-accent font-medium text-sidebar-accent-foreground
inativo: text-sidebar-foreground hover:bg-sidebar-accent/60
```

Ícones do lucide, `h-4 w-4 shrink-0`. A ordem dos itens **é a ordem da jornada**,
que o aluno lê de cima para baixo como o caminho a percorrer: Boas-vindas,
Início, Diagnóstico, Reuniões, Trilha, Entregáveis (staff), Fale com a equipe.

Item travado pela jornada não é link: é `div` com `text-muted-foreground/60`,
ícone de cadeado e `title` dizendo o que falta. E **enquanto a jornada não
chegou, não se decide nada**: durante o carregamento o item vira link comum, sem
cadeado, porque cadeado que aparece e some a cada carregamento lê como perda de
acesso, não como espera. O guarda da rota segura quem passar.

Rodapé fixo com "Trocar produto" e "Sair", fora da área que rola.

---

## 11. Carregamento

Vale a regra geral do repositório (`CLAUDE.md`): **skeleton com a forma do
conteúdo**, nunca "Carregando...", nunca spinner solto, nunca `return null`. As
composições prontas estão em `src/components/shared/Skeletons.tsx`
(`SkeletonLines`, `SkeletonRows`, `SkeletonCards`, `SkeletonChat`,
`SkeletonFields`, `SkeletonChips`, `SkeletonText`).

A Academia hoje tem 62 usos de `Skeleton` direto e 10 das composições
(`SkeletonRows`, `SkeletonCards`). Em tela nova, prefira a composição.

Spinner continua certo para progresso de **ação**: salvar, subir comprovação,
gerar o certificado, e dentro de botões.

---

## 12. PDFs

`src/components/academia/pdf/`: `CertificadoPdf`, `AtaDaReuniaoPdf`,
`EntregavelPdf`, `RelatorioDiagnosticoPdf`.

As cores estão em hex e não em token porque `@react-pdf` renderiza fora do DOM e
não enxerga variável CSS nem classe do Tailwind, o mesmo motivo do `marca.ts`:

```ts
const VERDE = "#233f26";
const CINZA = "#686868";
const ESCURO = "#2b2b2b";
```

O certificado é o único PDF em **paisagem** do repositório
(`A4_PAISAGEM = [841.89, 595.28]`), porque certificado se emoldura na horizontal
e este é para imprimir.

Expectativa honesta registrada no código: `@react-pdf` não tem gradiente, sombra
nem tipografia decorativa. São documentos sóbrios com moldura e logo. Um
certificado ornamentado pediria um PNG de fundo desenhado por alguém de design,
com o texto por cima.

---

## 13. Confete

`src/lib/academia/marca.ts`, consumido por `useVanguardConfetti`:

```ts
export const ACADEMIA_CONFETTI_COLORS = ["#233f26", "#3d6b43", "#686868", "#b8c9bb"];
```

Quatro cores e não uma: o verde escuro sozinho some contra fundo claro, e sem o
verde acinzentado o confete vira um bloco só. `MarcoDaSequencia` dispara com
`duration: 3200` e 130 partículas.

---

## 14. Como rebrandar

1. Trocar os valores do bloco `.academia-theme` e do bloco escuro em
   `src/index.css`. Isso cobre toda a interface.
2. Trocar `ACADEMIA_CONFETTI_COLORS` em `src/lib/academia/marca.ts`.
3. Trocar `VERDE` / `CINZA` / `ESCURO` nos quatro arquivos de
   `src/components/academia/pdf/`.
4. Substituir os doze arquivos de `src/assets/academia/`, mantendo os nomes.
5. Se o acento novo tiver luminosidade diferente, revisar `--brl-band` e
   `--academia-varredura` com as medidas da seção 9: os dois são superfície e
   existem exatamente para não acompanhar o acento.
6. Revisar o facho de `.academia-sol`, que tem quatro hex próprios (é um
   `conic-gradient` calibrado, não deriva de token).

---

## 15. O que não fazer

- Escrever hex em componente da Academia. O lugar da cor é o bloco do tema; as
  exceções são canvas e PDF, e as duas já estão isoladas.
- Redeclarar neutros (`background`, `card`, `border`, `radius`) no
  `.academia-theme`. Eles herdam de propósito.
- Usar `brl-primary` como fundo de faixa ou de superfície com texto branco
  pequeno. Use `brl-band`.
- Pôr `academia-vidro` em toda superfície. O `saturate` no backdrop promove a
  camada; o efeito é para os cartões que ficam sobre a varredura.
- Usar `academia-vidro-fino` em cartão de texto corrido.
- `repeat: Infinity` em tela que o aluno reabre todos os dias.
- Animar `transform` pelo framer em momento de troca de rota. Use CSS, que compõe
  em outra thread.
- Trocar o verde genérico do Tailwind pelos estados de aula. A gramática
  sólido / tinta / cinza está em `estado-aula.ts` e as duas telas dependem dela.
- Montar a varredura dentro de uma página. Ela é do layout, ancorada no viewport.
- Tratar "carregando" como "travado" na navegação.

---

## 16. Pontos de atenção registrados

Dois fatos do código que não são decisões de design, e que vale conhecer antes
de mexer:

1. **Tipografia.** A Academia é o único portal de produto sem `font-family`
   própria (seção 3). Herda a pilha de sistema, enquanto CORE, Match, Hub e
   Talentos fixam Sora ou Plus Jakarta Sans.
2. **Um comentário desatualizado.** O bloco do tema em `index.css` afirma que o
   cinza `#2b2b2b` não é redeclarado porque "já é o `--foreground` global
   (`0 0% 17%`)". O `:root` atual traz `--foreground: 220 15% 15%`, um cinza
   levemente azulado. A tinta do produto hoje vem desse valor global, não do
   `#2b2b2b` da marca.
