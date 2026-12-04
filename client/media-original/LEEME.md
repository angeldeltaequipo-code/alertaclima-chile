# Originales de video

Aquí quedan los videos originales (720p, con audio) de las películas de ZUMI. La app y el sitio usan las
versiones livianas `*-m.mp4` de `public/zumi/cine/` (540p, sin audio salvo `temblor`, ~60 % más chicas).
Para regenerarlas:

    ffmpeg -i media-original/zumi/cine/NOMBRE.mp4 -an -vf "scale=540:-2,fps=24" -c:v libx264 -preset slow -crf 30 -movflags +faststart -pix_fmt yuv420p public/zumi/cine/NOMBRE-m.mp4
