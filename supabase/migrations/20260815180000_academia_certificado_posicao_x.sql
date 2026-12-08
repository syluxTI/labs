-- Academia do Gestor — o admin marca a posição do nome clicando no certificado.
--
-- A migração anterior guardava só a altura (`nome_topo_pct`), porque o nome
-- saía sempre centralizado na horizontal. Com o posicionamento por clique, isso
-- deixa de bastar: quem clica num ponto espera o nome ALI, e uma arte pode
-- perfeitamente ter a linha do nome fora do centro (ao lado de um selo, por
-- exemplo).
--
-- O nome é centralizado NO PONTO clicado — não à esquerda dele. É o que faz o
-- clique cair no meio da linha em branco, que é como as pessoas miram.

ALTER TABLE academia.certificado_modelo
  ADD COLUMN IF NOT EXISTS nome_x_pct numeric(5,2) NOT NULL DEFAULT 50;

DO $$
BEGIN
  ALTER TABLE academia.certificado_modelo
    ADD CONSTRAINT ck_academia_certificado_x
    CHECK (nome_x_pct >= 0 AND nome_x_pct <= 100);
EXCEPTION WHEN duplicate_object THEN NULL;
END;
$$;

DROP FUNCTION IF EXISTS academia.meu_certificado_arquivo();

CREATE OR REPLACE FUNCTION academia.meu_certificado_arquivo()
 RETURNS TABLE(
   file_path text, file_name text, concluido_em timestamptz, codigo text,
   aluno_nome text, nome_topo_pct numeric, nome_x_pct numeric, nome_tamanho integer
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT cm.file_path, cm.file_name, m.completed_at,
         upper(substr(replace(m.id::text, '-', ''), 1, 8)),
         COALESCE(NULLIF(btrim(p.full_name), ''), p.email, 'Aluno'),
         cm.nome_topo_pct, cm.nome_x_pct, cm.nome_tamanho
    FROM academia.matriculas m
    CROSS JOIN academia.certificado_modelo cm
    LEFT JOIN public.profiles p ON p.id = m.user_id
   WHERE m.id = academia.my_matricula_id()
     AND m.completed_at IS NOT NULL;
$$;

GRANT EXECUTE ON FUNCTION academia.meu_certificado_arquivo() TO authenticated;
