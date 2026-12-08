-- Academia do Gestor — o certificado passa a ser um PDF que a equipe sobe.
--
-- DECISÃO DE PRODUTO, COM UMA CONSEQUÊNCIA ASSUMIDA
--
-- O certificado deixa de ser gerado pelo sistema e passa a ser um arquivo
-- único, desenhado pela equipe e entregue igual para todo mundo. Foi escolha
-- consciente depois de a alternativa ser apresentada: um PDF estático não tem
-- como carregar o nome de quem concluiu, então **o certificado sai sem o nome
-- do aluno**. Quem quiser personalizar preenche à mão depois.
--
-- A alternativa que preserva o nome — subir só a ARTE e o sistema escrever
-- nome, data e código por cima — continua possível: o componente
-- `CertificadoPdf` e o teste de render dele ficam no repositório, e o painel do
-- admin oferece esse modelo para download como ponto de partida do design.
--
-- E, também por escolha: sem arquivo cadastrado, **ninguém baixa nada**. O
-- botão não aparece em vez de cair num modelo provisório.

-- ============================================================================
-- 1) O modelo
-- ============================================================================

-- Singleton: um certificado para o programa inteiro. O CHECK em `id` é o que
-- impede uma segunda linha aparecer e ninguém saber qual vale.
CREATE TABLE IF NOT EXISTS academia.certificado_modelo (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),
  file_path   text NOT NULL,
  file_name   text NOT NULL,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE academia.certificado_modelo IS
  'PDF do certificado, subido pela equipe e entregue igual a todo aluno que '
  'concluir. Uma linha só, por construção.';

ALTER TABLE academia.certificado_modelo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "academia.certificado_modelo: staff gerencia" ON academia.certificado_modelo
  FOR ALL TO authenticated
  USING (academia.is_staff())
  WITH CHECK (academia.is_staff());

-- O aluno não lê a tabela: ele pergunta pela RPC abaixo, que já cruza com a
-- conclusão dele. Dar SELECT aqui entregaria o caminho do arquivo a quem não
-- concluiu.
GRANT SELECT, INSERT, UPDATE, DELETE ON academia.certificado_modelo TO authenticated;

-- ============================================================================
-- 2) Quem já concluiu
-- ============================================================================

CREATE OR REPLACE FUNCTION academia.concluiu()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM academia.matriculas m
     WHERE m.id = academia.my_matricula_id()
       AND m.completed_at IS NOT NULL
  );
$$;

GRANT EXECUTE ON FUNCTION academia.concluiu() TO authenticated;

-- O que a tela do aluno pergunta. Devolve zero linhas em dois casos, e os dois
-- significam "não há botão": o aluno não concluiu, ou ninguém subiu o arquivo.
CREATE OR REPLACE FUNCTION academia.meu_certificado_arquivo()
 RETURNS TABLE(file_path text, file_name text, concluido_em timestamptz, codigo text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT cm.file_path, cm.file_name, m.completed_at,
         upper(substr(replace(m.id::text, '-', ''), 1, 8))
    FROM academia.matriculas m
    CROSS JOIN academia.certificado_modelo cm
   WHERE m.id = academia.my_matricula_id()
     AND m.completed_at IS NOT NULL;
$$;

GRANT EXECUTE ON FUNCTION academia.meu_certificado_arquivo() TO authenticated;

-- ============================================================================
-- 3) O arquivo
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('academia-certificados', 'academia-certificados', false, 20971520, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- A policy espelha a regra da tabela, e acrescenta a conclusão.
--
-- É a lição do vazamento do gabarito outra vez: aqui `academia.has_access()`
-- deixaria QUALQUER matriculado baixar o certificado no primeiro dia de aula —
-- um diploma para quem não terminou. O gate é ter concluído.
CREATE POLICY "Academia certificado: leitura" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'academia-certificados'
    AND (academia.is_staff() OR academia.concluiu())
  );

CREATE POLICY "Academia certificado: staff envia" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'academia-certificados' AND academia.is_staff());

CREATE POLICY "Academia certificado: staff substitui" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'academia-certificados' AND academia.is_staff());

CREATE POLICY "Academia certificado: staff remove" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'academia-certificados' AND academia.is_staff());
