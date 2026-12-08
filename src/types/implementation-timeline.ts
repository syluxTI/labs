// =============================================
// CRONOGRAMA DE IMPLEMENTACAO — Phase structure
// =============================================

export interface TimelineCapaSection {
  empresa: string;
  data?: string; // deprecated — kept for backwards compat with existing reports
  subtitulo: string;
}

export interface FaseImplementacao {
  fase: number;
  nome: string;
  periodo: string; // "Mes X-X"
  objetivo: string;
  execucoes: string[]; // list of actions
  resultado_esperado: string;
}

export interface VisaoFinalItem {
  periodo: string;
  estrutura: string;
}

export interface VisaoFinal {
  itens: VisaoFinalItem[];
  frase_final: string;
}

export interface ImplementationTimelineData {
  capa: TimelineCapaSection;
  fases: FaseImplementacao[];
  visao_final: VisaoFinal;
}

export interface ImplementationTimeline {
  version: number;
  generated_at: string;
  model: string;
  report: ImplementationTimelineData;
}

/** Um arquivo de prova anexado pelo cliente (caminho no bucket diagnostic-materials). */
export interface EvidenceFileRef {
  url: string;
  name: string;
}

export interface KpiEvidence {
  completed: boolean;
  description?: string;
  /** Lista de anexos (BRL-152 — múltiplos arquivos, até 10). */
  files?: EvidenceFileRef[];
  /** Retrocompat: primeiro arquivo. Evidências antigas (1 arquivo) só têm estes campos. */
  file_url?: string;
  file_name?: string;
  completed_at?: string;
}

/** Maps fase number (as string) → array of evidence objects for each execucao item */
export type PlanningProgress = Record<string, (boolean | KpiEvidence)[]>;

// =============================================
// FERRAMENTAS / MATERIAIS por ação (BRL-66)
// =============================================

/**
 * Material que o consultor anexa a uma ação de execução do cronograma, exibido para o
 * cliente na página de Planejamento.
 * - "trilha_aula": vídeo-aula da plataforma (Panda) que toca embutido inline.
 * - "link": vídeo da internet ou qualquer outro exemplo de ferramenta (URL externa).
 * - "documento": arquivo enviado pelo consultor (bucket diagnostic-materials), baixável (BRL-152).
 */
export interface PlanningActionTool {
  tipo: "trilha_aula" | "link" | "documento";
  title: string;
  /** tipo === "trilha_aula" — id da aula em vanguard.trilha_aulas (habilita tracking de progresso) */
  aula_id?: string;
  /** tipo === "trilha_aula" — snapshot da URL de embed do Panda para render sem refetch */
  panda_video_url?: string;
  /** tipo === "link" — URL externa */
  url?: string;
  /** tipo === "documento" — caminho do arquivo no bucket diagnostic-materials */
  path?: string;
  /** tipo === "documento" — MIME type / tamanho (opcional, p/ exibição) */
  file_type?: string;
  file_size?: number;
  /** observação livre do consultor */
  description?: string;
}

/** Maps faseIndex (string) → actionIndex (string) → ferramentas anexadas àquela ação. */
export type PlanningTools = Record<string, Record<string, PlanningActionTool[]>>;
