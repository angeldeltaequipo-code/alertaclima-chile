-- Fotos en el chat de vecinos: una foto por mensaje (JPEG o WebP, sin metadatos), con texto opcional.
-- La foto se borra sola a los 7 días (queda el mensaje) y se oculta con 2 denuncias.
ALTER TABLE chat_mensajes ADD COLUMN foto BYTEA;
ALTER TABLE chat_mensajes ADD COLUMN foto_tipo TEXT CHECK (foto_tipo IN ('image/jpeg', 'image/webp'));
ALTER TABLE chat_mensajes DROP CONSTRAINT IF EXISTS chat_mensajes_texto_check;
ALTER TABLE chat_mensajes ADD CONSTRAINT chat_mensajes_texto_check CHECK (char_length(texto) <= 500 AND (char_length(texto) >= 1 OR foto_tipo IS NOT NULL));
