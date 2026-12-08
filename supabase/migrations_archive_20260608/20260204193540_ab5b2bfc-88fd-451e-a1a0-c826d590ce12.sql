-- Adicionar política para consultores editarem sua própria disponibilidade
-- Verifica se o consultant_availability pertence ao consultor logado

CREATE POLICY "Consultants can manage own availability"
ON consultant_availability
FOR ALL
USING (
  consultant_id IN (
    SELECT id FROM consultants WHERE user_id = auth.uid()
  )
)
WITH CHECK (
  consultant_id IN (
    SELECT id FROM consultants WHERE user_id = auth.uid()
  )
);

-- Também para consultant_blocks (bloqueios de agenda)
CREATE POLICY "Consultants can manage own blocks"
ON consultant_blocks
FOR ALL
USING (
  consultant_id IN (
    SELECT id FROM consultants WHERE user_id = auth.uid()
  )
)
WITH CHECK (
  consultant_id IN (
    SELECT id FROM consultants WHERE user_id = auth.uid()
  )
);

-- E para consultant_date_overrides (exceções de datas)
CREATE POLICY "Consultants can manage own date overrides"
ON consultant_date_overrides
FOR ALL
USING (
  consultant_id IN (
    SELECT id FROM consultants WHERE user_id = auth.uid()
  )
)
WITH CHECK (
  consultant_id IN (
    SELECT id FROM consultants WHERE user_id = auth.uid()
  )
);