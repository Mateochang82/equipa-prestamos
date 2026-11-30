/* Equipa · escena 3D «El campus del préstamo».
   Una isla flotante con un sendero que recorre seis lugares: la biblioteca (catálogo: una pared de
   casilleros, uno por cada equipo REAL de la base, coloreado por su estado), el kiosco (solicitud), el
   mostrador con candado (préstamo), la zona de estudio con el portátil en vivo y la torre del reloj
   (en uso), el buzón (devolución) y la torre de la base de datos (bitácora). Un estudiante lleva el
   portátil por el sendero y el portátil cambia de estado. Geometría procedimental, sin descargas.
   Interfaz pública: set, setStageFrame, setPointer, setHover, setLive, pick, resize, start, stop, dispose. */
const C = {
  rock: 0x1a2540, rockDark: 0x101828, stone: 0xc9d0dc, stone2: 0xaeb7c6, path: 0xdfe4ec, grass: 0x93b3a8, grassDark: 0x74978b,
  navy: 0x1c2a44, ink: 0x0d1424, wood: 0xcfd5df, woodDark: 0x9aa5b6, metal: 0xb4bdcb, metalDark: 0x6b768c, glass: 0xc8d6ff,
  teal: 0x2f54eb, tealLight: 0x8aa2ff, amber: 0xffb020, amberLight: 0xffe2b0, coral: 0xff5c5c, white: 0xe4e8ef, skin: 0xe6d5c3, ok: 0x3ddc97,
};
const TAU = Math.PI * 2;
export const NOMBRES = ['Catálogo', 'Solicitud', 'Préstamo', 'En uso', 'Devolución', 'Bitácora'];
const ESTADO_COLOR = { ok: C.ok, busy: C.amber, late: C.coral, mant: 0x8b96a8, baja: 0x3a465c };
const RP = 4.1;          // radio del sendero
const RS = 5.15;         // radio de las estaciones
const A0 = Math.PI / 2;  // la biblioteca queda al frente
const ang = (p) => A0 + p * (TAU / 6);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (cur, to, l, dt) => cur + (to - cur) * (1 - Math.exp(-l * dt));
const cyclic = (a, b) => { const d = Math.abs(a - b) % 6; return Math.min(d, 6 - d); };
const railParam = (u) => { const i = Math.floor(u); return i + sm(0.18, 0.82, u - i); };
const LOOP = 5.2;
const replay = (c) => { const l = (c / LOOP) % 1; return l < 0.34 ? 1 : l < 0.42 ? lerp(1, 0.25, sm(0.34, 0.42, l)) : lerp(0.25, 1, sm(0.42, 0.96, l)); };
const FONT = '"Instrument Sans", "Segoe UI", system-ui, sans-serif';

export function createCampus(THREE, canvas, options = {}) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const still = Boolean(options.still);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  function mesh(g, m, x = 0, y = 0, z = 0, sh = true) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = sh; return o; }
  const box = (w, h, d, m, x, y, z, sh) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, sh);
  const cyl = (r1, r2, h, s, m, x, y, z, sh) => mesh(new THREE.CylinderGeometry(r1, r2, h, s), m, x, y, z, sh);
  const sph = (r, m, x, y, z, sh, ws = 18, hs = 12) => mesh(new THREE.SphereGeometry(r, ws, hs), m, x, y, z, sh);
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...o });
  const glow = (color, k = 0.9) => std(color, { emissive: color, emissiveIntensity: k, roughness: 0.4 });
  const M = {
    rock: std(C.rock, { roughness: 0.95, flatShading: true }), rockDark: std(C.rockDark, { roughness: 1, flatShading: true }),
    stone: std(C.stone, { roughness: 0.85 }), stone2: std(C.stone2, { roughness: 0.9 }), path: std(C.path, { roughness: 0.95 }),
    grass: std(C.grass, { roughness: 0.9, flatShading: true }), grassDark: std(C.grassDark, { roughness: 0.9, flatShading: true }),
    navy: std(C.navy, { roughness: 0.6 }), ink: std(C.ink, { roughness: 0.6 }), wood: std(C.wood, { roughness: 0.8 }), woodDark: std(C.woodDark, { roughness: 0.85 }),
    metal: std(C.metal, { roughness: 0.35, metalness: 0.7 }), metalDark: std(C.metalDark, { roughness: 0.4, metalness: 0.6 }),
    white: std(C.white, { roughness: 0.8 }), skin: std(C.skin, { roughness: 0.8 }), amber: std(C.amber, { roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: C.glass, roughness: 0.1, transmission: 0.0, transparent: true, opacity: 0.35, metalness: 0.1 }),
  };
  Object.values(M).forEach((m) => disposables.push(m));

  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tex = keep(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const paint = () => { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); draw(g, w, h); tex.needsUpdate = true; };
    paint();
    return { texture: tex, paint };
  }
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const glowMap = canvasTexture(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }).texture;

  // Datos en vivo (los pasa la página con setLive)
  let datos = { disponibles: null, activos: null, vencidos: null, total: null, estados: [] };
  const pantalla = canvasTexture(512, 320, (g, w) => {
    g.fillStyle = '#0a101c'; g.fillRect(0, 0, w, 320);
    g.fillStyle = '#2f54eb'; rr(g, 26, 24, 26, 26, 7); g.fill();
    g.fillStyle = '#f7f6f1'; g.font = `600 30px ${FONT}`; g.textBaseline = 'middle'; g.fillText('Equipa · en vivo', 64, 38);
    [['Disponibles', datos.disponibles, '#3ddc97'], ['Prestados', datos.activos, '#ffc04d'], ['Con atraso', datos.vencidos, '#ff6b6b']].forEach(([t, v, col], i) => {
      const x = 26 + i * 160;
      g.fillStyle = 'rgba(255,255,255,.06)'; rr(g, x, 76, 146, 122, 14); g.fill();
      g.fillStyle = col; g.font = `600 70px ${FONT}`; g.fillText(v === null ? '—' : String(v), x + 16, 126);
      g.fillStyle = '#b9c4d2'; g.font = `500 22px ${FONT}`; g.fillText(t, x + 16, 176);
    });
    if (datos.total) {
      const d = (datos.disponibles || 0) / datos.total;
      g.fillStyle = 'rgba(255,255,255,.08)'; rr(g, 26, 228, 460, 20, 10); g.fill();
      g.fillStyle = '#3ddc97'; rr(g, 26, 228, Math.max(20, 460 * d), 20, 10); g.fill();
      g.fillStyle = '#b9c4d2'; g.font = `500 22px ${FONT}`; g.fillText(`${Math.round(d * 100)} % del inventario disponible`, 26, 282);
    }
  });
  function cartel(n, nombre) {
    return canvasTexture(512, 128, (g, w, h) => {
      g.fillStyle = 'rgba(10,16,28,.84)'; rr(g, 6, 18, w - 12, h - 36, 20); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2; rr(g, 6, 18, w - 12, h - 36, 20); g.stroke();
      g.fillStyle = '#8aa2ff'; g.font = `600 40px ${FONT}`; g.textBaseline = 'middle'; g.fillText(String(n).padStart(2, '0'), 44, h / 2 + 2);
      g.fillStyle = '#f2f4f8'; g.font = `600 48px ${FONT}`; g.fillText(nombre, 112, h / 2 + 2);
    });
  }

  /* ------------------------------------------------------------------ isla y entorno */
  const isla = new THREE.Group();
  // Plaza superior y borde de césped
  isla.add(cyl(6.75, 6.6, 0.22, 72, M.stone2, 0, -0.11, 0));
  isla.add(cyl(6.1, 6.1, 0.08, 72, M.stone, 0, 0.04, 0));
  // Sendero (anillo de adoquines)
  const sendero = mesh(new THREE.RingGeometry(RP - 0.42, RP + 0.42, 96), M.path, 0, 0.085, 0, false); sendero.rotation.x = -Math.PI / 2; sendero.receiveShadow = true; isla.add(sendero);
  const guia = glow(C.tealLight, 1.4); disposables.push(guia);
  { const g = mesh(new THREE.TorusGeometry(RP, 0.018, 6, 160), guia, 0, 0.1, 0, false); g.rotation.x = Math.PI / 2; isla.add(g); }
  for (let i = 0; i < 0; i++) { const a = (i / 48) * TAU; const m = box(0.05, 0.012, 0.6, M.stone2, Math.cos(a) * RP, 0.092, Math.sin(a) * RP, false); m.rotation.y = -a; isla.add(m); }
  // Roca inferior: perfil de revolución de pocas caras con relieve
  const perfil = [[6.62, -0.2], [6.3, -0.9], [5.4, -1.6], [4.6, -2.3], [3.4, -3.2], [2.1, -4.0], [1.0, -4.6], [0.2, -4.9], [0, -4.95]].map(([r, y]) => new THREE.Vector2(r, y));
  const rocaG = new THREE.LatheGeometry(perfil, 11);
  const pos = rocaG.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < -0.3) { const k = 0.18 * Math.sin(i * 12.9898) * Math.min(1, -y / 2); pos.setX(i, pos.getX(i) * (1 + k)); pos.setZ(i, pos.getZ(i) * (1 + k * 0.8)); } }
  rocaG.computeVertexNormals();
  isla.add(mesh(rocaG, M.rock, 0, 0, 0, false));
  [[3.6, -2.6, 2.8, 0.7], [-4.2, -2.0, -1.8, 0.55], [1.2, -3.8, -3.9, 0.45]].forEach(([x, y, z, s]) => { const p = mesh(new THREE.DodecahedronGeometry(s, 0), M.rockDark, x, y, z, false); p.userData.flota = [x, y, z, Math.random() * 6]; isla.add(p); });
  // Árbol central y fuente
  const arbol = (x, z, s = 1) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.add(cyl(0.09 * s, 0.13 * s, 1.1 * s, 8, M.woodDark, 0, 0.55 * s, 0)); g.add(mesh(new THREE.IcosahedronGeometry(0.62 * s, 0), M.grass, 0, 1.35 * s, 0)); g.add(mesh(new THREE.IcosahedronGeometry(0.42 * s, 0), M.grassDark, 0.28 * s, 1.75 * s, 0.1 * s)); return g; };
  isla.add(arbol(0, 0, 1.9));
  isla.add(cyl(1.25, 1.3, 0.22, 40, M.stone2, 0, 0.16, 0));
  const agua = mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.05, 40), new THREE.MeshStandardMaterial({ color: 0x6f8cff, roughness: 0.12, metalness: 0.3, emissive: C.teal, emissiveIntensity: 0.12 }), 0, 0.26, 0, false); isla.add(agua); disposables.push(agua.material);
  [[-1.8, 2.2], [2.3, 1.9], [-2.4, -1.6], [2.0, -2.3]].forEach(([x, z], i) => isla.add(arbol(x, z, 0.75 + (i % 2) * 0.2)));
  // Faroles a lo largo del sendero
  const faroles = [];
  for (let i = 0; i < 6; i++) {
    const a = ang(i + 0.5), x = Math.cos(a) * (RP - 0.62), z = Math.sin(a) * (RP - 0.62);
    isla.add(cyl(0.035, 0.045, 1.2, 8, M.metalDark, x, 0.6, z));
    const lm = glow(C.amberLight, 0.8); disposables.push(lm);
    isla.add(sph(0.11, lm, x, 1.24, z, false, 12, 8));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: C.amberLight, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    disposables.push(halo.material); halo.scale.setScalar(0.9); halo.position.set(x, 1.24, z); isla.add(halo);
    faroles.push(lm);
  }

  /* ------------------------------------------------------------------ estaciones */
  function buildBiblioteca() {
    const g = new THREE.Group();
    g.add(box(3.0, 0.16, 1.7, M.stone2, 0, 0.08, -0.2));
    g.add(box(2.8, 2.0, 1.4, M.white, 0, 1.12, -0.25));
    g.add(box(3.05, 0.14, 1.65, M.navy, 0, 2.18, -0.25));
    g.add(box(2.2, 0.32, 1.2, M.navy, 0, 2.42, -0.3));
    // pared de casilleros: hasta 20 equipos reales (5 × 4)
    const casilleros = [];
    for (let f = 0; f < 4; f++) for (let c = 0; c < 5; c++) {
      const mat = std(0x3a4659, { emissive: 0x000000, emissiveIntensity: 0.4, roughness: 0.45, metalness: 0.15 }); disposables.push(mat);
      const b = box(0.42, 0.36, 0.08, mat, -0.96 + c * 0.48, 0.48 + f * 0.42, 0.5, false);
      b.add(box(0.06, 0.03, 0.02, M.metal, 0.13, 0, 0.05, false));
      g.add(b); casilleros.push(b);
    }
    const signMat = glow(C.tealLight, 0.5); disposables.push(signMat);
    g.add(box(1.2, 0.18, 0.04, signMat, 0, 2.1, 0.48, false));
    return { group: g, casilleros, update(w, t) {
      signMat.emissiveIntensity = 0.4 + 1.1 * w;
      casilleros.forEach((b, i) => { const k = b.userData.estado === 'late' ? 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4 + i)) : 0.25 + 0.5 * w; b.material.emissiveIntensity = k; b.position.z = 0.5 + (b.userData.siguiente ? 0.12 * sm(0.4, 0.9, w) : 0); });
    } };
  }
  function buildKiosco() {
    const g = new THREE.Group();
    g.add(cyl(0.5, 0.55, 0.12, 24, M.stone2, 0, 0.06, -0.1));
    g.add(box(0.16, 1.4, 0.16, M.metalDark, 0, 0.8, -0.2));
    const pantallaG = new THREE.Group(); pantallaG.position.set(0, 1.55, -0.05); pantallaG.rotation.x = -0.3; g.add(pantallaG);
    pantallaG.add(box(1.05, 1.35, 0.08, M.navy, 0, 0, 0));
    pantallaG.add(box(0.9, 1.18, 0.02, M.white, 0, 0, 0.05, false));
    const lineas = [[0.38, 0.6], [0.22, 0.5], [0.02, 0.68], [-0.14, 0.52], [-0.3, 0.4]].map(([y, w], i) => { const gg = new THREE.BoxGeometry(w, 0.05, 0.01); gg.translate(w / 2, 0, 0); const m = mesh(gg, M.ink, -0.36, y, 0.065, false); pantallaG.add(m); return m; });
    pantallaG.add(box(0.2, 0.24, 0.01, M.wood, 0.25, 0.34, 0.065, false));
    const okMat = glow(C.ok, 0.2); disposables.push(okMat);
    const ok = box(0.22, 0.22, 0.02, okMat, 0.24, -0.38, 0.07, false); pantallaG.add(ok);
    return { group: g, update(w, t) {
      lineas.forEach((l, i) => { l.scale.x = 0.25 + 0.75 * sm(i * 0.12, i * 0.12 + 0.4, w); });
      const d = sm(0.7, 0.95, w); ok.scale.setScalar(0.5 + 0.5 * d + 0.04 * d * Math.sin(t * 3)); okMat.emissiveIntensity = 0.2 + 1.6 * d;
    } };
  }
  function buildMostrador() {
    const g = new THREE.Group();
    g.add(box(2.2, 0.85, 0.75, M.wood, 0, 0.43, -0.35));
    g.add(box(2.3, 0.07, 0.85, M.white, 0, 0.88, -0.35));
    for (const x of [-1.05, 1.05]) g.add(box(0.09, 1.6, 0.09, M.metalDark, x, 1.7, -0.6));
    // toldo a rayas ámbar/blanco
    for (let i = 0; i < 6; i++) { const t = box(0.38, 0.06, 1.0, i % 2 ? M.white : M.navy, -0.95 + i * 0.38, 2.5, -0.35); t.rotation.x = -0.25; g.add(t); }
    // candado grande: el arco baja cuando el préstamo queda registrado (FOR UPDATE)
    const lock = new THREE.Group(); lock.position.set(0.55, 0.92, -0.25); g.add(lock);
    const cuerpo = std(C.amber, { metalness: 0.6, roughness: 0.3 }); disposables.push(cuerpo);
    lock.add(box(0.42, 0.36, 0.16, cuerpo, 0, 0.2, 0));
    const arco = mesh(new THREE.TorusGeometry(0.14, 0.035, 10, 24, Math.PI), M.metal, 0, 0.4, 0, false); lock.add(arco);
    const ojo = glow(C.amberLight, 0.3); disposables.push(ojo);
    lock.add(box(0.06, 0.1, 0.02, ojo, 0, 0.18, 0.09, false));
    const tarjeta = box(0.36, 0.02, 0.24, M.white, -0.5, 0.93, -0.25, false); g.add(tarjeta);
    return { group: g, update(w) {
      arco.position.y = 0.4 + 0.14 * (1 - sm(0.6, 0.8, w));
      ojo.emissiveIntensity = 0.3 + 1.8 * sm(0.72, 0.9, w);
      tarjeta.position.x = -0.5 + 0.4 * sm(0.2, 0.6, w);
    } };
  }
  function buildEstudio() {
    const g = new THREE.Group();
    g.add(arbol(-1.05, -0.6, 1.0));
    g.add(box(1.4, 0.07, 0.75, M.wood, 0.25, 0.72, -0.3));
    for (const x of [-0.35, 0.85]) for (const z of [-0.6, 0.0]) g.add(box(0.06, 0.7, 0.06, M.woodDark, x, 0.36, z));
    g.add(box(1.4, 0.06, 0.3, M.woodDark, 0.25, 0.42, 0.35));
    const lap = new THREE.Group(); lap.position.set(0.25, 0.76, -0.3); g.add(lap);
    lap.add(box(0.8, 0.03, 0.52, M.metal, 0, 0.015, 0));
    const tapa = new THREE.Group(); tapa.position.set(0, 0.03, -0.25); tapa.rotation.x = -0.25; lap.add(tapa);
    tapa.add(box(0.8, 0.52, 0.025, M.metal, 0, 0.26, 0));
    const scr = new THREE.MeshBasicMaterial({ map: pantalla.texture, toneMapped: false }); disposables.push(scr);
    tapa.add(mesh(new THREE.PlaneGeometry(0.74, 0.46), scr, 0, 0.27, 0.014, false));
    // torre del reloj: el plazo corre
    const torre = new THREE.Group(); torre.position.set(1.4, 0, -0.75); g.add(torre);
    torre.add(box(0.36, 2.3, 0.36, M.white, 0, 1.15, 0));
    torre.add(mesh(new THREE.ConeGeometry(0.34, 0.5, 4), M.navy, 0, 2.55, 0)); torre.children[1].rotation.y = Math.PI / 4;
    const cara = cyl(0.2, 0.2, 0.04, 28, M.white, 0, 1.95, 0.2, false); cara.rotation.x = Math.PI / 2; torre.add(cara);
    const aro = glow(C.amber, 0.5); disposables.push(aro);
    const ring = mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 32), aro, 0, 1.95, 0.22, false); torre.add(ring);
    const piv = new THREE.Group(); piv.position.set(0, 1.95, 0.235); torre.add(piv);
    piv.add(box(0.025, 0.15, 0.01, M.ink, 0, 0.06, 0, false));
    const ambar = new THREE.Color(C.amber), coral = new THREE.Color(C.coral);
    return { group: g, update(w, t) {
      piv.rotation.z = -t * (0.5 + 1.2 * w);
      const late = sm(0.55, 0.85, w);
      aro.color.copy(ambar).lerp(coral, late); aro.emissive.copy(aro.color); aro.emissiveIntensity = 0.5 + 1.2 * w + 0.5 * late * (0.5 + 0.5 * Math.sin(t * 5));
    } };
  }
  function buildBuzon() {
    const g = new THREE.Group();
    g.add(box(1.1, 1.05, 0.8, M.navy, 0, 0.55, -0.35));
    const techo = cyl(0.4, 0.4, 1.1, 20, M.navy, 0, 1.07, -0.35); techo.rotation.z = Math.PI / 2; techo.scale.set(1, 1, 1); g.add(techo);
    const ranura = glow(C.tealLight, 0.4); disposables.push(ranura);
    g.add(box(0.7, 0.07, 0.03, ranura, 0, 0.88, 0.06, false));
    g.add(box(0.5, 0.18, 0.02, M.white, 0, 0.55, 0.06, false));
    const item = box(0.5, 0.05, 0.36, M.metal, 0, 0.95, 0.5); g.add(item);
    const chev = new THREE.MeshBasicMaterial({ color: C.tealLight, transparent: true, opacity: 0.2 }); disposables.push(chev);
    const flechas = [1.45, 1.1, 0.75].map((z) => { const gg = new THREE.Group(); gg.position.set(0, 0.1, z); gg.rotation.y = Math.PI; for (const s of [-1, 1]) { const b = box(0.32, 0.012, 0.07, chev, s * 0.1, 0, 0, false); b.rotation.y = s * 0.78; gg.add(b); } g.add(gg); return gg; });
    return { group: g, update(w, t) {
      ranura.emissiveIntensity = 0.4 + 1.4 * w;
      item.position.z = lerp(0.6, 0.0, sm(0.25, 0.85, w)); item.visible = w < 0.96;
      chev.opacity = 0.15 + 0.6 * w * (0.5 + 0.5 * Math.sin(t * 3.4));
      flechas.forEach((f, i) => { f.position.y = 0.1 + 0.02 * Math.sin(t * 3 - i); });
    } };
  }
  function buildServidor() {
    const g = new THREE.Group();
    g.add(cyl(0.95, 1.0, 0.14, 32, M.stone2, 0, 0.07, -0.25));
    const anillos = [];
    [0.45, 0.95, 1.45].forEach((y) => {
      g.add(cyl(0.68, 0.68, 0.42, 36, M.metal, 0, y, -0.25));
      const m = glow(C.tealLight, 0.5); disposables.push(m);
      const r = mesh(new THREE.TorusGeometry(0.69, 0.025, 8, 48), m, 0, y + 0.12, -0.25, false); r.rotation.x = Math.PI / 2; g.add(r); anillos.push(m);
    });
    g.add(cyl(0.7, 0.7, 0.06, 36, M.navy, 0, 1.7, -0.25));
    const tarjetas = [];
    for (let i = 0; i < 4; i++) { const c = box(0.5, 0.025, 0.36, M.white, 0.95, 0.2 + i * 0.035, 0.35); c.add(box(0.3, 0.006, 0.04, M.ink, -0.06, 0.016, -0.06, false)); g.add(c); tarjetas.push(c); }
    return { group: g, update(w, t) {
      anillos.forEach((m, i) => { m.emissiveIntensity = 0.4 + 1.3 * w * (0.5 + 0.5 * Math.sin(t * 3 - i * 0.9)); });
      tarjetas.forEach((c, i) => { const k = i < 2 ? 1 : sm((i - 2) * 0.3, (i - 2) * 0.3 + 0.4, w); c.position.y = 0.2 + i * 0.035 + (1 - k) * 0.8; c.scale.setScalar(0.001 + k); });
    } };
  }
  const BUILDERS = [buildBiblioteca, buildKiosco, buildMostrador, buildEstudio, buildBuzon, buildServidor];

  const estaciones = BUILDERS.map((build, i) => {
    const a = ang(i);
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * RS, 0, Math.sin(a) * RS);
    holder.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));       // +z local apunta hacia afuera
    isla.add(holder);
    const b = build(); b.group.scale.setScalar(0.82); holder.add(b.group);
    const pool = new THREE.MeshBasicMaterial({ map: glowMap, color: i === 2 || i === 3 ? C.amberLight : C.tealLight, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); disposables.push(pool);
    const p = mesh(new THREE.PlaneGeometry(3.6, 3.6), pool, 0, 0.1, 0, false); p.rotation.x = -Math.PI / 2; holder.add(p);
    const tx = cartel(i + 1, NOMBRES[i]);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx.texture, transparent: true, depthWrite: false })); disposables.push(sp.material);
    const alto = [2.75, 2.05, 2.55, 2.55, 1.75, 1.95][i];
    sp.scale.set(1.9, 0.48, 1); sp.position.set(holder.position.x * 1.06, alto, holder.position.z * 1.06); sp.renderOrder = 6; sp.userData.alto = alto; isla.add(sp);
    const hit = mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.8, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 1.4, 0, false);
    hit.userData.station = i; holder.add(hit); disposables.push(hit.material);
    return { ...b, holder, pool, sp, tx, hit, w: 0, clock: 0 };
  });

  // Estudiante con el portátil
  const estudiante = new THREE.Group();
  const chaqueta = std(C.navy, { roughness: 0.7 }); disposables.push(chaqueta);
  estudiante.add(cyl(0.17, 0.2, 0.62, 14, chaqueta, 0, 0.5, 0));
  estudiante.add(sph(0.16, M.skin, 0, 0.95, 0, true, 16, 12));
  estudiante.add(cyl(0.06, 0.06, 0.3, 8, M.ink, -0.08, 0.15, 0)); estudiante.add(cyl(0.06, 0.06, 0.3, 8, M.ink, 0.08, 0.15, 0));
  const mochila = std(C.teal, { roughness: 0.6 }); disposables.push(mochila);
  estudiante.add(box(0.26, 0.32, 0.12, mochila, 0, 0.55, -0.2));
  const lapMat = std(C.metal, { roughness: 0.3, metalness: 0.7 }); disposables.push(lapMat);
  const bordeMat = glow(C.ok, 0.9); disposables.push(bordeMat);
  const portatil = new THREE.Group(); portatil.position.set(0, 0.55, 0.24); portatil.rotation.x = -1.2; estudiante.add(portatil);
  portatil.add(box(0.42, 0.04, 0.3, lapMat, 0, 0, 0)); portatil.add(box(0.44, 0.012, 0.32, bordeMat, 0, -0.024, 0, false));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: C.ok, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })); disposables.push(halo.material);
  halo.scale.setScalar(1.6); halo.position.set(0, 0.6, 0); estudiante.add(halo);
  isla.add(estudiante);
  const cTeal = new THREE.Color(C.ok), cAmber = new THREE.Color(C.amber), cCoral = new THREE.Color(C.coral);
  function actualizarEstudiante(u, t) {
    const lent = sm(1.9, 2.1, u) * (1 - sm(4.0, 4.2, u));
    const late = sm(3.3, 3.6, u) * (1 - sm(4.0, 4.2, u));
    bordeMat.color.copy(cTeal).lerp(cAmber, lent).lerp(cCoral, late); bordeMat.emissive.copy(bordeMat.color);
    bordeMat.emissiveIntensity = 0.9 + 0.7 * late * (0.5 + 0.5 * Math.sin(t * 6));
    halo.material.color.copy(bordeMat.color);
    portatil.visible = u < 5.0 || u > 5.9;   // en la bitácora se convierte en registro
  }

  // Luciérnagas
  const NP = coarse ? 40 : 80;
  const ptsGeo = new THREE.BufferGeometry();
  const arr = new Float32Array(NP * 3); const fase = new Float32Array(NP);
  for (let i = 0; i < NP; i++) { const a = Math.random() * TAU, r = 2 + Math.random() * 7; arr[i * 3] = Math.cos(a) * r; arr[i * 3 + 1] = 0.5 + Math.random() * 4.5; arr[i * 3 + 2] = Math.sin(a) * r; fase[i] = Math.random() * TAU; }
  ptsGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const ptsMat = new THREE.PointsMaterial({ map: glowMap, color: 0xbfd0ff, size: 0.11, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  const luciernagas = new THREE.Points(ptsGeo, ptsMat); isla.add(luciernagas); disposables.push(ptsGeo, ptsMat);
  const base = arr.slice();

  /* ------------------------------------------------------------------ render, luz y cámara */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  const scene = new THREE.Scene();
  const env = new THREE.Scene();
  const lit = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
  env.add(new THREE.Mesh(new THREE.BoxGeometry(40, 30, 40), new THREE.MeshBasicMaterial({ color: 0x0a101c, side: THREE.BackSide })));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), lit(0xf3efe6, 4.5)); top.position.y = 14; top.rotation.x = Math.PI / 2; env.add(top);
  const warm = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), lit(0xffe2c0, 2.6)); warm.position.set(18, 4, 6); warm.rotation.y = -Math.PI / 2; env.add(warm);
  const cool = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), lit(0x8aa2ff, 2.4)); cool.position.set(-18, 3, -6); cool.rotation.y = Math.PI / 2; env.add(cool);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(env, 0.04); pmrem.dispose();
  env.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  scene.environment = envTarget.texture; scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xdfe6f5, 0x1b2a41, 0.6));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.3);
  key.position.set(7, 12, 8); key.castShadow = true;
  key.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 2, far: 34 });
  key.shadow.camera.updateProjectionMatrix(); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key);
  const rim = new THREE.DirectionalLight(C.tealLight, 1.4); rim.position.set(-9, 4, -7); scene.add(rim);
  const foco = new THREE.PointLight(0xffffff, 0, 7, 1.6); isla.add(foco);
  scene.add(isla);

  const target = { overview: 1, progress: 0 };
  const now = { overview: 1, progress: 0, u: 0, auto: 0, px: 0, py: 0, t: 0, live: 0 };
  const frames = { hero: { x: 0.5, y: 0.5, span: 1 }, stage: { x: 0.5, y: 0.5, span: 0.6 } };
  const pointer = { x: 0, y: 0 };
  let hover = -1, width = 1, height = 1, aspect = 1, running = false, raf = 0, last = 0, disposed = false;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 120);
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), lA = new THREE.Vector3(), lB = new THREE.Vector3();

  function placeCamera() {
    const b = sm(0, 1, now.overview);
    const dHero = clamp(1.45 / (frames.hero.span * aspect), 1.0, 3.6);
    const dStage = clamp(0.76 / (frames.stage.span * aspect), 0.95, 3);
    const a = ang(now.progress);
    const ca = a + 0.32 + 0.08 * Math.sin(now.t * 0.4) * now.live;
    const reach = RS + 4.4 * dStage;
    vA.set(Math.cos(ca) * reach, 2.8 * dStage + isla.position.y, Math.sin(ca) * reach);
    lA.set(Math.cos(a) * (RS - 0.3), 1.0 + isla.position.y, Math.sin(a) * (RS - 0.3));
    const giro = 0.45 * Math.sin(now.t * 0.16) * now.live;
    vB.set(Math.sin(giro) * 13.5 * dHero, (8.2 + 0.4 * Math.sin(now.t * 0.3) * now.live) * dHero, Math.cos(giro) * 13.5 * dHero);
    lB.set(0, -0.3, 0);
    camera.position.lerpVectors(vA, vB, b);
    lA.lerp(lB, b);
    camera.position.x += now.px * lerp(0.35, 1.2, b);
    camera.position.y += now.py * lerp(0.2, 0.6, b);
    camera.fov = lerp(36, 32, b);
    camera.lookAt(lA);
    const fx = lerp(frames.stage.x, frames.hero.x, b), fy = lerp(frames.stage.y, frames.hero.y, b);
    camera.setViewOffset(width, height, (0.5 - fx) * width, (0.5 - fy) * height, width, height);
    camera.updateProjectionMatrix();
  }

  function step(dt, t) {
    const snap = dt === Infinity;
    now.t = t; now.live = snap ? 0 : 1;
    const d = (cur, to, l) => (snap ? to : damp(cur, to, l, dt));
    now.overview = d(now.overview, target.overview, 3.4);
    now.progress = d(now.progress, target.progress, 3.2);
    now.px = d(now.px, pointer.x, 2.4); now.py = d(now.py, pointer.y, 2.4);
    if (target.overview > 0.5 && !snap) { now.auto = (now.auto + dt * 0.26) % 6; now.u = now.auto; }
    else {
      const goal = snap && target.overview > 0.5 ? 0.5 : target.progress;
      let delta = goal - now.u; if (delta > 3) delta -= 6; else if (delta < -3) delta += 6;
      now.u = snap ? goal : (now.u + delta * (1 - Math.exp(-2.8 * dt)) + 6) % 6;
      now.auto = now.u;
    }
    isla.position.y = snap ? 0 : 0.12 * Math.sin(t * 0.55);
    isla.rotation.y = snap ? 0 : 0.03 * Math.sin(t * 0.21);
    const along = railParam(now.u);
    const ua = ang(along);
    const paso = snap ? 0 : Math.abs(Math.sin(t * 7)) * 0.06 * (Math.abs((now.u % 1) - 0.5) < 0.32 ? 1 : 0);
    estudiante.position.set(Math.cos(ua) * RP, 0.09 + paso, Math.sin(ua) * RP);
    estudiante.rotation.y = -ua;                     // camina tangente al sendero
    estudiante.scale.setScalar(1.25 + 0.35 * sm(0, 1, now.overview));
    actualizarEstudiante(along, t);
    let fuerte = 0;
    estaciones.forEach((st, i) => {
      const goal = 1 - sm(0.22, 0.72, cyclic(along, i));
      st.w = d(st.w, goal, 4.2);
      const lit = Math.max(st.w, hover === i ? 0.55 : 0);
      st.clock = !snap && st.w > 0.9 ? st.clock + dt : 0;
      st.update(st.clock > 0 ? replay(st.clock) : st.w, t);
      st.pool.opacity = 0.22 * lit;
      st.sp.scale.set(1.9 * (1 + 0.12 * lit), 0.48 * (1 + 0.12 * lit), 1);
      st.sp.position.y = st.sp.userData.alto + 0.12 * lit + (snap ? 0 : 0.04 * Math.sin(t * 1.4 + i));
      const ov = sm(0, 1, now.overview);
      st.sp.material.opacity = lerp(i === Math.round(now.progress) % 6 ? 0 : 0.45, 1, ov);
      if (st.w > fuerte) fuerte = st.w;
    });
    foco.intensity = 6 + 14 * fuerte;
    foco.position.set(Math.cos(ua) * (RP + 0.6), 2.2, Math.sin(ua) * (RP + 0.6));
    faroles.forEach((m, i) => { m.emissiveIntensity = 0.7 + (snap ? 0 : 0.15 * Math.sin(t * 2 + i)); });
    if (!snap) {
      const p = ptsGeo.attributes.position;
      for (let i = 0; i < NP; i++) { p.array[i * 3 + 1] = base[i * 3 + 1] + 0.25 * Math.sin(t * 0.8 + fase[i]); p.array[i * 3] = base[i * 3] + 0.15 * Math.cos(t * 0.5 + fase[i]); }
      p.needsUpdate = true;
      isla.children.forEach((o) => { if (o.userData.flota) { const [x, y, z, f] = o.userData.flota; o.position.y = y + 0.18 * Math.sin(t * 0.7 + f); } });
    }
    placeCamera();
  }

  let slow = 0, nFrames = 0, cuadros = 0, costo = 0;
  function govern(dt) {
    nFrames += 1; if (nFrames < 30) return;
    slow = dt > 0.034 ? slow + 1 : Math.max(0, slow - 1);
    if (slow < 45) return; slow = 0;
    if (pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.5); renderer.setPixelRatio(pixelRatio); renderer.setSize(width, height, false); }
    else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; key.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
  function draw() { const t0 = performance.now(); renderer.render(scene, camera); costo += performance.now() - t0; cuadros += 1; }
  function loop(time) { if (!running) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (time - last) / 1000 || 0.016); last = time; step(dt, time / 1000); draw(); govern(dt); }
  function requestRender() { if (disposed || running) return; step(Infinity, 0); draw(); }
  function start() { if (still || running || disposed) return; running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
  function stop() { running = false; cancelAnimationFrame(raf); }
  function resize() { const r = canvas.getBoundingClientRect(); width = Math.max(1, Math.round(r.width)); height = Math.max(1, Math.round(r.height)); aspect = width / height; renderer.setSize(width, height, false); camera.aspect = aspect; if (!running) requestRender(); }
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); const hits = estaciones.map((s) => s.hit);
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return -1;
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const f = ray.intersectObjects(hits, false)[0];
    return f ? f.object.userData.station : -1;
  }
  function pintarCasilleros() {
    const b = estaciones[0];
    const lista = datos.estados || [];
    const sig = lista.indexOf('ok');
    b.casilleros.forEach((cas, i) => {
      const e = lista[i];
      cas.visible = i < Math.max(lista.length, 1) || !lista.length;
      cas.userData.estado = e || 'vacio'; cas.userData.siguiente = i === sig;
      const col = e ? ESTADO_COLOR[e] : 0x2a3a52;
      cas.material.color.setHex(e ? col : 0x2a3a52); cas.material.emissive.setHex(e ? col : 0x000000);
    });
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); if (options.onLost) options.onLost(); });
  if (document.fonts && document.fonts.load) document.fonts.load(`600 40px "Instrument Sans"`).then(() => { estaciones.forEach((s) => s.tx.paint()); pantalla.paint(); requestRender(); }).catch(() => {});
  pintarCasilleros(); resize(); step(Infinity, 0); draw();

  return {
    set(next) { if (next.hero) Object.assign(frames.hero, next.hero); if (next.overview !== undefined) target.overview = next.overview; if (next.progress !== undefined) target.progress = next.progress; if (!running) requestRender(); },
    setStageFrame(f) { Object.assign(frames.stage, f); if (!running) requestRender(); },
    setPointer(x, y) { if (still) return; pointer.x = x; pointer.y = y; },
    setHover(i) { if (hover === i) return; hover = i; if (!running) requestRender(); },
    setLive(d) { datos = { ...datos, ...d }; pantalla.paint(); pintarCasilleros(); if (!running) requestRender(); },
    pick, resize, start, stop,
    get metricas() { return { cuadros, msPorCuadro: cuadros ? +(costo / cuadros).toFixed(2) : 0, llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, pixelRatio: renderer.getPixelRatio(), sombras: renderer.shadowMap.enabled }; },
    dispose() {
      disposed = true; stop();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
      disposables.forEach((x) => x.dispose && x.dispose());
      envTarget.dispose(); renderer.dispose();
    },
  };
}
