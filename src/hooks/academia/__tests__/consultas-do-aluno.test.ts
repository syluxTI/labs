import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Guarda de regressão sobre o CÓDIGO-FONTE, e não sobre o comportamento.
 *
 * O bug que motiva o teste: as consultas das telas do aluno não filtravam por
 * usuário — confiavam na RLS para isso. Só que as policies da Academia dizem
 * `matricula_id = my_matricula_id() OR is_staff()`, porque a equipe precisa ler
 * o progresso dos alunos para acompanhar. Resultado: alguém do time abrindo a
 * TELA DO ALUNO via a sessão de diagnóstico mais recente de qualquer aluno
 * (com as respostas dele), a trilha com as conclusões de todo mundo somadas e
 * as boas-vindas marcadas como confirmadas.
 *
 * A regra: RLS decide o que PODE ser lido; a consulta decide DE QUEM é o dado
 * pedido. Confundir os dois faz a tela mentir sobre a identidade do dono.
 *
 * O teste lê o fonte porque é o único jeito de trancar isso sem montar um
 * Supabase falso inteiro — o mesmo caminho de `ContentRenderer-reveal.test.tsx`.
 */
const RAIZ = join(process.cwd(), "src/hooks/academia");

function fonte(arquivo: string): string {
  return readFileSync(join(RAIZ, arquivo), "utf8");
}

/** Recorta o corpo de uma função exportada, para a asserção não vazar para a vizinha. */
function corpoDe(codigo: string, nomeDaFuncao: string): string {
  const inicio = codigo.indexOf(`export function ${nomeDaFuncao}(`);
  expect(inicio, `não achei ${nomeDaFuncao}`).toBeGreaterThan(-1);
  const proxima = codigo.indexOf("\nexport function ", inicio + 1);
  return codigo.slice(inicio, proxima === -1 ? undefined : proxima);
}

describe("consultas das telas do aluno", () => {
  const casos: { arquivo: string; funcao: string; tabela: string }[] = [
    { arquivo: "useAcademiaDiagnostico.ts", funcao: "useDiagnosticoSessao", tabela: "diagnostico_sessoes" },
    { arquivo: "useAcademiaTrilha.ts", funcao: "useAcademiaCompletedAulas", tabela: "aula_completions" },
    { arquivo: "useAcademiaTrilha.ts", funcao: "useAcademiaVideoProgress", tabela: "aula_video_progress" },
    { arquivo: "useAcademiaBoasVindas.ts", funcao: "useBoasVindasConfirmados", tabela: "boas_vindas_progresso" },
  ];

  for (const caso of casos) {
    it(`${caso.funcao} filtra por usuário, e não só pela RLS`, () => {
      const corpo = corpoDe(fonte(caso.arquivo), caso.funcao);
      expect(corpo).toContain(caso.tabela);
      expect(
        corpo.includes('.eq("user_id"') || corpo.includes('.eq("matricula_id"'),
        `${caso.funcao} lê ${caso.tabela} sem filtrar por usuário — com is_staff() na policy, ` +
          "isso devolve o dado de outro aluno na tela do aluno.",
      ).toBe(true);
    });
  }
});
