// En el computador, ZUMI se usa igual que en el teléfono: la app real corre dentro de un teléfono en
// pantalla (un iframe del mismo sitio, así comparte tu comuna, tu cuenta y tus avisos). A un lado,
// ZUMI explica cómo llevarla al bolsillo. «Pantalla completa» abre la app ocupando toda la ventana.
const BASE = import.meta.env.BASE_URL

export function usarMarco(esNativa) {
  try {
    const q = new URLSearchParams(location.search)
    if (esNativa || window.top !== window || q.has('marco') || q.has('completa') || location.hash === '#admin') return false
    if (q.has('telefono')) return true
    return innerWidth >= 1000 && innerHeight >= 620 && matchMedia('(pointer: fine)').matches
  } catch {
    return false
  }
}

export function montarMarco() {
  // La portada de index.html (foto de ZUMI a lo ancho) es para el teléfono. En el marco, la app de adentro
  // muestra la suya; si quedara aquí, cubriría toda la ventana con la foto estirada hasta 2,5 s.
  document.getElementById('splash')?.remove()
  const q = new URLSearchParams(location.search)
  q.set('marco', '1')
  q.delete('telefono')
  const src = `${location.pathname}?${q.toString()}${location.hash}`
  document.title = 'ZUMI · Clima, alertas y tu familia en Chile'
  const st = document.createElement('style')
  st.textContent = `
  html,body{height:100%;margin:0;background:#0b1626}
  .zm{min-height:100%;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:clamp(32px,6vw,96px);padding:24px clamp(24px,6vw,96px);box-sizing:border-box;
    background:radial-gradient(60% 70% at 78% 45%,#2a5d9b 0%,rgba(22,52,90,.55) 40%,transparent 75%),linear-gradient(160deg,#0f1d2e,#08111c);color:#fff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
  .zm-txt{max-width:520px;justify-self:end}
  .zm-marca{display:flex;align-items:center;gap:12px;font-weight:900;font-size:26px;color:#fff;text-decoration:none}
  .zm-marca img{width:46px;height:46px;border-radius:13px}
  .zm h1{font-size:clamp(34px,3.6vw,54px);line-height:1.02;margin:28px 0 14px;letter-spacing:-.02em}
  .zm p{font-size:18px;line-height:1.5;color:#c9d6e3;margin:0 0 22px}
  .zm-pose{height:180px;margin:6px 0 10px;filter:drop-shadow(0 18px 30px rgba(0,0,0,.5))}
  .zm-acc{display:flex;flex-wrap:wrap;gap:10px}
  .zm-btn{display:inline-flex;align-items:center;gap:8px;padding:13px 20px;border-radius:999px;font-weight:700;font-size:16px;text-decoration:none}
  .zm-btn.a{background:#c8501f;color:#fff}.zm-btn.b{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.5);color:#fff}
  .zm-nota{font-size:14px;color:#8fa3b6;margin-top:18px}
  .zm-tel{position:relative;width:min(410px,calc((100vh - 48px) * .47));height:min(880px,calc(100vh - 48px));border-radius:54px;padding:12px;background:#05090f;
    box-shadow:0 0 0 2px #2b3a4c,0 40px 90px -20px rgba(0,0,0,.8)}
  .zm-tel iframe{width:100%;height:100%;border:0;border-radius:42px;background:#000;display:block}
  /* Si la ventana se achica después de abrir (o en el modo responsive de Chrome), la app ocupa todo
     en vez de dejar el texto cortado: igual que se ve en un teléfono. */
  @media (max-width:999px),(max-height:619px){
    .zm{display:block;padding:0;height:100%}
    .zm-txt{display:none}
    .zm-tel{width:100%;height:100%;border-radius:0;padding:0;box-shadow:none}
    .zm-tel iframe{border-radius:0}
  }
  `
  document.head.append(st)
  const raiz = document.getElementById('root')
  raiz.outerHTML = `<main class="zm">
    <section class="zm-txt">
      <a class="zm-marca" href="/"><img src="${BASE}icono-192.png" alt="">ZUMI</a>
      <img class="zm-pose" src="${BASE}zumi/poses/saludo.webp" alt="">
      <h1>Tu ZUMI, igual que en el teléfono.</h1>
      <p>Esta es la app de verdad: alertas oficiales, el clima de tu comuna, tu familia en el mapa y ZUMI conversando contigo. Úsala aquí con el mouse, o llévala en el bolsillo para que te avise aunque no la mires.</p>
      <div class="zm-acc">
        <a class="zm-btn a" href="/#instalar">Llevarla a mi teléfono</a>
        <a class="zm-btn b" href="${BASE}?completa">Usar en pantalla completa</a>
      </div>
      <p class="zm-nota">Android: instálala desde <a href="https://play.google.com/store/apps/details?id=cl.alertaclima.app&referrer=utm_source%3Descritorio%26utm_medium%3Dorganico" target="_blank" rel="noopener"><b>Google Play</b></a>. iPhone: abre <b>zumichile.com/app</b> en Safari y toca «Agregar a inicio».</p>
    </section>
    <div class="zm-tel"><iframe src="${src}" title="App ZUMI" allow="geolocation; microphone; camera; autoplay; clipboard-write; fullscreen; web-share; screen-wake-lock"></iframe></div>
  </main>`
}
