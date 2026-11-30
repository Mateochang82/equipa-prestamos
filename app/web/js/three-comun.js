// Piezas compartidas por las escenas 3D: carga de Three.js local, nivel de calidad, estudio de luz
// con los tonos de marca, geometría redondeada y texturas generadas (sin descargas).
export const THREE_URL = '/vendor/three-0.180.0/three.module.min.js';
let threePromise = null;
export function cargarThree() { threePromise = threePromise || import(THREE_URL); return threePromise; }

export function crearContexto() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let gl = null;
  try { gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); } catch { gl = null; }
  return { canvas, gl };
}

// Dos niveles: «completa» y «ligera» (≤ 4 núcleos, poca memoria, pantalla estrecha o render por software).
export function nivelCalidad(gl) {
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  const software = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
  const compacta = matchMedia('(max-width: 760px)').matches;
  const modesta = software || compacta || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  return { gpu, software, modesta, nivel: modesta ? 'ligera' : 'completa', maxRatio: software ? 1 : modesta ? 1.5 : 2 };
}

export function crearRenderer(THREE, canvas, gl, calidad) {
  const r = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
  r.setClearColor(0x000000, 0);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, calidad.maxRatio));
  return r;
}

// Estudio virtual: paneles emisivos (blanco, verde azulado y ámbar) que reflejan el metal.
export function entornoEstudio(THREE, renderer, keep) {
  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(keep(new THREE.BoxGeometry(16, 10, 16)), keep(new THREE.MeshBasicMaterial({ color: 0x0d1a2e, side: THREE.BackSide }))));
  const panel = (w, h, hex, power, x, y, z) => {
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(power), side: THREE.DoubleSide })));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  };
  panel(8, 1.6, 0xffffff, 4.0, 0, 4.6, 1.5);     // caja de luz superior
  panel(1.2, 6.5, 0x8fe3dc, 2.8, -6, 0.8, 2.2);  // franja verde azulado
  panel(1.2, 6.5, 0xffb35c, 2.6, 6, 0.4, 1.6);   // franja ámbar
  panel(5, 3, 0xffffff, 1.1, 0, 0.6, 7);         // relleno frontal
  panel(6, 2.2, 0x2f7fd6, 1.4, 0, -2.6, -6);     // contraluz
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studio, 0.035).texture;
  return { env, dispose() { env.dispose(); pmrem.dispose(); } };
}

// Rectángulo redondeado extruido (las piezas de un equipo real no tienen aristas vivas).
export function cajaRedondeada(THREE, w, h, d, r, bevel = 0.02, curve = 6) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: curve });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  g.computeVertexNormals();
  return g;
}

export function texturaRadial(THREE, stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const FUENTE = '"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';

// Rectángulo redondeado en canvas 2D.
export function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
