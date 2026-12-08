import { Buffer } from 'buffer';
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer';
import salusLogo from '@/assets/pulso-principal-dark-theme.png';
import type { SalusPlanejamentoOutput } from '@/integrations/supabase/salus-types';
import { C, PRIORIDADE_TAG_COLORS } from '@/components/salus/dia-output/dia-output-tokens';

// ── Font registration ──────────────────────────────────────────────────
const isBrowser = typeof window !== 'undefined';
const fontPath = (file: string): string => {
  if (isBrowser) return `/fonts/${file}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cwd = (globalThis as any)?.process?.cwd?.() ?? '.';
  return `${cwd}/public/fonts/${file}`;
};
Font.register({
  family: 'Sora',
  fonts: [
    { src: fontPath('Sora-Regular.ttf'), fontWeight: 400 },
    { src: fontPath('Sora-SemiBold.ttf'), fontWeight: 600 },
    { src: fontPath('Sora-Bold.ttf'), fontWeight: 700 },
  ],
});
// Long Portuguese words ("implementação", "acompanhamento") that don't fit
// a narrow table cell will overflow into the next column if hyphenation
// returns the word as one piece. Split anything longer than 12 chars into
// 8-char chunks so it can break across lines instead of overflowing.
Font.registerHyphenationCallback((word: string) => {
  if (word.length <= 12) return [word];
  const chunks: string[] = [];
  for (let i = 0; i < word.length; i += 8) chunks.push(word.slice(i, i + 8));
  return chunks;
});

const A4: [number, number] = [595.28, 841.89];

// ── Styles ──────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  page: {
    fontFamily: 'Sora',
    paddingTop: 36, paddingBottom: 44, paddingHorizontal: 42,
    color: C.ink, backgroundColor: C.pageBg,
  },
  cover: {
    fontFamily: 'Sora',
    paddingTop: 0, paddingBottom: 0, paddingHorizontal: 0,
    color: C.ink, backgroundColor: C.pageBg,
  },
  coverBand: {
    backgroundColor: C.pageBg, paddingTop: 48, paddingBottom: 52, paddingHorizontal: 48,
    borderBottomWidth: 3, borderBottomColor: C.accent,
  },
  salusLogo: { width: 168, height: 48, marginBottom: 36 },
  eyebrow: {
    color: C.accentBright, fontSize: 8, fontWeight: 700, letterSpacing: 2.5,
    textTransform: 'uppercase', marginBottom: 10,
  },
  coverTitle: { color: C.white, fontSize: 30, fontWeight: 700, lineHeight: 1.08, marginBottom: 12 },
  coverSub: { color: C.ink, fontSize: 12, fontWeight: 400, opacity: 0.86, lineHeight: 1.5 },
  coverBody: { paddingTop: 36, paddingHorizontal: 48, paddingBottom: 48 },
  coverEmpresa: { fontSize: 22, fontWeight: 700, color: C.white, marginBottom: 4 },
  coverEmpresario: { fontSize: 11, color: C.mid, fontWeight: 600, marginBottom: 22 },
  coverApostaBox: {
    backgroundColor: C.accentSoft, borderLeftWidth: 3, borderLeftColor: C.accent,
    paddingVertical: 12, paddingHorizontal: 14, marginVertical: 18, borderRadius: 4,
  },
  coverApostaLabel: {
    fontSize: 8, fontWeight: 700, color: C.accentBright, letterSpacing: 1.5,
    textTransform: 'uppercase', marginBottom: 4,
  },
  coverApostaText: { fontSize: 13, fontWeight: 600, color: C.white, lineHeight: 1.4 },
  coverSummaryRow: { flexDirection: 'row', marginTop: 16 },
  coverSummaryCell: { flex: 1, borderTopWidth: 2, borderTopColor: C.accent, paddingTop: 8, marginRight: 12 },
  coverSummaryLabel: {
    fontSize: 7.5, fontWeight: 700, color: C.mid, letterSpacing: 1.1,
    textTransform: 'uppercase', marginBottom: 4,
  },
  coverSummaryValue: { fontSize: 16, fontWeight: 700, color: C.white },

  sectionHeader: {
    flexDirection: 'row', alignItems: 'baseline', marginBottom: 14,
    paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: C.line,
  },
  sectionNumber: {
    fontSize: 10, fontWeight: 700, color: C.accent, marginRight: 8, letterSpacing: 1.5,
  },
  sectionTitle: { fontSize: 18, fontWeight: 700, color: C.white },
  subTitle: { fontSize: 12, fontWeight: 700, color: C.accent, marginTop: 14, marginBottom: 6 },
  para: { fontSize: 10, lineHeight: 1.5, color: C.ink, marginBottom: 8 },
  bulletRow: { flexDirection: 'row', marginBottom: 4 },
  bulletDot: { color: C.accent, fontSize: 10, marginRight: 6, fontWeight: 700 },
  bulletText: { flex: 1, fontSize: 10, lineHeight: 1.45, color: C.ink },
  label: {
    fontSize: 8, fontWeight: 700, color: C.mid, letterSpacing: 1.1,
    textTransform: 'uppercase', marginBottom: 4,
  },
  valueText: { fontSize: 10, color: C.white, fontWeight: 600 },

  // Priority card
  prioCard: {
    backgroundColor: C.surface, borderRadius: 6, paddingVertical: 12, paddingHorizontal: 14,
    marginBottom: 10,
  },
  prioHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  prioNumber: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: C.accent,
    color: C.pageBg, fontSize: 11, fontWeight: 700, textAlign: 'center', paddingTop: 4,
    marginRight: 8,
  },
  prioTitulo: { flex: 1, fontSize: 12, fontWeight: 700, color: C.white },
  prioTag: {
    fontSize: 8, fontWeight: 700, color: C.white, textTransform: 'uppercase',
    paddingVertical: 2, paddingHorizontal: 6, borderRadius: 3, letterSpacing: 1,
  },
  prioMeta: { flexDirection: 'row', marginTop: 6 },
  prioMetaCol: { flex: 1, marginRight: 8 },
  prioMetaLabel: {
    fontSize: 7.5, fontWeight: 700, color: C.mid, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2,
  },
  prioMetaValue: { fontSize: 9, color: C.ink, lineHeight: 1.4 },

  // Week
  weekCard: {
    backgroundColor: C.surface, borderRadius: 6, padding: 14, marginBottom: 12,
  },
  weekHeader: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 4 },
  weekNum: { fontSize: 14, fontWeight: 700, color: C.accent, marginRight: 8 },
  weekTema: { flex: 1, fontSize: 13, fontWeight: 700, color: C.white },
  weekDias: { fontSize: 9, fontWeight: 600, color: C.mid },
  weekFrase: { fontSize: 9.5, color: C.ink, marginVertical: 6, opacity: 0.85 },

  // Table
  // - alignItems: 'flex-start' lets cells with multi-line text expand the row
  //   height instead of overlapping the row below.
  // - paddingHorizontal on EACH cell gives a visible gap between adjacent
  //   narrow columns so neighbouring strings don't touch each other.
  // - paddingRight on the row reserves end-of-row breathing room.
  table: { marginVertical: 6 },
  tableHeaderRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: C.surfaceMid, borderTopWidth: 1, borderBottomWidth: 1,
    borderColor: C.line, paddingVertical: 5, paddingLeft: 6, paddingRight: 6,
  },
  tableRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    borderBottomWidth: 1, borderColor: C.line,
    paddingVertical: 6, paddingLeft: 6, paddingRight: 6,
  },
  tableHeaderCell: {
    fontSize: 7.5, fontWeight: 700, color: C.accent, letterSpacing: 0.5, textTransform: 'uppercase',
    paddingRight: 10,
  },
  tableCell: { fontSize: 9, color: C.ink, lineHeight: 1.5, paddingRight: 10 },

  destaqueBox: {
    backgroundColor: C.accentSoft, borderLeftWidth: 2, borderLeftColor: C.accent,
    paddingVertical: 8, paddingHorizontal: 10, marginTop: 8, borderRadius: 3,
  },
  destaqueLabel: {
    fontSize: 7, fontWeight: 700, color: C.accentBright, letterSpacing: 1.5,
    textTransform: 'uppercase', marginBottom: 2,
  },
  destaqueText: { fontSize: 9.5, color: C.white, lineHeight: 1.4 },

  kpiSemanalRow: { flexDirection: 'row', marginTop: 6 },
  kpiSemanalLabel: { fontSize: 8, fontWeight: 700, color: C.mid, letterSpacing: 1, textTransform: 'uppercase', marginRight: 6 },
  kpiSemanalText: { flex: 1, fontSize: 9, color: C.ink },

  // Two-col grid for cards
  twoColRow: { flexDirection: 'row', marginTop: 8 },
  twoColCell: { flex: 1, marginRight: 8 },

  // Quadrant
  quadrantGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  quadrantCell: {
    width: '49%', backgroundColor: C.surface, borderRadius: 4, padding: 8,
    marginBottom: 6, marginRight: '1%',
  },
  quadrantTitle: {
    fontSize: 8, fontWeight: 700, color: C.accent, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4,
  },
  quadrantItem: { fontSize: 8.5, color: C.ink, marginBottom: 2, lineHeight: 1.3 },

  footer: {
    position: 'absolute', bottom: 16, left: 42, right: 42,
    flexDirection: 'row', justifyContent: 'space-between',
    paddingTop: 6, borderTopWidth: 1, borderTopColor: C.line,
  },
  footerText: { fontSize: 7.5, color: C.mid, fontWeight: 600 },
});

// ── Helpers ─────────────────────────────────────────────────────────────
function Footer({ empresa }: { empresa: string }) {
  return (
    <View style={s.footer} fixed>
      <Text style={s.footerText}>{empresa} · Pulso Focus 2026</Text>
      <Text style={s.footerText} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  );
}

function SectionHeader({ n, title }: { n: number | string; title: string }) {
  return (
    <View style={s.sectionHeader}>
      <Text style={s.sectionNumber}>{String(n).padStart(2, '0')}</Text>
      <Text style={s.sectionTitle}>{title}</Text>
    </View>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <View>
      {items.filter(Boolean).map((it, i) => (
        <View key={i} style={s.bulletRow}>
          <Text style={s.bulletDot}>•</Text>
          <Text style={s.bulletText}>{it}</Text>
        </View>
      ))}
    </View>
  );
}

// ── Document ────────────────────────────────────────────────────────────
export function SalusPlanejamentoPdf({ data }: { data: SalusPlanejamentoOutput }) {
  const empresaNome = data.empresa?.nome || 'Empresa';
  const totalEntregaveis = (data.semanas ?? []).reduce((n, w) => n + (w.entregaveis?.length ?? 0), 0);

  return (
    <Document title={`Planejamento dos 30 Dias — ${empresaNome}`}>
      {/* ────────── COVER ────────── */}
      <Page size={A4} style={s.cover}>
        <View style={s.coverBand}>
          <Image src={salusLogo} style={s.salusLogo} />
          <Text style={s.eyebrow}>Capstone · Formação Focus 2026</Text>
          <Text style={s.coverTitle}>Planejamento dos 30 Dias</Text>
          <Text style={s.coverSub}>
            Consolidação dos 3 dias de formação em um plano executivo para o próximo mês.
          </Text>
        </View>
        <View style={s.coverBody}>
          <Text style={s.coverEmpresa}>{empresaNome}</Text>
          {data.empresa?.empresario && (
            <Text style={s.coverEmpresario}>{data.empresa.empresario}</Text>
          )}

          {data.diagnostico?.grande_aposta && (
            <View style={s.coverApostaBox}>
              <Text style={s.coverApostaLabel}>A grande aposta dos 30 dias</Text>
              <Text style={s.coverApostaText}>{data.diagnostico.grande_aposta}</Text>
            </View>
          )}

          <View style={s.coverSummaryRow}>
            <View style={s.coverSummaryCell}>
              <Text style={s.coverSummaryLabel}>Prioridades</Text>
              <Text style={s.coverSummaryValue}>{data.prioridades?.length ?? 0}</Text>
            </View>
            <View style={s.coverSummaryCell}>
              <Text style={s.coverSummaryLabel}>Entregáveis</Text>
              <Text style={s.coverSummaryValue}>{totalEntregaveis}</Text>
            </View>
            <View style={s.coverSummaryCell}>
              <Text style={s.coverSummaryLabel}>Horas totais</Text>
              <Text style={s.coverSummaryValue}>{data.total_horas ?? 0}h</Text>
            </View>
            {/* BRL-352: contador de KPIs removido do sumário da capa. */}
          </View>

          {data.coverage_note && (
            <Text style={[s.para, { marginTop: 20, opacity: 0.8 }]}>{data.coverage_note}</Text>
          )}
        </View>
      </Page>

      {/* ────────── SECTION 1 — DIAGNÓSTICO ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={1} title="Diagnóstico dos 3 Dias" />
        {(data.diagnostico?.paragrafos ?? []).map((p, i) => (
          <Text key={i} style={s.para}>{p}</Text>
        ))}

        <Text style={s.subTitle}>Como usar este Planejamento</Text>
        <Bullets items={data.diagnostico?.como_usar ?? []} />

        {data.empresa?.dores && (
          <>
            <Text style={s.subTitle}>Dores declaradas pelo empresário</Text>
            <Text style={s.para}>{data.empresa.dores}</Text>
          </>
        )}
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 2 — MARCA EM UMA PÁGINA ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={2} title="Marca em Uma Página" />
        <View style={s.twoColRow}>
          <View style={s.twoColCell}>
            <Text style={s.label}>Missão</Text>
            <Text style={s.para}>{data.marca_uma_pagina?.missao || '—'}</Text>
          </View>
          <View style={s.twoColCell}>
            <Text style={s.label}>Visão</Text>
            <Text style={s.para}>{data.marca_uma_pagina?.visao || '—'}</Text>
          </View>
        </View>

        <Text style={s.subTitle}>Valores</Text>
        {(data.marca_uma_pagina?.valores ?? []).map((v, i) => (
          <View key={i} style={{ marginBottom: 5 }}>
            <Text style={s.valueText}>{v.nome}</Text>
            <Text style={s.para}>{v.explicacao}</Text>
          </View>
        ))}

        <Text style={s.subTitle}>Golden Circle</Text>
        <View style={{ marginBottom: 4 }}>
          <Text style={s.label}>Por quê</Text>
          <Text style={s.para}>{data.marca_uma_pagina?.golden_circle?.por_que || '—'}</Text>
          <Text style={s.label}>Como</Text>
          <Text style={s.para}>{data.marca_uma_pagina?.golden_circle?.como || '—'}</Text>
          <Text style={s.label}>O quê</Text>
          <Text style={s.para}>{data.marca_uma_pagina?.golden_circle?.o_que || '—'}</Text>
        </View>

        <Text style={s.subTitle}>Posicionamento</Text>
        <Text style={s.para}>{data.marca_uma_pagina?.posicionamento || '—'}</Text>

        <Text style={s.subTitle}>Diferenciação principal</Text>
        <Text style={s.valueText}>{data.marca_uma_pagina?.diferenciacao_principal?.forma}</Text>
        <Text style={s.para}>{data.marca_uma_pagina?.diferenciacao_principal?.descricao}</Text>

        <Text style={s.subTitle}>ICP</Text>
        <Text style={s.para}>
          <Text style={s.valueText}>Segmento:</Text> {data.marca_uma_pagina?.icp?.segmento || '—'}
          {'\n'}
          <Text style={s.valueText}>Faixa:</Text> {data.marca_uma_pagina?.icp?.faixa || '—'}
          {'\n'}
          <Text style={s.valueText}>Decisor:</Text> {data.marca_uma_pagina?.icp?.decisor || '—'}
          {'\n'}
          <Text style={s.valueText}>Dor principal:</Text> {data.marca_uma_pagina?.icp?.dor_principal || '—'}
        </Text>
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 3 — 3 PRIORIDADES ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={3} title="3 Prioridades" />
        {(data.prioridades ?? []).map((p, i) => {
          const tagColor = PRIORIDADE_TAG_COLORS[p.tag] ?? C.accent;
          return (
            <View key={i} style={s.prioCard} wrap={false}>
              <View style={s.prioHeader}>
                <Text style={s.prioNumber}>{i + 1}</Text>
                <Text style={s.prioTitulo}>{p.titulo}</Text>
                <Text style={[s.prioTag, { backgroundColor: tagColor }]}>{p.tag}</Text>
              </View>
              <Text style={s.para}>{p.porque}</Text>
              <View style={s.prioMeta}>
                <View style={s.prioMetaCol}>
                  <Text style={s.prioMetaLabel}>Impacto esperado</Text>
                  <Text style={s.prioMetaValue}>{p.impacto_esperado}</Text>
                </View>
                <View style={s.prioMetaCol}>
                  <Text style={s.prioMetaLabel}>Risco de não agir</Text>
                  <Text style={s.prioMetaValue}>{p.risco_de_nao_agir}</Text>
                </View>
              </View>
            </View>
          );
        })}
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 4 — PLANO EXECUTIVO DE 30 DIAS ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={4} title="Plano Executivo de 30 Dias" />
        {/* NÃO usar wrap={false} no card: a coluna "Critério" pode somar mais
            altura que uma página A4 inteira; com wrap={false} o react-pdf não
            quebra nem redimensiona o card e as linhas se sobrepõem. Deixamos o
            card quebrar entre páginas e protegemos cada LINHA com wrap={false}
            (uma linha isolada sempre cabe numa página). */}
        {(data.semanas ?? []).map((w) => (
          <View key={w.numero} style={s.weekCard}>
            <View style={s.weekHeader}>
              <Text style={s.weekNum}>S{w.numero}</Text>
              <Text style={s.weekTema}>{w.tema}</Text>
              <Text style={s.weekDias}>{w.dias}</Text>
            </View>
            {w.frase_tema && <Text style={s.weekFrase}>“{w.frase_tema}”</Text>}

            <View style={s.table}>
              <View style={s.tableHeaderRow}>
                <Text style={[s.tableHeaderCell, { flex: 3 }]}>Entregável</Text>
                <Text style={[s.tableHeaderCell, { flex: 2 }]}>Referência</Text>
                <Text style={[s.tableHeaderCell, { flex: 1.4 }]}>Owner</Text>
                <Text style={[s.tableHeaderCell, { flex: 0.6 }]}>h</Text>
                <Text style={[s.tableHeaderCell, { flex: 2.2 }]}>Critério</Text>
              </View>
              {(w.entregaveis ?? []).map((e, i) => (
                <View key={i} style={s.tableRow} wrap={false}>
                  <Text style={[s.tableCell, { flex: 3 }]}>{e.titulo}</Text>
                  <Text style={[s.tableCell, { flex: 2 }]}>{e.referencia}</Text>
                  <Text style={[s.tableCell, { flex: 1.4 }]}>{e.owner}</Text>
                  <Text style={[s.tableCell, { flex: 0.6 }]}>{e.horas}h</Text>
                  <Text style={[s.tableCell, { flex: 2.2 }]}>{e.criterio_aceite}</Text>
                </View>
              ))}
            </View>

            {w.destaque?.titulo && (
              <View style={s.destaqueBox}>
                <Text style={s.destaqueLabel}>Destaque · {w.destaque.titulo}</Text>
                <Text style={s.destaqueText}>{w.destaque.detalhe}</Text>
              </View>
            )}
            {w.kpi_semanal && (
              <View style={s.kpiSemanalRow}>
                <Text style={s.kpiSemanalLabel}>KPI da semana:</Text>
                <Text style={s.kpiSemanalText}>{w.kpi_semanal}</Text>
              </View>
            )}
          </View>
        ))}
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 5 — CADÊNCIA & DASHBOARD ────────── */}
      {/* BRL-352: tabela de KPIs removida (fonte d3-b6-dashboard-kpis saiu do /pulso). */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={5} title="Cadência de Revisão & Dashboard" />
        {data.cadencia_revisao && (
          <>
            <Text style={s.subTitle}>Cadência de revisão</Text>
            <Text style={s.para}>{data.cadencia_revisao}</Text>
          </>
        )}
        {(data.dashboard_minimo ?? []).length > 0 && (
          <>
            <Text style={s.subTitle}>Dashboard mínimo</Text>
            <Bullets items={data.dashboard_minimo ?? []} />
          </>
        )}
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 6 — LIDERANÇA & SUCESSÃO ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={6} title="Liderança & Sucessão" />
        {data.lideranca_sucessao?.leitura_time && (
          <Text style={s.para}>{data.lideranca_sucessao.leitura_time}</Text>
        )}

        <Text style={s.subTitle}>Matriz de Maturidade do Time</Text>
        <View style={s.quadrantGrid}>
          {(['estrelas', 'promessas', 'problemas', 'riscos'] as const).map((k) => {
            const itens = data.lideranca_sucessao?.matriz?.[k] ?? [];
            return (
              <View key={k} style={s.quadrantCell}>
                <Text style={s.quadrantTitle}>{k}</Text>
                {itens.length > 0
                  ? itens.map((it, i) => <Text key={i} style={s.quadrantItem}>• {it}</Text>)
                  : <Text style={s.quadrantItem}>—</Text>}
              </View>
            );
          })}
        </View>

        <Text style={s.subTitle}>Plano de Sucessão</Text>
        <View style={s.table}>
          <View style={s.tableHeaderRow}>
            <Text style={[s.tableHeaderCell, { flex: 2 }]}>Cargo crítico</Text>
            <Text style={[s.tableHeaderCell, { flex: 1.6 }]}>Sucessor</Text>
            <Text style={[s.tableHeaderCell, { flex: 0.8 }]}>Nível</Text>
            <Text style={[s.tableHeaderCell, { flex: 3 }]}>Vulnerabilidade</Text>
          </View>
          {(data.lideranca_sucessao?.sucessao ?? []).map((row, i) => (
            <View key={i} style={s.tableRow}>
              <Text style={[s.tableCell, { flex: 2 }]}>{row.cargo}</Text>
              <Text style={[s.tableCell, { flex: 1.6 }]}>{row.sucessor || '—'}</Text>
              <Text style={[s.tableCell, { flex: 0.8, color: row.nivel === 'N3' ? '#F87171' : row.nivel === 'N2' ? '#F59E0B' : C.accentBright, fontWeight: 700 }]}>{row.nivel}</Text>
              <Text style={[s.tableCell, { flex: 3 }]}>{row.vulnerabilidade}</Text>
            </View>
          ))}
        </View>

        {data.lideranca_sucessao?.proximo_movimento && (
          <View style={s.destaqueBox}>
            <Text style={s.destaqueLabel}>Próximo movimento</Text>
            <Text style={s.destaqueText}>{data.lideranca_sucessao.proximo_movimento}</Text>
          </View>
        )}
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 7 — CULTURA & RITUAIS ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={7} title="Cultura & Rituais" />
        {data.cultura_rituais?.diagnostico && (
          <Text style={s.para}>{data.cultura_rituais.diagnostico}</Text>
        )}

        <Text style={s.subTitle}>4 Elementos da Cultura</Text>
        <View style={s.table}>
          <View style={s.tableHeaderRow}>
            <Text style={[s.tableHeaderCell, { flex: 2 }]}>Elemento</Text>
            <Text style={[s.tableHeaderCell, { flex: 0.8 }]}>Nota</Text>
            <Text style={[s.tableHeaderCell, { flex: 4 }]}>Observação</Text>
          </View>
          {(data.cultura_rituais?.quatro_elementos ?? []).map((row, i) => (
            <View key={i} style={s.tableRow}>
              <Text style={[s.tableCell, { flex: 2, fontWeight: 700 }]}>{row.elemento}</Text>
              <Text style={[s.tableCell, { flex: 0.8 }]}>{row.nota}/10</Text>
              <Text style={[s.tableCell, { flex: 4 }]}>{row.observacao}</Text>
            </View>
          ))}
        </View>

        <Text style={s.subTitle}>7 Rituais — auditoria</Text>
        <View style={s.table}>
          <View style={s.tableHeaderRow}>
            <Text style={[s.tableHeaderCell, { flex: 2 }]}>Ritual</Text>
            <Text style={[s.tableHeaderCell, { flex: 1 }]}>Estado</Text>
            <Text style={[s.tableHeaderCell, { flex: 4 }]}>Nota</Text>
          </View>
          {(data.cultura_rituais?.rituais ?? []).map((row, i) => (
            <View key={i} style={s.tableRow}>
              <Text style={[s.tableCell, { flex: 2 }]}>{row.ritual}</Text>
              <Text style={[s.tableCell, { flex: 1, fontWeight: 700, color: row.estado === 'falta' ? '#F87171' : row.estado === 'funciona' ? C.accentBright : C.ink }]}>{row.estado}</Text>
              <Text style={[s.tableCell, { flex: 4 }]}>{row.nota}</Text>
            </View>
          ))}
        </View>

        {data.cultura_rituais?.proxima_acao && (
          <View style={s.destaqueBox}>
            <Text style={s.destaqueLabel}>Próxima ação cultural</Text>
            <Text style={s.destaqueText}>{data.cultura_rituais.proxima_acao}</Text>
          </View>
        )}
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 8 — SAÚDE DO EMPRESÁRIO ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={8} title="Saúde do Empresário" />
        <View style={s.twoColRow}>
          <View style={s.twoColCell}>
            <Text style={s.label}>Síndrome do Empresário</Text>
            <Text style={[s.valueText, { fontSize: 22 }]}>{data.saude_empresario?.sindrome_score ?? 0}/7</Text>
          </View>
          <View style={[s.twoColCell, { flex: 3 }]}>
            <Text style={s.label}>Diagnóstico</Text>
            <Text style={s.para}>{data.saude_empresario?.diagnostico || '—'}</Text>
          </View>
        </View>

        <Text style={s.subTitle}>Acordo de Saúde — 3-5 metas</Text>
        <View style={s.table}>
          <View style={s.tableHeaderRow}>
            <Text style={[s.tableHeaderCell, { flex: 3 }]}>Meta</Text>
            <Text style={[s.tableHeaderCell, { flex: 2 }]}>Métrica</Text>
            <Text style={[s.tableHeaderCell, { flex: 1.4 }]}>Horizonte</Text>
          </View>
          {(data.saude_empresario?.acordo ?? []).map((row, i) => (
            <View key={i} style={s.tableRow}>
              <Text style={[s.tableCell, { flex: 3 }]}>{row.meta}</Text>
              <Text style={[s.tableCell, { flex: 2 }]}>{row.metrica}</Text>
              <Text style={[s.tableCell, { flex: 1.4 }]}>{row.horizonte}</Text>
            </View>
          ))}
        </View>

        <View style={s.twoColRow}>
          <View style={s.twoColCell}>
            <Text style={s.label}>Accountability</Text>
            <Text style={s.para}>{data.saude_empresario?.accountability || '—'}</Text>
          </View>
          <View style={s.twoColCell}>
            <Text style={s.label}>Gatilho de recaída</Text>
            <Text style={s.para}>{data.saude_empresario?.gatilho_recaida || '—'}</Text>
          </View>
        </View>
        <Footer empresa={empresaNome} />
      </Page>

      {/* BRL-352: Section "Finanças nos 30 Dias" removida — financas_30d saiu do
          output (o bloco Finanças foi retirado do /pulso). */}

      {/* BRL-352: Section "JTBD & Service Blueprint" removida — jtbd_e_blueprint
          saiu do output (o bloco JTBD/Blueprint d1-b4 foi retirado do /pulso). */}

      {/* ────────── SECTION 9 — RISCOS & PESSOAS / RACI ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={9} title="Riscos & Pessoas" />

        <Text style={s.subTitle}>Top 3 riscos</Text>
        <View style={s.table}>
          <View style={s.tableHeaderRow}>
            <Text style={[s.tableHeaderCell, { flex: 2 }]}>Risco</Text>
            <Text style={[s.tableHeaderCell, { flex: 2.5 }]}>Evidência</Text>
            <Text style={[s.tableHeaderCell, { flex: 0.9 }]}>Prob.</Text>
            <Text style={[s.tableHeaderCell, { flex: 3 }]}>Mitigação</Text>
          </View>
          {(data.riscos?.top3 ?? []).map((row, i) => (
            <View key={i} style={s.tableRow}>
              <Text style={[s.tableCell, { flex: 2, fontWeight: 700 }]}>{row.risco}</Text>
              <Text style={[s.tableCell, { flex: 2.5 }]}>{row.evidencia}</Text>
              <Text style={[s.tableCell, { flex: 0.9, color: row.probabilidade === 'alta' ? '#F87171' : row.probabilidade === 'media' ? '#F59E0B' : C.accentBright, fontWeight: 700 }]}>{row.probabilidade}</Text>
              <Text style={[s.tableCell, { flex: 3 }]}>{row.mitigacao}</Text>
            </View>
          ))}
        </View>

        {(data.riscos?.gatilhos_reprogramacao ?? []).length > 0 && (
          <>
            <Text style={s.subTitle}>Gatilhos de reprogramação</Text>
            <Bullets items={data.riscos?.gatilhos_reprogramacao ?? []} />
          </>
        )}

        <Text style={s.subTitle}>Matriz RACI</Text>
        <View style={s.table}>
          <View style={s.tableHeaderRow}>
            <Text style={[s.tableHeaderCell, { flex: 2.5 }]}>Entregável</Text>
            <Text style={[s.tableHeaderCell, { flex: 1.4 }]}>R</Text>
            <Text style={[s.tableHeaderCell, { flex: 1.4 }]}>A</Text>
            <Text style={[s.tableHeaderCell, { flex: 1.4 }]}>C</Text>
            <Text style={[s.tableHeaderCell, { flex: 1.4 }]}>I</Text>
          </View>
          {(data.pessoas_raci?.matriz_raci ?? []).map((row, i) => (
            <View key={i} style={s.tableRow}>
              <Text style={[s.tableCell, { flex: 2.5 }]}>{row.entregavel}</Text>
              <Text style={[s.tableCell, { flex: 1.4 }]}>{row.responsavel}</Text>
              <Text style={[s.tableCell, { flex: 1.4 }]}>{row.aprovador}</Text>
              <Text style={[s.tableCell, { flex: 1.4 }]}>{row.consultado}</Text>
              <Text style={[s.tableCell, { flex: 1.4 }]}>{row.informado}</Text>
            </View>
          ))}
        </View>

        {data.pessoas_raci?.gap_pessoas && (
          <>
            <Text style={s.subTitle}>Gap de pessoas</Text>
            <Text style={s.para}>{data.pessoas_raci.gap_pessoas}</Text>
          </>
        )}
        <Footer empresa={empresaNome} />
      </Page>

      {/* ────────── SECTION 10 — STATUS DE ATIVOS + PRÓXIMO CICLO ────────── */}
      <Page size={A4} style={s.page}>
        <SectionHeader n={10} title="Status de Ativos & Próximo Ciclo" />

        {(data.ativos_status?.prontos ?? []).length > 0 && (
          <>
            <Text style={s.subTitle}>Prontos para uso</Text>
            <Bullets items={(data.ativos_status?.prontos ?? []).map((a) => `${a.ativo} — ${a.referencia}`)} />
          </>
        )}

        {(data.ativos_status?.refinar ?? []).length > 0 && (
          <>
            <Text style={s.subTitle}>Refinar antes de usar</Text>
            <Bullets items={(data.ativos_status?.refinar ?? []).map((a) => `${a.ativo} — falta: ${a.falta}`)} />
          </>
        )}

        {(data.ativos_status?.gaps ?? []).length > 0 && (
          <>
            <Text style={s.subTitle}>Gaps abertos</Text>
            <Bullets items={data.ativos_status?.gaps ?? []} />
          </>
        )}

        <Text style={s.subTitle}>Para o mês 2</Text>
        <Bullets items={data.proximo_ciclo?.para_mes_2 ?? []} />

        <Text style={s.subTitle}>Experimentos</Text>
        <Bullets items={data.proximo_ciclo?.experimentos ?? []} />

        {data.proximo_ciclo?.data_revisao_sugerida && (
          <View style={s.destaqueBox}>
            <Text style={s.destaqueLabel}>Revisão sugerida</Text>
            <Text style={s.destaqueText}>{data.proximo_ciclo.data_revisao_sugerida}</Text>
          </View>
        )}

        {(data.apendice?.glossario ?? []).length > 0 && (
          <>
            <Text style={s.subTitle}>Apêndice · Glossário</Text>
            <View style={s.table}>
              <View style={s.tableHeaderRow}>
                <Text style={[s.tableHeaderCell, { flex: 1.5 }]}>Bloco</Text>
                <Text style={[s.tableHeaderCell, { flex: 3 }]}>Nome humano</Text>
              </View>
              {(data.apendice?.glossario ?? []).map((g, i) => (
                <View key={i} style={s.tableRow}>
                  <Text style={[s.tableCell, { flex: 1.5, color: C.mid }]}>{g.bloco}</Text>
                  <Text style={[s.tableCell, { flex: 3 }]}>{g.nome_humano}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        <Footer empresa={empresaNome} />
      </Page>
    </Document>
  );
}

export default SalusPlanejamentoPdf;
