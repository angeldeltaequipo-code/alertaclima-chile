-- 019: prueba gratis sin tarjeta (como las apps de Shopify): una sola vez por cuenta y por teléfono.
CREATE TABLE IF NOT EXISTS pruebas_gratis (
  usuario_id  BIGINT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  instalacion TEXT,
  plan        TEXT NOT NULL DEFAULT 'familia' CHECK (plan IN ('zumi', 'familia')),
  empieza_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
  vence_en    TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS pruebas_gratis_instalacion_idx ON pruebas_gratis (instalacion) WHERE instalacion IS NOT NULL;
