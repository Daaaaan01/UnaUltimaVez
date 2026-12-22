import { assetUrls } from './utils.js';
/** Audio 100% procedural (Web Audio API). Sin archivos externos. */
export class AudioEngine {
  constructor() { this.ctx = null; this.level = 0; this.vol = .8; this.musicVol = .6; this._mCur = null; this._ducked = false; this._pendingMusic = null; this._bg = null; this._pendingBg = null; this.windMul = 0; }

  start() {
    if (this.ctx) { this.unlock(); return; }
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (c.state === 'suspended') c.resume();
    this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination);
    this.master.gain.linearRampToValueAtTime(this.vol, c.currentTime + 2);

    // ruido marrón (base del viento / aire)
    const len = c.sampleRate * 3, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    this.noise = b;

    // viento
    const ws = c.createBufferSource(); ws.buffer = b; ws.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = .6;
    this.windGain = c.createGain(); this.windGain.gain.value = 0;
    ws.connect(bp).connect(this.windGain).connect(this.master); ws.start();
    const lfo = c.createOscillator(); lfo.frequency.value = .13;
    const lg = c.createGain(); lg.gain.value = 250; lfo.connect(lg).connect(bp.frequency); lfo.start();

    // pad ambiental
    this.padGain = c.createGain(); this.padGain.gain.value = 0;
    this.padLP = c.createBiquadFilter(); this.padLP.type = 'lowpass'; this.padLP.frequency.value = 700;
    this.padLP.connect(this.padGain).connect(this.master);
    this.padBase = [110, 164.81, 220, 277.18];
    this.padOscs = this.padBase.map((f, i) => {
      const o = c.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle';
      o.frequency.value = f; o.detune.value = (i - 1.5) * 6; o.connect(this.padLP); o.start(); return o;
    });

    // drone de tensión (silenciado hasta usarlo)
    this.tGain = c.createGain(); this.tGain.gain.value = 0; this.tGain.connect(this.master);
    [46, 49.5].forEach(f => { const o = c.createOscillator(); o.frequency.value = f; o.connect(this.tGain); o.start(); });
    const saw = c.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = 73;
    const slp = c.createBiquadFilter(); slp.type = 'lowpass'; slp.frequency.value = 180;
    saw.connect(slp).connect(this.tGain); saw.start();

    this.mood('outdoor');
    const loop = () => {
      const L = this.level;
      if (L > .02) { this.thump(.5 + L * .5); setTimeout(() => this.thump(.3 + L * .3), 170 - L * 50); }
      setTimeout(loop, L > .02 ? 60000 / (55 + L * 85) : 250);
    };
    loop();
    if (this._pendingBg) { const b = this._pendingBg; this._pendingBg = null; this.bgPlay(...b); }
    if (this._pendingMusic) { const m = this._pendingMusic; this._pendingMusic = null; this.music(...m); }     // música pedida antes del primer clic
  }

  setVolume(v) { this.vol = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .1); }

  mood(name) {
    if (!this.ctx) return;
    const m = { outdoor: [0, 0, 0, 0], mind: [0, 0, 0, 0], class: [0, 0, 0, 0], room: [0, 0, 0, 0], pc: [0, 0, 0, 0], bus: [0, 0, 0, 0], door: [0, 0, 0, 0], bed: [0, 0, 0, 0] }[name];
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(m[0] * this.windMul, t, 1.2);      // windMul = 0: sin siseo de viento (ver ambientWind en content.js)
    this.padGain.gain.setTargetAtTime(m[1], t, 1.2);
    this.padLP.frequency.setTargetAtTime(m[2], t, 1.2);
    this.padOscs.forEach((o, i) => o.frequency.setTargetAtTime(this.padBase[i] * m[3], t, 1.5));
  }

  _noiseBurst(dur, f0, f1, vol, type = 'bandpass') {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = 1.2;
    const g = c.createGain(), t = c.currentTime;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * .3); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 2, dur + .1);
  }
  swipe() { if (this.ctx) this._noiseBurst(.22, 1200, 4200, .5); }
  whoosh() { if (this.ctx) this._noiseBurst(1.4, 200, 2500, .7, 'lowpass'); }

  _tone(f, type, t0, att, dur, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + att);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + .1);
  }
  notify() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(880, 'sine', t, .01, .25, .18); this._tone(1318.5, 'sine', t + .11, .01, .4, .16); }
  chord() {   // acorde cálido (Cmaj7 + octava)
    if (!this.ctx) return; const t = this.ctx.currentTime;
    [130.8, 261.6, 329.6, 392, 493.9, 523.3].forEach((f, i) => this._tone(f, 'triangle', t + i * .08, 1.6, 6, .06));
  }
  thump(v = .6) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(40, t + .18);
    g.gain.setValueAtTime(v * .9, t); g.gain.exponentialRampToValueAtTime(.001, t + .3);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + .35);
  }
  /** 0..1: zumbido grave + latidos que se aceleran */
  tension(level) {
    this.level = level;
    if (this.ctx) this.tGain.gain.setTargetAtTime(level * .32, this.ctx.currentTime, .4);
  }
  fadeOut(s = 3) { if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, s / 3); }

  // ---- extras para las escenas nuevas ----
  /** Reproduce un archivo de audio (p. ej. assets/firstmsg.mp3). Resuelve true al terminar, false si no existe o el navegador lo bloquea. */
  async playUrl(url) { this.duck(true); try { return await this._playUrl(url); } finally { this.duck(false); } }
  async _playUrl(url) { for (const u of assetUrls(url)) if (await this._playOne(u)) return true; return false; }
  async _playOne(url) {
    const c = this.ctx;
    try {                                                      // 1) Web Audio: funciona aunque el navegador bloquee <audio> (Safari/Firefox)
      if (c) {
        if (c.state !== 'running') await c.resume();
        const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
        const buf = await c.decodeAudioData(await r.arrayBuffer());
        return await new Promise(res => { const src = c.createBufferSource(); src.buffer = buf; const g = c.createGain(); g.gain.value = 1.4; src.connect(g).connect(this.master); src.onended = () => res(true); src.start(); });
      }
    } catch (e) { console.warn('[audio] Web Audio no pudo reproducir', url, e); }
    return new Promise(res => {                                // 2) elemento <audio> (también sirve abriendo con file://)
      try {
        const a = new Audio(url); a.volume = Math.min(1, this.vol); a.onended = () => res(true);
        a.onerror = () => { console.warn('[audio] no se encontró o no se puede leer', url); res(false); };
        a.play().catch(e => { console.warn('[audio] el navegador bloqueó la reproducción', e); res(false); }); this._voice = a;
      } catch (e) { res(false); }
    });
  }
  discordJoin() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(523, 'sine', t, .01, .18, .16); this._tone(784, 'sine', t + .12, .01, .3, .16); }
  startGame() {                                  // disparos lejanos de la partida
    if (!this.ctx || this._game) return;
    this._game = setInterval(() => { if (Math.random() < .6) for (let i = 0; i < 3; i++) setTimeout(() => this._noiseBurst(.09, 3200, 500, .1), i * 90); }, 2600);
  }
  stopGame() { clearInterval(this._game); this._game = null; }
  engine(v) {                                    // ronroneo del motor del autobús
    if (!this.ctx) return; const c = this.ctx;
    if (!this._eng) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
      this._eng = c.createGain(); this._eng.gain.value = 0; s.connect(lp).connect(this._eng).connect(this.master); s.start();
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 41; const ol = c.createBiquadFilter(); ol.type = 'lowpass'; ol.frequency.value = 120; o.connect(ol).connect(this._eng); o.start();
      const lfo = c.createOscillator(); lfo.frequency.value = 9; const lg = c.createGain(); lg.gain.value = .05; lfo.connect(lg).connect(this._eng.gain); lfo.start();
    }
    this._eng.gain.setTargetAtTime(v * .3, c.currentTime, .8);
  }
  doorbell() { if (!this.ctx) return; const t = this.ctx.currentTime; this._tone(659, 'sine', t, .005, 1.1, .22); this._tone(523, 'sine', t + .55, .005, 1.4, .22); }
  latch() { if (!this.ctx) return; this._noiseBurst(.06, 4000, 900, .5); this.thump(.5); setTimeout(() => this._noiseBurst(.25, 1200, 300, .25), 220); }

  // ---- música de fondo (mp3 en bucle con fundido cruzado) ----
  setMusicVolume(v) { this.musicVol = v; this._applyMusic(); }
  _applyMusic() { this._applyBg(); const m = this._mCur; if (!m || !this.ctx) return; const g = m.vol * this.musicVol * (this._ducked ? .2 : 1); if (m.g) m.g.gain.setTargetAtTime(g, this.ctx.currentTime, .25); else m.el.volume = Math.min(1, g * this.vol); }
  duck(on) { this._ducked = on; this._applyMusic(); }          // baja la música mientras habla una voz
  /** music(url) cambia de canción con fundido; music(null) la apaga. Misma canción = solo ajusta el volumen. */
  music(url, vol = .6, fade = 2.5) {
    if (!this.ctx) { this._pendingMusic = [url, vol, fade]; return; }
    const c = this.ctx, t = c.currentTime, cur = this._mCur;
    if (cur && cur.url === url) { cur.vol = vol; this._applyMusic(); return; }
    if (cur) { if (cur.g) { cur.g.gain.cancelScheduledValues(t); cur.g.gain.setTargetAtTime(0, t, fade / 3); } setTimeout(() => { cur.el.pause(); try { cur.src && cur.src.disconnect(); } catch (e) {} }, fade * 1000 + 400); }
    this._mCur = null; if (!url) return;
    const cands = assetUrls(url); let ci = 0; const el = new Audio(cands[0]); el.loop = true; el.preload = 'auto';
    el.onerror = () => { if (++ci < cands.length) { el.src = cands[ci]; el.play().catch(() => {}); } else console.warn('[audio] no se encontró la música', url); };
    let g = null, src = null;
    try { g = c.createGain(); g.gain.value = 0; src = c.createMediaElementSource(el); src.connect(g).connect(this.master); } catch (e) { g = null; console.warn('[audio] música sin fundido (el navegador no permite conectarla)', e); }
    this._mCur = { url, el, g, src, vol };
    el.play().catch(() => console.info('[audio] música en espera del primer clic'));
    if (g) g.gain.setTargetAtTime(vol * this.musicVol * (this._ducked ? .2 : 1), t, fade / 3); else this._applyMusic();
  }

  // ---- música "background": suena en los textos, se pausa en las escenas y continúa donde se quedó ----
  _bgTarget() { const b = this._bg; return b && b.active ? b.vol * this.musicVol * (this._ducked ? .2 : 1) : 0; }
  _applyBg() { const b = this._bg; if (!b || !this.ctx) return; if (b.g) b.g.gain.setTargetAtTime(this._bgTarget(), this.ctx.currentTime, .3); else b.el.volume = Math.min(1, this._bgTarget() * this.vol); }
  bgPlay(url, vol = .6) {
    if (!this.ctx) { this._pendingBg = [url, vol]; return; }
    let b = this._bg;
    if (!b || b.url !== url) {                                  // primera vez (o cambió la pista): se crea
      if (b) { b.el.pause(); try { b.src && b.src.disconnect(); } catch (e) {} }
      const cands = assetUrls(url); let ci = 0; const el = new Audio(cands[0]); el.loop = true; el.preload = 'auto';
      el.onerror = () => { if (++ci < cands.length) { el.src = cands[ci]; if (b && b.active) el.play().catch(() => {}); } else console.warn('[audio] no se encontró el background', url); };
      let g = null, src = null; try { g = this.ctx.createGain(); g.gain.value = 0; src = this.ctx.createMediaElementSource(el); src.connect(g).connect(this.master); } catch (e) { g = null; }
      b = this._bg = { url, el, g, src, vol, active: false };
    }
    b.vol = vol; b.active = true; clearTimeout(b.t);
    b.el.play().catch(() => console.info('[audio] background en espera del primer clic'));
    this._applyBg();
  }
  bgPause(fade = 1.2) {                                         // se pausa conservando la posición (currentTime)
    const b = this._bg; if (!b) { this._pendingBg = null; return; }
    b.active = false; this._applyBg(); clearTimeout(b.t); b.t = setTimeout(() => { if (!b.active) b.el.pause(); }, fade * 1000 + 150);
  }

  /** Reactiva el audio tras un gesto del usuario: reanuda el contexto y reintenta las pistas que el navegador había bloqueado. */
  unlock() {
    if (!this.ctx) return; if (this.ctx.state !== 'running') this.ctx.resume();
    [this._bg, this._mCur].forEach(t => { if (t && (t.active ?? true) && t.el.paused) t.el.play().catch(() => {}); });
  }
}
