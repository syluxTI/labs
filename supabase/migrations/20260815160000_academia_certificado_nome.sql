-- Academia do Gestor — o nome de quem concluiu sai impresso no certificado.
--
-- A migração anterior (20260815140000) entregava o PDF da equipe como está, e
-- o certificado saía sem o nome do aluno. Agora o arquivo subido vira a ARTE, e
-- o sistema carimba o nome por cima na hora do download.
--
-- O nome é o `full_name` do perfil na plataforma — não a empresa. Foi pedido
-- explicitamente, e faz sentido: quem concluiu o curso é a pessoa.
--
-- Onde o nome cai na folha muda com a arte, então vira configuração em vez de
-- número escondido no código: cada desenho põe a linha do nome numa altura
-- diferente, e sem isso o texto sairia por cima de uma moldura em metade dos
-- casos.

ALTER TABLE academia.certificado_modelo
  -- Distância do topo, em % da altura da página.
  ADD COLUMN IF NOT EXISTS nome_topo_pct numeric(5,2) NOT NULL DEFAULT 52,
  -- Tamanho da fonte em pontos. O front encolhe sozinho se o nome não couber.
  ADD COLUMN IF NOT EXISTS nome_tamanho  integer NOT NULL DEFAULT 28;

DO $$
BEGIN
  ALTER TABLE academia.certificado_modelo
    ADD CONSTRAINT ck_academia_certificado_posicao
    CHECK (nome_topo_pct >= 0 AND nome_topo_pct <= 100 AND nome_tamanho BETWEEN 8 AND 72);
EXCEPTION WHEN duplicate_object THEN NULL;
END;
$$;

-- Passa a devolver o nome do aluno e onde escrevê-lo.
--
-- Continua devolvendo zero linhas para quem não concluiu ou quando não há
-- arquivo — os dois casos significam "não há botão", e o gate é do servidor.
--
-- DROP antes do CREATE porque o tipo de retorno mudou (colunas novas), e
-- `CREATE OR REPLACE` recusa isso.
DROP FUNCTION IF EXISTS academia.meu_certificado_arquivo();

CREATE OR REPLACE FUNCTION academia.meu_certificado_arquivo()
 RETURNS TABLE(
   file_path text, file_name text, concluido_em timestamptz, codigo text,
   aluno_nome text, nome_topo_pct numeric, nome_tamanho integer
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT cm.file_path, cm.file_name, m.completed_at,
         upper(substr(replace(m.id::text, '-', ''), 1, 8)),
         -- O nome da PESSOA. Cai para o e-mail só se o perfil estiver sem
         -- nome — certificado em branco seria pior que certificado com login.
         COALESCE(NULLIF(btrim(p.full_name), ''), p.email, 'Aluno'),
         cm.nome_topo_pct, cm.nome_tamanho
    FROM academia.matriculas m
    CROSS JOIN academia.certificado_modelo cm
    LEFT JOIN public.profiles p ON p.id = m.user_id
   WHERE m.id = academia.my_matricula_id()
     AND m.completed_at IS NOT NULL;
$$;

GRANT EXECUTE ON FUNCTION academia.meu_certificado_arquivo() TO authenticated;
