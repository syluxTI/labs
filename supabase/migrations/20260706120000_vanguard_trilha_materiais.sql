-- Trilhas: materiais para download (ebooks/apostilas em PDF) por módulo/aula.
--
-- Contexto: os módulos e aulas das Trilhas vêm da AlpaClass (sync-alpaclass) e
-- hoje só carregam vídeo (Panda). Faltava um lugar para os PDFs de apoio
-- (ebooks). Esta migração adiciona:
--   1. vanguard.trilha_materiais — 1 linha por PDF, ligada a um trilha_modulo
--      (obrigatório) e, opcionalmente, a uma trilha_aula específica.
--   2. Bucket privado `vanguard-course-materials` (já criado no dashboard; aqui
--      é registrado/idempotente para ficar versionado no repo) — leitura via
--      signed URL, gated por RLS de "qualquer autenticado" (mesmo modelo de
--      acesso das trilhas: trilha_modulos/aulas têm SELECT USING (true)).
--
-- O upload dos arquivos e o INSERT das linhas é feito por script
-- (scripts/import-alpaclass-materials.ts), não por esta migração.

-- 1. Tabela ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vanguard.trilha_materiais (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modulo_id            uuid NOT NULL REFERENCES vanguard.trilha_modulos(id) ON DELETE CASCADE,
  -- Opcional: quando o material é de uma aula específica (ex.: "Aula 3"),
  -- aparece dentro do detalhe da aula; senão, aparece no nível do módulo.
  aula_id              uuid REFERENCES vanguard.trilha_aulas(id) ON DELETE CASCADE,
  title                text NOT NULL,
  -- Caminho no bucket vanguard-course-materials (ex.: "<modulo_id>/<arquivo>.pdf").
  file_path            text NOT NULL,
  -- Nome original amigável, usado no Content-Disposition do download.
  file_name            text NOT NULL,
  file_size            bigint,
  mime_type            text NOT NULL DEFAULT 'application/pdf',
  sort_order           integer NOT NULL DEFAULT 0,
  -- Referência à origem AlpaClass (para rastreio / re-import idempotente).
  alpaclass_content_id bigint,
  alpaclass_module_id  bigint,
  alpaclass_lesson_id  bigint,
  created_at           timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT uq_trilha_materiais_file_path UNIQUE (file_path)
);

ALTER TABLE vanguard.trilha_materiais OWNER TO postgres;

CREATE INDEX IF NOT EXISTS idx_trilha_materiais_modulo
  ON vanguard.trilha_materiais USING btree (modulo_id);
CREATE INDEX IF NOT EXISTS idx_trilha_materiais_aula
  ON vanguard.trilha_materiais USING btree (aula_id) WHERE (aula_id IS NOT NULL);

COMMENT ON TABLE vanguard.trilha_materiais IS
  'PDFs para download (ebooks/apostilas) de uma trilha, por módulo e opcionalmente por aula. Arquivos no bucket vanguard-course-materials.';

-- 2. RLS (espelha trilha_modulos: SELECT liberado p/ autenticado; write admin) --
ALTER TABLE vanguard.trilha_materiais ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trilha_materiais_select" ON vanguard.trilha_materiais;
CREATE POLICY "trilha_materiais_select" ON vanguard.trilha_materiais
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "trilha_materiais_admin_insert" ON vanguard.trilha_materiais;
CREATE POLICY "trilha_materiais_admin_insert" ON vanguard.trilha_materiais
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "trilha_materiais_admin_update" ON vanguard.trilha_materiais;
CREATE POLICY "trilha_materiais_admin_update" ON vanguard.trilha_materiais
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "trilha_materiais_admin_delete" ON vanguard.trilha_materiais;
CREATE POLICY "trilha_materiais_admin_delete" ON vanguard.trilha_materiais
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

GRANT ALL ON TABLE vanguard.trilha_materiais TO anon;
GRANT ALL ON TABLE vanguard.trilha_materiais TO authenticated;
GRANT ALL ON TABLE vanguard.trilha_materiais TO service_role;

-- 3. Bucket ---------------------------------------------------------------------
-- Privado: leitura via signed URL. allowed_mime_types só PDF. Limite 25 MB
-- (ebooks atuais ~2 MB, folga confortável). ON CONFLICT torna idempotente e
-- alinha o bucket já criado à mão no dashboard com o repo.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'vanguard-course-materials',
  'vanguard-course-materials',
  false,
  26214400, -- 25 MB
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 4. RLS storage.objects --------------------------------------------------------
-- SELECT: qualquer autenticado pode gerar signed URL (mesmo acesso das trilhas).
DROP POLICY IF EXISTS "Course materials: authenticated read" ON storage.objects;
CREATE POLICY "Course materials: authenticated read"
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'vanguard-course-materials');

-- INSERT/UPDATE/DELETE: só admin (o import roda com service_role, que ignora RLS).
DROP POLICY IF EXISTS "Course materials: admin uploads" ON storage.objects;
CREATE POLICY "Course materials: admin uploads"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'vanguard-course-materials'
  AND public.has_role(auth.uid(), 'admin'::public.app_role)
);

DROP POLICY IF EXISTS "Course materials: admin updates" ON storage.objects;
CREATE POLICY "Course materials: admin updates"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'vanguard-course-materials'
  AND public.has_role(auth.uid(), 'admin'::public.app_role)
);

DROP POLICY IF EXISTS "Course materials: admin deletes" ON storage.objects;
CREATE POLICY "Course materials: admin deletes"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'vanguard-course-materials'
  AND public.has_role(auth.uid(), 'admin'::public.app_role)
);
