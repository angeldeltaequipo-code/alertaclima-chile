-- «Buenos días de ZUMI»: quien lo activa recibe cada mañana (07:00–07:59 hora de Chile) un aviso con el
-- clima y las alertas de su primera comuna. Un envío por día y por teléfono.
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS manana BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS manana_enviado DATE;
CREATE INDEX IF NOT EXISTS push_subscriptions_manana ON push_subscriptions (manana) WHERE manana;
