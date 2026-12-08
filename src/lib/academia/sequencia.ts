/**
 * Os marcos da sequência de dias.
 *
 * O QUE NÃO ESTÁ AQUI, e é a decisão que importa: **a sequência efetiva**.
 *
 * O `streak_atual` gravado no banco envelhece — quem acessou pela última vez há
 * cinco dias continua com o número antigo na linha. A regra que transforma isso
 * em "zero" (`ultimo_dia < ontem`) mora no SQL, e SÓ no SQL: tanto
 * `registrar_acesso()` quanto `staff_listar_alunos()` já devolvem o valor
 * efetivo, calculado com o "hoje" do servidor em America/Sao_Paulo.
 *
 * Reimplementar essa regra em TypeScript daria duas fontes para a mesma
 * verdade, e a segunda ainda usaria o relógio do browser — que é o cliente,
 * parte hostil, num fuso qualquer. É o mesmo raciocínio que tirou o cadeado da
 * trilha do front e o pôs no servidor: manter a regra em dois lugares garante
 * que um dia eles discordem, e a divergência aparece do pior jeito.
 *
 * Aqui ficam só os marcos, que são aritmética pura sobre um número já pronto.
 */

/** De quantos em quantos dias a sequência é comemorada. */
export const PASSO_DO_MARCO = 5;

/** A sequência atual é um marco (5, 10, 15...). Zero não é. */
export function ehMarco(sequencia: number): boolean {
  return sequencia > 0 && sequencia % PASSO_DO_MARCO === 0;
}

/**
 * O próximo marco a alcançar.
 *
 * Estando EM um marco, o próximo é o seguinte — parar em 5 e dizer "faltam 0
 * para 5" seria a tela comemorando para sempre o que já passou.
 */
export function proximoMarco(sequencia: number): number {
  const base = Math.max(0, Math.floor(sequencia));
  return (Math.floor(base / PASSO_DO_MARCO) + 1) * PASSO_DO_MARCO;
}


/* -------------------------------------------------------------------------- */
/* A fita da semana                                                            */
/* -------------------------------------------------------------------------- */

/** Domingo a sábado, como o calendário brasileiro. */
export const INICIAIS_DOS_DIAS = ["D", "S", "T", "Q", "Q", "S", "S"] as const;

/**
 * Os sete dias da semana que contém `diaISO`, de domingo a sábado.
 *
 * A ÂNCORA VEM DO SERVIDOR (`registrar_acesso` devolve o dia em
 * America/Sao_Paulo), e toda a conta aqui é feita em UTC de propósito. Parece
 * contraditório e não é: uma vez que o dia certo chegou como texto
 * "AAAA-MM-DD", somar e subtrair dias em UTC é aritmética pura de calendário —
 * usar o fuso local do browser é que reintroduziria o erro, deslocando a semana
 * inteira para quem está fora do horário de Brasília.
 *
 * O meio-dia no parse é a proteção clássica: `new Date("2026-08-26")` nasce à
 * meia-noite UTC, e qualquer deslize de fuso empurraria a data para o dia
 * anterior.
 */
export function semanaDe(diaISO: string): string[] {
  const base = new Date(`${diaISO}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return [];

  const domingo = new Date(base);
  domingo.setUTCDate(base.getUTCDate() - base.getUTCDay());

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(domingo);
    d.setUTCDate(domingo.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}
