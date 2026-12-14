// Estilo compartido de las páginas informativas del sitio (temblor hoy, alertas hoy).
export const ESTILO = `
:root{--fondo:#0b0d10;--sup:#14171c;--linea:rgb(255 255 255/.09);--texto:#f2f3f5;--texto2:#9b9ea6;--panda:#e0662a;--verde:#3ddc84;--ambar:#f5b83d;--rojo:#ff6b5e}
*{box-sizing:border-box}body{margin:0;background:var(--fondo);color:var(--texto);font:17px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}.caja{max-width:720px;margin:0 auto;padding:28px max(16px,env(safe-area-inset-right)) 56px max(16px,env(safe-area-inset-left))}
.marca{display:flex;align-items:center;gap:10px;font-weight:800;text-decoration:none;margin-bottom:22px}.marca img{width:36px;height:36px;border-radius:10px}
.migas{font-size:14px;color:var(--texto2);margin-bottom:8px}.migas a{text-decoration:none}
h1{font-size:clamp(30px,7vw,44px);line-height:1.05;letter-spacing:-.02em;margin:0 0 10px}h2{font-size:20px;margin:30px 0 10px}h3{font-size:17px;margin:0 0 4px}
.lead{color:var(--texto2);margin:0 0 22px}
.tarjeta{background:var(--sup);border:1px solid var(--linea);border-radius:20px;padding:16px 18px;margin-bottom:12px}
.texto2{color:var(--texto2);font-size:15px}.ok{color:var(--verde)}.alerta{color:var(--rojo);font-weight:700}
.mayor{display:flex;gap:16px;align-items:center}.mag{flex:none;display:grid;place-items:center;width:76px;height:76px;border-radius:20px;font-size:30px;font-weight:800;font-variant-numeric:tabular-nums;background:rgb(255 255 255/.06)}
.mag.m4{background:rgb(245 184 61/.16);color:var(--ambar)}.mag.m6{background:rgb(255 107 94/.18);color:var(--rojo)}
.sismos{list-style:none;padding:0;margin:0}.sismos li{display:flex;gap:14px;align-items:center;padding:11px 0;border-top:1px solid var(--linea)}.sismos li:first-child{border-top:0}
.sismos .mag{width:48px;height:48px;border-radius:14px;font-size:18px}.sismos .info{min-width:0;flex:1}.sismos a{text-decoration:none}.sismos .lugar{display:block;font-weight:600;overflow-wrap:anywhere}
.pasos{padding-left:1.2em}.pasos li{margin:6px 0}
.boton{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 24px;border-radius:999px;background:#fff;color:#000;font-weight:700;text-decoration:none;margin-top:8px}
details{border-top:1px solid var(--linea);padding:12px 0}details summary{cursor:pointer;font-weight:600}details p{margin:8px 0 0;color:var(--texto2)}
footer{margin-top:40px;color:var(--texto2);font-size:14px}`
