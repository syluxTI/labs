// Pixel-faithful port of ZmotActivity.tsx output (the ResultStage).
// Renders:
//   1. "Leitura do Maestro" — narrative paragraph block with red accent stripe
//   2. "Auditoria por canal" — vertical list of channel cards. Each card
//      shows the channel name, a status pill (forte/médio/fraco/ausente
//      tinted emerald/amber/destructive/muted) and the 1-2 sentence finding.
//   3. "Quick wins (7 dias)" — emerald-tinted bullet rows with ✓ glyph
//   4. "Prioridades 30 dias" — numbered red rows
//
// The Instagram preview embed in the live UI is intentionally omitted
// from the PDF — it's a heavy interactive component.

import { StyleSheet, Text, View } from '@react-pdf/renderer';
import { Paragraphs } from './rich-text';
import type {
  ZmotChannelAudit,
  ZmotOutput,
} from '@/integrations/supabase/maestro-types';
import { C } from '../playbook-tokens';

const CHANNEL_LABEL: Record<ZmotChannelAudit['channel'], { label: string; glyph: string; color: string }> = {
  google_busca: { label: 'Google — Busca', glyph: '', color: C.ink },
  google_maps:  { label: 'Google Maps',    glyph: '', color: C.destructive },
  linkedin:     { label: 'LinkedIn',       glyph: '', color: C.sky },
  instagram:    { label: 'Instagram',      glyph: '', color: C.violet },
  website:      { label: 'Website',        glyph: '', color: C.violet },
};

type Status = ZmotChannelAudit['status'];

const STATUS_STYLE: Record<Status, { label: string; color: string }> = {
  forte:   { label: 'Forte',   color: C.emerald },
  medio:   { label: 'Médio',   color: C.amber },
  fraco:   { label: 'Fraco',   color: C.destructive },
  ausente: { label: 'Ausente', color: C.mid },
};

const s = StyleSheet.create({
  block: {
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: C.mid,
    marginBottom: 4,
  },
  narrativeCard: {
    flexDirection: 'row',
    backgroundColor: C.surface,
  },
  narrativeAccent: {
    width: 3,
    backgroundColor: C.red,
  },
  narrativeInner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  narrativeText: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.55,
  },
  channelCard: {
    backgroundColor: C.surface,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  channelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  channelName: {
    flex: 1,
    fontSize: 10,
    fontWeight: 600,
    color: C.ink,
  },
  channelStatus: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  channelFinding: {
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  quickWinRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: C.surface,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 3,
  },
  quickWinGlyph: {
    width: 14,
    fontSize: 10,
    color: C.emerald,
    fontWeight: 700,
    marginRight: 6,
  },
  quickWinText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
  priorityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: C.surface,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 3,
  },
  priorityBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: C.red,
    color: C.white,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: 700,
    paddingTop: 3,
    marginRight: 8,
  },
  priorityText: {
    flex: 1,
    fontSize: 9.5,
    color: C.ink,
    lineHeight: 1.5,
  },
});


export function ZmotRenderer({ output }: { output: ZmotOutput }) {
  if (!output) return null;
  const audits = (output.channel_audits ?? []).filter(
    (c) => c && CHANNEL_LABEL[c.channel],
  );
  const quickWins = output.quick_wins ?? [];
  const priorities = output.priority_actions ?? [];

  return (
    <View>
      {output.overall_narrative ? (
        <View style={s.block} wrap={false}>
          <Text style={s.sectionLabel}>Leitura do Maestro</Text>
          <View style={s.narrativeCard}>
            <View style={s.narrativeAccent} />
            <View style={s.narrativeInner}>
              <Paragraphs text={output.overall_narrative} style={s.narrativeText} />
            </View>
          </View>
        </View>
      ) : null}

      {audits.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>Auditoria por canal</Text>
          {audits.map((au, i) => {
            const meta = CHANNEL_LABEL[au.channel];
            const st = STATUS_STYLE[au.status as Status] ?? STATUS_STYLE.ausente;
            return (
              <View key={i} style={s.channelCard} wrap={false}>
                <View style={s.channelHeader}>
                  <Text style={s.channelName}>
                    <Text style={{ color: meta.color }}>{meta.glyph} </Text>
                    {meta.label}
                  </Text>
                  <Text style={[s.channelStatus, { color: st.color }]}>
                    {st.label}
                  </Text>
                </View>
                {au.finding ? (
                  <Text style={s.channelFinding}>{au.finding}</Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {quickWins.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>Quick wins (7 dias)</Text>
          {quickWins.map((q, i) => (
            <View key={i} style={s.quickWinRow} wrap={false}>
              <Text style={s.quickWinGlyph}>✓</Text>
              <Text style={s.quickWinText}>{q}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {priorities.length > 0 ? (
        <View style={s.block}>
          <Text style={s.sectionLabel}>Prioridades 30 dias</Text>
          {priorities.map((a, i) => (
            <View key={i} style={s.priorityRow} wrap={false}>
              <Text style={s.priorityBadge}>{i + 1}</Text>
              <Text style={s.priorityText}>{a}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
