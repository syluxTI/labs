-- BRL Match DM: anexos de imagem.
--
-- O bucket `match-dm` já existe (criado em 20260609100000 pros áudios) com toda a
-- RLS de participante da thread. Aqui só ampliamos os MIME types aceitos pra
-- incluir imagens — o restante do shape (colunas attachment_*, CHECK do body,
-- policies de INSERT/SELECT/DELETE) continua valendo igual pra áudio e imagem.

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
      'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg',
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    ]
WHERE id = 'match-dm';
