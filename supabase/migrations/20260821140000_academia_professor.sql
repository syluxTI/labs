-- Academia — quem conduz a devolutiva passa a se chamar PROFESSOR.
--
-- Decisão de produto: na Academia o papel é de ensino, não de consultoria. O
-- Vanguard e o CORE seguem com "consultor", porque lá é consultoria mesmo — a
-- palavra muda só dentro deste produto.
--
-- O que muda aqui é EXCLUSIVAMENTE texto que o aluno lê. As colunas
-- (`consultant_user_id`) e o nome do campo de saída (`consultor_nome`) ficam:
-- renomear coluna e assinatura de RPC por causa de rótulo quebraria o front
-- inteiro e as integrações, sem ganho nenhum para quem usa. O preço é um
-- descasamento entre a palavra do banco e a da tela, que fica registrado neste
-- comentário e no da própria função.

-- `minha_ata_devolutiva` tinha 'Consultor BRL' como nome de exibição quando o
-- perfil não tem `full_name` — e esse texto aparece na ata que o aluno lê.
CREATE OR REPLACE FUNCTION academia.minha_ata_devolutiva()
 RETURNS TABLE(
   meeting_id uuid, session_date date, ata jsonb, aprovada_em timestamptz,
   consultor_nome text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  -- `consultor_nome` continua sendo o nome do campo: é contrato com o front
  -- (useAcademiaAta.ts, AcademiaReunioes.tsx). O VALOR é que passa a dizer
  -- professor.
  SELECT m.id, m.session_date, m.ata, m.ata_approved_at,
         COALESCE(p.full_name, 'Professor BRL')
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.ata_status = 'approved'
     AND m.ata IS NOT NULL
   ORDER BY m.session_date DESC
   LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION academia.minha_ata_devolutiva() TO authenticated;

COMMENT ON COLUMN academia.meetings.consultant_user_id IS
  'Quem conduz a devolutiva. Na interface da Academia esse papel se chama '
  'PROFESSOR; o nome da coluna ficou de quando o produto reusava o vocabulário '
  'da consultoria, e renomear custaria mais do que vale.';
