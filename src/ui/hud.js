// The buttons and pictures on top of the game. Few words: a six year old should manage alone.
import { WEAPONS } from '../game/weapons.js';
import { STARS, flies } from '../game/sim.js';
import { HEIGHT } from '../world/city.js';
import { Minimap } from './minimap.js';

const svg = body => `<svg viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
const r = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
export const ICONS = {
  rocket: svg(r(3, 13, 18, 7, '#2fd04a') + r(21, 12, 5, 9, '#f2f4f7') + r(26, 14, 3, 5, '#ff4a3a') + r(1, 11, 4, 11, '#1d5c2c') + r(9, 20, 3, 6, '#222')),
  cluster: svg([[12, 3], [4, 12], [20, 12], [12, 13], [7, 22], [18, 22]].map(([x, y]) => r(x, y, 7, 7, '#ffd23a') + r(x + 2, y + 2, 3, 3, '#c0621a')).join('')),
  mega: svg(r(8, 10, 16, 18, '#23232b') + r(5, 13, 22, 12, '#23232b') + r(13, 6, 6, 4, '#888') + r(18, 2, 4, 5, '#ff8a1a') + r(10, 14, 4, 4, '#fff') + r(13, 20, 8, 4, '#ff4a3a')),
  laser: svg(r(2, 18, 12, 8, '#f2f4f7') + r(5, 26, 4, 4, '#888') + r(14, 17, 4, 6, '#ff2a6a') + r(18, 14, 4, 5, '#ff2a6a') + r(22, 10, 4, 5, '#ff7aa8') + r(26, 6, 4, 5, '#ffd0e0')),
  meteor: svg(r(14, 14, 14, 14, '#7a3a1a') + r(17, 17, 4, 4, '#b06030') + r(9, 9, 8, 8, '#ff8a1a') + r(5, 5, 6, 6, '#ffd23a') + r(2, 2, 4, 4, '#fff1a0')),
  hole: svg(r(6, 6, 20, 20, '#b36bff') + r(3, 12, 26, 8, '#b36bff') + r(12, 3, 8, 26, '#b36bff') + r(9, 9, 14, 14, '#46217a') + r(12, 12, 8, 8, '#000')),
  build: svg(r(3, 21, 12, 8, '#2fd04a') + r(17, 21, 12, 8, '#fff') + r(10, 12, 12, 8, '#a6ff2e') + r(14, 2, 4, 8, '#fff') + r(11, 4, 10, 3, '#fff') + r(6, 19, 3, 2, '#2fd04a') + r(20, 19, 3, 2, '#fff')),
  moon: svg(r(10, 4, 10, 4, '#ffe14a') + r(6, 8, 8, 16, '#ffe14a') + r(10, 22, 12, 6, '#ffe14a') + r(14, 24, 12, 2, '#ffe14a') + r(20, 18, 8, 6, '#ffe14a') + r(24, 6, 4, 4, '#fff') + r(19, 12, 2, 2, '#fff')),
  eye: svg(r(6, 10, 20, 12, '#fff') + r(2, 13, 28, 6, '#fff') + r(12, 11, 8, 10, '#2fd04a') + r(14, 13, 4, 6, '#111')),
  map: svg(r(4, 4, 11, 11, '#2fd04a') + r(17, 4, 11, 11, '#fff') + r(4, 17, 11, 11, '#fff') + r(17, 17, 11, 11, '#2fd04a')),
  redo: svg(r(8, 4, 16, 5, '#fff') + r(22, 8, 5, 12, '#fff') + r(8, 23, 16, 5, '#fff') + r(5, 16, 5, 8, '#fff') + r(2, 12, 11, 5, '#fff') + r(5, 9, 5, 4, '#fff')),
  music: svg(r(12, 4, 14, 5, '#fff') + r(12, 8, 4, 16, '#fff') + r(22, 8, 4, 13, '#fff') + r(6, 20, 8, 7, '#fff') + r(17, 17, 8, 7, '#fff')),
  sound: svg(r(3, 11, 6, 10, '#fff') + r(9, 7, 5, 18, '#fff') + r(14, 4, 3, 24, '#fff') + r(20, 11, 3, 10, '#fff') + r(25, 7, 3, 18, '#fff')),
  pause: svg(r(8, 6, 6, 20, '#fff') + r(18, 6, 6, 20, '#fff')),
  star: svg('<path d="M16 2l4.5 9.5 10 1.2-7.4 7 2 10.3L16 24.8 6.9 30l2-10.3-7.4-7 10-1.2z" fill="currentColor"/>'),
};

const $ = s => document.querySelector(s);
const DRIVE = { jet: 'Fly the jet', heli: 'Fly the helicopter', monster: 'Drive the monster truck', racer: 'Drive the race car', fire: 'Drive the fire engine', dino: 'Ride the dinosaur', bike: 'Ride the bike' };
const HINTS = {
  jet: '<kbd>W</kbd> fly <kbd>A</kbd><kbd>D</kbd> turn <kbd>Space</kbd> up <kbd>Shift</kbd> down',
  heli: '<kbd>Space</kbd> up <kbd>Shift</kbd> down <kbd>W</kbd><kbd>S</kbd> fly <kbd>A</kbd><kbd>D</kbd> turn <kbd>Click</kbd> lift and drop',
  fire: '<kbd>W</kbd> go <kbd>A</kbd><kbd>D</kbd> steer <kbd>Click</kbd> spray water <kbd>H</kbd> siren',
  dino: '<kbd>W</kbd> stomp about <kbd>A</kbd><kbd>D</kbd> turn <kbd>Space</kbd> BIG STOMP <kbd>H</kbd> roar <kbd>Click</kbd> fire',
  bike: '<kbd>W</kbd> pedal <kbd>A</kbd><kbd>D</kbd> steer <kbd>H</kbd> ring the bell',
  car: '<kbd>W</kbd> go <kbd>S</kbd> back <kbd>A</kbd><kbd>D</kbd> steer <kbd>H</kbd> honk',
  iso: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk <kbd>Click</kbd> fire <kbd>Space</kbd> jump <kbd>Q</kbd><kbd>R</kbd> turn',
  fps: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk <kbd>Mouse</kbd> look <kbd>Click</kbd> fire <kbd>V</kbd> map view',
};

export class Hud {
  constructor(on) {
    this.on = on;
    this.bar = $('#weapons');
    this.bar.innerHTML = WEAPONS.map((w, i) => `<button data-weapon="${w.id}" title="${w.name}"><i>${i + 1}</i>${ICONS[w.id]}<b></b><span>${w.name}</span></button>`).join('');
    document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = ICONS[el.dataset.icon]; });
    $('#stars').innerHTML = STARS.map(() => `<span>${ICONS.star}</span>`).join('');
    // Buttons never take the keyboard: otherwise the space bar would press them again.
    document.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
    document.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      b.blur();
      if (b.dataset.weapon) on.weapon(b.dataset.weapon);
      else if (b.dataset.act) on.act(b.dataset.act);
    });
    this.cache = {};
    this.map = new Minimap($('#minimap'));
  }

  #set(key, value, apply) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply(value);
  }

  update(sim, view, audio, near) {
    this.map.draw(sim, view);
    const p = sim.player;
    this.#set('ammo', p.weapon + JSON.stringify(p.ammo), () => {
      for (const b of this.bar.children) {
        const n = p.ammo[b.dataset.weapon] ?? 0;
        b.classList.toggle('have', n > 0);
        b.classList.toggle('on', b.dataset.weapon === p.weapon);
        b.querySelector('b').textContent = n === Infinity ? '∞' : n || '';
      }
    });
    // The bar is full at the third star.
    this.#set('bar', Math.min(100, Math.round(sim.smashed / STARS.at(-1) * 100)), v => { $('#fill').style.width = v + '%'; });
    this.#set('stars', sim.stars, n => [...$('#stars').children].forEach((s, i) => s.classList.toggle('won', i < n)));
    this.#set('bricks', sim.world.destroyed, v => { $('#count').textContent = v.toLocaleString('en-ZA'); });
    const kind = p.vehicle?.kind;
    let prompt = '';
    if (kind === 'heli' && sim.carried) prompt = '<kbd>Click</kbd> Drop it!';
    else if (kind === 'heli' && sim.grabbable()) {
      const { type, obj } = sim.grabbable();
      prompt = `<kbd>Click</kbd> Lift the ${type === 'animal' ? obj.kind : type === 'train' ? 'train' : obj.kind === 'cycle' ? 'monkey' : 'car'}`;
    } else if (kind) prompt = p.y > 1.5 && flies(kind) ? '' : '<kbd>E</kbd> Get out'; // up high it would hide the ring
    else if (near) prompt = `<kbd>E</kbd> ${DRIVE[near.kind]}`;
    this.#set('prompt', prompt, v => { $('#prompt').hidden = !v; $('#prompt').innerHTML = v; });
    this.#set('hint', HINTS[kind] ? kind : kind ? 'car' : view.mode, v => { $('#hint').innerHTML = HINTS[v]; });
    // In these seats the mouse does something else, so the weapons step back.
    this.#set('busy', kind === 'heli' || kind === 'fire', v => this.bar.classList.toggle('busy', v));
    // How high up: a ladder with the aircraft on it.
    const high = kind && flies(kind);
    this.#set('flying', high, v => { $('#height').hidden = !v; });
    if (high) {
      const v = p.vehicle;
      this.#set('height', Math.round(v.y), y => { $('#height').style.setProperty('--up', Math.min(1, y / (HEIGHT + 6))); $('#height b').textContent = y ? `${y} m` : 'ground'; });
      this.#set('climb', v.vy > 2 ? '▲ going up' : v.vy < -2 ? '▼ going down' : v.y > .5 ? '● level' : 'Space = up', t => { $('#height em').textContent = t; });
    }
    this.#set('mode', view.mode, m => {
      document.body.dataset.mode = m;
      $('#viewbtn').innerHTML = ICONS[m === 'iso' ? 'eye' : 'map'] + '<kbd>V</kbd>';
    });
    this.#set('music', audio.music, v => $('#musicbtn').classList.toggle('off', !v));
    this.#set('sound', audio.sound, v => $('#soundbtn').classList.toggle('off', !v));
  }

  banner(text, icon) {
    const b = $('#banner');
    b.innerHTML = `${icon ? ICONS[icon] : ''}<span>${text}</span>`;
    b.classList.remove('show');
    void b.offsetWidth; // start the animation again
    b.classList.add('show');
  }

  /** Which panel covers the game: 'title', 'pause', 'ask', 'win' or none. */
  panel(name) {
    document.querySelectorAll('.panel').forEach(p => { p.hidden = p.id !== name; });
    document.body.dataset.panel = name ?? '';
  }

  reset() { this.cache = {}; }
}
