'use strict';
/* Aurora Rescue HUD: lit flight instruments over the night valley —
   compass tape, speed and altitude tapes, artificial horizon, round
   gauges, fuel and collective bars, a minimap with beacons and the
   helipad, mission tracker, hover meter and message banners. */
window.AR = window.AR || {};

AR.hud = (() => {
  const W = AR.WORLD;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const PANEL = 'rgba(7,18,40,0.72)';
  const EDGE = 'rgba(127,216,255,0.55)';
  const INK = '#dff3ff';
  const DIM = '#8fb8d8';

  function panel(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r || 10);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  function text(ctx, str, x, y, size, colour, align, weight) {
    ctx.font = `${weight || 600} ${size}px system-ui, sans-serif`;
    ctx.textAlign = align || 'left';
    ctx.fillStyle = colour || INK;
    ctx.fillText(str, x, y);
  }

  function compassTape(ctx, g, w) {
    const headingDeg = ((g.heli.heading * 180 / Math.PI) % 360 + 360) % 360;
    const cx = w / 2, y = 16, tw = 430;
    panel(ctx, cx - tw / 2, y, tw, 40, 10);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(cx - tw / 2, y, tw, 40, 10); ctx.clip();
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = -70; d <= 70; d += 5) {
      const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
      const x = cx + (d - (headingDeg % 5)) * 3.1;
      const major = deg % 45 === 0;
      ctx.strokeStyle = major ? INK : DIM;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x, y + (major ? 18 : 24)); ctx.stroke();
      if (major) text(ctx, names[deg], x, y + 15, 13, deg === 0 ? '#ffd166' : INK, 'center', 800);
      else if (deg % 30 === 0) text(ctx, String(deg / 10).padStart(2, '0'), x, y + 15, 10, DIM, 'center');
    }
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(cx - 7, y + 40); ctx.lineTo(cx + 7, y + 40); ctx.lineTo(cx, y + 31);
    ctx.closePath(); ctx.fill();
    panel(ctx, cx - 34, y + 42, 68, 26, 7);
    text(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')}°`, cx, y + 60, 16, '#ffd166', 'center', 800);
  }

  function tape(ctx, x, y, h, value, step, label, unit, colour) {
    panel(ctx, x, y, 74, h, 10);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, 74, h, 10); ctx.clip();
    const midY = y + h / 2;
    const base = Math.round(value / step) * step;
    for (let i = -6; i <= 6; i++) {
      const v = base + i * step;
      if (v < 0) continue;
      const ty = midY - (v - value) / step * 26;
      ctx.strokeStyle = DIM;
      ctx.beginPath(); ctx.moveTo(x + 52, ty); ctx.lineTo(x + 66, ty); ctx.stroke();
      text(ctx, String(v), x + 48, ty + 4, 11, DIM, 'right');
    }
    ctx.restore();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x + 74, midY - 11); ctx.lineTo(x + 74, midY + 11); ctx.lineTo(x + 62, midY);
    ctx.closePath(); ctx.fill();
    panel(ctx, x - 2, midY - 15, 62, 30, 7);
    text(ctx, String(Math.round(value)), x + 29, midY + 6, 17, colour, 'center', 800);
    text(ctx, label, x + 37, y - 8, 11, DIM, 'center', 700);
    text(ctx, unit, x + 37, y + h + 16, 10, DIM, 'center');
  }

  function artificialHorizon(ctx, g, cx, cy, r) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-g.heli.roll);
    const pitchOff = clamp(g.heli.pitch, -0.6, 0.6) * r * 0.9;
    ctx.fillStyle = '#2b6ea8';
    ctx.fillRect(-r * 1.6, -r * 1.6 + pitchOff, r * 3.2, r * 1.6);
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(-r * 1.6, pitchOff, r * 3.2, r * 1.6);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchOff); ctx.lineTo(r * 1.6, pitchOff); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.4;
    [-20, -10, 10, 20].forEach((deg) => {
      const yy = pitchOff - deg * r / 42;
      const ww = deg % 20 === 0 ? r * 0.42 : r * 0.24;
      ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(ww, yy); ctx.stroke();
    });
    ctx.restore();
    ctx.strokeStyle = EDGE; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.72, cy); ctx.lineTo(cx - r * 0.24, cy); ctx.lineTo(cx - r * 0.24, cy + r * 0.18);
    ctx.moveTo(cx + r * 0.72, cy); ctx.lineTo(cx + r * 0.24, cy); ctx.lineTo(cx + r * 0.24, cy + r * 0.18);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
  }

  function gauge(ctx, cx, cy, r, frac, label, value, colour) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,24,52,0.9)'; ctx.fill();
    ctx.strokeStyle = EDGE; ctx.lineWidth = 1.4; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.strokeStyle = i % 5 === 0 ? INK : DIM;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
      ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
      ctx.stroke();
    }
    const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = colour; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
    ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2); ctx.fill();
    text(ctx, value, cx, cy + r * 0.52, 12, INK, 'center', 800);
    text(ctx, label, cx, cy + r + 13, 9.5, DIM, 'center', 700);
  }

  function bar(ctx, x, y, w, frac, colour, label, value) {
    text(ctx, label, x, y - 5, 10.5, DIM, 'left', 700);
    text(ctx, value, x + w, y - 5, 10.5, INK, 'right', 700);
    ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5);
    ctx.fillStyle = 'rgba(20,40,80,0.85)'; ctx.fill();
    ctx.strokeStyle = EDGE; ctx.lineWidth = 1; ctx.stroke();
    if (frac > 0.01) {
      ctx.beginPath(); ctx.roundRect(x + 1.5, y + 1.5, (w - 3) * clamp(frac, 0, 1), 8, 4);
      ctx.fillStyle = colour; ctx.fill();
    }
  }

  function minimap(ctx, g, x, y, size) {
    panel(ctx, x, y, size, size, 12);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, size, size, 12); ctx.clip();
    ctx.fillStyle = '#0b1e3e';
    ctx.fillRect(x, y, size, size);
    const scale = size / W.SIZE;
    const mx = (wx) => x + (wx + W.SIZE / 2) * scale;
    const mz = (wz) => y + (wz + W.SIZE / 2) * scale;
    // Frozen fjord ribbon.
    ctx.strokeStyle = 'rgba(120,190,235,0.75)';
    ctx.lineWidth = size * 0.085;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let wx = -W.SIZE / 2; wx <= W.SIZE / 2; wx += 160) {
      const px = mx(wx), py = mz(W.fjordCentreZ(wx));
      if (wx === -W.SIZE / 2) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Village glow and helipad.
    ctx.fillStyle = 'rgba(255,196,92,0.8)';
    ctx.beginPath(); ctx.arc(mx(W.VILLAGE.x), mz(W.VILLAGE.z), 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx(W.HELIPAD.x), mz(W.HELIPAD.z), 7, 0, Math.PI * 2); ctx.stroke();
    text(ctx, 'H', mx(W.HELIPAD.x), mz(W.HELIPAD.z) + 4, 10, '#7dffb0', 'center', 900);
    // Climber beacons, pulsing.
    for (const c of W.climbers) {
      if (c.state === 'delivered' || c.state === 'aboard') continue;
      const pulse = 3.6 + 1.6 * Math.sin(g.time * 4 + c.x);
      ctx.fillStyle = c.hue;
      ctx.beginPath(); ctx.arc(mx(c.x), mz(c.z), pulse, 0, Math.PI * 2); ctx.fill();
    }
    // The helicopter as a heading arrow.
    const hx = mx(g.heli.x), hy = mz(g.heli.z);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(g.heli.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    text(ctx, 'N', x + size - 12, y + 16, 12, '#ffd166', 'center', 900);
  }

  function missionPanel(ctx, g) {
    panel(ctx, 16, 16, 252, 118, 12);
    text(ctx, 'AURORA RESCUE', 30, 40, 15, '#9fe8ff', 'left', 900);
    const mins = Math.max(0, Math.floor(g.timeLeft / 60));
    const secs = Math.max(0, Math.floor(g.timeLeft % 60));
    text(ctx, `dawn in ${mins}:${String(secs).padStart(2, '0')}`, 254, 40, 13,
      g.timeLeft < 60 ? '#ff8fa3' : DIM, 'right', 700);
    // Five climber pips: waiting (hollow), aboard (amber), safe (green).
    W.climbers.forEach((c, i) => {
      const px = 42 + i * 34, py = 66;
      ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2);
      if (c.state === 'delivered') { ctx.fillStyle = '#2eff8b'; ctx.fill(); }
      else if (c.state === 'aboard' || c.state === 'winching') { ctx.fillStyle = '#ffd166'; ctx.fill(); }
      else { ctx.strokeStyle = c.hue; ctx.lineWidth = 2.2; ctx.stroke(); }
      text(ctx, c.name[0], px, py + 4, 11, c.state === 'waiting' ? c.hue : '#10203c', 'center', 900);
    });
    text(ctx, `${g.delivered}/5 safe · ${g.aboard} aboard`, 30, 98, 13, INK, 'left', 700);
    text(ctx, `score ${g.score}`, 254, 98, 14, '#ffd166', 'right', 900);
    const windTxt = `wind ${g.wind >= 0 ? '→' : '←'} ${Math.abs(g.wind).toFixed(0)} m/s`;
    text(ctx, windTxt, 30, 120, 12, Math.abs(g.wind) > 9 ? '#ff8fa3' : DIM, 'left', 600);
    text(ctx, `hull ${Math.max(0, Math.round(g.hull))}%`, 254, 120, 12,
      g.hull < 35 ? '#ff8fa3' : DIM, 'right', 600);
  }

  function objectiveArrow(ctx, g, w, h) {
    const target = g.objective;
    if (!target) return;
    const dx = target.x - g.heli.x, dz = target.z - g.heli.z;
    const dist = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, -dz);
    let rel = bearing - g.heli.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const cx = w / 2, cy = h * 0.30;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rel);
    ctx.fillStyle = target.colour;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(10, 8); ctx.lineTo(0, 3); ctx.lineTo(-10, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, `${target.label} · ${Math.round(dist)} m`, cx, cy + 34, 13.5, target.colour, 'center', 800);
  }

  return {
    draw(ctx, g) {
      const w = ctx.canvas.width, h = ctx.canvas.height;
      const heli = g.heli;
      const speedKmh = Math.hypot(heli.vx, heli.vz) * 3.6;
      const altM = heli.y;
      const agl = Math.max(0, heli.y - Math.max(W.groundHeight(heli.x, heli.z), W.WATER_Y));

      compassTape(ctx, g, w);
      missionPanel(ctx, g);
      objectiveArrow(ctx, g, w, h);
      tape(ctx, 26, h * 0.30, 230, speedKmh, 20, 'SPEED', 'km/h', '#8affd1');
      tape(ctx, w - 100, h * 0.30, 230, altM, 50, 'ALTITUDE', 'metres', '#9ecbff');
      text(ctx, `AGL ${Math.round(agl)} m`, w - 63, h * 0.30 + 268, 12,
        agl < 25 ? '#ffd166' : DIM, 'center', 700);

      // Bottom instrument strip: horizon + gauges + bars.
      const stripY = h - 118;
      panel(ctx, w / 2 - 330, stripY, 660, 104, 14);
      artificialHorizon(ctx, g, w / 2 - 248, stripY + 50, 42);
      gauge(ctx, w / 2 - 138, stripY + 46, 34, speedKmh / 220, 'KM/H', String(Math.round(speedKmh)), '#8affd1');
      gauge(ctx, w / 2 - 52, stripY + 46, 34, altM / 900, 'ALT M', String(Math.round(altM)), '#9ecbff');
      const vsi = clamp(heli.vy / 12, -1, 1);
      gauge(ctx, w / 2 + 34, stripY + 46, 34, 0.5 + vsi / 2, 'V/S M/S',
        (heli.vy >= 0 ? '+' : '') + heli.vy.toFixed(1), '#ffd166');
      bar(ctx, w / 2 + 92, stripY + 30, 210, g.fuel / 100,
        g.fuel < 22 ? '#ff5a4e' : '#ffb84e', 'FUEL', `${Math.round(g.fuel)}%`);
      bar(ctx, w / 2 + 92, stripY + 66, 210, heli.collective, '#7fd8ff',
        'COLLECTIVE', `${Math.round(heli.collective * 100)}%`);

      minimap(ctx, g, w - 196, h - 196, 180);

      // Hover / winch meter in the middle of the action.
      if (g.hoverTarget) {
        const bw = 320, bx = w / 2 - bw / 2, by = h * 0.545;
        panel(ctx, bx - 14, by - 34, bw + 28, 66, 12);
        text(ctx, g.winching ? `WINCHING ${g.hoverTarget.name.toUpperCase()} UP…`
          : `HOLD A STEADY HOVER OVER ${g.hoverTarget.name.toUpperCase()}`,
          w / 2, by - 12, 14, '#ffd166', 'center', 900);
        bar(ctx, bx, by + 2, bw, g.hoverProgress, '#2eff8b', '', `${Math.round(g.hoverProgress * 100)}%`);
      }

      // Centre message banner.
      if (g.message && g.time < g.messageUntil) {
        ctx.font = '800 21px system-ui, sans-serif';
        const tw = ctx.measureText(g.message).width + 44;
        panel(ctx, w / 2 - tw / 2, h * 0.17, tw, 42, 12);
        text(ctx, g.message, w / 2, h * 0.17 + 28, 21, '#ffffff', 'center', 800);
      }
      if (g.warning) {
        const flash = Math.sin(g.time * 9) > -0.3;
        if (flash) text(ctx, g.warning, w / 2, h * 0.24, 19, '#ff5a4e', 'center', 900);
      }
      text(ctx, 'W/S collective · ↑↓ pitch · ←→ roll · A/D yaw · P pause · M mute',
        18, h - 14, 12, 'rgba(180,215,245,0.75)', 'left', 600);
    },
  };
})();
