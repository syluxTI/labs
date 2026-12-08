import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Copy, Loader2, Pencil, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  BarraDeProporcao,
  Cartao,
  EstadoVazio,
  Grade,
  LinhaDeDado,
  MedidorEmArco,
  MicroMeta,
  Pilula,
  Secao,
  Sobrancelha,
  TituloDaPagina,
  Valor,
} from "@/components/talentos/ds";
import { Campo, GradeDeCampos } from "@/components/talentos/CampoDeFormulario";
import { DialogoDeCandidato } from "@/components/talentos/DialogoDeCandidato";
import { SkeletonCards, SkeletonLines } from "@/components/shared/Skeletons";
import { useCandidato, useParecer, useSalvarParecer } from "@/hooks/talentos/useCandidatos";
import { useVaga } from "@/hooks/talentos/useVagas";
import { PILARES, type PilarId } from "@/data/talentos/metodologia";
import { REQUISITOS_ELIMINATORIOS_PADRAO } from "@/data/talentos/metodologia";
import { calcularAvaliacao, listarPilaresReprovados } from "@/lib/talentos/pilares";
import {
  gerarTextoDoParecer,
  temEliminatorioReprovado,
  type DadosDoParecer,
  type RequisitoDoParecer,
  type RespostaDeRequisito,
} from "@/lib/talentos/parecer";
import {
  formatarData,
  formatarDias,
  formatarNota,
  partesDeNota,
} from "@/lib/talentos/formato";
import { ROTULO_COMPLEXIDADE, type Complexidade } from "@/lib/talentos/prazos";
import { ROTULO_ETAPA_DO_CANDIDATO, type EtapaDoCandidato } from "@/data/talentos/listas";
import type { TalentosCandidato } from "@/integrations/supabase/talentos-types";

const TOM: Record<string, "bom" | "frio" | "quente" | "alerta"> = {
  good: "bom",
  neutral: "frio",
  warn: "quente",
  bad: "alerta",
};

const FAIXAS_DO_PILAR = [
  { ate: 60, cor: "var(--tal-alert)" },
  { ate: 70, cor: "var(--tal-warm)" },
  { ate: 84, cor: "var(--tal-slate)" },
  { ate: 100, cor: "#1e7a4b" },
];

interface RascunhoDoParecer {
  requisitos: RequisitoDoParecer[];
  evidencias: Record<PilarId, string[]>;
  riscos: string;
  pontosAValidar: string;
  proximosPassos: string;
  rodada: string;
}

function rascunhoVazio(): RascunhoDoParecer {
  return {
    requisitos: REQUISITOS_ELIMINATORIOS_PADRAO.map((rotulo) => ({
      rotulo,
      exigencia: "",
      atende: "N/A" as RespostaDeRequisito,
    })),
    evidencias: { comportamental: ["", ""], fit_cultural: ["", ""], tecnica: ["", ""] },
    riscos: "",
    pontosAValidar: "",
    proximosPassos: "",
    rodada: "1ª rodada",
  };
}

export default function TalentosCandidatoDetalhe() {
  const { candidatoId } = useParams<{ candidatoId: string }>();
  const navigate = useNavigate();
  const { data: candidato, isLoading } = useCandidato(candidatoId);
  const { data: vaga } = useVaga(candidato?.vaga_id);
  const { data: parecer, isLoading: carregandoParecer } = useParecer(candidatoId);
  const salvarParecer = useSalvarParecer();
  const [rascunho, setRascunho] = useState<RascunhoDoParecer>(rascunhoVazio);
  const [editando, setEditando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!parecer) return;
    const base = rascunhoVazio();
    setRascunho({
      requisitos:
        Array.isArray(parecer.requisitos) && parecer.requisitos.length > 0
          ? (parecer.requisitos as RequisitoDoParecer[])
          : base.requisitos,
      evidencias: {
        comportamental: parecer.evidencias?.comportamental ?? base.evidencias.comportamental,
        fit_cultural: parecer.evidencias?.fit_cultural ?? base.evidencias.fit_cultural,
        tecnica: parecer.evidencias?.tecnica ?? base.evidencias.tecnica,
      },
      riscos: parecer.riscos ?? "",
      pontosAValidar: parecer.pontos_a_validar ?? "",
      proximosPassos: parecer.proximos_passos ?? "",
      rodada: parecer.rodada ?? base.rodada,
    });
  }, [parecer]);

  const avaliacao = useMemo(() => {
    if (!candidato) return null;
    return calcularAvaliacao(
      {
        comportamental: candidato.nota_comportamental,
        fit_cultural: candidato.nota_fit_cultural,
        tecnica: candidato.nota_tecnica,
      },
      {
        peso_comportamental: candidato.peso_comportamental,
        peso_fit_cultural: candidato.peso_fit_cultural,
        peso_tecnica: candidato.peso_tecnica,
      },
      { eliminatorioReprovado: temEliminatorioReprovado(rascunho.requisitos) },
    );
  }, [candidato, rascunho.requisitos]);

  const dadosDoParecer: DadosDoParecer | null = useMemo(() => {
    if (!candidato) return null;
    return {
      cliente: candidato.cliente_nome,
      vaga: candidato.vaga_cargo,
      familiaNome: candidato.familia_nome,
      complexidade: ROTULO_COMPLEXIDADE[candidato.complexidade as Complexidade],
      consultora: candidato.consultora_nome ?? "",
      data: new Date().toISOString().slice(0, 10),
      rodada: rascunho.rodada,
      candidato: candidato.nome,
      fonte: candidato.fonte ?? "",
      pretensao: [candidato.pretensao, candidato.disponibilidade]
        .filter(Boolean)
        .join(" · "),
      requisitos: rascunho.requisitos,
      notas: {
        comportamental: candidato.nota_comportamental,
        fit_cultural: candidato.nota_fit_cultural,
        tecnica: candidato.nota_tecnica,
      },
      evidencias: rascunho.evidencias,
      riscos: rascunho.riscos,
      pontosAValidar: rascunho.pontosAValidar,
      proximosPassos: rascunho.proximosPassos,
    };
  }, [candidato, rascunho]);

  const texto = useMemo(() => {
    if (!dadosDoParecer || !candidato) return "";
    return gerarTextoDoParecer(dadosDoParecer, {
      peso_comportamental: candidato.peso_comportamental,
      peso_fit_cultural: candidato.peso_fit_cultural,
      peso_tecnica: candidato.peso_tecnica,
    });
  }, [dadosDoParecer, candidato]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonLines lines={2} className="max-w-md" label="Carregando o candidato" />
        <SkeletonCards count={3} columns={3} cardClassName="h-40 rounded-[26px]" />
      </div>
    );
  }

  if (!candidato) {
    return (
      <EstadoVazio
        titulo="Candidato não encontrado"
        descricao="Ele pode ter sido excluído ou você não tem acesso a ele."
        acao={
          <Button variant="ghost" onClick={() => navigate("/talentos/candidatos")}>
            Voltar para a lista
          </Button>
        }
      />
    );
  }

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
    }
  };

  const gravar = async () => {
    await salvarParecer.mutateAsync({
      candidato_id: candidato.id,
      rodada: rascunho.rodada,
      requisitos: rascunho.requisitos,
      evidencias: rascunho.evidencias,
      riscos: rascunho.riscos || null,
      pontos_a_validar: rascunho.pontosAValidar || null,
      proximos_passos: rascunho.proximosPassos || null,
      texto,
    });
  };

  const atualizarRequisito = (indice: number, parcial: Partial<RequisitoDoParecer>) =>
    setRascunho((r) => ({
      ...r,
      requisitos: r.requisitos.map((req, i) => (i === indice ? { ...req, ...parcial } : req)),
    }));

  const atualizarEvidencia = (pilar: PilarId, indice: number, valor: string) =>
    setRascunho((r) => ({
      ...r,
      evidencias: {
        ...r.evidencias,
        [pilar]: r.evidencias[pilar].map((e, i) => (i === indice ? valor : e)),
      },
    }));

  const notaPorPilar: Record<PilarId, number | null> = {
    comportamental: candidato.nota_comportamental,
    fit_cultural: candidato.nota_fit_cultural,
    tecnica: candidato.nota_tecnica,
  };
  const pesoPorPilar: Record<PilarId, number> = {
    comportamental: candidato.peso_comportamental,
    fit_cultural: candidato.peso_fit_cultural,
    tecnica: candidato.peso_tecnica,
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/talentos/candidatos"
          className="inline-flex items-center gap-1.5 text-[0.8125rem] text-[var(--tal-ink-2)] hover:text-[var(--tal-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Candidatos
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Sobrancelha>
            {candidato.vaga_codigo} · {candidato.vaga_cargo} · {candidato.cliente_nome}
          </Sobrancelha>
          <TituloDaPagina className="mt-1">{candidato.nome}</TituloDaPagina>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Pilula tom="escuro">
              {ROTULO_ETAPA_DO_CANDIDATO[candidato.etapa as EtapaDoCandidato]}
            </Pilula>
            <Pilula>{candidato.fonte ?? "fonte não informada"}</Pilula>
            <Pilula>{candidato.familia_nome}</Pilula>
            {candidato.consentimento_lgpd ? (
              <Pilula tom="bom">consentimento LGPD</Pilula>
            ) : (
              <Pilula tom="quente">sem consentimento</Pilula>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditando(true)}>
            <Pencil className="mr-1.5 h-4 w-4" />
            Editar candidato
          </Button>
          <Button onClick={gravar} disabled={salvarParecer.isPending}>
            {salvarParecer.isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Salvar parecer
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Grade colunas={3}>
          {PILARES.map((pilar) => {
            const nota = notaPorPilar[pilar.id];
            const reprovado = nota !== null && nota < 3;
            return (
              <Cartao key={pilar.id}>
                <div className="flex items-start justify-between gap-2">
                  <Sobrancelha>Pilar {pilar.ordem}</Sobrancelha>
                  <Pilula tom={reprovado ? "alerta" : nota === null ? "neutro" : "bom"}>
                    peso {pesoPorPilar[pilar.id]}
                  </Pilula>
                </div>
                <h3 className="mt-1 text-[0.9375rem] font-semibold">{pilar.nome}</h3>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <Valor partes={partesDeNota(nota, 0)} />
                  <MedidorEmArco
                    valor={nota === null ? null : (nota / 5) * 100}
                    faixas={FAIXAS_DO_PILAR}
                    tamanho={92}
                    rotuloAcessivel={`${pilar.nome}: nota ${nota ?? "sem nota"} de 5`}
                  />
                </div>
                <BarraDeProporcao
                  className="mt-2"
                  valor={nota === null ? 0 : (nota / 5) * 100}
                  meta={60}
                  rotuloAcessivel={`${pilar.nome} contra a nota mínima de 3`}
                />
                <MicroMeta className="mt-2">{pilar.avalia}</MicroMeta>
              </Cartao>
            );
          })}
        </Grade>

        <div className="space-y-3">
          <Cartao className="tal-brilho-quente relative overflow-hidden">
            <div className="relative">
              <Sobrancelha>Resultado</Sobrancelha>
              {avaliacao?.completa || avaliacao?.recomendacao === "eliminado" ? (
                <>
                  <div className="mt-2">
                    <Valor partes={partesDeNota(avaliacao.notaFinal, 2)} tamanho="score" />
                  </div>
                  <MicroMeta className="mt-1">
                    {avaliacao.memoriaDeCalculo ?? "requisito eliminatório não atendido"}
                  </MicroMeta>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Pilula tom={TOM[avaliacao.tom]}>{avaliacao.rotulo}</Pilula>
                    {avaliacao.aderencia !== null && (
                      <span className="tal-tabular text-[0.75rem] text-[var(--tal-ink-2)]">
                        aderência {Math.round(avaliacao.aderencia * 100)}%
                      </span>
                    )}
                  </div>
                  {avaliacao.pilaresReprovados.length > 0 && (
                    <MicroMeta className="mt-2">
                      Reprovado em {listarPilaresReprovados(avaliacao.pilaresReprovados)}: não é
                      apresentado ao cliente. A consultora registra o motivo e dá a devolutiva.
                    </MicroMeta>
                  )}
                </>
              ) : (
                <MicroMeta className="mt-2">
                  Informe as três notas de 1 a 5 em Editar candidato para ver a nota final e a
                  recomendação.
                </MicroMeta>
              )}
            </div>
          </Cartao>

          <Cartao>
            <Sobrancelha>Tempos do processo</Sobrancelha>
            <div className="mt-2">
              <LinhaDeDado rotulo="Entrada">{formatarData(candidato.data_entrada)}</LinhaDeDado>
              <LinhaDeDado rotulo="Entrada até triagem">
                {formatarDias(candidato.dias_ate_triagem)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Triagem até entrevista">
                {formatarDias(candidato.dias_ate_entrevista)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Resposta do cliente">
                {formatarDias(candidato.dias_resposta_cliente)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Time-to-hire">
                {formatarDias(candidato.time_to_hire)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Feedback">
                {candidato.feedback_dado_em ? formatarData(candidato.feedback_dado_em) : "pendente"}
              </LinhaDeDado>
            </div>
          </Cartao>
        </div>
      </div>

      <Secao
        titulo="Parecer para o cliente"
        descricao="Nota por pilar, duas evidências por pilar, riscos, recomendação e pontos a validar na entrevista do cliente. A nota exige evidência observada, não impressão."
      >
        {carregandoParecer ? (
          <Cartao>
            <SkeletonLines lines={4} label="Carregando o parecer" />
          </Cartao>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="space-y-3">
              <Cartao>
                <Sobrancelha>Requisitos eliminatórios</Sobrancelha>
                <MicroMeta className="mt-1">
                  Requisito ausente encerra a avaliação: o candidato não recebe nota nos pilares
                  nem é apresentado.
                </MicroMeta>
                <div className="mt-3 space-y-2.5">
                  {rascunho.requisitos.map((requisito, i) => (
                    <div
                      key={requisito.rotulo}
                      className="grid gap-2 sm:grid-cols-[120px_1fr_88px] sm:items-center"
                    >
                      <span className="text-[0.75rem] font-medium">{requisito.rotulo}</span>
                      <Input
                        value={requisito.exigencia}
                        placeholder="O que a vaga exige"
                        aria-label={`Exigência de ${requisito.rotulo}`}
                        onChange={(e) => atualizarRequisito(i, { exigencia: e.target.value })}
                        className="h-9 text-[0.8125rem]"
                      />
                      <select
                        aria-label={`Atende ${requisito.rotulo}`}
                        value={requisito.atende}
                        onChange={(e) =>
                          atualizarRequisito(i, {
                            atende: e.target.value as RespostaDeRequisito,
                          })
                        }
                        className="h-9 rounded-md border border-[var(--tal-hairline)] bg-white px-2 text-[0.8125rem]"
                      >
                        <option value="N/A">N/A</option>
                        <option value="Sim">Sim</option>
                        <option value="Não">Não</option>
                      </select>
                    </div>
                  ))}
                </div>
              </Cartao>

              {PILARES.map((pilar) => (
                <Cartao key={pilar.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <Sobrancelha>{pilar.nome}</Sobrancelha>
                    <span className="tal-tabular text-[0.8125rem] font-medium">
                      nota {notaPorPilar[pilar.id] ?? "–"}
                    </span>
                  </div>
                  <MicroMeta className="mt-1">{pilar.instrumentos}</MicroMeta>
                  <GradeDeCampos colunas={1} className="mt-3">
                    {[0, 1].map((i) => (
                      <Campo
                        key={i}
                        id={`evidencia-${pilar.id}-${i}`}
                        rotulo={`Evidência ${i + 1}`}
                      >
                        <Textarea
                          id={`evidencia-${pilar.id}-${i}`}
                          rows={3}
                          value={rascunho.evidencias[pilar.id][i] ?? ""}
                          onChange={(e) => atualizarEvidencia(pilar.id, i, e.target.value)}
                        />
                      </Campo>
                    ))}
                  </GradeDeCampos>
                </Cartao>
              ))}

              <Cartao>
                <Sobrancelha>Riscos, validação e próximos passos</Sobrancelha>
                <GradeDeCampos colunas={1} className="mt-3">
                  <Campo id="parecer-rodada" rotulo="Rodada e posição">
                    <Input
                      id="parecer-rodada"
                      value={rascunho.rodada}
                      onChange={(e) => setRascunho((r) => ({ ...r, rodada: e.target.value }))}
                      className="h-9 text-[0.8125rem]"
                    />
                  </Campo>
                  <Campo
                    id="parecer-riscos"
                    rotulo="Riscos e ressalvas"
                    dica="Uma por linha"
                  >
                    <Textarea
                      id="parecer-riscos"
                      rows={4}
                      value={rascunho.riscos}
                      onChange={(e) => setRascunho((r) => ({ ...r, riscos: e.target.value }))}
                    />
                  </Campo>
                  <Campo
                    id="parecer-validar"
                    rotulo="Pontos a validar na entrevista com o cliente"
                    dica="Um por linha"
                  >
                    <Textarea
                      id="parecer-validar"
                      rows={4}
                      value={rascunho.pontosAValidar}
                      onChange={(e) =>
                        setRascunho((r) => ({ ...r, pontosAValidar: e.target.value }))
                      }
                    />
                  </Campo>
                  <Campo id="parecer-proximos" rotulo="Próximos passos" dica="Um por linha">
                    <Textarea
                      id="parecer-proximos"
                      rows={4}
                      value={rascunho.proximosPassos}
                      onChange={(e) =>
                        setRascunho((r) => ({ ...r, proximosPassos: e.target.value }))
                      }
                    />
                  </Campo>
                </GradeDeCampos>
              </Cartao>
            </div>

            <Cartao superficie="escuro" className="flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Sobrancelha className="text-white/60">Parecer gerado</Sobrancelha>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={copiar}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/25 px-3 text-[0.75rem] text-white hover:bg-white/10"
                  >
                    {copiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiado ? "Copiado" : "Copiar"}
                  </button>
                </div>
              </div>
              {avaliacao && (avaliacao.completa || avaliacao.recomendacao === "eliminado") && (
                <p className="mt-3 text-[0.75rem] text-white/70">
                  {avaliacao.rotulo}
                  {avaliacao.notaFinal !== null &&
                    ` · nota final ${formatarNota(avaliacao.notaFinal)} · aderência ${Math.round((avaliacao.aderencia ?? 0) * 100)}%`}
                </p>
              )}
              <pre className="tal-tabular mt-3 flex-1 overflow-auto whitespace-pre-wrap break-words rounded-[var(--tal-radius-inner)] bg-black/35 p-3 text-[0.75rem] leading-relaxed text-white/90">
                {texto}
              </pre>
            </Cartao>
          </div>
        )}
      </Secao>

      {vaga && (
        <DialogoDeCandidato
          aberto={editando}
          vaga={vaga}
          candidato={candidato as TalentosCandidato}
          onFechar={() => setEditando(false)}
        />
      )}
    </div>
  );
}
