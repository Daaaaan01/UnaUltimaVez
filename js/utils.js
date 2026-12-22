import * as THREE from 'three';

export const wait = ms => new Promise(r => setTimeout(r, ms));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Interpola 0→1 durante ms llamando fn(t) cada frame. */
export function tween(ms, fn) {
  return new Promise(res => {
    const s = performance.now();
    (function f(n) { const t = clamp((n - s) / ms); fn(t); t < 1 ? requestAnimationFrame(f) : res(); })(s);
  });
}

export function loadImage(src) {
  return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

/** Reduce la imagen a `w` px de ancho y la usa como textura NEAREST (look PS2). */
export function pixelTexture(img, w) {
  const h = Math.round(w * img.height / img.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Divide texto en líneas que quepan en maxW. */
export function wrapText(ctx, text, maxW) {
  const lines = []; let line = '';
  for (const w of text.split(' ')) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

let lastAdv = 0, lastWheel = 0, newBurst = true;
addEventListener('wheel', e => { const n = performance.now(); newBurst = n - lastWheel > 300; lastWheel = n; }, { passive: true });
/** Espera un clic / espacio / rueda (solo el inicio de cada gesto) / toque. Con auto=true avanza solo tras ms. Nunca encadena avances. */
export function waitAdvance({ auto = false, ms = 2000 } = {}) {
  return new Promise(res => {
    let done = false, t;
    const evs = ['click', 'keydown', 'wheel', 'touchend'];
    const fin = () => { if (done) return; done = true; clearTimeout(t); evs.forEach(e => removeEventListener(e, h)); lastAdv = performance.now(); res(); };
    const h = e => {
      if (e.target.closest && e.target.closest('.ui')) return;
      if (performance.now() - lastAdv < 900) return;
      if (e.type === 'keydown' && !['Space', 'Enter', 'ArrowDown'].includes(e.code)) return;
      if (e.type === 'wheel' && (e.deltaY <= 12 || !newBurst)) return;
      fin();
    };
    evs.forEach(e => addEventListener(e, h));
    if (auto) t = setTimeout(fin, ms);
  });
}

/** Rutas escritas en content.js: se prueba primero relativa a js/ (donde vive content.js, así '../assets/x.png' sube a la carpeta del proyecto) y luego relativa a index.html. */
export function assetUrls(p) {
  if (/^(https?:|data:|blob:|\/)/.test(p)) return [p];
  const a = new URL(p, import.meta.url).href, b = new URL(p, document.baseURI).href;
  return a === b ? [a] : [a, b];
}
export async function loadImageAny(p) { for (const u of assetUrls(p)) { const i = await loadImage(u); if (i) return i; } return null; }
