import { wait, waitAdvance } from './utils.js';

/** Motor de lectura "karaoke": párrafo completo atenuado + resaltador palabra por palabra. */
export class Karaoke {
  /** @param root elemento contenedor  @param settings {wpm:number, auto:boolean} (objeto vivo) */
  constructor(root, settings) { this.root = root; this.s = settings; }

  async read(paragraphs) {
    for (const p of paragraphs) await this.paragraph(p);
    this.root.innerHTML = '';
  }

  async paragraph(text) {
    const el = document.createElement('p'); el.className = 'k-par';
    const words = text.split(/\s+/).filter(Boolean);
    const spans = words.map(w => {
      const s = document.createElement('span'); s.className = 'w'; s.textContent = w;
      el.append(s, ' '); return s;
    });
    this.root.innerHTML = ''; this.root.append(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
    await wait(700);

    // clic o espacio durante la lectura = terminar el párrafo rápido
    let skip = false;
    const sk = e => {
      if (e.target.closest && e.target.closest('.ui')) return;
      if (e.type === 'keydown' && !['Space', 'Enter'].includes(e.code)) return;
      skip = true;
    };
    ['click', 'keydown'].forEach(t => addEventListener(t, sk));

    for (let i = 0; i < spans.length; i++) {
      if (i > 0) spans[i - 1].classList.replace('on', 'done');
      spans[i].classList.add('on');
      const base = 60000 / this.s.wpm;
      const w = words[i];
      let d = base * Math.min(1.5, Math.max(.7, w.length / 5));   // palabras largas duran más
      if (/[.!?…]["»”)]*$/.test(w)) d += base * 3;                // punto: pausa larga
      else if (/[,;:—–]$/.test(w)) d += base * 1.8;                // coma: pausa media
      await wait(skip ? 25 : d);
    }
    spans[spans.length - 1].classList.replace('on', 'done');
    if (!skip) await wait(400);
    ['click', 'keydown'].forEach(t => removeEventListener(t, sk));
    await wait(250);

    if (this.s.auto) await waitAdvance({ auto: true, ms: 1100 + words.length * 45 });
    else { el.classList.add('wait'); await waitAdvance({ auto: false }); }
    el.classList.remove('show', 'wait');
    await wait(550);
  }
}
