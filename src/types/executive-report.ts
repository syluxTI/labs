// =============================================
// RELATÓRIO EXECUTIVO — Narrative structure
// =============================================

export interface ExecCapaSection {
  empresa: string;
  data: string;
  subtitulo: string;
}

export interface ExecutiveReportData {
  capa: ExecCapaSection;
  paragrafos: string[]; // 10-16 continuous paragraphs
}

export interface ExecutiveReport {
  version: number;
  generated_at: string;
  model: string;
  report: ExecutiveReportData;
}
