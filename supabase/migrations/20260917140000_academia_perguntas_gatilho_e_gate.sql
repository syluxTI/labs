-- Academia — as Perguntas do vídeo ganham MINUTAGEM e um modo que só libera
-- acertando.
--
-- Duas mudanças, e as duas são de produto:
--
-- 1. O gatilho por SEGUNDO deixa de ser teoria. A coluna `trigger_at_seconds`
--    existe desde a criação da tabela, mas nenhuma tela jamais a preencheu — o
--    formulário do admin gravava `trigger_at_seconds = NULL` fixo e só oferecia
--    a porcentagem. Porcentagem é uma referência ruim para quem monta a aula:
--    o conteúdo acontece aos 3min12, não "aos 47%", e qualquer recorte do vídeo
--    move todos os gatilhos de lugar. Nada muda no banco aqui: o CHECK
--    `ck_academia_avaliacao_trigger` já aceita exatamente UM dos dois. O que
--    muda é a UI passar a usar a coluna, e este COMMENT registrar o contrato.
--
-- 2. `require_correct`: a pergunta abre por cima do vídeo e NÃO fecha enquanto
--    o aluno não acerta — tentativas ilimitadas, sem porta de saída. É mais
--    forte que `blocks_video`, que só interrompe e sempre admitiu "responder
--    depois".
--
-- Nada disto é o gate de verdade — quem impede de avançar continua sendo
-- `academia.mark_aula_complete`, que exige tentativa aprovada. Estas colunas
-- decidem a EXPERIÊNCIA dentro do vídeo.

ALTER TABLE academia.avaliacoes
  ADD COLUMN IF NOT EXISTS require_correct boolean NOT NULL DEFAULT false;

-- Só as Perguntas abrem sozinhas dentro do vídeo; prova e atividade não têm o
-- que travar. Sem esta trava, um admin ligaria o modo numa prova de módulo e o
-- efeito seria nenhum — pior que um erro, porque parece configurado.
ALTER TABLE academia.avaliacoes DROP CONSTRAINT IF EXISTS ck_academia_avaliacao_require_correct;
ALTER TABLE academia.avaliacoes ADD CONSTRAINT ck_academia_avaliacao_require_correct CHECK (
  NOT require_correct OR (scope = 'aula' AND kind = 'exercicio')
);

COMMENT ON COLUMN academia.avaliacoes.require_correct IS
  'Perguntas do vídeo: o diálogo não fecha enquanto o aluno não acerta (tentativas ilimitadas). '
  'Implica blocks_video. Questão sem gabarito (dissertativa/upload) não trava — não há o que conferir na hora.';

COMMENT ON COLUMN academia.avaliacoes.trigger_at_seconds IS
  'Minutagem exata em que as Perguntas abrem, em segundos desde o início do vídeo. '
  'Alternativa a trigger_at_percent — o CHECK ck_academia_avaliacao_trigger exige exatamente um dos dois.';

COMMENT ON COLUMN academia.avaliacoes.trigger_at_percent IS
  'Ponto do vídeo em que as Perguntas abrem, em % da duração. '
  'Alternativa a trigger_at_seconds — o CHECK ck_academia_avaliacao_trigger exige exatamente um dos dois.';

-- `require_correct` precisa chegar ao aluno: é o front que decide se o diálogo
-- tem saída. A view pública das questões continua sem `answer` — o gabarito
-- segue sem descer, e a conferência de cada resposta continua sendo
-- academia.verificar_resposta, no servidor.
