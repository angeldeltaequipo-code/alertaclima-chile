-- 028: el plan Familia se comparte con hasta 4 personas más. Quien paga tiene un código; quien lo escribe
-- (o abre el enlace) queda con el plan mientras la suscripción de quien paga siga vigente.
CREATE TABLE IF NOT EXISTS plan_codigos (
  dueno_id  BIGINT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  codigo    TEXT NOT NULL UNIQUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- una persona solo puede estar en un plan compartido a la vez
CREATE TABLE IF NOT EXISTS plan_invitados (
  usuario_id BIGINT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  dueno_id   BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  desde      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS plan_invitados_dueno_idx ON plan_invitados (dueno_id);
