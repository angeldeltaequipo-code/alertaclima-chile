-- 017: errores técnicos de la app, anónimos y agrupados (sin persona, sin ubicación, sin IP).
-- Sirven para encontrar fallas en teléfonos reales antes de que la gente deje de usar ZUMI.
CREATE TABLE IF NOT EXISTS errores_app (
  firma       TEXT PRIMARY KEY,           -- huella del error: mensaje + lugar del código
  mensaje     TEXT NOT NULL,
  lugar       TEXT,
  plataforma  TEXT,
  version     TEXT,
  veces       INT NOT NULL DEFAULT 1,
  primera     TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultima      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS errores_app_ultima ON errores_app (ultima DESC);
