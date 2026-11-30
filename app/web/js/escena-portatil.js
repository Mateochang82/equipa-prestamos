// Escena de la portada: un portátil de aluminio cuya pantalla muestra los datos reales de la base.
// Decorativa (aria-hidden): titular, cifras y botones viven en HTML y funcionan sin ella.
// Responsable único de: el canvas, la pose del portátil, --glow-x/--glow-y del hero y --mx/--my del escenario.
import { store, onChange, kpis } from './store.js';
import { cargarThree, crearContexto, nivelCalidad, crearRenderer, entornoEstudio, cajaRedondeada, texturaRadial, FUENTE, rr } from './three-comun.js';

const KEY = 'equipa-movimiento-pausado';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

export function iniciarPortatil() {
  const stage = document.querySelector('[data-stage]');
  const hero = document.querySelector('[data-hero]');
  if (!stage || !hero) return { suspender() {}, reanudar() {} };
  let paused = false;
  try { paused = localStorage.getItem(KEY) === '1'; } catch { /* sin almacenamiento */ }
  let escena = null;
  const toggle = stage.querySelector('[data-motion-toggle]');

  const sync = () => {
    const allowed = !reduce.matches;
    toggle.hidden = !allowed || !escena;
    toggle.setAttribute('aria-pressed', String(paused));
    toggle.querySelector('[data-motion-label]').textContent = paused ? 'Reanudar movimiento' : 'Pausar movimiento';
    toggle.querySelector('[data-motion-icon="pause"]').hidden = paused;
    toggle.querySelector('[data-motion-icon="play"]').hidden = !paused;
  };
  toggle.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem(KEY, paused ? '1' : '0'); } catch { /* sin persistencia */ }
    sync(); if (escena) escena.despertar();
  });

  async function arrancar() {
    if (escena || reduce.matches) { stage.dataset.state = 'static'; sync(); return; }
    const { canvas, gl } = crearContexto();
    if (!gl) { stage.dataset.state = 'fallback'; return; }
    stage.dataset.state = 'loading';
    performance.mark('portatil:carga');
    let THREE;
    try { THREE = await cargarThree(); } catch { stage.dataset.state = 'fallback'; return; }
    if (escena || reduce.matches) return;
    try { escena = await construir(THREE, canvas, gl, stage, hero, () => paused); }
    catch (e) { console.warn('Escena del portátil no disponible:', e); stage.dataset.state = 'fallback'; canvas.remove(); }
    sync();
  }
  function detener() { if (escena) { escena.liberar(); escena = null; } stage.classList.remove('is-live'); sync(); }

  reduce.addEventListener('change', () => { detener(); arrancar(); });
  window.addEventListener('pagehide', detener);
  arrancar();
  return { suspender() { if (escena) escena.dormir(); }, reanudar() { if (escena) escena.despertar(true); else arrancar(); } };
}

// ------------------------------------------------------------------ construcción
async function construir(THREE, canvas, gl, stage, hero, isPaused) {
  const calidad = nivelCalidad(gl);
  const renderer = crearRenderer(THREE, canvas, gl, calidad);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const desechables = [];
  const keep = (x) => { desechables.push(x); return x; };

  const estudio = entornoEstudio(THREE, renderer, keep);
  scene.environment = estudio.env;
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fe0d8, 1.2); rim.position.set(4, 2, -4); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xbfd6ff, 0x0a1322, 0.35));

  // Materiales
  const aluminio = keep(new THREE.MeshPhysicalMaterial({ color: 0xc7ced8, metalness: 1, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.18, envMapIntensity: 1.1 }));
  const aluminioOscuro = keep(new THREE.MeshPhysicalMaterial({ color: 0x8e97a5, metalness: 1, roughness: 0.36, envMapIntensity: 1 }));
  const bisel = keep(new THREE.MeshPhysicalMaterial({ color: 0x0b1018, roughness: 0.25, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }));
  const segs = calidad.modesta ? 4 : 8;

  const portatil = new THREE.Group();
  scene.add(portatil);

  // Base con teclado y panel táctil
  const base = new THREE.Mesh(keep(cajaRedondeada(THREE, 3.2, 2.2, 0.12, 0.16, 0.025, segs)), aluminio);
  base.rotation.x = -Math.PI / 2;
  portatil.add(base);
  const teclado = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.86, 1.12)), keep(new THREE.MeshPhysicalMaterial({ map: keep(texturaTeclado(THREE, renderer)), roughness: 0.55, metalness: 0.2 })));
  teclado.rotation.x = -Math.PI / 2; teclado.position.set(0, 0.0615, -0.38);
  portatil.add(teclado);
  const panelTactil = new THREE.Mesh(keep(cajaRedondeada(THREE, 1.05, 0.62, 0.004, 0.06, 0, 4)), aluminioOscuro);
  panelTactil.rotation.x = -Math.PI / 2; panelTactil.position.set(0, 0.062, 0.58);
  portatil.add(panelTactil);

  // Tapa sobre una bisagra en el borde trasero
  const bisagra = new THREE.Group();
  bisagra.position.set(0, 0.055, -1.08);
  portatil.add(bisagra);
  const tapa = new THREE.Mesh(keep(cajaRedondeada(THREE, 3.2, 2.08, 0.07, 0.16, 0.02, segs)), aluminio);
  tapa.position.set(0, 1.04, 0);
  bisagra.add(tapa);
  const marco = new THREE.Mesh(keep(cajaRedondeada(THREE, 3.08, 1.96, 0.004, 0.1, 0, 4)), bisel);
  marco.position.set(0, 1.04, 0.036);
  bisagra.add(marco);
  const pantallaTex = keep(texturaPantalla(THREE));
  const pantalla = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.9, 1.7)), keep(new THREE.MeshBasicMaterial({ map: pantallaTex.textura, toneMapped: false })));
  pantalla.position.set(0, 1.07, 0.0395);
  bisagra.add(pantalla);
  const logo = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.5, 0.5)), keep(new THREE.MeshBasicMaterial({ map: keep(texturaLogo(THREE)), transparent: true, toneMapped: false })));
  logo.position.set(0, 1.08, -0.037); logo.rotation.y = Math.PI;
  bisagra.add(logo);

  // Tres fichas flotantes con los estados del inventario (disponible, prestado, atraso)
  const fichas = [];
  [[0x14a3a1, -2.25, 1.55, -0.6, 0.0], [0xe8912d, 2.3, 1.95, -0.9, 1.7], [0xe04848, 1.85, 0.55, 1.1, 3.1]].forEach(([color, x, y, z, fase]) => {
    const m = new THREE.Mesh(keep(cajaRedondeada(THREE, 0.42, 0.42, 0.42, 0.11, 0.03, 4)), keep(new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08, emissive: color, emissiveIntensity: 0.12 })));
    m.position.set(x, y, z); m.userData = { x, y, z, fase };
    scene.add(m); fichas.push(m);
  });

  // Sombra de contacto y halo (texturas generadas)
  const sombra = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.6, 3.4)), keep(new THREE.MeshBasicMaterial({ map: keep(texturaRadial(THREE, [[0, 'rgba(2,6,16,.7)'], [0.5, 'rgba(2,6,16,.3)'], [1, 'rgba(2,6,16,0)']])), transparent: true, depthWrite: false })));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = -0.075;
  scene.add(sombra);
  const halo = new THREE.Mesh(keep(new THREE.PlaneGeometry(6, 4.4)), keep(new THREE.MeshBasicMaterial({ map: keep(texturaRadial(THREE, [[0, 'rgba(95,208,200,.45)'], [0.5, 'rgba(20,163,161,.12)'], [1, 'rgba(20,163,161,0)']])), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  halo.rotation.x = -Math.PI / 2; halo.position.y = -0.08;
  scene.add(halo);

  // ---------------------------------------------------------------- cámara y tamaño
  let ancho = 0, alto = 0;
  const objetivo = new THREE.Vector3(0, 0.78, 0);
  const D = Math.PI / 180;
  function redimensionar() {
    const b = stage.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) return;
    ancho = Math.round(b.width); alto = Math.round(b.height);
    renderer.setSize(ancho, alto, false);
    camera.aspect = ancho / alto;
    const fitH = 3.55 / (2 * Math.tan((camera.fov * D) / 2));
    const fitW = 4.7 / (2 * Math.tan((camera.fov * D) / 2) * camera.aspect);
    const dist = Math.max(fitH, fitW);
    camera.position.set(0, 2.15, dist);
    camera.lookAt(objetivo);
    camera.updateProjectionMatrix();
    despertar(true);
  }
  const ro = new ResizeObserver(redimensionar);
  ro.observe(stage);

  // ---------------------------------------------------------------- movimiento
  const intro = { inicio: 0, dur: 1300 };
  const puntero = { x: 0, y: 0, tx: 0, ty: 0 };
  let scroll = 0, scrollObj = 0, visible = true, raf = 0, ultimo = 0, forzado = false, listo = false, dormido = false, cuadros = 0, costo = 0;
  const easeOut = (t) => 1 - Math.pow(1 - t, 4);
  const asentar = (t) => { const c = 1.35; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const ABIERTA = -0.3, CERRADA = Math.PI / 2 - 0.035;

  function actualizar(ahora, dt) {
    if (!intro.inicio) intro.inicio = ahora;
    const p = Math.min(1, (ahora - intro.inicio) / intro.dur);
    const pTapa = Math.min(1, Math.max(0, (p - 0.12) / 0.88));
    bisagra.rotation.x = CERRADA + (ABIERTA - CERRADA) * asentar(pTapa);
    const k = 1 - Math.exp(-dt * 5);
    puntero.x += (puntero.tx - puntero.x) * k;
    puntero.y += (puntero.ty - puntero.y) * k;
    scroll += (scrollObj - scroll) * (1 - Math.exp(-dt * 8));
    const idle = isPaused() ? 0 : 1;
    const t = ahora / 1000;
    portatil.rotation.y = -0.42 + (1 - easeOut(p)) * 1.1 + puntero.x * 0.5 + idle * Math.sin(t * 0.45) * 0.07;
    portatil.rotation.x = puntero.y * 0.09 + scroll * 0.25;
    portatil.position.y = (1 - easeOut(p)) * -0.35 + idle * Math.sin(t * 0.9) * 0.04 + scroll * 0.3;
    fichas.forEach((f) => {
      const u = f.userData;
      f.position.set(u.x + puntero.x * 0.25 * (u.z + 1.5), u.y + idle * Math.sin(t * 0.8 + u.fase) * 0.12 + scroll * 0.5, u.z);
      f.rotation.set(t * 0.3 * idle + u.fase, t * 0.4 * idle + u.fase, 0);
      f.scale.setScalar(easeOut(Math.min(1, Math.max(0, (p - 0.35) / 0.5))));
    });
    const lift = portatil.position.y + 0.35;
    sombra.material.opacity = Math.max(0.4, 1 - lift * 0.8);
    key.position.x = -3 + puntero.x * 1.6;
    hero.style.setProperty('--glow-x', `${(66 + puntero.x * 10).toFixed(1)}%`);
    hero.style.setProperty('--glow-y', `${(44 + puntero.y * 12 - scroll * 20).toFixed(1)}%`);
    stage.style.setProperty('--mx', puntero.x.toFixed(3));
    stage.style.setProperty('--my', puntero.y.toFixed(3));
    const moviendo = Math.abs(puntero.tx - puntero.x) > 0.0006 || Math.abs(puntero.ty - puntero.y) > 0.0006 || Math.abs(scrollObj - scroll) > 0.0006;
    return p < 1 || !isPaused() || moviendo;
  }

  function cuadro(ahora) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (ahora - ultimo) / 1000));
    ultimo = ahora;
    const ocupado = actualizar(ahora, dt);
    const t0 = performance.now();
    renderer.render(scene, camera);
    costo += performance.now() - t0; cuadros += 1;
    if (!stage.classList.contains('is-live')) {
      stage.classList.add('is-live'); stage.dataset.state = 'live';
      performance.measure('portátil: total hasta verse', 'portatil:carga');
    }
    if ((ocupado || forzado) && visible && !document.hidden && !dormido) { forzado = false; raf = requestAnimationFrame(cuadro); }
  }
  function despertar(una) {
    if (!listo || dormido) return;
    if (una) forzado = true;
    if (!raf && visible && !document.hidden) { ultimo = performance.now(); raf = requestAnimationFrame(cuadro); }
  }

  // El toque no gira el portátil: la página sigue desplazándose (touch-action: pan-y).
  const onPointer = (e) => {
    if (e.pointerType === 'touch') return;
    const b = hero.getBoundingClientRect();
    puntero.tx = Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width - 0.62) * 2.2));
    puntero.ty = Math.max(-1, Math.min(1, ((e.clientY - b.top) / b.height - 0.5) * 2));
    despertar();
  };
  const onLeave = () => { puntero.tx = 0; puntero.ty = 0; despertar(); };
  const onScroll = () => { const b = hero.getBoundingClientRect(); scrollObj = Math.max(0, Math.min(1, -b.top / Math.max(1, b.height))); despertar(); };
  hero.addEventListener('pointermove', onPointer, { passive: true });
  hero.addEventListener('pointerleave', onLeave, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  const io = new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; if (visible) despertar(true); else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  io.observe(stage);
  const onVis = () => { if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; } else despertar(true); };
  document.addEventListener('visibilitychange', onVis);
  const onLost = (e) => { e.preventDefault(); stage.classList.remove('is-live'); stage.dataset.state = 'fallback'; if (raf) cancelAnimationFrame(raf); raf = 0; };
  canvas.addEventListener('webglcontextlost', onLost);

  // La pantalla se repinta con cada lectura de la API.
  const pintar = () => { pantallaTex.pintar(); despertar(true); };
  const offStore = onChange(pintar);

  // Compilar sombreadores sin bloquear el primer cuadro.
  const b = stage.getBoundingClientRect();
  renderer.setSize(Math.max(1, b.width), Math.max(1, b.height), false);
  await renderer.compileAsync(scene, camera);
  if (!stage.isConnected) throw new Error('escena retirada');
  listo = true;
  stage.prepend(canvas);
  onScroll(); redimensionar(); pintar();

  Object.defineProperty(stage, 'escena', { configurable: true, get: () => ({
    nivel: calidad.nivel, gpu: calidad.gpu, pixelRatio: renderer.getPixelRatio(), tamano: [ancho, alto], cuadros,
    msPorCuadro: cuadros ? +(costo / cuadros).toFixed(2) : 0, llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, enMovimiento: Boolean(raf),
  }) });

  return {
    despertar: (una) => { dormido = false; despertar(una !== false); },
    dormir() { dormido = true; if (raf) cancelAnimationFrame(raf); raf = 0; },
    liberar() {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      offStore();
      hero.removeEventListener('pointermove', onPointer); hero.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll); document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onLost);
      ro.disconnect(); io.disconnect();
      desechables.forEach((x) => x.dispose && x.dispose());
      estudio.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
      delete stage.escena; stage.dataset.state = 'static';
    },
  };
}

// ------------------------------------------------------------------ texturas generadas
function texturaTeclado(THREE, renderer) {
  const w = 1024, h = 400, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#a9b1bd'; g.fillRect(0, 0, w, h);
  const filas = [14, 14, 13, 12, 11];
  const kh = 58, gap = 12;
  filas.forEach((n, f) => {
    const y = 28 + f * (kh + gap);
    const kw = (w - 60 - (n - 1) * gap) / n;
    for (let i = 0; i < n; i++) { g.fillStyle = '#1a2230'; rr(g, 30 + i * (kw + gap), y, kw, kh, 9); g.fill(); }
  });
  g.fillStyle = '#1a2230'; rr(g, w * 0.3, 28 + 5 * (kh + gap) - 8, w * 0.4, kh - 6, 9); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

function texturaLogo(THREE) {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,.92)';
  rr(g, 64, 62, 108, 26, 13); g.fill(); g.globalAlpha = 0.8; rr(g, 64, 115, 76, 26, 13); g.fill(); g.globalAlpha = 1; rr(g, 64, 168, 108, 26, 13); g.fill();
  g.fillStyle = '#ffb35c'; g.beginPath(); g.arc(190, 128, 18, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Pantalla: un pequeño tablero con las cifras reales (vistas y funciones de PostgreSQL).
function texturaPantalla(THREE) {
  const w = 1024, h = 600, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  function pintar() {
    const k = kpis();
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#13233d'); bg.addColorStop(1, '#0a1322');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w * 0.8, h * 0.1, 0, w * 0.8, h * 0.1, 520); glow.addColorStop(0, 'rgba(20,163,161,.35)'); glow.addColorStop(1, 'rgba(20,163,161,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    // barra superior
    g.fillStyle = '#5fd0c8'; rr(g, 40, 34, 34, 34, 9); g.fill();
    g.fillStyle = '#fff'; g.font = `700 30px ${FUENTE}`; g.textBaseline = 'middle'; g.fillText('Equipa', 88, 52);
    g.fillStyle = 'rgba(230,238,250,.55)'; g.font = `500 21px ${FUENTE}`;
    const hora = store.cargadoEn ? store.cargadoEn.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' }) : '—';
    g.textAlign = 'right'; g.fillText(store.cargadoEn ? `En vivo · ${hora}` : 'Conectando…', w - 70, 52); g.textAlign = 'left';
    g.fillStyle = store.cargadoEn ? '#5fd0c8' : '#e8912d'; g.beginPath(); g.arc(w - 50, 52, 7, 0, Math.PI * 2); g.fill();
    // tres indicadores
    const tiles = [['Disponibles', k.disponibles, '#5fd0c8'], ['Préstamos activos', k.activos, '#ffb35c'], ['Con atraso', k.vencidos, '#ff8a8a']];
    tiles.forEach(([lbl, val, col], i) => {
      const x = 40 + i * 322, y = 100;
      g.fillStyle = 'rgba(255,255,255,.06)'; rr(g, x, y, 300, 128, 18); g.fill();
      g.fillStyle = col; g.font = `760 62px ${FUENTE}`; g.fillText(store.cargadoEn ? String(val) : '—', x + 24, y + 56);
      g.fillStyle = 'rgba(230,238,250,.7)'; g.font = `600 21px ${FUENTE}`; g.fillText(lbl, x + 24, y + 104);
    });
    // barras por categoría
    g.fillStyle = 'rgba(230,238,250,.85)'; g.font = `650 22px ${FUENTE}`; g.fillText('Disponibilidad por categoría', 40, 278);
    const cats = store.categorias.map((cat) => { const eqs = store.equipos.filter((e) => e.id_categoria === cat.id_categoria); return [cat.nombre, eqs.filter((e) => e.disponible).length, eqs.length]; });
    const max = Math.max(1, ...cats.map((x) => x[2]));
    cats.slice(0, 5).forEach(([n, d, tot], i) => {
      const y = 312 + i * 52;
      g.fillStyle = 'rgba(230,238,250,.75)'; g.font = `600 20px ${FUENTE}`; g.fillText(n, 40, y + 12);
      g.fillStyle = 'rgba(255,255,255,.08)'; rr(g, 190, y, 540, 24, 12); g.fill();
      if (tot) { g.fillStyle = '#e8912d'; rr(g, 190, y, Math.max(24, 540 * (tot / max)), 24, 12); g.fill(); }
      if (d) { g.fillStyle = '#14a3a1'; rr(g, 190, y, Math.max(24, 540 * (d / max)), 24, 12); g.fill(); }
      g.fillStyle = 'rgba(230,238,250,.65)'; g.fillText(`${d}/${tot}`, 750, y + 12);
    });
    // préstamo con más atraso
    const peor = [...store.activos].sort((a, b) => b.dias_atraso - a.dias_atraso)[0];
    g.fillStyle = 'rgba(255,255,255,.06)'; rr(g, 830, 290, 154, 270, 18); g.fill();
    g.fillStyle = 'rgba(230,238,250,.6)'; g.font = `600 18px ${FUENTE}`; g.fillText('Mayor atraso', 848, 322);
    g.fillStyle = peor && peor.dias_atraso ? '#ff8a8a' : '#5fd0c8'; g.font = `760 64px ${FUENTE}`; g.fillText(peor ? String(peor.dias_atraso) : '0', 848, 392);
    g.fillStyle = 'rgba(230,238,250,.6)'; g.font = `600 18px ${FUENTE}`; g.fillText('días', 848, 440);
    if (peor) { g.fillStyle = 'rgba(230,238,250,.85)'; g.font = `600 16px ${FUENTE}`; g.fillText(peor.codigo_inventario, 848, 500); g.fillStyle = 'rgba(230,238,250,.55)'; g.fillText(peor.estudiante.split(' ')[0], 848, 526); }
    t.needsUpdate = true;
  }
  pintar();
  return { textura: t, pintar, dispose() { t.dispose(); } };
}
