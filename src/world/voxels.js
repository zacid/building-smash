// The destructible part of the city: a grid of 1x1x1 bricks. No graphics here, so it can be tested in Node.
export const EMPTY = 0, WALL = 1, GLASS = 2, FLOOR = 3, TRIM = 4;

/** A layer that keeps less than this share of its wall bricks can no longer hold what is above it. */
export const SUPPORT = 0.5;

export class VoxelWorld {
  constructor(sx, sy, sz) {
    this.sx = sx; this.sy = sy; this.sz = sz;
    this.type = new Uint8Array(sx * sy * sz);
    this.owner = new Uint16Array(sx * sy * sz);
    this.color = new Uint32Array(sx * sy * sz);
    this.buildings = [null];
    this.total = 0;
    this.destroyed = 0;
    this.dirty = new Set();
    this.onRemove = null;
  }

  index(x, y, z) { return (y * this.sz + z) * this.sx + x; }
  coords(i) {
    const x = i % this.sx, r = (i - x) / this.sx, z = r % this.sz;
    return [x, (r - z) / this.sz, z];
  }
  inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz; }
  solid(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    return this.inside(x, y, z) && this.type[this.index(x, y, z)] !== EMPTY;
  }

  addBuilding(info = {}) {
    const b = { id: this.buildings.length, cells: new Set(), wall: new Int32Array(this.sy), wall0: null, ...info };
    this.buildings.push(b);
    return b;
  }

  put(b, x, y, z, type, color) {
    if (!this.inside(x, y, z)) return;
    const i = this.index(x, y, z);
    if (this.type[i] !== EMPTY) return;
    this.type[i] = type; this.owner[i] = b.id; this.color[i] = color;
    b.cells.add(i);
    if (type !== FLOOR) b.wall[y]++;
    this.total++;
  }

  /** Call once all bricks are placed: remembers how strong each layer was. */
  seal() {
    this.type0 = this.type.slice();
    for (const b of this.buildings) if (b) { b.wall0 = b.wall.slice(); b.cells0 = [...b.cells]; }
  }

  /** Puts every missing brick back where it was built, and returns where those are. */
  restore() {
    const back = [];
    for (const b of this.buildings) {
      if (!b) continue;
      for (const i of b.cells0) {
        if (this.type[i] !== EMPTY) continue;
        this.type[i] = this.type0[i];
        b.cells.add(i);
        back.push(i);
      }
      b.wall.set(b.wall0);
    }
    this.destroyed = 0;
    this.dirty.clear();
    return back;
  }

  /** Takes one brick out and returns what it was, or null. */
  remove(i) {
    const type = this.type[i];
    if (type === EMPTY) return null;
    const [x, y, z] = this.coords(i);
    const b = this.buildings[this.owner[i]];
    const cell = { i, x, y, z, type, color: this.color[i], owner: b.id };
    this.type[i] = EMPTY;
    b.cells.delete(i);
    if (type !== FLOOR) b.wall[y]--;
    this.destroyed++;
    this.dirty.add(b.id);
    this.onRemove?.(i);
    return cell;
  }

  /** Removes all bricks whose middle lies within r of the point. */
  explode(cx, cy, cz, r) {
    const out = [];
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.sx - 1, Math.floor(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.sy - 1, Math.floor(cy + r));
    const z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(this.sz - 1, Math.floor(cz + r));
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 + (z + .5 - cz) ** 2 > r * r) continue;
      const c = this.remove(this.index(x, y, z));
      if (c) out.push(c);
    }
    return out;
  }

  /** Removes the bricks in a box (max edges excluded). */
  clearBox(x0, y0, z0, x1, y1, z1) {
    const out = [];
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.sy, y1); y++)
      for (let z = Math.max(0, Math.floor(z0)); z < Math.min(this.sz, z1); z++)
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(this.sx, x1); x++) {
          const c = this.remove(this.index(x, y, z));
          if (c) out.push(c);
        }
    return out;
  }

  /**
   * Looks at every damaged building and returns the parts that have to fall,
   * already taken out of the grid: [{ cells, pivot:[x,y,z], lean:[x,z] }].
   */
  collapse() {
    const falls = [];
    const { sx, sy, sz, type, owner } = this, layer = sx * sz;
    this.seen ??= new Uint32Array(type.length);
    for (const id of this.dirty) {
      const b = this.buildings[id];
      if (!b.cells.size) continue;
      // 1. A layer too weak to carry the rest.
      let top = -1;
      for (const i of b.cells) if (i > top) top = i;
      top = Math.floor(top / layer);
      for (let y = 0; y < top; y++) {
        if (!b.wall0[y] || b.wall[y] >= b.wall0[y] * SUPPORT) continue;
        const above = [], from = (y + 1) * layer;
        for (const i of b.cells) if (i >= from) above.push(i);
        if (above.length) falls.push(this.#takeFall(b, above, y));
        break;
      }
      // 2. Pieces that no longer touch the ground.
      const stamp = this.stamp = (this.stamp || 0) + 1, seen = this.seen, stack = [];
      let held = 0;
      for (const i of b.cells) if (i < layer) { seen[i] = stamp; stack.push(i); held++; }
      while (stack.length) {
        const i = stack.pop(), x = i % sx, column = i % layer, z = (column - x) / sx, y = (i - column) / layer;
        for (let f = 0; f < 6; f++) {
          if (f === 0 ? x === sx - 1 : f === 1 ? x === 0 : f === 2 ? y === sy - 1 : f === 3 ? y === 0 : f === 4 ? z === sz - 1 : z === 0) continue;
          const j = i + (f === 0 ? 1 : f === 1 ? -1 : f === 2 ? layer : f === 3 ? -layer : f === 4 ? sx : -sx);
          if (owner[j] === id && type[j] !== EMPTY && seen[j] !== stamp) { seen[j] = stamp; stack.push(j); held++; }
        }
      }
      if (held === b.cells.size) continue;
      const loose = new Set();
      for (const i of b.cells) if (seen[i] !== stamp) loose.add(i);
      while (loose.size) {
        const first = loose.values().next().value, group = [first], todo = [first];
        loose.delete(first);
        while (todo.length) {
          const [x, y, z] = this.coords(todo.pop());
          for (const [dx, dy, dz] of NEAR) {
            if (!this.inside(x + dx, y + dy, z + dz)) continue;
            const j = this.index(x + dx, y + dy, z + dz);
            if (loose.delete(j)) { group.push(j); todo.push(j); }
          }
        }
        falls.push(this.#takeFall(b, group, null));
      }
    }
    this.dirty.clear();
    return falls;
  }

  #takeFall(b, indices, breakY) {
    const cells = indices.map(i => this.remove(i)).filter(Boolean);
    let x = 0, z = 0, y = Infinity;
    for (const c of cells) { x += c.x + .5; z += c.z + .5; if (c.y < y) y = c.y; }
    x /= cells.length; z /= cells.length;
    // Lean towards the side where the holding layer lost the most.
    let lx = 0, lz = 0;
    if (breakY !== null) {
      let n = 0, hx = 0, hz = 0;
      for (const i of b.cells) {
        const [cx, cy, cz] = this.coords(i);
        if (cy === breakY) { n++; hx += cx + .5; hz += cz + .5; }
      }
      if (n) { lx = x - hx / n; lz = z - hz / n; }
    }
    const len = Math.hypot(lx, lz);
    return { cells, pivot: [x, y, z], lean: len > .05 ? [lx / len, lz / len] : [0, 0] };
  }

  /** First solid brick along a ray. dir must be a unit vector. Returns {t, x, y, z} or null. */
  raycast(ox, oy, oz, dx, dy, dz, max = 400) {
    let t = 0;
    // Skip forward to the grid if the ray starts outside it.
    for (const [o, d, s] of [[ox, dx, this.sx], [oy, dy, this.sy], [oz, dz, this.sz]]) {
      if (o < 0 && d > 0) t = Math.max(t, -o / d);
      else if (o > s && d < 0) t = Math.max(t, (s - o) / d);
    }
    t += 1e-6;
    let x = Math.floor(ox + dx * t), y = Math.floor(oy + dy * t), z = Math.floor(oz + dz * t);
    const step = [Math.sign(dx), Math.sign(dy), Math.sign(dz)];
    const delta = [Math.abs(1 / dx), Math.abs(1 / dy), Math.abs(1 / dz)];
    const next = (o, d, c, s) => (s > 0 ? (c + 1 - o) / d : s < 0 ? (c - o) / d : Infinity);
    let tx = next(ox, dx, x, step[0]), ty = next(oy, dy, y, step[1]), tz = next(oz, dz, z, step[2]);
    while (t <= max) {
      if (this.inside(x, y, z) && this.type[this.index(x, y, z)] !== EMPTY) return { t, x, y, z };
      if (tx < ty && tx < tz) { t = tx; tx += delta[0]; x += step[0]; }
      else if (ty < tz) { t = ty; ty += delta[1]; y += step[1]; }
      else { t = tz; tz += delta[2]; z += step[2]; }
    }
    return null;
  }
}

const NEAR = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
