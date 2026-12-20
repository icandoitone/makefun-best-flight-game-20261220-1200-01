'use strict';
/* Aurora Rescue renderer: a small software 3D pipeline on plain canvas.
   Chase camera behind the helicopter, a projected heightfield valley
   (snow peaks, pine slopes, frozen fjord, lit village), aurora ribbons,
   rescue beacons, the hospital helipad, and a hand-drawn helicopter
   with spinning rotors, searchlight and winch cable. */
window.AR = window.AR || {};

AR.render = (() => {
  const W = AR.WORLD;
  const particles = [];
  let cam = null; // {pos, right, up, fwd, focal, w, h}

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  function mix(c1, c2, t) {
    return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t))];
  }
  const css = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a === undefined ? 1 : a})`;
  const hash2 = (x, z) => {
    const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  function makeCamera(g, w, h) {
    const heli = g.heli;
    const fx = Math.sin(heli.heading), fz = -Math.cos(heli.heading);
    const rx = Math.cos(heli.heading), rz = Math.sin(heli.heading);
    const back = g.shotMode ? 37 : 34, side = 10, up = 10.5;
    const pos = {
      x: heli.x - fx * back + rx * side,
      y: heli.y + up,
      z: heli.z - fz * back + rz * side,
    };
    const groundAtCam = W.groundHeight(pos.x, pos.z) + 6;
    if (pos.y < groundAtCam) pos.y = groundAtCam;
    // If terrain forced the camera up, tilt the view up with it so the
    // helicopter stays mid-frame instead of sinking behind the gauges.
    const forcedUp = Math.max(0, pos.y - (heli.y + up));
    pos.x -= fx * forcedUp * 1.1;
    pos.z -= fz * forcedUp * 1.1;
    const look = { x: heli.x + fx * 52, y: heli.y - 1 + forcedUp * 0.85, z: heli.z + fz * 52 };
    let fwd = { x: look.x - pos.x, y: look.y - pos.y, z: look.z - pos.z };
    const fl = Math.hypot(fwd.x, fwd.y, fwd.z);
    fwd = { x: fwd.x / fl, y: fwd.y / fl, z: fwd.z / fl };
    // Screen-right: facing north (fwd -z) it must point east (+x).
    let right = { x: -fwd.z, y: 0, z: fwd.x };
    const rl = Math.hypot(right.x, right.z) || 1;
    right = { x: right.x / rl, y: 0, z: right.z / rl };
    const upv = {
      x: right.y * fwd.z - right.z * fwd.y,
      y: right.z * fwd.x - right.x * fwd.z,
      z: right.x * fwd.y - right.y * fwd.x,
    };
    cam = { pos, right, up: upv, fwd, focal: h * 0.98, w, h };
    return cam;
  }

  function project(x, y, z) {
    const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
    const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
    if (cz < 3) return null;
    const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
    const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
    return { x: cam.w / 2 + (cx / cz) * cam.focal, y: cam.h / 2 - (cy / cz) * cam.focal, d: cz };
  }

  function poly(ctx, pts, fill) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawSky(ctx, g, time) {
    const { w, h } = cam;
    const dawn = g.dawn; // 0 deep night -> 1 sunrise
    const top = mix([4, 8, 34], [38, 62, 110], dawn);
    const mid = mix([10, 26, 64], [96, 110, 150], dawn);
    const hor = mix([22, 52, 92], [255, 166, 96], Math.pow(dawn, 1.6));
    const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    grad.addColorStop(0, css(top));
    grad.addColorStop(0.55, css(mid));
    grad.addColorStop(1, css(hor));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Stars, twinkling, fading as dawn comes.
    const heading = g.heli.heading;
    for (const s of W.stars) {
      let rel = s.az - heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > 1.15) continue;
      const x = w / 2 + rel * w * 0.62;
      const y = h * 0.52 - Math.tan(s.el) * h * 0.34;
      if (y < 0) continue;
      const a = (1 - dawn * 0.9) * (0.45 + 0.55 * Math.abs(Math.sin(time * 1.7 + s.tw)));
      ctx.fillStyle = `rgba(220,238,255,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.fill();
    }

    // Moon with a soft halo, fixed in the north-east sky.
    let moonRel = 0.85 - heading;
    while (moonRel > Math.PI) moonRel -= Math.PI * 2;
    while (moonRel < -Math.PI) moonRel += Math.PI * 2;
    if (Math.abs(moonRel) < 1.3) {
      const mx = w / 2 + moonRel * w * 0.62, my = h * 0.16;
      const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 120);
      halo.addColorStop(0, 'rgba(210,230,255,0.5)');
      halo.addColorStop(1, 'rgba(210,230,255,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(mx - 120, my - 120, 240, 240);
      ctx.fillStyle = '#eef4ff';
      ctx.beginPath(); ctx.arc(mx, my, 25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(180,198,228,0.55)';
      [[-8, -5, 5], [7, 8, 4], [10, -10, 3], [-3, 12, 3]].forEach(([ox, oy, r]) => {
        ctx.beginPath(); ctx.arc(mx + ox, my + oy, r, 0, Math.PI * 2); ctx.fill();
      });
    }

    drawAurora(ctx, g, time);
  }

  function drawAurora(ctx, g, time) {
    const { w, h } = cam;
    const fade = 1 - g.dawn * 0.85;
    if (fade <= 0.03) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ribbons = [
      { y: 0.10, amp: 34, hue: [64, 255, 170], a: 0.34, sp: 0.16, ph: 0 },
      { y: 0.17, amp: 46, hue: [90, 230, 255], a: 0.22, sp: 0.11, ph: 2.1 },
      { y: 0.05, amp: 26, hue: [190, 110, 255], a: 0.20, sp: 0.20, ph: 4.4 },
    ];
    for (const r of ribbons) {
      const drift = -g.heli.heading * 130;
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        const thick = 46 - layer * 13;
        for (let x = -40; x <= w + 40; x += 26) {
          const wave = Math.sin(x / 330 + time * r.sp + r.ph) * r.amp
            + Math.sin(x / 127 - time * r.sp * 1.7 + r.ph) * r.amp * 0.35;
          const y = h * r.y + wave + drift * 0.02;
          if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let x = w + 40; x >= -40; x -= 26) {
          const wave = Math.sin(x / 330 + time * r.sp + r.ph) * r.amp
            + Math.sin(x / 127 - time * r.sp * 1.7 + r.ph) * r.amp * 0.35;
          const curtain = thick + 26 * Math.sin(x / 71 + time * 0.5 + r.ph);
          ctx.lineTo(x, h * r.y + wave + curtain);
        }
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, h * r.y - 30, 0, h * r.y + 110);
        grad.addColorStop(0, css(r.hue, 0));
        grad.addColorStop(0.35, css(r.hue, r.a * fade * (0.5 + layer * 0.3)));
        grad.addColorStop(1, css([150, 80, 255], 0));
        ctx.fillStyle = grad;
        ctx.fill();
      }
      // Vertical shimmer rays inside the main ribbon.
      if (r.ph === 0) {
        for (let i = 0; i < 46; i++) {
          const x = (i / 46) * w + Math.sin(time * 0.4 + i) * 9;
          const wave = Math.sin(x / 330 + time * r.sp) * r.amp;
          const y = h * r.y + wave;
          const a = 0.10 * fade * (0.5 + 0.5 * Math.sin(time * 1.3 + i * 1.7));
          ctx.strokeStyle = `rgba(140,255,205,${a.toFixed(3)})`;
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 7, y + 74); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  const SNOW = [196, 216, 242], SNOW_SHADE = [112, 140, 196];
  const ROCK = [86, 96, 124], FOREST = [24, 62, 58], FOREST2 = [18, 48, 52];
  const ICE = [128, 178, 220], SHORE = [150, 170, 205];
  const FOG = [16, 34, 70];

  function terrainColour(x, z, hgt, slope, dawn) {
    let c;
    const n = hash2(Math.round(x / 90), Math.round(z / 90));
    if (hgt < W.WATER_Y + 2.5) {
      c = mix(ICE, [86, 140, 196], n * 0.7);
      // Aurora sheen streaks on the frozen fjord.
      const streak = Math.max(0, Math.sin(x / 130 + z / 40)) ;
      c = mix(c, [90, 240, 190], streak * streak * 0.22 * (1 - dawn));
    } else if (hgt < 30) c = mix(SHORE, SNOW, n * 0.5);
    else if (Math.hypot(x - W.VILLAGE.x, z - W.VILLAGE.z) < 300) c = mix(SNOW, SHORE, n * 0.6);
    else if (slope > 1.05) c = mix(ROCK, SNOW_SHADE, clamp((hgt - 200) / 500, 0, 0.8));
    else if (hgt < 350 && slope < 0.92) c = mix(FOREST, FOREST2, n);
    else c = mix(SNOW_SHADE, SNOW, clamp((hgt - 240) / 420, 0, 1) * (0.65 + n * 0.35));
    // Moonlight from the north-east plus a dawn warm-up.
    const warm = mix(c, [255, 190, 140], dawn * 0.16);
    return warm;
  }

  function drawTerrain(ctx, g) {
    const step = 68, range = 2450;
    const cx = cam.pos.x, cz = cam.pos.z;
    const gx0 = Math.floor((cx - range) / step), gx1 = Math.ceil((cx + range) / step);
    const gz0 = Math.floor((cz - range) / step), gz1 = Math.ceil((cz + range) / step);
    const verts = new Map();
    const vert = (gx, gz) => {
      const key = gx + ',' + gz;
      let v = verts.get(key);
      if (!v) {
        const x = gx * step, z = gz * step;
        let y = W.groundHeight(x, z);
        if (y < W.WATER_Y) y = W.WATER_Y;
        v = { x, y, z, p: project(x, y, z) };
        verts.set(key, v);
      }
      return v;
    };
    const tris = [];
    for (let gx = gx0; gx < gx1; gx++) {
      for (let gz = gz0; gz < gz1; gz++) {
        const a = vert(gx, gz), b = vert(gx + 1, gz), c = vert(gx, gz + 1), d = vert(gx + 1, gz + 1);
        if (!a.p && !b.p && !c.p && !d.p) continue;
        const midD = Math.hypot((a.x + d.x) / 2 - cx, (a.z + d.z) / 2 - cz);
        if (midD > range) continue;
        tris.push({ v: [a, b, d], d: midD }, { v: [a, d, c], d: midD });
      }
    }
    tris.sort((p, q) => q.d - p.d);
    for (const tri of tris) {
      const [a, b, c] = tri.v;
      if (!a.p || !b.p || !c.p) continue;
      // Backface cull via screen-space winding.
      const area = (b.p.x - a.p.x) * (c.p.y - a.p.y) - (b.p.y - a.p.y) * (c.p.x - a.p.x);
      if (area <= 0) continue;
      const mx = (a.x + b.x + c.x) / 3, mz = (a.z + b.z + c.z) / 3;
      const mh = (a.y + b.y + c.y) / 3;
      const slope = Math.max(Math.abs(b.y - a.y), Math.abs(c.y - a.y)) / step;
      let col = terrainColour(mx, mz, mh, slope, g.dawn);
      // Slope shading: faces tilted toward the moon catch more light.
      const shade = clamp(0.72 + (a.y - c.y) / 160 + (b.y - a.y) / 260, 0.45, 1.18);
      col = col.map((v) => clamp(Math.round(v * shade), 0, 255));
      const fogT = clamp((tri.d - 700) / 2100, 0, 0.88);
      col = mix(col, mix(FOG, [150, 130, 140], g.dawn * 0.7), fogT);
      poly(ctx, [a.p, b.p, c.p], css(col));
    }
  }

  function drawPines(ctx) {
    const near = [];
    for (const p of W.pines) {
      const d = Math.hypot(p.x - cam.pos.x, p.z - cam.pos.z);
      if (d < 1050) near.push({ p, d });
    }
    near.sort((a, b) => b.d - a.d);
    for (const { p, d } of near.slice(0, 520)) {
      const base = project(p.x, p.y, p.z);
      if (!base) continue;
      const s = (cam.focal / Math.max(30, d)) * 13 * p.s;
      if (s < 2.2) continue;
      const fogT = clamp((d - 500) / 700, 0, 0.8);
      const green = css(mix(mix([16, 54, 46], [26, 78, 58], p.tone), FOG, fogT));
      ctx.fillStyle = green;
      for (let tier = 0; tier < 3; tier++) {
        const tw = s * (0.62 - tier * 0.16), ty = base.y - s * tier * 0.52;
        ctx.beginPath();
        ctx.moveTo(base.x - tw, ty);
        ctx.lineTo(base.x + tw, ty);
        ctx.lineTo(base.x, ty - s * 0.85);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = `rgba(220,235,255,${0.75 - fogT * 0.5})`;
      ctx.beginPath();
      ctx.moveTo(base.x - s * 0.13, base.y - s * 1.62);
      ctx.lineTo(base.x + s * 0.13, base.y - s * 1.62);
      ctx.lineTo(base.x, base.y - s * 1.95);
      ctx.closePath(); ctx.fill();
    }
  }

  function groundCircle(ctx, cx, cy, cz, r, fill, stroke, width) {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const p = project(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r);
      if (!p) return null;
      pts.push(p);
    }
    poly(ctx, pts, fill);
    if (stroke) {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = stroke; ctx.lineWidth = width || 2; ctx.stroke();
    }
    return pts;
  }

  function drawVillageAndPad(ctx, g, time) {
    // Houses: warm windows in the snow.
    const houses = [...W.houses].sort((a, b) =>
      Math.hypot(b.x - cam.pos.x, b.z - cam.pos.z) - Math.hypot(a.x - cam.pos.x, a.z - cam.pos.z));
    for (const hs of houses) {
      const d = Math.hypot(hs.x - cam.pos.x, hs.z - cam.pos.z);
      if (d > 1900) continue;
      const ca = Math.cos(hs.rot), sa = Math.sin(hs.rot);
      const corner = (ox, oy, oz) => project(
        hs.x + ox * ca - oz * sa, hs.y + oy - 3, hs.z + ox * sa + oz * ca);
      const w2 = hs.w / 2, d2 = hs.w * 0.36;
      const f1 = corner(-w2, 0, d2), f2 = corner(w2, 0, d2);
      const f3 = corner(w2, hs.h, d2), f4 = corner(-w2, hs.h, d2);
      const roof = corner(0, hs.h * 1.55, d2);
      if (!f1 || !f2 || !f3 || !f4 || !roof) continue;
      const fogT = clamp((d - 700) / 1400, 0, 0.85);
      poly(ctx, [f1, f2, f3, f4], css(mix([74, 58, 66], FOG, fogT)));
      poly(ctx, [f4, f3, roof], css(mix([225, 235, 250], FOG, fogT)));
      const cols = 3, rows = 2;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if (hash2(hs.x + i * 7, hs.z + j * 13) > hs.lit) continue;
        const wx = lerp(f1.x, f2.x, (i + 0.5) / cols);
        const wy = lerp(f1.y, f4.y, (j + 0.55) / rows);
        const s = Math.max(1.4, cam.focal / d * 1.5);
        ctx.fillStyle = `rgba(255,196,92,${0.95 - fogT * 0.6})`;
        ctx.fillRect(wx - s / 2, wy - s / 2, s, s * 1.25);
      }
    }

    // Hospital block beside the pad, red cross glowing.
    const pad = W.HELIPAD, py = W.padY;
    const hx = pad.x + 105, hz = pad.z - 55, hy = W.groundHeight(hx, hz);
    const hc = (ox, oy, oz) => project(hx + ox, hy + oy, hz + oz);
    const hFaces = [
      [hc(-42, 0, 26), hc(42, 0, 26), hc(42, 34, 26), hc(-42, 34, 26)],
      [hc(42, 0, 26), hc(42, 0, -26), hc(42, 34, -26), hc(42, 34, 26)],
      [hc(-42, 34, 26), hc(42, 34, 26), hc(42, 34, -26), hc(-42, 34, -26)],
    ];
    const hCols = ['#5d6d8c', '#46536e', '#dbe7f7'];
    hFaces.forEach((face, i) => { if (face.every(Boolean)) poly(ctx, face, hCols[i]); });
    const cross = project(hx, hy + 24, hz + 27);
    if (cross) {
      const s = clamp(cam.focal / cross.d * 7, 3, 26);
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(cross.x - s * 0.32, cross.y - s, s * 0.64, s * 2);
      ctx.fillRect(cross.x - s, cross.y - s * 0.32, s * 2, s * 0.64);
      for (let i = 0; i < 6; i++) {
        const wp = project(hx - 32 + i * 13, hy + 10, hz + 27);
        if (wp) { ctx.fillStyle = 'rgba(255,210,120,0.95)'; ctx.fillRect(wp.x - 2, wp.y - 3, 4, 6); }
      }
    }

    // The helipad itself: dark disc, white ring, big H, blinking edge lights.
    groundCircle(ctx, pad.x, py + 0.4, pad.z, pad.r, '#232c3d', 'rgba(240,248,255,0.9)', 3);
    groundCircle(ctx, pad.x, py + 0.5, pad.z, pad.r * 0.78, 'rgba(0,0,0,0)', 'rgba(255,209,102,0.85)', 2);
    const hLine = (x1, z1, x2, z2) => {
      const p1 = project(pad.x + x1, py + 0.6, pad.z + z1);
      const p2 = project(pad.x + x2, py + 0.6, pad.z + z2);
      if (!p1 || !p2) return;
      ctx.strokeStyle = 'rgba(245,250,255,0.95)';
      ctx.lineWidth = clamp(cam.focal / p1.d * 3.4, 1.5, 13);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    };
    hLine(-13, -17, -13, 17); hLine(13, -17, 13, 17); hLine(-13, 0, 13, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = project(pad.x + Math.cos(a) * pad.r, py + 1.2, pad.z + Math.sin(a) * pad.r);
      if (!p) continue;
      const on = Math.sin(time * 4 + i * 1.05) > -0.2;
      ctx.fillStyle = on ? '#7dffb0' : 'rgba(80,160,110,0.4)';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(cam.focal / p.d * 1.1, 1.2, 4.5), 0, Math.PI * 2); ctx.fill();
    }
    // Pulsing target ring while carrying survivors home.
    if (g.aboard > 0) {
      const pulse = pad.r * (1.25 + 0.22 * Math.sin(time * 3.2));
      groundCircle(ctx, pad.x, py + 0.7, pad.z, pulse, 'rgba(0,0,0,0)', 'rgba(125,255,176,0.8)', 3);
    }
    const label = project(pad.x, py + 30, pad.z);
    if (label && label.d < 2400) {
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(190,255,215,0.95)';
      ctx.fillText('HOSPITAL HELIPAD', label.x, label.y);
    }
  }

  function drawBeacons(ctx, g, time) {
    for (const c of W.climbers) {
      if (c.state !== 'waiting' && c.state !== 'winching') continue;
      const d = Math.hypot(c.x - cam.pos.x, c.z - cam.pos.z);
      const base = project(c.x, c.y, c.z);
      if (!base) continue;
      // Light beam spearing into the aurora sky.
      const top = project(c.x, c.y + 300, c.z);
      if (top) {
        const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
        grad.addColorStop(0, c.hue + '88');
        grad.addColorStop(1, c.hue + '00');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = grad;
        const bw = clamp(cam.focal / Math.max(60, d) * 2.6, 1.5, 9);
        ctx.beginPath();
        ctx.moveTo(base.x - bw, base.y); ctx.lineTo(base.x + bw, base.y);
        ctx.lineTo(top.x + bw * 0.3, top.y); ctx.lineTo(top.x - bw * 0.3, top.y);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      const pulse = 20 + 7 * Math.sin(time * 3.4 + c.x);
      groundCircle(ctx, c.x, c.y + 0.6, c.z, pulse, 'rgba(0,0,0,0)', c.hue, 3);
      groundCircle(ctx, c.x, c.y + 0.6, c.z, 11, 'rgba(0,0,0,0)', 'rgba(255,255,255,0.85)', 2);
      // Tent and a waving climber.
      const s = clamp(cam.focal / Math.max(40, d), 0.4, 9);
      ctx.fillStyle = '#e8552f';
      ctx.beginPath();
      ctx.moveTo(base.x - 4.4 * s, base.y);
      ctx.lineTo(base.x + 4.4 * s, base.y);
      ctx.lineTo(base.x, base.y - 3.6 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.moveTo(base.x - 1.5 * s, base.y);
      ctx.lineTo(base.x + 1.5 * s, base.y);
      ctx.lineTo(base.x, base.y - 2.1 * s);
      ctx.closePath(); ctx.fill();
      const px = base.x + 6.5 * s;
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = Math.max(1.4, s * 0.55); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, base.y); ctx.lineTo(px, base.y - 2.6 * s);           // legs/body
      ctx.moveTo(px, base.y - 2.2 * s);
      ctx.lineTo(px + Math.sin(time * 6 + c.x) * 1.7 * s, base.y - 3.9 * s); // waving arm
      ctx.stroke();
      ctx.fillStyle = '#ffe0bd';
      ctx.beginPath(); ctx.arc(px, base.y - 3.1 * s, Math.max(1.2, s * 0.55), 0, Math.PI * 2); ctx.fill();
      if (d < 2600) {
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = c.hue;
        ctx.fillText(`${c.name} · ${Math.round(Math.hypot(c.x - g.heli.x, c.z - g.heli.z))} m`,
          base.x, base.y - 34 - s * 3);
      }
    }
  }

  function drawSearchlight(ctx, g) {
    const heli = g.heli;
    const from = project(heli.x, heli.y - 2, heli.z);
    const fx = Math.sin(heli.heading), fz = -Math.cos(heli.heading);
    const tx = heli.x + fx * 55, tz = heli.z + fz * 55;
    const ty = Math.max(W.groundHeight(tx, tz), W.WATER_Y);
    const to = project(tx, ty, tz);
    if (!from || !to || heli.y - ty > 260) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
    grad.addColorStop(0, 'rgba(255,246,200,0.34)');
    grad.addColorStop(1, 'rgba(255,246,200,0.02)');
    ctx.fillStyle = grad;
    const spread = clamp(cam.focal / Math.max(60, to.d) * 26, 8, 90);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x - spread, to.y);
    ctx.lineTo(to.x + spread, to.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,214,0.20)';
    ctx.beginPath(); ctx.ellipse(to.x, to.y, spread, spread * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawHelicopter(ctx, g, time) {
    const heli = g.heli;
    const p = project(heli.x, heli.y, heli.z);
    if (!p) return;
    const s = clamp(cam.focal / Math.max(20, p.d), 0.6, 3.4); // px per metre-ish
    const u = s * 3.1; // drawing unit
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(clamp(heli.roll, -0.6, 0.6) * 0.55 + clamp(heli.pitch, -0.5, 0.5) * 0.35);
    ctx.lineJoin = 'round';

    // Soft shadow blob is drawn on the ground separately; here the aircraft.
    // Tail boom sweeping back-left, fin and tail rotor.
    ctx.fillStyle = '#c22e3a';
    ctx.beginPath();
    ctx.moveTo(-2.2 * u, -0.5 * u);
    ctx.lineTo(-9.6 * u, -1.7 * u);
    ctx.lineTo(-9.9 * u, -0.9 * u);
    ctx.lineTo(-2.4 * u, 0.35 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f7fb';
    ctx.beginPath();
    ctx.moveTo(-9.9 * u, -1.7 * u); ctx.lineTo(-10.5 * u, -3.6 * u);
    ctx.lineTo(-9.2 * u, -3.5 * u); ctx.lineTo(-8.9 * u, -1.5 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c22e3a';
    ctx.fillRect(-10.35 * u, -3.55 * u, 1.3 * u, 0.5 * u);
    const tailSpin = time * 55;
    ctx.strokeStyle = 'rgba(230,240,255,0.75)';
    ctx.lineWidth = Math.max(1.4, u * 0.16);
    for (let i = 0; i < 2; i++) {
      const a = tailSpin + i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(-9.7 * u - Math.cos(a) * 1.15 * u, -1.35 * u - Math.sin(a) * 1.15 * u);
      ctx.lineTo(-9.7 * u + Math.cos(a) * 1.15 * u, -1.35 * u + Math.sin(a) * 1.15 * u);
      ctx.stroke();
    }
    // Horizontal stabiliser.
    ctx.fillStyle = '#8f1f2a';
    ctx.beginPath();
    ctx.moveTo(-8.6 * u, -1.15 * u); ctx.lineTo(-6.9 * u, -0.55 * u);
    ctx.lineTo(-7.1 * u, -0.15 * u); ctx.lineTo(-8.8 * u, -0.7 * u);
    ctx.closePath(); ctx.fill();

    // Fuselage: rescue red over white, rounded cabin.
    const bodyGrad = ctx.createLinearGradient(0, -2.4 * u, 0, 1.9 * u);
    bodyGrad.addColorStop(0, '#ff5a4e');
    bodyGrad.addColorStop(0.48, '#d92b36');
    bodyGrad.addColorStop(0.52, '#f7fafd');
    bodyGrad.addColorStop(1, '#c9d6e6');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-3.4 * u, -0.9 * u);
    ctx.quadraticCurveTo(-3.6 * u, -2.3 * u, -1.2 * u, -2.45 * u);
    ctx.quadraticCurveTo(2.2 * u, -2.6 * u, 4.1 * u, -1.5 * u);
    ctx.quadraticCurveTo(5.6 * u, -0.5 * u, 5.3 * u, 0.75 * u);
    ctx.quadraticCurveTo(4.9 * u, 1.85 * u, 2.6 * u, 2.0 * u);
    ctx.lineTo(-1.8 * u, 1.95 * u);
    ctx.quadraticCurveTo(-3.5 * u, 1.5 * u, -3.4 * u, -0.9 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,55,0.45)';
    ctx.lineWidth = Math.max(1, u * 0.12);
    ctx.stroke();

    // Engine deck and exhaust.
    ctx.fillStyle = '#39445c';
    ctx.beginPath();
    ctx.moveTo(-1.9 * u, -2.4 * u); ctx.lineTo(1.5 * u, -2.55 * u);
    ctx.lineTo(1.9 * u, -3.15 * u); ctx.lineTo(-1.5 * u, -3.1 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#222b3f';
    ctx.fillRect(-2.5 * u, -2.95 * u, 0.9 * u, 0.55 * u);

    // Cockpit glass, lit from inside, with the pilot silhouette.
    const glass = ctx.createLinearGradient(2.2 * u, -2.2 * u, 5.2 * u, 0.4 * u);
    glass.addColorStop(0, '#bfe9ff');
    glass.addColorStop(0.55, '#3d7ea6');
    glass.addColorStop(1, '#173d5c');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(2.35 * u, -2.15 * u);
    ctx.quadraticCurveTo(4.15 * u, -1.9 * u, 5.05 * u, -0.75 * u);
    ctx.quadraticCurveTo(5.25 * u, 0.1 * u, 4.55 * u, 0.35 * u);
    ctx.lineTo(2.5 * u, 0.3 * u);
    ctx.quadraticCurveTo(2.1 * u, -0.9 * u, 2.35 * u, -2.15 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(10,24,44,0.85)';
    ctx.beginPath(); ctx.arc(3.55 * u, -1.05 * u, 0.52 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(3.05 * u, -0.62 * u, 1.05 * u, 0.95 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(2.7 * u, -2.0 * u); ctx.lineTo(3.6 * u, -1.95 * u);
    ctx.lineTo(2.9 * u, -0.2 * u); ctx.lineTo(2.45 * u, -0.25 * u);
    ctx.closePath(); ctx.fill();

    // Cabin windows glowing warm; survivors visible when aboard.
    for (let i = 0; i < 3; i++) {
      const wx = (-2.35 + i * 1.55) * u;
      ctx.fillStyle = i < g.aboard ? '#ffd9a0' : '#9fd4ef';
      ctx.beginPath();
      ctx.roundRect(wx, -1.85 * u, 1.18 * u, 1.35 * u, 0.32 * u);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,30,55,0.5)';
      ctx.stroke();
      if (i < g.aboard) {
        ctx.fillStyle = '#5a3a28';
        ctx.beginPath(); ctx.arc(wx + 0.59 * u, -1.28 * u, 0.3 * u, 0, Math.PI * 2); ctx.fill();
      }
    }
    // RESCUE titles and a white cross roundel.
    ctx.fillStyle = '#c22e3a';
    ctx.font = `900 ${Math.max(9, u * 1.05)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('RESCUE', 0.15 * u, 1.55 * u);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-2.85 * u, 0.95 * u, 0.62 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e02b36';
    ctx.fillRect(-3.02 * u, 0.55 * u, 0.34 * u, 0.8 * u);
    ctx.fillRect(-3.25 * u, 0.78 * u, 0.8 * u, 0.34 * u);

    // Skids on struts.
    ctx.strokeStyle = '#2c364c';
    ctx.lineWidth = Math.max(2, u * 0.3);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.9 * u, 1.9 * u); ctx.lineTo(-2.5 * u, 3.15 * u);
    ctx.moveTo(2.7 * u, 1.95 * u); ctx.lineTo(3.3 * u, 3.15 * u);
    ctx.stroke();
    ctx.strokeStyle = '#46536e';
    ctx.lineWidth = Math.max(2.4, u * 0.42);
    ctx.beginPath();
    ctx.moveTo(-3.6 * u, 3.3 * u);
    ctx.lineTo(4.3 * u, 3.3 * u);
    ctx.quadraticCurveTo(5.2 * u, 3.25 * u, 5.5 * u, 2.55 * u);
    ctx.stroke();

    // Winch arm and cable while a climber is coming up.
    if (g.winching) {
      ctx.strokeStyle = '#39445c';
      ctx.lineWidth = Math.max(2, u * 0.34);
      ctx.beginPath();
      ctx.moveTo(1.2 * u, -1.9 * u); ctx.lineTo(4.9 * u, -1.55 * u);
      ctx.stroke();
      const drop = (3.4 + g.winchDrop * 5.2) * u;
      ctx.strokeStyle = 'rgba(235,245,255,0.9)';
      ctx.lineWidth = Math.max(1.2, u * 0.13);
      ctx.beginPath();
      ctx.moveTo(4.9 * u, -1.55 * u);
      ctx.quadraticCurveTo(4.9 * u + Math.sin(time * 2.2) * 0.35 * u, -1.55 * u + drop * 0.55,
        4.9 * u + Math.sin(time * 2.2 + 0.6) * 0.5 * u, -1.55 * u + drop);
      ctx.stroke();
      const cy = -1.55 * u + drop;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = Math.max(2, u * 0.4);
      ctx.beginPath();
      ctx.moveTo(4.9 * u, cy); ctx.lineTo(4.9 * u, cy + 1.15 * u);
      ctx.moveTo(4.9 * u, cy + 0.45 * u); ctx.lineTo(4.35 * u, cy - 0.25 * u);
      ctx.moveTo(4.9 * u, cy + 0.45 * u); ctx.lineTo(5.45 * u, cy - 0.25 * u);
      ctx.stroke();
      ctx.fillStyle = '#ffe0bd';
      ctx.beginPath(); ctx.arc(4.9 * u, cy - 0.35 * u, 0.34 * u, 0, Math.PI * 2); ctx.fill();
    }

    // Main rotor: blurred disc, hub and two blade hints, spinning.
    ctx.fillStyle = 'rgba(210,228,248,0.16)';
    ctx.beginPath();
    ctx.ellipse(0.1 * u, -3.62 * u, 10.6 * u, 1.05 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(225,238,255,0.4)';
    ctx.lineWidth = Math.max(1.2, u * 0.18);
    ctx.beginPath();
    ctx.ellipse(0.1 * u, -3.62 * u, 10.6 * u, 1.05 * u, 0, 0, Math.PI * 2);
    ctx.stroke();
    const blade = Math.cos(time * 34);
    ctx.strokeStyle = 'rgba(240,248,255,0.85)';
    ctx.lineWidth = Math.max(2, u * 0.34);
    ctx.beginPath();
    ctx.moveTo(0.1 * u - blade * 10.4 * u, -3.62 * u + Math.abs(blade) * 0.28 * u);
    ctx.lineTo(0.1 * u + blade * 10.4 * u, -3.62 * u - Math.abs(blade) * 0.28 * u);
    ctx.stroke();
    ctx.fillStyle = '#222b3f';
    ctx.fillRect(-0.22 * u, -3.95 * u, 0.64 * u, 0.75 * u);
    ctx.beginPath(); ctx.arc(0.1 * u, -3.95 * u, 0.42 * u, 0, Math.PI * 2); ctx.fill();

    // Navigation lights and anti-collision strobe.
    const blink = (time % 1.1) < 0.09;
    ctx.fillStyle = '#ff4757';
    ctx.beginPath(); ctx.arc(-10.15 * u, -3.3 * u, Math.max(2, u * 0.3), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2eff8b';
    ctx.beginPath(); ctx.arc(5.35 * u, 0.35 * u, Math.max(2, u * 0.3), 0, Math.PI * 2); ctx.fill();
    if (blink) {
      const halo = ctx.createRadialGradient(0.1 * u, -4.5 * u, 1, 0.1 * u, -4.5 * u, 3.2 * u);
      halo.addColorStop(0, 'rgba(255,90,90,0.85)');
      halo.addColorStop(1, 'rgba(255,90,90,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(-3.1 * u, -7.7 * u, 6.4 * u, 6.4 * u);
    }
    ctx.restore();
  }

  function drawShadow(ctx, g) {
    const heli = g.heli;
    const gy = Math.max(W.groundHeight(heli.x, heli.z), W.WATER_Y);
    const alt = heli.y - gy;
    if (alt > 220) return;
    groundCircle(ctx, heli.x + alt * 0.18, gy + 0.5, heli.z - alt * 0.1,
      13 + alt * 0.05, `rgba(6,12,30,${clamp(0.42 - alt / 700, 0.05, 0.42)})`);
  }

  function spawnParticle(p) { if (particles.length < 420) particles.push(p); }

  function drawParticles(ctx, dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy += (p.grav || 0) * dt;
      const s = project(p.x, p.y, p.z);
      if (!s) continue;
      const r = clamp(cam.focal / Math.max(30, s.d) * p.r, 0.7, 15);
      ctx.fillStyle = p.colour.replace('A', String(clamp(p.life / p.maxLife, 0, 1) * p.alpha));
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawSnowfall(ctx, g, time) {
    // Gentle blowing snow in screen space, denser in gusts.
    const n = 90 + Math.round(Math.abs(g.wind) * 7);
    ctx.fillStyle = 'rgba(235,245,255,0.75)';
    for (let i = 0; i < n; i++) {
      const seed = hash2(i, 17);
      const x = ((seed * 1.7 + time * (0.03 + g.wind * 0.004)) % 1) * cam.w;
      const y = ((hash2(i, 91) + time * (0.05 + seed * 0.05)) % 1) * cam.h;
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + seed * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    spawnParticle,
    projectNow: (x, y, z) => project(x, y, z),
    draw(ctx, g, time, dt) {
      const w = ctx.canvas.width, h = ctx.canvas.height;
      makeCamera(g, w, h);
      drawSky(ctx, g, time);
      drawTerrain(ctx, g);
      drawPines(ctx);
      drawVillageAndPad(ctx, g, time);
      drawBeacons(ctx, g, time);
      drawShadow(ctx, g);
      drawSearchlight(ctx, g);
      drawParticles(ctx, dt);
      drawHelicopter(ctx, g, time);
      drawSnowfall(ctx, g, time);
      // Vignette to seat the eye.
      const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(2,6,20,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    },
  };
})();
