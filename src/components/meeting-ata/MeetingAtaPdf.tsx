import { Buffer } from "buffer";
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import {
  Document,
  Font,
  Page,
  Text,
  View,
  StyleSheet,
  Image,
} from "@react-pdf/renderer";
import { formatMeetingDate, formatShortDate, type MeetingAta } from "@/lib/meeting-ata";

const _brlLogoUrl = new URL("../../assets/brl-educacao.png", import.meta.url);
const brlLogo = _brlLogoUrl.protocol === "file:" ? _brlLogoUrl.pathname : _brlLogoUrl.href;

Font.register({
  family: "Sora",
  fonts: [
    { src: "/fonts/Sora-Regular.ttf", fontWeight: 400 },
    { src: "/fonts/Sora-SemiBold.ttf", fontWeight: 600 },
    { src: "/fonts/Sora-Bold.ttf", fontWeight: 700 },
  ],
});

Font.registerHyphenationCallback((word: string) => [word]);

const BORDEAUX = "#93000E";
const GREY = "#686868";
const TEXT_DARK = "#1a1a1a";
const TEXT_MED = "#444444";
const TEXT_LIGHT = "#888888";
const BORDER = "#e0e0e0";

const s = StyleSheet.create({
  page: {
    padding: 48,
    fontFamily: "Sora",
    fontSize: 11,
    color: TEXT_DARK,
    backgroundColor: "#ffffff",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderBottom: `2 solid ${BORDEAUX}`,
    paddingBottom: 10,
    marginBottom: 18,
  },
  companyName: {
    fontFamily: "Sora",
    fontWeight: 700,
    fontSize: 22,
    color: BORDEAUX,
    maxWidth: 380,
  },
  dateText: {
    fontFamily: "Sora",
    fontWeight: 400,
    fontSize: 10,
    color: TEXT_MED,
  },
  meetingLabel: {
    fontFamily: "Sora",
    fontWeight: 600,
    fontSize: 14,
    color: TEXT_DARK,
    marginBottom: 20,
  },
  section: {
    marginBottom: 18,
  },
  sectionTitle: {
    fontFamily: "Sora",
    fontWeight: 700,
    fontSize: 10,
    color: BORDEAUX,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 6,
  },
  participantsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  participantChip: {
    backgroundColor: "#f4e8ea",
    color: BORDEAUX,
    fontSize: 10,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 10,
    marginRight: 6,
    marginBottom: 4,
  },
  summaryText: {
    fontSize: 11,
    lineHeight: 1.55,
    color: TEXT_MED,
    textAlign: "justify",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  stepBullet: {
    width: 10,
    fontSize: 12,
    lineHeight: 1.4,
    color: BORDEAUX,
    fontFamily: "Sora",
    fontWeight: 700,
  },
  stepActivity: {
    flex: 1,
    fontSize: 11,
    lineHeight: 1.4,
    color: TEXT_DARK,
  },
  stepDate: {
    fontSize: 10,
    color: GREY,
    fontFamily: "Sora",
    fontWeight: 600,
    marginLeft: 8,
    minWidth: 80,
    textAlign: "right",
  },
  emptyHint: {
    fontSize: 10,
    color: TEXT_LIGHT,
    fontStyle: "italic",
  },
  footer: {
    position: "absolute",
    bottom: 40,
    left: 48,
    right: 48,
    alignItems: "center",
  },
  footerLogo: {
    width: 110,
    objectFit: "contain",
  },
});

export interface MeetingAtaPdfProps {
  companyName: string;
  meetingDate: string; // ISO YYYY-MM-DD
  meetingLabel: string;
  ata: MeetingAta;
}

export function MeetingAtaPdf({ companyName, meetingDate, meetingLabel, ata }: MeetingAtaPdfProps) {
  const nextSteps = Array.isArray(ata.next_steps) ? ata.next_steps : [];
  const participants = Array.isArray(ata.participants) ? ata.participants : [];

  return (
    <Document>
      <Page size="A4" style={s.page}>
        <View style={s.headerRow}>
          <Text style={s.companyName}>{companyName}</Text>
          <Text style={s.dateText}>{formatMeetingDate(meetingDate)}</Text>
        </View>

        <Text style={s.meetingLabel}>{meetingLabel}</Text>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Participantes</Text>
          {participants.length > 0 ? (
            <View style={s.participantsRow}>
              {participants.map((p, i) => (
                <Text key={`${p}-${i}`} style={s.participantChip}>{p}</Text>
              ))}
            </View>
          ) : (
            <Text style={s.emptyHint}>Nenhum participante registrado.</Text>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Resumo da reunião</Text>
          {ata.summary?.trim() ? (
            <Text style={s.summaryText}>{ata.summary.trim()}</Text>
          ) : (
            <Text style={s.emptyHint}>Resumo não disponível.</Text>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Próximas atividades / Passos</Text>
          {nextSteps.length > 0 ? (
            nextSteps.map((step, i) => (
              <View key={i} style={s.stepRow}>
                <Text style={s.stepBullet}>•</Text>
                <Text style={s.stepActivity}>{step.atividade}</Text>
                <Text style={s.stepDate}>{step.data ? formatShortDate(step.data) : "—"}</Text>
              </View>
            ))
          ) : (
            <Text style={s.emptyHint}>Sem atividades pendentes identificadas.</Text>
          )}
        </View>

        <View style={s.footer} fixed>
          <Image src={brlLogo} style={s.footerLogo} />
        </View>
      </Page>
    </Document>
  );
}
