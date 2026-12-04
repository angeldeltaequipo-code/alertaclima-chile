-- Reportes vecinales: nuevas categorías (humo o incendio, corte de agua, animal suelto) y aviso a la
-- comuna cuando 3 vecinos confirman un reporte (una sola vez por reporte).
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'humo';
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'corte_agua';
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'animal';
ALTER TABLE emergency_reports ADD COLUMN IF NOT EXISTS avisado_en TIMESTAMPTZ;
