-- academia.ensure_matricula: `min(uuid)` não existe no Postgres.
--
-- O DEFEITO: a função escolhe a empresa do aluno com
-- `SELECT count(*), min(uc.company_id)`. Não há agregado `min` para `uuid` no
-- PostgreSQL 17 (ele só chega no 18), então o servidor devolve
--
--   42883: function min(uuid) does not exist
--
-- e a função inteira aborta.
--
-- POR QUE ISSO PASSOU DESPERCEBIDO: a linha só é ALCANÇADA quando o aluno ainda
-- não tem matrícula — logo acima, `my_matricula_id()` devolve cedo para quem já
-- tem. Ou seja, a função funciona para todo mundo que já está matriculado e
-- falha para exatamente quem ela existe para atender: o aluno novo. Quem já
-- tinha matrícula (criada por seed ou pelo admin) nunca encostou no erro.
--
-- No front o estrago era silencioso: `useEnsureMatricula` é uma query, o erro
-- ia para o console e a tela seguia com `matricula = null` — o aluno novo
-- entrava na Academia sem matrícula, que é a âncora de TODO o progresso
-- (aula_completions, aula_video_progress, boas_vindas_progresso e a etapa da
-- jornada referenciam matricula_id).
--
-- A CORREÇÃO é só a forma de escolher o uuid. `(array_agg(...))[1]` é válido
-- para qualquer tipo, e o valor escolhido não é ambíguo na prática: as duas
-- linhas seguintes já recusam `v_count = 0` e `v_count > 1`, então quando ele é
-- usado existe uma empresa e uma só. O resto do corpo é idêntico ao de
-- 20260812140002.

CREATE OR REPLACE FUNCTION academia.ensure_matricula()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
DECLARE v_id uuid; v_company uuid; v_count int;
BEGIN
  IF NOT academia.has_access(auth.uid()) THEN
    RAISE EXCEPTION 'Sem acesso à Academia do Gestor';
  END IF;

  v_id := academia.my_matricula_id();
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;

  SELECT count(*), (array_agg(uc.company_id))[1] INTO v_count, v_company
    FROM shared.users_companies uc
    JOIN shared.company_entitlements ce
      ON ce.company_id = uc.company_id
     AND ce.product = 'academia'::public.product_name
     AND ce.status IN ('active', 'trialing')
   WHERE uc.user_id = auth.uid();

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Nenhuma empresa com Academia liberada para este usuário';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Usuário pertence a % empresas com Academia; matrícula precisa ser criada pelo admin', v_count;
  END IF;

  INSERT INTO academia.matriculas (user_id, company_id)
  VALUES (auth.uid(), v_company)
  ON CONFLICT (company_id, user_id) DO UPDATE SET status = 'ativa'
  RETURNING id INTO v_id;

  PERFORM academia.log_evento(v_id, 'matricula_criada', 'matriculas', v_id);
  RETURN v_id;
END;
$$;
