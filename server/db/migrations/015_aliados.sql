-- Programa de aliados: almacenes y vendedores que recomiendan ZUMI con su propio QR (zumichile.com/z/?a=CODIGO).
-- Cada persona queda asignada al primer aliado que la trajo, para siempre; el aliado gana una comisión
-- (20 % por defecto) de lo que esa persona pague en planes.
CREATE TABLE IF NOT EXISTS aliados (
  id          BIGSERIAL PRIMARY KEY,
  codigo      TEXT NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z0-9-]{3,16}$'),
  nombre      TEXT NOT NULL CHECK (char_length(nombre) BETWEEN 2 AND 80),
  tipo        TEXT NOT NULL DEFAULT 'almacen' CHECK (tipo IN ('almacen', 'vendedor', 'oficina', 'otro')),
  comuna      TEXT,
  contacto    TEXT,
  comision    NUMERIC(4, 3) NOT NULL DEFAULT 0.200 CHECK (comision >= 0 AND comision <= 0.5),
  activo      BOOLEAN NOT NULL DEFAULT true,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS aliado_id BIGINT REFERENCES aliados(id) ON DELETE SET NULL;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS aliado_desde TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS usuarios_aliado ON usuarios (aliado_id) WHERE aliado_id IS NOT NULL;
-- Escaneos del QR por día (solo un número: no guarda quién escaneó)
CREATE TABLE IF NOT EXISTS aliado_visitas (
  aliado_id BIGINT NOT NULL REFERENCES aliados(id) ON DELETE CASCADE,
  dia       DATE NOT NULL,
  n         INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (aliado_id, dia)
);
