-- Criar registros de consultores com sessão de 90 minutos. Cada INSERT é
-- condicional ao usuário existir em auth.users — em produção sempre existe;
-- num stack local fresco o INSERT é simplesmente pulado (sem FK error).
INSERT INTO consultants (user_id, email, name, session_duration_minutes, is_active)
SELECT 'f9962d0e-c12c-430c-807b-684311ba45bb', 'consultoriabrl.fp@gmail.com', 'Consultor FP', 90, true
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = 'f9962d0e-c12c-430c-807b-684311ba45bb');

INSERT INTO consultants (user_id, email, name, session_duration_minutes, is_active)
SELECT '5f2a779a-444b-49ef-b1a3-cc22a03a131a', 'consultorrh.brl@gmail.com', 'Consultor RH', 90, true
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '5f2a779a-444b-49ef-b1a3-cc22a03a131a');

INSERT INTO consultants (user_id, email, name, session_duration_minutes, is_active)
SELECT '755b6bc5-61a2-43c1-97e8-3c35d2b644f0', 'consultoriavp.brl@gmail.com', 'Consultor VP', 90, true
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '755b6bc5-61a2-43c1-97e8-3c35d2b644f0');