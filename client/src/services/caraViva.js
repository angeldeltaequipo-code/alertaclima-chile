// Cara viva de ZUMI: anima la foto de su look en tiempo real (WebGL), sin videos ni costo extra.
// Abre la boca de verdad (la mandíbula baja y se ve el interior), parpadea, mueve los ojos, levanta
// las cejas, sonríe con las mejillas, y la cabeza y el cuerpo acompañan la voz y la respiración.
// Todo sale de unos pocos puntos de la cara de cada look (cara.json) y de la voz real de ZUMI
// (energía del audio y forma de la boca que da labios.js).

const VS = `attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}`

// Todo se calcula en píxeles de la foto. Para cada punto de la pantalla se busca de qué punto de la foto
// viene (deformación inversa): así la cara se estira como piel y nunca quedan huecos.
const FS = `precision highp float;
varying vec2 v;
uniform sampler2D T;uniform vec2 S;
uniform vec2 oI,oD,ojR,nz,bC,bI,bD,piv,mir;
uniform float d,jaw,anc,pico,son,ceja,parI,parD,rot,resp,nariz,pena;
uniform vec2 cab;
float bump(vec2 p,vec2 c,vec2 r){vec2 q=(p-c)/r;return exp(-dot(q,q)*2.2);}
vec3 tex(vec2 p){return texture2D(T,clamp(p,vec2(.5),S-.5)/S).rgb;}
// párpado: cubre el ojo de arriba hacia abajo con pelaje de la frente y una línea de pestañas
vec3 parpado(vec2 p,vec2 c,float b,vec3 col){
  if(b<.01)return col;
  vec2 e=(p-c)/ojR;float r=length(e*vec2(1.,1.08));
  float cierre=.32+.1*e.x*e.x; // donde se juntan los párpados (curva hacia abajo, ojo feliz)
  float sup=mix(-1.2,cierre,b);
  float inf=mix(1.25,cierre,b*b*.9);
  float tapa=max(1.-smoothstep(sup-.06,sup+.06,e.y),smoothstep(inf-.06,inf+.06,e.y));
  tapa*=1.-smoothstep(.92,1.18,r);
  // pelaje del párpado: el de la frente justo encima del ojo, más oscuro hacia el borde
  vec3 piel=.5*tex(vec2(p.x,c.y-ojR.y*1.3-(sup-e.y)*ojR.y*.3))+.5*tex(vec2(p.x+ojR.x*.15,c.y-ojR.y*1.45));
  piel*=.9-.26*smoothstep(sup-.55,sup,e.y)*(1.-step(cierre+.01,e.y));
  vec3 c2=mix(col,piel,tapa);
  // pestañas: una línea oscura en el borde del párpado de arriba
  float lin=(1.-smoothstep(.03,.13,abs(e.y-sup)))*(1.-smoothstep(.85,1.05,r))*smoothstep(.05,.2,b);
  return mix(c2,vec3(.12,.05,.035),lin*.9);
}
void main(){
  vec2 p=vec2(v.x,1.-v.y)*S;
  // respiración: el cuerpo se expande desde abajo
  p.y=S.y-(S.y-p.y)/(1.+resp*.006);
  // cabeza: gira y se mueve sobre el cuello; el peso baja suave hacia los hombros y el fondo
  vec2 cc=nz-vec2(0.,.35*d);
  vec2 hq=(p-cc)/vec2(2.05*d,2.15*d);
  float wh=1.-smoothstep(.75,1.35,length(hq));
  float a=-rot*wh;
  vec2 q=p-cab*wh;
  q=piv+mat2(cos(a),-sin(a),sin(a),cos(a))*(q-piv);
  // lejos de la cara (fondo, ropa) no hay gestos que calcular: más liviano para el teléfono
  if(length((q-nz)/d)>2.6){gl_FragColor=vec4(tex(q),1.);return;}
  // nariz que se mueve apenas (olfatea)
  q.y+=nariz*.035*d*bump(q,nz,vec2(.25*d));
  // cejas
  vec2 cI=oI+vec2(-.12*d,-.64*d),cD=oD+vec2(.12*d,-.64*d);
  q.y+=ceja*.075*d*(bump(q,cI,vec2(.42*d,.3*d))+bump(q,cD,vec2(.42*d,.3*d)));
  // preocupación: la parte de adentro de las cejas sube y la de afuera baja (cara de «ojo, cuidado»)
  float lado=clamp((q.x-nz.x)/(.9*d),-1.,1.);
  float enCeja=bump(q,cI,vec2(.5*d,.32*d))+bump(q,cD,vec2(.5*d,.32*d));
  q.y+=pena*.12*d*enCeja*(1.-1.6*abs(lado));
  // mejillas y comisuras al sonreír
  q.y+=son*.045*d*(bump(q,bI+vec2(-.1*d,-.22*d),vec2(.38*d))+bump(q,bD+vec2(.1*d,-.22*d),vec2(.38*d)));
  // ojos que miran: el iris se corre un poco dentro del ojo
  q-=mir*(bump(q,oI,ojR*1.1)+bump(q,oD,ojR*1.1));
  // boca: al hablar es más chica que la sonrisa y tiene forma de almendra (esquinas en punta)
  float hw0=(bD.x-bI.x)*.5;
  float zb=bump(q,bC+vec2(0.,.06*d),vec2(.9*hw0,.45*d));
  q.x=bC.x+(q.x-bC.x)*(1.+(pico*.18-anc*.08)*zb);
  float hw=hw0*(.64-.26*pico+.16*anc);
  float dx=q.x-bC.x;
  float u=dx/hw;
  float esq=(bI.y+bD.y)*.5-son*.05*d;
  // la línea de la boca sigue la curva de la sonrisa de la foto
  float linea=bC.y+(esq-bC.y)*min(dx*dx/(hw0*hw0),1.4);
  float w2=max(0.,1.-u*u);
  float g=mix(w2,pow(w2,.55),pico);
  // el labio de arriba se arquea (sube más al centro); el de abajo baja con la mandíbula
  float arriba=jaw*.36*g*(.75+.25*w2),abajo=jaw*.7*g;
  float ya=linea-arriba,yb=linea+abajo;
  vec3 col;
  bool hueco=jaw>.3&&abs(u)<1.&&q.y>ya&&q.y<yb;
  if(!hueco&&q.y>linea){
    // labio de abajo y mentón bajan juntos; la mandíbula entera se mueve, no solo el borde
    float t=max(q.y-yb,0.);
    float ancho=.85*exp(-pow(max(abs(dx)-hw*.8,0.)/(.5*d),2.));
    float D=abajo/max(g,.0001)*mix(g,ancho,smoothstep(0.,.28*d,t))*(1.-smoothstep(.25*d,.9*d,t));
    if(g<.0001)D=jaw*.7*ancho*smoothstep(0.,.28*d,t)*(1.-smoothstep(.25*d,.9*d,t));
    col=tex(vec2(q.x,q.y-D));
  }else if(!hueco){
    col=tex(vec2(q.x,q.y+arriba*(1.-smoothstep(0.,.4*d,ya-q.y))));
  }
  if(hueco){
    float h=yb-ya;
    float k=(q.y-ya)/max(h,1.);
    // interior: rojo muy oscuro, con algo de luz al fondo
    vec3 fondo=mix(vec3(.13,.03,.03),vec3(.26,.06,.055),smoothstep(.15,.9,k));
    // lengua: al fondo y abajo, se asoma solo con la boca bien abierta
    float lx=dx/(hw*.5);float ly=(q.y-(yb+h*.2))/(h*.45);
    float lengua=(1.-smoothstep(.7,1.,length(vec2(lx,ly))))*smoothstep(7.,13.,h);
    fondo=mix(fondo,vec3(.5,.18,.2)*(.85+.15*k),lengua*.85);
    // borde suave contra los labios: el pelaje se oscurece y se funde, sin línea dura
    float bordeL=min(q.y-ya,yb-q.y);
    fondo*=.72+.28*smoothstep(0.,3.,bordeL);
    vec3 labio=tex(vec2(q.x,linea))*.62;
    col=mix(labio,fondo,smoothstep(0.,1.6,bordeL));
  }
  if(!hueco&&jaw>.3){
    // comisuras: un pliegue suave en cada esquina de la boca cuando se abre
    float ab=clamp(jaw/(.2*d),0.,1.);
    vec2 cI2=vec2(bC.x-hw,linea),cD2=vec2(bC.x+hw,linea);
    float pl=bump(q,cI2+vec2(-.02*d,.01*d),vec2(.07*d,.05*d))+bump(q,cD2+vec2(.02*d,.01*d),vec2(.07*d,.05*d));
    col*=1.-.22*ab*min(pl,1.);
  }
  if(!hueco&&jaw>.3&&abs(u)<1.){
    // sombra fina sobre el labio de arriba y bajo el de abajo (grosor de labio)
    float cerca=min(abs(q.y-ya),abs(q.y-yb));
    col*=1.-.18*(1.-smoothstep(0.,2.5,cerca))*g;
  }
  col=parpado(q,oI,parI,col);
  col=parpado(q,oD,parD,col);
  gl_FragColor=vec4(col,1.);
}`

function compilar(gl, tipo, src) {
  const s = gl.createShader(tipo)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
  return s
}

// Resorte amortiguado: lleva un valor hacia su objetivo con la rapidez `w` (más alto = más rápido).
const resorte = () => ({ x: 0, v: 0 })
function seguir(r, meta, w, dt, amort = 1) {
  // pasos cortos: estable aunque el teléfono vaya lento y los cuadros lleguen espaciados
  const n = Math.ceil(dt * w * 4)
  const h = dt / n
  for (let i = 0; i < n; i++) {
    r.v += (w * w * (meta - r.x) - 2 * amort * w * r.v) * h
    r.x += r.v * h
  }
  if (!Number.isFinite(r.x)) r.x = r.v = 0
  return r.x
}

/** Forma de la boca por visema: cuánto abre, cuánto se estira y cuánto se junta. */
// La boca deformando la foto no quedó a la altura (Angel, 15-dic): queda apagada. Ojos, cejas,
// parpadeo, cabeza y respiración siguen vivos. Para una boca de verdad: clips hablando hechos con IA.
const BOCA_ACTIVA = false

export const FORMAS = {
  reposo: { abre: 0, anc: 0, pico: 0 },
  m: { abre: 0.45, anc: 0.1, pico: 0 },
  e: { abre: 0.7, anc: 0.75, pico: 0 },
  a: { abre: 1, anc: 0.2, pico: 0 },
  i: { abre: 0.42, anc: 1, pico: 0 },
  o: { abre: 0.82, anc: 0, pico: 1 },
}

const sinTildes = (x) =>
  String(x ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Cara que pone ZUMI según lo que dice: preocupado ante peligros, contento con buenas noticias,
 * curioso cuando pregunta. */
export function animoDeFrase(texto) {
  // «sin alertas», «no hay alertas» son buenas noticias, no peligro
  const t = sinTildes(texto).replace(/(sin|no hay|ninguna) alertas?/g, 'sin avisos')
  const a = { pena: 0, alegria: 0, pregunta: 0 }
  if (/alerta|cuidado|\bojo\b|peligro|sismo|temblor|tsunami|incendio|evacu|emergencia|aluvion|corte de luz|helada|temporal|tormenta|marejada|precaucion|no salgas|abrigate|lo siento|lamento|triste/.test(t))
    a.pena = /alerta roja|tsunami|evacu|emergencia|incendio/.test(t) ? 1 : 0.7
  else if (/genial|excelente|bacan|que bueno|me alegra|despejado|soleado|sin avisos|lindo dia|buen dia|felicidades|jaja|gracias|te quiero|hola|bienvenid/.test(t) || /!\s*$/.test(t))
    a.alegria = /genial|excelente|bacan|felicidades|jaja|te quiero/.test(t) ? 1 : 0.6
  if (/\?\s*$/.test(t)) a.pregunta = 1
  return a
}

export class CaraViva {
  constructor(canvas, { energia = () => 0, reducido = false } = {}) {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false })
    if (!gl) throw new Error('sin webgl')
    this.gl = gl
    this.canvas = canvas
    this.energia = energia
    this.reducido = reducido
    const pr = gl.createProgram()
    gl.attachShader(pr, compilar(gl, gl.VERTEX_SHADER, VS))
    gl.attachShader(pr, compilar(gl, gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || 'link')
    gl.useProgram(pr)
    this.u = {}
    const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < n; i++) {
      const nombre = gl.getActiveUniform(pr, i).name
      this.u[nombre] = gl.getUniformLocation(pr, nombre)
    }
    const b = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, b)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'a')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    this.tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    // estado animado
    this.r = { jaw: resorte(), anc: resorte(), pico: resorte(), ceja: resorte(), son: resorte(), mx: resorte(), my: resorte(), rot: resorte(), cx: resorte(), cy: resorte(), nariz: resorte() }
    this.r.son.x = 0.25
    this.visema = 'reposo'
    this.hablando = false
    this.listo = false
    this.t0 = performance.now()
    this.ultimo = this.t0
    this.prox = { parpadeo: this.t0 + 1500, mirada: this.t0 + 900, gesto: this.t0 + 2000, nariz: this.t0 + 6000 }
    this.parpadeo = null // { t, doble }
    this.metas = { mx: 0, my: 0, rot: 0, ceja: 0, son: 0.25 }
    this.eLenta = 0
    this.animo = { pena: 0, alegria: 0, pregunta: 0 }
    this.r.pena = resorte()
    this.modo = null
    this.r.forma = resorte()
    this.eSuave = 0
    this.conEnergia = false
    this.pico = 0
  }

  /** Pone la foto de un look y sus puntos. Devuelve una promesa que se cumple cuando ya se ve. */
  async ponerFoto(url, puntos) {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img)
    this.canvas.width = img.naturalWidth
    this.canvas.height = img.naturalHeight
    gl.viewport(0, 0, img.naturalWidth, img.naturalHeight)
    // Los puntos de la cara están medidos sobre la foto de 720 px de ancho; si la foto viene a más
    // resolución (nítida ×2), se llevan a su escala.
    const k = img.naturalWidth / 720
    const P = Object.fromEntries(Object.entries(puntos).map(([n, v]) => [n, [v[0] * k, v[1] * k]]))
    const dx = P.ojoD[0] - P.ojoI[0]
    const dy = P.ojoD[1] - P.ojoI[1]
    const d = Math.hypot(dx, dy)
    const u = this.u
    gl.uniform2f(u.S, img.naturalWidth, img.naturalHeight)
    gl.uniform1f(u.d, d)
    for (const k of ['ojoI', 'ojoD', 'nariz', 'bocaC', 'bocaI', 'bocaD']) {
      const nombre = { ojoI: 'oI', ojoD: 'oD', nariz: 'nz', bocaC: 'bC', bocaI: 'bI', bocaD: 'bD' }[k]
      gl.uniform2f(u[nombre], P[k][0], P[k][1])
    }
    gl.uniform2f(u.ojR, 0.265 * d, 0.245 * d)
    gl.uniform2f(u.piv, P.nariz[0], P.bocaC[1] + 0.95 * d)
    this.d = d
    this.listo = true
    this.dibujar(performance.now())
  }

  /** Ánimo de lo que dice: { pena, alegria, pregunta } entre 0 y 1 (ver animoDeFrase). */
  ponerAnimo(a = {}) {
    this.animo = { pena: 0, alegria: 0, pregunta: 0, ...a }
    if (this.animo.alegria) this.metas.son = 0.4 + 0.5 * this.animo.alegria
    else if (this.animo.pena) this.metas.son = -0.3 * this.animo.pena
    if (this.animo.pregunta) {
      this.metas.rot = (Math.random() < 0.5 ? -1 : 1) * 0.05
      this.metas.ceja = Math.max(this.metas.ceja, 0.6)
    }
  }

  /** Mientras no habla: 'escucha' (atento, asiente de a poco) o 'piensa' (mira hacia arriba, de lado). */
  ponerModo(modo = null) {
    if (modo === this.modo) return
    this.modo = modo
    this.prox.mirada = 0
    this.prox.gesto = 0
  }

  /** Cambia la forma de la boca (visema de labios.js). */
  ponerVisema(v) {
    this.visema = v
  }

  ponerHablando(h) {
    if (h && !this.hablando) {
      this.conEnergia = false
      // al empezar a hablar: parpadea, levanta las cejas y mira a quien escucha
      this.prox.parpadeo = performance.now() + 120
      this.metas.ceja = 0.7
      this.metas.mx = 0
      this.metas.my = 0
      this.metas.son = this.animo.pena ? -0.3 * this.animo.pena : 0.35 + Math.random() * 0.35
      this.prox.gesto = performance.now() + 700
    }
    if (!h && this.hablando) {
      this.metas.son = 0.25
      this.animo = { pena: 0, alegria: 0, pregunta: 0 }
    }
    this.hablando = h
  }

  /** Avanza la animación hasta `ahora` y dibuja un cuadro. */
  dibujar(ahora) {
    if (!this.listo) return
    const dt = Math.min(0.05, Math.max(0.001, (ahora - this.ultimo) / 1000))
    this.ultimo = ahora
    const t = (ahora - this.t0) / 1000
    const r = this.r
    const m = this.metas
    const d = this.d
    const quieto = this.reducido

    // --- boca: energía real de la voz × forma del visema ---
    const e = this.hablando ? Math.min(1, this.energia() || 0) : 0
    let f = FORMAS[this.visema] ?? FORMAS.reposo
    // si la voz suena fuerte y el texto dice «boca cerrada» (el cálculo por letras se desfasa un poco),
    // manda el sonido: la boca se abre igual
    if (e > 0.3 && f.abre < 0.45) f = { ...FORMAS.m, abre: 0.5 }
    // La forma (a, e, o…) cambia letra a letra: se suaviza para que la boca no «tirite»; lo que manda
    // en cuánto abre es la energía de la voz, que sube y baja al ritmo de las sílabas.
    const forma = seguir(r.forma, this.hablando ? f.abre : 0, 20, dt)
    seguir(r.anc, this.hablando && BOCA_ACTIVA ? f.anc : 0, 16, dt)
    seguir(r.pico, this.hablando && BOCA_ACTIVA ? f.pico : 0, 16, dt)
    const sube = e > this.eSuave
    this.eSuave += (e - this.eSuave) * Math.min(1, dt * (sube ? 40 : 14))
    let abre
    if (!this.hablando) abre = 0
    else if (this.conEnergia) abre = this.eSuave < 0.06 ? 0 : forma * (0.3 + 0.7 * Math.sqrt(Math.min(1, (this.eSuave - 0.06) / 0.6)))
    else abre = forma * 0.8 // sin energía (voz del teléfono o modo escrito): solo los visemas
    if (e > 0) this.conEnergia = true
    const jaw = seguir(r.jaw, BOCA_ACTIVA ? abre * 0.2 * d : 0, 30, dt, 1)

    // énfasis: cuando la voz sube de golpe, cejas arriba y un leve asentir
    this.eLenta += (e - this.eLenta) * Math.min(1, dt * 4)
    if (this.hablando && e > 0.55 && e - this.eLenta > 0.28 && ahora > (this.pico || 0)) {
      this.pico = ahora + 1100
      m.ceja = Math.max(m.ceja, 0.35 + Math.random() * 0.3)
      r.cy.v += 9 // impulso hacia abajo: asiente (suave, sin «bailar»)
    }
    m.ceja *= Math.exp(-dt * 2.2)
    seguir(r.ceja, m.ceja, 16, dt)
    seguir(r.son, m.son, 6, dt)

    // --- parpadeo ---
    let par = 0
    if (ahora >= this.prox.parpadeo && !this.parpadeo) {
      this.parpadeo = { t: ahora, doble: Math.random() < 0.18 }
    }
    if (this.parpadeo) {
      const x = (ahora - this.parpadeo.t) / 1000
      const largo = 0.17
      if (x < largo) par = x < 0.065 ? x / 0.065 : x < 0.085 ? 1 : 1 - (x - 0.085) / 0.085
      else if (this.parpadeo.doble && x < largo * 2 + 0.06) {
        const y = x - largo - 0.06
        par = y < 0 ? 0 : y < 0.065 ? y / 0.065 : y < 0.085 ? 1 : 1 - (y - 0.085) / 0.085
      } else {
        this.parpadeo = null
        this.prox.parpadeo = ahora + (this.hablando ? 1800 : 2400) + Math.random() * 3600
      }
    }
    par = Math.max(0, Math.min(1, par))

    // --- mirada: pequeños saltos; al hablar mira casi siempre a la cámara ---
    const modo = this.hablando ? null : this.modo
    if (ahora >= this.prox.mirada && modo === 'piensa') {
      // pensando: mira arriba y a un lado
      m.mx = (Math.random() < 0.5 ? -1 : 1) * 0.05 * d
      m.my = -0.035 * d
      this.prox.mirada = ahora + 1400 + Math.random() * 1200
    } else if (ahora >= this.prox.mirada && modo === 'escucha') {
      m.mx = (Math.random() * 2 - 1) * 0.008 * d
      m.my = 0
      this.prox.mirada = ahora + 1500 + Math.random() * 1500
    } else if (ahora >= this.prox.mirada) {
      const lejos = !this.hablando && Math.random() < 0.45
      m.mx = lejos ? (Math.random() * 2 - 1) * 0.045 * d : (Math.random() * 2 - 1) * 0.012 * d
      m.my = lejos ? (Math.random() * 2 - 1) * 0.025 * d : 0
      this.prox.mirada = ahora + (this.hablando ? 900 : 700) + Math.random() * 2200
    }
    seguir(r.mx, m.mx, 30, dt)
    seguir(r.my, m.my, 30, dt)

    // --- cabeza: inclinación y vaivén; al hablar se mueve con la frase ---
    if (ahora >= this.prox.gesto && modo) {
      // escuchando: cabeza ladeada, cejas atentas y un leve asentir de vez en cuando
      m.rot = modo === 'piensa' ? 0.04 * Math.sign(m.mx || 1) : (Math.random() < 0.5 ? -1 : 1) * 0.04
      if (modo === 'escucha') {
        m.ceja = Math.max(m.ceja, 0.45)
        if (Math.random() < 0.6) r.cy.v += 14
      }
      this.prox.gesto = ahora + 1600 + Math.random() * 1600
    } else if (ahora >= this.prox.gesto) {
      m.rot = (Math.random() * 2 - 1) * (this.hablando ? 0.028 : 0.022)
      this.prox.gesto = ahora + (this.hablando ? 1800 : 2600) + Math.random() * 2400
      if (this.hablando && Math.random() < 0.3) m.ceja = Math.max(m.ceja, 0.4)
    }
    const vaiven = quieto ? 0 : 1
    seguir(r.rot, m.rot * vaiven, 3.2, dt)
    const habla = this.hablando ? 1 : 0
    seguir(r.cx, vaiven * Math.sin(t * 0.7) * 0.025 * d, 2.5, dt)
    seguir(r.cy, vaiven * (-r.jaw.x * 0.06 - habla * this.eLenta * 0.02 * d), 7, dt, 0.8)

    // --- nariz: olfatea de vez en cuando (solo en silencio) ---
    let nar = 0
    if (!this.hablando && ahora >= this.prox.nariz) {
      const x = (ahora - this.prox.nariz) / 1000
      if (x < 0.6) nar = Math.sin(x * Math.PI * 5) * (1 - x / 0.6)
      else this.prox.nariz = ahora + 7000 + Math.random() * 9000
    }

    const gl = this.gl
    const u = this.u
    gl.uniform1f(u.jaw, Math.max(0, jaw))
    gl.uniform1f(u.anc, r.anc.x)
    gl.uniform1f(u.pico, Math.max(0, r.pico.x))
    gl.uniform1f(u.son, r.son.x)
    gl.uniform1f(u.ceja, r.ceja.x)
    gl.uniform1f(u.parI, par)
    gl.uniform1f(u.parD, par)
    gl.uniform2f(u.mir, r.mx.x, r.my.x)
    gl.uniform1f(u.rot, r.rot.x)
    gl.uniform2f(u.cab, r.cx.x, r.cy.x)
    gl.uniform1f(u.resp, quieto ? 0 : Math.sin((t * Math.PI * 2) / 4.6))
    gl.uniform1f(u.nariz, nar)
    gl.uniform1f(u.pena, seguir(r.pena, this.animo.pena, 5, dt))
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** Pruebas: dibuja un cuadro con valores fijos (boca, párpados, cejas…). */
  cuadroFijo(x = {}) {
    const gl = this.gl
    const u = this.u
    const d = this.d
    gl.uniform1f(u.jaw, (x.abre ?? 0) * 0.2 * d)
    gl.uniform1f(u.anc, x.anc ?? 0)
    gl.uniform1f(u.pico, x.pico ?? 0)
    gl.uniform1f(u.son, x.son ?? 0.25)
    gl.uniform1f(u.ceja, x.ceja ?? 0)
    gl.uniform1f(u.parI, x.par ?? 0)
    gl.uniform1f(u.parD, x.par ?? 0)
    gl.uniform2f(u.mir, (x.mx ?? 0) * d, (x.my ?? 0) * d)
    gl.uniform1f(u.rot, x.rot ?? 0)
    gl.uniform2f(u.cab, 0, (x.cy ?? 0) * d)
    gl.uniform1f(u.resp, x.resp ?? 0)
    gl.uniform1f(u.nariz, x.nariz ?? 0)
    gl.uniform1f(u.pena, x.pena ?? 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  destruir() {
    this.listo = false
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
