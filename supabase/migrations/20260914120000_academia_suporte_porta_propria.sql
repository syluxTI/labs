-- Academia — "Fale com a equipe" ganha porta própria, e cada aluno ganha o seu CS.
--
-- Três mudanças, na ordem em que aparecem:
--   1. `suporte` abre com a matrícula, e não mais junto com a trilha;
--   2. carteira de CS: toda matrícula ativa tem um CS responsável, escolhido por
--      rodízio no `cs_pool`, e a conversa do aluno passa a ser SÓ dele (e dos
--      admins);
--   3. a trilha do Luis Henrique da Silva Gomes é liberada de forma permanente.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- 1. POR QUE O SUPORTE SAI DE TRÁS DA TRILHA
--
-- Até aqui o canal de ajuda abria junto com a trilha, pelo mesmo carimbo
-- `trilha_aberta_em`:
--
--     IF v_trilha THEN
--       v_abas := v_abas || ARRAY['trilha', 'suporte'];
--     END IF;
--
-- Isso deixava o aluno sem canal de ajuda EXATAMENTE nas etapas em que ele mais
-- empaca: os vídeos de boas-vindas e o diagnóstico. O próprio
-- `AcademiaSidebar.tsx` já registrava o defeito por escrito — "fica registrado
-- que quem empacar nos vídeos ou no diagnóstico não terá como avisar por aqui".
--
-- Um canal de suporte que só abre depois de a pessoa conseguir passar sozinha
-- por tudo é um canal que nunca atende quem precisa dele. Agora `suporte` abre
-- junto com a matrícula: quem tem matrícula tem como falar com o time, sempre.
--
-- A TRILHA NÃO MUDA. Ela continua atrás do carimbo `trilha_aberta_em`, com toda
-- a razão descrita em 20260901230000 (carimbo monotônico, e não cálculo, para a
-- equipe reabrir um relatório sem fechar a trilha embaixo de um aluno).
-- ─────────────────────────────────────────────────────────────────────────────

-- O corpo abaixo é cópia literal da definição vigente (20260901230000), com as
-- duas linhas de `v_abas` trocadas. Copiado de propósito: `minha_jornada()`
-- ESCREVE (carimba `trilha_aberta_em`) e tem várias regras sutis — reescrevê-la
-- "do jeito que parece" quebraria a jornada sem erro nenhum aparecer.
CREATE OR REPLACE FUNCTION academia.minha_jornada()
 RETURNS TABLE (
   etapa              text,
   etapa_efetiva      text,
   boas_vindas_ok     boolean,
   diagnostico_ok     boolean,
   devolutiva_ok      boolean,
   devolutiva_marcada boolean,
   relatorio_ok       boolean,
   trilha_aberta      boolean,
   abas               text[]
 )
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
  v_etapa     academia.etapa;
  v_bv        boolean;
  v_diag      boolean;
  v_devo      boolean;
  v_marcada   boolean;
  v_rel       boolean;
  v_trilha    boolean;
  v_abas      text[];
  v_efetiva   text;
BEGIN
  v_matricula := academia.my_matricula_id();

  -- Sem matrícula não há jornada. Devolve uma linha mesmo assim, com só as
  -- boas-vindas: um resultado vazio seria indistinguível de "ainda carregando",
  -- e a tela desenharia cadeado onde deveria esperar.
  --
  -- E `suporte` NÃO entra aqui, mesmo sendo agora uma aba sempre aberta: a tela
  -- do suporte é uma conversa presa à matrícula (`ChatPainel matriculaId`).
  -- Sem matrícula não existe conversa para abrir — seria abrir uma porta para
  -- uma sala vazia.
  IF v_matricula IS NULL THEN
    RETURN QUERY SELECT 'boas_vindas'::text, 'boas_vindas'::text,
                        false, false, false, false, false, false,
                        ARRAY['boas_vindas']::text[];
    RETURN;
  END IF;

  -- Carimba se já dá. Idempotente: só escreve na primeira vez.
  PERFORM academia.abrir_trilha_se_puder(v_matricula);

  SELECT m.etapa, m.trilha_aberta_em IS NOT NULL
    INTO v_etapa, v_trilha
    FROM academia.matriculas m WHERE m.id = v_matricula;

  -- BOAS-VINDAS: nenhum passo publicado por confirmar, E existe ao menos um
  -- passo publicado. A segunda metade espelha a tela do aluno: com zero vídeos
  -- cadastrados não há o que "concluir", e abrir tudo por falta de conteúdo
  -- seria liberar a plataforma inteira por um descuido do cadastro. Quem já
  -- passou desta etapa não volta atrás — daí o OR.
  v_bv := (v_etapa <> 'boas_vindas')
       OR (
            EXISTS (SELECT 1 FROM academia.boas_vindas_passos p WHERE p.is_published)
            AND NOT EXISTS (
              SELECT 1 FROM academia.boas_vindas_passos p
               WHERE p.is_published
                 AND NOT EXISTS (
                   SELECT 1 FROM academia.boas_vindas_progresso g
                    WHERE g.passo_id = p.id AND g.matricula_id = v_matricula
                 )
            )
          );

  v_diag := EXISTS (
    SELECT 1 FROM academia.diagnostico_sessoes s
     WHERE s.matricula_id = v_matricula AND s.status = 'concluido'
  );

  v_devo := academia.devolutiva_realizada(v_matricula);

  -- Existe devolutiva marcada e não cancelada, tenha ela ocorrido ou não. Sem
  -- este campo o cadeado da trilha não sabe se deve dizer "marque a sua
  -- devolutiva" ou "aguarde a devolutiva que você já marcou" — duas mensagens
  -- opostas para o mesmo `devolutiva_ok = false`.
  v_marcada := EXISTS (
    SELECT 1 FROM academia.meetings m
     WHERE m.matricula_id = v_matricula
       AND m.kind = 'devolutiva'
       AND m.status <> 'cancelled'
  );

  v_rel := v_devo AND EXISTS (
    SELECT 1 FROM academia.diagnostico_sessoes s
     WHERE s.matricula_id = v_matricula
       AND s.relatorio_status = 'approved'
       AND s.relatorio IS NOT NULL
  );

  -- A LINHA QUE MUDA: `suporte` entra junto com as boas-vindas, para todo mundo
  -- que tem matrícula. Ver o cabeçalho deste arquivo.
  v_abas := ARRAY['boas_vindas', 'suporte']::text[];

  IF v_bv THEN
    v_abas := v_abas || ARRAY['inicio', 'diagnostico']::text[];
  END IF;

  -- REUNIÕES abre com o diagnóstico OU com qualquer reunião marcada.
  --
  -- O "ou" não é conveniência: o CS marca conversa avulsa com aluno em
  -- QUALQUER etapa, e sem esta cláusula o aluno receberia o convite pelo Google
  -- e encontraria um cadeado ao abrir a Academia para achar o link.
  IF v_diag OR EXISTS (
       SELECT 1 FROM academia.meetings m
        WHERE m.matricula_id = v_matricula AND m.status <> 'cancelled'
     ) THEN
    v_abas := v_abas || ARRAY['reunioes']::text[];
  END IF;

  -- A trilha segue sozinha atrás do carimbo. `suporte` saiu daqui.
  IF v_trilha THEN
    v_abas := v_abas || ARRAY['trilha']::text[];
  END IF;

  -- A etapa que o aluno DE FATO alcançou. A guardada para em 'devolutiva' e
  -- nada a avança dali; sem isto, o cartão do Início mandaria esperar uma
  -- devolutiva que já aconteceu.
  v_efetiva := CASE
                 WHEN v_etapa = 'concluida' THEN 'concluida'
                 WHEN v_trilha THEN 'trilha'
                 WHEN v_diag THEN 'devolutiva'
                 WHEN v_bv THEN 'diagnostico'
                 ELSE 'boas_vindas'
               END;

  RETURN QUERY SELECT v_etapa::text, v_efetiva, v_bv, v_diag, v_devo, v_marcada,
                      v_rel, v_trilha, v_abas;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.minha_jornada() TO authenticated, service_role;

COMMENT ON FUNCTION academia.minha_jornada() IS
  'Os fatos da jornada do aluno e as abas liberadas. ATENÇÃO: ela ESCREVE — '
  'carimba trilha_aberta_em quando as condições já valem, porque metade delas '
  'é temporal e não tem ator que a escreva. Idempotente e monotônica. '
  'A aba `suporte` NÃO depende da jornada: abre com a matrícula, porque um '
  'canal de ajuda que só abre no fim nunca atende quem precisa dele.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. CARTEIRA DE CS
--
-- O chat nasceu em GRUPO (20260814180000): qualquer pessoa do time atendia
-- qualquer aluno, porque a Academia não tinha vínculo CS↔matrícula. Agora tem.
--
-- • QUEM É O CS: rodízio por menor carga entre quem está ATIVO no `cs_pool`
--   com papel `cs`. Menor carga, e não "o próximo da fila", porque o pool muda —
--   quem entra no pool depois começa zerado e recebe os próximos até empatar.
--   Não exige Google Calendar conectado (o rodízio da devolutiva exige): atender
--   o chat não marca reunião.
--
-- • QUANDO: num trigger da própria `matriculas`, e não dentro de cada RPC que
--   matricula. São três portas hoje (`grant_company_product`,
--   `ensure_matricula`, reativação pela liberação) e amanhã haverá uma quarta; o
--   trigger é o único lugar que nenhuma delas esquece.
--
-- • QUEM VÊ A CONVERSA: o aluno, o CS dele e os admins. O resto do staff
--   (professor, comercial, CS de outro aluno) deixa de ver. A leitura da
--   TRAJETÓRIA do aluno continua global (`is_staff()`) — só o chat fechou.
--
-- • SEM CS NO POOL: a matrícula fica com `cs_user_id` NULL e a conversa fica com
--   os admins. É o mesmo destino de uma matrícula cujo CS saiu da empresa
--   (`ON DELETE SET NULL`). Nada fica sem ninguém.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE academia.matriculas
  ADD COLUMN IF NOT EXISTS cs_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_academia_matriculas_cs
  ON academia.matriculas (cs_user_id) WHERE cs_user_id IS NOT NULL;

COMMENT ON COLUMN academia.matriculas.cs_user_id IS
  'CS responsável pelo aluno. Preenchido por rodízio no cs_pool (papel cs) ao '
  'matricular. Só ele e os admins leem e respondem a conversa do aluno.';

-- O rodízio. VOLATILE de propósito: chamada de um trigger BEFORE ROW, uma
-- função volátil enxerga as linhas que o MESMO comando já inseriu antes — é
-- isso que faz um `grant_company_product` com cinco sócios distribuir os cinco,
-- em vez de mandar todos para quem estava com menos carga no início do comando.
CREATE OR REPLACE FUNCTION academia.proximo_cs()
 RETURNS uuid
 LANGUAGE sql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT cp.user_id
    FROM academia.cs_pool cp
   WHERE cp.active = true
     AND cp.papel = 'cs'
   ORDER BY (SELECT count(*) FROM academia.matriculas m
              WHERE m.cs_user_id = cp.user_id AND m.status = 'ativa'),
            cp.added_at, cp.user_id
   LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION academia.proximo_cs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION academia.proximo_cs() TO service_role;

CREATE OR REPLACE FUNCTION academia.tg_matricula_designa_cs()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.cs_user_id IS NULL AND NEW.status = 'ativa' THEN
    NEW.cs_user_id := academia.proximo_cs();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tg_academia_matricula_designa_cs ON academia.matriculas;
-- `UPDATE OF status` cobre a reativação: `grant_company_product` devolve a
-- 'ativa' uma matrícula cancelada, e quem volta sem CS ganha um.
CREATE TRIGGER tg_academia_matricula_designa_cs
  BEFORE INSERT OR UPDATE OF status ON academia.matriculas
  FOR EACH ROW EXECUTE FUNCTION academia.tg_matricula_designa_cs();

-- Quem já estava matriculado. Uma linha por vez, em ordem de chegada, para o
-- rodízio contar as designações anteriores deste mesmo backfill.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT id FROM academia.matriculas
     WHERE status = 'ativa' AND cs_user_id IS NULL
     ORDER BY created_at, id
  LOOP
    UPDATE academia.matriculas SET cs_user_id = academia.proximo_cs() WHERE id = r.id;
  END LOOP;
END;
$$;

-- "Esta conversa é minha?" — o predicado da carteira, num lugar só. SECURITY
-- DEFINER porque o CS não enxerga a linha da matrícula pela RLS de
-- `matriculas` (ela abre só para o próprio aluno, a empresa e o admin), e uma
-- policy que consultasse a tabela como ele devolveria sempre falso.
CREATE OR REPLACE FUNCTION academia.atende_matricula(p_matricula uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT academia.is_admin()
      OR EXISTS (
           SELECT 1 FROM academia.matriculas m
            WHERE m.id = p_matricula
              AND m.cs_user_id IS NOT NULL
              AND m.cs_user_id = auth.uid()
         );
$$;

GRANT EXECUTE ON FUNCTION academia.atende_matricula(uuid) TO authenticated, service_role;

-- A mesma pergunta a partir da pasta do anexo no Storage, que é texto. Comparar
-- como texto, e não converter para uuid, porque um caminho malformado faria o
-- cast levantar erro dentro da policy — e erro em policy vira 500, não 403.
CREATE OR REPLACE FUNCTION academia.atende_pasta_do_chat(p_pasta text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT academia.is_admin()
      OR EXISTS (
           SELECT 1 FROM academia.matriculas m
            WHERE m.id::text = p_pasta
              AND m.cs_user_id IS NOT NULL
              AND m.cs_user_id = auth.uid()
         );
$$;

GRANT EXECUTE ON FUNCTION academia.atende_pasta_do_chat(text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2a. RLS das mensagens: o lado do time passa de "qualquer staff" para "o CS
--     da matrícula ou admin". As policies do aluno não mudam.
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "academia.mensagens: staff lê tudo" ON academia.mensagens;
DROP POLICY IF EXISTS "academia.mensagens: staff envia" ON academia.mensagens;
DROP POLICY IF EXISTS "academia.mensagens: staff edita a própria" ON academia.mensagens;

CREATE POLICY "academia.mensagens: CS da matrícula lê" ON academia.mensagens
  FOR SELECT TO authenticated
  USING (academia.atende_matricula(matricula_id));

CREATE POLICY "academia.mensagens: CS da matrícula envia" ON academia.mensagens
  FOR INSERT TO authenticated
  WITH CHECK (
    academia.atende_matricula(matricula_id)
    AND sender_id = auth.uid()
    AND sender_type = 'staff'
  );

CREATE POLICY "academia.mensagens: CS da matrícula edita a própria" ON academia.mensagens
  FOR UPDATE TO authenticated
  USING (academia.atende_matricula(matricula_id) AND sender_id = auth.uid())
  WITH CHECK (academia.atende_matricula(matricula_id) AND sender_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2b. Anexos: a policy do bucket ESPELHA a da tabela (ver 20260814180000 —
--     esconder a linha não esconde o arquivo). Mesma troca de is_staff() pela
--     carteira.
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Academia chat: leitura" ON storage.objects;
DROP POLICY IF EXISTS "Academia chat: envio" ON storage.objects;
DROP POLICY IF EXISTS "Academia chat: remoção" ON storage.objects;

CREATE POLICY "Academia chat: leitura" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'academia-chat'
    AND (
      academia.atende_pasta_do_chat((storage.foldername(name))[1])
      OR EXISTS (
        SELECT 1 FROM academia.mensagens m
         WHERE m.attachment_path = storage.objects.name
           AND m.matricula_id = academia.my_matricula_id()
      )
    )
  );

CREATE POLICY "Academia chat: envio" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'academia-chat'
    AND (
      academia.atende_pasta_do_chat((storage.foldername(name))[1])
      OR (storage.foldername(name))[1] = academia.my_matricula_id()::text
    )
  );

CREATE POLICY "Academia chat: remoção" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'academia-chat'
    AND (
      academia.atende_pasta_do_chat((storage.foldername(name))[1])
      OR (storage.foldername(name))[1] = academia.my_matricula_id()::text
    )
  );

-- ---------------------------------------------------------------------------
-- 2c. As RPCs do chat são SECURITY DEFINER, então a RLS acima não as alcança:
--     cada uma precisa aplicar a carteira por conta própria.
-- ---------------------------------------------------------------------------

-- Marcar como lida só na conversa que é sua (a do aluno, ou uma da carteira).
-- Antes não havia guarda nenhuma: não vazava conteúdo, mas deixava qualquer
-- conta gravar leitura em conversa alheia.
CREATE OR REPLACE FUNCTION academia.marcar_conversa_lida(p_matricula_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  INSERT INTO academia.mensagem_leituras (mensagem_id, user_id)
  SELECT m.id, auth.uid()
    FROM academia.mensagens m
   WHERE m.matricula_id = p_matricula_id
     AND m.sender_id <> auth.uid()
     AND (p_matricula_id = academia.my_matricula_id()
          OR academia.atende_matricula(p_matricula_id))
  ON CONFLICT DO NOTHING;
$$;

-- O badge do time conta só a carteira. Sem este filtro o CS continuaria
-- avisado de mensagens que não pode mais abrir.
CREATE OR REPLACE FUNCTION academia.minhas_conversas_nao_lidas()
 RETURNS TABLE(matricula_id uuid, nao_lidas bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.matricula_id, count(*)
    FROM academia.mensagens m
   WHERE m.sender_type = 'aluno'
     AND m.deleted_at IS NULL
     AND academia.atende_matricula(m.matricula_id)
     AND NOT EXISTS (
       SELECT 1 FROM academia.mensagem_leituras l
        WHERE l.mensagem_id = m.id AND l.user_id = auth.uid()
     )
   GROUP BY m.matricula_id;
$$;

-- Ganha `cs_nome`, então o tipo de retorno muda: DROP em vez de REPLACE (42P13),
-- e o GRANT reemitido logo abaixo.
DROP FUNCTION IF EXISTS academia.staff_listar_conversas();

CREATE FUNCTION academia.staff_listar_conversas()
 RETURNS TABLE(
   matricula_id uuid, aluno_nome text, aluno_email text, empresa text,
   ultima_mensagem text, ultima_em timestamptz, ultimo_autor text,
   nao_lidas bigint, cs_nome text
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode listar conversas';
  END IF;

  RETURN QUERY
  WITH ultimas AS (
    SELECT DISTINCT ON (m.matricula_id)
           m.matricula_id, m.content, m.created_at, m.sender_type, m.attachment_name
      FROM academia.mensagens m
     WHERE m.deleted_at IS NULL
     ORDER BY m.matricula_id, m.created_at DESC
  ),
  pendentes AS (
    SELECT * FROM academia.minhas_conversas_nao_lidas()
  )
  SELECT u.matricula_id,
         p.full_name,
         p.email,
         c.name,
         COALESCE(u.content, '📎 ' || COALESCE(u.attachment_name, 'anexo')),
         u.created_at,
         u.sender_type,
         COALESCE(pe.nao_lidas, 0),
         cs.full_name
    FROM ultimas u
    JOIN academia.matriculas mt ON mt.id = u.matricula_id
    LEFT JOIN public.profiles p  ON p.id = mt.user_id
    LEFT JOIN public.profiles cs ON cs.id = mt.cs_user_id
    LEFT JOIN shared.companies c ON c.id = mt.company_id
    LEFT JOIN pendentes pe ON pe.matricula_id = u.matricula_id
   WHERE academia.atende_matricula(u.matricula_id)
   ORDER BY COALESCE(pe.nao_lidas, 0) DESC, u.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_listar_conversas() TO authenticated;

-- O lado do aluno: quem é o CS dele. É o que transforma a designação em algo
-- que a pessoa enxerga — "fale com a equipe" vira "fale com a Fulana".
CREATE OR REPLACE FUNCTION academia.meu_cs()
 RETURNS TABLE(user_id uuid, nome text, avatar_url text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT p.id, p.full_name, p.avatar_url
    FROM academia.matriculas m
    JOIN public.profiles p ON p.id = m.cs_user_id
   WHERE m.id = academia.my_matricula_id();
$$;

GRANT EXECUTE ON FUNCTION academia.meu_cs() TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. TRILHA PERMANENTE — LUIS HENRIQUE DA SILVA GOMES (luis@brleducacao.com.br)
--
-- Liberação pedida pela equipe, fora da regra "relatório aprovado + devolutiva
-- realizada". É o que `staff_destravar_trilha()` faz, escrito aqui porque a
-- migração roda sem `auth.uid()` e aquela RPC exige staff logado.
--
-- "Permanente" é o carimbo: `trilha_aberta_em` é monotônico e nada no sistema o
-- devolve a NULL — nem reabrir o relatório, nem mudar a etapa. O que ainda
-- tiraria o acesso é revogar a Academia da empresa inteira (a matrícula vira
-- `cancelada`); e se ela for reativada, o carimbo continua lá.
--
-- Chaveado pelo user_id, e não pelo nome: há três "Luis Henrique" em
-- `profiles`. No banco local a linha não existe e o bloco não faz nada.
-- ─────────────────────────────────────────────────────────────────────────────

DO $$
DECLARE v_matricula uuid;
BEGIN
  UPDATE academia.matriculas
     SET trilha_aberta_em = COALESCE(trilha_aberta_em, now())
   WHERE user_id = '18c92d17-895f-42dd-9985-e77eb8b20b8d'
     AND status = 'ativa'
  RETURNING id INTO v_matricula;

  IF v_matricula IS NOT NULL THEN
    PERFORM academia.log_evento(
      v_matricula, 'trilha_destravada_pela_equipe', 'matriculas', v_matricula,
      jsonb_build_object('motivo', 'liberação permanente')
    );
  END IF;
END;
$$;
