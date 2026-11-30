/* Equipa · maqueta 3D «El circuito del préstamo».
   Seis estaciones sobre un riel circular unidas por radios a un núcleo (la base de datos):
   Catálogo → Solicitud → Préstamo → En uso → Devolución → Bitácora. Un portátil recorre el circuito y
   cambia de estado: disponible (contorno menta) → prestado (ámbar) → con atraso (coral) → devuelto (menta)
   → registro en la bitácora. Geometría procedimental, sin modelos ni texturas descargadas.
   Adaptada de la maqueta de ACM Systems (SEMINARIO/FERIA_OPERACIONES/static/modulos/escena3d.js) al dominio
   de préstamos. La pantalla del portátil de «En uso» muestra las cifras reales que le pasa la página. */
const C = {
  night: 0x0f1719, plate: 0x14232a, plateTop: 0x192b32, pad: 0x223840, groove: 0x16242a, steel: 0x587177, steelLight: 0x93adb1,
  paper: 0xf1f5ef, ink: 0x1b2e2e, kraft: 0xbf9a68, kraftDark: 0x8c6c45, alu: 0xc9d3d6,
  mint: 0x9ee6ce, mintDeep: 0x45b592, amber: 0xffbe74, coral: 0xed9b86,
};
const TAU = Math.PI * 2;
const STEP = TAU / 6;
const A0 = Math.PI * 2 / 3;
const R = 4;
export const NOMBRES = ['Catálogo', 'Solicitud', 'Préstamo', 'En uso', 'Devolución', 'Bitácora'];
const ACCENT = [C.mint, C.mint, C.amber, C.amber, C.mint, C.mint];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const stationAngle = (p) => A0 - p * STEP;
const railParam = (u) => { const i = Math.floor(u); return i + sm(0.14, 0.86, u - i); };
const cyclic = (a, b) => { const d = Math.abs(a - b) % 6; return Math.min(d, 6 - d); };
const LOOP = 5.2;
const replay = (clock) => { const l = (clock / LOOP) % 1; return l < 0.34 ? 1 : l < 0.42 ? lerp(1, 0.25, sm(0.34, 0.42, l)) : lerp(0.25, 1, sm(0.42, 0.96, l)); };
const FONT = '"IBM Plex Sans Condensed", "Arial Narrow", Arial, sans-serif';

export function createCircuito(THREE, canvas, options = {}) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const still = Boolean(options.still);

  function mesh(geometry, material, x = 0, y = 0, z = 0, shadow = true) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = shadow;
    return m;
  }
  const box = (w, h, d, mat, x, y, z, sh) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, sh);
  const cyl = (r1, r2, h, seg, mat, x, y, z, sh) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, sh);
  function lineBar(width, mat, x, y, z) { const g = new THREE.BoxGeometry(width, 0.05, 0.012); g.translate(width / 2, 0, 0); return mesh(g, mat, x, y, z, false); }
  const edges = (w, h, d, mat) => new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), mat);
  function canvasTexture(width, height, draw) {
    const c = document.createElement('canvas'); c.width = width; c.height = height;
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    const paint = (...args) => { const ctx = c.getContext('2d'); ctx.clearRect(0, 0, width, height); draw(ctx, width, height, ...args); texture.needsUpdate = true; };
    paint();
    return { texture, paint };
  }
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...o });
  const glow = (color, k = 0.9) => std(color, { emissive: color, emissiveIntensity: k, roughness: 0.45 });
  const M = {
    plate: std(C.plate, { roughness: 0.8 }), plateTop: std(C.plateTop, { roughness: 0.74 }), pad: std(C.pad, { roughness: 0.55, metalness: 0.2 }), groove: std(C.groove, { roughness: 0.9 }),
    steel: std(C.steel, { roughness: 0.42, metalness: 0.55 }), steelLight: std(C.steelLight, { roughness: 0.38, metalness: 0.6 }),
    paper: std(C.paper, { roughness: 0.9 }), ink: std(C.ink, { roughness: 0.8 }), kraft: std(C.kraft, { roughness: 0.88 }), kraftDark: std(C.kraftDark, { roughness: 0.9 }),
    alu: std(C.alu, { roughness: 0.32, metalness: 0.75 }), mintMetal: std(C.mint, { roughness: 0.3, metalness: 0.5 }), gold: std(C.amber, { roughness: 0.28, metalness: 0.75 }),
  };

  const floorLabel = (order, name) => canvasTexture(640, 160, (ctx, w, h) => {
    ctx.textBaseline = 'middle';
    ctx.font = `600 54px ${FONT}`; ctx.fillStyle = 'rgba(158,230,206,.9)'; ctx.fillText(String(order).padStart(2, '0'), 18, h / 2 + 8);
    ctx.font = `600 88px ${FONT}`; ctx.fillStyle = 'rgba(240,248,243,1)'; ctx.fillText(name.toUpperCase(), 100, h / 2 + 4);
  });
  const glowMap = canvasTexture(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.35, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }).texture;

  // Pantalla en vivo del portátil de «En uso» (cifras que le pasa la página con setLive).
  let datos = { disponibles: null, activos: null, vencidos: null, total: null };
  const pantalla = canvasTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#0f1719'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9ee6ce'; ctx.fillRect(28, 26, 22, 22);
    ctx.fillStyle = '#eef5f1'; ctx.font = `600 30px ${FONT}`; ctx.textBaseline = 'middle'; ctx.fillText('Equipa · en vivo', 62, 38);
    const cifras = [['Disponibles', datos.disponibles, '#9ee6ce'], ['Prestados', datos.activos, '#ffbe74'], ['Con atraso', datos.vencidos, '#ed9b86']];
    cifras.forEach(([t, v, col], i) => {
      const x = 28 + i * 160;
      ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x, 74, 146, 122);
      ctx.fillStyle = col; ctx.font = `600 72px ${FONT}`; ctx.fillText(v === null ? '—' : String(v), x + 14, 124);
      ctx.fillStyle = '#b3c6be'; ctx.font = `500 24px ${FONT}`; ctx.fillText(t, x + 14, 176);
    });
    if (datos.total) {
      const disp = (datos.disponibles || 0) / datos.total;
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(28, 230, 456, 22);
      ctx.fillStyle = '#9ee6ce'; ctx.fillRect(28, 230, 456 * disp, 22);
      ctx.fillStyle = '#b3c6be'; ctx.font = `500 22px ${FONT}`; ctx.fillText(`${Math.round(disp * 100)} % del inventario disponible`, 28, 282);
    }
  });

  /* ------------------------------------------------------------------ estaciones */
  function buildCatalogo() {
    const group = new THREE.Group();
    const rack = new THREE.Group(); rack.position.set(0, 0.12, -0.72); group.add(rack);
    for (const x of [-0.98, 0.98]) for (const z of [-0.3, 0.3]) rack.add(box(0.07, 1.98, 0.07, M.steel, x, 0.99, z));
    const shelves = [0.16, 0.8, 1.44];
    shelves.forEach((y) => rack.add(box(2.03, 0.05, 0.68, M.steel, 0, y, 0)));
    const labelMat = glow(C.mint, 0.2);
    const nextMat = std(C.mint, { emissive: C.mint, emissiveIntensity: 0.15, roughness: 0.5 });
    const gapMat = new THREE.LineBasicMaterial({ color: C.amber, transparent: true, opacity: 0.3 });
    let next = null;
    shelves.forEach((y, row) => [-0.62, 0, 0.62].forEach((x, col) => {
      const i = row * 3 + col;
      if (i === 4 || i === 7) { const gap = edges(0.5, 0.36, 0.42, gapMat); gap.position.set(x, y + 0.205, 0); rack.add(gap); return; }  // prestados
      const tipo = i % 3;   // estuche de portátil, caja de cámara, caja de kit
      const dims = tipo === 0 ? [0.52, 0.34, 0.44] : tipo === 1 ? [0.42, 0.36, 0.36] : [0.5, 0.26, 0.42];
      const item = box(dims[0], dims[1], dims[2], i === 0 ? nextMat : (tipo === 1 ? M.ink : M.kraft), x, y + 0.025 + dims[1] / 2, 0);
      item.add(box(0.18, 0.08, 0.012, i === 0 ? M.ink : labelMat, -0.08, 0.04, dims[2] / 2 + 0.006, false));
      rack.add(item);
      if (i === 0) next = item;
    }));
    return { group, update(w, t) {
      labelMat.emissiveIntensity = 0.2 + 1.1 * w;
      gapMat.opacity = 0.3 + w * (0.45 + 0.25 * Math.sin(t * 4));
      nextMat.emissiveIntensity = 0.15 + w * (0.5 + 0.2 * Math.sin(t * 2.4));
      next.position.z = 0.18 * sm(0.5, 0.9, w);   // el equipo disponible se adelanta
    } };
  }

  function buildSolicitud() {
    const group = new THREE.Group();
    group.add(box(0.5, 0.1, 0.42, M.steel, 0, 0.17, -1.0));
    const board = new THREE.Group(); board.position.set(0, 0.16, -0.62); board.rotation.x = -0.4; group.add(board);
    board.add(box(1.24, 1.62, 0.07, M.steel, 0, 0.84, 0));
    board.add(box(1.04, 1.38, 0.03, M.paper, 0, 0.82, 0.045));
    board.add(box(0.46, 0.14, 0.1, M.mintMetal, 0, 1.6, 0.05));
    // Ficha: foto del estudiante y renglones (código, programa, equipo, plazo)
    board.add(box(0.26, 0.3, 0.02, M.kraft, -0.3, 1.26, 0.066, false));
    const lines = [[1.36, 0.5], [1.2, 0.44], [0.96, 0.74], [0.8, 0.6], [0.64, 0.4]].map(([y, w], i) => {
      const l = lineBar(w, M.ink, i < 2 ? -0.1 : -0.39, y, 0.066); board.add(l); return l;
    });
    const checkMat = glow(C.mint, 0.2);
    const check = box(0.22, 0.22, 0.03, checkMat, 0.28, 0.4, 0.07, false); board.add(check);
    return { group, update(w, t) {
      lines.forEach((l, i) => { l.scale.x = 0.3 + 0.7 * sm(i * 0.12, i * 0.12 + 0.4, w); });
      const done = sm(0.7, 0.95, w);
      check.scale.setScalar(0.55 + 0.45 * done + 0.04 * done * Math.sin(t * 3));
      checkMat.emissiveIntensity = 0.15 + 1.5 * done;
    } };
  }

  function buildPrestamo() {
    const group = new THREE.Group();
    // Mostrador con lector: el equipo se registra y queda bloqueado (FOR UPDATE).
    group.add(box(2.3, 0.62, 0.7, M.plateTop, 0, 0.43, -0.82));
    group.add(box(2.38, 0.06, 0.78, M.steel, 0, 0.77, -0.82));
    for (const x of [-0.95, 0.95]) group.add(box(0.1, 1.2, 0.1, M.steel, x, 1.36, -0.82));
    group.add(box(2.0, 0.12, 0.16, M.steel, 0, 1.96, -0.82));
    const headMat = glow(C.amber, 0.4);
    group.add(box(1.7, 0.035, 0.07, headMat, 0, 1.88, -0.82, false));
    const laserMat = new THREE.MeshBasicMaterial({ color: C.amber, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const laser = mesh(new THREE.PlaneGeometry(1.6, 1.06), laserMat, 0, 1.33, -0.82, false); group.add(laser);
    // Candado: el arco baja y se ilumina cuando el préstamo queda registrado.
    const lock = new THREE.Group(); lock.position.set(0.72, 0.8, -0.5); group.add(lock);
    lock.add(box(0.36, 0.3, 0.14, M.gold, 0, 0.15, 0));
    const shackleMat = M.steelLight;
    const shackle = mesh(new THREE.TorusGeometry(0.12, 0.028, 8, 24, Math.PI), shackleMat, 0, 0.32, 0, false);
    lock.add(shackle);
    const keyMat = glow(C.amber, 0.3);
    lock.add(box(0.06, 0.1, 0.02, keyMat, 0, 0.14, 0.075, false));
    return { group, update(w, t) {
      headMat.emissiveIntensity = 0.4 + 1.4 * w;
      laserMat.opacity = 0.3 * w * (1 - sm(0.7, 0.85, w));
      laser.position.y = 1.33 + 0.4 * Math.sin(t * 2.6);
      shackle.position.y = 0.32 + 0.12 * (1 - sm(0.62, 0.8, w));
      keyMat.emissiveIntensity = 0.3 + 1.6 * sm(0.75, 0.9, w);
    } };
  }

  function buildEnUso() {
    const group = new THREE.Group();
    // Escritorio con el portátil abierto (pantalla en vivo) y un reloj: el plazo corre.
    group.add(box(2.0, 0.08, 1.0, M.kraftDark, 0, 0.62, -0.78));
    for (const x of [-0.9, 0.9]) for (const z of [-1.2, -0.36]) group.add(box(0.07, 0.58, 0.07, M.steel, x, 0.3, z));
    const lap = new THREE.Group(); lap.position.set(-0.2, 0.66, -0.78); group.add(lap);
    lap.add(box(1.0, 0.04, 0.66, M.alu, 0, 0.02, 0));
    const lid = new THREE.Group(); lid.position.set(0, 0.04, -0.32); lid.rotation.x = -0.22; lap.add(lid);
    lid.add(box(1.0, 0.64, 0.03, M.alu, 0, 0.32, 0));
    const screenMat = new THREE.MeshBasicMaterial({ map: pantalla.texture, toneMapped: false });
    lid.add(mesh(new THREE.PlaneGeometry(0.92, 0.575), screenMat, 0, 0.33, 0.017, false));
    const clock = new THREE.Group(); clock.position.set(0.68, 0.98, -1.0); group.add(clock);
    clock.add(cyl(0.26, 0.26, 0.08, 32, M.paper, 0, 0, 0)); clock.children[0].rotation.x = Math.PI / 2;
    const rimMat = glow(C.amber, 0.4);
    const rim = mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 40), rimMat, 0, 0, 0, false); clock.add(rim);
    const hand = box(0.03, 0.2, 0.02, M.ink, 0, 0.09, 0.05, false); hand.geometry.translate(0, 0.01, 0);
    const pivot = new THREE.Group(); pivot.position.z = 0.05; pivot.add(hand); hand.position.set(0, 0.09, 0); clock.add(pivot);
    clock.add(box(0.06, 0.36, 0.06, M.steel, 0, -0.38, 0));
    const amber = new THREE.Color(C.amber), coral = new THREE.Color(C.coral);
    return { group, update(w, t) {
      pivot.rotation.z = -t * 1.4 * (0.3 + w);
      const late = sm(0.55, 0.85, w);
      rimMat.color.copy(amber).lerp(coral, late); rimMat.emissive.copy(rimMat.color);
      rimMat.emissiveIntensity = 0.4 + 1.2 * w + 0.4 * late * (0.5 + 0.5 * Math.sin(t * 5));
    } };
  }

  function buildDevolucion() {
    const group = new THREE.Group();
    // Buzón de devolución: el equipo entra; las flechas apuntan hacia el estante.
    group.add(box(1.5, 1.1, 0.8, M.plateTop, 0.1, 0.67, -0.9));
    group.add(box(1.58, 0.06, 0.88, M.steel, 0.1, 1.25, -0.9));
    const slotMat = glow(C.mint, 0.3);
    group.add(box(0.9, 0.08, 0.04, slotMat, 0.1, 0.95, -0.48, false));
    group.add(box(1.1, 0.06, 0.5, M.steel, 0.1, 0.5, -0.32));
    const chevMat = new THREE.MeshBasicMaterial({ color: C.mint, transparent: true, opacity: 0.2 });
    const chevrons = [1.3, 1.0, 0.7].map((z) => {
      const g = new THREE.Group(); g.position.set(0.1, 0.125, z); g.rotation.y = Math.PI;
      for (const s of [-1, 1]) { const b = box(0.34, 0.012, 0.07, chevMat.clone(), s * 0.11, 0, 0, false); b.rotation.y = s * 0.78; g.add(b); }
      group.add(g); return g;
    });
    const caseMat = std(C.mint, { emissive: C.mint, emissiveIntensity: 0.2, roughness: 0.5 });
    const item = box(0.6, 0.06, 0.42, caseMat, 0.1, 0.56, -0.2);
    group.add(item);
    return { group, update(w, t) {
      slotMat.emissiveIntensity = 0.3 + 1.4 * w;
      item.position.z = lerp(0.2, -0.6, sm(0.25, 0.85, w));
      item.position.y = 0.56 + 0.4 * sm(0.5, 0.85, w);
      item.visible = w < 0.97;
      chevrons.forEach((g, i) => { const o = 0.14 + w * 0.7 * (0.5 + 0.5 * Math.sin(t * 3.4 - i * 1.1)); g.children.forEach((c) => { c.material.opacity = o; }); });
    } };
  }

  function buildBitacora() {
    const group = new THREE.Group();
    // Archivo de registros y sello: cada préstamo deja APERTURA y DEVOLUCION, una sola vez.
    group.add(box(1.2, 0.8, 0.7, M.steel, -0.55, 0.52, -0.9));
    [0.36, 0.62, 0.88].forEach((y) => group.add(box(1.0, 0.18, 0.04, M.plateTop, -0.55, y, -0.54, false)));
    const cards = [];
    for (let i = 0; i < 5; i++) { const c = box(0.62, 0.025, 0.44, M.paper, 0.6, 0.18 + i * 0.03, -0.75); c.add(box(0.36, 0.006, 0.04, M.ink, -0.08, 0.016, -0.08, false)); group.add(c); cards.push(c); }
    const markMat = new THREE.MeshBasicMaterial({ color: C.mintDeep, transparent: true, opacity: 0 });
    const mark = mesh(new THREE.RingGeometry(0.08, 0.14, 32), markMat, 0.6, 0.345, -0.72, false); mark.rotation.x = -Math.PI / 2; group.add(mark);
    const stamp = new THREE.Group(); group.add(stamp);
    stamp.add(cyl(0.16, 0.19, 0.1, 28, M.gold, 0, 0.05, 0));
    stamp.add(cyl(0.055, 0.055, 0.28, 16, M.steelLight, 0, 0.24, 0));
    stamp.add(mesh(new THREE.SphereGeometry(0.1, 20, 14), M.gold, 0, 0.42, 0));
    return { group, update(w, t) {
      const press = sm(0.42, 0.66, w) - sm(0.76, 0.96, w);
      stamp.position.set(0.6, lerp(0.95 + 0.04 * Math.sin(t * 2), 0.35, press), -0.72);
      markMat.opacity = sm(0.62, 0.72, w);
      cards.forEach((c, i) => { const k = i < 3 ? 1 : sm((i - 3) * 0.25, (i - 3) * 0.25 + 0.4, w); c.position.y = 0.18 + i * 0.03 + (1 - k) * 0.6; c.scale.setScalar(0.001 + k); });
    } };
  }
  const BUILDERS = [buildCatalogo, buildSolicitud, buildPrestamo, buildEnUso, buildDevolucion, buildBitacora];

  /* --------------------------------------------------------------- núcleo (la base de datos) y unidad */
  function buildCore() {
    const group = new THREE.Group();
    group.add(cyl(1.26, 1.42, 0.5, 6, M.plateTop, 0, 0.37, 0));
    // Cilindro de base de datos (tres discos) sobre el núcleo
    const dbMat = std(C.steelLight, { roughness: 0.35, metalness: 0.6 });
    [0.78, 1.06, 1.34].forEach((y) => group.add(cyl(0.52, 0.52, 0.22, 36, dbMat, 0, y, 0)));
    const ringMats = [0.9, 1.18].map((y) => { const m = glow(C.mint, 0.5); const r = mesh(new THREE.TorusGeometry(0.53, 0.02, 8, 48), m, 0, y + 0.02, 0, false); r.rotation.x = Math.PI / 2; group.add(r); return m; });
    group.add(cyl(0.09, 0.13, 1.3, 14, M.steel, 0, 2.1, 0));
    const tileMat = std(C.mint, { emissive: C.mint, emissiveIntensity: 0.3, roughness: 0.4 });
    const s = 0.72, r = 0.18;
    const tile = new THREE.Shape();
    tile.moveTo(-s + r, -s); tile.lineTo(s - r, -s); tile.quadraticCurveTo(s, -s, s, -s + r); tile.lineTo(s, s - r);
    tile.quadraticCurveTo(s, s, s - r, s); tile.lineTo(-s + r, s); tile.quadraticCurveTo(-s, s, -s, s - r); tile.lineTo(-s, -s + r); tile.quadraticCurveTo(-s, -s, -s + r, -s);
    const sign = new THREE.Group(); sign.position.y = 3.05; group.add(sign);
    const flat = new THREE.Group(); flat.rotation.x = -0.3; sign.add(flat);
    flat.add(mesh(new THREE.BoxGeometry(0.44, 0.44, 0.14), M.steel, 0, 0, -0.06));
    flat.add(mesh(new THREE.ExtrudeGeometry(tile, { depth: 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), tileMat));
    // Marca de Equipa: tres estantes y un punto
    const bar = (x, y, w) => { const b = new THREE.Shape(); const h = 0.13, rr = 0.065; b.moveTo(x + rr, y); b.lineTo(x + w - rr, y); b.absarc(x + w - rr, y + rr, rr, -Math.PI / 2, Math.PI / 2); b.lineTo(x + rr, y + h); b.absarc(x + rr, y + rr, rr, Math.PI / 2, Math.PI * 1.5); return b; };
    const dot = new THREE.Shape(); dot.absarc(0.36, 0, 0.1, 0, TAU);
    const mark = [bar(-0.46, 0.2, 0.62), bar(-0.46, -0.065, 0.44), bar(-0.46, -0.33, 0.62), dot];
    flat.add(mesh(new THREE.ExtrudeGeometry(mark, { depth: 0.05, bevelEnabled: false }), M.ink, 0, 0, 0.12, false));
    return { group, tileMat, sign, ringMats };
  }

  function buildUnit() {
    const group = new THREE.Group();
    const ghostLine = new THREE.LineBasicMaterial({ color: C.mint, transparent: true });
    const ghostFill = new THREE.MeshBasicMaterial({ color: C.mint, transparent: true, opacity: 0.22, depthWrite: false });
    const ghost = new THREE.Group();
    ghost.add(edges(0.62, 0.12, 0.44, ghostLine), mesh(new THREE.BoxGeometry(0.62, 0.12, 0.44), ghostFill, 0, 0, 0, false));
    const haloMat = new THREE.SpriteMaterial({ map: glowMap, color: C.mint, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    const halo = new THREE.Sprite(haloMat); halo.scale.setScalar(2.2); group.add(halo);
    // Portátil cerrado (estado prestado: ámbar; con atraso: coral; devuelto: menta)
    const bodyMat = std(C.alu, { roughness: 0.3, metalness: 0.7 });
    const edgeMat = glow(C.amber, 0.9);
    const laptop = new THREE.Group();
    laptop.add(box(0.62, 0.1, 0.44, bodyMat, 0, 0, 0));
    laptop.add(box(0.64, 0.02, 0.46, edgeMat, 0, -0.04, 0, false));
    const tagMat = glow(C.amber, 0.6);
    laptop.add(box(0.2, 0.012, 0.1, tagMat, 0.14, 0.056, 0.1, false));
    // Registro en la bitácora (tarjeta con sello)
    const card = new THREE.Group();
    card.add(box(0.5, 0.02, 0.36, M.paper, 0, 0, 0));
    const sealMat = glow(C.mint, 0.9);
    const seal = mesh(new THREE.TorusGeometry(0.08, 0.018, 8, 24), sealMat, 0.1, 0.02, 0.04, false); seal.rotation.x = Math.PI / 2; card.add(seal);
    group.add(ghost, laptop, card);
    const mint = new THREE.Color(C.mint), amber = new THREE.Color(C.amber), coral = new THREE.Color(C.coral);
    return { group, update(u, t) {
      const free = (1 - sm(1.85, 2.05, u)) + sm(5.85, 5.98, u);
      const lent = sm(1.9, 2.05, u) * (1 - sm(4.9, 5.05, u));
      const late = sm(3.3, 3.6, u) * (1 - sm(4.0, 4.2, u));
      const back = sm(4.0, 4.2, u);
      const logged = sm(4.92, 5.06, u) * (1 - sm(5.85, 5.98, u));
      ghost.visible = free > 0.01; ghostLine.opacity = free; ghostFill.opacity = free * 0.22;
      ghost.scale.setScalar(1 + 0.03 * Math.sin(t * 3));
      laptop.visible = lent > 0.01; laptop.scale.setScalar(0.6 + 0.4 * lent);
      edgeMat.color.copy(amber).lerp(coral, late).lerp(mint, back); edgeMat.emissive.copy(edgeMat.color);
      tagMat.color.copy(edgeMat.color); tagMat.emissive.copy(edgeMat.color);
      edgeMat.emissiveIntensity = 0.9 + 0.6 * late * (0.5 + 0.5 * Math.sin(t * 6));
      card.visible = logged > 0.01; card.scale.setScalar(0.001 + logged); card.rotation.y = t * 0.8;
      haloMat.color.copy(lent > 0.5 ? edgeMat.color : mint);
      haloMat.opacity = 0.2 + 0.3 * Math.max(free, lent, logged);
    } };
  }

  function buildEnvironment(renderer) {
    const env = new THREE.Scene();
    const lit = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
    env.add(mesh(new THREE.BoxGeometry(40, 30, 40), new THREE.MeshBasicMaterial({ color: 0x0b1113, side: THREE.BackSide }), 0, 0, 0, false));
    const top = mesh(new THREE.PlaneGeometry(16, 16), lit(0xe6f6ee, 5), 0, 14, 0, false); top.rotation.x = Math.PI / 2;
    const warm = mesh(new THREE.PlaneGeometry(12, 9), lit(0xffd3a0, 3.4), 18, 4, 6, false); warm.rotation.y = -Math.PI / 2;
    const cool = mesh(new THREE.PlaneGeometry(14, 9), lit(0x9ee6ce, 2.4), -18, 3, -6, false); cool.rotation.y = Math.PI / 2;
    env.add(top, warm, cool);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(env, 0.04);
    pmrem.dispose();
    env.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return target;
  }

  /* ================================================================== escena */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const envTarget = buildEnvironment(renderer);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  scene.add(new THREE.HemisphereLight(0xd8f3e8, 0x16262b, 0.9));
  const key = new THREE.DirectionalLight(0xfff1dc, 3.3);
  key.position.set(6, 11, 9); key.castShadow = true;
  key.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 2, far: 34 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key);
  const rimLight = new THREE.DirectionalLight(C.mint, 1.6); rimLight.position.set(-9, 5, -7); scene.add(rimLight);
  const spot = new THREE.PointLight(C.mint, 0, 7.5, 1.6); scene.add(spot);

  const disposables = [glowMap, pantalla.texture];
  const slab = cyl(6.4, 6.66, 0.36, 6, M.plate, 0, -0.18, 0); slab.rotation.y = Math.PI / 6; scene.add(slab);
  const deck = cyl(6.22, 6.22, 0.04, 6, M.plateTop, 0, 0.02, 0); deck.rotation.y = Math.PI / 6; scene.add(deck);
  const edgePoints = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(6.4 * Math.sin(i * STEP + Math.PI / 6), 0.005, 6.4 * Math.cos(i * STEP + Math.PI / 6)));
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(edgePoints), new THREE.LineBasicMaterial({ color: C.mint, transparent: true, opacity: 0.55 })));
  const track = mesh(new THREE.RingGeometry(R - 0.24, R + 0.24, 96), M.groove, 0, 0.045, 0, false); track.rotation.x = -Math.PI / 2; track.receiveShadow = true; scene.add(track);
  const rail = mesh(new THREE.TorusGeometry(R, 0.034, 8, 160), glow(C.mint, 0.6), 0, 0.075, 0, false); rail.rotation.x = Math.PI / 2; scene.add(rail);
  const inner = mesh(new THREE.RingGeometry(2.16, 2.19, 96), new THREE.MeshBasicMaterial({ color: C.mint, transparent: true, opacity: 0.3 }), 0, 0.045, 0, false); inner.rotation.x = -Math.PI / 2; scene.add(inner);
  const core = buildCore(); scene.add(core.group);
  const unit = buildUnit(); scene.add(unit.group);

  const stations = BUILDERS.map((build, i) => {
    const a = stationAngle(i);
    const holder = new THREE.Group();
    holder.position.set(R * Math.cos(a), 0, R * Math.sin(a));
    holder.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    scene.add(holder);
    holder.add(cyl(1.38, 1.46, 0.08, 56, M.pad, 0, 0.08, 0));
    const ringMat = glow(ACCENT[i], 0.18);
    const ring = mesh(new THREE.TorusGeometry(1.4, 0.016, 8, 72), ringMat, 0, 0.125, 0, false); ring.rotation.x = Math.PI / 2; holder.add(ring);
    const poolMat = new THREE.MeshBasicMaterial({ map: glowMap, color: ACCENT[i], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const pool = mesh(new THREE.PlaneGeometry(4.6, 4.6), poolMat, 0, 0.13, 0, false); pool.rotation.x = -Math.PI / 2; holder.add(pool);
    const label = floorLabel(i + 1, NOMBRES[i]); disposables.push(label.texture);
    const labelMesh = mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: label.texture, transparent: true, depthWrite: false, depthTest: false }), 0, 0.06, 0, false);
    labelMesh.rotation.x = -Math.PI / 2; labelMesh.renderOrder = 5; scene.add(labelMesh);
    const spokeMat = glow(C.mint, 0.35);
    const spokeLength = R - 1.38 - 1.3;
    holder.add(box(0.05, 0.022, spokeLength, spokeMat, 0, 0.06, -1.38 - spokeLength / 2, false));
    const packetMat = glow(C.mint, 1.6); packetMat.transparent = true;
    const packet = box(0.12, 0.12, 0.12, packetMat, 0, 0.14, -1.38, false); holder.add(packet);
    const built = build(); built.group.scale.setScalar(1.2); holder.add(built.group);
    const hit = mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.6, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 1.3, 0, false);
    hit.userData.station = i; holder.add(hit);
    return { ...built, holder, ringMat, poolMat, spokeMat, packet, packetMat, spokeLength, hit, label, labelMesh, w: 0, clock: 0 };
  });
  if (document.fonts && document.fonts.load) {
    document.fonts.load(`600 80px "IBM Plex Sans Condensed"`).then(() => { stations.forEach((st) => st.label.paint()); pantalla.paint(); requestRender(); }).catch(() => {});
  }

  /* ------------------------------------------------------------------ estado y encuadre */
  const target = { overview: 1, progress: 0 };
  const now = { overview: 1, progress: 0, u: 0, auto: 0, px: 0, py: 0, t: 0, live: 0 };
  const frames = { hero: { x: 0.5, y: 0.5, span: 1 }, stage: { x: 0.5, y: 0.5, span: 0.6 } };
  const pointer = { x: 0, y: 0 };
  let hover = -1, width = 1, height = 1, aspect = 1, running = false, raf = 0, last = 0, disposed = false;
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), lookA = new THREE.Vector3(), lookB = new THREE.Vector3();
  const tint = new THREE.Color(), mintColor = new THREE.Color(C.mint), amberColor = new THREE.Color(C.amber);

  function placeCamera() {
    const b = sm(0, 1, now.overview);
    const dHero = clamp(1.452 / (frames.hero.span * aspect), 1.1, 3.8);
    const dStage = clamp(0.761 / (frames.stage.span * aspect), 0.95, 3);
    const a = stationAngle(now.progress);
    const camAngle = a + 0.3 + 0.1 * Math.sin(now.t * 0.45) * now.live;
    const reach = R + 5.2 * dStage;
    vA.set(Math.cos(camAngle) * reach, 3.6 * dStage, Math.sin(camAngle) * reach);
    lookA.set(Math.cos(a) * (R - 0.35), 0.85, Math.sin(a) * (R - 0.35));
    const turn = 0.5 * Math.sin(now.t * 0.2) * now.live;
    vB.set(Math.sin(turn) * 12.7 * dHero, (10.6 + 0.5 * Math.sin(now.t * 0.31) * now.live) * dHero, Math.cos(turn) * 12.7 * dHero);
    lookB.set(0, 0.35, 0.5);
    camera.position.lerpVectors(vA, vB, b);
    lookA.lerp(lookB, b);
    camera.position.x += now.px * lerp(0.35, 1.1, b);
    camera.position.y += now.py * lerp(0.2, 0.6, b);
    camera.fov = lerp(34, 30, b);
    camera.lookAt(lookA);
    core.sign.rotation.y = Math.atan2(camera.position.x, camera.position.z);
    stations.forEach((st) => {
      const dx = camera.position.x - st.holder.position.x, dz = camera.position.z - st.holder.position.z;
      const length = Math.hypot(dx, dz) || 1;
      st.labelMesh.position.set(st.holder.position.x + dx / length * 1.78, 0.06, st.holder.position.z + dz / length * 1.78);
      st.labelMesh.rotation.z = Math.atan2(dx, dz);
    });
    const fx = lerp(frames.stage.x, frames.hero.x, b), fy = lerp(frames.stage.y, frames.hero.y, b);
    camera.setViewOffset(width, height, (0.5 - fx) * width, (0.5 - fy) * height, width, height);
    camera.updateProjectionMatrix();
  }

  function step(dt, t) {
    const snap = dt === Infinity;
    now.t = t; now.live = snap ? 0 : 1;
    const d = (cur, to, lambda) => (snap ? to : damp(cur, to, lambda, dt));
    now.overview = d(now.overview, target.overview, 3.4);
    now.progress = d(now.progress, target.progress, 3.2);
    now.px = d(now.px, pointer.x, 2.4); now.py = d(now.py, pointer.y, 2.4);
    if (target.overview > 0.5 && !snap) { now.auto = (now.auto + dt * 0.3) % 6; now.u = now.auto; }
    else {
      const goal = snap && target.overview > 0.5 ? 0.5 : target.progress;
      let delta = goal - now.u; if (delta > 3) delta -= 6; else if (delta < -3) delta += 6;
      now.u = snap ? goal : (now.u + delta * (1 - Math.exp(-2.8 * dt)) + 6) % 6;
      now.auto = now.u;
    }
    const along = railParam(now.u);
    const ua = stationAngle(along);
    const bob = snap ? 0 : 0.035 * Math.sin(t * 2.2);
    unit.group.position.set(R * Math.cos(ua), 0.62 + bob, R * Math.sin(ua));
    unit.group.rotation.y = Math.atan2(Math.cos(ua), Math.sin(ua));
    unit.group.scale.setScalar(1.3 + 0.45 * sm(0, 1, now.overview));
    unit.update(along, t);
    let strongest = 0, amberMix = 0;
    stations.forEach((st, i) => {
      const goal = 1 - sm(0.22, 0.72, cyclic(along, i));
      st.w = d(st.w, goal, 4.2);
      const w = st.w, lit = Math.max(w, hover === i ? 0.55 : 0);
      st.clock = !snap && w > 0.9 ? st.clock + dt : 0;
      st.update(st.clock > 0 ? replay(st.clock) : w, t);
      st.ringMat.emissiveIntensity = 0.18 + 0.75 * lit;
      st.poolMat.opacity = 0.16 * lit;
      st.spokeMat.emissiveIntensity = 0.35 + 1.2 * w;
      const f = snap ? 0.5 : (t * 0.55 + i * 0.17) % 1;
      st.packet.position.z = -1.38 - f * st.spokeLength;
      st.packetMat.opacity = w * Math.sin(f * Math.PI);
      st.packet.visible = w > 0.03;
      if (w > strongest) strongest = w;
      if (ACCENT[i] === C.amber) amberMix = Math.max(amberMix, w);
    });
    core.tileMat.emissiveIntensity = 0.3 + 0.4 * strongest + (snap ? 0 : 0.06 * Math.sin(t * 1.7));
    core.ringMats.forEach((m, i) => { m.emissiveIntensity = 0.4 + 0.8 * strongest * (snap ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2 + i)); });
    tint.copy(mintColor).lerp(amberColor, amberMix);
    spot.color.copy(tint); spot.intensity = 8 + 18 * strongest;
    spot.position.set((R + 0.5) * Math.cos(ua), 2.4, (R + 0.5) * Math.sin(ua));
    placeCamera();
  }

  /* ------------------------------------------------------------------ bucle, calidad y tamaño */
  let slow = 0, frameCount = 0, frames2 = 0, cost = 0;
  function govern(dt) {
    frameCount += 1;
    if (frameCount < 30) return;
    slow = dt > 0.034 ? slow + 1 : Math.max(0, slow - 1);
    if (slow < 45) return;
    slow = 0;
    if (pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.5); renderer.setPixelRatio(pixelRatio); renderer.setSize(width, height, false); }
    else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; key.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
  function draw() { const t0 = performance.now(); renderer.render(scene, camera); cost += performance.now() - t0; frames2 += 1; }
  function loop(time) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    step(dt, time / 1000); draw(); govern(dt);
  }
  function requestRender() { if (disposed || running) return; step(Infinity, 0); draw(); }
  function start() { if (still || running || disposed) return; running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
  function stop() { running = false; cancelAnimationFrame(raf); }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width)); height = Math.max(1, Math.round(rect.height));
    aspect = width / height;
    renderer.setSize(width, height, false);
    camera.aspect = aspect;
    if (!running) requestRender();
  }
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hits = stations.map((st) => st.hit);
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return -1;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const found = raycaster.intersectObjects(hits, false)[0];
    return found ? found.object.userData.station : -1;
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); if (options.onLost) options.onLost(); });
  resize(); step(Infinity, 0); draw();

  return {
    set(next) {
      if (next.hero) Object.assign(frames.hero, next.hero);
      if (next.overview !== undefined) target.overview = next.overview;
      if (next.progress !== undefined) target.progress = next.progress;
      if (!running) requestRender();
    },
    setStageFrame(f) { Object.assign(frames.stage, f); if (!running) requestRender(); },
    setPointer(x, y) { if (still) return; pointer.x = x; pointer.y = y; },
    setHover(i) { if (hover === i) return; hover = i; if (!running) requestRender(); },
    setLive(d) { datos = { ...datos, ...d }; pantalla.paint(); if (!running) requestRender(); },
    pick, resize, start, stop,
    get metricas() { return { cuadros: frames2, msPorCuadro: frames2 ? +(cost / frames2).toFixed(2) : 0, llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, pixelRatio: renderer.getPixelRatio(), sombras: renderer.shadowMap.enabled }; },
    dispose() {
      disposed = true; stop();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
      disposables.forEach((t) => t.dispose());
      envTarget.dispose(); renderer.dispose();
    },
  };
}
