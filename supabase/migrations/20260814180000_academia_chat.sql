-- Academia do Gestor — chat entre o aluno e o time (RF11).
--
-- POR QUE UMA TABELA NOVA, E NÃO `public.chat_messages`
--
-- O chat de Vanguard e CORE é chaveado por `(company_id, product)`: a conversa
-- é da EMPRESA. Aqui isso não serve. `academia.matriculas` tem
-- `UNIQUE (company_id, user_id)` — dois sócios da mesma empresa podem estar
-- matriculados —, e numa thread por empresa cada um leria as perguntas do
-- outro para o CS. A conversa da Academia é do ALUNO.
--
-- MODELO EM GRUPO, E A CONSEQUÊNCIA QUE VEM JUNTO
--
-- Qualquer pessoa do time atende qualquer aluno (não há carteira na Academia).
-- Isso obriga leitura POR USUÁRIO desde o primeiro dia: com um `is_read` único
-- na mensagem, o primeiro CS que abrisse a conversa apagaria o aviso de todos
-- os outros — o bug que o CORE descobriu em produção e consertou no BRL-348
-- (`20260721180000_brl348_core_chat_per_user_reads.sql:1-11`). Nascer com a
-- tabela de leituras é mais barato do que descobrir de novo.

-- ============================================================================
-- 1) Mensagens
-- ============================================================================

CREATE TABLE IF NOT EXISTS academia.mensagens (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE CASCADE,
  sender_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  -- Quem fala: o aluno ou o time. Guardado na linha em vez de derivado do
  -- papel atual, porque papel muda com o tempo e a conversa é histórico.
  sender_type  text NOT NULL CHECK (sender_type IN ('aluno', 'staff')),
  content      text,

  -- Anexo. Caminho no bucket `academia-chat`; o nome original fica aqui porque
  -- o path usa UUID (nome de arquivo com acento e espaço o Storage rejeita ou
  -- escapa de formas surpreendentes).
  attachment_path text,
  attachment_name text,
  attachment_type text,
  attachment_size bigint,

  -- Recursos que já provaram valor no chat do CORE/Vanguard.
  reply_to_id  uuid REFERENCES academia.mensagens(id) ON DELETE SET NULL,
  mentions     uuid[] NOT NULL DEFAULT '{}',
  edited_at    timestamptz,
  deleted_at   timestamptz,
  deleted_by   uuid,

  created_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT academia_mensagens_conteudo_ou_anexo
    CHECK (content IS NOT NULL OR attachment_path IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_academia_mensagens_matricula
  ON academia.mensagens (matricula_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_academia_mensagens_reply
  ON academia.mensagens (reply_to_id) WHERE reply_to_id IS NOT NULL;
-- Alimenta a lista de conversas do staff sem varrer a tabela toda.
CREATE INDEX IF NOT EXISTS idx_academia_mensagens_aluno_recentes
  ON academia.mensagens (created_at DESC) WHERE sender_type = 'aluno';

ALTER TABLE academia.mensagens ENABLE ROW LEVEL SECURITY;

-- O aluno enxerga a própria conversa. Mensagem apagada PELO TIME some para
-- ele; a apagada por ele mesmo o time continua vendo (assimetria copiada do
-- soft-delete do chat de Vanguard/CORE: apagar não reescreve o histórico de
-- quem recebeu).
CREATE POLICY "academia.mensagens: aluno lê a própria conversa" ON academia.mensagens
  FOR SELECT TO authenticated
  USING (
    matricula_id = academia.my_matricula_id()
    AND NOT (deleted_at IS NOT NULL AND sender_type = 'staff')
  );

CREATE POLICY "academia.mensagens: aluno envia na própria conversa" ON academia.mensagens
  FOR INSERT TO authenticated
  WITH CHECK (
    matricula_id = academia.my_matricula_id()
    AND sender_id = auth.uid()
    AND sender_type = 'aluno'
  );

-- Editar e apagar só a própria mensagem.
CREATE POLICY "academia.mensagens: aluno edita a própria" ON academia.mensagens
  FOR UPDATE TO authenticated
  USING (sender_id = auth.uid() AND matricula_id = academia.my_matricula_id())
  WITH CHECK (sender_id = auth.uid() AND matricula_id = academia.my_matricula_id());

-- O time vê e responde tudo — é o modelo em grupo.
CREATE POLICY "academia.mensagens: staff lê tudo" ON academia.mensagens
  FOR SELECT TO authenticated
  USING (academia.is_staff());

CREATE POLICY "academia.mensagens: staff envia" ON academia.mensagens
  FOR INSERT TO authenticated
  WITH CHECK (academia.is_staff() AND sender_id = auth.uid() AND sender_type = 'staff');

CREATE POLICY "academia.mensagens: staff edita a própria" ON academia.mensagens
  FOR UPDATE TO authenticated
  USING (academia.is_staff() AND sender_id = auth.uid())
  WITH CHECK (academia.is_staff() AND sender_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON academia.mensagens TO authenticated;

-- Guarda de edição: o corpo só muda para o autor, e `created_at`/`sender_id`
-- nunca mudam. Vive no banco e não só na policy porque é invariante de
-- histórico — quem edita mensagem dos outros reescreve a conversa.
CREATE OR REPLACE FUNCTION academia.tg_mensagem_guard_edit()
 RETURNS trigger
 LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.matricula_id IS DISTINCT FROM OLD.matricula_id
     OR NEW.sender_type IS DISTINCT FROM OLD.sender_type THEN
    RAISE EXCEPTION 'Estes campos da mensagem não podem ser alterados'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.content IS DISTINCT FROM OLD.content AND auth.uid() <> OLD.sender_id THEN
    RAISE EXCEPTION 'Só o autor pode editar a mensagem'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Editar carimba sozinho; quem chama não precisa lembrar.
  IF NEW.content IS DISTINCT FROM OLD.content THEN
    NEW.edited_at := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER tg_academia_mensagem_guard_edit
  BEFORE UPDATE ON academia.mensagens
  FOR EACH ROW EXECUTE FUNCTION academia.tg_mensagem_guard_edit();

-- ============================================================================
-- 2) Leitura por usuário
-- ============================================================================

CREATE TABLE IF NOT EXISTS academia.mensagem_leituras (
  mensagem_id uuid NOT NULL REFERENCES academia.mensagens(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mensagem_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_academia_mensagem_leituras_user
  ON academia.mensagem_leituras (user_id);

ALTER TABLE academia.mensagem_leituras ENABLE ROW LEVEL SECURITY;

CREATE POLICY "academia.mensagem_leituras: gerencia as próprias" ON academia.mensagem_leituras
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, DELETE ON academia.mensagem_leituras TO authenticated;

-- Marca como lida, por MIM, toda a conversa daquele aluno.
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
  ON CONFLICT DO NOTHING;
$$;

-- Conversas com mensagem de aluno que EU ainda não li. É o que acende o badge
-- do time — e a razão de a tabela de leituras existir.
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
     AND NOT EXISTS (
       SELECT 1 FROM academia.mensagem_leituras l
        WHERE l.mensagem_id = m.id AND l.user_id = auth.uid()
     )
   GROUP BY m.matricula_id;
$$;

-- O contrário, para o aluno: respostas do time que ele ainda não leu.
CREATE OR REPLACE FUNCTION academia.minhas_mensagens_nao_lidas()
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT count(*)
    FROM academia.mensagens m
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.sender_type = 'staff'
     AND m.deleted_at IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM academia.mensagem_leituras l
        WHERE l.mensagem_id = m.id AND l.user_id = auth.uid()
     );
$$;

GRANT EXECUTE ON FUNCTION academia.marcar_conversa_lida(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.minhas_conversas_nao_lidas() TO authenticated;
GRANT EXECUTE ON FUNCTION academia.minhas_mensagens_nao_lidas() TO authenticated;

-- ============================================================================
-- 3) Lista de conversas do time
-- ============================================================================

-- Uma linha por aluno com conversa, com a última mensagem e o não-lido POR MIM.
-- Como RPC e não como view porque `auth.uid()` precisa entrar no cálculo.
CREATE OR REPLACE FUNCTION academia.staff_listar_conversas()
 RETURNS TABLE(
   matricula_id uuid, aluno_nome text, aluno_email text, empresa text,
   ultima_mensagem text, ultima_em timestamptz, ultimo_autor text,
   nao_lidas bigint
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
         COALESCE(pe.nao_lidas, 0)
    FROM ultimas u
    JOIN academia.matriculas mt ON mt.id = u.matricula_id
    LEFT JOIN public.profiles p ON p.id = mt.user_id
    LEFT JOIN shared.companies c ON c.id = mt.company_id
    LEFT JOIN pendentes pe ON pe.matricula_id = u.matricula_id
   ORDER BY COALESCE(pe.nao_lidas, 0) DESC, u.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_listar_conversas() TO authenticated;

-- ============================================================================
-- 4) Anexos
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('academia-chat', 'academia-chat', false, 52428800, NULL)
ON CONFLICT (id) DO NOTHING;

-- A policy do bucket ESPELHA a RLS da tabela, e não uma checagem genérica de
-- acesso ao produto.
--
-- Isto não é zelo: em `20260812190000_academia_materiais_admin.sql` a policy
-- deste mesmo produto usava `academia.has_access()`, e com ela um aluno
-- matriculado LISTOU a raiz do bucket e baixou o gabarito com HTTP 200 —
-- esconder a linha não esconde o arquivo. Aqui, o anexo de um aluno só é
-- legível por ele e pelo time.
CREATE POLICY "Academia chat: leitura" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'academia-chat'
    AND (
      academia.is_staff()
      OR EXISTS (
        SELECT 1 FROM academia.mensagens m
         WHERE m.attachment_path = storage.objects.name
           AND m.matricula_id = academia.my_matricula_id()
      )
    )
  );

-- Escrita: a primeira pasta do caminho é a matrícula, e tem que ser a sua.
-- O anexo é enviado ANTES da mensagem existir, então aqui não dá para checar
-- contra a tabela — o caminho é a credencial.
CREATE POLICY "Academia chat: envio" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'academia-chat'
    AND (
      academia.is_staff()
      OR (storage.foldername(name))[1] = academia.my_matricula_id()::text
    )
  );

CREATE POLICY "Academia chat: remoção" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'academia-chat'
    AND (
      academia.is_staff()
      OR (storage.foldername(name))[1] = academia.my_matricula_id()::text
    )
  );

-- ============================================================================
-- 5) Realtime
-- ============================================================================

-- Aditivo: `chat_messages` de Vanguard/CORE já está na publicação e não é
-- tocada aqui.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime'
       AND schemaname = 'academia' AND tablename = 'mensagens'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE academia.mensagens;
  END IF;
END;
$$;
