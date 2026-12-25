-- Reportes para quien va manejando: vehículo detenido en la vía y accidente. ZUMI los avisa por voz a
-- quienes vienen por la misma ruta («en 800 metros avisaron un vehículo detenido»).
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'vehiculo_detenido';
ALTER TYPE report_category ADD VALUE IF NOT EXISTS 'accidente';
