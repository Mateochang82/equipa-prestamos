// Almacén 3D: una estantería por categoría y un objeto por equipo físico, coloreado por su estado
// real (vw_catalogo_equipos + vw_prestamos_activos). Arrastrar gira el almacén (solo dentro del visor;
// la rueda y el gesto vertical siguen desplazando la página). Clic abre la ficha del equipo.
import { estadoEquipo, ESTADOS } from './store.js';
import { cargarThree, crearContexto, nivelCalidad, crearRenderer, entornoEstudio, cajaRedondeada, texturaRadial, FUENTE, rr } from './three-comun.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// Medidas por categoría (ancho, alto, fondo) y si lleva lente.
const FORMA = {
  'Portátil': [0.62, 0.44, 0.07, false],
  'Tableta': [0.38, 0.52, 0.05, false],
  'Cámara': [0.46, 0.32, 0.28, 'camara'],
  'Proyector': [0.58, 0.22, 0.44, 'proyector'],
  'Kit IoT': [0.52, 0.26, 0.38, false],
};
const FORMA_DEF = [0.45, 0.35, 0.3, false];

export async function iniciarAlmacen(box, { equipos, categorias, alElegir, alPasar }) {
  const { canvas, gl } = crearContexto();
  if (!gl) throw new Error('WebGL2 no disponible');
  const THREE = await cargarThree();
  const calidad = nivelCalidad(gl);
  const renderer = crearRenderer(THREE, canvas, gl, calidad);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0f1719, 14, 30);   // se ajusta a la distancia de la cámara en cada cuadro
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  const desechables = [];
  const keep = (x) => { desechables.push(x); return x; };
  const estudio = entornoEstudio(THREE, renderer, keep);
  scene.environment = estudio.env;
  const sol = new THREE.DirectionalLight(0xffffff, 1.4); sol.position.set(-4, 8, 6); scene.add(sol);
  const contra = new THREE.DirectionalLight(0x7fe0d8, 0.9); contra.position.set(5, 3, -6); scene.add(contra);
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x0a1322, 0.5));

  const raiz = new THREE.Group(); scene.add(raiz);
  const segs = calidad.modesta ? 3 : 5;

  // Piso con retícula y halo
  const piso = new THREE.Mesh(keep(new THREE.CircleGeometry(11, 64)), keep(new THREE.MeshBasicMaterial({ map: keep(texturaPiso(THREE)), transparent: true, depthWrite: false })));
  piso.rotation.x = -Math.PI / 2; piso.position.y = -0.02;
  raiz.add(piso);

  // Materiales compartidos
  const metal = keep(new THREE.MeshStandardMaterial({ color: 0x587177, metalness: 0.55, roughness: 0.42 }));
  const tabla = keep(new THREE.MeshStandardMaterial({ color: 0x93adb1, metalness: 0.6, roughness: 0.38 }));
  const lenteMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x0b1018, metalness: 0.6, roughness: 0.15, clearcoat: 1 }));
  const geoCache = new Map();
  const geo = (k, fn) => { if (!geoCache.has(k)) geoCache.set(k, keep(fn())); return geoCache.get(k); };

  let estantes = new THREE.Group(); raiz.add(estantes);
  let items = [];       // {mesh, eq, estado, base, delay}
  let filtro = null;    // Set de estados visibles o null
  let hover = null;
  let estanteriasAncho = 12.5, estanteriasFondo = 2.9;

  let listaActual = equipos, catsActual = categorias, ultimaCols = 0;
  function construirInventario(lista, cats) {
    listaActual = lista; catsActual = cats;
    raiz.remove(estantes);
    estantes.traverse((o) => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } });
    estantes = new THREE.Group(); raiz.add(estantes);
    items.forEach((it) => it.mesh.material.dispose());
    items = [];
    const usadas = cats.filter((c) => lista.some((e) => e.id_categoria === c.id_categoria));
    const n = usadas.length;
    const sep = 2.5, sepZ = 2.9;
    // Cuadrícula según la proporción del visor: 2 columnas en celular, 3 en tableta, todas en escritorio.
    const r0 = box.getBoundingClientRect();
    const asp = r0.width / Math.max(1, r0.height);
    const cols = Math.min(n, asp < 1 ? 2 : 3);   // 3 + 2 en escritorio: estanterías más grandes en pantalla
    const filas = Math.ceil(n / cols);
    estanteriasAncho = cols * sep; estanteriasFondo = filas * sepZ; ultimaCols = cols;
    usadas.forEach((cat, i) => {
      const c = i % cols, f = Math.floor(i / cols);
      const enFila = Math.min(cols, n - f * cols);
      const x = (c - (enFila - 1) / 2) * sep;
      const z = (f - (filas - 1) / 2) * -sepZ - (filas === 1 ? Math.abs(c - (enFila - 1) / 2) * 0.55 : 0);
      const unidad = new THREE.Group();
      unidad.position.set(x, 0, z);
      unidad.rotation.y = filas === 1 ? -(c - (enFila - 1) / 2) * 0.12 : 0;
      estantes.add(unidad);
      const eqs = lista.filter((e) => e.id_categoria === cat.id_categoria);
      const porNivel = 3;
      const niveles = Math.max(2, Math.ceil(eqs.length / porNivel));
      const altoNivel = 0.95;
      // estructura
      const ancho = 2.15, fondo = 0.9;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const poste = new THREE.Mesh(geo(`poste${niveles}`, () => new THREE.BoxGeometry(0.06, niveles * altoNivel + 0.25, 0.06)), metal);
        poste.position.set(sx * (ancho / 2 - 0.03), (niveles * altoNivel + 0.25) / 2, sz * (fondo / 2 - 0.03));
        unidad.add(poste);
      });
      for (let l = 0; l < niveles; l++) {
        const t = new THREE.Mesh(geo('tabla', () => cajaRedondeada(THREE, ancho, fondo, 0.05, 0.04, 0.01, 3)), tabla);
        t.rotation.x = -Math.PI / 2; t.position.y = 0.12 + l * altoNivel;
        unidad.add(t);
      }
      // rótulo de la categoría
      const rotulo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaRotulo(THREE, cat.nombre, eqs.length), transparent: true, depthWrite: false }));
      rotulo.scale.set(1.7, 0.42, 1);
      rotulo.position.set(0, niveles * altoNivel + 0.62, 0);
      unidad.add(rotulo);
      // equipos
      const [w, h, d, lente] = FORMA[cat.nombre] || FORMA_DEF;
      eqs.forEach((eq, k) => {
        const nivel = Math.floor(k / porNivel), pos = k % porNivel;
        const est = estadoEquipo(eq);
        const s = ESTADOS[est];
        const mat = new THREE.MeshPhysicalMaterial({ color: s.color, roughness: 0.28, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1, emissive: s.color, emissiveIntensity: est === 'late' ? 0.35 : 0.08, transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(geo(`cuerpo-${cat.nombre}`, () => cajaRedondeada(THREE, w, h, d, Math.min(w, h) * 0.12, 0.012, segs)), mat);
        if (lente) {
          const r = lente === 'camara' ? 0.1 : 0.075;
          const l = new THREE.Mesh(geo(`lente-${lente}`, () => new THREE.CylinderGeometry(r, r * 1.08, 0.12, calidad.modesta ? 16 : 28)), lenteMat);
          l.rotation.x = Math.PI / 2; l.position.set(lente === 'camara' ? 0 : w * 0.25, 0, d / 2 + 0.05);
          mesh.add(l);
        }
        const baseY = 0.12 + 0.025 + nivel * altoNivel + h / 2;
        const baseX = (pos - 1) * 0.68;
        mesh.position.set(baseX, baseY, 0.05);
        mesh.userData.id = eq.id_equipo;
        unidad.add(mesh);
        items.push({ mesh, eq, estado: est, baseY, delay: i * 90 + k * 55 });
      });
    });
    aplicarFiltro();
    intro.inicio = 0;
    despertar(true);
  }

  function aplicarFiltro() {
    items.forEach((it) => {
      const vis = !filtro || filtro.has(it.estado);
      it.mesh.material.opacity = vis ? 1 : 0.12;
      it.mesh.material.depthWrite = vis;
      it.visible = vis;
    });
    despertar(true);
  }

  // ---------------------------------------------------------------- cámara y control
  const orbita = { yaw: 0.0, pitch: 0.48, dist: 11, tYaw: -0.3, tPitch: 0.48, tDist: 11 };
  let ancho = 0, alto = 0;
  function redimensionar() {
    const b = box.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) return;
    ancho = Math.round(b.width); alto = Math.round(b.height);
    renderer.setSize(ancho, alto, false);
    camera.aspect = ancho / alto;
    // Encuadre por ancho y por alto (estanterías ≈ 3 de alto + profundidad de las filas); se usa el mayor.
    const anchoEscena = Math.max(5, estanteriasAncho + 0.8);
    const altoEscena = 3.6 + estanteriasFondo * 0.45;
    const fovV = (camera.fov * Math.PI) / 180;
    const fovH = 2 * Math.atan(Math.tan(fovV / 2) * camera.aspect);
    const dW = (anchoEscena / 2) / Math.tan(fovH / 2) + estanteriasFondo * 0.5;
    const dH = (altoEscena / 2) / Math.tan(fovV / 2) + estanteriasFondo * 0.5;
    const nCat = new Set(listaActual.map((e) => e.id_categoria)).size;
    const asp = ancho / alto;
    const quiere = Math.min(nCat, asp < 1 ? 2 : 3);
    if (quiere !== ultimaCols && items.length) construirInventario(listaActual, catsActual);
    orbita.tDist = orbita.dist = Math.max(7, Math.min(24, Math.max(dW, dH) * 0.88));
    camera.updateProjectionMatrix();
    despertar(true);
  }
  const ro = new ResizeObserver(redimensionar); ro.observe(box);

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let arrastre = null, ultimoGesto = 0;
  const pick = (cx, cy) => {
    const b = canvas.getBoundingClientRect();
    ndc.set(((cx - b.left) / b.width) * 2 - 1, -((cy - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(items.filter((it) => it.visible).map((it) => it.mesh), true);
    if (!hits.length) return null;
    let o = hits[0].object; while (o && o.userData.id === undefined) o = o.parent;
    return o ? items.find((it) => it.mesh === o) : null;
  };
  const marcar = (it, x, y) => {
    if (hover === it) { if (it) alPasar(it.eq, x, y); return; }
    if (hover) hover.mesh.material.emissiveIntensity = hover.estado === 'late' ? 0.35 : 0.08;
    hover = it;
    canvas.classList.toggle('is-hover', Boolean(it));
    if (it) it.mesh.material.emissiveIntensity = 0.6;
    alPasar(it ? it.eq : null, x, y);
    despertar(true);
  };
  const onDown = (e) => { arrastre = { x: e.clientX, y: e.clientY, yaw: orbita.tYaw, pitch: orbita.tPitch, movio: false, id: e.pointerId }; ultimoGesto = performance.now(); };
  const onMove = (e) => {
    const b = canvas.getBoundingClientRect();
    if (arrastre && arrastre.id === e.pointerId) {
      const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) {
        if (!arrastre.movio) { arrastre.movio = true; try { canvas.setPointerCapture(e.pointerId); } catch { /* */ } canvas.classList.add('is-dragging'); marcar(null); }
        orbita.tYaw = arrastre.yaw + dx * 0.008;
        if (e.pointerType !== 'touch') orbita.tPitch = Math.max(0.12, Math.min(0.95, arrastre.pitch + dy * 0.004));
        ultimoGesto = performance.now();
        despertar();
      }
      return;
    }
    if (e.pointerType === 'touch') return;
    marcar(pick(e.clientX, e.clientY), e.clientX - b.left, e.clientY - b.top);
  };
  const onUp = (e) => {
    if (!arrastre) return;
    const fueClic = !arrastre.movio;
    canvas.classList.remove('is-dragging');
    arrastre = null;
    if (fueClic) { const it = pick(e.clientX, e.clientY); if (it) alElegir(it.eq.id_equipo); }
  };
  const onLeave = () => { if (!arrastre) marcar(null); };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { arrastre = null; canvas.classList.remove('is-dragging'); });
  canvas.addEventListener('pointerleave', onLeave);

  // ---------------------------------------------------------------- bucle
  const intro = { inicio: 0, dur: 900 };
  let raf = 0, ultimo = 0, visible = true, listo = false, forzado = false, pausado = false;
  const easeOutBack = (t) => { const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  function actualizar(ahora, dt) {
    if (!intro.inicio) intro.inicio = ahora;
    const tIntro = ahora - intro.inicio;
    const auto = !reduce.matches && !pausado && !arrastre && ahora - ultimoGesto > 3500;
    if (auto) orbita.tYaw += dt * 0.12;
    const k = 1 - Math.exp(-dt * 6);
    orbita.yaw += (orbita.tYaw - orbita.yaw) * k;
    orbita.pitch += (orbita.tPitch - orbita.pitch) * k;
    orbita.dist += (orbita.tDist - orbita.dist) * k;
    const cy = 1.0;
    scene.fog.near = orbita.dist * 0.9; scene.fog.far = orbita.dist + 16;
    camera.position.set(Math.sin(orbita.yaw) * Math.cos(orbita.pitch) * orbita.dist, cy + Math.sin(orbita.pitch) * orbita.dist, Math.cos(orbita.yaw) * Math.cos(orbita.pitch) * orbita.dist);
    camera.lookAt(0, cy, 0);
    let animando = false;
    const t = ahora / 1000;
    items.forEach((it) => {
      const p = reduce.matches ? 1 : Math.min(1, Math.max(0, (tIntro - it.delay) / intro.dur));
      if (p < 1) animando = true;
      it.mesh.position.y = it.baseY + (1 - easeOutBack(p)) * 2.2;
      it.mesh.scale.setScalar((hover === it ? 1.12 : 1) * (0.6 + 0.4 * Math.min(1, p * 1.4)));
      if (it.estado === 'late' && it.visible && hover !== it && !reduce.matches) { it.mesh.material.emissiveIntensity = 0.25 + 0.22 * (0.5 + 0.5 * Math.sin(t * 3.2)); animando = true; }
    });
    const moviendo = Math.abs(orbita.tYaw - orbita.yaw) > 0.0005 || Math.abs(orbita.tPitch - orbita.pitch) > 0.0005 || Math.abs(orbita.tDist - orbita.dist) > 0.002;
    return animando || moviendo || auto;
  }
  function cuadro(ahora) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (ahora - ultimo) / 1000)); ultimo = ahora;
    const sigue = actualizar(ahora, dt);
    renderer.render(scene, camera);
    if (!box.classList.contains('is-live')) box.classList.add('is-live');
    if ((sigue || forzado) && visible && !document.hidden) { forzado = false; raf = requestAnimationFrame(cuadro); }
  }
  function despertar(una) {
    if (!listo) return;
    if (una) forzado = true;
    if (!raf && visible && !document.hidden) { ultimo = performance.now(); raf = requestAnimationFrame(cuadro); }
  }
  const io = new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; if (visible) despertar(true); else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  io.observe(box);
  const onVis = () => { if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; } else despertar(true); };
  document.addEventListener('visibilitychange', onVis);

  construirInventario(equipos, categorias);
  const b = box.getBoundingClientRect();
  renderer.setSize(Math.max(1, b.width), Math.max(1, b.height), false);
  await renderer.compileAsync(scene, camera);
  if (!box.isConnected) { desechables.forEach((x) => x.dispose && x.dispose()); renderer.dispose(); throw new Error('vista retirada'); }
  listo = true;
  box.prepend(canvas);
  redimensionar();

  return {
    actualizar(lista, cats) { construirInventario(lista, cats); },
    filtrar(set) { filtro = set; aplicarFiltro(); },
    zoom(f) { orbita.tDist = Math.max(5, Math.min(28, orbita.tDist * f)); ultimoGesto = performance.now(); despertar(); },
    recentrar() { orbita.tYaw = Math.round(orbita.tYaw / (Math.PI * 2)) * Math.PI * 2 - 0.3; orbita.tPitch = 0.48; redimensionar(); },
    pausar(v) { pausado = v; despertar(true); },
    liberar() {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis);
      items.forEach((it) => it.mesh.material.dispose());
      estantes.traverse((o) => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } });
      desechables.forEach((x) => x.dispose && x.dispose());
      estudio.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}

function texturaPiso(THREE) {
  const s = 1024, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(34,56,64,.95)'); grad.addColorStop(0.6, 'rgba(20,35,42,.7)'); grad.addColorStop(1, 'rgba(15,23,25,0)');
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(158,230,206,.13)'; g.lineWidth = 2;
  for (let i = 0; i <= s; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); mask.addColorStop(0, '#000'); mask.addColorStop(0.75, 'rgba(0,0,0,.6)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask; g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texturaRotulo(THREE, nombre, n) {
  const w = 512, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(15,23,25,.85)'; rr(g, 4, 14, w - 8, h - 28, 14); g.fill();
  g.strokeStyle = 'rgba(158,230,206,.6)'; g.lineWidth = 3; rr(g, 4, 14, w - 8, h - 28, 14); g.stroke();
  g.fillStyle = '#eef5f1'; g.font = `600 50px ${FUENTE}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText(`${nombre} · ${n}`, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

void texturaRadial;
