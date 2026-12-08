import { describe, expect, it } from "vitest";
import {
  apenasConversas,
  jaAconteceu,
  separarNoTempo,
  type ReuniaoDoAluno,
} from "@/lib/academia/reunioes-do-aluno";

const r = (
  id: string,
  data: string,
  inicio: string,
  fim: string,
  kind = "cs",
): ReuniaoDoAluno => ({
  meeting_id: id,
  kind,
  titulo: id,
  session_date: data,
  start_time: inicio,
  end_time: fim,
  status: "scheduled",
  meeting_url: null,
  consultor_nome: "Equipe",
  tem_ata: false,
});

describe("jaAconteceu", () => {
  // O caso que erra e tira da tela justamente o que a pessoa foi buscar: a
  // reunião EM ANDAMENTO. Se a conta usasse o início, às 10h30 ela já seria
  // "anterior" e o link do Meet sumiria.
  it("reunião em andamento ainda NÃO aconteceu", () => {
    const agora = new Date("2026-09-05T10:30:00");
    expect(jaAconteceu(r("a", "2026-09-05", "10:00", "11:00"), agora)).toBe(false);
  });

  it("terminada conta como anterior", () => {
    const agora = new Date("2026-09-05T11:30:00");
    expect(jaAconteceu(r("a", "2026-09-05", "10:00", "11:00"), agora)).toBe(true);
  });

  it("no minuto exato do fim ainda não passou", () => {
    const agora = new Date("2026-09-05T11:00:00");
    expect(jaAconteceu(r("a", "2026-09-05", "10:00", "11:00"), agora)).toBe(false);
  });

  it("futura não aconteceu", () => {
    const agora = new Date("2026-09-01T10:00:00");
    expect(jaAconteceu(r("a", "2026-09-05", "10:00", "11:00"), agora)).toBe(false);
  });

  it("aceita a hora com segundos, como vem do banco", () => {
    const agora = new Date("2026-09-05T11:30:00");
    expect(jaAconteceu(r("a", "2026-09-05", "10:00:00", "11:00:00"), agora)).toBe(true);
  });
});

describe("separarNoTempo", () => {
  const agora = new Date("2026-09-10T12:00:00");
  const lista = [
    r("depois", "2026-09-20", "10:00", "11:00"),
    r("antes", "2026-09-01", "10:00", "11:00"),
    r("logo", "2026-09-11", "09:00", "10:00"),
    r("ontem", "2026-09-09", "15:00", "16:00"),
  ];

  it("as próximas vêm da mais perto para a mais longe", () => {
    expect(separarNoTempo(lista, agora).proximas.map((x) => x.meeting_id)).toEqual([
      "logo",
      "depois",
    ]);
  });

  it("as anteriores vêm da mais recente para a mais antiga", () => {
    expect(separarNoTempo(lista, agora).anteriores.map((x) => x.meeting_id)).toEqual([
      "ontem",
      "antes",
    ]);
  });

  it("nada some na divisão", () => {
    const { proximas, anteriores } = separarNoTempo(lista, agora);
    expect(proximas.length + anteriores.length).toBe(lista.length);
  });

  it("lista vazia não quebra", () => {
    expect(separarNoTempo([], agora)).toEqual({ proximas: [], anteriores: [] });
  });

  // Duas no mesmo dia precisam sair na ordem do relógio, não na de chegada.
  it("desempata pelo horário dentro do mesmo dia", () => {
    const mesmoDia = [
      r("tarde", "2026-09-15", "16:00", "17:00"),
      r("manha", "2026-09-15", "09:00", "10:00"),
    ];
    expect(separarNoTempo(mesmoDia, agora).proximas.map((x) => x.meeting_id)).toEqual([
      "manha",
      "tarde",
    ]);
  });
});

describe("apenasConversas", () => {
  it("devolutiva e conclusão ficam de fora — elas têm tela própria", () => {
    const lista = [
      r("conversa", "2026-09-05", "10:00", "11:00", "cs"),
      r("devolutiva", "2026-09-06", "10:00", "11:00", "devolutiva"),
      r("conclusao", "2026-09-07", "10:00", "11:00", "conclusao"),
    ];
    expect(apenasConversas(lista).map((x) => x.meeting_id)).toEqual(["conversa"]);
  });
});
