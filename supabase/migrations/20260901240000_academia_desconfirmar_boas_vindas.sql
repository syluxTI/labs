-- Academia — desmarcar a confirmação de um vídeo de boas-vindas.
--
-- `confirmar_passo_boas_vindas` ganhou a inversa. Desmarcar apaga a linha do
-- progresso e, quando o aluno ainda está no comecinho (etapa 'diagnostico'),
-- rebobina a matrícula para 'boas_vindas' — e é isso que faz `minha_jornada()`
-- fechar de volta as abas de Início e Diagnóstico, porque o portão `v_bv` exige
-- etapa = 'boas_vindas' com passo publicado sem confirmar. A trava continua
-- toda no servidor, como no resto da jornada.
--
-- O rebobinar PARA no diagnóstico de propósito: quem já concluiu o diagnóstico
-- (etapa 'devolutiva' em diante) construiu progresso real — sessão concluída,
-- devolutiva marcada, trilha aberta — e desmarcar um vídeo de apresentação não
-- pode demolir isso. É o espelho do guard da confirmação ("reconfirmar um passo
-- não pode rebobinar quem já avançou"). Nesses casos a RPC recusa com uma
-- mensagem clara em vez de desmarcar sem efeito nenhum: um checkbox que
-- desmarca e não muda nada ensinaria que a trava não funciona.

CREATE OR REPLACE FUNCTION academia.desconfirmar_passo_boas_vindas(p_passo_id uuid)
 RETURNS academia.etapa
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_etapa     academia.etapa;
  v_apagou    int;
  v_voltou    int;
BEGIN
  v_matricula := academia.my_matricula_id();
  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sem matrícula ativa na Academia';
  END IF;

  SELECT m.etapa INTO v_etapa FROM academia.matriculas m WHERE m.id = v_matricula;
  IF v_etapa NOT IN ('boas_vindas', 'diagnostico') THEN
    RAISE EXCEPTION 'Você já avançou além do diagnóstico — os vídeos de boas-vindas ficam confirmados.';
  END IF;

  DELETE FROM academia.boas_vindas_progresso
   WHERE passo_id = p_passo_id AND matricula_id = v_matricula;
  GET DIAGNOSTICS v_apagou = ROW_COUNT;

  -- Só volta a etapa quando algo foi de fato desmarcado; o log sai só na
  -- transição real, como na confirmação.
  IF v_apagou > 0 THEN
    UPDATE academia.matriculas
       SET etapa = 'boas_vindas'
     WHERE id = v_matricula AND etapa = 'diagnostico';
    GET DIAGNOSTICS v_voltou = ROW_COUNT;
    IF v_voltou > 0 THEN
      PERFORM academia.log_evento(v_matricula, 'boas_vindas_reabertas', 'matriculas', v_matricula);
    END IF;
  END IF;

  SELECT m.etapa INTO v_etapa FROM academia.matriculas m WHERE m.id = v_matricula;
  RETURN v_etapa;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.desconfirmar_passo_boas_vindas(uuid)
  TO authenticated, service_role;
