-- Academia do Gestor — o aluno com dor em VENDAS passa a cair com o RAFAEL,
-- consultor de Comercial. Pedido da equipe (2026-09-24).
--
-- Caso que originou o pedido: zczxsdsdgdsggdsgcxzczcxc@brleducacao.com.br, cujo
-- diagnóstico apontou vendas e que ficou sem horário nenhum. A seção 3 confere
-- o desfecho na identidade dele.
--
-- ATENÇÃO: é uma migration de DADOS. Ao mergear na `main` a integração do
-- Supabase roda isto em PRODUÇÃO automaticamente.
--
-- O PROBLEMA QUE ISTO RESOLVE
--
-- Desde 20260921200000 a devolutiva vai para o especialista da área em que o
-- aluno foi pior, e a regra é ESTRITA: área conhecida sem ninguém que a cubra
-- não cai para outra pessoa — o aluno simplesmente não recebe horário nenhum
-- (`academia-get-availability` devolve `motivo: "sem_professor_da_area"`, e a
-- tela dele mostra "Estamos escolhendo seu consultor").
--
-- O mapa `area → especialidade` já diz que `vendas` é atendida por `comercial`
-- (seed da mesma migração). O que faltava era o outro lado da junção: NENHUM
-- professor elegível tinha a especialidade `comercial` em
-- `shared.consultant_specialties`, então `academia.professores_da_area('vendas')`
-- voltava vazio e a dor de vendas travava.
--
-- POR QUE NO SQL E NÃO NA TELA: o editor de Especialidades
-- (`EditUsuarioDialog`) só aparece quando o papel de plataforma do usuário é
-- `consultant`. O pool da Academia, porém, aceita qualquer pessoa de
-- `staff_profiles` como professor. Se o Rafael estiver na plataforma com outro
-- papel (cs, manager, commercial…), a especialidade dele é INALCANÇÁVEL pela
-- UI. Esta migration escreve direto na tabela — que não tem nenhuma restrição
-- de papel — e não encosta em `user_roles`.
--
-- O QUE ESTA MIGRATION NÃO FAZ, de propósito:
--   • NÃO altera o papel de ninguém (`public.user_roles` não é tocada).
--   • NÃO remove especialidade de ninguém — é INSERT idempotente, nunca DELETE.
--   • NÃO encosta em nenhum outro consultor: toda escrita é chaveada no
--     `user_id` do Rafael.
--
-- O QUE ELA FAZ e vale destacar: se o Rafael já estiver no pool de professores
-- com `active = false`, a linha é REATIVADA (`active = true`). Foi pedido
-- explícito — "consultor válido dentro da Academia" — e linha pausada fica
-- fora de `professores_elegiveis()`, reproduzindo o mesmo sintoma que esta
-- migration existe para corrigir.
--
-- CHAVEADO POR NOME, com trava. A convenção do repo é chavear por `user_id`
-- (ver 20260922130000: "há três Luis Henrique em profiles"), mas aqui o id não
-- foi informado. A busca exige EXATAMENTE UM perfil de staff casando com o
-- padrão: zero ou mais de um e o bloco não faz nada, gritando no log do deploy.
-- Nunca escolhe "o primeiro" — designar o Rafael errado é pior que não designar.

-- ───────────────────────────────────────────────────────────────────────────
-- 1. A assimilação vendas → comercial (defensivo)
-- ───────────────────────────────────────────────────────────────────────────
--
-- Já vem do seed de 20260921200000. Repetido aqui como rede: se por qualquer
-- motivo a linha não existir em prod, o resto desta migration não teria efeito
-- nenhum e o sintoma seria idêntico ao de antes. `ON CONFLICT DO NOTHING` faz
-- disto um no-op no caso normal.

INSERT INTO academia.especialidade_da_area (area, specialty)
VALUES ('vendas', 'comercial')
ON CONFLICT (area, specialty) DO NOTHING;

-- ───────────────────────────────────────────────────────────────────────────
-- 2. O Rafael cobre Comercial
-- ───────────────────────────────────────────────────────────────────────────

DO $$
DECLARE
  -- Troque por um e-mail (`lower(p.email) = '...'`) se houver mais de um
  -- Rafael Pereira no staff — o bloco avisa no log quando for o caso.
  v_padrao constant text := '%rafael%pereira%';
  v_user   uuid;
  v_n      int;
  v_nome   text;
  v_email  text;
  v_ativo  boolean;
  v_cal    boolean;
  v_esp    text;
BEGIN
  SELECT count(*) INTO v_n
    FROM public.profiles p
    JOIN public.staff_profiles sp ON sp.id = p.id
   WHERE lower(coalesce(p.full_name, '')) LIKE v_padrao;

  IF v_n <> 1 THEN
    RAISE WARNING
      '[rafael-vendas] % perfis de staff casam com "%" — nada foi alterado. '
      'Rode o SELECT do rodapé e troque a busca pelo e-mail exato.',
      v_n, v_padrao;
    RETURN;
  END IF;

  SELECT p.id, p.full_name, p.email
    INTO v_user, v_nome, v_email
    FROM public.profiles p
    JOIN public.staff_profiles sp ON sp.id = p.id
   WHERE lower(coalesce(p.full_name, '')) LIKE v_padrao;

  -- A especialidade: é isto que põe o Rafael dentro de
  -- `academia.professores_da_area('vendas')`.
  INSERT INTO shared.consultant_specialties (user_id, specialty)
  VALUES (v_user, 'comercial')
  ON CONFLICT (user_id, specialty) DO NOTHING;

  -- E o pool de professores da Academia, que é a outra metade de
  -- `professores_elegiveis()`.
  --
  -- `DO UPDATE SET active = true`, e não `DO NOTHING`: o pedido é que o Rafael
  -- fique VÁLIDO como consultor da Academia, e linha pausada (`active = false`)
  -- é excluída de `professores_elegiveis()` — ficaria no pool sem receber nada,
  -- que é o mesmo sintoma de antes. Se ele estava pausado de propósito, esta é
  -- a reativação pedida, e o NOTICE abaixo registra o estado final.
  INSERT INTO academia.cs_pool (user_id, papel, active)
  VALUES (v_user, 'professor', true)
  ON CONFLICT (user_id, papel) DO UPDATE SET active = true;

  SELECT cp.active INTO v_ativo
    FROM academia.cs_pool cp
   WHERE cp.user_id = v_user AND cp.papel = 'professor';

  SELECT sp.google_calendar_connected INTO v_cal
    FROM public.staff_profiles sp
   WHERE sp.id = v_user;

  SELECT string_agg(cs.specialty, ', ' ORDER BY cs.specialty) INTO v_esp
    FROM shared.consultant_specialties cs
   WHERE cs.user_id = v_user;

  RAISE NOTICE
    '[rafael-vendas] % (%) — especialidades: % | professor no pool: % | Google Calendar: %',
    v_nome, v_email, coalesce(v_esp, '—'), coalesce(v_ativo, false), coalesce(v_cal, false);

  -- As três condições de `professores_elegiveis()` + especialidade. As duas
  -- primeiras esta migration resolve; a terceira depende da pessoa.
  IF NOT coalesce(v_ativo, false) THEN
    -- Não deveria acontecer: o upsert acima força active = true. Se cair aqui,
    -- algo reverteu a linha entre as duas instruções — e isso precisa aparecer.
    RAISE WARNING
      '[rafael-vendas] % continua com active = false no pool mesmo após o '
      'upsert. Confira o switch "Consultor" em Academia › Admin › Quem atende '
      'as reuniões.', v_nome;
  END IF;

  IF NOT coalesce(v_cal, false) THEN
    RAISE WARNING
      '[rafael-vendas] % está SEM Google Calendar conectado. '
      '`professores_elegiveis()` exclui quem não tem agenda, então o aluno com '
      'dor em vendas continua sem horário até ele conectar.', v_nome;
  END IF;
END $$;

-- ───────────────────────────────────────────────────────────────────────────
-- 3. O aluno que ficou preso em VENDAS
-- ───────────────────────────────────────────────────────────────────────────
--
-- zczxsdsdgdsggdsgcxzczcxc@brleducacao.com.br — o caso que originou o pedido.
--
-- ESTE BLOCO NÃO ESCREVE NADA. Não existe "consultor designado" por aluno para
-- escrever: a devolutiva não é atribuída, é ESCOLHIDA no instante em que o
-- aluno abre a agenda (`academia-get-availability` chama
-- `professor_da_vez(area)`) e congelada em `academia.meetings.area_dor` só
-- quando ele marca. Ou seja, o que libera o Rafael para ESTE aluno é
-- exatamente a seção 2 — a partir dela ele passa a ser quem cobre `vendas`, e
-- com a fila restrita a quem cobre a área, é ele que aparece.
--
-- O que este bloco faz é CONFERIR isso na identidade do aluno e falar alto se
-- ainda estiver travado: sem ele, a migration "passa" e o aluno continua na
-- tela "Estamos escolhendo seu consultor" sem ninguém saber.

DO $$
DECLARE
  v_email     constant text := 'zczxsdsdgdsggdsgcxzczcxc@brleducacao.com.br';
  v_user      uuid;
  v_matricula uuid;
  v_area      text;
  v_bloco     text;
  v_nota      numeric;
  v_prof      uuid;
  v_prof_nome text;
BEGIN
  SELECT u.id INTO v_user FROM auth.users u WHERE lower(u.email) = lower(v_email);

  IF v_user IS NULL THEN
    RAISE WARNING '[rafael-vendas] aluno % não existe em auth.users — nada a conferir.', v_email;
    RETURN;
  END IF;

  -- A matrícula ATIVA é a mesma que `my_matricula_id()` resolve para ele; aqui
  -- o id vai explícito porque a migration não roda na sessão do aluno.
  SELECT m.id INTO v_matricula
    FROM academia.matriculas m
   WHERE m.user_id = v_user AND m.status = 'ativa'
   LIMIT 1;

  IF v_matricula IS NULL THEN
    RAISE WARNING '[rafael-vendas] % não tem matrícula ativa na Academia.', v_email;
    RETURN;
  END IF;

  SELECT d.area, d.bloco_titulo, d.nota
    INTO v_area, v_bloco, v_nota
    FROM academia.area_da_dor(v_matricula) d;

  IF v_area IS NULL THEN
    RAISE WARNING
      '[rafael-vendas] % não tem diagnóstico concluído com bloco pontuado — '
      'sem área da dor, a devolutiva cai no pool inteiro.', v_email;
    RETURN;
  END IF;

  -- Quem a fila entrega para essa dor DEPOIS das escritas acima.
  v_prof := academia.professor_da_vez(v_area);
  SELECT p.full_name INTO v_prof_nome FROM public.profiles p WHERE p.id = v_prof;

  RAISE NOTICE
    '[rafael-vendas] % — dor: % (bloco "%", nota %) | consultor da vez: %',
    v_email, v_area, v_bloco, v_nota, coalesce(v_prof_nome, '— NINGUÉM —');

  IF v_prof IS NULL THEN
    RAISE WARNING
      '[rafael-vendas] % continua SEM consultor para a dor "%". A seção 2 não '
      'bastou: confira no rodapé se o Rafael está no pool como professor, '
      'ativo e com Google Calendar conectado.', v_email, v_area;
  ELSIF v_area <> 'vendas' THEN
    -- O pedido falava em vendas; se a dor dele for outra, o consultor será
    -- outro — e isso precisa aparecer, não ser descoberto na reunião.
    RAISE WARNING
      '[rafael-vendas] atenção: a dor de % é "%", não "vendas". A devolutiva '
      'dele vai para o especialista dessa área.', v_email, v_area;
  END IF;
END $$;

-- ───────────────────────────────────────────────────────────────────────────
-- Conferência (rodar depois, no SQL Editor)
-- ───────────────────────────────────────────────────────────────────────────
--
--   -- Quem cobre vendas agora (vazio = ainda travado):
--   select p.full_name, p.email
--     from academia.professores_da_area('vendas') a
--     join public.profiles p on p.id = a.user_id;
--
--   -- De quem é a próxima devolutiva de cada área:
--   select ea.area,
--          (select count(*) from academia.professores_da_area(ea.area)) as professores,
--          academia.professor_da_vez(ea.area)                           as proximo
--     from (select distinct area from academia.especialidade_da_area) ea
--    order by ea.area;
--
--   -- Estado completo do Rafael, se algo acima vier vazio:
--   select p.full_name, p.email,
--          cp.papel, cp.active as pool_ativo,
--          sp.google_calendar_connected as calendar_ok,
--          coalesce(string_agg(cs.specialty, ', '), '— sem especialidade —') as especialidades
--     from public.profiles p
--     left join academia.cs_pool cp              on cp.user_id = p.id and cp.papel = 'professor'
--     left join public.staff_profiles sp         on sp.id = p.id
--     left join shared.consultant_specialties cs on cs.user_id = p.id
--    where lower(p.full_name) like '%rafael%pereira%'
--    group by 1,2,3,4,5;
--
-- NÃO use `academia.proxima_vez_por_area()` para conferir no SQL Editor: ela
-- tem `WHERE academia.is_staff()` dentro e, rodando como `postgres`
-- (`auth.uid()` nulo), devolve zero linhas — parece que nenhuma área tem
-- consultor. O painel do admin, logado, mostra a mesma coisa corretamente.
