import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, GraduationCap, Loader2, Lock, Play, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";
import { ACADEMIA_CONFETTI_COLORS } from "@/lib/academia/marca";
import {
  useBoasVindasConfirmados,
  useBoasVindasPassos,
  useConfirmarPasso,
  useDesconfirmarPasso,
} from "@/hooks/academia/useAcademiaBoasVindas";
import { useMinhaMatricula } from "@/hooks/academia/useAcademiaJornada";

/**
 * Boas-vindas: vídeos de apresentação, liberados em sequência.
 *
 * O desenho vem do `OnboardingTabs` do Vanguard — cabeçalho centrado, trilho de
 * passos numerados ligados por conectores, cartão com ícone no cabeçalho, play
 * grande sobre a miniatura e rodapé de confirmação. A paleta é a da Academia:
 * lá as cores estão escritas à mão (`#93000E`), aqui saem de `--brl-primary`.
 *
 * Uma diferença estrutural que fica: no Vanguard são três blocos quase idênticos
 * escolhidos por if/else, com os ids do Panda e a copy dentro do código. Aqui os
 * passos vêm do banco e o JSX é um loop — publicar um quarto vídeo não exige
 * deploy.
 */
export default function AcademiaBoasVindas() {
  const navigate = useNavigate();
  const { data: passos, isLoading } = useBoasVindasPassos();
  const { data: confirmados } = useBoasVindasConfirmados();
  const { data: matricula } = useMinhaMatricula();
  const confirmarPasso = useConfirmarPasso();
  const desconfirmarPasso = useDesconfirmarPasso();
  const semMovimento = useReducedMotion();

  const [ativo, setAtivo] = useState(0);
  const [tocando, setTocando] = useState<Record<string, boolean>>({});

  // Celebra a etapa inteira, não cada vídeo: confete a cada confirmação seria
  // demais em três passos seguidos. O que vale festejar é liberar o diagnóstico.
  const [celebrar, setCelebrar] = useState(false);
  useVanguardConfetti(celebrar, {
    colors: ACADEMIA_CONFETTI_COLORS,
    duration: 2400,
    initialParticleCount: 90,
    autoDismissMs: 2600,
    onAutoDismiss: () => setCelebrar(false),
  });

  const publicados = (passos ?? []).filter((p) => p.is_published);
  const feitos = confirmados ?? new Set<string>();
  const todosFeitos = publicados.length > 0 && publicados.every((p) => feitos.has(p.id));

  // Abre no primeiro passo ainda não confirmado.
  useEffect(() => {
    if (!publicados.length || !confirmados) return;
    const idx = publicados.findIndex((p) => !feitos.has(p.id));
    setAtivo(idx === -1 ? publicados.length - 1 : idx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passos, confirmados]);

  if (isLoading) {
    // Esqueleto no formato da tela real, para o conteúdo não pular quando
    // chegar: cabeçalho, trilho de passos e o cartão do vídeo.
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
        <div className="space-y-2 text-center">
          <Skeleton className="mx-auto h-7 w-72" />
          <Skeleton className="mx-auto h-4 w-96" />
        </div>
        <div className="flex justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-9 w-9 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-12 w-full rounded-md" />
        <Skeleton className="h-[30rem] w-full rounded-xl" />
      </div>
    );
  }

  if (publicados.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <GraduationCap className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Boas-vindas em preparação</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Os vídeos de apresentação ainda não foram publicados. Volte em instantes.
        </p>
      </div>
    );
  }

  // Sequencial: o passo N só abre com o N-1 confirmado.
  const liberado = (i: number) => i === 0 || feitos.has(publicados[i - 1].id);
  const passo = publicados[ativo];
  const passoFeito = feitos.has(passo.id);
  const concluidos = publicados.filter((p) => feitos.has(p.id)).length;
  const salvando = confirmarPasso.isPending || desconfirmarPasso.isPending;

  // Desmarcar só vale enquanto o aluno não passou do diagnóstico: dali em
  // diante o progresso real (sessão concluída, devolutiva, trilha) não pode
  // ser demolido por um checkbox — a RPC recusa, e a tela nem oferece.
  const podeDesmarcar =
    !matricula || matricula.etapa === "boas_vindas" || matricula.etapa === "diagnostico";

  function confirmar() {
    if (passoFeito) return;
    confirmarPasso.mutate(passo.id, {
      onSuccess: () => {
        const eraOUltimoQueFaltava = concluidos + 1 === publicados.length;
        if (eraOUltimoQueFaltava) setCelebrar(true);
      },
    });
  }

  function desmarcar() {
    if (!passoFeito || !podeDesmarcar) return;
    desconfirmarPasso.mutate(passo.id);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      {/* Cabeçalho centrado, como no Vanguard. A faixa verde da jornada some
          daqui de propósito: esta é a primeira tela do aluno e ganha mais com
          um convite do que com uma barra de progresso — o trilho abaixo já diz
          onde ele está. */}
      <header className="space-y-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Bem-vindo à Academia Empresarial do Gestor</h1>
        <p className="text-lg font-medium text-brl-primary">
          Parabéns por dar o primeiro passo na gestão da sua empresa
        </p>
        <p className="text-base text-muted-foreground">
          Assista aos vídeos abaixo para liberar o diagnóstico da sua empresa.
        </p>
      </header>

      {/* Trilho de passos: disco numerado + conector, do Vanguard. Substitui as
          pílulas de texto — com título dentro, elas quebravam em telas
          estreitas e não davam a sensação de caminho. */}
      <nav className="flex items-center justify-center gap-2" aria-label="Etapas">
        {publicados.map((p, i) => {
          const feito = feitos.has(p.id);
          const aberto = liberado(i);
          return (
            <div key={p.id} className="flex items-center gap-2">
              <button
                type="button"
                disabled={!aberto}
                onClick={() => setAtivo(i)}
                title={p.title}
                aria-label={p.title}
                aria-current={i === ativo ? "step" : undefined}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium transition-colors",
                  feito
                    ? "bg-brl-primary text-white"
                    : i === ativo
                      ? "bg-brl-primary/15 text-brl-primary ring-2 ring-brl-primary"
                      : aberto
                        ? "bg-secondary text-muted-foreground hover:bg-secondary/80"
                        : "cursor-not-allowed bg-muted text-muted-foreground/50",
                )}
              >
                {feito ? <Check className="h-4 w-4" /> : aberto ? i + 1 : <Lock className="h-3.5 w-3.5" />}
              </button>
              {i < publicados.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    "h-0.5 w-8 transition-colors",
                    feito ? "bg-brl-primary" : "bg-border",
                  )}
                />
              )}
            </div>
          );
        })}
      </nav>

      {/* A barra de títulos do Vanguard (`OnboardingTabs`), abaixo do trilho.
          Os discos numerados dizem *onde* o aluno está; esta barra diz *o que*
          é cada vídeo — sem ela o título só existia no `title`/`aria-label`,
          ou seja, invisível. Em tela estreita o rótulo some e sobra o ícone,
          como no original: três títulos lado a lado não cabem no celular.

          É só a lista: o conteúdo continua no cartão abaixo, controlado por
          `ativo`. Radix exige o `Tabs` em volta para os gatilhos funcionarem. */}
      <Tabs value={passo.id} onValueChange={(v) => setAtivo(publicados.findIndex((p) => p.id === v))}>
        <TabsList
          className="grid h-auto w-full gap-1 p-1"
          style={{ gridTemplateColumns: `repeat(${publicados.length}, minmax(0, 1fr))` }}
        >
          {publicados.map((p, i) => {
            const feito = feitos.has(p.id);
            const aberto = liberado(i);
            return (
              <TabsTrigger
                key={p.id}
                value={p.id}
                disabled={!aberto}
                className="gap-2 px-2 py-2.5 data-[state=active]:text-brl-primary sm:px-3"
              >
                {!aberto ? (
                  <Lock className="h-4 w-4 shrink-0" />
                ) : feito ? (
                  <Check className="h-4 w-4 shrink-0 text-brl-primary" />
                ) : (
                  <Play className="h-4 w-4 shrink-0" />
                )}
                <span className="hidden truncate sm:inline">{p.title}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {/* `AnimatePresence` com key no passo: trocar de vídeo era corte seco. */}
      <AnimatePresence mode="wait">
        <motion.div
          key={passo.id}
          initial={semMovimento ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={semMovimento ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
        >
          <Card className="academia-vidro overflow-hidden">
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brl-primary/10">
                {passoFeito ? (
                  <Check className="h-6 w-6 text-brl-primary" />
                ) : (
                  <Sparkles className="h-6 w-6 text-brl-primary" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-semibold leading-tight">{passo.title}</h2>
                {passo.subtitle && (
                  <p className="text-base font-normal text-muted-foreground">{passo.subtitle}</p>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* O iframe só monta depois do clique: montar todos de uma vez
                  carrega um player por passo e trava a página. */}
              {tocando[passo.id] ? (
                <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
                  <iframe
                    src={`${passo.panda_video_url}${passo.panda_video_url.includes("?") ? "&" : "?"}autoplay=1`}
                    title={passo.title}
                    className="absolute inset-0 h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setTocando((t) => ({ ...t, [passo.id]: true }))}
                  className="group relative block aspect-video w-full overflow-hidden rounded-lg bg-muted"
                  aria-label={`Assistir ${passo.title}`}
                >
                  {passo.thumbnail_url && (
                    <img
                      src={passo.thumbnail_url}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/30">
                    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/90 shadow-lg transition-all group-hover:scale-110 group-hover:bg-white">
                      <Play className="ml-1 h-9 w-9 text-brl-primary" fill="currentColor" />
                    </span>
                  </span>
                </button>
              )}

              {/* Caixa de contexto, como a do Vanguard: o texto do passo ganha
                  fundo próprio em vez de flutuar solto embaixo do vídeo. */}
              {passo.body && (
                <div className="rounded-lg bg-muted/50 p-5">
                  <p className="whitespace-pre-line text-base leading-relaxed text-muted-foreground">
                    {passo.body}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <label
                  className={cn(
                    "flex items-center gap-3 rounded-lg border px-3 py-2",
                    passoFeito
                      ? cn(
                          "border-brl-primary/30 bg-brl-primary/5",
                          podeDesmarcar && "cursor-pointer",
                        )
                      : "cursor-pointer border-border hover:bg-muted/40",
                  )}
                >
                  <Checkbox
                    checked={passoFeito}
                    disabled={salvando || (passoFeito && !podeDesmarcar)}
                    onCheckedChange={(v) => {
                      if (v === true) confirmar();
                      else desmarcar();
                    }}
                  />
                  <span className="text-base">
                    {!passoFeito
                      ? "Confirmo que assisti a este vídeo"
                      : podeDesmarcar
                        ? "Confirmado — desmarcar bloqueia o diagnóstico de novo"
                        : "Confirmado"}
                  </span>
                  {salvando && (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                </label>

                {ativo < publicados.length - 1 ? (
                  <Button
                    className="gap-1.5"
                    disabled={!passoFeito}
                    onClick={() => setAtivo((i) => i + 1)}
                  >
                    Próximo
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    className="gap-1.5"
                    disabled={!todosFeitos}
                    onClick={() => navigate("/academia/diagnostico")}
                  >
                    Ir para o diagnóstico
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </AnimatePresence>

      {matricula && matricula.etapa !== "boas_vindas" && (
        <p className="text-center text-xs text-muted-foreground">
          Você já passou desta etapa — pode revisar os vídeos quando quiser.
        </p>
      )}
    </div>
  );
}
