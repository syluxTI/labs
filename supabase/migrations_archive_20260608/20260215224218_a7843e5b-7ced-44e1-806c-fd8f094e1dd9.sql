
-- Ampliar precisão do campo overall_score para suportar 0-100
ALTER TABLE diagnostic_sessions 
  ALTER COLUMN overall_score TYPE numeric(5,1);
