// Estilo compartido de las páginas informativas del sitio (comunas, temblor hoy, alertas hoy).
// Claro y cálido, igual que la portada de zumichile.com: cielo, crema y el naranjo de ZUMI, con la
// tipografía Archivo. (Antes eran negras y se sentían de otra app.)
export const ESTILO = `
@font-face{font-family:'Archivo';font-style:normal;font-display:swap;font-weight:100 900;font-stretch:62% 125%;src:url(/fuentes/archivo.woff2) format('woff2-variations'),url(/fuentes/archivo.woff2) format('woff2')}
@font-face{font-family:'Archivo Reemplazo';src:local('Arial Bold'),local('Arial'),local('Roboto'),local('Helvetica Neue');ascent-override:87.8%;descent-override:21%;line-gap-override:0%;size-adjust:96%}
:root{--f:'Archivo','Archivo Reemplazo',system-ui,-apple-system,'Segoe UI',sans-serif;--fondo:#fff6ea;--sup:#ffffff;--suave:#f4ece1;--cielo:#bfe3f6;--cielo-2:#e4f3fb;--linea:#eadfd1;--texto:#14202c;--texto2:#5b6670;--panda:#c8501f;--panda-hondo:#a63f14;--verde:#1d8a4e;--ambar:#a86a00;--rojo:#c62f22;--sombra:0 1px 2px rgb(90 58 38/.06),0 6px 20px rgb(90 58 38/.07)}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:linear-gradient(180deg,var(--cielo-2) 0,var(--fondo) 460px) no-repeat,var(--fondo);color:var(--texto);font:17px/1.55 var(--f);font-variation-settings:'wdth' 100;-webkit-font-smoothing:antialiased}
a{color:var(--panda-hondo);text-underline-offset:3px}a:hover{color:var(--panda)}
.caja{max-width:760px;margin:0 auto;padding:22px max(16px,env(safe-area-inset-right)) 56px max(16px,env(safe-area-inset-left))}
.marca{display:inline-flex;align-items:center;gap:10px;font-weight:800;font-size:19px;color:var(--texto);text-decoration:none;margin-bottom:18px}.marca img{width:38px;height:38px;border-radius:11px;box-shadow:var(--sombra)}
.migas{font-size:14px;color:var(--texto2);margin-bottom:8px}.migas a{color:var(--texto2);text-decoration:none}.migas a:hover{color:var(--panda)}
h1{font-size:clamp(32px,7.5vw,50px);line-height:1.02;letter-spacing:-.025em;font-weight:850;font-variation-settings:'wdth' 92;margin:0 0 12px}
h2{font-size:22px;letter-spacing:-.01em;font-weight:800;margin:34px 0 12px}h3{font-size:17px;margin:0 0 4px}
.lead{color:var(--texto2);font-size:18px;margin:0 0 22px;max-width:60ch}
.tarjeta{background:var(--sup);border:1px solid var(--linea);border-radius:22px;padding:18px 20px;margin-bottom:14px;box-shadow:var(--sombra)}
.texto2{color:var(--texto2);font-size:15px}.ok{color:var(--verde);font-weight:600}.alerta{color:var(--rojo);font-weight:700}
.mayor{display:flex;gap:16px;align-items:center}.mag{flex:none;display:grid;place-items:center;width:76px;height:76px;border-radius:20px;font-size:30px;font-weight:800;font-variant-numeric:tabular-nums;background:var(--cielo-2);color:#1f5e85}
.mag.m4{background:#fdeccb;color:var(--ambar)}.mag.m6{background:#fbdcd8;color:var(--rojo)}
.sismos{list-style:none;padding:0;margin:0}.sismos li{display:flex;gap:14px;align-items:center;padding:11px 0;border-top:1px solid var(--linea)}.sismos li:first-child{border-top:0}
.sismos .mag{width:48px;height:48px;border-radius:14px;font-size:18px}.sismos .info{min-width:0;flex:1}.sismos a{color:inherit;text-decoration:none}.sismos .lugar{display:block;font-weight:650;overflow-wrap:anywhere}
.pasos{padding-left:1.2em}.pasos li{margin:6px 0}
.boton{display:inline-flex;align-items:center;justify-content:center;min-height:54px;padding:0 26px;border-radius:999px;background:var(--panda);color:#fff;font-weight:750;font-size:18px;text-decoration:none;margin-top:8px;transition:background .15s ease,transform .15s ease}.boton:hover{background:var(--panda-hondo);color:#fff}.boton:active{transform:scale(.97)}
details{border-top:1px solid var(--linea);padding:12px 0}details summary{cursor:pointer;font-weight:650}details p{margin:8px 0 0;color:var(--texto2)}
footer{margin-top:44px;padding-top:18px;border-top:1px solid var(--linea);color:var(--texto2);font-size:14px}
:focus-visible{outline:3px solid var(--panda);outline-offset:2px;border-radius:6px}`
