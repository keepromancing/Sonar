/* Pocket sonar: the 3D scanner.

   One speaker and one mic can't tell where an echo comes from. A phone on the move
   can. Somebody stands still, holds it out at arm's length and sweeps it over the
   room, so where it points is also where it is: an arm's length from the shoulder,
   that way. Sweeping toward a wall brings the wall's echo closer, and sweeping away
   takes it farther off, by an amount that fits only one direction. So every ping
   votes for all the places its echoes could have come from, and only real surfaces
   collect votes from all of them.

   Plain script, no dependencies, and it knows nothing of pages. Attaches
   window.Scan. A direction is [x, y, z] with z up. Distances are metres from the
   shoulder, unless they're called ranges: those are from the phone. */
(function (root) {
  'use strict';

  const ARM = 0.65;            // metres from the shoulder to the phone's speaker, until the room says better
  const ARMS = [0.5, 0.82];    // what an arm can be
  const NEAR = 0.35;           // ranges below this are the phone itself. A ceiling can come this close
  const FAR = 5.5;             // how far out walls are looked for
  const STEP = 0.05;           // between the distances that are tried
  const B = Math.round(FAR / STEP);
  const DEEP = 17;             // decibels below a ping's loudest echo that still count
  const SIDE = 0.15;           // cosine: what's more to the side of the phone than this hardly echoes
  const ENOUGH = 4;            // pings, more or less, before a direction says anything
  const FARTHER = 0.04;        // a wall a metre farther off needs this much better a score
  const AGREE = 0.73;          // votes that six sides need together. Pure noise never got past 0.7, and no room under 0.76
  const CLEAR = 0.15;          // a side this sure is nearly always real. Above 0 it mostly is
  const WALL = [0.8, FAR], FLOOR = [0.8, 1.9], CEILING = [0.5, 3.2];      // what's likely, seen from a shoulder
  const TURN = Math.PI / 180;

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const median = list => list.sort((a, b) => a - b)[list.length >> 1];

  /* n directions, spread evenly over a ball. */
  function ball(n) {
    return Array.from({ length: n }, (_, i) => {
      const z = 1 - 2 * (i + 0.5) / n, a = i * 2.399963, r = Math.sqrt(1 - z * z);
      return [r * Math.cos(a), r * Math.sin(a), z];
    });
  }

  /* Where the charging-port end points, from the angles that browsers give. */
  function pointing(alpha, beta) {
    const a = alpha * TURN, b = beta * TURN;
    return [Math.cos(b) * Math.sin(a), -Math.cos(b) * Math.cos(a), -Math.sin(b)];
  }

  class Scanner {
    constructor({ cell, directions = 1000 }) {
      this.cell = cell;                          // metres of range between two values of a ping
      this.arm = ARM;
      this.pings = [];                           // { u: where it pointed, v: how bright each range was, 0 to 1 }
      this.mean = null;                          // how bright each range is on average
      this.dirs = ball(directions);
      this.clear();
    }
    clear() {
      this.sum = new Float32Array(this.dirs.length * B);
      this.weight = new Float32Array(this.dirs.length);
    }

    /* One ping: where the phone pointed, and how loud each range was, already made
       up for distance as in Engine.amp. */
    add(u, amp) {
      const n = amp.length, from = Math.ceil(NEAR / this.cell), v = new Float32Array(n);
      let top = 0;
      for (let i = from; i < n; i++) if (amp[i] > top) top = amp[i];
      if (!top) return;
      for (let i = from; i < n; i++) v[i] = Math.max(0, 1 + 20 / DEEP * Math.log10(amp[i] / top + 1e-9));
      const ping = { u, v };
      this.pings.push(ping);
      if (!this.mean || this.mean.length !== n) this.mean = new Float32Array(n);
      const k = 1 / this.pings.length;
      for (let i = from; i < n; i++) this.mean[i] += (v[i] - this.mean[i]) * k;
      this.vote(ping);
    }

    /* A ping's votes, for the picture. What's at the same range whichever way the phone
       points isn't a wall, so only what's brighter than usual counts. */
    vote({ u, v }) {
      const { sum, weight, mean, dirs } = this, k = 1 / this.cell, n = v.length;
      for (let d = 0; d < dirs.length; d++) {
        const c = dot(u, dirs[d]);
        if (c < SIDE) continue;
        weight[d] += c;
        for (let b = 0, o = d * B, x = (STEP / 2 - this.arm * c) * k; b < B; b++, x += STEP * k) if (x > 0 && x < n) sum[o + b] += c * (v[x | 0] - mean[x | 0]);
      }
    }

    /* The picture again from the start, now that all pings are in and the arm is known. */
    redraw() {
      this.clear();
      for (const p of this.pings) this.vote(p);
    }

    /* The brightest places, two at most for each direction that was looked at: which way
       from the shoulder, how far, and how bright. Far out it's all a murmur, so what
       counts is how much brighter a place is than others that far away. */
    places() {
      const { sum, weight, dirs } = this, usual = new Float32Array(B), found = [];
      const known = [...dirs.keys()].filter(d => weight[d] > ENOUGH);
      for (const d of known) for (let b = 0; b < B; b++) usual[b] += sum[d * B + b] / weight[d] / known.length;
      for (const d of known) {
        const ripe = weight[d] / (weight[d] + 6), s = new Float32Array(B);      // a few pings that agree don't mean much yet
        for (let b = 0; b < B; b++) s[b] = (sum[d * B + b] / weight[d] - usual[b]) * ripe;
        for (const p of this.peaks(s, 0.6, FAR).slice(0, 2)) if (p.s > 0.06) found.push({ n: dirs[d], d: p.d, s: p.s });
      }
      return found;
    }

    /* Bumps in a list of scores by distance, best first. */
    peaks(s, lo, hi) {
      const found = [];
      for (let b = Math.max(1, Math.round(lo / STEP)); b < Math.min(B - 1, hi / STEP); b++) {
        if (!(s[b] > s[b - 1] && s[b] >= s[b + 1])) continue;
        const bend = s[b - 1] - 2 * s[b] + s[b + 1], f = bend < 0 ? 0.5 * (s[b - 1] - s[b + 1]) / bend : 0;
        found.push({ s: s[b], d: (b + 0.5 + f) * STEP });
      }
      return found.sort((a, b) => b.s - a.s);
    }

    /* How many votes a flat surface gets that faces us from direction q, at each distance. */
    flat(q, arm = this.arm) {
      const s = new Float32Array(B), k = 1 / this.cell, mean = this.mean;
      let w = 0;
      for (const { u, v } of this.pings) {
        const c = dot(u, q);
        if (c < SIDE) continue;
        w += c;
        for (let b = 0, x = (STEP / 2 - arm * c) * k; b < B; b++, x += STEP * k) if (x > 0 && x < v.length) s[b] += c * (v[x | 0] - mean[x | 0]);
      }
      if (w <= ENOUGH) return null;
      for (let b = 0; b < B; b++) s[b] /= w;
      return s;
    }

    /* The same for a single spot, like a corner. */
    spot(p, arm = this.arm) {
      const far = Math.hypot(p[0], p[1], p[2]), mean = this.mean;
      if (far >= FAR) return 0;
      let s = 0, w = 0;
      for (const { u, v } of this.pings) {
        const c = dot(u, p) / far;
        if (c < SIDE) continue;
        const i = Math.sqrt((p[0] - arm * u[0]) ** 2 + (p[1] - arm * u[1]) ** 2 + (p[2] - arm * u[2]) ** 2) / this.cell | 0;
        w += c;
        if (i < v.length) s += c * (v[i] - mean[i]);
      }
      return w <= ENOUGH ? 0 : s / w;
    }

    /* The room as a box: which way its walls face, and how far off each one is. Walls
       vote, and so do the edges where they'd have to meet. A farther wall needs more
       votes, because sound that bounced twice looks like a wall behind the real one.
       Null until enough of the room has been heard, and when the pings don't agree on
       anything, as in noise. */
    room() {
      if (this.pings.length < 30) return null;
      const look = (n, [from, to]) => {      // the three best distances that way
        const s = this.flat(n);
        if (!s) return [];
        for (let b = 0; b < B; b++) s[b] -= FARTHER * (b + 0.5) * STEP;
        return this.peaks(s, from, to).slice(0, 3).map(p => ({ ...p, n }));
      };
      const meet = (...faces) => this.spot([0, 1, 2].map(i => faces.reduce((t, f) => t + f.n[i] * f.d, 0)));
      const around = Array.from({ length: 120 }, (_, i) => look([Math.cos(i * 3 * TURN), Math.sin(i * 3 * TURN), 0], WALL));
      const unheard = [{ s: 0, d: FAR, n: null }];
      let best = null;
      for (let h = 0; h < 30; h++) {
        const [A, C, E, G] = [0, 30, 60, 90].map(o => around[h + o].length ? around[h + o] : unheard), known = new Map();
        const edge = (i, a, b) => {
          const k = `${i} ${a.d} ${b.d}`;
          if (!known.has(k)) known.set(k, a.n && b.n ? 0.5 * meet(a, b) : 0);
          return known.get(k);
        };
        for (const a of A) for (const c of C) for (const e of E) for (const g of G) {
          const s = a.s + c.s + e.s + g.s + edge(0, a, c) + edge(1, c, e) + edge(2, e, g) + edge(3, g, a);
          if (!best || s > best.s) best = { s, walls: [a, c, e, g] };
        }
      }
      const walls = best.walls.filter(w => w.n);
      const lid = list => list.map(f => ({ ...f, all: f.s + 0.25 * walls.reduce((t, w) => t + meet(w, f), 0) })).sort((a, b) => b.all - a.all)[0];
      // From here on: four walls, each a quarter turn on from the last, then the ceiling and the floor
      const sides = [...best.walls, lid(look([0, 0, 1], CEILING)), lid(look([0, 0, -1], FLOOR))].map(f => f?.n ? { n: f.n, d: f.d, s: f.s + FARTHER * f.d } : null);
      return sides.reduce((t, f) => t + (f ? f.s : 0), 0) > AGREE ? this.size(sides) : null;
    }

    /* Sound that bounces back and forth between two facing walls always takes the same
       time, wherever the phone is. So the average of all pings knows the room's length,
       width and height by themselves, and how far it is from edge to edge and corner to
       corner. That gives the size better than an arm can, and the arm's length too.
       A side is { n: which way, d: how far, s: its votes, sure }. */
    size(sides) {
      const ring = this.ring(), pairs = [[0, 2], [1, 3], [4, 5]];
      const near = (f, arm) => {
        if (!f) return null;
        const want = f.d + (arm - this.arm) * 0.8;
        return this.peaks(this.flat(f.n, arm), want - 0.2, want + 0.2)[0] ?? { d: want, s: 0 };
      };
      let best = null;
      for (let arm = ARMS[0]; arm <= ARMS[1] + 1e-9; arm += 0.02) {
        const now = sides.map(f => near(f, arm)), votes = 0.25 * now.reduce((t, f) => t + (f ? f.s : 0), 0) - 2 * (arm - ARM) ** 2;
        const picks = pairs.map(([a, b]) => {
          if (!now[a] || !now[b]) return [{ r: null, s: 0 }];
          const d = now[a].d + now[b].d, own = ring.near(d, 0.2).map(p => ({ ...p, s: p.s - 3 * (p.r - d) ** 2 }));
          return [...own.sort((p, q) => q.s - p.s).slice(0, 3), { r: d, s: 0, guess: true }];
        });
        for (const l of picks[0]) for (const w of picks[1]) for (const h of picks[2]) {
          let s = votes + l.s + w.s + h.s;
          for (const m of [[l, w], [l, h], [w, h], [l, w, h]]) if (m.every(p => p.r != null)) s += 0.5 * ring.at(Math.hypot(...m.map(p => p.r)));
          if (!best || s > best.s) best = { s, arm, now, dims: [l, w, h] };
        }
      }
      const found = sides.map((f, i) => f && { n: f.n, d: best.now[i].d, s: f.s }), across = [2, 3, 0, 1, 5, 4];
      found.forEach((f, i) => { if (f) f.sure = this.sure(f, found.filter((g, j) => g && j !== i && j !== across[i]), found[across[i]], best.arm, ring); });
      return {
        arm: best.arm,
        sides: found,
        dims: best.dims.map((p, i) => p.r == null ? null : { m: p.r, sure: !p.guess && ring.at(p.r) > 0.2 && pairs[i].every(j => found[j].sure > CLEAR) })
      };
    }
    /* Is a side real? The box always has six, also where a room is open. The signs of a
       real one: it got votes, and so did the edges where it meets its neighbours. Also
       from well past it, the phone hears it more often than places a foot before or
       behind it. And sound bounces back and forth between it and the side across.
       Made-up ones are mostly far away. Each sign counts for about as much as it helped
       to tell them apart in pretend rooms, and above 0 a side is taken for real. */
    sure(f, neighbours, other, arm, ring) {
      const mean = this.mean, edges = neighbours.map(g => this.spot([0, 1, 2].map(k => f.n[k] * f.d + g.n[k] * g.d), arm));
      const aside = this.pings.map(({ u, v }) => ({ v, c: dot(u, f.n) })).filter(({ c }) => c > 0.6 && c < 0.85);
      const often = d => {
        let heard = 0;
        for (const { v, c } of aside) {
          const at = (d - arm * c) / this.cell | 0;
          for (let i = Math.max(0, at - 5); i <= at + 5 && i < v.length; i++) if (v[i] - mean[i] > 0.15) { heard++; break; }
        }
        return heard / (aside.length || 1);
      };
      const around = [-0.45, -0.35, -0.25, 0.25, 0.35, 0.45].reduce((t, by) => t + often(f.d + by) / 6, 0);
      const back = other ? Math.max(0, ...ring.near(f.d + other.d, 0.12).map(p => p.s)) : 0;
      return 2 * f.s + 3 * edges.reduce((t, e) => t + e, 0) / (edges.length || 1) + often(f.d) - around + Math.min(0.3, back) - 0.2 * f.d - 0.5;
    }
    /* How much each range stands out from its neighbours, on average over all pings. */
    ring() {
      const m = this.fine ?? this.mean, n = m.length, cell = this.cell, out = new Float32Array(n);      // fine: only in tests/support/rescan.mjs
      const at = i => i * cell + 0.01;      // the speaker and the mic are 2 cm apart, as in Engine.rangeOf
      for (let i = 40; i < n - 40; i++) out[i] = m[i] - median(Array.from(m.subarray(i - 40, i + 41)));
      const span = (r, by) => [Math.max(1, Math.round((r - by) / cell)), Math.min(n - 2, Math.round((r + by) / cell))];
      return {
        at(r) { const [a, b] = span(r, 0.02); let top = 0; for (let i = a; i <= b; i++) if (out[i] > top) top = out[i]; return top; },
        near(r, by) { const [a, b] = span(r, by), found = []; for (let i = a; i <= b; i++) if (out[i] > 0 && out[i] > out[i - 1] && out[i] >= out[i + 1]) found.push({ r: at(i), s: out[i] }); return found; }
      };
    }
  }

  /* A whole scan as text, for the report: where the phone pointed, and how bright each
     range was, in 8 steps and 7 cm pieces. Enough to work the room out again, which
     tests/support/rescan.mjs does, and far too little to hear anything in. */
  const PACK = { signs: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', from: NEAR, piece: 0.07, pieces: 80 };
  function pack({ pings, cell, mean }) {
    if (!mean) return '';
    const { signs, from, piece, pieces } = PACK, at = j => Math.round((from + j * piece) / cell);
    const angle = part => { const x = Math.max(0, Math.min(4095, Math.round(part * 4096))); return signs[x >> 6] + signs[x & 63]; };
    const rows = pings.map(({ u, v }) => {
      const step = j => { let top = 0; for (let i = at(j); i < Math.min(v.length, at(j + 1)); i++) if (v[i] > top) top = v[i]; return Math.round(top * 7); };
      let t = angle((Math.atan2(u[1], u[0]) / (2 * Math.PI) + 1) % 1) + angle(Math.asin(Math.max(-1, Math.min(1, u[2]))) / Math.PI + 0.5);
      for (let j = 0; j < pieces; j += 2) t += signs[step(j) * 8 + step(j + 1)];
      return t;
    });
    return [Math.round(cell * 1e6), Array.from(mean, x => signs[Math.round(x * 63)]).join(''), ...rows].join('.');
  }

  root.Scan = { Scanner, pointing, ball, pack, PACK, CLEAR };
})(typeof window === 'undefined' ? globalThis : window);
