-- Trilhas: admin write policies
-- ===============================
-- Original migration only had SELECT policies. Admin needs to insert/update
-- aulas (via the /admin/trilhas page) and update modulos (panda_folder_id
-- mapping). Restricted to admin role specifically.

CREATE POLICY "trilha_aulas_admin_insert" ON trilha_aulas
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "trilha_aulas_admin_update" ON trilha_aulas
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "trilha_aulas_admin_delete" ON trilha_aulas
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "trilha_modulos_admin_update" ON trilha_modulos
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "trilha_modulos_admin_insert" ON trilha_modulos
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "trilha_modulos_admin_delete" ON trilha_modulos
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
