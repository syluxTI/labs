
-- Unique constraint to prevent two sessions at same time for same consultant
CREATE UNIQUE INDEX idx_unique_consultant_session_slot
ON public.consulting_sessions (consultant_id, session_date, start_time)
WHERE status IN ('scheduled', 'confirmed');
