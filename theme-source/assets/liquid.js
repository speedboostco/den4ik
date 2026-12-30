/* Luxen liquid. Two colours, one fluid.
   A scalar field (wavy edge plus metaballs) is contoured every frame and used as the clip path of the dark layer,
   so text and products inside waves and bubbles change colour by themselves. No dependencies. */
(() => {
  const engines = new Set();
  let raf = 0, last = 0;
  const loop = (now) => {
    const dt = Math.min(0.034, (now - last) / 1000 || 0.016);
    last = now;
    let live = false;
    engines.forEach((e) => { if (e.seen && e.on) { live = true; e.frame(now / 1000, dt); } });
    raf = live ? requestAnimationFrame(loop) : 0;
  };
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  const rnd = (a, b) => a + Math.random() * (b - a);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* Contour segments per cell. Edges: 0 top, 1 right, 2 bottom, 3 left. The filled side is always on the left. */
  const CASES = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];

  class Liquid {
    constructor(host, target, o) {
      this.host = host; this.target = target;
      this.o = { axis: 'x', count: 14, amp: 0.04, rmin: 7, rmax: 62, spread: 0.32, drift: 1, sides: 'both', follow: 0.3, cursor: false, line: 0.55, plane: true, near: 9, rate: 1, ...o };
      this.seen = false; this.on = true; this.pos = 0; this.prev = null; this.slosh = 0; this.level = 1; this.balls = [];
      this.cv = document.createElement('canvas');
      this.cv.className = 'liquid-sheen'; this.cv.setAttribute('aria-hidden', 'true');
      (this.o.canvasHost || host).append(this.cv);
      this.cx = this.cv.getContext('2d');
      new ResizeObserver(() => this.size()).observe(host);
      this.size();
      new IntersectionObserver(([x]) => { this.seen = x.isIntersecting; if (this.seen) wake(); }).observe(host);
      if (this.o.cursor) this.bind();
      engines.add(this);
    }
    size() {
      const W = this.host.clientWidth, H = this.host.clientHeight;
      if (!W || !H || (W === this.W && H === this.H)) return;
      const first = !this.W;
      this.W = W; this.H = H; this.small = W < 700;
      this.c = Math.max(8, Math.min(15, Math.sqrt((W * H) / 10500)));
      this.nx = Math.ceil(W / this.c) + 3; this.ny = Math.ceil(H / this.c) + 3;
      const n = this.nx * this.ny;
      this.f = new Float32Array(n); this.next = new Int32Array(n * 2); this.px = new Float32Array(n * 2); this.py = new Float32Array(n * 2);
      this.dpr = Math.min(2, devicePixelRatio || 1);
      this.cv.width = W * this.dpr; this.cv.height = H * this.dpr;
      this.L = this.o.axis === 'x' ? W : H; this.M = this.o.axis === 'x' ? H : W;
      this.k = this.small ? 0.6 : 1;
      if (first) { this.pos = this.L / 2; for (let i = 0; i < this.o.count * (this.small ? 0.65 : 1); i++) this.balls.push(this.spawn({}, true)); }
    }
    spawn(b, anywhere) {
      const { o, W, H, k } = this;
      const side = o.sides === 'light' ? -1 : o.sides === 'dark' ? 1 : Math.random() < 0.5 ? -1 : 1;
      const r = (o.rmin + (o.rmax - o.rmin) * Math.random() ** 2.1) * k;
      const bud = o.plane && !anywhere && Math.random() < 0.55;
      b.r = r; b.s = -side; b.age = anywhere ? 2 : 0; b.ph = rnd(0, 6.3); b.life = 1e9; b.free = false;
      if (o.axis === 'x') {
        const off = bud ? -side * r * 0.6 : side * (r + rnd(0.1, 1) ** 1.3 * o.spread * W);
        b.x = this.pos + off; b.y = anywhere ? rnd(0, H) : bud ? rnd(H * 0.35, H) : H + r + rnd(0, 80);
        b.vx = side * (bud ? rnd(26, 46) : rnd(1, 9)) * o.drift; b.vy = -rnd(0.75, 1.25) * (22 + 900 / (r + 14)) * o.rate;
      } else {
        b.s = 1; b.x = rnd(0, W); b.y = anywhere ? rnd(0, H) : H * 0.75 + r; b.vx = rnd(-5, 5); b.vy = -rnd(0.7, 1.2) * (12 + 420 / (r + 12)) * o.rate;
      }
      return b;
    }
    bind() {
      const h = this.host;
      this.cur = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, a: 0, ta: 0, s: 0, lx: 0, ly: 0 };
      const at = (e) => { const r = h.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      h.addEventListener('pointermove', (e) => {
        const c = this.cur; [c.tx, c.ty] = at(e);
        if (c.ta === 0 && c.a < 0.05) { c.x = c.lx = c.tx; c.y = c.ly = c.ty; }
        c.ta = e.target.closest('a,button') ? 0 : 1;
      });
      const leave = () => { this.cur.ta = 0; };
      h.addEventListener('pointerleave', leave); h.addEventListener('pointercancel', leave);
      h.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });
      h.addEventListener('pointerdown', (e) => {
        if (e.target.closest('a,button')) return;
        const [x, y] = at(e), s = x > this.edge(y) ? -1 : 1;
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.283 + rnd(-0.3, 0.3), v = rnd(150, 380) * this.k;
          this.balls.push({ x, y, r: rnd(7, 24) * this.k, s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0.5, ph: a, life: rnd(1.3, 2.4), free: true });
        }
        this.slosh = Math.min(1.6, this.slosh + 0.7);
      });
    }
    edge(m) {
      const t = this.t || 0, a = this.o.amp * (this.o.axis === 'x' ? Math.min(this.W, 1500) : this.H) * (this.small && this.o.axis === 'x' ? 1.25 : 1) * (1 + this.slosh);
      const u = m / (this.o.axis === 'x' ? Math.max(420, this.M) : 760);
      return this.pos + a * (0.62 * Math.sin(u * 5.1 + t * 0.95) + 0.3 * Math.sin(u * 9.7 - t * 1.35 + 1.3) + 0.16 * Math.sin(u * 17.3 + t * 2.1 + 0.6));
    }
    stamp(x, y, r, s) {
      if (r < 1.5) return;
      const { f, nx, ny, c } = this, R = r * 2.35, q = 0.6931 / (r * r);
      const i0 = Math.max(1, Math.floor((x - R) / c) + 1), i1 = Math.min(nx - 2, Math.ceil((x + R) / c) + 1);
      const j0 = Math.max(1, Math.floor((y - R) / c) + 1), j1 = Math.min(ny - 2, Math.ceil((y + R) / c) + 1);
      for (let j = j0; j <= j1; j++) {
        const dy = (j - 1) * c - y;
        for (let i = i0; i <= i1; i++) { const dx = (i - 1) * c - x; f[j * nx + i] += 2 * s * Math.exp(-(dx * dx + dy * dy) * q); }
      }
    }
    contour() {
      const { f, nx, ny, c, next, px, py } = this;
      next.fill(-1);
      const starts = [];
      const id = (i, j, e) => (e === 0 ? 2 * (j * nx + i) : e === 1 ? 2 * (j * nx + i + 1) + 1 : e === 2 ? 2 * ((j + 1) * nx + i) : 2 * (j * nx + i) + 1);
      const put = (i, j, e, k, a, b, d, g) => {
        const x = (i - 1) * c, y = (j - 1) * c;
        if (e === 0) { px[k] = x + (c * a) / (a - b); py[k] = y; } else if (e === 1) { px[k] = x + c; py[k] = y + (c * b) / (b - d); } else if (e === 2) { px[k] = x + (c * g) / (g - d); py[k] = y + c; } else { px[k] = x; py[k] = y + (c * a) / (a - g); }
      };
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const p = j * nx + i, a = f[p], b = f[p + 1], g = f[p + nx], d = f[p + nx + 1];
          const seg = CASES[(a > 0) | ((b > 0) << 1) | ((d > 0) << 2) | ((g > 0) << 3)];
          for (let q = 0; q < seg.length; q += 2) {
            const k0 = id(i, j, seg[q]), k1 = id(i, j, seg[q + 1]);
            put(i, j, seg[q], k0, a, b, d, g); put(i, j, seg[q + 1], k1, a, b, d, g);
            next[k0] = k1; starts.push(k0);
          }
        }
      }
      let out = '';
      for (const s of starts) {
        if (next[s] < 0) continue;
        const loop = [];
        let k = s;
        while (k >= 0 && next[k] >= 0) { loop.push(k); const n = next[k]; next[k] = -1; k = n; }
        const n = loop.length;
        if (n < 3) continue;
        const mx = (i) => ((px[loop[i % n]] + px[loop[(i + 1) % n]]) / 2).toFixed(1), my = (i) => ((py[loop[i % n]] + py[loop[(i + 1) % n]]) / 2).toFixed(1);
        out += `M${mx(0)} ${my(0)}`;
        for (let i = 1; i <= n; i++) out += `Q${px[loop[i % n]].toFixed(1)} ${py[loop[i % n]].toFixed(1)} ${mx(i)} ${my(i)}`;
        out += 'Z';
      }
      return out;
    }
    frame(t, dt) {
      const { o, W, H, f, nx, ny, c } = this;
      if (!W) return;
      this.t = t;
      this.tick?.(t, dt);
      if (!this.on) return;
      const move = this.prev === null ? 0 : this.pos - this.prev;
      this.prev = this.pos;
      this.slosh += (Math.min(1.1, Math.abs(move) / dt / 900) - this.slosh) * Math.min(1, dt * 2.2);

      /* Field */
      const soft = 58 * this.k, X = o.axis === 'x';
      for (let j = 0; j < ny; j++) {
        const y = (j - 1) * c, e = o.plane && X ? this.edge(y) : 0;
        for (let i = 0; i < nx; i++) {
          let v = -1;
          if (o.plane) { const d = (X ? (i - 1) * c - e : y - this.edge((i - 1) * c)) / soft; v = d > 1 ? 1 : d < -1 ? -1 : d; }
          f[j * nx + i] = v;
        }
      }

      /* Bubbles */
      const show = [], tiny = [];
      for (let q = this.balls.length - 1; q >= 0; q--) {
        const b = this.balls[q];
        b.age += dt; b.life -= dt;
        if (b.free) { b.vx *= 1 - 2.4 * dt; b.vy += (-60 - b.vy) * 1.8 * dt; } else if (X) b.x += move * o.follow;
        b.x += (b.vx + Math.sin(t * 1.1 + b.ph) * 9) * dt; b.y += b.vy * dt;
        const gap = o.plane && X ? (this.edge(b.y) - b.x) * b.s : b.r * 9;
        const r = b.r * smooth(-2.6, -1.4, gap / b.r) * (1 - smooth(o.near * 0.6, o.near, gap / W)) * smooth(0, 0.9, b.age) * smooth(0, 0.35, b.life) * this.level * (1 + 0.05 * Math.sin(t * 2.4 + b.ph));
        if (b.life <= 0) { this.balls.splice(q, 1); continue; }
        if (b.y < -b.r * 1.6 || b.x < -W * 0.25 || b.x > W * 1.25) { this.spawn(b, false); continue; }
        if (r < c * 2.6) tiny.push([b.x, b.y, r, b.s]);
        else { this.stamp(b.x, b.y, r, b.s); show.push([b.x, b.y, r, b.s]); }
      }
      const m = this.cur;
      if (m) {
        m.vx = (m.vx + (m.tx - m.x) * 0.075) * 0.8; m.vy = (m.vy + (m.ty - m.y) * 0.075) * 0.8; m.x += m.vx; m.y += m.vy;
        m.lx += (m.x - m.lx) * Math.min(1, dt * 5); m.ly += (m.y - m.ly) * Math.min(1, dt * 5);
        m.a += (m.ta - m.a) * Math.min(1, dt * 6);
        const want = m.x > this.edge(m.y) ? -1 : 1;
        m.s += (want - m.s) * Math.min(1, dt * 7);
        const R = 68 * this.k * m.a * Math.abs(m.s), s = Math.sign(m.s) || 1;
        this.stamp(m.x, m.y, R, s); this.stamp(m.lx, m.ly, R * 0.55, s);
        show.push([m.x, m.y, R, s]);
      }

      /* Keep the frame of the grid empty so every outline closes outside the picture */
      for (let i = 0; i < nx; i++) { f[i] = -1; f[(ny - 1) * nx + i] = -1; }
      for (let j = 0; j < ny; j++) { f[j * nx] = -1; f[j * nx + nx - 1] = -1; }

      /* Small bubbles are true circles: too fine for the grid, and they dissolve where they touch the liquid */
      let d = this.contour();
      const dots = [];
      for (const [x, y, r0, s] of tiny) {
        const i = Math.round(x / c) + 1, j = Math.round(y / c) + 1;
        if (i < 1 || j < 1 || i > nx - 2 || j > ny - 2) continue;
        const at = j * nx + i, far = Math.min(-s * f[at], -s * f[at - 1], -s * f[at + 1], -s * f[at - nx], -s * f[at + nx]);
        const r = r0 * smooth(0.5, 0.95, far);
        if (r < 1.2 || dots.some((o) => Math.hypot(o[0] - x, o[1] - y) < o[2] + r + 1)) continue;
        dots.push([x, y, r]); show.push([x, y, r, s]);
        const X0 = x.toFixed(1), Y0 = y.toFixed(1), R = r.toFixed(2), D = (r * 2).toFixed(2);
        d += `M${X0} ${Y0}m-${R} 0a${R} ${R} 0 1 0 ${D} 0a${R} ${R} 0 1 0 -${D} 0Z`;
      }
      d = d || 'M0 0Z';
      this.target.style.clipPath = `path(evenodd, "${d}")`;
      this.sheen(d, show);
    }
    sheen(d, show) {
      const g = this.cx, o = this.o;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.clearRect(0, 0, this.W, this.H);
      if (o.line) { g.strokeStyle = `rgba(150,184,220,${o.line})`; g.lineWidth = 1.4; g.stroke(new Path2D(d)); }
      for (const [x, y, r, s] of show) {
        if (r < 5) continue;
        const gap = !o.plane ? 9 * r : o.axis === 'x' ? (this.edge(y) - x) * s : (this.edge(x) - y) * s;
        let a = smooth(0.95, 1.7, gap / r);
        for (const n of show) if (n[2] > 3 && (n[0] !== x || n[1] !== y) && n[3] === s) a *= smooth(0.95, 1.35, Math.hypot(n[0] - x, n[1] - y) / (n[2] + r));
        const at = (Math.min(this.ny - 2, Math.max(1, Math.round(y / this.c) + 1))) * this.nx + Math.min(this.nx - 2, Math.max(1, Math.round(x / this.c) + 1));
        if (r > this.c * 2.6) a *= smooth(0.1, 0.7, s * this.f[at]);
        if (a < 0.02) continue;
        const dark = o.ink === 'light' ? s < 0 : s > 0;
        g.save(); g.globalAlpha = a; g.beginPath(); g.arc(x, y, r * 0.985, 0, 6.2832); g.clip();
        if (dark) {
          const k = g.createRadialGradient(x + r * 0.25, y + r * 0.3, r * 0.45, x, y, r);
          k.addColorStop(0, 'rgba(201,221,242,0)'); k.addColorStop(0.8, 'rgba(201,221,242,.07)'); k.addColorStop(1, 'rgba(201,221,242,.5)');
          g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2);
        } else {
          const k = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r);
          k.addColorStop(0, 'rgba(120,148,180,0)'); k.addColorStop(0.62, 'rgba(120,148,180,.08)'); k.addColorStop(1, 'rgba(96,124,158,.44)');
          g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        g.translate(x - r * 0.4, y - r * 0.48); g.rotate(-0.7); g.scale(1, 0.55);
        const h = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.38);
        h.addColorStop(0, `rgba(255,255,255,${dark ? 0.85 : 1})`); h.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = h; g.beginPath(); g.arc(0, 0, r * 0.38, 0, 6.2832); g.fill();
        g.restore();
      }
    }
    start() { if (!this.on) { this.on = true; this.prev = null; } wake(); }
    stop(clip = '') { this.on = false; this.target.style.clipPath = clip; this.cx.clearRect(0, 0, this.cv.width, this.cv.height); }
  }
  window.LuxenLiquid = Liquid;
})();
