-- Capa da aula enviada pela equipe interna (Academia do Gestor).
--
-- POR QUE UMA COLUNA NOVA, E NÃO `thumbnail_url`.
--
-- `academia.aulas.thumbnail_url` já existe e parece o lugar óbvio — mas ela tem
-- dono, e o dono não é a equipe: DOIS sincronizadores a reescrevem em aulas que
-- já existem.
--
--   supabase/functions/sync-alpaclass/index.ts:261
--     .update(lessonRow) com thumbnail_url, em toda aula já sincronizada;
--   supabase/functions/sync-panda-videos/index.ts:168
--     .upsert(rows, { onConflict: modulo_id,panda_video_id }), que no conflito
--     sobrescreve thumbnail_url.
--
-- E os dois botões que disparam isso ficam no TOPO DA PRÓPRIA TELA de conteúdo
-- (AcademiaAdminConteudo.tsx:170-180). Guardar a capa da equipe em
-- `thumbnail_url` — com ou sem uma coluna de origem ao lado — significaria que a
-- próxima sincronização apaga o trabalho dela, a partir de um botão a dois
-- palmos de distância, sem aviso nenhum.
--
-- Com `capa_url` separada, os sincronizadores seguem donos de `thumbnail_url` e
-- nenhuma edge function precisa mudar. A leitura é `capa_url ?? thumbnail_url`
-- (src/lib/academia/capa-aula.ts), então remover a capa é `capa_url = NULL` e o
-- frame do Panda volta sozinho — não há para onde voltar se a coluna fosse uma
-- só.
--
-- De quebra, "esta aula tem capa própria?" vira `capa_url IS NOT NULL`: sem
-- backfill, sem heurística de prefixo de URL, e é esse teste que dá sentido ao
-- modo "preservar" da aplicação em lote.

-- 1. Coluna --------------------------------------------------------------------

ALTER TABLE academia.aulas ADD COLUMN IF NOT EXISTS capa_url text;

COMMENT ON COLUMN academia.aulas.capa_url IS
  'Capa enviada pela equipe interna, no bucket academia-capas. NULL = usar '
  'thumbnail_url (o frame do Panda). Separada de thumbnail_url porque '
  'sync-alpaclass e sync-panda-videos reescrevem aquela coluna a cada '
  're-sincronização.';

-- 2. Bucket --------------------------------------------------------------------
--
-- PÚBLICO, como `match-vanguard`. A alternativa (privado + URL assinada) não
-- cabe: a URL vai persistida numa coluna `text` e renderizada direto em <img>,
-- e uma URL assinada expira em 1h. Privado obrigaria todo leitor a resolver a
-- URL de forma assíncrona, por item, numa lista de dezenas de aulas.
--
-- Contrapartida assumida: a capa de uma aula NÃO PUBLICADA fica acessível a
-- quem souber o link. É a lição registrada em
-- 20260814200000_academia_comprovacoes.sql — esconder a linha não esconde o
-- arquivo. Mitigação: o nome do arquivo é um UUID, então o link não é
-- adivinhável. Capa de aula não é material de prova; se um dia for, o bucket é
-- o objeto errado e a decisão volta à mesa.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'academia-capas',
  'academia-capas',
  true,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. Policies de escrita -------------------------------------------------------
--
-- `academia.is_admin()`, e NÃO `academia.is_staff()`. A fronteira do bucket tem
-- que ser a MESMA da tabela: `academia_aulas_write` exige is_admin(). Se o
-- bucket aceitasse staff, um CS conseguiria subir o arquivo e levar 42501 no
-- UPDATE seguinte — sucesso pela metade, com lixo no bucket.
--
-- Não há policy de SELECT: bucket público serve a imagem por
-- /object/public/, que não passa por RLS. Uma policy de SELECT aqui só
-- governaria a LISTAGEM autenticada do bucket, que nada no app faz.
--
-- `DROP POLICY IF EXISTS` antes de cada `CREATE`: DDL não-idempotente já travou
-- a fila de deploy de produção inteira uma vez neste projeto.

DROP POLICY IF EXISTS "Academia capas: admin envia" ON storage.objects;
CREATE POLICY "Academia capas: admin envia"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'academia-capas' AND academia.is_admin());

DROP POLICY IF EXISTS "Academia capas: admin substitui" ON storage.objects;
CREATE POLICY "Academia capas: admin substitui"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'academia-capas' AND academia.is_admin())
WITH CHECK (bucket_id = 'academia-capas' AND academia.is_admin());

DROP POLICY IF EXISTS "Academia capas: admin remove" ON storage.objects;
CREATE POLICY "Academia capas: admin remove"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'academia-capas' AND academia.is_admin());
