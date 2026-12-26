import './style.css';
import { Sim } from './game/sim.js';
import { WEAPONS, weapon } from './game/weapons.js';
import { View } from './render/view.js';
import { Audio } from './audio/audio.js';
import { Hud } from './ui/hud.js';
import { playerName } from './ui/name.js';

const canvas = document.querySelector('#game');
const name = playerName();
if (name) {
  document.querySelector('#who').textContent = `${name}'s city`;
  document.querySelector('#winner').textContent = `SMASHING, ${name.toUpperCase()}!`;
}
const view = new View(canvas, name);
const audio = new Audio();
let sim = new Sim(1 + Math.floor(Math.random() * 1000));
view.load(sim);

const keys = new Set();
const mouse = { x: innerWidth * .6, y: innerHeight * .4, down: false, clicked: false };
const pressed = { use: false, honk: false };
let state = 'title'; // title | play | pause | ask | win

function setState(next) {
  state = next;
  hud.panel(next === 'play' ? null : next);
  keys.clear();
  mouse.down = mouse.clicked = false;
  audio.pause(next === 'pause');
  if (next !== 'play' && document.pointerLockElement) document.exitPointerLock();
}

/** First person keeps the mouse; a browser only gives it after a click or key press. */
function grab() {
  if (view.mode === 'fps' && !document.pointerLockElement) canvas.requestPointerLock()?.catch?.(() => {});
}

function play() {
  audio.start();
  audio.play('click');
  setState('play');
  grab();
}

function newCity() {
  sim = new Sim(1 + Math.floor(Math.random() * 100000));
  view.load(sim);
  hud.reset();
  audio.motor(null);
  play();
  hud.banner('New city!');
}

function toggleView() {
  view.toggle();
  audio.play('switch');
  if (view.mode === 'fps') grab();
  else if (document.pointerLockElement) document.exitPointerLock();
}

const hud = new Hud({
  weapon: id => sim.select(id),
  act: name => {
    if (name === 'play' || name === 'resume' || name === 'no' || name === 'more') play();
    else if (name === 'view') { toggleView(); }
    else if (name === 'ask') setState('ask');
    else if (name === 'new') newCity();
    else if (name === 'music' || name === 'sound') { audio.start(); audio.toggle(name); audio.play('click'); }
    else if (name === 'pause') setState('pause');
    else if (name === 'turnl' || name === 'turnr') turn(name === 'turnl' ? 1 : -1);
  },
});

const turn = dir => { view.camYawWant += dir * Math.PI / 2; };

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (state !== 'play') {
    if (!e.repeat && (e.code === 'Enter' || (e.code === 'Escape' && state !== 'title'))) play();
    return;
  }
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyE') pressed.use = true;
  else if (e.code === 'KeyH') pressed.honk = true;
  else if (e.code === 'KeyV' || e.code === 'Tab') toggleView();
  else if (e.code === 'KeyQ' && view.mode === 'iso') turn(1);
  else if (e.code === 'KeyR' && view.mode === 'iso') turn(-1);
  else if (e.code === 'KeyM') audio.toggle('music');
  else if (e.code === 'KeyN') setState('ask');
  else if (e.code === 'KeyP' || e.code === 'Escape') setState('pause');
  else if (e.code === 'Equal' || e.code === 'NumpadAdd') view.zoom = Math.max(26, view.zoom - 6);
  else if (e.code === 'Minus' || e.code === 'NumpadSubtract') view.zoom = Math.min(80, view.zoom + 6);
  else if (/^Digit[1-6]$/.test(e.code)) sim.select(WEAPONS[+e.code.at(-1) - 1].id);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.down = false; if (state === 'play') setState('pause'); });
addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('mousedown', e => {
  if (state !== 'play' || e.button !== 0) return;
  // The click that catches the mouse does not also fire.
  if (view.mode === 'fps' && !document.pointerLockElement) { grab(); return; }
  mouse.down = mouse.clicked = true;
});
addEventListener('mouseup', () => { mouse.down = false; });
addEventListener('mousemove', e => {
  if (document.pointerLockElement) {
    view.look.yaw -= e.movementX * .0024;
    view.look.pitch = Math.max(-1.35, Math.min(1.35, view.look.pitch - e.movementY * .0022));
  } else { mouse.x = e.clientX; mouse.y = e.clientY; }
});
let wheelAt = 0;
addEventListener('wheel', e => {
  if (state !== 'play' || performance.now() - wheelAt < 120) return;
  wheelAt = performance.now();
  sim.cycle(Math.sign(e.deltaY) || 1);
}, { passive: true });
document.addEventListener('pointerlockchange', () => {
  // Esc gives the mouse back; treat that as a pause.
  if (!document.pointerLockElement && view.mode === 'fps' && state === 'play') setState('pause');
});
addEventListener('resize', () => view.resize());
addEventListener('hashchange', () => location.reload());

const key = (...codes) => codes.some(c => keys.has(c));

function readInput() {
  const ahead = (key('KeyW', 'ArrowUp') ? 1 : 0) - (key('KeyS', 'ArrowDown') ? 1 : 0);
  const side = (key('KeyD', 'ArrowRight') ? 1 : 0) - (key('KeyA', 'ArrowLeft') ? 1 : 0);
  // Walking goes where the camera looks.
  const yaw = view.mode === 'iso' ? view.camYaw : view.look.yaw;
  const input = {
    x: Math.sin(yaw) * ahead - Math.cos(yaw) * side,
    z: Math.cos(yaw) * ahead + Math.sin(yaw) * side,
    drive: ahead, steer: side,
    jump: key('Space'), down: key('ShiftLeft', 'ShiftRight'),
    fire: mouse.down || mouse.clicked,
    use: pressed.use, honk: pressed.honk,
    aim: view.aim(mouse.x, mouse.y),
  };
  mouse.clicked = false;
  pressed.use = pressed.honk = false;
  return input;
}

const SOUND_OF = { jump: 'jump', land: 'land', splash: 'splash', carhit: 'carhit', tree: 'tree', crunch: 'crunch', rubble: 'rubble', collapse: 'collapse', meteor: 'meteor', holeopen: 'holeopen', switch: 'switch', empty: 'empty', enter: 'enter', exit: 'exit', honk: 'honk', pickup: 'pickup', star: 'star' };

function react() {
  const p = sim.player;
  for (const e of sim.events) {
    view.handle(e);
    const vol = e.x === undefined ? 1 : Math.max(.12, 1 - Math.hypot(e.x - p.x, e.z - p.z) / 110);
    if (e.type === 'explosion') audio.play(e.kind === 'mega' ? 'bigboom' : 'boom', vol * (e.kind === 'bomblet' ? .7 : 1));
    else if (e.type === 'fire') { audio.play(e.id === 'meteor' ? 'meteorcall' : e.id); view.kick = 1; }
    else if (SOUND_OF[e.type]) audio.play(SOUND_OF[e.type], vol);
    if (e.type === 'pickup') hud.banner(weapon(e.id).name + '!', e.id);
    if (e.type === 'star') {
      hud.banner(e.n === 3 ? 'SMASHING!' : `${e.n} star${e.n > 1 ? 's' : ''}!`, 'star');
      if (e.n === 3) setTimeout(() => { if (state === 'play' && sim.stars === 3) setState('win'); }, 3500);
    }
  }
  sim.events.length = 0;
}

function step(dt, input) {
  sim.update(dt, input);
  if (view.mode === 'fps' && !sim.player.vehicle) sim.player.yaw = view.look.yaw;
  // In a vehicle the chase camera swings round with it.
  if (view.mode === 'fps' && sim.player.vehicle) view.look.yaw += Math.atan2(Math.sin(sim.player.yaw - view.look.yaw), Math.cos(sim.player.yaw - view.look.yaw)) * Math.min(1, dt * (input.steer || input.drive ? 4 : .6));
  react();
  view.update(dt, sim, input);
}

let last = performance.now();
const stats = { fps: 60, frames: 0, slow: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  const dt = Math.min(.05, Math.max(0, raw));
  last = now;
  stats.frames++;
  stats.fps += (1 / Math.max(.001, raw) - stats.fps) * .05;
  if (state === 'play' || state === 'win') {
    step(dt, state === 'play' ? readInput() : {});
    audio.motor(sim.player.vehicle?.kind, sim.player.vehicle?.speed ?? 0);
    // A weak graphics card: give up shadows before giving up smoothness.
    stats.slow = stats.fps < 35 && !document.hidden ? stats.slow + dt : 0;
    if (stats.slow > 4 && view.sun.castShadow) view.sun.castShadow = false;
  } else {
    audio.motor(null);
    if (state === 'title') { view.camYawWant += dt * .08; view.update(dt, sim, {}); sim.events.length = 0; }
  }
  hud.update(sim, view, audio, sim.player.vehicle ? null : sim.nearVehicle());
  view.render();
}

setState('title');
requestAnimationFrame(frame);

// A handle for the automated tests.
window.__game = {
  get sim() { return sim; }, view, audio, stats,
  get state() { return state; },
  /** Plays time forward without drawing every frame. */
  advance(seconds, input = {}) {
    for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30, { aim: view.aim(mouse.x, mouse.y), ...input });
    hud.update(sim, view, audio, sim.player.vehicle ? null : sim.nearVehicle());
    view.render();
  },
};
