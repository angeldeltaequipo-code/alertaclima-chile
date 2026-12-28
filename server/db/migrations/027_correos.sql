-- 027: consejos de ZUMI por correo. Solo para quien los pide y confirma desde su propio correo.
-- La dirección se guarda cifrada (AES-256-GCM); al darse de baja o borrar la cuenta, la fila desaparece.
CREATE TABLE IF NOT EXISTS correos_consejos (
  usuario_id     BIGINT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  correo_cifrado TEXT NOT NULL,
  aceptado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  paso           INT NOT NULL DEFAULT 0,
  proximo_en     TIMESTAMPTZ NOT NULL,
  ultimo_en      TIMESTAMPTZ,
  fallos         INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS correos_consejos_proximo_idx ON correos_consejos (proximo_en);

-- Cuántos correos salieron cada día, sin saber a quién. Sirve para el tope diario y para el panel.
CREATE TABLE IF NOT EXISTS correos_conteo (
  dia   DATE NOT NULL,
  clave TEXT NOT NULL,
  n     INT NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, clave)
);
