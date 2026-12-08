CREATE TABLE IF NOT EXISTS academia.pool_ocultos (
  user_id   uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  oculto_em timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE academia.pool_ocultos IS
  'Pessoas do staff que não aparecem na lista "Quem atende as reuniões" da Academia. '
  'Só esconde da listagem: não mexe em acesso, papéis nem em academia.cs_pool.';

ALTER TABLE academia.pool_ocultos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "academia.pool_ocultos: staff full access" ON academia.pool_ocultos
  FOR ALL TO authenticated
  USING (academia.is_staff())
  WITH CHECK (academia.is_staff());

GRANT SELECT, INSERT, UPDATE, DELETE ON academia.pool_ocultos TO authenticated;

INSERT INTO academia.pool_ocultos (user_id)
SELECT u.id
FROM auth.users u
WHERE u.id IN (
  'aff7dbf2-0940-4bb4-a8ff-bb48800b2d43',
  'c114855a-2178-428b-b87e-ba5ce1ed047e',
  '430a2725-2e8a-44a6-8dbf-05d64ba7008e',
  'de6919aa-2621-4d3f-8132-9180d2e5f882',
  '4a946f62-c76b-48cc-84ba-6e79bcef2cde',
  '84cf0b7e-35d4-4b9b-aea0-7ffd636a00c7',
  '10117db3-e53f-4d27-8641-958be06360d8',
  'bfa38e5b-190e-432b-ba68-5be93cbcb262'
)
ON CONFLICT (user_id) DO NOTHING;
