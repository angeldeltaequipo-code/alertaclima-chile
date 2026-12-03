-- 018: la voz también se guarda en MP3 (unas 10 veces más liviana que el WAV) junto a su envolvente
-- (cuánto se abre la boca de ZUMI cada 20 ms). Las filas viejas quedan como 'wav'.
ALTER TABLE voz_cache ADD COLUMN IF NOT EXISTS formato TEXT NOT NULL DEFAULT 'wav';
ALTER TABLE voz_cache ADD COLUMN IF NOT EXISTS env BYTEA;
CREATE INDEX IF NOT EXISTS voz_cache_formato_idx ON voz_cache (formato, usado_en);
