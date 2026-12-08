import { useCallback, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  Building2,
  BarChart3,
  AlertTriangle,
  Calendar,
  Target,
  FileText,
  Eye,
  Crosshair,
  ShieldAlert,
  Stethoscope,
  TrendingUp,
  Lightbulb,
} from "lucide-react";
import type { Insight360Report } from "@/types/devolutiva";
import {
  SectionSlide,
  Callout,
  RankingBarsWeb,
  GanttTimelineWeb,
  RadarBarsWeb,
  GroupedBarsWeb,
  RiskBarsWeb,
  STATUS_COLORS,
  STATUS_LABELS,
} from "./report-primitives";

// ── Editable primitives ──────────────────────────────────────────

function EditableText({
  value,
  onChange,
  multiline = false,
  readOnly = false,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  readOnly?: boolean;
  className?: string;
}) {
  const safeValue = value ?? "";
  const ref = useRef<HTMLTextAreaElement>(null);

  // Auto-size textarea to fit content — runs on value change and initial mount
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [safeValue]);

  return (
    <textarea
      ref={ref}
      value={safeValue}
      onChange={(e) => onChange(e.target.value)}
      readOnly={readOnly}
      rows={1}
      className={cn(
        "w-full bg-transparent border border-transparent rounded px-1 -mx-1 select-text resize-none overflow-hidden",
        readOnly
          ? "cursor-default"
          : "hover:border-dashed hover:border-[var(--ba-text-light)] focus:border-[var(--ba-bordeaux)] focus:outline-none focus:ring-0",
        className,
      )}
    />
  );
}

// ── Main Component ───────────────────────────────────────────────

interface EditableReportRendererProps {
  report: Insight360Report;
  onChange: (report: Insight360Report) => void;
  readOnly?: boolean;
}

export function EditableReportRenderer({ report, onChange, readOnly = false }: EditableReportRendererProps) {
  const r = report;

  const update = useCallback(
    (updater: (draft: Insight360Report) => void) => {
      const draft = structuredClone(report);
      updater(draft);
      onChange(draft);
    },
    [report, onChange],
  );

  return (
    <div
      className="space-y-8 select-none"
      onKeyDown={(e) => {
        if (
          e.key === "Backspace" &&
          !(e.target instanceof HTMLInputElement) &&
          !(e.target instanceof HTMLTextAreaElement)
        ) {
          e.preventDefault();
        }
      }}
    >
      {/* 1. CAPA */}
      <SectionSlide title={r.capa.subtitulo} delay={0}>
        <div className="text-center py-2">
          <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-widest mb-2">
            {r.capa.marca}
          </p>
          <h3 className="text-xl font-bold text-[var(--ba-bordeaux)]">{r.capa.empresa}</h3>
          <div className="mt-4 inline-flex flex-col items-center gap-1">
            <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-widest">Data do Documento</p>
            <input
              type="date"
              value={(r.capa.data || "").slice(0, 10)}
              onChange={(e) => update((d) => { d.capa.data = e.target.value; })}
              disabled={readOnly}
              className="text-sm font-medium text-[var(--ba-text-dark)] bg-transparent border border-[var(--ba-border)] rounded px-2 py-1 focus:border-[var(--ba-bordeaux)] focus:outline-none disabled:cursor-default"
            />
            <p className="text-[10px] text-[var(--ba-text-light)]">
              Define o ano exibido na capa e na lateral "Objetivos" do PDF
            </p>
          </div>
        </div>
      </SectionSlide>

      {/* 2. PERFIL DA EMPRESA */}
      <SectionSlide title="Perfil da Empresa" icon={Building2} delay={0}>
        <EditableText readOnly={readOnly}
          value={r.perfil_empresa.descricao}
          onChange={(v) => update((d) => { d.perfil_empresa.descricao = v; })}
          multiline
          className="text-sm text-[var(--ba-text-med)] leading-relaxed mb-4"
        />

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
          {([
            ["Proprietario", "proprietario"],
            ["Faturamento Medio", "faturamento_medio"],
            ["Segmento", "segmento"],
            ["Momento Estrategico", "momento_estrategico"],
            ["Localizacao", "localizacao"],
          ] as const).map(([label, key]) => (
            <div key={label} className="border-l-2 border-[var(--ba-border)] pl-3 py-1">
              <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-wide">{label}</p>
              <EditableText readOnly={readOnly}
                value={r.perfil_empresa[key] || ""}
                onChange={(v) => update((d) => { (d.perfil_empresa as any)[key] = v; })}
                className="text-sm font-medium text-[var(--ba-text-dark)]"
              />
            </div>
          ))}
          <div className="border-l-2 border-[var(--ba-border)] pl-3 py-1">
            <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-wide">Classificacao Geral</p>
            <span
              className="inline-block text-xs font-bold px-2 py-0.5 rounded mt-0.5"
              style={{
                backgroundColor: r.perfil_empresa.classificacao_nivel === "critico" || r.perfil_empresa.classificacao_nivel === "fragilidade_relevante"
                  ? "rgba(147, 0, 14, 0.1)" : "rgba(104, 104, 104, 0.1)",
                color: r.perfil_empresa.classificacao_nivel === "critico" || r.perfil_empresa.classificacao_nivel === "fragilidade_relevante"
                  ? "#93000E" : "#686868",
              }}
            >
              {r.perfil_empresa.classificacao_geral}
            </span>
          </div>
        </div>

        <Callout style={{ borderLeftColor: "#686868" }}>
          <EditableText readOnly={readOnly}
            value={r.perfil_empresa.citacao}
            onChange={(v) => update((d) => { d.perfil_empresa.citacao = v; })}
            multiline
            className="text-sm italic text-[var(--ba-text-med)]"
          />
        </Callout>
      </SectionSlide>

      {/* 3. RESUMO EXECUTIVO */}
      <SectionSlide title="Resumo Executivo" icon={FileText} delay={0}>
        <EditableText readOnly={readOnly}
          value={r.resumo_executivo.titulo}
          onChange={(v) => update((d) => { d.resumo_executivo.titulo = v; })}
          className="text-lg font-bold text-[var(--ba-text-dark)] mb-2"
        />
        <EditableText readOnly={readOnly}
          value={r.resumo_executivo.descricao}
          onChange={(v) => update((d) => { d.resumo_executivo.descricao = v; })}
          multiline
          className="text-sm text-[var(--ba-text-med)] leading-relaxed mb-4"
        />

        <div className="space-y-3 mb-4">
          {r.resumo_executivo.pontos_chave.map((ponto, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="text-2xl font-bold text-[var(--ba-text-light)]/40 tabular-nums w-8 text-center shrink-0 leading-none pt-1">
                {i + 1}
              </span>
              <EditableText readOnly={readOnly}
                value={ponto}
                onChange={(v) => update((d) => { d.resumo_executivo.pontos_chave[i] = v; })}
                multiline
                className="text-sm text-[var(--ba-text-med)] leading-relaxed pt-1"
              />
            </div>
          ))}
        </div>

        <div className="bg-[var(--ba-bordeaux)] rounded-lg p-4 text-center">
          <p className="text-[10px] text-white/60 uppercase tracking-wide mb-1">Nota Media Geral</p>
          <p className="text-3xl font-bold text-white tabular-nums">
            {typeof r.resumo_executivo.nota_media_geral === "number"
              ? r.resumo_executivo.nota_media_geral.toFixed(2)
              : r.resumo_executivo.nota_media_geral}
          </p>
        </div>
      </SectionSlide>

      {/* 4. PRIORIZACAO MATEMATICA — read-only table */}
      <SectionSlide title="Priorizacao Matematica" icon={TrendingUp} delay={0}>
        <div className="bg-[#fafafa] rounded-lg p-3 border border-[var(--ba-border)] text-center mb-4">
          <p className="text-xs text-[var(--ba-text-med)] font-mono">Indice = (5 - Nota Atual) x Peso</p>
        </div>

        <div className="rounded-lg overflow-hidden border border-[var(--ba-border)] mb-4">
          <div className="flex bg-[var(--ba-bordeaux)] text-white text-[10px] font-bold uppercase tracking-wider">
            <div className="flex-[2] px-3 py-2">Area</div>
            <div className="flex-1 px-2 py-2 text-center">Maturidade</div>
            <div className="flex-1 px-2 py-2 text-center">Status</div>
            <div className="flex-[0.7] px-2 py-2 text-center">Peso</div>
            <div className="flex-[0.7] px-2 py-2 text-center">GAP</div>
            <div className="flex-[0.7] px-2 py-2 text-center">Indice</div>
            <div className="flex-[0.5] px-2 py-2 text-center">#</div>
          </div>
          {r.priorizacao_matematica.tabela.map((linha, i) => {
            const sc = STATUS_COLORS[linha.status] || { bg: "#686868", text: "#ffffff" };
            return (
              <div key={i} className="flex items-center border-b border-[var(--ba-border)] last:border-b-0">
                <div className="flex-[2] px-3 py-2 text-xs font-medium text-[var(--ba-text-dark)]">{linha.area}</div>
                <div className="flex-1 px-2 py-2 text-xs text-center tabular-nums text-[var(--ba-text-dark)]">
                  {typeof linha.maturidade === "number" ? linha.maturidade.toFixed(2) : linha.maturidade}
                </div>
                <div className="flex-1 px-2 py-2 text-center">
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: sc.bg, color: sc.text }}>
                    {STATUS_LABELS[linha.status] || linha.status}
                  </span>
                </div>
                <div className="flex-[0.7] px-2 py-2 text-xs text-center tabular-nums text-[var(--ba-text-dark)]">{linha.peso}</div>
                <div className="flex-[0.7] px-2 py-2 text-xs text-center tabular-nums text-[var(--ba-bordeaux)] font-semibold">
                  {typeof linha.gap === "number" ? linha.gap.toFixed(2) : linha.gap}
                </div>
                <div className="flex-[0.7] px-2 py-2 text-xs text-center tabular-nums font-bold text-[var(--ba-text-dark)]">
                  {typeof linha.indice === "number" ? linha.indice.toFixed(2) : linha.indice}
                </div>
                <div className="flex-[0.5] px-2 py-2 text-xs text-center font-bold text-[var(--ba-text-light)]">{linha.ranking}</div>
              </div>
            );
          })}
        </div>

        <div className="bg-[var(--ba-bordeaux)] rounded-lg p-3 flex flex-col gap-1">
          <span className="text-white/80 text-xs font-bold tabular-nums">
            Foco Estrategico — Indice {typeof r.priorizacao_matematica.foco_estrategico_indice === "number"
              ? r.priorizacao_matematica.foco_estrategico_indice.toFixed(2)
              : r.priorizacao_matematica.foco_estrategico_indice}
          </span>
          <p className="text-sm font-bold text-white leading-snug break-words">
            {r.priorizacao_matematica.foco_estrategico}
          </p>
        </div>
      </SectionSlide>

      {/* 5. RANKING DE URGENCIA */}
      <SectionSlide title="Ranking de Urgencia" icon={BarChart3} delay={0}>
        <EditableText readOnly={readOnly}
          value={r.ranking_urgencia.descricao}
          onChange={(v) => update((d) => { d.ranking_urgencia.descricao = v; })}
          multiline
          className="text-sm text-[var(--ba-text-med)] leading-relaxed mb-4"
        />
        <RankingBarsWeb items={r.ranking_urgencia.ranking.map((item) => ({ area: item.area, indice: item.indice }))} />
        <Callout className="mt-4">
          <div className="flex items-start gap-2">
            <Lightbulb className="w-4 h-4 text-[var(--ba-bordeaux)] mt-0.5 shrink-0" />
            <EditableText readOnly={readOnly}
              value={r.ranking_urgencia.insight_estrategico}
              onChange={(v) => update((d) => { d.ranking_urgencia.insight_estrategico = v; })}
              multiline
              className="text-xs text-[var(--ba-text-med)] leading-relaxed"
            />
          </div>
        </Callout>
      </SectionSlide>

      {/* 6. VISAO 360 */}
      <SectionSlide title={r.visao_360.titulo} icon={Eye} delay={0}>
        <EditableText readOnly={readOnly}
          value={r.visao_360.diagnostico_geral}
          onChange={(v) => update((d) => { d.visao_360.diagnostico_geral = v; })}
          multiline
          className="text-sm text-[var(--ba-text-med)] leading-relaxed mb-4"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">
          <Callout>
            <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-wide mb-1">Maior GAP</p>
            <p className="text-sm font-bold text-[var(--ba-bordeaux)]">
              {r.visao_360.maior_gap.area} ({typeof r.visao_360.maior_gap.nota === "number" ? r.visao_360.maior_gap.nota.toFixed(2) : r.visao_360.maior_gap.nota})
            </p>
            <EditableText readOnly={readOnly}
              value={r.visao_360.maior_gap.descricao}
              onChange={(v) => update((d) => { d.visao_360.maior_gap.descricao = v; })}
              multiline
              className="text-xs text-[var(--ba-text-med)] mt-1"
            />
          </Callout>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[var(--ba-bordeaux)] rounded-lg p-3 text-center">
              <p className="text-[10px] text-white/60 uppercase tracking-wide mb-1">Media Geral</p>
              <p className="text-xl font-bold text-white tabular-nums">
                {typeof r.visao_360.media_geral === "number" ? r.visao_360.media_geral.toFixed(2) : r.visao_360.media_geral}
              </p>
            </div>
            <div className="bg-[#fafafa] rounded-lg p-3 text-center border border-[var(--ba-border)]">
              <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-wide mb-1">Meta Minima</p>
              <p className="text-xl font-bold text-[var(--ba-text-dark)] tabular-nums">{r.visao_360.meta_minima}</p>
            </div>
          </div>
        </div>
        <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-3">Radar de Maturidade</p>
        <RadarBarsWeb items={r.visao_360.radar} threshold={r.visao_360.meta_minima} />
      </SectionSlide>

      {/* 7. ANALISE DE GAP — read-only table + editable observacoes */}
      <SectionSlide title={r.analise_gap.titulo} icon={BarChart3} delay={0}>
        <div className="rounded-lg overflow-hidden border border-[var(--ba-border)] mb-4">
          <div className="flex bg-[var(--ba-bordeaux)] text-white text-[10px] font-bold uppercase tracking-wider">
            <div className="flex-[2] px-3 py-2">Area</div>
            <div className="flex-1 px-2 py-2 text-center">Maturidade</div>
            <div className="flex-1 px-2 py-2 text-center">GAP</div>
            <div className="flex-[3] px-2 py-2">Observacao</div>
          </div>
          {r.analise_gap.tabela.map((linha, i) => (
            <div key={i} className="flex items-center border-b border-[var(--ba-border)] last:border-b-0">
              <div className="flex-[2] px-3 py-2 text-xs font-medium text-[var(--ba-text-dark)]">{linha.area}</div>
              <div className="flex-1 px-2 py-2 text-xs text-center tabular-nums text-[var(--ba-text-dark)]">
                {typeof linha.maturidade === "number" ? linha.maturidade.toFixed(2) : linha.maturidade}
              </div>
              <div className="flex-1 px-2 py-2 text-xs text-center tabular-nums font-bold text-[var(--ba-bordeaux)]">
                {typeof linha.gap === "number" ? linha.gap.toFixed(2) : linha.gap}
              </div>
              <div className="flex-[3] px-2 py-2">
                <EditableText readOnly={readOnly}
                  value={linha.observacao}
                  onChange={(v) => update((d) => { d.analise_gap.tabela[i].observacao = v; })}
                  className="text-xs text-[var(--ba-text-med)]"
                />
              </div>
            </div>
          ))}
        </div>
        <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-3">Maturidade vs GAP</p>
        <GroupedBarsWeb items={r.analise_gap.tabela.map((l) => ({ area: l.area, maturidade: l.maturidade, gap: l.gap }))} />
      </SectionSlide>

      {/* 8. PONTOS CRITICOS — editable titles + descriptions */}
      <SectionSlide title={r.pontos_criticos.titulo} icon={AlertTriangle} delay={0}>
        <RiskBarsWeb items={r.pontos_criticos.pontos.map((p) => ({ titulo: p.titulo, risco: p.risco, nivel: p.nivel }))} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-5">
          {r.pontos_criticos.pontos.map((ponto, i) => {
            const isHigh = ponto.risco >= 8;
            const color = isHigh ? "var(--ba-bordeaux)" : "var(--ba-text-light)";
            return (
              <div key={i} className="rounded-lg p-4 border border-[var(--ba-border)] border-l-[3px] space-y-2" style={{ borderLeftColor: color }}>
                <div className="flex items-start justify-between gap-2">
                  <EditableText readOnly={readOnly}
                    value={ponto.titulo}
                    onChange={(v) => update((d) => { d.pontos_criticos.pontos[i].titulo = v; })}
                    className="text-sm font-bold text-[var(--ba-text-dark)]"
                  />
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0" style={{ color, backgroundColor: isHigh ? "rgba(147, 0, 14, 0.1)" : "rgba(104, 104, 104, 0.1)" }}>
                    {ponto.nivel}
                  </span>
                </div>
                <EditableText readOnly={readOnly}
                  value={ponto.descricao}
                  onChange={(v) => update((d) => { d.pontos_criticos.pontos[i].descricao = v; })}
                  multiline
                  className="text-xs text-[var(--ba-text-med)] leading-relaxed"
                />
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 rounded-full bg-[#e8e8e8] overflow-hidden">
                    <motion.div className="h-full rounded-full" style={{ backgroundColor: color, width: `${(ponto.risco / 10) * 100}%` }} />
                  </div>
                  <span className="text-xs font-bold tabular-nums" style={{ color }}>{ponto.risco}/10</span>
                </div>
              </div>
            );
          })}
        </div>
      </SectionSlide>

      {/* 9. CONTRADICOES ESTRUTURAIS */}
      <SectionSlide title="Contradicoes Estruturais" icon={ShieldAlert} delay={0}>
        {r.contradicoes.internas.length > 0 && (
          <div className="mb-5">
            <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-3">Contradicoes Internas</p>
            <div className="space-y-2">
              {r.contradicoes.internas.map((c, i) => (
                <div key={i} className="rounded-lg p-3 border border-[var(--ba-border)] border-l-[3px] border-l-[var(--ba-bordeaux)]">
                  <span className="text-[10px] font-bold text-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux)]/10 px-1.5 py-0.5 rounded mb-2 inline-block">{c.area}</span>
                  <EditableText readOnly={readOnly} value={c.evidencia} onChange={(v) => update((d) => { d.contradicoes.internas[i].evidencia = v; })} multiline className="text-sm text-[var(--ba-text-dark)]" />
                  <EditableText readOnly={readOnly} value={c.interpretacao} onChange={(v) => update((d) => { d.contradicoes.internas[i].interpretacao = v; })} multiline className="text-xs text-[var(--ba-text-med)] mt-1" />
                </div>
              ))}
            </div>
          </div>
        )}
        {r.contradicoes.cruzadas.length > 0 && (
          <div className="mb-5">
            <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-3">Contradicoes Cruzadas</p>
            <div className="space-y-2">
              {r.contradicoes.cruzadas.map((c, i) => (
                <div key={i} className="rounded-lg p-3 border border-[var(--ba-border)] border-l-[3px] border-l-[var(--ba-text-light)]">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-bold text-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux)]/10 px-1.5 py-0.5 rounded">{c.area_a}</span>
                    <span className="text-xs text-[var(--ba-text-light)]">x</span>
                    <span className="text-[10px] font-bold text-[var(--ba-bordeaux)] bg-[var(--ba-bordeaux)]/10 px-1.5 py-0.5 rounded">{c.area_b}</span>
                  </div>
                  <EditableText readOnly={readOnly} value={c.evidencia} onChange={(v) => update((d) => { d.contradicoes.cruzadas[i].evidencia = v; })} multiline className="text-sm text-[var(--ba-text-dark)]" />
                  <EditableText readOnly={readOnly} value={c.risco} onChange={(v) => update((d) => { d.contradicoes.cruzadas[i].risco = v; })} className="text-xs text-[var(--ba-bordeaux)] mt-1" />
                </div>
              ))}
            </div>
          </div>
        )}
        {r.contradicoes.percepcao_inflada.length > 0 && (
          <div>
            <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-3">Percepcao Inflada</p>
            <div className="space-y-2">
              {r.contradicoes.percepcao_inflada.map((c, i) => (
                <div key={i} className="rounded-lg p-3 border border-[var(--ba-border)] border-l-[3px] bg-[var(--ba-bordeaux-tint)]" style={{ borderLeftColor: "#b8860b" }}>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded mb-2 inline-block" style={{ color: "#b8860b", backgroundColor: "rgba(184, 134, 11, 0.1)" }}>{c.area}</span>
                  <EditableText readOnly={readOnly} value={c.pontos_criticos} onChange={(v) => update((d) => { d.contradicoes.percepcao_inflada[i].pontos_criticos = v; })} multiline className="text-sm text-[var(--ba-text-dark)]" />
                  <EditableText readOnly={readOnly} value={c.impacto} onChange={(v) => update((d) => { d.contradicoes.percepcao_inflada[i].impacto = v; })} multiline className="text-xs text-[var(--ba-text-med)] mt-1" />
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionSlide>

      {/* 10. DIAGNOSTICO COMPLETO — editable table cells */}
      <SectionSlide title="Diagnostico Completo" icon={Stethoscope} delay={0}>
        <div className="rounded-lg overflow-hidden border border-[var(--ba-border)] mb-4">
          <div className="flex bg-[var(--ba-bordeaux)] text-white text-[10px] font-bold uppercase tracking-wider">
            <div className="flex-[1.5] px-3 py-2">Ponto Critico</div>
            <div className="flex-[1.5] px-2 py-2">Risco Principal</div>
            <div className="flex-[1.5] px-2 py-2">Causa Raiz</div>
            <div className="flex-[2] px-2 py-2">Solucao Imediata</div>
          </div>
          {r.diagnostico_completo.tabela.map((linha, i) => (
            <div key={i} className="flex items-start border-b border-[var(--ba-border)] last:border-b-0">
              <div className="flex-[1.5] px-3 py-2">
                <EditableText readOnly={readOnly} value={linha.ponto_critico} onChange={(v) => update((d) => { d.diagnostico_completo.tabela[i].ponto_critico = v; })} className="text-xs font-medium text-[var(--ba-text-dark)]" />
              </div>
              <div className="flex-[1.5] px-2 py-2">
                <EditableText readOnly={readOnly} value={linha.risco_principal} onChange={(v) => update((d) => { d.diagnostico_completo.tabela[i].risco_principal = v; })} className="text-xs text-[var(--ba-bordeaux)]" />
              </div>
              <div className="flex-[1.5] px-2 py-2">
                <EditableText readOnly={readOnly} value={linha.causa_raiz} onChange={(v) => update((d) => { d.diagnostico_completo.tabela[i].causa_raiz = v; })} className="text-xs text-[var(--ba-text-med)]" />
              </div>
              <div className="flex-[2] px-2 py-2">
                <EditableText readOnly={readOnly} value={linha.solucao_imediata} onChange={(v) => update((d) => { d.diagnostico_completo.tabela[i].solucao_imediata = v; })} className="text-xs text-[var(--ba-text-dark)]" />
              </div>
            </div>
          ))}
        </div>
        <Callout style={{ borderLeftColor: "#b8860b" }}>
          <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: "#b8860b" }}>Acao Imediata (30 dias)</p>
          <EditableText readOnly={readOnly}
            value={r.diagnostico_completo.acao_imediata_30_dias}
            onChange={(v) => update((d) => { d.diagnostico_completo.acao_imediata_30_dias = v; })}
            multiline
            className="text-sm font-medium text-[var(--ba-text-dark)]"
          />
        </Callout>
      </SectionSlide>

      {/* 11. OBJETIVOS ANUAIS */}
      <SectionSlide title="Objetivos Anuais" icon={Target} delay={0}>
        <div className="mb-4">
          <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-wide mb-1">Titulo da Secao no PDF</p>
          <EditableText readOnly={readOnly}
            value={r.objetivos_anuais.titulo}
            onChange={(v) => update((d) => { d.objetivos_anuais.titulo = v; })}
            className="text-base font-bold text-[var(--ba-bordeaux)]"
          />
        </div>
        <Callout className="mb-4">
          <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-wide mb-1">Objetivo Anual</p>
          <EditableText readOnly={readOnly}
            value={r.objetivos_anuais.objetivo_anual}
            onChange={(v) => update((d) => { d.objetivos_anuais.objetivo_anual = v; })}
            multiline
            className="text-sm font-bold text-[var(--ba-text-dark)]"
          />
        </Callout>
        <div className="space-y-2 mb-4">
          {r.objetivos_anuais.key_results.map((kr, i) => (
            <div key={kr.id} className="flex items-start gap-3 p-3 rounded-lg border border-[var(--ba-border)] border-l-[3px] border-l-[var(--ba-bordeaux)]">
              <span className="text-xs font-bold text-[var(--ba-bordeaux)] shrink-0 mt-0.5">{kr.id}</span>
              <div className="flex-1">
                <EditableText readOnly={readOnly}
                  value={kr.descricao}
                  onChange={(v) => update((d) => { d.objetivos_anuais.key_results[i].descricao = v; })}
                  multiline
                  className="text-sm text-[var(--ba-text-dark)]"
                />
                <div className="flex items-start gap-2 mt-1">
                  <div className="bg-[#f0f0f0] rounded px-1.5 py-0.5 w-28 shrink-0">
                    <EditableText readOnly={readOnly}
                      value={kr.prazo}
                      onChange={(v) => update((d) => { d.objetivos_anuais.key_results[i].prazo = v; })}
                      className="text-[10px] font-bold text-[var(--ba-text-light)]"
                    />
                  </div>
                  <div className="flex flex-1 items-start gap-1">
                    <span className="text-[10px] text-[var(--ba-text-med)] shrink-0 pt-px">Meta:</span>
                    <EditableText readOnly={readOnly}
                      value={kr.meta}
                      onChange={(v) => update((d) => { d.objetivos_anuais.key_results[i].meta = v; })}
                      multiline
                      className="text-[10px] text-[var(--ba-text-med)]"
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {r.objetivos_anuais.kpis.map((kpi, i) => (
            <div key={i} className="rounded-lg p-3 border border-[var(--ba-border)] border-t-[3px] border-t-[var(--ba-bordeaux)] text-center">
              <p className="text-[10px] text-[var(--ba-text-light)] uppercase tracking-wide mb-1">{kpi.nome}</p>
              <p className="text-sm font-bold text-[var(--ba-text-dark)]">{kpi.meta}</p>
            </div>
          ))}
        </div>
      </SectionSlide>

      {/* 12. CRONOGRAMA — read-only */}
      <SectionSlide title="Cronograma" icon={Calendar} delay={0}>
        <GanttTimelineWeb phases={r.cronograma.fases.map((f) => ({ fase: f.fase, nome: f.nome, periodo: f.periodo, foco: f.foco }))} />
        <div className="mt-5 rounded-lg overflow-hidden border border-[var(--ba-border)]">
          <div className="flex bg-[var(--ba-bordeaux)] text-white text-[10px] font-bold uppercase tracking-wider">
            <div className="flex-[1.5] px-3 py-2">Fase</div>
            <div className="flex-1 px-3 py-2">Periodo</div>
            <div className="flex-[3.5] px-3 py-2">Foco Principal</div>
          </div>
          {r.cronograma.fases.map((fase, i) => (
            <div key={fase.fase} className="flex items-center border-b border-[var(--ba-border)] last:border-b-0">
              <div className="flex-[1.5] px-3 py-2 text-xs font-bold text-[var(--ba-text-dark)]">{fase.fase}. {fase.nome}</div>
              <div className="flex-1 px-3 py-2 text-[11px] text-[var(--ba-text-dark)] font-mono">{fase.periodo}</div>
              <div className="flex-[3.5] px-3 py-2">
                <EditableText readOnly={readOnly}
                  value={fase.foco}
                  onChange={(v) => update((d) => { d.cronograma.fases[i].foco = v; })}
                  className="text-[11px] text-[var(--ba-text-med)]"
                />
              </div>
            </div>
          ))}
        </div>
      </SectionSlide>

      {/* 13. CONCLUSAO */}
      <SectionSlide title={r.conclusao.titulo} icon={Crosshair} delay={0}>
        <Callout className="mb-5">
          <EditableText readOnly={readOnly}
            value={r.conclusao.descricao}
            onChange={(v) => update((d) => { d.conclusao.descricao = v; })}
            multiline
            className="text-sm text-[var(--ba-text-med)] leading-relaxed"
          />
        </Callout>
        <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-3">Diretrizes Estrategicas</p>
        <div className="space-y-4 mb-5">
          {r.conclusao.diretrizes.map((diretriz, i) => (
            <div key={i} className="flex items-start gap-4">
              <span className="text-3xl font-bold text-[var(--ba-text-light)]/40 tabular-nums w-8 text-center shrink-0 leading-none pt-1">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <EditableText readOnly={readOnly}
                  value={diretriz.titulo}
                  onChange={(v) => update((d) => { d.conclusao.diretrizes[i].titulo = v; })}
                  className="text-sm font-bold text-[var(--ba-bordeaux)] mb-1"
                />
                <EditableText readOnly={readOnly}
                  value={diretriz.descricao}
                  onChange={(v) => update((d) => { d.conclusao.diretrizes[i].descricao = v; })}
                  multiline
                  className="text-xs text-[var(--ba-text-med)] leading-relaxed"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-lg p-4 bg-[var(--ba-bordeaux-tint)] border-l-[3px] border-[var(--ba-text-light)]">
          <p className="text-[10px] font-bold text-[var(--ba-text-light)] uppercase tracking-wider mb-1">Resultado Esperado</p>
          <EditableText readOnly={readOnly}
            value={r.conclusao.resultado_esperado}
            onChange={(v) => update((d) => { d.conclusao.resultado_esperado = v; })}
            multiline
            className="text-sm font-bold text-[var(--ba-text-dark)] leading-relaxed"
          />
        </div>
      </SectionSlide>
    </div>
  );
}
