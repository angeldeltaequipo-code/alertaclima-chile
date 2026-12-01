-- 016: aviso al teléfono cuando hay un sismo fuerte cerca de las comunas que sigue cada persona.
-- Cada sismo se avisa UNA vez, aunque el servidor se reinicie.
CREATE TABLE IF NOT EXISTS sismos_avisados (
  id         TEXT PRIMARY KEY,
  magnitud   NUMERIC(3,1) NOT NULL,
  lugar      TEXT,
  hora       TIMESTAMPTZ,
  avisada    TIMESTAMPTZ NOT NULL DEFAULT now(),
  enviadas   INT NOT NULL DEFAULT 0,
  latencia_s INT
);
CREATE INDEX IF NOT EXISTS sismos_avisados_avisada ON sismos_avisados (avisada DESC);
