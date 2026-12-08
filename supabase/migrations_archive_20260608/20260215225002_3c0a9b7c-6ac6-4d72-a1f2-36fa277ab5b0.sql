
-- Recalcular overall_score e maturity_level para sessões completed/reviewed
UPDATE diagnostic_sessions ds
SET 
  overall_score = sub.score,
  maturity_level = CASE
    WHEN sub.score >= 80 THEN 'otimizado'
    WHEN sub.score >= 60 THEN 'gerenciado'
    WHEN sub.score >= 40 THEN 'definido'
    WHEN sub.score >= 20 THEN 'repetível'
    ELSE 'inicial'
  END
FROM (
  SELECT 
    session_id,
    ROUND(((AVG(raw_score) - 1) / 4.0) * 100, 1) AS score
  FROM diagnostic_answers
  WHERE raw_score IS NOT NULL
  GROUP BY session_id
) sub
WHERE ds.id = sub.session_id
  AND ds.status IN ('completed', 'reviewed')
  AND (ds.overall_score IS NULL OR ds.overall_score = 0);
