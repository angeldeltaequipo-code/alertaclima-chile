-- 020: comportamiento de uso para el panel del dueño (qué pantallas abren, qué botones tocan, qué le
-- preguntan a ZUMI, cuánto dura cada sesión, el embudo hasta pagar). Cada evento se asocia a la huella
-- de la instalación (número al azar de la app) y, si la persona tiene cuenta, a su usuario.
CREATE TABLE IF NOT EXISTS eventos_uso (
  id          BIGSERIAL PRIMARY KEY,
  huella      TEXT NOT NULL,
  usuario_id  BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  tipo        TEXT NOT NULL,                  -- sesion | pantalla | clic | zumi | voz | plan | sos | familia | mapa | alerta | compartir | instalar
  detalle     TEXT,                           -- qué pantalla, qué botón, qué fuente de respuesta…
  valor       INT,                            -- segundos, cantidad, monto
  plataforma  TEXT NOT NULL DEFAULT 'web',
  version     TEXT,
  comuna_cut  CHAR(5),
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eventos_uso_creado_idx   ON eventos_uso (creado_en DESC);
CREATE INDEX IF NOT EXISTS eventos_uso_tipo_idx     ON eventos_uso (tipo, detalle, creado_en DESC);
CREATE INDEX IF NOT EXISTS eventos_uso_huella_idx   ON eventos_uso (huella, creado_en DESC);
CREATE INDEX IF NOT EXISTS eventos_uso_usuario_idx  ON eventos_uso (usuario_id, creado_en DESC) WHERE usuario_id IS NOT NULL;

-- La instalación conoce ahora su cuenta (si la tiene), su versión y cuántas veces se abrió.
ALTER TABLE metricas_instalaciones ADD COLUMN IF NOT EXISTS usuario_id  BIGINT REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE metricas_instalaciones ADD COLUMN IF NOT EXISTS version     TEXT;
ALTER TABLE metricas_instalaciones ADD COLUMN IF NOT EXISTS ultima_vez  TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE metricas_instalaciones ADD COLUMN IF NOT EXISTS aperturas   INT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS metricas_instalaciones_usuario_idx ON metricas_instalaciones (usuario_id) WHERE usuario_id IS NOT NULL;
