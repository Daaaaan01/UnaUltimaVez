import * as THREE from 'three';
import { CONTENT as C } from './content.js';
import { wrapText, lerp, ease } from './utils.js';

// =====================================================================
//  ESTILO: cartoon / anime de artista de Twitter en 2.5D
//   · Escenario 3D con sombreado "cel" (toon) + contorno de tinta
//   · Personajes y Kiara = muñecos de papel pintados a mano (capas 2D
//     separadas en profundidad → parallax al mover el mouse)
// =====================================================================
const P = Math.PI;
export const look = { x: 0, y: 0 };                   // mirada con el mouse (main.js la actualiza)
function applyLook(c, q, yaw, up, down) { c.quaternion.copy(q); c.rotateY(-look.x * yaw); c.rotateX(look.y > 0 ? look.y * up : look.y * down); }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LINE = '#3a2038';

// ---------- toon + contornos ----------
let _grad; const grad = () => _grad || (_grad = (() => {
  const c = document.createElement('canvas'); c.width = 3; c.height = 1; const x = c.getContext('2d');
  ['#8a86b4', '#cfcde6', '#ffffff'].forEach((col, i) => { x.fillStyle = col; x.fillRect(i, 0, 1, 1); });
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
})());
const T = c => new THREE.MeshToonMaterial({ color: c, gradientMap: grad() });
const OL = { t: .03, c: 0x2b2440 }, olCache = new Map();
const olMat = t => { if (!olCache.has(t)) olCache.set(t, new THREE.ShaderMaterial({ uniforms: { t: { value: t }, c: { value: new THREE.Color(OL.c) } },
  vertexShader: 'attribute vec3 onormal; uniform float t; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normalize(onormal) * t, 1.0); }',
  fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }', side: THREE.BackSide })); return olCache.get(t); };
function smoothNormals(geo) {                              // normales promediadas por posición (contorno sin huecos)
  if (geo.attributes.onormal) return; const pos = geo.attributes.position, nor = geo.attributes.normal, acc = new Map();
  const key = i => pos.getX(i).toFixed(3) + ',' + pos.getY(i).toFixed(3) + ',' + pos.getZ(i).toFixed(3);
  for (let i = 0; i < pos.count; i++) { const k = key(i), a = acc.get(k) || [0, 0, 0]; a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i); acc.set(k, a); }
  const on = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; on[i * 3] = a[0] / l; on[i * 3 + 1] = a[1] / l; on[i * 3 + 2] = a[2] / l; }
  geo.setAttribute('onormal', new THREE.BufferAttribute(on, 3));
}
function put(p, mesh, x = 0, y = 0, z = 0, t = OL.t) {
  mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; p.add(mesh);
  if (t > 0) { smoothNormals(mesh.geometry); const o = new THREE.Mesh(mesh.geometry, olMat(t)); o.raycast = () => {}; mesh.add(o); }
  return mesh;
}
const box = (p, w, h, d, c, x, y, z) => put(p, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), T(c)), x, y, z);
const cyl = (p, rt, rb, h, c, x, y, z, seg = 12) => put(p, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), T(c)), x, y, z);
const cam = fov => new THREE.PerspectiveCamera(fov, 16 / 9, 0.01, 150);
const withOL = (t, fn) => { const o = OL.t; OL.t = t; fn(); OL.t = o; };

function gradTex(...cols) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256); cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col)); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function paintTex(base, size, rep, marks) {                 // textura pintada (césped / madera)
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, size, size); marks(x, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const grassTex = rep => paintTex('#8fe07a', 256, rep, (x, s) => { for (let i = 0; i < 700; i++) { x.strokeStyle = Math.random() < .5 ? '#6fcb66' : '#b2f09a'; x.lineWidth = 2; const a = Math.random() * s, b = Math.random() * s; x.beginPath(); x.moveTo(a, b); x.lineTo(a + 3, b - 9); x.stroke(); } });
const woodTex = (base, rep, planks) => paintTex(base, 256, rep, (x, s) => { x.strokeStyle = 'rgba(90,50,30,.18)'; x.lineWidth = 2; for (let i = 0; i < 40; i++) { const y = Math.random() * s; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(s / 3, y + 6, s * .6, y - 6, s, y); x.stroke(); }
  x.strokeStyle = 'rgba(70,35,20,.5)'; x.lineWidth = 3; for (let i = 0; i < planks; i++) { x.beginPath(); x.moveTo(0, i * s / planks); x.lineTo(s, i * s / planks); x.stroke(); } });
const floorPlane = (scene, w, d, tex, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map: tex, gradientMap: grad() })); m.rotation.x = -P / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
const spritePlane = (canvas, w, h, o = {}) => {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .02, side: o.double ? THREE.DoubleSide : THREE.FrontSide, fog: o.fog !== false, depthWrite: o.depthWrite !== false }));
};

// =====================================================================
//  PINTURA 2D ESTILO ANIME (canvas): cabello, rostro, ojos grandes, ropa
// =====================================================================
const cel = (c, a = .3) => '#' + new THREE.Color(c).lerp(new THREE.Color('#5b3f8c'), a).multiplyScalar(.95).getHexString();
const lite = (c, a = .3) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), a).getHexString();
const newLayer = (w = 768, h = 1280) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function ink(x, fill, lw = 6, line = LINE) { if (fill) { x.fillStyle = fill; x.fill(); } x.strokeStyle = line; x.lineWidth = lw; x.lineJoin = 'round'; x.lineCap = 'round'; if (lw) x.stroke(); }
const sym = (x, fn) => { fn(1); x.save(); x.translate(768, 0); x.scale(-1, 1); fn(-1); x.restore(); };     // dibuja simétrico respecto a x=384
const EYE_Y = 305, EYE_DX = 96, K = 1.44 / 768;

function paintBody(s) {
  const [c, x] = newLayer(), sk = s.skin, skS = cel(sk, .35);
  const thick = (pts, w, col) => { x.lineCap = 'round'; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(...pts[0]); x.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); x.stroke(); };
  if (s.type === 'dan') {
    sym(x, () => {                                                                     // piernas y tenis
      x.beginPath(); x.moveTo(288, 790); x.lineTo(380, 790); x.lineTo(372, 1180); x.lineTo(304, 1180); x.closePath(); ink(x, s.pants, 6);
      x.fillStyle = 'rgba(80,60,160,.28)'; x.beginPath(); x.moveTo(350, 790); x.lineTo(380, 790); x.lineTo(372, 1180); x.lineTo(346, 1180); x.fill();
      x.beginPath(); x.ellipse(326, 1208, 62, 30, 0, 0, 7); ink(x, '#f6f4fb', 6); x.strokeStyle = '#b9a8d8'; x.lineWidth = 6; x.beginPath(); x.moveTo(268, 1218); x.lineTo(384, 1218); x.stroke();
      const a = [[246, 520], [206, 640], [222, 740], [292, 812]]; thick(a, 88, LINE); thick(a, 74, sk);
      x.beginPath(); x.moveTo(256, 796); x.lineTo(346, 796); x.lineTo(348, 858); x.quadraticCurveTo(304, 880, 262, 848); x.closePath(); ink(x, s.pants, 6);      // bolsillo: la mano entra   // brazo
    });
    x.beginPath(); x.rect(332, 420, 104, 96); ink(x, skS, 6);
    const torso = () => { x.beginPath(); x.moveTo(256, 474); x.quadraticCurveTo(384, 504, 512, 474); x.lineTo(486, 820); x.quadraticCurveTo(384, 848, 282, 820); x.closePath(); };
    torso(); ink(x, s.top, 6);
    x.save(); torso(); x.clip(); const g = x.createLinearGradient(384, 0, 500, 0); g.addColorStop(0, 'rgba(80,60,150,0)'); g.addColorStop(1, 'rgba(80,60,150,.3)'); x.fillStyle = g; x.fillRect(270, 470, 240, 380);
    if (!s.back) {
    x.fillStyle = s.accent; x.textAlign = 'center'; x.font = 'bold 18px "Arial Black",Impact,sans-serif'; x.fillText(s.shirtText[0], 446, 548);   // texto de la playera
    x.font = 'bold 40px "Arial Black",Impact,sans-serif'; x.fillText(s.shirtText[1], 384, 596);
    [[300, 632], [394, 632], [300, 718], [394, 718]].forEach(([px, py], i) => {            // 4 paneles
      x.fillStyle = '#16141f'; x.fillRect(px, py, 82, 76); x.fillStyle = '#f2eee6'; x.beginPath(); x.ellipse(px + 41, py + 34, 14, 18, 0, 0, 7); x.fill(); x.fillRect(px + 16, py + 54, 50, 22);
      x.fillStyle = '#16141f'; for (let k = -2; k <= 2; k++) { x.beginPath(); x.arc(px + 41 + k * 9, py + 22 - (2 - Math.abs(k)) * 2, 9, 0, 7); x.fill(); } });
    }
    x.restore(); torso(); ink(x, null, 6);
    if (!s.back) { x.beginPath(); x.ellipse(384, 480, 56, 28, 0, 0, P); ink(x, skS, 6); }                    // cuello de la playera
    sym(x, () => { const a = [[248, 506], [238, 542], [230, 584], [224, 622]]; thick(a, 108, LINE); thick(a, 96, s.top); x.strokeStyle = 'rgba(80,60,150,.22)'; x.lineWidth = 26; x.beginPath(); x.moveTo(266, 512); x.lineTo(256, 610); x.stroke(); });
  } else {                                                                              // Mía: sudadera oscura
    if (s.legs) sym(x, () => { x.beginPath(); x.moveTo(292, 920); x.lineTo(384, 920); x.lineTo(378, 1190); x.lineTo(308, 1190); x.closePath(); ink(x, '#2a2d3a', 6); x.beginPath(); x.ellipse(332, 1212, 62, 28, 0, 0, 7); ink(x, '#f3f3f6', 6); });
    sym(x, () => { const a = [[256, 530], [220, 680], [214, 800], [228, 930]]; thick(a, 84, LINE); thick(a, 70, s.top); });
    x.beginPath(); x.rect(350, 420, 68, 110); ink(x, skS, 6);
    x.beginPath(); x.moveTo(262, 500); x.quadraticCurveTo(384, 526, 506, 500); x.lineTo(528, 940); x.lineTo(240, 940); x.closePath(); ink(x, s.top, 6);
    x.save(); x.clip(); const g = x.createLinearGradient(384, 0, 520, 0); g.addColorStop(0, 'rgba(90,70,170,0)'); g.addColorStop(1, 'rgba(90,70,170,.35)'); x.fillStyle = g; x.fillRect(240, 500, 290, 440); x.restore();
    x.strokeStyle = '#c8cce6'; x.lineWidth = 6; x.beginPath(); x.moveTo(384, 548); x.lineTo(384, 940); x.stroke();
    x.beginPath(); x.ellipse(384, 506, 80, 40, 0, 0, P); ink(x, cel(s.top, .1), 6); x.beginPath(); x.ellipse(384, 490, 52, 22, 0, 0, P); ink(x, skS, 5);
    if (s.legs) sym(x, () => { x.beginPath(); x.arc(226, 952, 27, 0, 7); ink(x, sk, 6); });
    [-1, 1].forEach(k => { x.strokeStyle = '#e8eaff'; x.lineWidth = 5; x.beginPath(); x.moveTo(384 + k * 26, 540); x.lineTo(384 + k * 32, 660); x.stroke(); x.beginPath(); x.arc(384 + k * 32, 668, 8, 0, 7); ink(x, '#e8eaff', 3); });
  }
  return c;
}
function paintFace(s) {
  const [c, x] = newLayer(), sk = s.skin, skS = cel(sk, .35);
  sym(x, () => { x.beginPath(); x.ellipse(238, 300, 24, 40, .15, 0, 7); ink(x, sk, 5); x.beginPath(); x.ellipse(241, 302, 10, 20, .15, 0, 7); x.fillStyle = skS; x.fill(); });
  const face = () => { x.beginPath();
    if (s.chad) { x.moveTo(246, 240); x.bezierCurveTo(246, 150, 310, 105, 384, 105); x.bezierCurveTo(458, 105, 522, 150, 522, 240); x.lineTo(527, 334); x.lineTo(509, 422); x.lineTo(452, 474); x.lineTo(316, 474); x.lineTo(259, 422); x.lineTo(241, 334); x.closePath(); }      // mandíbula cuadrada
    else { x.moveTo(240, 250); x.bezierCurveTo(240, 150, 310, 105, 384, 105); x.bezierCurveTo(458, 105, 528, 150, 528, 250); x.bezierCurveTo(528, 340, 490, 420, 420, 462); x.quadraticCurveTo(384, 478, 348, 462); x.bezierCurveTo(278, 420, 240, 340, 240, 250); x.closePath(); } };
  face(); x.fillStyle = sk; x.fill();
  x.save(); face(); x.clip();
  let g = x.createLinearGradient(384, 0, 528, 0); g.addColorStop(0, 'rgba(90,60,150,0)'); g.addColorStop(1, 'rgba(90,60,150,.3)'); x.fillStyle = g; x.fillRect(384, 90, 160, 400);
  x.fillStyle = 'rgba(90,60,150,.2)'; x.beginPath(); x.ellipse(384, 505, 160, 60, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(90,60,150,.24)'; x.fillRect(230, 100, 320, 92);                      // sombra del flequillo
  x.globalAlpha = s.blushA ?? 1; [300, 468].forEach(px => { g = x.createRadialGradient(px, 398, 4, px, 398, 52); g.addColorStop(0, s.blush + 'cc'); g.addColorStop(1, s.blush + '00'); x.fillStyle = g; x.beginPath(); x.ellipse(px, 398, 56, 34, 0, 0, 7); x.fill(); });
  x.globalAlpha = 1;
  if (s.chad) {                                                                           // pómulos marcados, mejillas hundidas, barba de 3 días
    x.fillStyle = 'rgba(90,60,150,.15)'; [[290, 392, 48, 30, .5], [478, 392, 48, 30, -.5]].forEach(([cx, cy, rx, ry, r]) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, r, 0, 7); x.fill(); });
    g = x.createLinearGradient(0, 376, 0, 480); g.addColorStop(0, 'rgba(50,34,64,0)'); g.addColorStop(1, 'rgba(50,34,64,.38)'); x.fillStyle = g; x.fillRect(230, 376, 310, 110);
    g = x.createLinearGradient(0, 372, 0, 450); g.addColorStop(0, 'rgba(40,28,54,0)'); g.addColorStop(1, 'rgba(40,28,54,.2)'); x.fillStyle = g; x.fillRect(250, 372, 270, 110);
    for (let i = 0; i < 320; i++) { x.fillStyle = `rgba(30,22,40,${.18 + Math.random() * .25})`; x.fillRect(255 + Math.random() * 260, 388 + Math.random() * 88, 2.2, 2.2); }
    x.fillStyle = 'rgba(90,60,150,.3)'; x.fillRect(230, 192, 320, 22);                    // arco superciliar marcado
  }
  x.restore(); face(); ink(x, null, 6);
  if (s.chad) { x.strokeStyle = cel(sk, .8); x.lineWidth = 5; x.beginPath(); x.moveTo(384, 448); x.lineTo(384, 466); x.stroke(); }   // hendidura en la barbilla
  x.strokeStyle = cel(sk, .85); x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(378, 374); x.quadraticCurveTo(385, 382, 394, 376); x.stroke();   // nariz
  x.strokeStyle = '#7a3a44'; x.lineWidth = 6; x.beginPath();
  if (s.chad) { x.moveTo(350, 432); x.quadraticCurveTo(392, 442, 422, 418); x.lineTo(430, 410); }        // sonrisa de lado, segura
  else if (s.smile) { x.moveTo(348, 416); x.quadraticCurveTo(384, 468, 420, 416); x.quadraticCurveTo(384, 426, 348, 416); }
  else { x.moveTo(360, 424); x.quadraticCurveTo(384, s.type === 'mia' ? 436 : 442, 410, 424); } x.stroke(); if (s.smile) { x.fillStyle = '#c9525f'; x.fill(); }      // boca
  if (s.type === 'mia' && !s.smile) { x.fillStyle = '#f08a96'; x.beginPath(); x.ellipse(384, 432, 12, 5, 0, 0, 7); x.fill(); }
  sym(x, () => { x.strokeStyle = s.hair; x.lineWidth = s.browW; x.lineCap = 'round'; x.beginPath(); if (s.chad) { x.moveTo(256, 250); x.quadraticCurveTo(302, 234, 350, 256); } else { x.moveTo(262, s.type === 'mia' ? 244 : 246); x.quadraticCurveTo(300, 226, 344, 240); } x.stroke(); });
  if (s.freckles) { x.save(); face(); x.clip(); for (let i = 0; i < 46; i++) { const sd = Math.random() < .5 ? -1 : 1, fx = 384 + sd * (22 + Math.random() * 90), fy = 350 + Math.random() * 50; x.fillStyle = 'rgba(176,96,76,.6)'; x.beginPath(); x.arc(fx, fy, 2 + Math.random() * 2.4, 0, 7); x.fill(); } x.restore(); }
  if (s.ring) { x.strokeStyle = LINE; x.lineWidth = 8; x.beginPath(); x.arc(384, 388, 11, .1, P - .1); x.stroke(); x.strokeStyle = '#e6ebf7'; x.lineWidth = 4; x.beginPath(); x.arc(384, 388, 11, .1, P - .1); x.stroke(); }
  return c;
}
function paintEye(s, open) {
  const [c, x] = newLayer(1024, 1024), up = (t) => { x.moveTo(160, 560); if (s.chad) x.bezierCurveTo(300, 430, 640, 400, 870, 540); else x.bezierCurveTo(300, 300, 640, 250, 870, 540); }, hy = s.chad ? 90 : 0;
  x.lineCap = x.lineJoin = 'round';
  if (open) {
    const shape = () => { x.beginPath(); up(); x.bezierCurveTo(760, 720, 380, 740, 160, 560); x.closePath(); };
    shape(); x.fillStyle = '#fffdfb'; x.fill();
    x.save(); shape(); x.clip();
    x.fillStyle = 'rgba(120,100,170,.28)'; x.fillRect(100, 250, 840, 130);
    const g = x.createLinearGradient(0, 290, 0, 760); g.addColorStop(0, hex(s.eye, .38)); g.addColorStop(.5, s.eye); g.addColorStop(1, lite(s.eye, .55));
    x.fillStyle = g; x.beginPath(); x.ellipse(545, 520, 192, 236, 0, 0, 7); x.fill();
    x.strokeStyle = hex(s.eye, .25); x.lineWidth = 12; x.stroke();
    x.fillStyle = '#120a10'; x.beginPath(); x.ellipse(545, 520, 82, 104, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,235,190,.5)'; x.lineWidth = 16; x.beginPath(); x.arc(545, 520, 150, .5, 2.6); x.stroke();            // reflejo inferior
    x.fillStyle = 'rgba(30,18,40,.35)'; x.beginPath(); x.ellipse(545, 330, 200, 84, 0, 0, 7); x.fill();                              // sombra del párpado
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(468, 424 + hy, 54, 64, -.3, 0, 7); x.fill(); x.beginPath(); x.arc(626, 650, 26, 0, 7); x.fill(); x.beginPath(); x.arc(596, 476 + hy, 12, 0, 7); x.fill();
    x.restore();
    x.strokeStyle = 'rgba(80,50,70,.55)'; x.lineWidth = 8; x.beginPath(); x.moveTo(235, 440 + hy); x.bezierCurveTo(360, 300 + hy, 640, 270 + hy, 800, 420 + hy); x.stroke();     // pliegue
    x.strokeStyle = '#2a1626'; x.lineWidth = 30; x.beginPath(); up(); x.stroke();                                                   // pestañas superiores
    x.lineWidth = 12; x.beginPath(); x.moveTo(160, 560); x.bezierCurveTo(130, 540, 110, 520, s.type === 'mia' ? 80 : 104, s.type === 'mia' ? 450 : 490); x.stroke();     // aleta
    if (s.type === 'mia') for (let i = 0; i < 3; i++) { x.lineWidth = 9; x.beginPath(); x.moveTo(210 + i * 70, 440 - i * 36); x.quadraticCurveTo(170 + i * 70, 400 - i * 44, 150 + i * 72, 380 - i * 50); x.stroke(); }
    x.lineWidth = 8; x.beginPath(); x.moveTo(170, 575); x.bezierCurveTo(300, 690, 420, 720, 520, 718); x.stroke();                      // pestañas inferiores
  } else {
    x.strokeStyle = '#2a1626'; x.lineWidth = 26; x.beginPath(); x.moveTo(170, 540); x.bezierCurveTo(360, 650, 700, 650, 860, 540); x.stroke();
    x.lineWidth = 12; x.beginPath(); x.moveTo(170, 540); x.quadraticCurveTo(110, 520, s.type === 'mia' ? 84 : 110, 470); x.stroke();
  }
  return c;
}
const hex = (c, f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString();

function hairBack(s) {
  const [c, x] = newLayer();
  x.beginPath();
  if (s.type === 'dan') { x.moveTo(384, 80); x.bezierCurveTo(250, 70, 190, 170, 196, 290); x.bezierCurveTo(200, 360, 230, 420, 300, 444); x.lineTo(468, 444); x.bezierCurveTo(538, 420, 568, 360, 572, 290); x.bezierCurveTo(578, 170, 518, 70, 384, 80); }
  else { x.moveTo(384, 80); x.bezierCurveTo(236, 70, 168, 200, 178, 430); x.bezierCurveTo(186, 620, 170, 790, 190, 950); x.lineTo(578, 950); x.bezierCurveTo(598, 790, 582, 620, 590, 430); x.bezierCurveTo(600, 200, 532, 70, 384, 80); }
  x.closePath(); ink(x, s.hair, 6); return c;
}
function hairFront(s) {
  const [c, x] = newLayer(), mia = s.type === 'mia';
  const lock = () => {
    x.beginPath(); x.moveTo(384, 90);
    if (!mia) { x.bezierCurveTo(310, 86, 236, 120, 222, 212); x.bezierCurveTo(214, 262, 214, 318, 226, 362); x.bezierCurveTo(236, 334, 246, 306, 252, 280); x.lineTo(262, 240); x.quadraticCurveTo(278, 232, 288, 224); x.lineTo(298, 222); x.quadraticCurveTo(318, 216, 326, 208); x.lineTo(338, 205); x.quadraticCurveTo(366, 170, 384, 100); }
    else { x.bezierCurveTo(300, 86, 230, 118, 216, 216); x.bezierCurveTo(206, 300, 204, 420, 210, 540); x.bezierCurveTo(214, 640, 204, 720, 214, 810); x.lineTo(268, 800); x.bezierCurveTo(262, 690, 262, 600, 258, 520); x.bezierCurveTo(252, 440, 246, 380, 246, 330); x.bezierCurveTo(248, 282, 262, 252, 292, 232); x.bezierCurveTo(326, 216, 366, 196, 384, 90); }
    x.closePath();
  };
  sym(x, () => {
    lock(); x.fillStyle = s.hair; x.fill();
    x.save(); lock(); x.clip();
    x.strokeStyle = s.hairHi; x.globalAlpha = .55; x.lineWidth = 18; x.lineCap = 'round'; x.beginPath(); x.moveTo(238, 176); x.quadraticCurveTo(300, 124, 364, 132); x.stroke();
    x.globalAlpha = .3; x.lineWidth = 7; x.beginPath(); x.moveTo(236, 222); x.quadraticCurveTo(300, 168, 356, 176); x.stroke();
    x.globalAlpha = .22; x.lineWidth = 4; x.strokeStyle = '#fff';
    [[378, 110, 338, 205], [372, 120, 298, 222], [360, 112, 262, 240], [230, 240, 222, 360]].forEach(([a, b, c2, d]) => { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo((a + c2) / 2 - 18, (b + d) / 2, c2, d); x.stroke(); });
    if (mia) { x.beginPath(); x.moveTo(226, 400); x.quadraticCurveTo(236, 560, 224, 780); x.stroke(); }
    x.restore(); lock(); ink(x, null, 6);
  });
  return c;
}
export function paintLayers(s) { return { back: hairBack(s), body: paintBody(s), face: paintFace(s), front: hairFront(s), eyeOpen: paintEye(s, true), eyeClosed: paintEye(s, false) }; }
function paintLayersBack(s) {
  const [fc, x] = newLayer(), [bc] = newLayer(), [frc] = newLayer();
  sym(x, () => { x.beginPath(); x.ellipse(236, 306, 24, 40, .15, 0, 7); ink(x, s.skin, 5); });
  const head = () => { x.beginPath(); x.moveTo(384, 82); x.bezierCurveTo(248, 72, 188, 172, 194, 292); x.bezierCurveTo(198, 362, 232, 424, 300, 448); x.lineTo(468, 448); x.bezierCurveTo(536, 424, 570, 362, 574, 292); x.bezierCurveTo(580, 172, 520, 72, 384, 82); x.closePath(); };
  head(); ink(x, s.hair, 6);
  x.save(); head(); x.clip(); x.strokeStyle = s.hairHi; x.lineCap = 'round'; x.globalAlpha = .5; x.lineWidth = 18; x.beginPath(); x.moveTo(250, 170); x.quadraticCurveTo(384, 118, 520, 170); x.stroke();
  x.globalAlpha = .2; x.strokeStyle = '#fff'; x.lineWidth = 4; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(384, 90); x.quadraticCurveTo(384 + (i - 4) * 40, 260, 384 + (i - 4) * 36, 440); x.stroke(); }
  x.restore(); head(); ink(x, null, 6);
  return { back: bc, body: paintBody({ ...s, back: true }), face: fc, front: frc };
}
export const danSpec = () => { const d = C.characters.dan; return { type: 'dan', skin: d.skin, hair: d.hair, hairHi: '#8a92d0', eye: d.eye, top: d.shirt, pants: d.pants, accent: d.shirtAccent, shirtText: d.shirtText, blush: '#e08a78', blushA: 0, browW: 24, chad: true }; };
const miaSpec = () => { const m = C.characters.mia; return { type: 'mia', skin: m.skin, hair: m.hair, hairHi: '#7a88d8', eye: m.eye, top: m.top, blush: '#ff7f98', browW: 9, freckles: m.freckles, ring: m.septumRing }; };

/** Retrato dibujado de Mía (post del feed y avatar del chat). */
export function miaPortrait(w = 512, h = 640) {
  const L = paintLayers(miaSpec()), out = document.createElement('canvas'); out.width = w; out.height = h; const x = out.getContext('2d');
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#b9c6ff'); g.addColorStop(1, '#ffd9bf'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(255,255,255,${.12 + Math.random() * .18})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 14 + Math.random() * 40, 0, 7); x.fill(); }
  const sc = w / 640; x.save(); x.scale(sc, sc); x.translate(-24, -30); x.translate(384, 300); x.rotate(.09); x.translate(-384, -300);
  x.drawImage(L.back, 0, 0); x.drawImage(L.body, 0, 0); x.drawImage(L.face, 0, 0);
  [-1, 1].forEach(k => { x.save(); x.translate(384 + k * EYE_DX, EYE_Y); x.scale(-k, 1); x.drawImage(L.eyeOpen, -88, -88, 176, 176); x.restore(); });
  x.drawImage(L.front, 0, 0); x.restore();
  return out;
}

// =====================================================================
//  DAN: muñeco de papel 2.5D (capas a distintas profundidades)
// =====================================================================
function makeSprite(spec, o = {}) {
  const L = o.back ? paintLayersBack(spec) : paintLayers(spec), SW = 1.44, SH = 2.4, pivotY = (1280 - 440) * K, tint = o.tint || '#fff4e6';
  const root = new THREE.Group(), body = spritePlane(L.body, SW, SH); body.position.y = SH / 2; root.add(body);
  const head = new THREE.Group(); head.position.set(0, pivotY, 0); root.add(head);
  const lay = (cv, z) => { const m = spritePlane(cv, SW, SH); m.position.set(0, SH / 2 - pivotY, z); head.add(m); return m; };
  const back = lay(L.back, -.07), face = lay(L.face, .05), front = lay(L.front, .12);
  let eyes = [], tO, tC;
  if (!o.back) {
    tO = new THREE.CanvasTexture(L.eyeOpen); tC = new THREE.CanvasTexture(L.eyeClosed); [tO, tC].forEach(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
    eyes = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.33, .33), new THREE.MeshBasicMaterial({ map: tO, transparent: true, alphaTest: .02, side: THREE.DoubleSide }));
      m.position.set(s * EYE_DX * K, (1280 - EYE_Y) * K - pivotY, .085); m.scale.x = -s; head.add(m); return m; });
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.55, 24), new THREE.MeshBasicMaterial({ color: 0x2a2a5a, transparent: true, opacity: .28 })); shadow.rotation.x = -P / 2; shadow.position.y = .02; shadow.scale.y = .6; root.add(shadow);
  const mats = [body, back, face, front, ...eyes].map(m => m.material); mats.forEach(m => m.color.set(tint));
  return { group: root, eyeMesh: eyes[1], setOpacity(v) { mats.forEach(m => { m.opacity = v; }); shadow.material.opacity = .28 * v; }, update(t) {
    head.position.y = pivotY + Math.sin(t * 1.5) * .006; head.rotation.z = Math.sin(t * .6) * .012; body.scale.x = 1 + Math.sin(t * 1.5) * .003;
    back.position.x = -look.x * .014; face.position.x = look.x * .004; front.position.x = look.x * .014;
    if (eyes.length) { const b = (t % 4.2) < .14; eyes.forEach((e, i) => { e.material.map = b ? tC : tO; e.position.x = (i ? 1 : -1) * EYE_DX * K + look.x * .008; }); }
  } };
}
export const makeDan = () => makeSprite(danSpec());
export const makeDanBack = () => makeSprite(danSpec(), { back: true });
export const makeMia = () => makeSprite({ ...miaSpec(), smile: true, legs: true }, { tint: '#fff8f0' });

// =====================================================================
//  KIARA: golden retriever 2.5D (cola, cuerpo, cabeza y orejas separadas)
// =====================================================================
function paintKiara() {
  const gold = '#f4b84f', light = '#ffe2a6', dark = '#d99a35', line = '#5a331a';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const [tail, t] = mk(640, 640); t.beginPath(); t.moveTo(430, 560); t.bezierCurveTo(580, 560, 620, 440, 570, 340); t.bezierCurveTo(548, 420, 500, 480, 410, 500); t.closePath(); ink(t, gold, 8, line);
  t.strokeStyle = dark; t.lineWidth = 6; [[520, 470, 566, 440], [500, 500, 560, 480]].forEach(([a, b, c2, d]) => { t.beginPath(); t.moveTo(a, b); t.lineTo(c2, d); t.stroke(); });
  const [body, b] = mk(640, 640);
  [[190, 530, 108, 96], [450, 530, 108, 96]].forEach(([cx, cy, rx, ry]) => { b.beginPath(); b.ellipse(cx, cy, rx, ry, 0, 0, 7); ink(b, gold, 8, line); });
  b.beginPath(); b.ellipse(320, 470, 142, 172, 0, 0, 7); ink(b, gold, 8, line);
  b.beginPath(); b.ellipse(320, 480, 88, 112, 0, 0, 7); b.fillStyle = light; b.fill();
  [[270], [370]].forEach(([cx]) => { b.beginPath(); b.roundRect(cx - 32, 500, 64, 112, 28); ink(b, gold, 8, line); b.beginPath(); b.ellipse(cx, 612, 44, 24, 0, 0, 7); ink(b, light, 7, line); b.strokeStyle = line; b.lineWidth = 4; [-12, 12].forEach(d => { b.beginPath(); b.moveTo(cx + d, 600); b.lineTo(cx + d, 620); b.stroke(); }); });
  b.strokeStyle = line; b.lineWidth = 30; b.lineCap = 'round'; b.beginPath(); b.moveTo(212, 376); b.quadraticCurveTo(320, 430, 428, 376); b.stroke(); b.strokeStyle = '#ec4a62'; b.lineWidth = 20; b.stroke();
  b.beginPath(); b.arc(320, 420, 16, 0, 7); ink(b, '#ffd24a', 5, line);
  const [head, h] = mk(640, 640);
  h.beginPath(); h.moveTo(180, 250); h.bezierCurveTo(180, 150, 250, 100, 320, 100); h.bezierCurveTo(390, 100, 460, 150, 460, 250); h.bezierCurveTo(460, 330, 400, 380, 320, 380); h.bezierCurveTo(240, 380, 180, 330, 180, 250); h.closePath(); ink(h, gold, 8, line);
  h.fillStyle = 'rgba(190,120,40,.25)'; h.beginPath(); h.ellipse(320, 130, 90, 26, 0, 0, 7); h.fill();
  h.beginPath(); h.ellipse(320, 305, 92, 68, 0, 0, 7); ink(h, light, 7, line);
  h.beginPath(); h.moveTo(296, 262); h.quadraticCurveTo(320, 250, 344, 262); h.quadraticCurveTo(344, 286, 320, 292); h.quadraticCurveTo(296, 286, 296, 262); ink(h, '#3b2a2a', 5, line);
  h.strokeStyle = line; h.lineWidth = 6; h.beginPath(); h.moveTo(320, 292); h.lineTo(320, 314); h.moveTo(320, 314); h.quadraticCurveTo(292, 342, 262, 316); h.moveTo(320, 314); h.quadraticCurveTo(348, 342, 378, 316); h.stroke();
  h.beginPath(); h.ellipse(320, 344, 22, 28, 0, 0, 7); ink(h, '#ff8fa3', 5, line); h.beginPath(); h.moveTo(320, 332); h.lineTo(320, 358); h.stroke();
  [[255], [385]].forEach(([ex]) => { h.beginPath(); h.ellipse(ex, 226, 25, 32, 0, 0, 7); ink(h, '#2b1a12', 5, line); h.fillStyle = '#fff'; h.beginPath(); h.arc(ex - 7, 214, 10, 0, 7); h.fill(); h.beginPath(); h.arc(ex + 8, 238, 5, 0, 7); h.fill();
    h.strokeStyle = dark; h.lineWidth = 7; h.lineCap = 'round'; h.beginPath(); h.moveTo(ex - 22, 180); h.quadraticCurveTo(ex, 168, ex + 22, 182); h.stroke(); });
  [[222, 300], [418, 300]].forEach(([cx, cy]) => { const g = h.createRadialGradient(cx, cy, 2, cx, cy, 36); g.addColorStop(0, 'rgba(255,120,140,.5)'); g.addColorStop(1, 'rgba(255,120,140,0)'); h.fillStyle = g; h.beginPath(); h.arc(cx, cy, 36, 0, 7); h.fill(); });
  const [ear, e] = mk(256, 300); e.beginPath(); e.moveTo(128, 14); e.bezierCurveTo(40, 14, 10, 120, 30, 230); e.bezierCurveTo(60, 290, 160, 290, 200, 220); e.bezierCurveTo(232, 140, 204, 14, 128, 14); e.closePath(); ink(e, dark, 8, line);
  e.fillStyle = 'rgba(120,60,20,.25)'; e.beginPath(); e.ellipse(150, 180, 40, 90, .2, 0, 7); e.fill();
  return { tail, body, head, ear };
}
function makeKiara() {
  const L = paintKiara(), S = 1.6, k = S / 640, g = new THREE.Group();
  const tailG = new THREE.Group(); tailG.position.set((430 - 320) * k, (640 - 545) * k, -.05); const tail = spritePlane(L.tail, S, S); tail.position.set((320 - 430) * k, -(320 - 545) * k, 0); tailG.add(tail); g.add(tailG);
  const body = spritePlane(L.body, S, S); body.position.set(0, S / 2, 0); g.add(body);
  const headG = new THREE.Group(); headG.position.set(0, S / 2, .06); g.add(headG);
  const head = spritePlane(L.head, S, S); headG.add(head);
  const ears = [-1, 1].map(s => { const eg = new THREE.Group(); eg.position.set(s * 112 * k, (320 - 170) * k, -.03); const m = spritePlane(L.ear, 256 * k, 300 * k, { double: true }); m.geometry.translate(0, -150 * k, 0); m.scale.x = s; eg.add(m); headG.add(eg); return eg; });
  return { group: g, tailG, headG, ears, body };
}

// =====================================================================
//  ESCENA 1/2: EXTERIOR — composición de "El Diario de Noa":
//  casa blanca de columnas lejos al fondo, césped con sombras de árboles,
//  robles enormes, cobertizo con tractor, cielo azul; el personaje al frente
// =====================================================================
function treeBlobs(c, x, n, w, h, rows) {
  const pal = ['#2c6a35', '#367a40', '#2a5f31', '#3f8a49', '#2f7338'];
  for (let i = 0; i < n; i++) { const cx = Math.random() * w, cy = rows(Math.random()) * h, r = 60 + Math.random() * 80; x.beginPath(); x.arc(cx, cy, r, 0, 7); ink(x, pal[i % 5], 6, '#1f3a26'); }
  x.fillStyle = 'rgba(200,240,150,.22)'; for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(Math.random() * w, Math.random() * h * .6, 20 + Math.random() * 40, 0, 7); x.fill(); }
}
function canopySprite() { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); treeBlobs(c, x, 70, 1024, 512, r => r * .62); return c; }
function oakSprite() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 760; const x = c.getContext('2d');
  x.beginPath(); x.moveTo(270, 760); x.bezierCurveTo(290, 600, 280, 500, 240, 400); x.lineTo(280, 380); x.bezierCurveTo(300, 450, 330, 490, 340, 540); x.bezierCurveTo(380, 470, 420, 420, 470, 380); x.lineTo(495, 405); x.bezierCurveTo(430, 460, 390, 540, 380, 610); x.bezierCurveTo(376, 680, 386, 720, 400, 760); x.closePath(); ink(x, '#6f4a30', 8, LINE);
  treeBlobs(c, x, 34, 640, 460, r => .06 + r * .6); return c;
}
function pineSprite() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#5a3b26'; x.fillRect(118, 420, 20, 92);
  for (let i = 0; i < 6; i++) { const y = 400 - i * 66, w = 110 - i * 14; x.beginPath(); x.moveTo(128, y - 90); x.lineTo(128 + w, y); x.lineTo(128 - w, y); x.closePath(); ink(x, i % 2 ? '#2f6a3a' : '#28592f', 6, '#1f3a26'); }
  return c;
}
function balustrade() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#fbfbf8'; x.strokeStyle = '#bdbdb4'; x.lineWidth = 3;
  [[2, 12], [50, 10]].forEach(([y, h]) => { x.fillRect(0, y, 1024, h); x.strokeRect(0, y, 1024, h); });
  for (let px = 6; px < 1024; px += 26) { x.fillRect(px, 12, 11, 40); x.strokeRect(px, 12, 11, 40); } return c;
}
function shadowBlob() { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, 'rgba(15,45,20,.55)'); g.addColorStop(.7, 'rgba(15,45,20,.35)'); g.addColorStop(1, 'rgba(15,45,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return c; }
function cloudSprite() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  [[150, 160, 70], [230, 120, 90], [320, 140, 80], [390, 170, 60], [260, 180, 70]].forEach(([cx, cy, r]) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = '#ffffff'; x.fill(); });
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(170,200,240,.5)'; x.fillRect(0, 190, 512, 80); return c;
}

function buildHouse(scene) {
  const g = new THREE.Group(); g.position.set(5, 0, -27.6); scene.add(g);
  const win = (x, y, w, h, shut) => withOL(0, () => {
    box(g, w + .25, h + .25, .08, '#ffffff', x, y, 4.0); box(g, w, h, .1, '#8fa6c4', x, y, 4.04); box(g, .07, h, .12, '#ffffff', x, y, 4.06); box(g, w, .07, .12, '#ffffff', x, y, 4.06);
    if (shut) { box(g, .6, h, .1, '#26397a', x - w / 2 - .45, y, 4.04); box(g, .6, h, .1, '#26397a', x + w / 2 + .45, y, 4.04); } });
  OL.t = .09;
  box(g, 18, 9.4, 8, '#f3f0e8', 0, 4.7, 0);
  const roof = put(g, new THREE.Mesh(new THREE.ConeGeometry(1, 3.6, 4), T('#8f5c3a')), 0, 11.2, 0); roof.rotation.y = P / 4; roof.scale.set(14.8, 1, 6.5);
  box(g, 1.2, 3.4, 1.2, '#a24b3a', -6.2, 11.2, -.5); box(g, 1.2, 3.4, 1.2, '#a24b3a', 6.2, 11.2, -.5);
  [[-4.6, 2.4], [0, 3.4], [4.6, 2.4]].forEach(([x, w]) => {                                                          // buhardillas
    box(g, w, 2.4, 2.6, '#ffffff', x, 10.9, 3.3);
    const d = put(g, new THREE.Mesh(new THREE.ConeGeometry(1, 1.8, 4), T('#8f5c3a')), x, 12.9, 3.3); d.rotation.y = P / 4; d.scale.set((w / 2 + .25) / .707, 1, 1.75 / .707);
    withOL(0, () => box(g, w * .5, 1.2, .08, '#26397a', x, 10.9, 4.62)); });
  box(g, 19, .5, 4.8, '#f6f4ee', 0, 9.2, 6.2);                                                                    // techo del pórtico
  const bal = spritePlane(balustrade(), 19, 1.1); bal.position.set(0, 9.95, 8.5); g.add(bal);
  [-8.6, -2.9, 2.9, 8.6].forEach(x => box(g, .8, 9, .8, '#fbfbf8', x, 4.5, 8.2));                                // columnas cuadradas
  box(g, 19, .4, 5, '#d8d3c6', 0, .2, 6.1);
  box(g, 1.8, 3.6, .15, '#7a3326', 0, 1.9, 4.05); withOL(0, () => { box(g, 2.8, .3, .1, '#ffffff', 0, 3.8, 4.1); [-1.8, 1.8].forEach(x => box(g, .25, .4, .2, '#222', x, 2.8, 4.2)); });
  [0, 1, 2].forEach(i => box(g, 3.4 + i * .6, .22, .8, '#9a4a3a', 0, .12 + i * .1, 4.6 + (2 - i) * .0 + i * -.0 + 0.4 * (2 - i) + 3.0 - 1.0 * 0));
  win(-5.6, 2.2, 1.5, 3, true); win(5.0, 2.2, 1.5, 3, true); win(7.4, 2.2, 1.5, 3, false); win(-8, 2.2, 1.2, 3, false);
  [-6.6, -2.2, 2.2, 6.6].forEach(x => win(x, 6.2, 1.4, 2.6, false));
  box(g, 6, 5.2, 6, '#f3f0e8', 12, 2.6, -.5);                                                                        // ala derecha con porche
  box(g, 7, .3, 4, '#f6f4ee', 12, 5.2, 4.2); [9.3, 11, 12.7, 14.4].forEach(x => cyl(g, .14, .14, 4.8, '#fbfbf8', x, 2.6, 5.8, 10));
  const bal2 = spritePlane(balustrade(), 7, 1.0); bal2.position.set(12, 5.9, 6.1); g.add(bal2);
  withOL(.05, () => { for (let x = -8; x <= 8; x += 2) { const m = put(g, new THREE.Mesh(new THREE.DodecahedronGeometry(.8, 0), T('#2f7a3a')), x, .6, 9); m.scale.y = .7; } });
}

export function createExterior() {
  const scene = new THREE.Scene(); scene.background = gradTex('#2e78d6', '#8fc1ee', '#d6e9f7'); scene.fog = new THREE.FogExp2(0xcfe3f2, .007);
  const camera = cam(32);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8cc070, 1.9));
  const sun = new THREE.DirectionalLight(0xfff4e0, 3.0); sun.position.set(-14, 18, 10); scene.add(sun);
  floorPlane(scene, 300, 300, grassTex(60), 0, 0, 0);
  buildHouse(scene);

  // sombras de los árboles sobre el césped (pintadas)
  const sh = shadowBlob();
  [[14, 6, 26, 8, .1], [2, -4, 20, 6, -.05], [-4, 12, 12, 7, .2], [24, -6, 22, 10, 0], [-10, -2, 16, 6, .15]].forEach(([x, z, w, d, r]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false })); m.rotation.set(-P / 2, 0, r); m.position.set(x, .04, z); scene.add(m); });

  // árboles: copa enorme arriba a la izquierda, robles a ambos lados, pinos y cobertizo al fondo
  const canopy = spritePlane(canopySprite(), 15, 7.5); canopy.position.set(-7.5, 5.6, 3.2); scene.add(canopy);
  const oak = oakSprite();
  [[24, -26, 4.2], [-2, -34, 3.6], [34, -22, 4.6], [-26, -30, 3.8], [18, -10, 1.6]].forEach(([x, z, sc]) => { const m = spritePlane(oak, 5.5 * sc, 6.5 * sc); m.position.set(x, 3.25 * sc, z); scene.add(m); });
  const pine = pineSprite(); for (let i = 0; i < 9; i++) { const m = spritePlane(pine, 5, 10); m.position.set(-34 + i * 3.4, 5, -34 - (i % 3) * 3); scene.add(m); }
  withOL(.06, () => { const barn = new THREE.Group(); barn.position.set(-30, 0, -18); scene.add(barn); box(barn, 6, 3.2, 4, '#6b4a35', 0, 1.6, 0); box(barn, 7, .3, 5, '#9aa3ad', 0, 3.4, 0);
    const tr = new THREE.Group(); tr.position.set(-23, 0, -14); scene.add(tr); box(tr, 2, 1.1, 1.2, '#c4332a', 0, 1.1, 0); box(tr, .9, 1, 1, '#c4332a', .7, 1.8, 0); [[-.7, .6], [.8, .45]].forEach(([x, r]) => cyl(tr, r, r, .4, '#222', x, r, .7, 14)); });
  const cl = cloudSprite(), clouds = new THREE.Group(); scene.add(clouds);
  for (let i = 0; i < 4; i++) { const m = spritePlane(cl, 22, 11, { fog: false }); m.position.set(-60 + i * 40, 22 + (i % 2) * 6, -70); clouds.add(m); }

  const dan = makeDan(); dan.group.position.set(-.2, 0, 9); scene.add(dan.group);
  const camA = V(.4, 1.35, 12.4), lookA = V(.6, 4.1, -27);
  dan.group.rotation.y = Math.atan2(camA.x - -.2, camA.z - 9);
  const eye = new THREE.Vector3(), camB = new THREE.Vector3(), fwd = new THREE.Vector3(), q = new THREE.Quaternion(), lk = new THREE.Vector3();
  return { scene, camera, dan, dolly: -1, staticShadows: true,
    update(t) {
      clouds.children.forEach((c, i) => { c.position.x += .006 * (1 + i % 3); if (c.position.x > 90) c.position.x = -90; });
      dan.update(t);
      if (this.dolly < 0) {
        camera.position.set(camA.x + Math.sin(t * .3) * .12 + look.x * .35, camA.y + Math.sin(t * .5) * .02 + look.y * .1, camA.z); camera.lookAt(lookA); camera.fov = 32; camera.updateProjectionMatrix();
        camera.rotateY(-look.x * .18); camera.rotateX(look.y * .1);
      }
    },
    setDolly(p, t) {
      this.dolly = p; dan.group.updateMatrixWorld(true);
      dan.eyeMesh.getWorldPosition(eye); dan.group.getWorldQuaternion(q); fwd.set(0, 0, 1).applyQuaternion(q); camB.copy(eye).addScaledVector(fwd, .25);
      const e = Math.pow(p, 2.2);
      camera.position.lerpVectors(camA, camB, e); camera.position.y += Math.sin(t * 2.2) * .02 * (1 - e); camera.position.x += Math.sin(t * 1.3) * .015 * (1 - e);
      lk.lerpVectors(lookA, eye, Math.min(1, p * 1.6)); camera.lookAt(lk);
      camera.fov = lerp(32, 30, e); camera.updateProjectionMatrix();
      camera.rotateY(-look.x * .2 * (1 - e)); camera.rotateX(look.y * .12 * (1 - e));
    } };
}

// =====================================================================
//  ESCENAS 3/5: ESPACIO MENTAL (partículas suaves pastel)
// =====================================================================
export function createMind() {
  const scene = new THREE.Scene(); scene.background = gradTex('#05070f', '#16233d');
  const camera = cam(60); camera.position.set(0, 0, 6);
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const n = 260, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), pal = ['#cfe3ff', '#9ad7ff', '#ffe3a8', '#ffffff'].map(c => new THREE.Color(c));
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - .5) * 24; pos[i * 3 + 1] = (Math.random() - .5) * 14; pos[i * 3 + 2] = (Math.random() - .5) * 18; const c = pal[i % 4]; col.set([c.r, c.g, c.b], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .45, map: dot, vertexColors: true, transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(pts);
  return { scene, camera, update(t, dt) {
    pts.rotation.y = t * .03; pts.position.y = Math.sin(t * .2) * .3;
    camera.rotation.set(look.y * .15, -look.x * .3, 0); camera.position.x = look.x * .6; camera.position.y = look.y * .3;
    const a = g.attributes.position; for (let i = 0; i < n; i++) { a.array[i * 3 + 1] += dt * .08 * (1 + (i % 5) * .3); if (a.array[i * 3 + 1] > 7) a.array[i * 3 + 1] = -7; } a.needsUpdate = true;
  } };
}

// =====================================================================
//  TELÉFONO Y MANOS (primera persona, toon)
// =====================================================================
function makePhone(canvas) {
  const group = new THREE.Group(), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  box(group, .08, .165, .008, C.characters.dan.phone);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.0765, .153), new THREE.MeshBasicMaterial({ map: tex })); scr.position.z = .0045; group.add(scr);
  return { group, tex };
}
function makeHand(side = 1) {
  const d = C.characters.dan, h = new THREE.Group(), skin = d.skin;
  const caps = (r, l, x, y, z, rz) => { const m = put(h, new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), T(skin)), x, y, z); m.rotation.z = rz; return m; };
  put(h, new THREE.Mesh(new THREE.BoxGeometry(.066, .08, .02), T(skin)), 0, -.035, -.016);
  [.03, .0, -.03, -.058].forEach(y => caps(.0082, .014, -.046 * side, y, .003, P / 2));
  caps(.0155, .02, .036 * side, -.078, -.006, 0);
  const thumb = caps(.0095, .028, .041 * side, -.05, .0095, .45 * side);
  const wrist = new THREE.Group(); wrist.position.set(.012 * side, -.085, -.018); wrist.quaternion.setFromUnitVectors(V(0, 0, 1), V(.25 * side, -.5, .85).normalize()); h.add(wrist);
  const fa = put(wrist, new THREE.Mesh(new THREE.CylinderGeometry(.03, .026, .3, 14), T(skin)), 0, 0, .15); fa.rotation.x = P / 2;
  const sl = cyl(wrist, .043, .047, .18, d.shirt, 0, 0, .34, 14); sl.rotation.x = P / 2;
  h.userData.thumb = thumb; return h;
}

// ---------- pantallas del celular (canvas 512x1024; coordenadas lógicas 256x512) ----------
function cover(ctx, img, x, y, w, h, fy = .5) { const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s; ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) * fy, sw, sh, x, y, w, h); }
function drawFeed(ctx, posts, images, scroll) {
  const W = 256, H = 512, TOP = 44, PH = H - TOP; ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.save(); ctx.beginPath(); ctx.rect(0, TOP, W, PH); ctx.clip();
  posts.forEach((p, i) => {
    const y = TOP + (i - scroll) * PH; if (y > H || y < TOP - PH) return;
    ctx.fillStyle = '#fafafa'; ctx.fillRect(0, y, W, PH);
    const ix = 8, iy = y + 8, iw = 240, ih = 250;
    if (p.image) { const img = images[p.image]; img ? cover(ctx, img, ix, iy, iw, ih, .1) : (ctx.fillStyle = '#ccc', ctx.fillRect(ix, iy, iw, ih)); }
    else { const g = ctx.createLinearGradient(0, iy, 0, iy + ih); g.addColorStop(0, p.colors[0]); g.addColorStop(1, p.colors[1]); ctx.fillStyle = g; ctx.fillRect(ix, iy, iw, ih);
      ctx.font = '90px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(p.emoji || '★', ix + iw / 2, iy + ih / 2 + 6); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#d8d8d8'; ctx.beginPath(); ctx.arc(22, y + 282, 12, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = 'bold 17px system-ui,sans-serif'; ctx.fillText(p.user, 42, y + 288);
    ctx.fillStyle = '#e0245e'; ctx.textAlign = 'right'; ctx.fillText('♥ ' + p.likes, W - 12, y + 288); ctx.textAlign = 'left';
    ctx.fillStyle = '#222'; ctx.font = '17px system-ui,sans-serif'; wrapText(ctx, p.text, 232).slice(0, 5).forEach((l, k) => ctx.fillText(l, 12, y + 318 + k * 23));
  });
  ctx.restore(); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, TOP); ctx.fillStyle = '#ddd'; ctx.fillRect(0, TOP - 1, W, 1);
  ctx.fillStyle = '#111'; ctx.font = 'italic bold 24px Georgia,serif'; ctx.fillText('Feed', 12, 31); ctx.font = '12px system-ui'; ctx.textAlign = 'right'; ctx.fillText('● ● ●', W - 10, 28); ctx.textAlign = 'left';
}
function drawChat(ctx, msgs, typing, t, mia) {
  const W = 256, H = 512; ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.fillStyle = '#10151b'; ctx.fillRect(0, 0, W, H); ctx.font = '16px system-ui,sans-serif';
  const bubbles = msgs.map(m => { const lines = wrapText(ctx, m.text, 176); const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 22; return { m, lines, w, h: lines.length * 21 + 14 }; });
  let total = 0; bubbles.forEach(b => total += b.h + 10); if (typing) total += 38;
  let y = 62 - Math.max(0, total - (H - 62 - 62)); ctx.save(); ctx.beginPath(); ctx.rect(0, 52, W, H - 52 - 56); ctx.clip();
  bubbles.forEach(b => { const me = b.m.from === 'me', x = me ? W - 10 - b.w : 10; ctx.fillStyle = me ? '#3a7bd5' : '#2b343e'; ctx.beginPath(); ctx.roundRect(x, y, b.w, b.h, 14); ctx.fill();
    ctx.fillStyle = '#fff'; b.lines.forEach((l, k) => ctx.fillText(l, x + 11, y + 21 + k * 21)); y += b.h + 10; });
  if (typing) { ctx.fillStyle = '#2b343e'; ctx.beginPath(); ctx.roundRect(10, y, 56, 28, 14); ctx.fill(); for (let i = 0; i < 3; i++) { ctx.fillStyle = `rgba(255,255,255,${.35 + .65 * Math.max(0, Math.sin(t * 6 - i))})`; ctx.beginPath(); ctx.arc(24 + i * 11, y + 14, 3.5, 0, 7); ctx.fill(); } }
  ctx.restore(); ctx.fillStyle = '#1b222a'; ctx.fillRect(0, 0, W, 52);
  ctx.save(); ctx.beginPath(); ctx.arc(28, 26, 17, 0, 7); ctx.clip(); mia ? cover(ctx, mia, 11, 9, 34, 34, .15) : (ctx.fillStyle = '#556', ctx.fillRect(11, 9, 34, 34)); ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 18px system-ui'; ctx.fillText(C.chatName, 54, 25); ctx.fillStyle = '#4cd964'; ctx.font = '12px system-ui'; ctx.fillText('en línea', 54, 42);
  ctx.fillStyle = '#1b222a'; ctx.fillRect(0, H - 56, W, 56); ctx.fillStyle = '#2b343e'; ctx.beginPath(); ctx.roundRect(10, H - 46, W - 20, 36, 18); ctx.fill(); ctx.fillStyle = '#7b8794'; ctx.font = '15px system-ui'; ctx.fillText('Mensaje…', 24, H - 23);
}
const phoneCanvas = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 1024; return c; };

// =====================================================================
//  ESCENA 4: SOLO ESCRITORIO + CELULAR
// =====================================================================
export function createClassroom(images) {
  OL.t = .012;
  const scene = new THREE.Scene();
  const bg = new THREE.Color('#2a3550'), bB = new THREE.Color('#d9a066'); scene.background = bg.clone(); scene.fog = new THREE.FogExp2(0x2a3550, .22);
  const camera = cam(62); camera.position.set(0, 1.15, .45); camera.lookAt(0, .7, -.45); const baseQ = camera.quaternion.clone();
  const hemi = new THREE.HemisphereLight(0xd6dcff, 0x8a7a9a, 1.5), dir = new THREE.DirectionalLight(0xdfe6ff, 2.0); dir.position.set(-1.5, 3, 1); dir.castShadow = true; dir.shadow.mapSize.set(1024, 1024);
  Object.assign(dir.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: .5, far: 8 }); dir.shadow.bias = -.001; scene.add(hemi, dir);
  box(scene, 1.7, .06, 1.2, '#c98a52', 0, .72, -.05);
  floorPlane(scene, 1.7, 1.2, woodTex('#f0b374', 1.2, 5), 0, .7506, -.05);

  const canvas = phoneCanvas(), ctx = canvas.getContext('2d'); let phone, hand;
  withOL(.0016, () => { phone = makePhone(canvas); hand = makeHand(1); phone.group.add(hand); });
  const holder = new THREE.Group(); holder.position.copy(camera.position); holder.quaternion.copy(baseQ); scene.add(holder);
  const rig = new THREE.Group(); rig.position.set(.07, -.09, -.3); rig.rotation.set(-.2, -.1, -.06); rig.scale.setScalar(1.35); rig.add(phone.group); holder.add(rig);

  let lastKey = ''; const state = { scroll: 0, warm: 0, warmTarget: 0 };
  const hA = new THREE.Color(0xd6dcff), hB = new THREE.Color(0xffe2bd), dA = new THREE.Color(0xdfe6ff), dB = new THREE.Color(0xffd9a0);
  return { scene, camera, state, update(t, dt) {
    state.warm += (state.warmTarget - state.warm) * Math.min(1, dt * .9); const w = state.warm;
    hemi.intensity = 1.5 + w * 1.2; hemi.color.copy(hA).lerp(hB, w); dir.intensity = 2 + w * 1.6; dir.color.copy(dA).lerp(dB, w);
    scene.background.copy(bg).lerp(bB, w); scene.fog.color.copy(scene.background);
    applyLook(camera, baseQ, .9, .35, .45); camera.position.y = 1.15 + Math.sin(t * 1.4) * .006; rig.position.y = -.09 + Math.sin(t * 1.4 + 1) * .002;
    hand.userData.thumb.position.y = -.05 + Math.sin(P * (state.scroll % 1)) * .045;
    const key = state.scroll.toFixed(3); if (key !== lastKey) { lastKey = key; drawFeed(ctx, C.posts, images, state.scroll); phone.tex.needsUpdate = true; }
  } };
}

// =====================================================================
//  ESCENA 6: SALA + KIARA (2.5D)
// =====================================================================
export function createRoom(images) {
  OL.t = .03;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#b9a98c'); scene.fog = new THREE.FogExp2(0xb9a98c, .03);
  const camera = cam(62); camera.position.set(0, 1.3, 0); camera.lookAt(0, .95, -4); const baseQ = camera.quaternion.clone();
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0xa8977a, 1.9));
  const lamp = new THREE.PointLight(0xffc98a, 8, 16, 1); lamp.position.set(2.5, 2.2, -3); scene.add(lamp);
  const dl = new THREE.DirectionalLight(0xffe9cf, 1.6); dl.position.set(-3, 4, 2); scene.add(dl);
  floorPlane(scene, 10, 12, woodTex('#e4b07c', 3, 5), 0, 0, -4);
  box(scene, 10, 3, .1, '#e9d5b8', 0, 1.5, -8); box(scene, .1, 3, 12, '#e2cdb0', -5, 1.5, -4); box(scene, .1, 3, 12, '#e2cdb0', 5, 1.5, -4); box(scene, 10, .1, 12, '#fff1e6', 0, 3, -4);
  withOL(.02, () => { const rug = put(scene, new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, .03, 32), T('#8a3b3b')), 0, .02, -4.2); put(scene, new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .035, 32), T('#d9b56a')), 0, .03, -4.2, 0); });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshBasicMaterial({ color: 0xfff1c4 })); win.position.set(-1.8, 1.7, -7.93); scene.add(win);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 6), new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false })); beam.rotation.x = -P / 2; beam.position.set(-1.4, .05, -5); scene.add(beam);
  box(scene, 1.9, .55, .8, '#4f6f5f', 3.3, .28, -6.9); box(scene, 1.9, .6, .2, '#41604f', 3.3, .75, -7.25);
  box(scene, .5, .5, .5, '#c98a52', -3.6, .25, -6.8); box(scene, 1.4, 1.8, .35, '#d79a62', -3.6, .9, -7.7);
  withOL(.015, () => { cyl(scene, .15, .12, .3, '#ee8a64', 4.1, .15, -5.2, 10); put(scene, new THREE.Mesh(new THREE.DodecahedronGeometry(.3, 0), T('#4fcf74')), 4.1, .55, -5.2); });
  const dog = makeKiara(); dog.group.position.set(0, 0, -4.2); scene.add(dog.group);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(.6, 24), new THREE.MeshBasicMaterial({ color: 0x3a2060, transparent: true, opacity: .25 })); sh.rotation.x = -P / 2; sh.position.set(0, .04, -4.2); sh.scale.y = .5; scene.add(sh);

  const canvas = phoneCanvas(), ctx = canvas.getContext('2d'); let phone, hr;
  withOL(.0016, () => { phone = makePhone(canvas); hr = makeHand(1); phone.group.add(hr); });
  const holder = new THREE.Group(); holder.position.copy(camera.position); holder.quaternion.copy(baseQ); scene.add(holder);
  const rig = new THREE.Group(); rig.position.set(.03, -.12, -.3); rig.rotation.set(-.12, -.06, -.04); rig.scale.setScalar(1.3); rig.add(phone.group); holder.add(rig);

  let lastKey = ''; const state = { shown: 0, typing: false, shake: 0 };
  return { scene, camera, state, update(t) {
    applyLook(camera, baseQ, .9, .3, .45);
    const k = state.shake, a = .0015 + k * k * .014, f = 28 + k * 30;
    rig.position.set(Math.sin(t * f) * a + Math.sin(t * 1.7) * .002, -.12 + Math.cos(t * f * 1.1) * a, -.3 + Math.sin(t * f * .7) * a * .5);
    rig.rotation.z = Math.sin(t * f * .9) * a * 6; rig.rotation.x = -.12 + Math.cos(t * f) * a * 4;
    const br = Math.sin(t * 1.6);
    dog.body.scale.y = 1 + br * .006; dog.headG.rotation.z = Math.sin(t * .7) * .06; dog.headG.position.y = .8 + br * .008;
    dog.ears[0].rotation.z = .08 + Math.sin(t * 2.1) * .07; dog.ears[1].rotation.z = -.08 - Math.sin(t * 2.1 + 1) * .07; dog.tailG.rotation.z = Math.sin(t * 5) * .25;
    const key = state.shown + '|' + (state.typing ? Math.floor(t * 12) : 0); if (key !== lastKey) { lastKey = key; drawChat(ctx, C.chat.slice(0, state.shown), state.typing, t, images.mia); phone.tex.needsUpdate = true; }
  } };
}

// =====================================================================
//  NUEVAS ESCENAS: PC (Overwatch + voz de Mía), AUTOBÚS a Cuernavaca, PUERTA
// =====================================================================
const rt = (tex, a, b) => { tex.repeat.set(a, b); return tex; };
const hsh = n => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;

/** Mano de dedos extendidos hacia -z (teclado / mouse / regazo). */
function lapHand(side = 1) {
  const d = C.characters.dan, h = new THREE.Group();
  const cap = (r, l, x, y, z) => { const m = put(h, new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8), T(d.skin)), x, y, z); m.rotation.x = P / 2; return m; };
  put(h, new THREE.Mesh(new THREE.BoxGeometry(.08, .026, .085), T(d.skin)), 0, 0, 0);
  [-.03, -.01, .01, .03].forEach((x, i) => cap(.0085, .04 + (i % 2) * .006, x, -.002, -.07));
  cap(.01, .035, .05 * side, -.002, -.03).rotation.z = .5 * side;
  const fa = put(h, new THREE.Mesh(new THREE.CylinderGeometry(.03, .026, .32, 12), T(d.skin)), 0, .012, .2); fa.rotation.x = P / 2 - .12;
  const sl = cyl(h, .042, .046, .16, d.shirt, 0, .03, .4, 12); sl.rotation.x = P / 2 - .12;
  return h;
}

// ---------- PC: partida de un shooter de héroes + burbuja de voz ----------
function drawGame(x, t, st, mia, user) {
  const W = 960, H = 540, hz = H * .6;
  let g = x.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, '#f0a56a'); g.addColorStop(1, '#8cc9ea'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  [[.25, '#a9b4cc', 110, 150], [.5, '#7886a6', 170, 190], [1, '#4b5878', 250, 230]].forEach(([sp, col, bh, sw], li) => {
    const sc = t * 60 * sp, base = Math.floor(sc / sw); x.fillStyle = col;
    for (let k = -1; k < W / sw + 2; k++) { const idx = base + k, bx = idx * sw - sc, h = bh * (.5 + hsh(idx * 3.1 + li * 17) * .9); x.fillRect(bx, hz - h, sw * .8, h + 2); if (hsh(idx + li) > .6) x.fillRect(bx + sw * .25, hz - h - 30, sw * .2, 32); }
  });
  g = x.createLinearGradient(0, hz, 0, H); g.addColorStop(0, '#d9c7a4'); g.addColorStop(1, '#a89570'); x.fillStyle = g; x.fillRect(0, hz, W, H - hz);
  x.strokeStyle = 'rgba(80,60,40,.25)'; x.lineWidth = 2; for (let i = 0; i < 8; i++) { const yy = hz + 10 + Math.pow((i + (t * .8) % 1) / 8, 2) * (H - hz); x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); }
  const ex = W / 2 + Math.sin(t * .7) * 170, ey = hz - 20, cyc = t % 2.6, fire = cyc < .55;
  x.fillStyle = '#6b1f2c'; x.fillRect(ex - 22, ey - 70, 44, 90); x.beginPath(); x.arc(ex, ey - 86, 17, 0, 7); x.fill(); x.strokeStyle = '#ff5a5a'; x.lineWidth = 3; x.strokeRect(ex - 22, ey - 70, 44, 90);
  x.fillStyle = '#ff5a5a'; x.fillRect(ex - 24, ey - 118, 48 * (1 - cyc / 2.6), 5);
  if (fire) { x.strokeStyle = 'rgba(255,230,120,.9)'; x.lineWidth = 3; x.beginPath(); x.moveTo(W * .8, H * .78); x.lineTo(ex, ey - 40); x.stroke(); }
  x.fillStyle = '#2b2f3d'; x.beginPath(); x.moveTo(W * .6, H); x.lineTo(W * .7, H * .76); x.lineTo(W * .9, H * .72); x.lineTo(W * .99, H * .8); x.lineTo(W, H); x.closePath(); x.fill();
  x.fillStyle = '#e07a2e'; x.fillRect(W * .72, H * .78, W * .2, 8);
  if (fire) { x.fillStyle = '#fff2a8'; x.beginPath(); x.moveTo(W * .9, H * .72); x.lineTo(W * .96, H * .68); x.lineTo(W * .93, H * .75); x.closePath(); x.fill(); }
  const cx = W / 2, cy = H / 2, sp = 10 + (fire ? 8 : 0); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => { x.moveTo(cx + a * sp, cy + b * sp); x.lineTo(cx + a * (sp + 10), cy + b * (sp + 10)); }); x.stroke();
  if (fire && Math.abs(ex - cx) < 90) { x.strokeStyle = '#ff4a4a'; x.lineWidth = 4; x.beginPath(); x.moveTo(cx - 14, cy - 14); x.lineTo(cx - 6, cy - 6); x.moveTo(cx + 14, cy - 14); x.lineTo(cx + 6, cy - 6); x.moveTo(cx - 14, cy + 14); x.lineTo(cx - 6, cy + 6); x.moveTo(cx + 14, cy + 14); x.lineTo(cx + 6, cy + 6); x.stroke(); }
  // HUD
  const panel = (px, py, w, h, r = 10) => { x.fillStyle = 'rgba(16,20,30,.62)'; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill(); };
  panel(36, H - 92, 230, 48); x.fillStyle = '#e9edf5'; x.fillRect(46, H - 80, 150, 24); x.fillStyle = '#fff'; x.font = 'bold 28px system-ui'; x.textAlign = 'left'; x.fillText('200', 206, H - 58);
  ['E', '⇧'].forEach((l, i) => { panel(286 + i * 66, H - 92, 56, 56, 12); x.fillStyle = '#fff'; x.font = 'bold 22px system-ui'; x.textAlign = 'center'; x.fillText(l, 314 + i * 66, H - 56); });
  const pct = Math.floor((t * 3) % 100); x.beginPath(); x.arc(W / 2, H - 62, 34, 0, 7); x.fillStyle = 'rgba(16,20,30,.7)'; x.fill(); x.strokeStyle = '#7fd0ff'; x.lineWidth = 6; x.beginPath(); x.arc(W / 2, H - 62, 30, -P / 2, -P / 2 + P * 2 * pct / 100); x.stroke(); x.fillStyle = '#fff'; x.font = 'bold 18px system-ui'; x.fillText(pct + '%', W / 2, H - 56);
  x.textAlign = 'right'; x.font = 'bold 40px system-ui'; x.fillStyle = '#fff'; x.fillText(String(25 - Math.floor(Math.min(cyc, .55) / .55 * 6)), W - 96, H - 40); x.font = '22px system-ui'; x.fillText('/ 25', W - 40, H - 40);
  panel(W / 2 - 110, 14, 220, 42); x.textAlign = 'center'; x.font = 'bold 22px system-ui'; const tm = Math.max(0, 270 - Math.floor(t)); x.fillStyle = '#7fd0ff'; x.fillText('2', W / 2 - 80, 44); x.fillStyle = '#fff'; x.fillText(Math.floor(tm / 60) + ':' + String(tm % 60).padStart(2, '0'), W / 2, 44); x.fillStyle = '#ff7a7a'; x.fillText('1', W / 2 + 80, 44);
  x.textAlign = 'left'; ['Tú', 'Tank', 'Sup', 'Dps', 'Dps'].forEach((n, i) => { panel(20, 18 + i * 30, 130, 24, 6); x.fillStyle = i ? '#cfd8ea' : '#fff'; x.font = '14px system-ui'; x.fillText(n, 30, 35 + i * 30); x.fillStyle = '#7fd0ff'; x.fillRect(100, 26 + i * 30, 40 * (.4 + hsh(i) * .6), 6); });
  x.textAlign = 'right'; x.font = '15px system-ui'; [['Tank', 'Dps'], ['Tú', 'Sup']].forEach(([a, b], i) => { panel(W - 220, 112 + i * 28, 200, 24, 6); x.fillStyle = '#7fd0ff'; x.fillText(a + ' ▸ ' + b, W - 30, 129 + i * 28); });
  // burbuja de voz (arriba a la derecha)
  if (st.bubble > 0) {
    const k = 1 - Math.pow(1 - Math.min(1, st.bubble), 3), bx = W - 40 - 300 * k, by = 22;
    x.save(); x.globalAlpha = Math.min(1, st.bubble * 1.6); x.fillStyle = 'rgba(18,20,28,.9)'; x.beginPath(); x.roundRect(bx, by, 300, 66, 33); x.fill();
    if (st.speaking) { x.strokeStyle = `rgba(67,209,122,${.35 + .3 * Math.sin(t * 8)})`; x.lineWidth = 3; x.beginPath(); x.arc(bx + 36, by + 33, 31 + Math.sin(t * 8) * 2, 0, 7); x.stroke(); }
    x.save(); x.beginPath(); x.arc(bx + 36, by + 33, 25, 0, 7); x.clip(); mia ? cover(x, mia, bx + 11, by + 8, 50, 50, .12) : (x.fillStyle = '#556', x.fillRect(bx + 11, by + 8, 50, 50)); x.restore();
    x.strokeStyle = st.speaking ? '#43d17a' : '#555c6b'; x.lineWidth = 4; x.beginPath(); x.arc(bx + 36, by + 33, 26, 0, 7); x.stroke();
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = 'bold 22px system-ui'; x.fillText(user, bx + 76, by + 32); x.fillStyle = '#8f98a8'; x.font = '14px system-ui'; x.fillText(st.speaking ? 'hablando…' : 'canal de voz', bx + 76, by + 52);
    for (let i = 0; i < 5; i++) { const hh = st.speaking ? 6 + Math.abs(Math.sin(t * 9 + i * 1.7)) * 20 : 4; x.fillStyle = '#43d17a'; x.fillRect(bx + 252 + i * 8, by + 33 - hh / 2, 4, hh); }
    x.restore();
  }
  if (st.subtitle) { x.font = '22px system-ui'; x.textAlign = 'center'; const lines = wrapText(x, st.subtitle, 640), bh = lines.length * 30 + 16; x.fillStyle = 'rgba(0,0,0,.65)'; x.beginPath(); x.roundRect(W / 2 - 340, H - 150 - bh, 680, bh, 10); x.fill(); x.fillStyle = '#fff'; lines.forEach((l, i) => x.fillText(l, W / 2, H - 150 - bh + 30 + i * 30)); }
}
function glowCanvas(col) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c; }

export function createPC(images) {
  OL.t = .006;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0a0d18'); scene.fog = new THREE.FogExp2(0x0a0d18, .3);
  const camera = cam(58); camera.position.set(0, 1.2, .8); camera.lookAt(0, 1.04, -.4); const baseQ = camera.quaternion.clone();
  scene.add(new THREE.HemisphereLight(0x5a6aa0, 0x1a1a28, 1.1));
  const glow = new THREE.PointLight(0xaad0ff, 4, 4, 1); glow.position.set(0, 1.1, -.15); scene.add(glow);
  box(scene, 2.6, .05, 1.0, '#2a2e3a', 0, .745, -.15); box(scene, 4, 3, .1, '#161a2a', 0, 1.5, -1.0);
  const led = spritePlane(glowCanvas('rgba(110,140,255,.9)'), 2.2, 1.0, { fog: false }); led.material.blending = THREE.AdditiveBlending; led.material.depthWrite = false; led.position.set(0, 1.1, -.95); scene.add(led);
  cyl(scene, .03, .05, .3, '#15161c', 0, .9, -.55); box(scene, .3, .02, .18, '#15161c', 0, .775, -.5); box(scene, .76, .46, .03, '#101116', 0, 1.1, -.52);
  const sc = document.createElement('canvas'); sc.width = 960; sc.height = 540; const sx = sc.getContext('2d');
  const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.72, .405), new THREE.MeshBasicMaterial({ map: stex })); scr.position.set(0, 1.1, -.503); scene.add(scr);
  box(scene, .46, .028, .15, '#1a1d27', -.06, .775, .12);
  const kc = document.createElement('canvas'); kc.width = 256; kc.height = 80; const kx = kc.getContext('2d'); kx.fillStyle = '#10121a'; kx.fillRect(0, 0, 256, 80);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) { kx.fillStyle = `hsl(${200 + c * 8 + r * 6},80%,${48 + (c % 3) * 4}%)`; kx.beginPath(); kx.roundRect(6 + c * 16.2, 6 + r * 14.4, 13, 11, 2); kx.fill(); }
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(.44, .138), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(kc) })); kb.rotation.x = -P / 2; kb.position.set(-.06, .7895, .12); scene.add(kb);
  box(scene, .32, .004, .26, '#12141c', .34, .77, .12); box(scene, .065, .028, .11, '#1c1f2a', .34, .79, .12);
  const hb = new THREE.Mesh(new THREE.TorusGeometry(.11, .012, 8, 20, P), T('#20232e')); hb.position.set(.85, .95, -.35); scene.add(hb); [-1, 1].forEach(s => cyl(scene, .05, .05, .04, '#20232e', .85 + s * .11, .95, -.35, 12).rotation.z = P / 2);
  const hl = lapHand(-1), hr = lapHand(1); hl.position.set(-.2, .8, .14); hr.position.set(.34, .805, .15); scene.add(hl, hr);
  const state = { bubble: 0, speaking: false, subtitle: '' }; let fr = 0;
  return { scene, camera, state, update(t) {
    applyLook(camera, baseQ, .5, .25, .3); camera.position.y = 1.2 + Math.sin(t * 1.3) * .003;
    hl.position.y = .8 + Math.sin(t * 9) * .002; hl.rotation.z = Math.sin(t * 5) * .03; hr.position.x = .34 + Math.sin(t * .7) * .012 + Math.sin(t * 6) * .003; hr.position.z = .15 + Math.cos(t * .9) * .008;
    if ((fr++ & 1) === 0) { drawGame(sx, t, state, images.mia, C.pc.username); stex.needsUpdate = true; }
  } };
}

// ---------- AUTOBÚS rumbo a Cuernavaca ----------
function sceneryTex(kind) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const wrap = fn => [-W, 0, W].forEach(dx => { x.save(); x.translate(dx, 0); fn(); x.restore(); });
  if (kind === 'far') {
    [['#a9bdd6', 260, 80], ['#92a9c7', 320, 110], ['#7a96b8', 390, 90]].forEach(([col, base, amp], li) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 128; i++) { const px = i / 128 * W; x.lineTo(px, base - amp * (.5 + .5 * Math.sin(px / W * P * 2 * (li + 2) + li * 1.7)) - 26 * Math.sin(px / W * P * 2 * 11 + li)); } x.lineTo(W, H); x.closePath(); x.fill(); });
    const g = x.createLinearGradient(0, 300, 0, H); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(235,240,250,.85)'); x.fillStyle = g; x.fillRect(0, 300, W, 212);
  } else if (kind === 'mid') {
    x.fillStyle = '#5d8a4c'; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 64; i++) { const px = i / 64 * W; x.lineTo(px, 380 - 40 * Math.sin(px / W * P * 2 * 3) - 20 * Math.sin(px / W * P * 2 * 7)); } x.lineTo(W, H); x.fill();
    wrap(() => { for (let i = 0; i < 36; i++) { const px = i * 28 + hsh(i) * 14, base = 400 - 30 * Math.sin(px / W * P * 2 * 3), h = 50 + hsh(i + 9) * 60; x.fillStyle = i % 2 ? '#2f6a3a' : '#3a7c45'; x.beginPath(); x.moveTo(px, base - h); x.lineTo(px + 18, base); x.lineTo(px - 18, base); x.fill(); }
      [[200, '#d9d2c3', '#b5503a'], [620, '#e8dcc0', '#8a4a3a'], [880, '#d8e0e6', '#c05a3a']].forEach(([hx, wall, roof]) => { x.fillStyle = wall; x.fillRect(hx, 410, 46, 30); x.fillStyle = roof; x.beginPath(); x.moveTo(hx - 4, 410); x.lineTo(hx + 23, 390); x.lineTo(hx + 50, 410); x.fill(); }); });
    x.fillStyle = '#4c7a3e'; x.fillRect(0, 440, W, 72);
  } else {
    x.fillStyle = '#6f9d4c'; x.fillRect(0, 420, W, 92); x.fillStyle = '#5a8a3e'; x.fillRect(0, 470, W, 42);
    x.fillStyle = '#b9bec4'; x.fillRect(0, 380, W, 34); x.fillStyle = '#8a9096'; x.fillRect(0, 410, W, 6); for (let px = 0; px < W; px += 64) { x.fillStyle = '#6c7278'; x.fillRect(px + 28, 380, 8, 70); }
    wrap(() => { [140, 650].forEach(px => { x.fillStyle = '#4a3a2b'; x.fillRect(px, 70, 12, 330); x.fillRect(px - 36, 96, 84, 8); x.fillRect(px - 26, 130, 64, 6); });
      x.strokeStyle = 'rgba(30,30,30,.7)'; x.lineWidth = 2; [100, 134].forEach((yy, k) => { x.beginPath(); x.moveTo(140 - 30 + k * 6, yy); x.quadraticCurveTo(395, yy + 70, 650 - 30 + k * 6, yy); x.stroke(); x.beginPath(); x.moveTo(650 - 30 + k * 6, yy); x.quadraticCurveTo(905, yy + 70, 1164 - 30 + k * 6, yy); x.stroke(); }); });
    for (let i = 0; i < 14; i++) { x.beginPath(); x.arc(hsh(i * 2.3) * W, 372 - hsh(i) * 10, 18 + hsh(i + 4) * 22, 0, 7); x.fillStyle = i % 2 ? '#3f8a45' : '#4a9a4e'; x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function signCanvas(text) { const c = document.createElement('canvas'); c.width = 512; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#1f7a4a'; x.beginPath(); x.roundRect(4, 4, 504, 184, 18); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 6; x.stroke();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = 'bold 46px system-ui'; const lines = wrapText(x, text, 440); lines.forEach((l, i) => x.fillText(l, 256, 96 - (lines.length - 1) * 26 + i * 54)); return c; }

export function createBus() {
  OL.t = .012;
  const scene = new THREE.Scene(); scene.background = gradTex('#6fa8e8', '#e3eef8');
  const camera = cam(62); camera.position.set(0, 1.12, 0); camera.lookAt(-.3, .78, -1.5); const baseQ = camera.quaternion.clone(), basePos = camera.position.clone();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b3a4, 2.0)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.2); sun.position.set(-6, 5, 2); scene.add(sun);
  // paisaje exterior en capas con parallax
  const layers = [['far', -45, 200, 22, 44, .03], ['mid', -14, 120, 14, 28, .25], ['near', -3.6, 60, 6, 12, 1.2]].map(([k, xx, w, h, tile, sp]) => {
    const tex = sceneryTex(k); tex.repeat.set(w / tile, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false })); m.rotation.y = P / 2; m.position.set(xx, -1.5 + h / 2, -10); scene.add(m); return { tex, sp }; });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ color: '#7ba85a' })); grass.rotation.x = -P / 2; grass.position.set(-60, -1.52, -10); scene.add(grass);
  const roadTex = paintTex('#4a4e55', 256, 1, (x, s) => { for (let i = 0; i < 400; i++) { x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(Math.random() * s, Math.random() * s, 3, 3); } x.fillStyle = '#f2e6a0'; x.fillRect(s * .48, 0, s * .04, s * .5); x.fillStyle = '#fff'; x.fillRect(s * .04, 0, s * .02, s); x.fillRect(s * .94, 0, s * .02, s); }); roadTex.repeat.set(1, 12);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(6, 60), new THREE.MeshBasicMaterial({ map: roadTex })); road.rotation.x = -P / 2; road.position.set(-6, -1.5, -10); scene.add(road);
  // interior del autobús
  box(scene, 3.4, .05, 9, '#3d4047', .2, 0, -3); box(scene, .9, .052, 9, '#565a63', .2, 0, -3);
  box(scene, .06, .85, 9, '#d8d4c8', -.78, .45, -3); box(scene, .06, .5, 9, '#d8d4c8', -.78, 2.15, -3); box(scene, 3.4, .06, 9, '#e6e2d6', .2, 2.4, -3); box(scene, .06, 2.4, 9, '#d8d4c8', 1.9, 1.2, -3);
  [.2, -1.4, -3.0, -4.6, -6.2].forEach(z => box(scene, .08, 1.0, .1, '#cfcbbd', -.78, 1.4, z));
  const seat = (xx, z, col) => { box(scene, .8, .14, .7, col, xx, .5, z + .35); box(scene, .8, .95, .14, col, xx, 1.0, z); box(scene, .5, .28, .12, col, xx, 1.62, z); box(scene, .8, .05, .06, '#2a2d34', xx, 1.2, z + .1); };
  for (let r = 0; r < 5; r++) [-.38, .5].forEach(xx => seat(xx, -.85 - r * 1.5, r % 2 ? '#2f4f8a' : '#35599a'));
  cyl(scene, .018, .018, 2.4, '#cfd3d8', .06, 1.2, -.9, 8);
  const curtain = box(scene, .02, 1.0, .6, '#e0c88a', -.75, 1.4, .1);
  // regazo, manos nerviosas y boleto
  const holder = new THREE.Group(); scene.add(holder); holder.quaternion.copy(baseQ);
  const thL = box(holder, .2, .16, .55, '#23262e', -.17, -.4, -.4), thR = box(holder, .2, .16, .55, '#23262e', .09, -.4, -.4);
  const hL = lapHand(-1), hR = lapHand(1); hL.position.set(-.19, -.31, -.36); hR.position.set(.07, -.31, -.4); hL.rotation.y = .15; hR.rotation.y = -.2; holder.add(hL, hR);
  const tc = document.createElement('canvas'); tc.width = 256; tc.height = 150; const tx = tc.getContext('2d'); tx.fillStyle = '#f6f1e2'; tx.fillRect(0, 0, 256, 150); tx.fillStyle = '#b5352a'; tx.fillRect(0, 0, 256, 26); tx.fillStyle = '#fff'; tx.font = 'bold 16px system-ui'; tx.fillText('AUTOBUSES', 10, 19);
  tx.fillStyle = '#222'; tx.font = 'bold 22px system-ui'; C.bus.ticket.forEach((l, i) => tx.fillText(l, 12, 62 + i * 30)); tx.font = '14px system-ui'; tx.fillText('SALIDA 07:30 · ASIENTO 12', 12, 138);
  const ticket = new THREE.Mesh(new THREE.PlaneGeometry(.11, .065), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(tc), side: THREE.DoubleSide })); ticket.position.set(-.19, -.255, -.46); ticket.rotation.x = -.9; holder.add(ticket);
  const signs = []; const state = {};
  return { scene, camera, state, signal(text) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.35), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas(text)), side: THREE.DoubleSide })); m.rotation.y = P / 2; m.position.set(-2.7, 2.5, -45); scene.add(m); signs.push(m); },
    update(t, dt) {
      layers.forEach(l => { l.tex.offset.x += l.sp * dt; }); roadTex.offset.y += dt * 1.5; // 
      for (let i = signs.length - 1; i >= 0; i--) { signs[i].position.z += dt * 11; if (signs[i].position.z > 8) { scene.remove(signs[i]); signs.splice(i, 1); } }
      const bob = Math.sin(t * 21) * .0025 + Math.sin(t * 7.3) * .0035 + Math.sin(t * 1.7) * .004;
      camera.position.set(basePos.x + Math.sin(t * 2.3) * .004, basePos.y + bob, basePos.z); applyLook(camera, baseQ, .8, .3, .3);
      holder.position.copy(camera.position); curtain.rotation.z = Math.sin(t * 2) * .03;
      const trem = (a) => (Math.sin(t * 31) + Math.sin(t * 47.3)) * a;                    // temblor de nervios
      thR.position.y = -.4 + Math.abs(Math.sin(t * 12)) * .014; hR.position.y = -.31 + Math.abs(Math.sin(t * 12)) * .014 + trem(.0008); hR.rotation.x = Math.sin(t * 13) * .05;
      hL.position.y = -.31 + trem(.001); hL.position.x = -.19 + trem(.001); ticket.position.y = -.255 + trem(.001); ticket.rotation.z = Math.sin(t * 29) * .03; thL.position.y = -.4 + Math.sin(t * 5) * .002;
    } };
}

// ---------- PUERTA: la callejuela de la foto; Mía abre ----------
const stoneTex = () => paintTex('#c9c3b6', 512, 1, (x, s) => {
  const pal = ['#25252a', '#303036', '#3a3835', '#2b2b31', '#443b33', '#1f1f24']; let y = 0;
  while (y < s) { const h = 62 + Math.random() * 40; let px = -Math.random() * 60;
    while (px < s) { const w = 70 + Math.random() * 70; x.fillStyle = pal[(Math.random() * pal.length) | 0]; x.beginPath(); x.roundRect(px + 4, y + 4, w - 8, h - 8, 16); x.fill();
      if (Math.random() < .25) { x.fillStyle = 'rgba(170,100,50,.35)'; x.beginPath(); x.ellipse(px + w / 2, y + h / 2, w * .3, h * .25, 0, 0, 7); x.fill(); }
      x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect(px + 10, y + 8, w * .5, 8, 4); x.fill(); px += w; } y += h; } });
const peelTex = () => paintTex('#f2f0ea', 512, 1, (x, s) => {
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${150 + Math.random() * 50 | 0},${140 + Math.random() * 40 | 0},${120 + Math.random() * 30 | 0},${.12 + Math.random() * .3})`; const cx = Math.random() * s, cy = Math.random() * s, r = 20 + Math.random() * 70; x.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * P * 2, rr = r * (.6 + Math.random() * .7); x[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * .7); } x.closePath(); x.fill(); }
  x.strokeStyle = 'rgba(90,80,70,.35)'; x.lineWidth = 2; for (let i = 0; i < 14; i++) { let px = Math.random() * s, py = Math.random() * s; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (Math.random() - .5) * 40; py += Math.random() * 40; x.lineTo(px, py); } x.stroke(); } });
const paverTex = () => paintTex('#8b857a', 512, 1, (x, s) => { const cols = ['#d4cfc3', '#c8c2b5', '#d9d5ca', '#bfb9ab']; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { x.fillStyle = cols[(r * 3 + c) % 4]; x.beginPath(); x.roundRect(c * s / 3 + 5, r * s / 4 + 5, s / 3 - 10, s / 4 - 10, 6); x.fill(); } for (let i = 0; i < 500; i++) { x.fillStyle = 'rgba(60,55,45,.18)'; x.fillRect(Math.random() * s, Math.random() * s, 3, 3); } });
const ocherTex = () => paintTex('#d6a540', 256, 1, (x, s) => { for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(255,230,150,.16)' : 'rgba(120,70,10,.14)'; x.fillRect(Math.random() * s, Math.random() * s, 4, 3); } });
function gateCanvas() { const c = document.createElement('canvas'); c.width = 256; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#121216'; [0, 190, 386].forEach(y => x.fillRect(0, y, 256, 14)); x.fillRect(0, 0, 12, 400); x.fillRect(244, 0, 12, 400); for (let px = 22; px < 244; px += 18) x.fillRect(px, 0, 7, 400); x.fillStyle = '#2a2a30'; x.fillRect(200, 200, 30, 44); return c; }

export function createDoor(images) {
  OL.t = .03;
  const scene = new THREE.Scene(); scene.background = gradTex('#6fa6e0', '#d7e8f5'); scene.fog = new THREE.FogExp2(0xdbe9f5, .012);
  const camera = cam(40);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a890, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.8); sun.position.set(12, 14, -2); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 }); sun.shadow.bias = -.0006; scene.add(sun);
  const mapBox = (w, h, d, tex, x, y, z) => put(scene, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshToonMaterial({ map: tex, gradientMap: grad() })), x, y, z);
  floorPlane(scene, 10, 26, rt(paverTex(), 4, 10), 0, 0, -3);
  mapBox(.4, 5.6, 18.7, rt(peelTex(), 3, 1), -2.6, 2.8, -.35);                                         // muro blanco descascarado
  mapBox(.8, 3, 16.7, rt(stoneTex(), 7, 1.3), 2.8, 1.5, -1.35);                                         // muro de piedra volcánica
  mapBox(1, 2.7, 1, rt(stoneTex(), 1, 1.2), -2.45, 1.35, 1.2); box(scene, .45, .16, .03, '#e8d9c0', -2.45, 1.9, 1.72);   // pilar y placa
  box(scene, .55, .75, .5, '#26282b', -2.12, 1.0, -2.0);                                                // caja de medidor
  const mc = document.createElement('canvas'); mc.width = mc.height = 64; const mx = mc.getContext('2d'); mx.fillStyle = '#1b1d1f'; mx.fillRect(0, 0, 64, 64); mx.strokeStyle = '#4a4e52'; mx.lineWidth = 1; for (let i = 0; i < 64; i += 4) { mx.beginPath(); mx.moveTo(i, 0); mx.lineTo(i, 64); mx.moveTo(0, i); mx.lineTo(64, i); mx.stroke(); }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(.5, .7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(mc) })); mesh.rotation.y = P / 2; mesh.position.set(-1.86, 1.0, -2.0); scene.add(mesh);
  cyl(scene, .05, .05, 5.4, '#9aa0a3', -2.3, 2.7, -1.0, 8);
  // fachada del fondo
  const wallC = '#f1f0ec';
  box(scene, 5.6, 9, .6, wallC, -3.9, 4.5, -9.9); box(scene, 5.6, 9, .6, wallC, 3.9, 4.5, -9.9); box(scene, 2.2, 5.8, .6, wallC, 0, 6.1, -9.9); box(scene, 10, 9, .6, wallC, -11.5, 4.5, -9.9); box(scene, 10, 9, .6, wallC, 11.5, 4.5, -9.9);
  withOL(0, () => { box(scene, 2.6, 1.7, .12, '#8f979b', -.1, 5.3, -9.55); [-.85, 0, .85].forEach(x => box(scene, .76, 1.45, .05, '#8d9ba3', x - .1, 5.3, -9.48)); box(scene, 2.6, .5, .1, '#a5adb1', -.1, 4.3, -9.52); });
  box(scene, .3, .25, .25, '#e9e6df', 1.0, 3.6, -9.45);
  const inside = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.3, 3), new THREE.MeshBasicMaterial({ color: '#2a1d14', side: THREE.BackSide })); inside.position.set(0, 1.65, -11.2); scene.add(inside);
  const gate = new THREE.Group(); gate.position.set(-1.1, 0, -9.62); scene.add(gate);
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gateCanvas()), transparent: true, alphaTest: .3, side: THREE.DoubleSide })); leaf.position.set(1.1, 1.6, 0); gate.add(leaf);
  withOL(0, () => { box(scene, .1, 3.3, .14, '#141418', -1.15, 1.65, -9.62); box(scene, .1, 3.3, .14, '#141418', 1.15, 1.65, -9.62); box(scene, 2.4, .12, .14, '#141418', 0, 3.25, -9.62); });
  // columna amarilla, reja, tanque y cable
  put(scene, new THREE.Mesh(new THREE.CylinderGeometry(.95, .95, 8, 20), new THREE.MeshToonMaterial({ map: ocherTex(), gradientMap: grad() })), 4.4, 4, -8.2);
  const N = 26, bars = new THREE.InstancedMesh(new THREE.BoxGeometry(.04, 1.7, .04), new THREE.MeshBasicMaterial({ color: 0x121216 }), N), tips = new THREE.InstancedMesh(new THREE.ConeGeometry(.04, .16, 4), new THREE.MeshBasicMaterial({ color: 0x121216 }), N), mtx = new THREE.Matrix4();
  for (let i = 0; i < N; i++) { mtx.makeTranslation(2.8, 3.85, -9 + i * .24); bars.setMatrixAt(i, mtx); mtx.makeTranslation(2.8, 4.78, -9 + i * .24); tips.setMatrixAt(i, mtx); } scene.add(bars, tips);
  box(scene, .05, .05, 6.4, '#121216', 2.8, 3.3, -6); box(scene, .05, .05, 6.4, '#121216', 2.8, 4.4, -6);
  cyl(scene, .9, .9, 1.3, '#dcd0b6', -6, 9.7, -10.5, 18); const dome = put(scene, new THREE.Mesh(new THREE.SphereGeometry(.9, 18, 10, 0, P * 2, 0, P / 2), T('#dcd0b6')), -6, 10.35, -10.5);
  const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(-9, 8.5, 2), V(0, 8, -4), V(9, 9.2, -9)]), new THREE.LineBasicMaterial({ color: 0x15151a })); scene.add(wire);

  const dan = makeDanBack(); dan.group.position.set(-.45, 0, 3.4); scene.add(dan.group);
  const mia = makeMia(); mia.group.position.set(0, 0, -10.9); mia.group.scale.setScalar(.95); mia.group.visible = false; mia.setOpacity(0); scene.add(mia.group);
  const camA = V(.75, 1.55, 6.6), look0 = V(0, 1.75, -3), look1 = V(0, 2.0, -10.4), lk = new THREE.Vector3(); const state = { door: 0, mia: 0, zoom: 0 };
  return { scene, camera, state, staticShadows: true, update(t) {
    gate.rotation.y = -1.95 * ease(Math.min(1, state.door)); dan.update(t); dan.group.position.y = Math.abs(Math.sin(t * 2.4)) * .008;
    if (state.mia > 0) { mia.group.visible = true; mia.setOpacity(Math.min(1, state.mia * 1.4)); mia.group.position.z = -10.9 + .9 * ease(Math.min(1, state.mia)); mia.update(t); }
    const z = ease(Math.min(1, state.zoom)); camera.fov = lerp(40, 22, z); camera.updateProjectionMatrix();
    camera.position.set(camA.x + Math.sin(t * .4) * .03 + look.x * .25, camA.y + Math.sin(t * .7) * .015 + look.y * .1, camA.z - z * 1.2);
    lk.lerpVectors(look0, look1, z); camera.lookAt(lk); camera.rotateY(-look.x * .12); camera.rotateX(look.y * .08);
  } };
}

// ---------- ESCENA FINAL: los dos en la cama ----------
function cropFade(cv, y0, y1) {                          // recorta el cabello largo a la altura de los hombros con un desvanecido
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0);
  x.globalCompositeOperation = 'destination-out'; const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, y0, c.width, c.height - y0); return c;
}
function makeHeadOnly(spec, closed) {
  const L = paintLayers(spec), SW = 1.44, SH = 2.4, pivotY = (1280 - 440) * K, head = new THREE.Group();
  const lay = (cv, z) => { const m = spritePlane(cv, SW, SH); m.position.set(0, SH / 2 - pivotY, z); m.material.color.set('#ffe6cc'); head.add(m); return m; };
  lay(cropFade(L.back, 440, 540), -.07); lay(L.face, .05); lay(cropFade(L.front, 470, 570), .12);
  const tO = new THREE.CanvasTexture(L.eyeOpen), tC = new THREE.CanvasTexture(L.eyeClosed); [tO, tC].forEach(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
  const eyes = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.33, .33), new THREE.MeshBasicMaterial({ map: closed ? tC : tO, transparent: true, alphaTest: .02, side: THREE.DoubleSide }));
    m.position.set(s * EYE_DX * K, (1280 - EYE_Y) * K - pivotY, .085); m.scale.x = -s; head.add(m); return m; });
  return { head, update(t) { if (!closed) { const b = (t % 5) < .14; eyes.forEach(e => { e.material.map = b ? tC : tO; }); } } };
}
function paintCouple() {                                  // Dan abraza a Mía (uniforme blanco de medicina); ella apoya la mano en su pecho
  const c = document.createElement('canvas'); c.width = 1200; c.height = 560; const x = c.getContext('2d'), d = danSpec(), m = miaSpec();
  const line = (a, b, w, col) => { x.lineCap = 'round'; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); };
  line([560, 235], [720, 262], 92, LINE); line([560, 235], [720, 262], 78, d.top); line([700, 262], [930, 280], 72, LINE); line([700, 262], [930, 280], 58, d.skin);
  x.beginPath(); x.arc(952, 284, 34, 0, 7); ink(x, d.skin, 6);
  x.beginPath(); x.rect(385, 70, 70, 130); ink(x, cel(d.skin, .35), 6);
  x.beginPath(); x.moveTo(236, 560); x.lineTo(246, 205); x.quadraticCurveTo(420, 118, 594, 205); x.lineTo(604, 560); x.closePath(); ink(x, d.top, 6);
  x.beginPath(); x.ellipse(420, 150, 52, 24, 0, 0, P); ink(x, cel(d.skin, .35), 6);
  // Mía: uniforme blanco, cuello en V con ribete, bolsillo, gafete y estetoscopio
  const white = '#f5f7fb';
  x.beginPath(); x.rect(745, 100, 70, 130); ink(x, cel(m.skin, .35), 6);
  x.beginPath(); x.moveTo(636, 560); x.lineTo(648, 252); x.quadraticCurveTo(780, 180, 912, 252); x.lineTo(924, 560); x.closePath(); ink(x, white, 6);
  x.save(); x.beginPath(); x.moveTo(636, 560); x.lineTo(648, 252); x.quadraticCurveTo(780, 180, 912, 252); x.lineTo(924, 560); x.closePath(); x.clip(); x.fillStyle = 'rgba(120,130,190,.18)'; x.fillRect(800, 230, 124, 330); x.restore();
  x.beginPath(); x.moveTo(736, 206); x.lineTo(780, 298); x.lineTo(824, 206); x.closePath(); ink(x, m.skin, 5);
  x.strokeStyle = '#4fb3c0'; x.lineWidth = 9; x.lineJoin = 'round'; x.beginPath(); x.moveTo(730, 200); x.lineTo(780, 306); x.lineTo(830, 200); x.stroke();
  x.beginPath(); x.roundRect(684, 360, 62, 58, 6); ink(x, white, 4); x.fillStyle = '#3a6fd0'; x.fillRect(706, 346, 7, 30);
  x.beginPath(); x.roundRect(842, 370, 54, 30, 4); ink(x, '#ffffff', 3); x.fillStyle = '#4fb3c0'; x.fillRect(848, 376, 14, 18);
  x.strokeStyle = '#3b3f4a'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(734, 214); x.bezierCurveTo(716, 340, 760, 440, 780, 456); x.moveTo(826, 214); x.bezierCurveTo(844, 340, 800, 440, 780, 456); x.stroke();
  x.beginPath(); x.arc(780, 470, 20, 0, 7); ink(x, '#aab2bd', 5);
  line([655, 300], [640, 345], 84, LINE); line([655, 300], [640, 345], 72, white);                       // manga corta (izq.)
  line([640, 345], [588, 412], 50, LINE); line([640, 345], [588, 412], 38, m.skin); x.beginPath(); x.arc(566, 428, 29, 0, 7); ink(x, m.skin, 6);   // su mano sobre el pecho de Dan
  line([914, 300], [920, 350], 84, LINE); line([914, 300], [920, 350], 72, white); line([920, 350], [930, 440], 48, LINE); line([920, 350], [930, 440], 36, m.skin);
  return c;
}
function heartSprite() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.font = 'bold 46px system-ui'; x.textAlign = 'center'; x.fillStyle = '#ff6b8a'; x.strokeStyle = '#7a2a44'; x.lineWidth = 4; x.strokeText('♥', 32, 48); x.fillText('♥', 32, 48); return c; }
function legoRose() {                                     // rosa armada con piezas de Lego (tallo, hojas, pétalos y studs)
  const g = new THREE.Group();
  withOL(.006, () => {
    cyl(g, .03, .03, .28, '#2fae5a', 0, .14, 0, 10); for (let i = 0; i < 4; i++) cyl(g, .034, .034, .006, '#1f8a42', 0, .05 + i * .07, 0, 10);
    const l1 = box(g, .1, .02, .05, '#2fae5a', .07, .12, 0); l1.rotation.z = .5; const l2 = box(g, .1, .02, .05, '#2fae5a', -.07, .18, 0); l2.rotation.z = -.5;
    [[.08, .28], [.065, .315], [.05, .35]].forEach(([r, y], i) => cyl(g, r, r * .9, .04, i % 2 ? '#e0314b' : '#c4223a', 0, y, 0, 12));
    for (let i = 0; i < 4; i++) { const a = i / 4 * P * 2; cyl(g, .012, .012, .014, '#e0314b', Math.cos(a) * .03, .377, Math.sin(a) * .03, 8); }
    box(g, .18, .02, .18, '#8e9aa8', 0, .01, 0);
  });
  return g;
}
function buildShelf(scene, x0, z0) {                       // la repisa grande para guardar cosas (al fondo, en el centro)
  const g = new THREE.Group(); g.position.set(x0, 0, z0); scene.add(g); const W = 3.0, H = 2.2, D = .42;
  withOL(.012, () => {
    box(g, W, H, .05, '#9b6b43', 0, H / 2, -D / 2); for (let i = 0; i <= 4; i++) box(g, .05, H, D, '#b07a4c', -W / 2 + i * W / 4, H / 2, 0); for (let r = 0; r <= 4; r++) box(g, W, .05, D, '#b07a4c', 0, .02 + r * (H - .04) / 4, 0);
  });
  withOL(0, () => {
    const cols = ['#e86a6a', '#5b8def', '#f2c14e', '#7bc67e', '#b58cff', '#f2f2f2', '#ff9f68'];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const cx = -W / 2 + (c + .5) * W / 4, cy = .06 + r * (H - .04) / 4, k = (r * 4 + c) % 5;
      if (k === 0) for (let i = 0; i < 5; i++) box(g, .045, .3 - (i % 2) * .04, .22, cols[(i + r) % 7], cx - .15 + i * .07, cy + .17, 0);                   // libros
      else if (k === 1) for (let i = 0; i < 3; i++) box(g, .55, .08, .3, cols[(i + c) % 7], cx, cy + .06 + i * .09, 0);                                      // ropa doblada
      else if (k === 2) { box(g, .38, .26, .26, '#d9c7a4', cx, cy + .14, 0); box(g, .39, .04, .27, '#c4b08a', cx, cy + .28, 0); }                           // caja
      else if (k === 3) { const b = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 10), T('#f4d6e4')); put(g, b, cx, cy + .16, 0, 0); box(g, .22, .1, .12, '#e86a8a', cx + .16, cy + .08, .02); }   // peluche
      else { box(g, .34, .2, .22, '#ffffff', cx, cy + .11, 0); box(g, .22, .05, .01, '#d93a3a', cx, cy + .11, .115); box(g, .05, .16, .01, '#d93a3a', cx, cy + .11, .116); }                      // botiquín
    }
  });
  return g;
}

export function createBed(images) {
  OL.t = .02;
  const scene = new THREE.Scene(); scene.background = gradTex('#0b1024', '#1d2a52'); scene.fog = new THREE.FogExp2(0x131a38, .04);
  const camera = cam(42);
  scene.add(new THREE.HemisphereLight(0x6b7ab8, 0x2a2434, 1.5));
  const lamp = new THREE.PointLight(0xffb866, 7, 9, 1); lamp.position.set(2.9, 1.4, -1.9); scene.add(lamp);
  const moon = new THREE.DirectionalLight(0x9fb4ff, 1.4); moon.position.set(4, 3, 1); scene.add(moon);
  floorPlane(scene, 8, 9, woodTex('#6a4a34', 2, 6), 0, 0, 1);
  box(scene, 8, 3, .1, '#2a3354', 0, 1.5, -2.5); box(scene, .1, 3, 9, '#3a4160', -3.6, 1.5, 1); box(scene, .1, 3, 9, '#27304f', 3.6, 1.5, 1);          // pared del fondo, pared del espejo, pared de la ventana
  // espejo con marco naranja (pared izquierda)
  const mc = document.createElement('canvas'); mc.width = 128; mc.height = 256; const mx = mc.getContext('2d'); const mg = mx.createLinearGradient(0, 0, 128, 256); mg.addColorStop(0, '#9fb8dc'); mg.addColorStop(1, '#dbe9f9'); mx.fillStyle = mg; mx.fillRect(0, 0, 128, 256);
  mx.strokeStyle = 'rgba(255,255,255,.55)'; mx.lineWidth = 14; mx.beginPath(); mx.moveTo(10, 200); mx.lineTo(90, 20); mx.stroke(); mx.lineWidth = 6; mx.beginPath(); mx.moveTo(40, 230); mx.lineTo(110, 70); mx.stroke();
  const mir = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(mc) })); mir.rotation.y = P / 2; mir.position.set(-3.53, 1.15, .6); scene.add(mir);
  withOL(.01, () => { const o = '#f08a2c'; box(scene, .08, 2.1, .1, o, -3.52, 1.15, .1); box(scene, .08, 2.1, .1, o, -3.52, 1.15, 1.1); box(scene, .08, .1, 1.1, o, -3.52, 2.2, .6); box(scene, .08, .1, 1.1, o, -3.52, .1, .6); });
  // ventana con luna (pared derecha)
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), new THREE.MeshBasicMaterial({ color: 0x8fb0ff })); win.rotation.y = -P / 2; win.position.set(3.54, 1.8, 1.4); scene.add(win);
  const moonS = spritePlane(glowCanvas('rgba(190,210,255,.95)'), .9, .9, { fog: false }); moonS.material.blending = THREE.AdditiveBlending; moonS.rotation.y = -P / 2; moonS.position.set(3.5, 2.0, 1.6); scene.add(moonS);
  buildShelf(scene, -.9, -2.2);
  // luces de la pared
  const ln = 30, lp = new Float32Array(ln * 3); for (let i = 0; i < ln; i++) { const u = i / (ln - 1); lp[i * 3] = -3.2 + u * 6.4; lp[i * 3 + 1] = 2.75 - Math.sin(u * P) * .3; lp[i * 3 + 2] = -2.45; }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: .2, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(lights);
  // la cama (a la derecha, con la cabecera contra la pared) y la pareja sentada recargada
  const bed = new THREE.Group(); bed.position.set(1.7, 0, -1.4); scene.add(bed);
  box(bed, 1.7, .3, 2.1, '#7a5a3c', 0, .15, 0); box(bed, 1.9, 1.0, .1, '#6b4c30', 0, .8, -1.06); box(bed, 1.6, .25, 2.0, '#f3efe6', 0, .43, 0);
  [-.38, .38].forEach(px => { const pl = box(bed, .7, .5, .14, '#ffffff', px, .86, -.9); pl.rotation.x = -.18; });
  const blue = '#6f94d8'; box(bed, 1.64, .1, 1.45, blue, 0, .68, .28); box(bed, 1.64, .115, .2, '#d8e4ff', 0, .68, -.35);
  [[-.38, .72, .3, .3, .14, .9], [.34, .71, .25, .26, .12, .8]].forEach(([x, y, z, sx, sy, sz]) => { const b = put(bed, new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), T(blue)), x, y, z); b.scale.set(sx, sy, sz); });
  const rose = legoRose(); rose.position.set(.5, .74, .62); rose.scale.setScalar(1.25); rose.rotation.z = -.15; bed.add(rose);
  box(scene, .5, .55, .45, '#7a5a3c', 3.15, .275, -2.1); cyl(scene, .05, .08, .3, '#c9a24a', 3.15, .7, -2.1, 10);
  put(scene, new THREE.Mesh(new THREE.ConeGeometry(.2, .3, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide })), 3.15, .98, -2.1, 0);
  withOL(.015, () => { cyl(scene, 1.7, 1.7, .02, '#6a3b4a', .6, .012, 0, 32); cyl(scene, .14, .11, .28, '#ee8a64', -3.0, .14, -2.0, 10); const pl = put(scene, new THREE.Mesh(new THREE.DodecahedronGeometry(.4, 0), T('#4fcf74')), -3.0, .6, -2.0); pl.scale.y = 1.3; });
  const couple = spritePlane(paintCouple(), 2.0, .933); couple.position.set(0, 1.067, -.5); couple.material.color.set('#ffe6cc'); bed.add(couple);
  const dan = makeHeadOnly(danSpec(), false), mia = makeHeadOnly({ ...miaSpec(), smile: true }, false);
  dan.head.scale.setScalar(.55); dan.head.position.set(-.3, 1.367, -.44); dan.head.rotation.z = -.08;
  mia.head.scale.setScalar(.55); mia.head.position.set(.3, 1.317, -.44); mia.head.rotation.z = .12;
  bed.add(dan.head, mia.head);
  const hs = heartSprite(), hearts = [0, 1, 2].map(() => { const m = spritePlane(hs, .16, .16, { fog: false }); bed.add(m); return m; });
  const camA = V(-.9, 1.65, 3.3), look0 = V(1.1, .95, -1.4), look1 = V(1.7, 1.1, -1.7), lk = new THREE.Vector3(), state = { zoom: 0 };
  return { scene, camera, state, update(t) {
    dan.update(t); mia.update(t); const br = Math.sin(t * 1.1); dan.head.position.y = 1.367 + br * .004; mia.head.position.y = 1.317 + br * .004; couple.scale.y = 1 + br * .004;
    lamp.intensity = 7 + Math.sin(t * 7) * .15; lights.material.opacity = .75 + Math.sin(t * 2.1) * .2; rose.rotation.y = Math.sin(t * .5) * .25;
    hearts.forEach((m, i) => { const p = (t * .2 + i / 3) % 1; m.position.set(Math.sin(p * 6 + i) * .08, 1.75 + p * .6, -.35); m.material.opacity = Math.sin(P * p) * .95; });
    const z = ease(Math.min(1, state.zoom)); camera.fov = lerp(42, 33, z); camera.updateProjectionMatrix();
    camera.position.set(camA.x + z * 1.1 + Math.sin(t * .3) * .03 + look.x * .25, camA.y - z * .2 + Math.sin(t * .5) * .015 + look.y * .1, camA.z - z * 1.2);
    lk.lerpVectors(look0, look1, z); camera.lookAt(lk); camera.rotateY(-look.x * .12); camera.rotateX(look.y * .08);
  } };
}
