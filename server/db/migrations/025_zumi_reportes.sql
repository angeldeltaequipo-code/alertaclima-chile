-- «Reportar respuesta»: la persona marca una respuesta de ZUMI hecha con IA como ofensiva o equivocada
-- (exigencia de Google Play para apps con IA). Se guarda la pregunta, la respuesta y el motivo; sin cuenta
-- ni teléfono, solo una huella anónima para no contar dos veces el mismo reporte.
CREATE TABLE IF NOT EXISTS zumi_reportes (
  id BIGSERIAL PRIMARY KEY,
  pregunta TEXT NOT NULL,
  respuesta TEXT NOT NULL,
  motivo TEXT NOT NULL CHECK (motivo IN ('ofensiva', 'equivocada', 'otra')),
  huella TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS zumi_reportes_fecha ON zumi_reportes (creado_en DESC);
