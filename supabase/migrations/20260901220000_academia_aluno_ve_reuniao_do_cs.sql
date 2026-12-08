-- Academia — o aluno passa a ver a reunião avulsa do CS.
--
-- O BURACO: a parte 2b criou `kind = 'cs'`, mas a tela de reuniões do aluno é
-- alimentada por `minha_devolutiva()`, que filtra `kind = 'devolutiva'`. Na
-- prática, o CS marca, o aluno recebe o convite do Google — e dentro da
-- plataforma não existe sinal nenhum da reunião. Ela só reaparece depois, se e
-- quando a ata for aprovada.
--
-- É pior do que "não mostra": o aluno que abre a Academia para achar o link não
-- encontra nada, e conclui que a reunião não existe.
--
-- Uma função nova em vez de afrouxar `minha_devolutiva()`: aquela alimenta o
-- fluxo de MARCAR a devolutiva (prazo, disponibilidade, relatório), e ele
-- depende de haver no máximo uma. Misturar os dois tipos ali quebraria o fluxo
-- que funciona para consertar o que falta.

CREATE OR REPLACE FUNCTION academia.minhas_reunioes()
 RETURNS TABLE (
   meeting_id     uuid,
   kind           text,
   titulo         text,
   session_date   date,
   start_time     time without time zone,
   end_time       time without time zone,
   status         text,
   meeting_url    text,
   consultor_nome text,
   tem_ata        boolean
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.id,
         m.kind,
         m.title,
         m.session_date,
         m.start_time,
         m.end_time,
         m.status,
         m.meeting_url,
         COALESCE(p.full_name, 'Equipe BRL'),
         -- Só ata APROVADA conta: em rascunho ela não existe para o aluno, e
         -- dizer "tem ata" abriria um link para nada.
         (m.ata_status = 'approved' AND m.ata IS NOT NULL)
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     -- Cancelada some da vista do aluno. Aqui é diferente da agenda da equipe,
     -- que mostra a riscada de propósito: para a equipe é histórico do dia;
     -- para o aluno é uma reunião que não vai acontecer.
     AND m.status <> 'cancelled'
   ORDER BY m.session_date DESC, m.start_time DESC;
$$;

GRANT EXECUTE ON FUNCTION academia.minhas_reunioes() TO authenticated, service_role;

COMMENT ON FUNCTION academia.minhas_reunioes() IS
  'Todas as reuniões do aluno, de qualquer tipo, canceladas de fora. Existe '
  'porque `minha_devolutiva()` filtra kind=devolutiva e a conversa avulsa do CS '
  'ficava invisível dentro da plataforma.';
