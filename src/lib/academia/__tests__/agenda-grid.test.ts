import { describe, expect, it } from "vitest";
import {
  aguardandoComparecimento,
  minutosEntre,
  somarMinutos,
  estadoDoDia,
  gradeDoMes,
  proximasReunioes,
  reunioesDoDia,
  temReuniaoAtiva,
} from "@/lib/academia/agenda-grid";

/**
 * A grade da agenda.
 *
 * `vitest.config.ts` fixa TZ=UTC. As datas abaixo são construídas com
 * `new Date(ano, mes, dia)` (construtor local, sem fuso na string) justamente
 * para não depender disso — `new Date("2026-09-01")` seria meia-noite UTC e
 * viraria 31/ago em -03.
 */

const dia = (a: number, m: number, d: number) => new Date(a, m - 1, d);

const reuniao = (data: string, hora: string, status = "scheduled", presenca?: string | null) => ({
  session_date: data,
  start_time: hora,
  status,
  attendance_answer: presenca ?? null,
});

describe("gradeDoMes", () => {
  // Setembro de 2026 começa numa TERÇA: duas células de preenchimento antes.
  it("preenche o começo até o primeiro dia cair no lugar certo", () => {
    const { dias } = gradeDoMes(dia(2026, 9, 1));
    expect(dias[0].getDay()).toBe(0); // sempre começa no domingo
    expect(dias).toHaveLength(2 + 30);
    expect(dias[2].getDate()).toBe(1);
  });

  // O erro por um que o cálculo de linhas esconde: 32 dias precisam de 5 linhas,
  // e 5 linhas * 7 = 35 células. Errar aqui achata ou estica a grade inteira.
  it("as linhas cobrem todos os dias", () => {
    for (const m of [1, 2, 5, 8, 9, 12]) {
      const { dias, linhas } = gradeDoMes(dia(2026, m, 1));
      expect(linhas * 7).toBeGreaterThanOrEqual(dias.length);
      expect((linhas - 1) * 7).toBeLessThan(dias.length);
    }
  });

  // Fevereiro de 2027 começa numa segunda e tem 28 dias: exatamente 29 células.
  it("não preenche o fim do mês", () => {
    const { dias } = gradeDoMes(dia(2027, 2, 1));
    expect(dias[dias.length - 1].getDate()).toBe(28);
  });
});

describe("estadoDoDia", () => {
  const setembro = dia(2026, 9, 1);

  it("dia útil vazio não tem cadeado nem bolinha", () => {
    const e = estadoDoDia(dia(2026, 9, 2), setembro, [], []);
    expect(e.fechado).toBe(false);
    expect(e.reunioes).toBe(0);
    expect(e.motivoDoCadeado).toBeNull();
  });

  it("sábado e domingo fecham", () => {
    expect(estadoDoDia(dia(2026, 9, 5), setembro, [], []).fechado).toBe(true);
    expect(estadoDoDia(dia(2026, 9, 6), setembro, [], []).fechado).toBe(true);
  });

  // 7 de setembro é feriado nacional.
  it("feriado fecha, com cadeado fraco", () => {
    const e = estadoDoDia(dia(2026, 9, 7), setembro, [], []);
    expect(e.fechado).toBe(true);
    expect(e.bloqueioExplicito).toBe(false);
    expect(e.motivoDoCadeado).toBe("Feriado");
  });

  // A distinção que a tela usa para decidir a opacidade do cadeado: só o
  // bloqueio MANUAL é sólido. Perder isso faz feriado parecer bloqueio da
  // pessoa, e alguém vai tentar remover um bloqueio que não existe.
  it("bloqueio manual é o único explícito, e ganha do resto na mensagem", () => {
    const e = estadoDoDia(dia(2026, 9, 2), setembro, [], [{ block_date: "2026-09-02" }]);
    expect(e.bloqueioExplicito).toBe(true);
    expect(e.motivoDoCadeado).toBe("Há bloqueio de agenda neste dia");
  });

  it("bloqueio em fim de semana ainda conta como explícito", () => {
    const e = estadoDoDia(dia(2026, 9, 5), setembro, [], [{ block_date: "2026-09-05" }]);
    expect(e.bloqueioExplicito).toBe(true);
  });

  // A bolinha conta reunião ATIVA. Se cancelada contasse, um dia inteiro de
  // remarcações apareceria cheio — e é o dia mais vazio que existe.
  it("cancelada não vira bolinha, mas é contada à parte", () => {
    const e = estadoDoDia(dia(2026, 9, 2), setembro, [
      reuniao("2026-09-02", "10:00"),
      reuniao("2026-09-02", "14:00", "cancelled"),
    ], []);
    expect(e.reunioes).toBe(1);
    expect(e.canceladas).toBe(1);
  });

  it("realizada e não-comparecimento continuam ocupando o dia", () => {
    const e = estadoDoDia(dia(2026, 9, 2), setembro, [
      reuniao("2026-09-02", "10:00", "completed"),
      reuniao("2026-09-02", "11:00", "no_show"),
    ], []);
    expect(e.reunioes).toBe(2);
  });

  it("célula de preenchimento sai apagada", () => {
    expect(estadoDoDia(dia(2026, 8, 31), setembro, [], []).foraDoMes).toBe(true);
    expect(estadoDoDia(dia(2026, 9, 1), setembro, [], []).foraDoMes).toBe(false);
  });

  it("reunião de outro dia não vaza para este", () => {
    const e = estadoDoDia(dia(2026, 9, 2), setembro, [reuniao("2026-09-03", "10:00")], []);
    expect(e.reunioes).toBe(0);
  });
});

describe("reunioesDoDia", () => {
  const lista = [
    reuniao("2026-09-02", "15:00"),
    reuniao("2026-09-02", "09:00", "cancelled"),
    reuniao("2026-09-02", "11:00"),
    reuniao("2026-09-03", "08:00"),
  ];

  it("ordena por horário e joga as canceladas para o fim", () => {
    const r = reunioesDoDia(dia(2026, 9, 2), lista);
    expect(r.map((x) => x.start_time)).toEqual(["11:00", "15:00", "09:00"]);
  });

  it("dia sem nada devolve lista vazia", () => {
    expect(reunioesDoDia(dia(2026, 9, 10), lista)).toEqual([]);
  });
});

describe("proximasReunioes", () => {
  const hoje = dia(2026, 9, 10);
  const lista = [
    reuniao("2026-09-08", "10:00"),
    reuniao("2026-09-12", "14:00"),
    reuniao("2026-09-10", "16:00"),
    reuniao("2026-09-11", "09:00", "cancelled"),
  ];

  // Hoje ENTRA: uma reunião que começou há dez minutos ainda é a próxima para
  // quem está olhando a agenda.
  it("inclui hoje, exclui o passado e as canceladas", () => {
    expect(proximasReunioes(lista, hoje).map((r) => r.session_date)).toEqual([
      "2026-09-10",
      "2026-09-12",
    ]);
  });

  it("respeita o limite", () => {
    const muitas = Array.from({ length: 20 }, (_, i) =>
      reuniao(`2026-09-${String(11 + i).padStart(2, "0")}`, "10:00"),
    );
    expect(proximasReunioes(muitas, hoje, 3)).toHaveLength(3);
  });
});

describe("aguardandoComparecimento", () => {
  const hoje = dia(2026, 9, 10);

  // O buraco que a agenda fecha: sem tela, a devolutiva ficava 'scheduled' para
  // sempre e ninguém sabia se o aluno apareceu.
  it("pega a que passou e ninguém respondeu", () => {
    const r = aguardandoComparecimento([reuniao("2026-09-08", "10:00")], hoje);
    expect(r).toHaveLength(1);
  });

  it("não pega a que já foi respondida", () => {
    expect(
      aguardandoComparecimento([reuniao("2026-09-08", "10:00", "scheduled", "attended")], hoje),
    ).toHaveLength(0);
  });

  it("não pega cancelada nem futura nem a de hoje", () => {
    expect(
      aguardandoComparecimento(
        [
          reuniao("2026-09-08", "10:00", "cancelled"),
          reuniao("2026-09-12", "10:00"),
          reuniao("2026-09-10", "10:00"),
        ],
        hoje,
      ),
    ).toHaveLength(0);
  });
});

describe("temReuniaoAtiva", () => {
  it("só reunião que ainda vale impede bloquear o dia", () => {
    const d = dia(2026, 9, 2);
    expect(temReuniaoAtiva(d, [reuniao("2026-09-02", "10:00")])).toBe(true);
    expect(temReuniaoAtiva(d, [reuniao("2026-09-02", "10:00", "cancelled")])).toBe(false);
    expect(temReuniaoAtiva(d, [reuniao("2026-09-02", "10:00", "completed")])).toBe(false);
  });
});

describe("somarMinutos", () => {
  it("soma normal", () => {
    expect(somarMinutos("14:00", 60)).toBe("15:00");
    expect(somarMinutos("09:30", 90)).toBe("11:00");
  });

  it("aceita o formato com segundos que vem do banco", () => {
    expect(somarMinutos("14:00:00", 30)).toBe("14:30");
  });

  // O caso que erra calado: sem o limite, 23:30 + 1h daria "24:30" — um fim
  // MENOR que o início depois de comparado como texto, recusado pelo banco sem
  // explicação.
  it("não passa da meia-noite", () => {
    expect(somarMinutos("23:30", 60)).toBe("23:59");
    expect(somarMinutos("23:00", 90)).toBe("23:59");
  });

  it("o resultado sempre é maior que o início", () => {
    for (const h of ["08:00", "12:15", "22:45", "23:50"]) {
      for (const d of [30, 60, 90]) {
        expect(somarMinutos(h, d) > h.slice(0, 5)).toBe(true);
      }
    }
  });

  it("preenche com zero à esquerda", () => {
    expect(somarMinutos("08:05", 30)).toBe("08:35");
    expect(somarMinutos("00:00", 60)).toBe("01:00");
  });
});

describe("minutosEntre", () => {
  it("mede a duração atual, para o campo já abrir certo", () => {
    expect(minutosEntre("14:00", "15:00")).toBe(60);
    expect(minutosEntre("14:00:00", "15:30:00")).toBe(90);
    expect(minutosEntre("09:00", "09:30")).toBe(30);
  });

  it("volta ao ponto de partida quando somado", () => {
    expect(somarMinutos("14:00", minutosEntre("14:00", "15:30"))).toBe("15:30");
  });
});
