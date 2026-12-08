import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

// Mock the five data hooks usePhaseQuests composes. The quest definitions
// (FASE_QUESTS) and ALL_SLOT_IDS are real — we want the actual mapping
// logic under test, just with controlled inputs.
const mocks = vi.hoisted(() => ({
  useActiveCycle: vi.fn(),
  useArtifacts: vi.fn(),
  useCoreMeetings: vi.fn(),
  useLeaderContacts: vi.fn(),
  useOnboardingDocuments: vi.fn(),
}));

vi.mock("@/hooks/core/useCycles", () => ({
  useActiveCycle: mocks.useActiveCycle,
}));
vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifacts: mocks.useArtifacts,
}));
vi.mock("@/hooks/core/useCoreMeetings", () => ({
  useCoreMeetings: mocks.useCoreMeetings,
}));
vi.mock("@/hooks/core/useLeaderContacts", () => ({
  useLeaderContacts: mocks.useLeaderContacts,
}));
// Só a fonte dos documentos é mockada. As regras (docCountsAsFilled,
// tallyDocValidation) vêm de @/lib/core/doc-validation, que o hook importa
// direto — antes o mock reescrevia a regra aqui e o teste passava a exercitar
// a cópia, não o gate.
vi.mock("@/hooks/core/useOnboardingDocuments", () => ({
  useOnboardingDocuments: mocks.useOnboardingDocuments,
}));

import { ALL_SLOT_IDS } from "@/data/core/onboarding-documents";
import { usePhaseQuests } from "../usePhaseQuests";

const TOTAL_REQUIRED = ALL_SLOT_IDS.length;

function setup(opts: {
  lideres_skipped?: boolean;
  artifacts?: Array<{ artifact_type: string; status: string }>;
  meetings?: Array<{
    kind: string;
    status?: string;
    extraction_status?: string;
    leader_contact_id?: string;
  }>;
  leaders?: unknown[];
  docs?: Array<{
    slot: string;
    analysis_status?: string;
    /** Só quando o caso precisa fugir do default (ver `setup`). */
    file_path?: string | null;
  }>;
  /** Sign-off do consultor (20260729140000). Default: já concluído, para os
   * casos que só exercitam a regra de aprovação por slot. */
  imersao_docs_validated_at?: string | null;
  /** Gate da Execução Guiada (20261009120000). */
  execucao_concluida_at?: string | null;
  current_fase?: string;
}) {
  mocks.useActiveCycle.mockReturnValue({
    data: {
      id: "cycle-1",
      lideres_skipped: opts.lideres_skipped ?? false,
      imersao_docs_validated_at:
        opts.imersao_docs_validated_at === undefined
          ? "2026-07-29T12:00:00Z"
          : opts.imersao_docs_validated_at,
      execucao_concluida_at: opts.execucao_concluida_at ?? null,
      current_fase: opts.current_fase ?? "imersao",
    },
    isLoading: false,
  });
  mocks.useArtifacts.mockReturnValue({
    data: opts.artifacts ?? [],
    isLoading: false,
  });
  mocks.useCoreMeetings.mockReturnValue({
    data: opts.meetings ?? [],
    isLoading: false,
  });
  mocks.useLeaderContacts.mockReturnValue({
    data: opts.leaders ?? [],
    isLoading: false,
  });
  // `file_path` espelha o banco em vez de vir de cada caso: linha marker
  // ("não possui"/dispensa) nunca tem arquivo, qualquer outra sempre tem.
  // A regra de validação distingue as duas por esse campo, igual ao gate.
  mocks.useOnboardingDocuments.mockReturnValue({
    data: (opts.docs ?? []).map((d) => ({
      file_path:
        d.analysis_status === "not_available" ? null : `${d.slot}/arquivo.pdf`,
      ...d,
    })),
    isLoading: false,
  });
}

describe("usePhaseQuests — imersao", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps the imersao quests to [termo, entrevista, lideres, entrevista_lideres, docs, docs_validados] done-state", () => {
    setup({
      artifacts: [{ artifact_type: "termo_alinhamento", status: "signed" }],
      meetings: [{ kind: "entrevista_dono", status: "completed" }],
      leaders: [], // no leaders, not skipped → lideres + entrevista_lideres pending
      docs: [{ slot: "dre" }], // partial + não aprovado → docs e validação pendentes
    });

    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const imersao = result.current.quests.imersao;

    expect(imersao.map((q) => q.id)).toEqual([
      "termo",
      "entrevista",
      "lideres",
      "entrevista_lideres",
      "documentos",
      "documentos_validados",
    ]);
    expect(imersao.map((q) => q.done)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it("counts entrevista done when the meeting extraction is ready", () => {
    setup({
      meetings: [{ kind: "entrevista_dono", extraction_status: "ready" }],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const entrevista = result.current.quests.imersao.find(
      (q) => q.id === "entrevista",
    );
    expect(entrevista?.done).toBe(true);
  });

  it("treats lideres as done when lideres_skipped is set", () => {
    setup({ lideres_skipped: true, leaders: [] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const lideres = result.current.quests.imersao.find((q) => q.id === "lideres");
    expect(lideres?.done).toBe(true);
  });

  it("entrevista_lideres: no leaders → pending, no progress counter", () => {
    setup({ leaders: [] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "entrevista_lideres",
    );
    expect(q?.done).toBe(false);
    expect(q?.progress).toBeUndefined();
  });

  it("entrevista_lideres: counts interviewed leaders (extraction ready) as progress", () => {
    setup({
      leaders: [{ id: "l1" }, { id: "l2" }],
      meetings: [
        { kind: "entrevista_lider", leader_contact_id: "l1", extraction_status: "ready" },
        // l2 tem reunião, mas extração ainda não pronta → não conta
        { kind: "entrevista_lider", leader_contact_id: "l2", extraction_status: "processing" },
      ],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "entrevista_lideres",
    );
    expect(q?.progress).toEqual({ done: 1, total: 2 });
    expect(q?.done).toBe(false);
  });

  it("entrevista_lideres: done when every registered leader is interviewed", () => {
    setup({
      leaders: [{ id: "l1" }, { id: "l2" }],
      meetings: [
        { kind: "entrevista_lider", leader_contact_id: "l1", extraction_status: "ready" },
        { kind: "entrevista_lider", leader_contact_id: "l2", extraction_status: "ready" },
      ],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "entrevista_lideres",
    );
    expect(q?.progress).toEqual({ done: 2, total: 2 });
    expect(q?.done).toBe(true);
  });

  it("entrevista_lideres: done (no counter) when lideres_skipped is set", () => {
    setup({ lideres_skipped: true, leaders: [] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "entrevista_lideres",
    );
    expect(q?.done).toBe(true);
    expect(q?.progress).toBeUndefined();
  });

  it("documentos: done quando TODOS os slots são resolvidos (marker inclui)", () => {
    setup({
      // Todo slot enviado; um deles resolvido pela declaração de "não possui".
      docs: ALL_SLOT_IDS.map((slot) =>
        slot === "contratos_pj_clt"
          ? { slot, analysis_status: "not_available" }
          : { slot },
      ),
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    expect(docs?.done).toBe(true);
  });

  it("documentos: slot reprovado conta como resolvido (não pede reenvio)", () => {
    setup({
      // Todos os slots resolvidos, um deles só com um arquivo reprovado.
      docs: ALL_SLOT_IDS.map((slot) =>
        slot === "dre" ? { slot, analysis_status: "rejected" } : { slot },
      ),
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    expect(docs?.done).toBe(true);
  });

  // ─── BRL-341: contador de documentos obrigatórios ───

  it("documentos: contador zerado quando o cliente não enviou nada", () => {
    setup({ docs: [] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    expect(docs?.progress).toEqual({ done: 0, total: TOTAL_REQUIRED });
  });

  it("documentos: contador parcial conta um slot obrigatório por vez", () => {
    setup({ docs: [{ slot: "fluxo_de_caixa" }, { slot: "balanco" }] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    expect(docs?.progress).toEqual({ done: 2, total: TOTAL_REQUIRED });
    expect(docs?.done).toBe(false);
  });

  it("documentos: slot obrigatório com 2 arquivos conta uma vez só", () => {
    setup({
      docs: [
        { slot: "fluxo_de_caixa" },
        { slot: "fluxo_de_caixa" },
        { slot: "balanco" },
      ],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    expect(docs?.progress?.done).toBe(2);
  });

  it("documentos: todo slot conta no contador (sem obrigatório/opcional)", () => {
    setup({ docs: [{ slot: "fluxo_de_caixa" }, { slot: "organograma_empresa" }] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    expect(docs?.progress?.done).toBe(2);
  });

  it("documentos: reprovado e marker 'não possui' incrementam igual", () => {
    setup({
      docs: [
        { slot: "fluxo_de_caixa" },
        { slot: "balanco", analysis_status: "rejected" },
        { slot: "contratos_pj_clt", analysis_status: "not_available" },
      ],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    // Os três resolvem o slot: o reprovado foi avaliado, não devolvido.
    expect(docs?.progress?.done).toBe(3);
  });

  it("documentos: contador bate com o check verde quando tudo é resolvido", () => {
    setup({ docs: ALL_SLOT_IDS.map((slot) => ({ slot })) });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const docs = result.current.quests.imersao.find((q) => q.id === "documentos");
    expect(docs?.progress).toEqual({
      done: TOTAL_REQUIRED,
      total: TOTAL_REQUIRED,
    });
    expect(docs?.done).toBe(true);
  });

  // ─── Validação do consultor (docs_validated) ───

  it("docs_validated: arquivo pendente trava a validação", () => {
    setup({ docs: [{ slot: "dre", analysis_status: "pending" }] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    expect(q?.done).toBe(false);
    expect(q?.progress).toEqual({ done: 0, total: 1 });
  });

  it("docs_validated: arquivo aprovado libera o slot", () => {
    setup({ docs: [{ slot: "dre", analysis_status: "approved" }] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    expect(q?.done).toBe(true);
    expect(q?.progress).toEqual({ done: 1, total: 1 });
  });

  it("docs_validated: marker 'não possui' não exige validação (sem contador)", () => {
    setup({ docs: [{ slot: "dre", analysis_status: "not_available" }] });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    // Nenhum arquivo pra validar → done, sem contador.
    expect(q?.done).toBe(true);
    expect(q?.progress).toBeUndefined();
  });

  it("docs_validated: aprovado e reprovado convivendo no slot — resolvido", () => {
    setup({
      docs: [
        { slot: "dre", analysis_status: "rejected" },
        { slot: "dre", analysis_status: "approved" },
      ],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    expect(q?.done).toBe(true);
    expect(q?.progress).toEqual({ done: 1, total: 1 });
  });

  // O caso da IMOV: 3 arquivos corrompidos, os 3 reprovados. A avaliação está
  // feita — travar aqui seria cobrar do cliente um reenvio que o processo não
  // exige.
  it("docs_validated: slot só com reprovados está resolvido", () => {
    setup({
      docs: [
        { slot: "dre", analysis_status: "approved" },
        { slot: "dashboards_indicadores", analysis_status: "rejected" },
        { slot: "dashboards_indicadores", analysis_status: "rejected" },
        { slot: "dashboards_indicadores", analysis_status: "rejected" },
      ],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    expect(q?.done).toBe(true);
    expect(q?.progress).toEqual({ done: 2, total: 2 });
  });

  it("docs_validated: um aprovado + um pendente ainda trava", () => {
    setup({
      docs: [
        { slot: "dre", analysis_status: "approved" },
        { slot: "balanco", analysis_status: "pending" },
      ],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    expect(q?.done).toBe(false);
    expect(q?.progress).toEqual({ done: 1, total: 2 });
  });

  // O sign-off explícito do consultor (imersao_docs_validated_at) é o último
  // critério: aprovar tudo não fecha mais a etapa sozinho.
  it("docs_validated: tudo aprovado mas sem o 'concluir validação' não fecha", () => {
    setup({
      docs: [{ slot: "dre", analysis_status: "approved" }],
      imersao_docs_validated_at: null,
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    expect(q?.done).toBe(false);
    // O contador segue mostrando que os arquivos estão aprovados — o que falta
    // é o clique, não a aprovação.
    expect(q?.progress).toEqual({ done: 1, total: 1 });
  });

  it("docs_validated: sem arquivo nenhum, só o sign-off fecha a etapa", () => {
    setup({
      docs: [{ slot: "dre", analysis_status: "not_available" }],
      imersao_docs_validated_at: null,
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const q = result.current.quests.imersao.find(
      (q) => q.id === "documentos_validados",
    );
    // Nada a validar, mas a etapa só fecha quando o consultor confirma —
    // e ele CONSEGUE confirmar (core-conclude-doc-validation aceita zero
    // arquivos), senão o ciclo ficaria preso na Imersão.
    expect(q?.done).toBe(false);
  });

  it("quests sem contador não ganham progress", () => {
    setup({});
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    const termo = result.current.quests.imersao.find((q) => q.id === "termo");
    expect(termo?.progress).toBeUndefined();
  });

  it("derives later-phase quests from signed artifacts", () => {
    setup({
      artifacts: [{ artifact_type: "mapa_decisao", status: "signed" }],
    });
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    expect(result.current.quests.priorizacao[0].done).toBe(true);
    expect(result.current.quests.arquitetura[0].done).toBe(false);
  });
});

describe("usePhaseQuests — execução guiada", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const execucao = (opts: Parameters<typeof setup>[0]) => {
    setup(opts);
    const { result } = renderHook(() => usePhaseQuests("eng-1"));
    return result.current.quests.execucao_guiada;
  };

  it("o gate é a conclusão do consultor: relatório e checkpoint assinados não bastam", () => {
    const quests = execucao({
      current_fase: "execucao_guiada",
      artifacts: [
        { artifact_type: "relatorio_evolucao_report", status: "signed" },
        { artifact_type: "checkpoint_mes3", status: "signed" },
      ],
    });
    expect(quests.map((q) => q.id)).toEqual(["execucao_concluida"]);
    expect(quests[0].done).toBe(false);
  });

  it("fica feita quando o consultor conclui", () => {
    const quests = execucao({
      current_fase: "execucao_guiada",
      execucao_concluida_at: "2026-10-09T12:00:00Z",
    });
    expect(quests[0].done).toBe(true);
  });

  it("ciclo que já chegou à Consolidação sem a data (legado) conta como feita", () => {
    const quests = execucao({ current_fase: "consolidacao" });
    expect(quests[0].done).toBe(true);
  });
});
