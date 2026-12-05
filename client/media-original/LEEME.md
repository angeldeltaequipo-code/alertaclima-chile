# Originales de video

Aquí quedan los videos originales (720p, con audio) de las películas de ZUMI. La app y el sitio usan las
versiones livianas `*-m.mp4` de `public/zumi/cine/` (540p, sin audio salvo `temblor`, ~60 % más chicas).
Para regenerarlas:

    ffmpeg -i media-original/zumi/cine/NOMBRE.mp4 -an -vf "scale=540:-2,fps=24" -c:v libx264 -preset slow -crf 30 -movflags +faststart -pix_fmt yuv420p public/zumi/cine/NOMBRE-m.mp4

## Clips de look retirados (`zumi/looks/videos/`)

`mezclilla-dia`, `mezclilla-noche-1` y `mezclilla-noche-2`: ZUMI movía la boca como hablando y no calzaba con
su voz. Regla para los clips de look: que se exprese con el cuerpo y la cara (ríe, escucha, se acomoda la
ropa, mira por la ventana) sin hablar. Para agregar un clip nuevo: déjalo en `public/zumi/looks/videos/<nombre>.mp4`
(vertical, 6–8 s, sin audio) y anótalo en `videos` del look en `src/components/ZumiLooks.jsx`.
