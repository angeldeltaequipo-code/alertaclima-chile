// El cielo del juego: se dibuja UNA vez en la tarjeta gráfica (atmósfera, sol o luna, nubes, estrellas y los
// cerros del horizonte de cada ciudad, con su nieve) y queda como fondo. De la misma imagen sale la luz que
// reflejan los vidrios, los autos y el agua. Así el cielo no cuesta nada mientras se juega.
import * as THREE from 'three'

export const MOMENTOS = {
  dia: {
    cenit: [0.1, 0.3, 0.72], horizonte: [0.66, 0.79, 0.92], solCol: [1.0, 0.95, 0.86], sol: [0.52, 0.72, 0.46],
    nubes: 0.52, estrellas: 0, luzSol: 0xfff0d8, fuerzaSol: 3.1, ambiente: 0.62, exposicion: 0.92, niebla: [0.7, 0.8, 0.9], cerca: 85, lejos: 340,
  },
  atardecer: {
    cenit: [0.13, 0.2, 0.48], horizonte: [1.0, 0.56, 0.3], solCol: [1.0, 0.62, 0.32], sol: [-0.82, 0.24, 0.5],
    nubes: 0.56, estrellas: 0.12, luzSol: 0xffb271, fuerzaSol: 3.3, ambiente: 0.7, exposicion: 0.96, niebla: [0.86, 0.6, 0.46], cerca: 75, lejos: 320,
  },
  noche: {
    cenit: [0.008, 0.014, 0.05], horizonte: [0.05, 0.08, 0.17], solCol: [0.7, 0.8, 1.0], sol: [0.45, 0.62, -0.55],
    nubes: 0.35, estrellas: 1, luzSol: 0x9fb6ff, fuerzaSol: 0.85, ambiente: 1.5, exposicion: 1.12, niebla: [0.045, 0.07, 0.14], cerca: 55, lejos: 260,
  },
  temporal: {
    cenit: [0.2, 0.24, 0.29], horizonte: [0.46, 0.51, 0.56], solCol: [0.6, 0.64, 0.68], sol: [0.3, 0.85, 0.3],
    nubes: 1, estrellas: 0, luzSol: 0xc6d2de, fuerzaSol: 0.9, ambiente: 0.95, exposicion: 0.9, niebla: [0.42, 0.47, 0.52], cerca: 22, lejos: 150,
  },
  humo: {
    cenit: [0.5, 0.31, 0.17], horizonte: [0.86, 0.52, 0.27], solCol: [1.0, 0.42, 0.16], sol: [0.7, 0.36, 0.2],
    nubes: 0.85, estrellas: 0, luzSol: 0xffa261, fuerzaSol: 1.9, ambiente: 0.75, exposicion: 0.88, niebla: [0.72, 0.45, 0.27], cerca: 24, lejos: 170,
  },
}

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uCenit, uHorizonte, uSolCol, uSol;
uniform float uNubes, uEstrellas, uLuz;
uniform vec4 uMonte[3];
uniform vec3 uMonteCol[3];
uniform vec2 uMonteExtra[3]; // nieve, casitas
uniform vec4 uVolcan;
float hash(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float ruido(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=a*ruido(p); p=p*2.03+vec3(11.3,7.1,3.7); a*=.5; } return s; }
float cresta(vec3 p){ float s=0., a=.55; for(int i=0;i<6;i++){ float n=1.-abs(2.*ruido(p)-1.); s+=a*n*n; p=p*2.07+vec3(5.2,1.3,9.1); a*=.48; } return s; }
float dif(float a, float b){ return abs(atan(sin(a-b), cos(a-b))); }
void main(){
  float phi = (vUv.x-.5)*6.2831853, th = (vUv.y-.5)*3.14159265;
  vec3 d = vec3(cos(th)*cos(phi), sin(th), cos(th)*sin(phi));
  float h = max(d.y, 0.);
  // atmósfera
  vec3 c = mix(uHorizonte, uCenit, pow(smoothstep(0., .85, h), .55));
  float s = max(dot(d, normalize(uSol)), 0.);
  c += uSolCol * (pow(s, 6.)*.16 + pow(s, 60.)*.35)*uLuz;
  c += uSolCol * smoothstep(.99955, .9998, s) * 14. * uLuz;
  if (uEstrellas > 0. && d.y > 0.) {
    vec3 q = d*230.; vec3 id = floor(q); float e = hash(id);
    if (e > .9965) { float r = length(fract(q)-.5); c += vec3(1.,.97,.9)*smoothstep(.42,.0,r)*uEstrellas*(.35+2.2*hash(id+7.))*smoothstep(.02,.25,d.y); }
    float via = fbm(vec3(d.x*2.+d.y, d.y*3.-d.z, d.z*2.)*2.4); c += vec3(.1,.11,.18)*smoothstep(.5,.85,via)*uEstrellas*.55*smoothstep(.1,.5,d.y);
  }
  // nubes: capa plana en perspectiva, con volumen (luz del lado del sol)
  if (d.y > .015) {
    vec3 p = vec3(d.x, 0., d.z)/(d.y+.12)*1.35;
    float n = fbm(p + fbm(p*1.7)*.6);
    float n2 = fbm(p + normalize(uSol)*.13 + fbm(p*1.7)*.6);
    float corte = mix(.66, .3, uNubes);
    float a = smoothstep(corte, corte+.2, n) * smoothstep(.015, .16, d.y);
    float luz = clamp(.62 + (n-n2)*3.2, 0., 1.25);
    vec3 nube = mix(uCenit*.5+uHorizonte*.45, mix(vec3(1.), uSolCol, .45)*1.12*mix(length(uHorizonte)/1.35, 1., .3), luz);
    c = mix(c, nube, a*.92);
  }
  // cerros del horizonte, de atrás hacia adelante
  vec3 az = vec3(cos(phi), sin(phi), 0.);
  float sol2 = dot(normalize(vec2(uSol.x,uSol.z)+1e-4), vec2(cos(phi),sin(phi)));
  float dia = clamp(length(uHorizonte)/1.3, .05, 1.);
  if (uVolcan.z > 0.) {
    float x = atan(sin(phi-uVolcan.x), cos(phi-uVolcan.x))/uVolcan.y;
    float perfil = uVolcan.z*(exp(-abs(x)*2.5)*1.03 - .06) ; perfil = min(perfil, uVolcan.z*.93);
    perfil += (cresta(vec3(az.xy*22., 3.))-.5)*.007;
    if (th < perfil && th > -.02) {
      float alt = th/uVolcan.z;
      float g = cresta(vec3(x*7., alt*2.6, 1.));
      float nieve = smoothstep(.3, .5, alt + (g-.5)*.34);
      float sombra = clamp(.62 + sign(x)*smoothstep(0.,.08,abs(x))*.22*-sol2 + (g-.5)*.75, .25, 1.15);
      vec3 roca = vec3(.2,.21,.24)*sombra; vec3 col = mix(roca, vec3(.93,.95,1.)*sombra*1.05, nieve)*mix(vec3(1.), uSolCol, .5)*dia*1.12;
      c = mix(col, uHorizonte, .2 + .25*(1.-alt));
    }
    // fumarola
    vec2 q = vec2(x*uVolcan.y - (th-uVolcan.z)*.55, th-uVolcan.z*.93);
    if (q.y > 0.) { float w = .012+q.y*.33; float f = fbm(vec3(q*26., 2.)); float a = smoothstep(w, w*.2, abs(q.x)+(f-.5)*w*1.6)*smoothstep(.34,.02,q.y); c = mix(c, mix(uHorizonte, vec3(1.)*dia, .55), a*.75); }
  }
  for (int i=0;i<3;i++) {
    vec4 m = uMonte[i]; if (m.z <= 0.) continue;
    float mas = m.y > 6. ? 1. : smoothstep(m.y*.5, m.y*.18, dif(phi, m.x));
    float r = cresta(vec3(az.xy*m.w, float(i)*4.7));
    float alto = m.z*(.32+.95*r)*mas + .004;
    if (th < alto && th > -.05) {
      float rel = th/max(m.z, .001);
      float g = cresta(vec3(az.xy*m.w*4.2, th*m.w*5.5+float(i)));
      float g2 = cresta(vec3(az.xy*m.w*4.2+vec3(.03).xy, th*m.w*5.5+float(i)+.05));
      float sombra = clamp(.66 + (g-g2)*4.5 + (g-.5)*.35, .3, 1.25);
      vec3 col = uMonteCol[i]*sombra;
      if (uMonteExtra[i].x > 0.) { float linea = 1.-uMonteExtra[i].x; col = mix(col, vec3(.95,.97,1.02)*clamp(sombra+.12,.45,1.2), smoothstep(linea, linea+.22, rel+(g-.5)*.4)); }
      if (uMonteExtra[i].y > 0.) { // las casas de colores en los cerros
        vec2 q = vec2(phi*95., th*150.); vec2 id = floor(q); q = fract(q); float e = hash(vec3(id, 5.));
        float cerca = smoothstep(alto, alto*.72, th);
        if (e > .36 && q.x > .12 && q.x < .88 && q.y > .1 && q.y < .8) {
          float t = hash(vec3(id, 9.)); vec3 k = .55+.4*cos(6.2831*(t+vec3(0.,.33,.67)));
          vec3 casa = mix(k, vec3(.9,.87,.8), .45)*(.8+.3*hash(vec3(id,2.)));
          vec2 v = fract(q*vec2(3.,2.)); bool ven = v.x>.3&&v.x<.7&&v.y>.3&&v.y<.75;
          if (ven) casa = uEstrellas > .5 && hash(vec3(id, floor(q*vec2(3.,2.)))) > .4 ? vec3(2.6,1.7,.7)/dia*.35 : casa*.35;
          col = mix(col, casa, cerca*.95);
        }
      }
      col *= dia*mix(vec3(1.), uSolCol, .45)*1.1;
      float bruma = mix(.42, .16, float(i)*.5) + .3*(1.-smoothstep(0., .9, rel));
      c = mix(col, uHorizonte, clamp(bruma, 0., .85));
    }
  }
  if (d.y < 0.) c = mix(c, uHorizonte*.55, smoothstep(0., -.12, d.y));
  gl_FragColor = vec4(max(c, 0.), 1.);
}`

const rad = (g) => (g * Math.PI) / 180

/** Dibuja el cielo de una ciudad en un momento del día. Devuelve { fondo, entorno, ...parámetros } y `soltar()`. */
export function dibujarCielo(renderer, ciudad, momento, ancho = 2048) {
  const m = MOMENTOS[momento]
  const montes = [...ciudad.montes]
  while (montes.length < 3) montes.push(null)
  const v = ciudad.volcan
  const mat = new THREE.ShaderMaterial({
    fragmentShader: FRAG,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uCenit: { value: new THREE.Vector3(...m.cenit) },
      uHorizonte: { value: new THREE.Vector3(...m.horizonte) },
      uSolCol: { value: new THREE.Vector3(...m.solCol) },
      uSol: { value: new THREE.Vector3(...m.sol) },
      uNubes: { value: m.nubes },
      uEstrellas: { value: m.estrellas },
      uLuz: { value: momento === 'noche' ? 0.35 : momento === 'temporal' ? 0 : 1 },
      uMonte: { value: montes.map((q) => (q ? new THREE.Vector4(rad(q.azimut), rad(q.ancho), rad(q.alto), q.frec) : new THREE.Vector4())) },
      uMonteCol: { value: montes.map((q) => new THREE.Vector3(...(q?.color ?? [0, 0, 0]))) },
      uMonteExtra: { value: montes.map((q) => new THREE.Vector2(q?.nieve ?? 0, q?.casitas ?? 0)) },
      uVolcan: { value: v ? new THREE.Vector4(rad(v.azimut), rad(v.ancho), rad(v.alto), 1) : new THREE.Vector4() },
    },
  })
  const rt = new THREE.WebGLRenderTarget(ancho, ancho / 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
  rt.texture.mapping = THREE.EquirectangularReflectionMapping
  rt.texture.wrapS = THREE.RepeatWrapping
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  plano.frustumCulled = false
  const e = new THREE.Scene()
  e.add(plano)
  const camara = new THREE.Camera()
  const antes = renderer.getRenderTarget()
  renderer.setRenderTarget(rt)
  renderer.render(e, camara)
  renderer.setRenderTarget(antes)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromEquirectangular(rt.texture)
  pmrem.dispose()
  mat.dispose()
  plano.geometry.dispose()
  return { ...m, momento, fondo: rt.texture, entorno: env.texture, soltar: () => (rt.dispose(), env.dispose()) }
}
