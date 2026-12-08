import { useEffect, useMemo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ClipboardList,
  PlayCircle,
  CheckCircle2,
  Star,
  Flag,
  AlertTriangle,
} from "lucide-react";
import {
  LEADER_CARGOS,
  LEADER_CARGO_LABELS,
  coerceCargos,
  isLeaderCargo,
  type LeaderCargo,
} from "@/lib/core-methodology";
import {
  ENTREVISTA_LIDER_ROTEIRO,
  INTERVIEW_LIDER_OPENING,
  INTERVIEW_LIDER_CLOSING,
  INTERVIEW_LIDER_OUTCOMES,
  type InterviewBlock,
  type InterviewScript,
} from "@/data/core/entrevista-lider-roteiro";
import {
  ROTEIRO_DONO,
  ABERTURA_DONO,
  ENCERRAMENTO_DONO,
  RESULTADO_ESPERADO,
  type DonoBlock,
} from "@/data/core/roteiro-dono";
import { cn } from "@/lib/utils";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreSectionHeader } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";

type RoteiroTab = "dono" | "lideres";

/**
 * Cartões estáticos (leitura): raio de painel do CORE e sem o hover-shadow do
 * `<Card>` do shadcn, que sugere clique onde não há. Mantém `Card`/`CardTitle`
 * porque o título passa pelo `GlossaryAuto`.
 */
const STATIC_CARD = "rounded-xl shadow-none hover:shadow-none hover:border-border";

/**
 * Página de Roteiros (`/core/roteiros`) — abas Dono e Líderes. A rota antiga
 * `/core/perguntas-lideres` redireciona pra cá (preservando query string), e o
 * deep-link de `openLeaderMeet` já aponta pra `/core/roteiros`.
 */
export default function CorePerguntasLideres() {
  const { isStaff, isLoading: authLoading } = useAuthContext();
  const [params, setParams] = useSearchParams();

  // Aba ativa via ?roteiro=dono|lideres. Quando o CS chega pelo "Entrar" de
  // uma entrevista de líder (carrega ?cargos= / ?leader=, sem ?roteiro=),
  // cai direto na aba Líderes. Caso contrário, abre em Dono.
  const tabParam = params.get("roteiro");
  const hasLeaderContext = !!(
    params.get("leader") ||
    params.get("cargos") ||
    params.get("cargo")
  );
  const activeTab: RoteiroTab =
    tabParam === "dono" || tabParam === "lideres"
      ? tabParam
      : hasLeaderContext
        ? "lideres"
        : "dono";

  function setActiveTab(value: string) {
    const next = new URLSearchParams(params);
    next.set("roteiro", value);
    setParams(next, { replace: true });
  }

  if (authLoading) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (!isStaff) return <Navigate to="/core" replace />;

  return (
    <div className="space-y-6 pb-12 max-w-5xl mx-auto">
      <CorePageHeader
        eyebrow="Operação"
        eyebrowIcon={ClipboardList}
        title="Roteiros"
        description="Roteiros de bolso pra conduzir as entrevistas lado a lado com o Meet."
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="dono">Dono</TabsTrigger>
          <TabsTrigger value="lideres">Líderes</TabsTrigger>
        </TabsList>

        <TabsContent value="dono" className="space-y-6 mt-0">
          <DonoRoteiro />
        </TabsContent>

        <TabsContent value="lideres" className="space-y-6 mt-0">
          <LideresRoteiro />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Aba Dono — roteiro de bolso da entrevista do dono (somente leitura) */
/* ------------------------------------------------------------------ */

function DonoRoteiro() {
  return (
    <div className="space-y-6">
      <CoreSectionHeader
        icon={ClipboardList}
        title="Entrevista com o Gestor-Proprietário"
        description="B1–B6 por pilar; B7–B9 são transversais — ative ao longo da conversa sempre que um problema aparecer. Use lado a lado com o Meet."
      />

      {/* AB — Script de abertura (exclusivo da entrevista do dono) */}
      <ScriptCard
        script={ABERTURA_DONO}
        icon={<PlayCircle className="h-4 w-4 text-primary" />}
      />

      {/* Blocos — texto verbatim do documento oficial */}
      <div className="space-y-4">
        {ROTEIRO_DONO.map((block) => (
          <DonoBlockCard key={block.id} block={block} />
        ))}
      </div>

      {/* EN — Script de encerramento (exclusivo da entrevista do dono) */}
      <ScriptCard
        script={ENCERRAMENTO_DONO}
        icon={<Flag className="h-4 w-4 text-primary" />}
      />

      {/* Resultado esperado ao final da entrevista */}
      <OutcomesCard
        outcomes={RESULTADO_ESPERADO.items}
        title="Resultado esperado ao final da entrevista"
        description={RESULTADO_ESPERADO.intro}
      />
    </div>
  );
}

function DonoBlockCard({ block }: { block: DonoBlock }) {
  const areaLabel = block.pilar
    ? LEADER_CARGO_LABELS[block.pilar]
    : "Transversal";

  return (
    <Card className={STATIC_CARD}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Chip tone="yellow">{areaLabel}</Chip>
            </div>
            <CardTitle className="text-base mt-2 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">
                {block.code}
              </span>
              {block.title}
            </CardTitle>
            <p className="text-xs italic text-muted-foreground mt-1">
              {block.subtitle}
            </p>
            <p className="text-xs text-muted-foreground/90 mt-2 leading-relaxed">
              <span className="font-medium text-foreground/80">Objetivo: </span>
              {block.objective}
            </p>
          </div>
          <Chip className="tabular-nums">{block.questions.length} perguntas</Chip>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {block.warning ? (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{block.warning}</span>
          </div>
        ) : null}

        <ol className="space-y-3 text-sm">
          {block.questions.map((q, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="text-xs font-mono text-muted-foreground pt-0.5 w-5 shrink-0 text-right">
                {i + 1}.
              </span>
              <div className="flex-1 min-w-0">
                <p className="leading-snug">{q.text}</p>
                <p className="text-xs italic text-muted-foreground/80 mt-0.5">
                  {q.purpose}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {block.maturity ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Leitura de maturidade — {block.maturity.label}
            </p>
            <div className="grid gap-1.5 text-xs">
              <MaturityRow
                label="Crítico"
                className="text-rose-400"
                text={block.maturity.critico}
              />
              <MaturityRow
                label="Básico"
                className="text-amber-300"
                text={block.maturity.basico}
              />
              <MaturityRow
                label="Estruturado"
                className="text-emerald-400"
                text={block.maturity.estruturado}
              />
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function MaturityRow({
  label,
  text,
  className,
}: {
  label: string;
  text: string;
  className?: string;
}) {
  return (
    <div className="grid grid-cols-[88px_1fr] gap-2 rounded-lg border border-border bg-background/40 p-2">
      <span className={cn("font-semibold", className)}>{label}</span>
      <span className="text-muted-foreground">{text}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Aba Líderes — roteiro filtrado por área (lógica original preservada) */
/* ------------------------------------------------------------------ */

function LideresRoteiro() {
  const [params, setParams] = useSearchParams();

  // Multi-select de cargos via ?cargos=receita,operacao,...
  // Compat: também aceita ?cargo=receita (single) por enquanto.
  const cargos: LeaderCargo[] = useMemo(() => {
    const raw = params.get("cargos") ?? params.get("cargo") ?? "";
    if (!raw) return [];
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter((s): s is LeaderCargo => isLeaderCargo(s));
  }, [params]);

  const leaderId = params.get("leader");

  const { data: leader } = useQuery({
    queryKey: ["core", "leader-contact", leaderId],
    queryFn: async () => {
      if (!leaderId) return null;
      const { data } = await coreClient
        .from("leader_contacts")
        .select("full_name, cargo")
        .eq("id", leaderId)
        .maybeSingle();
      return data ?? null;
    },
    enabled: !!leaderId,
  });

  // Auto-derive: quando o CS chega via "Entrar" sem `?cargos=` na URL (ex.: o
  // caller passou cargo vazio porque o `leader_contacts.cargo` veio com valor
  // legado fora do enum, ou esqueceu de passar), usa o cargo já carregado pelo
  // query do `leader` pra popular o filtro. `replace: true` evita poluir o
  // history stack. Só roda uma vez por load — depois disso, URL é a verdade e
  // toggles manuais do CS funcionam normalmente.
  useEffect(() => {
    if (!leader) return;
    const urlHasCargos = !!(params.get("cargos") || params.get("cargo"));
    if (urlHasCargos) return;
    const fromLeader = coerceCargos(leader.cargo);
    if (fromLeader.length === 0) return;
    const next = new URLSearchParams(params);
    next.set("cargos", fromLeader.join(","));
    setParams(next, { replace: true });
  }, [leader, params, setParams]);

  const blocks: InterviewBlock[] = useMemo(() => {
    if (cargos.length === 0) {
      // Sem áreas selecionadas: só blocos universais (B1, B2, B8, B9).
      return ENTREVISTA_LIDER_ROTEIRO.filter(
        (b) => !b.pilares || b.pilares.length === 0,
      );
    }
    return ENTREVISTA_LIDER_ROTEIRO.filter((b) => {
      // Universais sempre aparecem.
      if (!b.pilares || b.pilares.length === 0) return true;
      // Bloco específico aparece se a área dele bate com alguma selecionada.
      return b.pilares.some((p) => cargos.includes(p));
    });
  }, [cargos]);

  function toggleCargo(c: LeaderCargo) {
    const set = new Set(cargos);
    if (set.has(c)) set.delete(c);
    else set.add(c);
    const newParams = new URLSearchParams(params);
    newParams.delete("cargo"); // limpa o legado single
    if (set.size === 0) newParams.delete("cargos");
    else newParams.set("cargos", Array.from(set).join(","));
    setParams(newParams, { replace: true });
  }

  function selectAllCargos() {
    const newParams = new URLSearchParams(params);
    newParams.delete("cargo");
    newParams.set("cargos", LEADER_CARGOS.join(","));
    setParams(newParams, { replace: true });
  }

  function clearCargos() {
    const newParams = new URLSearchParams(params);
    newParams.delete("cargo");
    newParams.delete("cargos");
    setParams(newParams, { replace: true });
  }

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <CoreSectionHeader
          icon={ClipboardList}
          title="Entrevista com Líderes"
          description="Roteiro de bolso pra usar lado a lado com o Meet durante a entrevista. Universais (AB · B1 · B2 · B8 · B9 · EN) + perguntas específicas da área do líder."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {leader?.full_name ? (
                <Chip>Líder: {leader.full_name}</Chip>
              ) : null}
              {cargos.length > 0 ? (
                <Chip tone="yellow">
                  {cargos.length} {cargos.length === 1 ? "área" : "áreas"}{" "}
                  selecionada{cargos.length === 1 ? "" : "s"}
                </Chip>
              ) : (
                <Chip>Apenas universais</Chip>
              )}
            </div>
          }
        />
        {/* Multi-select de áreas — clica em cada pilar pra incluir/excluir
            suas perguntas específicas. Universais (B1, B2, B8, B9) sempre
            aparecem independente da seleção. */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Filtrar por áreas
          </span>
          {LEADER_CARGOS.map((c) => {
            const selected = cargos.includes(c);
            return (
              <Button
                key={c}
                size="sm"
                variant={selected ? "default" : "outline"}
                onClick={() => toggleCargo(c)}
                className="h-7 text-xs"
              >
                {LEADER_CARGO_LABELS[c]}
              </Button>
            );
          })}
          <span className="text-muted-foreground/60 text-xs mx-1">·</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={selectAllCargos}
            className="h-7 text-xs text-muted-foreground hover:text-foreground"
          >
            Todas
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={clearCargos}
            className="h-7 text-xs text-muted-foreground hover:text-foreground"
          >
            Limpar
          </Button>
        </div>
      </header>

      {/* AB — Script de abertura */}
      <ScriptCard
        script={INTERVIEW_LIDER_OPENING}
        icon={<PlayCircle className="h-4 w-4 text-primary" />}
      />

      {/* Blocos — sempre abertos, organizados por área */}
      <div className="space-y-4">
        {blocks.map((block) => (
          <BlockItem key={block.id} block={block} />
        ))}
      </div>

      {/* EN — Script de encerramento */}
      <ScriptCard
        script={INTERVIEW_LIDER_CLOSING}
        icon={<Flag className="h-4 w-4 text-primary" />}
      />

      {/* Resultado esperado */}
      <OutcomesCard
        outcomes={INTERVIEW_LIDER_OUTCOMES}
        description="Se a entrevista ficou superficial, você não consegue responder isso."
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Componentes compartilhados                                          */
/* ------------------------------------------------------------------ */

function ScriptCard({
  script,
  icon,
}: {
  script: InterviewScript;
  icon: React.ReactNode;
}) {
  return (
    <Card
      className={cn(
        STATIC_CARD,
        "border-primary/30 bg-gradient-to-br from-primary/5 to-transparent hover:border-primary/30",
      )}
    >
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          {icon}
          <span className="text-primary font-mono text-sm">{script.code}</span>
          <span>·</span>
          <span>{script.title}</span>
        </CardTitle>
        <CardDescription>{script.subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 text-sm leading-relaxed text-justify border-l-2 border-primary/40 pl-4 italic text-foreground/90">
          {script.body.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function OutcomesCard({
  outcomes,
  title = "O que precisa sair daqui",
  description = "Se a entrevista ficou superficial, você não consegue responder isso.",
}: {
  outcomes: readonly string[];
  title?: string;
  description?: string;
}) {
  return (
    <Card className={cn(STATIC_CARD, "border-dashed")}>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {outcomes.map((o) => (
            <li
              key={o}
              className="flex items-start gap-2 rounded-lg border border-border bg-card p-3 text-sm"
            >
              <CheckCircle2 className="h-4 w-4 mt-0.5 text-primary shrink-0" />
              <span>{o}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function BlockItem({ block }: { block: InterviewBlock }) {
  // Área canônica do bloco: usa `pilares: LeaderCargo[]` (lider). Quando
  // universal/sem pilares definidos, mostra "Geral".
  const areaLabel =
    block.pilares && block.pilares.length > 0
      ? block.pilares.map((c) => LEADER_CARGO_LABELS[c]).join(" · ")
      : "Geral";

  return (
    <Card
      className={cn(STATIC_CARD, block.highlight && "border-primary/40 hover:border-primary/40")}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Chip tone="yellow">{areaLabel}</Chip>
              {block.highlight ? (
                <Chip tone="amber">
                  <Star className="h-3 w-3 fill-amber-400" /> Bloco principal
                </Chip>
              ) : null}
              {block.universal ? <Chip>Universal</Chip> : null}
            </div>
            <CardTitle className="text-base mt-2 flex items-center gap-2">
              <span className="text-primary font-mono text-sm">
                B{block.number}
              </span>
              {block.title}
            </CardTitle>
            {block.note ? (
              <p className="text-xs italic text-muted-foreground mt-1">
                {block.note}
              </p>
            ) : null}
            {block.objective ? (
              <p className="text-xs text-muted-foreground/90 mt-2 leading-relaxed">
                <span className="font-medium text-foreground/80">Objetivo: </span>
                {block.objective}
              </p>
            ) : null}
          </div>
          <Chip className="tabular-nums">{block.questions.length} perguntas</Chip>
        </div>
      </CardHeader>
      <CardContent>
        <ol className="space-y-3 text-sm">
          {block.questions.map((q, i) => {
            const prev = block.questions[i - 1];
            const showSection = q.section && q.section !== prev?.section;
            return (
              <li key={q.id} className="space-y-1">
                {showSection ? (
                  <p className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary/80">
                    {q.section}
                  </p>
                ) : null}
                <div className="flex items-start gap-3">
                  <span className="text-xs font-mono text-muted-foreground pt-0.5 w-5 shrink-0 text-right">
                    {i + 1}.
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="leading-snug">{q.text}</p>
                    {q.purpose ? (
                      <p className="text-xs italic text-muted-foreground/80 mt-0.5">
                        {q.purpose}
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
