-- Academia do Gestor — materiais práticos e livro didático pelo admin.
--
-- A tabela `academia.materiais` existe desde o Bloco 1 e o aluno já lê e baixa,
-- mas nunca houve tela para SUBIR nada: só dava para inserir no banco na mão.
-- Esta migração fecha dois buracos que aparecem no caminho de construir essa
-- tela — um deles é uma falha de segurança real.
SET check_function_bodies = false;

-- ===========================================================================
-- 1. FALHA: o gabarito vazava pelo Storage
-- ===========================================================================
--
-- A RLS de `academia.materiais` esconde do aluno as linhas com
-- `kind = 'gabarito'` e as despublicadas. A policy do BUCKET, porém, liberava
-- qualquer objeto para qualquer matriculado:
--
--   USING (bucket_id = 'academia-materiais' AND academia.has_access())
--
-- Esconder a linha não esconde o arquivo. Pior: com essa policy o aluno também
-- LISTA o bucket (a listagem é um SELECT em storage.objects), então nem
-- precisava adivinhar o caminho — bastava pedir a lista e baixar. Verificado
-- contra o stack local: aluno matriculado listou a raiz, entrou na pasta e
-- baixou o PDF do gabarito com HTTP 200.
--
-- Isso derruba na prática a decisão do Bloco 2 de que gabarito não chega ao
-- browser (a view `questoes_publicas` existe exatamente para isso), e ficaria
-- pior com a tela de upload, que passa a colocar gabaritos ali de propósito.
--
-- O conserto é a policy do Storage espelhar a da tabela: o aluno só enxerga o
-- objeto se existir um material VISÍVEL PARA ELE apontando para aquele caminho.
-- De quebra fecha os PDFs de `diagnostico-import/`, que não têm linha em
-- materiais e por isso também estavam legíveis.

DROP POLICY IF EXISTS "Academia materiais: read" ON storage.objects;
CREATE POLICY "Academia materiais: read" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'academia-materiais'
    AND (
      academia.is_admin()
      OR (
        academia.has_access()
        AND EXISTS (
          SELECT 1
            FROM academia.materiais m
           WHERE m.file_path = storage.objects.name
             AND m.is_published
             AND m.kind <> 'gabarito'
        )
      )
    )
  );

-- ===========================================================================
-- 2. Tipos de arquivo: material prático não é só PDF
-- ===========================================================================
--
-- O bucket nasceu aceitando só `application/pdf` e `application/epub+zip`, o
-- que serve para o livro didático mas inviabiliza o "material prático" — que na
-- prática é planilha modelo, apresentação e documento editável. A lista segue
-- EXPLÍCITA (e não nula, que liberaria qualquer coisa, inclusive executável).
UPDATE storage.buckets
   SET allowed_mime_types = ARRAY[
         'application/pdf',
         'application/epub+zip',
         -- Office moderno e legado: quem monta o material exporta dos dois.
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'application/vnd.ms-excel',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation',
         'application/vnd.ms-powerpoint',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/msword',
         'text/csv',
         'image/png',
         'image/jpeg',
         'application/zip'
       ]
 WHERE id = 'academia-materiais';

-- ===========================================================================
-- 3. Reordenar materiais
-- ===========================================================================

-- Sem as duas fases que `_renumber_aulas` precisa: `materiais.sort_order` não
-- tem índice único, então não há colisão intermediária a evitar.
CREATE OR REPLACE FUNCTION academia.admin_reorder_materiais(p_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode reordenar materiais';
  END IF;

  UPDATE academia.materiais m
     SET sort_order = (t.ord - 1)::integer
    FROM unnest(p_ids) WITH ORDINALITY AS t(mid, ord)
   WHERE m.id = t.mid;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.admin_reorder_materiais(uuid[]) TO authenticated, service_role;

-- ===========================================================================
-- 4. Excluir material
-- ===========================================================================

-- Diferente de `admin_delete_aula`, que ARQUIVA: material não tem histórico
-- pendurado (ninguém "conclui" um PDF), então apagar é apagar. O arquivo no
-- Storage é removido pelo cliente logo depois — daí devolvermos o caminho, para
-- ele não precisar ter lido a linha antes.
CREATE OR REPLACE FUNCTION academia.admin_delete_material(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_path text;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode excluir materiais';
  END IF;

  DELETE FROM academia.materiais WHERE id = p_id RETURNING file_path INTO v_path;
  IF v_path IS NULL THEN
    RAISE EXCEPTION 'Material não encontrado';
  END IF;
  RETURN v_path;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.admin_delete_material(uuid) TO authenticated, service_role;
