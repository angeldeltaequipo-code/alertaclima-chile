-- Alerta de heladas para el campo: cada «predio» es un punto (lat/lng) ligado a una suscripción push.
-- A las 20:00 (hora de Chile) ZUMI mira la mínima prevista para la noche; si baja del umbral, avisa.
-- A las 03:00 confirma con la temperatura real. Un aviso de cada tipo por noche.
CREATE TABLE IF NOT EXISTS predios_helada (
  id BIGSERIAL PRIMARY KEY,
  subscription_id BIGINT NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL DEFAULT 'Mi predio',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  umbral REAL NOT NULL DEFAULT 1,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  aviso_noche DATE,
  aviso_madrugada DATE,
  ultima_minima REAL
);
CREATE UNIQUE INDEX IF NOT EXISTS predios_helada_sub ON predios_helada (subscription_id);
