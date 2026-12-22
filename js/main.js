import * as THREE from 'three';
import { CONTENT as C } from './content.js';
import { AudioEngine } from './audio.js';
import { Karaoke } from './karaoke.js';
import { createExterior, createMind, createClassroom, createRoom, createPC, createBus, createDoor, createBed, miaPortrait, look } from './scenes.js';
import { wait, tween, ease, waitAdvance, loadImageAny } from './utils.js';

const $ = s => document.querySelector(s);
const canvas = $('#view'), fadeEl = $('#fade'), iris = $('#iris'), hint = $('#hint');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const audio = new AudioEngine();
let current = null, clock = 0;

// ---------- ajustes (persisten en localStorage) ----------
const settings = { wpm: 170, auto: false, vol: 80, music: 60, scale: 1 };
try { Object.assign(settings, JSON.parse(localStorage.getItem('seis-escenas-v3') || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem('seis-escenas-v3', JSON.stringify(settings)); } catch (e) {} };

let auto = 1;                                              // escala automática: baja sola si el equipo va lento
function resize() {
  const s = settings.scale * auto, pr = settings.scale >= 1 ? Math.min(devicePixelRatio || 1, 1.5) : 1;
  renderer.setPixelRatio(pr); renderer.setSize(Math.round(innerWidth * s), Math.round(innerHeight * s), false);
  canvas.classList.toggle('retro', settings.scale < .5);
  if (current) { current.camera.aspect = innerWidth / innerHeight; current.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize);
const show = s => { current = s; resize(); renderer.shadowMap.autoUpdate = !s.staticShadows; renderer.shadowMap.needsUpdate = true; warm = 3; };
// ---------- cámara con el mouse / dedo ----------
const tgt = { x: 0, y: 0 };
addEventListener('pointermove', e => { tgt.x = (e.clientX / innerWidth) * 2 - 1; tgt.y = -((e.clientY / innerHeight) * 2 - 1); });
let last = performance.now(), acc = 0, frames = 0, warm = 3;
(function loop(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; clock += dt;
  if (warm > 0) { acc = 0; frames = 0; if (dt < .05) warm -= dt; } else { acc += dt; frames++; if (acc > 1.2) { const fps = frames / acc; if (fps < 38 && auto > .5) { auto = Math.max(.5, auto - .12); resize(); } acc = 0; frames = 0; } }
  look.x += (tgt.x - look.x) * Math.min(1, dt * 5); look.y += (tgt.y - look.y) * Math.min(1, dt * 5);
  if (current) { current.update(clock, dt); renderer.render(current.scene, current.camera); }
  requestAnimationFrame(loop);
})(last);

function syncUI() {
  $('#s-wpm').value = $('#b-wpm').value = settings.wpm; $('#s-wpmv').textContent = $('#b-wpmv').textContent = settings.wpm;
  $('#s-auto').checked = $('#b-auto').checked = settings.auto;
  $('#s-music').value = settings.music; $('#s-musicv').textContent = settings.music; audio.setMusicVolume(settings.music / 100);
  $('#s-vol').value = settings.vol; $('#s-volv').textContent = settings.vol; $('#s-q').value = String(settings.scale);
  audio.setVolume(settings.vol / 100); save();
}
['s', 'b'].forEach(p => {
  $(`#${p}-wpm`).oninput = e => { settings.wpm = +e.target.value; syncUI(); };
  $(`#${p}-auto`).onchange = e => { settings.auto = e.target.checked; syncUI(); };
});
$('#s-vol').oninput = e => { settings.vol = +e.target.value; syncUI(); };
$('#s-music').oninput = e => { settings.music = +e.target.value; syncUI(); };
$('#s-q').onchange = e => { settings.scale = parseFloat(e.target.value); syncUI(); resize(); };
syncUI();

const fade = (on, ms = 1200) => { fadeEl.style.transition = `opacity ${ms}ms ease`; fadeEl.style.opacity = on ? 1 : 0; return wait(ms); };
const setHint = t => { hint.textContent = t || ''; hint.classList.toggle('on', !!t); };
// el navegador no deja sonar hasta el primer gesto: cualquier clic / tecla / toque activa (y reintenta) el audio
['pointerdown', 'keydown', 'touchend'].forEach(e => addEventListener(e, () => { audio.start(); audio.setVolume(settings.vol / 100); audio.unlock(); }, { passive: true }));
// ---------- música de fondo y títulos de capítulo ----------
const isText = k => /^thoughts/.test(k);
const trk = t => (typeof t === 'string' ? { src: t } : t);
const setMusic = key => {
  const M = C.music; if (!M) return;
  const vol = t => (t && t.volume) ?? M.volume ?? .6;
  if (M.background && isText(key)) {                                         // textos: suena el background (continúa donde se quedó)
    audio.music(null); const t = trk(M.background); audio.bgPlay(t.src, vol(t)); return;
  }
  if (isText(key)) { audio.music(null); return; }
  audio.bgPause();                                                         // ESCENA: el background se pausa (conserva la posición)
  if (!(key in M)) return;                                                 // sin clave = sigue la canción de escena anterior
  const t = M[key]; if (!t) audio.music(null); else { const o = trk(t); audio.music(o.src, vol(o)); }
};
const chapterEl = $('#chapter');
async function chapter(c) {
  if (!c) return;
  chapterEl.querySelector('.num').textContent = c.num || ''; chapterEl.querySelector('.title').textContent = c.title || '';
  chapterEl.classList.add('on'); await waitAdvance({ auto: true, ms: C.chapterMs || 4200 }); chapterEl.classList.remove('on'); await wait(1000);
}
const karaoke = new Karaoke($('#thought'), settings);

// ---------- menú ----------
$('#t-main').textContent = C.title.main; $('#t-sub').textContent = C.title.sub;
const creditsList = $('#credits-list'), creditsScroll = $('#credits-scroll'), creditsSlider = $('.credits-slider');
creditsList.innerHTML = C.credits.map(c => `<small>${c.role}</small>${c.name}`).join('');
function syncCreditsScroll() {
  const maxScroll = creditsList.scrollHeight - creditsList.clientHeight;
  creditsScroll.disabled = maxScroll <= 0;
  creditsScroll.value = maxScroll > 0 ? String(Math.round(creditsList.scrollTop / maxScroll * Number(creditsScroll.max))) : '0';
  creditsSlider.style.setProperty('--progress', `${Number(creditsScroll.value) / Number(creditsScroll.max) * 100}%`);
}
creditsList.addEventListener('scroll', syncCreditsScroll, { passive: true });
creditsScroll.addEventListener('input', () => {
  const maxScroll = creditsList.scrollHeight - creditsList.clientHeight;
  creditsList.scrollTop = Number(creditsScroll.value) / Number(creditsScroll.max) * maxScroll;
});
addEventListener('resize', syncCreditsScroll);
const panels = { settings: $('#settings'), credits: $('#credits') };
const openPanel = n => { Object.values(panels).forEach(p => p.classList.remove('on')); if (n) panels[n].classList.add('on'); $('#menu').classList.toggle('hide', !!n); if (n === 'credits') syncCreditsScroll(); };

function waitStart() {
  return new Promise(res => {
    document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
      audio.start(); audio.setVolume(settings.vol / 100); setMusic('menu');
      const a = b.dataset.act;
      if (a === 'start') res(); else if (a === 'back') openPanel(null); else openPanel(a);
    }));
  });
}

async function main() {
  audio.windMul = C.ambientWind ? 1 : 0; audio.start(); audio.setVolume(settings.vol / 100); setMusic('menu');   // el background empieza desde que abre la página (en cuanto el navegador lo permita)
  const images = { mia: miaPortrait() };       // retrato dibujado de Mía (sin fotos)
  // imágenes de los posts del feed: rutas escritas en content.js (relativas a js/ o a index.html)
  await Promise.all(C.posts.filter(p => p.image && p.image !== 'mia').map(async p => { if (images[p.image]) return; images[p.image] = await loadImageAny(p.image); if (!images[p.image]) console.warn('[imagen] no se encontró', p.image, '(probé relativa a js/ y a index.html)'); }));
  const exterior = createExterior();
  const cache = {}, get = (k, f) => cache[k] || (cache[k] = f());               // las escenas se crean al llegar a ellas

  // ===== ESCENA 1: menú =====
  show(exterior); await fade(false, 1500);
  await waitStart();
  audio.whoosh(); $('#menu').classList.add('hide'); $('#settings').classList.remove('on');

  // ===== ESCENA 2: zoom al ojo =====
  setMusic('zoom'); setHint('Mueve el mouse para mirar'); await tween(7000, p => {
    exterior.setDolly(p, clock);
    if (p > .78) { iris.style.display = 'block'; iris.style.setProperty('--r', (80 - ease((p - .78) / .22) * 92) + 'vmax'); }
  });
  setHint(''); $('#menu').style.display = 'none'; fadeEl.style.transition = 'none'; fadeEl.style.opacity = 1; iris.style.display = 'none'; await wait(500);

  // ===== ESCENAS DE LA HISTORIA (orden en content.js → flow) =====
  const S = {};
  const thoughts = key => async () => {
    show(get('mind', createMind)); audio.mood('mind'); $('#controls').classList.add('on');
    await fade(false, 1500); await chapter(C.chapters && C.chapters[key]); await karaoke.read(C[key]); await fade(true, 1200); $('#controls').classList.remove('on');
  };
  Object.keys(C).filter(k => isText(k) && Array.isArray(C[k])).forEach(k => { S[k] = thoughts(k); });   // cualquier thoughtsX del content.js

  S.pc = async () => {                                                      // POV frente a la PC: voz de Mía mientras juegas
    const sc = get('pc', () => createPC(images)); show(sc); audio.mood('pc'); audio.startGame(); await fade(false, 1500);
    setHint('Mueve el mouse para mirar'); await wait(5500); setHint('');
    audio.discordJoin(); await tween(500, p => { sc.state.bubble = p; });
    sc.state.speaking = true; sc.state.subtitle = C.pc.subtitle;
    if (!(await audio.playUrl(C.pc.audio))) { setHint('No se pudo reproducir ' + C.pc.audio + ' (revisa que el archivo exista en esa ruta)'); await wait(C.pc.fallbackMs); setHint(''); }   // sin mp3: solo la burbuja
    sc.state.speaking = false; await wait(1400);
    setHint('Clic para continuar'); await waitAdvance({ auto: false }); setHint('');
    await tween(400, p => { sc.state.bubble = 1 - p; }); sc.state.subtitle = '';
    audio.stopGame(); await fade(true, 1200);
  };

  S.feed = async () => {                                                    // pupitre y scroll
    const classroom = get('classroom', () => createClassroom(images)); show(classroom); audio.mood('class'); await fade(false, 1500);
    setHint('Clic para deslizar · mueve el mouse para mirar'); const posts = C.posts;
    for (let i = 0; i < posts.length; i++) {
      if (i > 0) {
        audio.swipe(); const from = i - 1;
        if (i === posts.length - 1) setTimeout(() => { classroom.state.warmTarget = 1; audio.chord(); }, 450);   // aparece Mía: luz cálida
        await tween(650, p => { classroom.state.scroll = from + ease(p); }); classroom.state.scroll = i;
      }
      if (i === posts.length - 1) setHint('');
      await waitAdvance({ auto: false });
    }
    setHint(''); await fade(true, 1400);
  };

  S.chat = async () => {                                                    // chat, Kiara y desenfoque
    const room = get('room', () => createRoom(images)); room.state.shown = 0; room.state.shake = 0;
    show(room); audio.mood('room'); await fade(false, 1500); setHint('Mueve el mouse para mirar'); setTimeout(() => setHint(''), 5000); await wait(1200);
    setHint('Clic para continuar');
    for (let i = 0; i < C.chat.length; i++) {
      const m = C.chat[i];
      if (m.from === 'mia') { room.state.typing = true; await wait(1500); room.state.typing = false; audio.notify(); } else await wait(700);
      room.state.shown = i + 1;
      if (m.nervous) { room.state.shake = m.nervous; audio.tension(m.nervous * .8); }   // las manos empiezan a temblar
      await waitAdvance({ auto: false });                                                // no avanza sin clic
    }
    setHint('');
    const k0 = room.state.shake;
    await tween(7000, p => {
      const k = k0 + (1 - k0) * ease(p); room.state.shake = k; audio.tension(k);
      canvas.style.filter = `blur(${(Math.pow(ease(p), 1.6) * 34).toFixed(1)}px)`;
    });
    await wait(2200); await fade(true, 2500); canvas.style.filter = ''; room.state.shake = 0; audio.tension(0);
  };

  S.bus = async () => {                                                     // POV en el autobús a Cuernavaca, nervioso
    const sc = get('bus', createBus); show(sc); audio.mood('bus'); audio.engine(1); audio.tension(.14); await fade(false, 1800);
    setHint('Mueve el mouse para mirar'); await wait(3500); sc.signal(C.bus.sign); await wait(3500); setHint('');
    $('#controls').classList.add('on'); fadeEl.style.transition = 'opacity 1s'; fadeEl.style.opacity = .55;      // escena atenuada para leer
    await karaoke.read(C.bus.thoughts); fadeEl.style.opacity = 0; $('#controls').classList.remove('on'); await wait(1000);
    sc.signal(C.bus.arrival); setHint('Clic para continuar'); await waitAdvance({ auto: false }); setHint('');
    await fade(true, 1400); audio.engine(0); audio.tension(0);
  };

  S.door = async () => {                                                    // frente a la callejuela; Mía abre la puerta
    const sc = get('door', () => createDoor(images)); show(sc); audio.mood('door'); await fade(false, 1800);
    setHint(C.door.hintBell); await waitAdvance({ auto: false }); setHint('');
    audio.doorbell(); await wait(2600); audio.latch(); await wait(500);
    await tween(1800, p => { sc.state.door = p; }); audio.chord();
    await tween(1600, p => { sc.state.mia = p; }); await wait(500);
    await tween(3500, p => { sc.state.zoom = p; });
    setHint(C.door.hintNext); await waitAdvance({ auto: false }); setHint('');
    await fade(true, 1800);
  };

  S.bed = async () => {                                                     // escena final: los dos en la cama + texto de cierre
    const sc = get('bed', () => createBed(images)); show(sc); audio.mood('bed'); await fade(false, 2200); audio.chord();
    setHint('Mueve el mouse para mirar'); await wait(5000); setHint('');
    $('#controls').classList.add('on'); fadeEl.style.transition = 'opacity 1s'; fadeEl.style.opacity = .5;       // escena atenuada para leer
    tween(9000, p => { sc.state.zoom = p; });
    await karaoke.read(C.bed.thoughts); $('#controls').classList.remove('on');
    await fade(true, 2500);
  };

  for (const k of (C.flow || ['feed', 'thoughts2', 'pc', 'chat', 'thoughts3', 'bus', 'thoughts4', 'door', 'bed'])) if (S[k]) { setMusic(k); if (!/^thoughts/.test(k)) await chapter(C.chapters && C.chapters[k]); await S[k](); }
  audio.fadeOut(3); await wait(800);
  $('#end-text').textContent = C.endText; $('#end').classList.add('on'); $('#again').onclick = () => location.reload();
}
main();
