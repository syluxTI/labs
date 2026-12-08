-- Excluir módulo estourava chave estrangeira quando havia avaliação nele.
--
-- `admin_delete_modulo` decide entre APAGAR e ARQUIVAR olhando o que aponta
-- para o módulo. A conta considerava `aulas` e `materiais` e esquecia
-- `avaliacoes` — então um módulo com prova ou atividade caía no `DELETE` e
-- voltava com
--
--   23503: update or delete on table "modulos" violates foreign key constraint
--          "avaliacoes_modulo_id_fkey" on table "avaliacoes"
--
-- na cara de quem clicou.
--
-- O inventário real de quem referencia `academia.modulos`, tirado do catálogo:
--
--   aulas.modulo_id       RESTRICT   já era checado
--   materiais.modulo_id   RESTRICT   já era checado
--   avaliacoes.modulo_id  RESTRICT   NÃO era  <-- o defeito
--
-- Vale notar que a irmã `admin_delete_aula` sempre contou `avaliacoes` na
-- soma dela. As duas foram escritas juntas e só uma aprendeu; é o mesmo
-- padrão de falha que deixou `disciplina_id` de fora da criação de módulo.
--
-- ARQUIVAR, e não apagar em cascata: é o que a função já faz para materiais e
-- para aulas arquivadas, e é o que `admin_delete_aula` faz quando encontra
-- avaliação. Apagar a avaliação junto levaria as tentativas e respostas dos
-- alunos com ela.
--
-- E entra uma REDE: se um dia outra tabela passar a referenciar módulo, o
-- `DELETE` degrada para arquivamento em vez de devolver 23503 cru. Esta é a
-- segunda vez que uma migração posterior acrescenta um filho e uma função
-- anterior não fica sabendo — a rede transforma a próxima ocorrência em
-- comportamento aceitável em vez de erro na tela.

CREATE OR REPLACE FUNCTION academia.admin_delete_modulo(p_modulo_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE v_aulas integer;
BEGIN
  IF NOT academia.is_admin() THEN
    RAISE EXCEPTION 'Apenas admin pode excluir módulos';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM academia.modulos m WHERE m.id = p_modulo_id) THEN
    RAISE EXCEPTION 'Módulo % não encontrado', p_modulo_id;
  END IF;

  SELECT count(*) INTO v_aulas FROM academia.aulas a
   WHERE a.modulo_id = p_modulo_id AND a.deleted_at IS NULL;
  IF v_aulas > 0 THEN
    RAISE EXCEPTION 'Módulo ainda tem % aula(s). Remova ou mova as aulas antes de excluir.', v_aulas;
  END IF;

  -- Idem admin_delete_aula: buraco no sort_order é inofensivo.
  IF EXISTS (SELECT 1 FROM academia.aulas a WHERE a.modulo_id = p_modulo_id)
     OR EXISTS (SELECT 1 FROM academia.materiais mt WHERE mt.modulo_id = p_modulo_id)
     OR EXISTS (SELECT 1 FROM academia.avaliacoes v WHERE v.modulo_id = p_modulo_id) THEN
    UPDATE academia.modulos
       SET deleted_at = now(), is_published = false, updated_at = now()
     WHERE id = p_modulo_id;
    RETURN 'archived';
  END IF;

  BEGIN
    DELETE FROM academia.modulos WHERE id = p_modulo_id;
    RETURN 'deleted';
  EXCEPTION WHEN foreign_key_violation THEN
    -- Alguém novo aponta para módulo. Arquiva em vez de estourar.
    UPDATE academia.modulos
       SET deleted_at = now(), is_published = false, updated_at = now()
     WHERE id = p_modulo_id;
    RETURN 'archived';
  END;
END;
$$;
