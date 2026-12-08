UPDATE academia.aulas
   SET panda_video_id  = v.novo_id,
       panda_video_url = 'https://player-vz-7b5690ca-b56.tv.pandavideo.com.br/embed/?v=' || v.novo_id,
       thumbnail_url   = 'https://cdn.pandavideo.com/vz-7b5690ca-b56/' || v.novo_id || '/thumbnail.jpg'
  FROM (VALUES
    ('9c9157f2-c493-4446-9e69-72307edd507e', '911218f7-fe3d-4ec2-9d4a-6b4f21e7610c'),
    ('544dfc8e-2343-49e5-8978-13f9645258ab', '5553aa87-f8be-4a75-a494-e32ce1f42bd5'),
    ('0b385e4b-895a-49eb-84bc-de474e25e1d9', '47c8b1f5-44ea-41a5-9034-bdcfc5a28e40'),
    ('e96095a0-cc26-44b2-acdf-56b9f700982e', 'a0b779d5-90d6-4e72-94f0-e62ddbea7554')
  ) AS v(antigo_id, novo_id)
 WHERE academia.aulas.panda_video_id = v.antigo_id
   AND NOT EXISTS (
     SELECT 1 FROM academia.aulas o
      WHERE o.modulo_id = academia.aulas.modulo_id
        AND o.panda_video_id = v.novo_id
   );
