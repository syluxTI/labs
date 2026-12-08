-- Trilhas: modulos, aulas, likes, comments
-- =========================================

-- Modulos (groups of aulas)
CREATE TABLE trilha_modulos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Aulas (individual video lessons within a modulo)
CREATE TABLE trilha_aulas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES trilha_modulos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  duration TEXT,
  panda_video_url TEXT NOT NULL,
  thumbnail_url TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Likes (one per user per aula)
CREATE TABLE trilha_aula_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id UUID NOT NULL REFERENCES trilha_aulas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(aula_id, user_id)
);

-- Comments
CREATE TABLE trilha_aula_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aula_id UUID NOT NULL REFERENCES trilha_aulas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_trilha_aulas_module ON trilha_aulas(module_id);
CREATE INDEX idx_trilha_aula_likes_aula ON trilha_aula_likes(aula_id);
CREATE INDEX idx_trilha_aula_comments_aula ON trilha_aula_comments(aula_id);

-- RLS
ALTER TABLE trilha_modulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE trilha_aulas ENABLE ROW LEVEL SECURITY;
ALTER TABLE trilha_aula_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE trilha_aula_comments ENABLE ROW LEVEL SECURITY;

-- Modulos: all authenticated can read
CREATE POLICY "trilha_modulos_select" ON trilha_modulos
  FOR SELECT TO authenticated USING (true);

-- Aulas: all authenticated can read
CREATE POLICY "trilha_aulas_select" ON trilha_aulas
  FOR SELECT TO authenticated USING (true);

-- Likes: all authenticated can read, insert/delete own
CREATE POLICY "trilha_aula_likes_select" ON trilha_aula_likes
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "trilha_aula_likes_insert" ON trilha_aula_likes
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY "trilha_aula_likes_delete" ON trilha_aula_likes
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Comments: all authenticated can read, insert/delete own
CREATE POLICY "trilha_aula_comments_select" ON trilha_aula_comments
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "trilha_aula_comments_insert" ON trilha_aula_comments
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

CREATE POLICY "trilha_aula_comments_delete" ON trilha_aula_comments
  FOR DELETE TO authenticated USING (user_id = auth.uid());
