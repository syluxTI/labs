-- Unificar status: converter todas as sessões 'reviewed' para 'completed'
UPDATE diagnostic_sessions 
SET status = 'completed'
WHERE status = 'reviewed';