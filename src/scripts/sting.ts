import glyphData from './sting-glyphs.json';

type Part = { d: string; eo: boolean };
type Glyph = { w: number; h: number; parts: Part[]; boxes?: number[][] };
type GlyphName = 'logo' | 'm' | 'colon' | 'a' | 'braces';

const G = glyphData as Record<GlyphName, Glyph>;
const C = { gold: '#FFD600', ink: '#212732', paper: '#F9F9F9', white: '#FFFFFF' };

export const DUR = 6.4;
const BLINK = 0.53;
const T_TILE = 1.75, STAG = 0.075, T_ROT = 2.53, T_WIPE = 2.95, T_TYPE = 3.53, LET = 0.115;

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
const eOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const eInOutExpo = (x: number) =>
  x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
const eInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const eInCubic = (x: number) => x * x * x;
const spring = (x: number, z = 7, f = 12) => (x <= 0 ? 0 : 1 - Math.exp(-z * x) * Math.cos(f * x));

const TILES: { gx: number; gy: number; name: GlyphName; fill: string; glyph: string; line: boolean }[] = [
  { gx: -1, gy: -1, name: 'm', fill: C.paper, glyph: C.ink, line: false },
  { gx: 1, gy: -1, name: 'colon', fill: C.ink, glyph: C.gold, line: true },
  { gx: -1, gy: 1, name: 'a', fill: C.ink, glyph: C.gold, line: true },
  { gx: 1, gy: 1, name: 'braces', fill: C.white, glyph: C.ink, line: false },
];

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
const rrLen = (s: number, r: number) => 4 * (s - 2 * r) + 2 * Math.PI * r;

export function createSting(canvas: HTMLCanvasElement) {
  const paths = {} as Record<GlyphName, { p: Path2D; eo: boolean }[]>;
  (Object.keys(G) as GlyphName[]).forEach((k) => {
    paths[k] = G[k].parts.map((p) => ({ p: new Path2D(p.d), eo: p.eo }));
  });

  const ctx = canvas.getContext('2d')!;
  const off = document.createElement('canvas');
  const o = off.getContext('2d')!;
  let W = 0, H = 0, K = 1;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round((canvas.clientWidth || window.innerWidth) * dpr);
    H = Math.round((canvas.clientHeight || window.innerHeight) * dpr);
    canvas.width = off.width = W;
    canvas.height = off.height = H;
    K = Math.min(W, H) / 1080;
  }

  function drawGlyph(g: CanvasRenderingContext2D, name: GlyphName, size: number, color: string) {
    const s = size / G[name].w;
    g.save();
    g.scale(s, s);
    g.translate(-G[name].w / 2, -G[name].h / 2);
    g.fillStyle = color;
    if (name === 'colon') {
      g.beginPath();
      g.arc(98, 66, 19, 0, 7);
      g.arc(98, 127, 19, 0, 7);
      g.fill();
    } else for (const q of paths[name]) g.fill(q.p, q.eo ? 'evenodd' : 'nonzero');
    g.restore();
  }

  function strokeGlyph(g: CanvasRenderingContext2D, name: GlyphName, size: number, color: string, lw: number, dash: number) {
    const s = size / G[name].w;
    g.save();
    g.scale(s, s);
    g.translate(-G[name].w / 2, -G[name].h / 2);
    g.strokeStyle = color;
    g.lineWidth = lw / s;
    g.lineJoin = 'round';
    g.setLineDash([900, 900]);
    g.lineDashOffset = 900 * (1 - dash);
    for (const q of paths[name]) g.stroke(q.p);
    g.restore();
  }

  function lineDiamond(
    g: CanvasRenderingContext2D, cx: number, cy: number, size: number, rot: number, draw: number,
    color: string, lw: number, glyph?: { name: GlyphName; rot: number },
  ) {
    if (draw <= 0) return;
    const r = size * 0.11;
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    rr(g, -size / 2, -size / 2, size, size, r);
    const L = rrLen(size, r);
    g.setLineDash([L * draw, L]);
    g.strokeStyle = color;
    g.lineWidth = lw;
    g.stroke();
    g.setLineDash([]);
    if (glyph) {
      g.rotate(-rot + glyph.rot);
      strokeGlyph(g, glyph.name, size * 0.5, color, lw, clamp(draw * 1.3 - 0.3));
    }
    g.restore();
  }

  function scene(g: CanvasRenderingContext2D, t: number) {
    g.clearRect(0, 0, W, H);
    g.save();
    const cam = 1 + 0.035 * eInOutCubic(prog(t, 0, DUR));
    const kick = t > T_WIPE + 0.28 ? Math.exp(-28 * (t - (T_WIPE + 0.28))) : 0;
    const sh = kick * 6 * K;
    g.translate(W / 2 + Math.sin(t * 93) * sh, H / 2 + Math.cos(t * 71) * sh);
    g.scale(cam, cam);

    const wipeP = eInOutExpo(prog(t, T_WIPE, T_WIPE + 0.62));
    const diag = Math.hypot(W, H) * 1.05;

    if (wipeP < 1) {
      g.fillStyle = C.ink;
      g.fillRect(-W, -H, 2 * W, 2 * H);
      const gp = prog(t, 0.15, 2.6);
      const cell = 300 * K, gap = 36 * K;
      for (let i = -4; i <= 4; i++)
        for (let j = -4; j <= 4; j++) {
          const dp = eOutCubic(clamp(gp * 1.6 - Math.hypot(i, j) * 0.12));
          if (dp <= 0) continue;
          g.save();
          g.translate(i * (cell + gap) + t * 14 * K, j * (cell + gap) - t * 8 * K);
          rr(g, -cell / 2, -cell / 2, cell, cell, cell * 0.11);
          const L = rrLen(cell, cell * 0.11);
          g.setLineDash([L * dp, L]);
          g.strokeStyle = 'rgba(255,255,255,.07)';
          g.lineWidth = 2 * K;
          g.stroke();
          g.setLineDash([]);
          g.restore();
        }
    }

    if (wipeP > 0) {
      g.save();
      g.rotate(Math.PI / 4);
      const s = diag * 1.5 * wipeP;
      g.fillStyle = C.gold;
      rr(g, -s / 2, -s / 2, s, s, s * 0.11 * (1 - wipeP) + 1);
      g.fill();
      g.restore();
    }

    const ringP = prog(t, T_WIPE - 0.04, T_WIPE + 0.5);
    if (ringP > 0 && ringP < 1) {
      const s = diag * 1.6 * eOutExpo(ringP);
      g.save();
      g.rotate(Math.PI / 4);
      g.globalAlpha = 1 - ringP;
      rr(g, -s / 2, -s / 2, s, s, s * 0.11);
      g.strokeStyle = C.white;
      g.lineWidth = (14 * (1 - ringP) + 2) * K;
      g.stroke();
      g.restore();
    }

    if (wipeP > 0.3) {
      const lp = t - (T_WIPE + 0.25);
      const dr = (x: number) => eInOutCubic(clamp(x));
      const drift = (t - T_WIPE) * 10 * K;
      const lw = 3 * K;
      const R = Math.PI / 4;
      g.save();
      g.translate(-W / 2, -H / 2);
      lineDiamond(g, W * 0.8 + drift, H * 0.02 - drift * 0.5, 760 * K, R, dr(lp / 0.9), C.white, lw);
      lineDiamond(g, W * 0.1 - drift * 0.6, H * 1.02 + drift * 0.3, 700 * K, R, dr((lp - 0.08) / 0.9), C.white, lw);
      lineDiamond(g, W * 0.96 - drift * 0.4, H - drift * 0.2, 640 * K, R, dr((lp - 0.16) / 0.9), C.white, lw, { name: 'm', rot: R });
      lineDiamond(g, W * 0.13 + drift * 0.3, H * 0.18 + drift * 0.2, 300 * K, R, dr((lp - 0.24) / 0.8), C.white, lw, { name: 'braces', rot: R });
      g.restore();
    }

    const tileOut = prog(t, T_WIPE - 0.02, T_WIPE + 0.42);
    if (tileOut < 1) {
      const rotP = eInOutCubic(prog(t, T_ROT, T_WIPE));
      const S = 210 * K, gapBase = 26 * K;
      const spread = gapBase + rotP * 40 * K + eInCubic(tileOut) * diag * 0.9;
      g.save();
      g.rotate((rotP * Math.PI) / 4);
      g.scale(1 + rotP * 0.08, 1 + rotP * 0.08);
      TILES.forEach((tl, i) => {
        const tp = prog(t, T_TILE + i * STAG, T_TILE + i * STAG + 0.9);
        if (tp <= 0) return;
        const sc = spring(tp * 1.1, 6.5, 11);
        const r0 = (1 - eOutCubic(clamp(tp * 1.6))) * (-Math.PI / 2);
        const offs = (S + spread) / 2;
        const emerge = eOutExpo(clamp(tp * 1.8));
        g.save();
        g.translate(tl.gx * offs * emerge, tl.gy * offs * emerge);
        g.rotate(r0 + eInCubic(tileOut) * tl.gx * tl.gy * 0.6);
        g.scale(sc, sc);
        g.globalAlpha = 1 - eInCubic(clamp(tileOut * 1.4 - 0.4));
        rr(g, -S / 2, -S / 2, S, S, S * 0.11);
        g.fillStyle = tl.fill;
        g.fill();
        if (tl.line) {
          g.strokeStyle = 'rgba(255,255,255,.55)';
          g.lineWidth = 2.5 * K;
          g.stroke();
        }
        const gp = spring(prog(t, T_TILE + i * STAG + 0.12, T_TILE + i * STAG + 0.9) * 1.1, 7, 13);
        g.scale(gp, gp);
        g.rotate((-rotP * Math.PI) / 4);
        drawGlyph(g, tl.name, S, tl.glyph);
        g.restore();
      });
      g.restore();
    }

    if (t < T_TILE + 0.25) {
      const LS = 2.7 * K, ch = 106 * LS, cw = 11 * LS;
      const on = (t > 0.1 && t < 0.1 + BLINK) || t > 0.1 + 2 * BLINK;
      const shrink = 1 - eInOutExpo(prog(t, T_TILE - 0.06, T_TILE + 0.2));
      if (on && shrink > 0) {
        g.fillStyle = C.gold;
        g.save();
        g.scale(1, shrink);
        g.fillRect(-cw / 2, -ch / 2, cw, ch);
        g.restore();
      }
    }

    if (t >= T_TYPE - 0.12) {
      const LS = 2.7 * K;
      const L = G.logo, B = L.boxes!;
      let cx = 0;
      for (let i = 0; i < 5; i++) {
        const target = B[i][2] + 15;
        const prev = i === 0 ? 0 : B[i - 1][2] + 15;
        const k = eOutExpo(prog(t, T_TYPE + i * LET, T_TYPE + i * LET + 0.16));
        if (k > 0) cx = lerp(prev, target, k);
      }
      const curW = 11;
      const settle = eInOutCubic(prog(t, T_TYPE, T_TYPE + 5 * LET + 0.4));
      const ox = -lerp(cx + curW, L.w, settle) / 2;
      g.save();
      g.scale(LS, LS);
      g.translate(ox, -L.h / 2);
      g.fillStyle = C.ink;
      for (let i = 0; i < 5; i++) {
        const p = prog(t, T_TYPE + i * LET, T_TYPE + i * LET + 0.5);
        if (p <= 0) continue;
        const b = B[i], bx = (b[0] + b[2]) / 2, by = b[3];
        const s = spring(p * 1.15, 6, 12.5);
        const yo = (1 - eOutCubic(clamp(p * 2))) * 28;
        g.save();
        g.translate(bx, by + yo);
        g.scale(lerp(0.5, 1, s), s);
        g.translate(-bx, -by);
        g.globalAlpha = clamp(p * 5);
        const q = paths.logo[i];
        g.fill(q.p, q.eo ? 'evenodd' : 'nonzero');
        g.restore();
      }
      const tb = T_TYPE + 4 * LET + BLINK;
      const ph = Math.floor((t - tb) / BLINK);
      const blink = t < T_TYPE - 0.04 ? false : t < tb ? true : ph % 2 === 1 || ph >= 3;
      if (blink) {
        const appear = eOutExpo(prog(t, T_TYPE - 0.12, T_TYPE));
        g.fillStyle = C.ink;
        g.save();
        g.translate(cx + curW / 2, L.h / 2);
        g.scale(1, appear);
        g.fillRect(-curW / 2, -L.h / 2, curW, L.h);
        g.restore();
      }
      g.restore();
    }
    g.restore();
  }

  const SUB = 4, SHUTTER = 0.5 / 60;
  function render(t: number) {
    if (!W || !H) resize();
    if (!W || !H) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < SUB; i++) {
      scene(o, Math.max(0, t + (i / SUB - 0.5) * SHUTTER));
      ctx.globalAlpha = 1 / SUB;
      ctx.drawImage(off, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  resize();
  return { render, resize };
}
