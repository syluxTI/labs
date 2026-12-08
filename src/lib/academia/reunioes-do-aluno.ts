/**
 * As conversas do aluno com a equipe, separadas no tempo.
 *
 * A pergunta "já aconteceu?" precisa do FIM da reunião, e não do início: uma
 * conversa das 10h às 11h, olhada às 10h30, está acontecendo agora — mandá-la
 * para "anteriores" tiraria da tela justamente o link que a pessoa foi buscar.
 */

export interface ReuniaoDoAluno {
  meeting_id: string;
  kind: string;
  titulo: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
  status: string;
  meeting_url: string | null;
  consultor_nome: string;
  tem_ata: boolean;
}

/** O instante em que a reunião termina, no fuso de quem está olhando. */
export function fimDaReuniao(r: { session_date: string; end_time: string }): Date {
  // Sem `Z`: a data e a hora vêm do banco já no horário do Brasil, e ler como
  // UTC jogaria a reunião três horas para trás.
  return new Date(`${r.session_date}T${r.end_time}`);
}

export function jaAconteceu(r: ReuniaoDoAluno, agora: Date): boolean {
  return fimDaReuniao(r).getTime() < agora.getTime();
}

/**
 * Divide entre as que ainda vêm e as que já foram.
 *
 * As próximas vêm da mais PERTO para a mais longe (é a que a pessoa quer
 * primeiro); as anteriores, da mais recente para a mais antiga.
 */
export function separarNoTempo(
  reunioes: ReuniaoDoAluno[],
  agora: Date,
): { proximas: ReuniaoDoAluno[]; anteriores: ReuniaoDoAluno[] } {
  const proximas: ReuniaoDoAluno[] = [];
  const anteriores: ReuniaoDoAluno[] = [];

  for (const r of reunioes) {
    (jaAconteceu(r, agora) ? anteriores : proximas).push(r);
  }

  const chave = (r: ReuniaoDoAluno) => `${r.session_date}T${r.start_time}`;
  proximas.sort((a, b) => chave(a).localeCompare(chave(b)));
  anteriores.sort((a, b) => chave(b).localeCompare(chave(a)));

  return { proximas, anteriores };
}

/** Só as conversas avulsas: a devolutiva e a conclusão têm tela própria. */
export function apenasConversas(reunioes: ReuniaoDoAluno[]): ReuniaoDoAluno[] {
  return reunioes.filter((r) => r.kind === "cs");
}
