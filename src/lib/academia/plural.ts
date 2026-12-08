/**
 * Plural em português, com o zero certo.
 *
 * POR QUE EXISTE: o repositório tem umas quarenta pluralizações inline e elas
 * usam TRÊS critérios diferentes — `=== 1`, `!== 1` e `> 1`. Os três concordam
 * de 1 para cima e divergem exatamente em zero, onde `> 1` produz
 * "0 atividade". Como os cartões da trilha contam coisas que podem não existir,
 * o caso limite é a regra e não a exceção.
 *
 * Recebe as duas formas por extenso em vez de colar um "s": português tem
 * plural irregular demais (questão/questões, disponível/disponíveis) para
 * concatenação funcionar.
 */
export function plural(quantidade: number, singular: string, plural: string): string {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}
