import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRightLeft,
  EyeOff,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Video,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { AlpaClassSyncButton } from "@/components/admin/AlpaClassSyncButton";
import { PandaFolderMappingButton } from "@/components/admin/PandaFolderMappingDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { SortableList } from "@/components/academia/admin/SortableList";
import { ModuloFormDialog } from "@/components/academia/admin/ModuloFormDialog";
import { DisciplinaFormDialog } from "@/components/academia/admin/DisciplinaFormDialog";
import { AddAulaDialog } from "@/components/academia/admin/AddAulaDialog";
import { EditarAulaDialog } from "@/components/academia/admin/EditarAulaDialog";
import {
  CapaAulasDialog,
  type AlvoDaCapa,
} from "@/components/academia/admin/CapaAulasDialog";
import { capaDaAula } from "@/lib/academia/capa-aula";
import { usePodeEditarConteudo } from "@/hooks/academia/useAcademiaCapas";
import { AvaliacaoPanel } from "@/components/academia/admin/AvaliacaoPanel";
import { AtividadesSemAulaPanel } from "@/components/academia/admin/AtividadesSemAulaPanel";
import { MateriaisPanel } from "@/components/academia/admin/MateriaisPanel";
import { EntregaveisPanel } from "@/components/academia/admin/EntregaveisPanel";
import { useMateriais } from "@/hooks/academia/useAcademiaMateriais";
import { useAvaliacoes } from "@/hooks/academia/useAcademiaAvaliacoes";
import {
  useAcademiaConteudo,
  useAcademiaDisciplinasAdmin,
  useDeleteAula,
  useDeleteDisciplina,
  useDeleteModulo,
  useMoveAula,
  useReorderAulas,
  useReorderDisciplinas,
  useReorderModulos,
  type AdminAula,
  type AdminDisciplina,
  type AdminModulo,
} from "@/hooks/academia/useAcademiaAdmin";

export default function AcademiaAdminConteudo() {
  const { isStaff } = useAuthContext();
  const qc = useQueryClient();
  const { data: todosModulos, isLoading } = useAcademiaConteudo();
  const { data: disciplinas } = useAcademiaDisciplinasAdmin();
  const { data: avaliacoes } = useAvaliacoes();
  const { data: materiais } = useMateriais();

  const [disciplinaSelecionadaId, setDisciplinaSelecionadaId] = useState<string | null>(null);
  const [moduloSelecionadoId, setModuloSelecionadoId] = useState<string | null>(null);
  const [disciplinaDialogOpen, setDisciplinaDialogOpen] = useState(false);
  const [disciplinaEmEdicao, setDisciplinaEmEdicao] = useState<AdminDisciplina | null>(null);
  const [aulaSelecionadaId, setAulaSelecionadaId] = useState<string | null>(null);
  const [moduloDialogOpen, setModuloDialogOpen] = useState(false);
  const [moduloEmEdicao, setModuloEmEdicao] = useState<AdminModulo | null>(null);
  const [aulaDialogOpen, setAulaDialogOpen] = useState(false);
  const [aulaParaExcluir, setAulaParaExcluir] = useState<AdminAula | null>(null);
  const [moduloParaExcluir, setModuloParaExcluir] = useState<AdminModulo | null>(null);
  const [aulaParaEditar, setAulaParaEditar] = useState<AdminAula | null>(null);
  const [aulaParaMover, setAulaParaMover] = useState<AdminAula | null>(null);
  const [destinoMover, setDestinoMover] = useState<string>("");
  const [capaAlvo, setCapaAlvo] = useState<AlvoDaCapa | null>(null);

  // A página é guardada por `isStaff`, mas a RLS de `academia.aulas` exige
  // `academia.is_admin()`. Um CS ou consultor abre tudo isto e a escrita falha
  // — e falha parecendo sucesso, porque o PostgREST devolve 200 com zero linhas.
  // Perguntar ao banco em vez de deduzir do AuthContext: `isAdmin` de lá não
  // enxerga quem é admin só pela `has_role_v2` da Academia.
  const { data: podeEditar = false } = usePodeEditarConteudo();
  const motivoSemPermissao = podeEditar
    ? undefined
    : "Enviar capa é ação de administrador da Academia. Seu acesso aqui é de leitura.";

  const reorderModulos = useReorderModulos();
  const reorderDisciplinas = useReorderDisciplinas();
  const deleteDisciplina = useDeleteDisciplina();
  const reorderAulas = useReorderAulas();
  const moveAula = useMoveAula();
  const deleteAula = useDeleteAula();
  const deleteModulo = useDeleteModulo();

  // Só os módulos da disciplina escolhida. A cascata é a mesma que já existia
  // entre módulo e aula, um nível acima.
  const modulos = (todosModulos ?? []).filter(
    (m) => m.disciplina_id === disciplinaSelecionadaId,
  );

  useEffect(() => {
    if (!disciplinas?.length) {
      setDisciplinaSelecionadaId(null);
      return;
    }
    if (
      !disciplinaSelecionadaId ||
      !disciplinas.some((d) => d.id === disciplinaSelecionadaId)
    ) {
      setDisciplinaSelecionadaId(disciplinas[0].id);
    }
  }, [disciplinas, disciplinaSelecionadaId]);

  // Mantém uma seleção válida quando o módulo escolhido some (exclusão), quando
  // a lista carrega, ou quando se troca de disciplina.
  useEffect(() => {
    if (!modulos.length) {
      setModuloSelecionadoId(null);
      return;
    }
    if (!moduloSelecionadoId || !modulos.some((m) => m.id === moduloSelecionadoId)) {
      setModuloSelecionadoId(modulos[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todosModulos, disciplinaSelecionadaId, moduloSelecionadoId]);

  if (!isStaff) return <Navigate to="/academia/trilha" replace />;

  const moduloSelecionado = modulos?.find((m) => m.id === moduloSelecionadoId) ?? null;
  const aulaSelecionada =
    moduloSelecionado?.aulas.find((a) => a.id === aulaSelecionadaId) ?? null;

  const todas = avaliacoes ?? [];
  // Uma aula tem duas avaliações de naturezas diferentes, e cada uma tem seu
  // painel: as Perguntas abrem sozinhas no meio do vídeo; a Atividade é aberta
  // pelo aluno e responde-se com o vídeo reduzido.
  const perguntasDaAula = todas.filter(
    (a) => a.aula_id === aulaSelecionada?.id && a.kind === "exercicio",
  );
  const atividadesDaAula = todas.filter(
    (a) => a.aula_id === aulaSelecionada?.id && a.kind === "atividade",
  );
  const avaliacoesDoModulo = todas.filter(
    (a) => a.scope === "modulo" && a.modulo_id === moduloSelecionado?.id && a.kind === "prova",
  );
  // Atividade importada nasce no módulo, sem aula — é aqui que ela espera até
  // alguém dizer a qual vídeo pertence.
  const atividadesSemAula = todas.filter(
    (a) => a.scope === "modulo" && a.modulo_id === moduloSelecionado?.id && a.kind === "atividade",
  );
  const avaliacoesDaTrilha = todas.filter((a) => a.scope === "trilha");

  const todosMateriais = materiais ?? [];
  const materiaisDaAula = todosMateriais.filter((m) => m.aula_id === aulaSelecionada?.id);
  // Material do MÓDULO é o que não está preso a nenhuma aula — é assim que o
  // aluno lê (useAcademiaTrilha), então o admin tem que separar igual.
  const materiaisDoModulo = todosMateriais.filter(
    (m) => m.modulo_id === moduloSelecionado?.id && m.aula_id === null,
  );

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Conteúdo da Academia</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Publique em lote pelo AlpaClass ou pelas pastas do Panda, ou crie módulo a módulo.
              Arraste pelo punho à esquerda para reordenar.
            </p>
          </div>
          {/* Mesmo caminho de publicação das Trilhas do Vanguard: as edge
              functions já eram multi-produto (course-sync-targets.ts); aqui só
              passamos target="academia". */}
          <div className="flex flex-wrap items-center gap-2">
            <PandaFolderMappingButton target="academia" />
            <AlpaClassSyncButton
              target="academia"
              onImported={() => qc.invalidateQueries({ queryKey: ["academia"] })}
              // O default do componente é o vermelho do Vanguard, que continua
              // valendo lá. Aqui sai no verde da marca — via token, porque esta
              // página está dentro de `.academia-theme`.
              accentClass="bg-brl-primary hover:bg-brl-primary-hover text-white"
            />
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            A ordem define o desbloqueio sequencial. Reordenar conteúdo muda, para alunos em
            andamento, qual é a próxima aula liberada.
          </span>
        </p>
      </header>

      {isLoading ? (
        <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_18rem_1fr]">
          {/* Coluna de disciplinas — o nível que reúne os módulos */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Disciplinas</h2>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() => {
                  setDisciplinaEmEdicao(null);
                  setDisciplinaDialogOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Nova
              </Button>
            </div>

            {!disciplinas?.length ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Nenhuma disciplina ainda. Crie a primeira — todo módulo mora dentro de uma.
              </p>
            ) : (
              <SortableList
                items={disciplinas}
                onReorder={(ids) => reorderDisciplinas.mutate(ids)}
                className="space-y-2"
                renderItem={(disciplina, handle) => (
                  <div
                    className={cn(
                      "flex items-center gap-1 rounded-lg border bg-card p-2",
                      disciplina.id === disciplinaSelecionadaId
                        ? "border-brl-primary bg-brl-primary/5"
                        : "border-border",
                    )}
                  >
                    {handle}
                    <button
                      type="button"
                      onClick={() => setDisciplinaSelecionadaId(disciplina.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{disciplina.title}</span>
                        {!disciplina.is_published && (
                          <EyeOff className="h-3 w-3 shrink-0 text-muted-foreground" />
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {(todosModulos ?? []).filter((m) => m.disciplina_id === disciplina.id).length}{" "}
                        módulo(s)
                      </span>
                    </button>
                    {/* Ao lado do lápis, que é onde já se procura o controle
                        deste nível. Aplica em todas as aulas de todos os
                        módulos da disciplina. */}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0"
                      disabled={!podeEditar}
                      title={motivoSemPermissao ?? `Capa das aulas de ${disciplina.title}`}
                      aria-label={`Capa das aulas de ${disciplina.title}`}
                      onClick={() =>
                        setCapaAlvo({
                          escopo: { tipo: "disciplina", id: disciplina.id },
                          titulo: disciplina.title,
                        })
                      }
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0"
                      onClick={() => {
                        setDisciplinaEmEdicao(disciplina);
                        setDisciplinaDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0 text-destructive"
                      onClick={() => deleteDisciplina.mutate(disciplina.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              />
            )}
          </section>

          {/* Coluna de módulos */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Módulos</h2>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() => {
                  setModuloEmEdicao(null);
                  setModuloDialogOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Novo
              </Button>
            </div>

            {!modulos?.length ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Nenhum módulo ainda. Crie o primeiro.
              </p>
            ) : (
              <SortableList
                items={modulos}
                onReorder={(ids) =>
                  disciplinaSelecionadaId &&
                  reorderModulos.mutate({ disciplinaId: disciplinaSelecionadaId, ids })
                }
                className="space-y-2"
                renderItem={(modulo, handle) => (
                  <div
                    className={cn(
                      "flex items-center gap-1 rounded-lg border bg-card p-2",
                      modulo.id === moduloSelecionadoId
                        ? "border-brl-primary bg-brl-primary/5"
                        : "border-border",
                    )}
                  >
                    {handle}
                    <button
                      type="button"
                      onClick={() => setModuloSelecionadoId(modulo.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{modulo.title}</span>
                        {!modulo.is_published && (
                          <EyeOff className="h-3 w-3 shrink-0 text-muted-foreground" />
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {modulo.aulas.length} aula{modulo.aulas.length === 1 ? "" : "s"}
                      </span>
                    </button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      disabled={!podeEditar}
                      title={motivoSemPermissao ?? `Capa das aulas de ${modulo.title}`}
                      aria-label={`Capa das aulas de ${modulo.title}`}
                      onClick={() =>
                        setCapaAlvo({
                          escopo: { tipo: "modulo", id: modulo.id },
                          titulo: modulo.title,
                        })
                      }
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label={`Editar ${modulo.title}`}
                      onClick={() => {
                        setModuloEmEdicao(modulo);
                        setModuloDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      aria-label={`Excluir ${modulo.title}`}
                      onClick={() => setModuloParaExcluir(modulo)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              />
            )}
          </section>

          {/* Coluna de aulas do módulo selecionado */}
          <section>
            {!moduloSelecionado ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Selecione um módulo para ver as aulas.
              </p>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Aulas de «{moduloSelecionado.title}»</h2>
                  <Button
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setAulaDialogOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar aula
                  </Button>
                </div>

                {moduloSelecionado.aulas.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    Nenhuma aula neste módulo.
                  </p>
                ) : (
                  <SortableList
                    items={moduloSelecionado.aulas}
                    onReorder={(ids) =>
                      reorderAulas.mutate({ moduloId: moduloSelecionado.id, ids })
                    }
                    className="space-y-2"
                    renderItem={(aula, handle) => (
                      <div
                        className={cn(
                          "flex items-center gap-2 rounded-lg border bg-card p-2",
                          aula.id === aulaSelecionadaId
                            ? "border-brl-primary bg-brl-primary/5"
                            : "border-border",
                        )}
                      >
                        {handle}
                        {/* A miniatura É o botão de trocar a capa: a linha já
                            tem handle, mover e excluir, e um quinto ícone a
                            deixaria ilegível. `capaDaAula` e não
                            `aula.thumbnail_url` cru — senão, ao remover a capa,
                            esta lista mostraria o placeholder enquanto o aluno
                            volta a ver o frame do Panda. */}
                        <button
                          type="button"
                          disabled={!podeEditar}
                          title={motivoSemPermissao ?? `Definir a capa de ${aula.title}`}
                          aria-label={`Definir a capa de ${aula.title}`}
                          onClick={() =>
                            setCapaAlvo({
                              escopo: { tipo: "aula", id: aula.id },
                              titulo: aula.title,
                            })
                          }
                          className="group relative h-10 w-16 shrink-0 overflow-hidden rounded disabled:cursor-not-allowed"
                        >
                          {capaDaAula(aula) ? (
                            <img
                              src={capaDaAula(aula) ?? ""}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center bg-muted">
                              <Video className="h-4 w-4 text-muted-foreground" />
                            </span>
                          )}
                          {podeEditar && (
                            <span className="absolute inset-0 hidden items-center justify-center bg-black/55 group-hover:flex">
                              <ImagePlus className="h-4 w-4 text-white" />
                            </span>
                          )}
                        </button>
                        {/* Selecionar a aula abre os painéis de Perguntas e Atividade dela. */}
                        <button
                          type="button"
                          onClick={() =>
                            setAulaSelecionadaId((atual) => (atual === aula.id ? null : aula.id))
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium">{aula.title}</span>
                            {!aula.is_published && (
                              <EyeOff className="h-3 w-3 shrink-0 text-muted-foreground" />
                            )}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {aula.duration ?? "Sem duração"}
                            {todas.some((av) => av.aula_id === aula.id) && " · tem avaliação"}
                          </span>
                        </button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          aria-label={`Editar ${aula.title}`}
                          onClick={() => setAulaParaEditar(aula)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          aria-label={`Mover ${aula.title}`}
                          onClick={() => {
                            setAulaParaMover(aula);
                            setDestinoMover("");
                          }}
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          aria-label={`Excluir ${aula.title}`}
                          onClick={() => setAulaParaExcluir(aula)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div> // 
                    )}
                  />
                )}
                <div className="mt-6 space-y-4">
                  {aulaSelecionada ? (
                    <>
                      <AvaliacaoPanel
                        scope="aula"
                        kind="exercicio"
                        aulaId={aulaSelecionada.id}
                        avaliacoes={perguntasDaAula}
                        titulo={`Perguntas de «${aulaSelecionada.title}»`}
                        descricao="Abrem sozinhas no ponto marcado do vídeo e precisam ser respondidas para a aula ser concluída."
                      />
                      <AvaliacaoPanel
                        scope="aula"
                        kind="atividade"
                        aulaId={aulaSelecionada.id}
                        avaliacoes={atividadesDaAula}
                        titulo={`Atividade de «${aulaSelecionada.title}»`}
                        descricao="O aluno abre pelo botão e responde com o vídeo reduzido num canto."
                      />
                    </>
                  ) : (
                    <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                      Clique no título de uma aula para criar as Perguntas e a Atividade dela.
                    </p>
                  )}

                  {atividadesSemAula.length > 0 && (
                    <AtividadesSemAulaPanel
                      atividades={atividadesSemAula}
                      aulas={moduloSelecionado.aulas}
                    />
                  )}

                  {aulaSelecionada && (
                    <MateriaisPanel
                      moduloId={moduloSelecionado.id}
                      aulaId={aulaSelecionada.id}
                      materiais={materiaisDaAula}
                      titulo={`Materiais de «${aulaSelecionada.title}»`}
                      descricao="Aparecem abaixo do vídeo desta aula."
                    />
                  )}

                  <MateriaisPanel
                    moduloId={moduloSelecionado.id}
                    aulaId={null}
                    materiais={materiaisDoModulo}
                    titulo="Materiais do módulo" 
                    // 
                    descricao="Livro didático e apoio do módulo inteiro, fora de qualquer aula."
                  />

                  <AvaliacaoPanel
                    scope="modulo"
                    kind="prova"
                    moduloId={moduloSelecionado.id}
                    avaliacoes={avaliacoesDoModulo}
                    titulo="Prova do módulo"
                    descricao="Aplicada ao fim do módulo, depois de todas as aulas."
                  />

                  {disciplinaSelecionadaId && (
                    <AvaliacaoPanel
                      scope="disciplina"
                      kind="prova"
                      disciplinaId={disciplinaSelecionadaId}
                      avaliacoes={todas.filter(
                        (a) => a.scope === "disciplina" && a.disciplina_id === disciplinaSelecionadaId,
                      )}
                      titulo="Prova da disciplina"
                      descricao="Aplicada depois de todos os módulos. É ela que libera a disciplina seguinte."
                    />
                  )}

                  <AvaliacaoPanel
                    scope="trilha"
                    kind="prova"
                    avaliacoes={avaliacoesDaTrilha}
                    titulo="Prova final da trilha"
                    descricao="Uma só para toda a Academia — o banco só aceita uma publicada por vez."
                  />
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <div className="mt-6">
        <EntregaveisPanel />
      </div>

      <DisciplinaFormDialog
        open={disciplinaDialogOpen}
        onOpenChange={setDisciplinaDialogOpen}
        disciplina={disciplinaEmEdicao}
        proximaOrdem={(disciplinas ?? []).length}
      />

      <ModuloFormDialog
        open={moduloDialogOpen}
        onOpenChange={setModuloDialogOpen}
        modulo={moduloEmEdicao}
        disciplinaId={disciplinaSelecionadaId}
      />

      {/* Fora do `moduloSelecionado &&`: a capa da disciplina se aplica sem
          nenhum módulo selecionado, e o `alvo` já governa a abertura. */}
      <CapaAulasDialog
        alvo={capaAlvo}
        modulos={todosModulos ?? []}
        onOpenChange={(aberto) => !aberto && setCapaAlvo(null)}
      />

      {moduloSelecionado && (
        <AddAulaDialog
          open={aulaDialogOpen}
          onOpenChange={setAulaDialogOpen}
          moduloId={moduloSelecionado.id}
          moduloTitle={moduloSelecionado.title}
        />
      )}

      {/* Excluir aula. O servidor decide entre apagar e arquivar conforme haja
          progresso de aluno — o texto avisa que o histórico é preservado. */}
      <AlertDialog
        open={!!aulaParaExcluir}
        onOpenChange={(open) => !open && setAulaParaExcluir(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{aulaParaExcluir?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Se algum aluno já assistiu ou concluiu esta aula, ela será arquivada em vez de
              apagada: sai da trilha, mas o histórico e o progresso são preservados. Sem nenhum
              progresso vinculado, a aula é removida de vez.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (aulaParaExcluir) deleteAula.mutate({ aulaId: aulaParaExcluir.id });
                setAulaParaExcluir(null);
              }}
            >
              {deleteAula.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!moduloParaExcluir}
        onOpenChange={(open) => !open && setModuloParaExcluir(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{moduloParaExcluir?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              {moduloParaExcluir?.aulas.length
                ? `Este módulo ainda tem ${moduloParaExcluir.aulas.length} aula(s). Remova ou mova as aulas antes de excluir.`
                : "O módulo será removido. Se houver avaliação, material ou aula arquivada vinculada, ele é arquivado em vez de apagado — sai da trilha e o histórico fica."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={!!moduloParaExcluir?.aulas.length}
              onClick={() => {
                if (moduloParaExcluir) deleteModulo.mutate(moduloParaExcluir.id);
                setModuloParaExcluir(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <EditarAulaDialog
        aula={aulaParaEditar}
        onOpenChange={(aberto) => !aberto && setAulaParaEditar(null)}
      />

      {/* Mover entre módulos por menu. O drag cross-container do dnd-kit é
          bem mais trabalhoso e a RPC move_aula já resolve o caso. */}
      <AlertDialog
        open={!!aulaParaMover}
        onOpenChange={(open) => !open && setAulaParaMover(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mover «{aulaParaMover?.title}»</AlertDialogTitle>
            <AlertDialogDescription>
              Escolha o módulo de destino, de qualquer disciplina. A aula entra no fim
              da lista dele.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Select value={destinoMover} onValueChange={setDestinoMover}>
            <SelectTrigger>
              <SelectValue placeholder="Módulo de destino" />
            </SelectTrigger>
            {/* TODAS as disciplinas, e não só a que está selecionada na tela.
                A lista era `modulos`, que é filtrada por
                `disciplinaSelecionadaId` — daí só dava para mover dentro da
                própria disciplina. A RPC `move_aula` nunca teve essa
                limitação: ela só confere que o módulo destino existe e não está
                arquivado, e renumera a ordem dos dois lados. Era barreira de
                tela, não de banco.

                Agrupado por disciplina de propósito: título de módulo se repete
                entre disciplinas ("Módulo 1" em cada uma), e uma lista corrida
                deixaria o destino ambíguo na hora de escolher. */}
            <SelectContent>
              {(disciplinas ?? []).map((d) => {
                const daDisciplina = (todosModulos ?? []).filter(
                  (m) => m.disciplina_id === d.id && m.id !== aulaParaMover?.modulo_id,
                );
                if (daDisciplina.length === 0) return null;
                return (
                  <SelectGroup key={d.id}>
                    <SelectLabel>{d.title}</SelectLabel>
                    {daDisciplina.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.title}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                );
              })}
            </SelectContent>
          </Select>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={!destinoMover}
              onClick={() => {
                if (aulaParaMover && destinoMover) {
                  moveAula.mutate({
                    aulaId: aulaParaMover.id,
                    targetModuloId: destinoMover,
                  });
                }
                setAulaParaMover(null);
              }}
            >
              Mover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
