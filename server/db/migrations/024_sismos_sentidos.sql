-- «¿Lo sentiste?»: después de un sismo, cada persona dice con un toque si lo sintió (no, suave, fuerte).
-- Se guarda la huella anónima del teléfono (nunca el id), la comuna y la intensidad; un voto por sismo y teléfono.
CREATE TABLE IF NOT EXISTS sismos_sentidos (
  sismo_id TEXT NOT NULL,
  huella TEXT NOT NULL,
  comuna_cut CHAR(5),
  intensidad SMALLINT NOT NULL CHECK (intensidad BETWEEN 0 AND 2),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (sismo_id, huella)
);
CREATE INDEX IF NOT EXISTS sismos_sentidos_sismo ON sismos_sentidos (sismo_id, comuna_cut);
