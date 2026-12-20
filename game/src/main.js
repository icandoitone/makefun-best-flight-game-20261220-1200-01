'use strict';
/* Aurora Rescue — Alpine Night Flight.
   A rescue helicopter on the night shift: five climbers are stranded
   on the slopes of a snowy fjord valley under the aurora. Winch them
   up two at a time, ferry them to the hospital helipad, and beat the
   dawn — on one tank of fuel, in gusting mountain wind. */
window.AR = window.AR || {};

(() => {
  const W = AR.WORLD;
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function fitCanvas() {
    if (shot) { canvas.width = 1280; canvas.height = 720; return; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  const START = { x: W.HELIPAD.x, z: W.HELIPAD.z, heading: 0.7 };
  let g = null;

  function newGame() {
    W.climbers.forEach((c) => { c.state = 'waiting'; c.winch = 0; });
    return {
      state: 'title',            // title | flying | paused | won | lost
      time: 0, timeLeft: 420,    // seven minutes to dawn
      dawn: 0.04, score: 0, fuel: 100, hull: 100,
      aboard: 0, delivered: 0, wind: 0, gustSeed: Math.random() * 100,
      heli: {
        x: START.x, y: W.padY + 3.2, z: START.z,
        vx: 0, vy: 0, vz: 0, heading: START.heading,
        pitch: 0, roll: 0, collective: 0.42,
      },
      hoverTarget: null, hoverProgress: 0, winching: false, winchDrop: 1,
      message: '', messageUntil: 0, warning: '', objective: null,
      shotMode: !!shot, lostReason: '', bestHover: 0, smoothBonus: 0,
      startedAt: 0, beepAt: 0, landed: true,
    };
  }

  function say(msg, seconds) {
    g.message = msg;
    g.messageUntil = g.time + (seconds || 3.4);
  }

  function objective() {
    if (g.aboard >= 2 || (g.aboard > 0 && g.delivered + g.aboard >= 5)) {
      return { x: W.HELIPAD.x, z: W.HELIPAD.z, label: 'HOSPITAL HELIPAD', colour: '#7dffb0' };
    }
    let best = null, bestD = Infinity;
    for (const c of W.climbers) {
      if (c.state !== 'waiting') continue;
      const d = Math.hypot(c.x - g.heli.x, c.z - g.heli.z);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (best) return { x: best.x, z: best.z, label: `RESCUE ${best.name.toUpperCase()}`, colour: best.hue };
    if (g.aboard > 0) return { x: W.HELIPAD.x, z: W.HELIPAD.z, label: 'HOSPITAL HELIPAD', colour: '#7dffb0' };
    return null;
  }

  function startFlying() {
    g.state = 'flying';
    g.startedAt = g.time;
    AR.audio.unlock();
    say('Five beacons on the slopes. Bring them home before dawn!', 4.5);
  }

  function grade() {
    const ratio = g.score / 5200;
    if (g.delivered === 5 && ratio > 0.82) return 'S';
    if (g.delivered === 5 && ratio > 0.62) return 'A';
    if (g.delivered >= 4) return 'B';
    if (g.delivered >= 2) return 'C';
    return 'D';
  }

  function endGame(won, reason) {
    g.state = won ? 'won' : 'lost';
    g.lostReason = reason || '';
    if (won) {
      g.score += Math.round(g.fuel * 6 + g.timeLeft * 2 + g.hull * 4);
      AR.audio.fanfare();
    } else AR.audio.sadTrombone();
  }

  function spraySnow(intensity) {
    const heli = g.heli;
    for (let i = 0; i < intensity; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 9 + Math.random() * 17;
      AR.render.spawnParticle({
        x: heli.x + Math.cos(a) * 7, y: heli.y - 3.4, z: heli.z + Math.sin(a) * 7,
        vx: Math.cos(a) * sp, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * sp,
        r: 1.1 + Math.random() * 1.7, life: 0.65, maxLife: 0.65,
        colour: 'rgba(235,245,255,A)', alpha: 0.8,
      });
    }
  }

  function step(dt) {
    const heli = g.heli;
    const input = AR.input;
    g.time += dt;

    if (input.tapped('KeyM')) AR.audio.setMuted(!AR.audio.isMuted());
    if (g.state === 'title') {
      if (input.tapped('Enter') || input.tapped('Space')) startFlying();
      heli.heading += dt * 0.05; // slow title orbit over the pad
      return;
    }
    if (g.state === 'won' || g.state === 'lost') {
      if (input.tapped('KeyR') || input.tapped('Enter')) { g = newGame(); startFlying(); }
      return;
    }
    if (input.tapped('KeyP') || input.tapped('Escape')) {
      g.state = g.state === 'paused' ? 'flying' : 'paused';
    }
    if (input.tapped('KeyR')) { g = newGame(); startFlying(); return; }
    if (g.state === 'paused') return;

    // --- dawn clock and mountain wind ---------------------------------
    g.timeLeft -= dt;
    g.dawn = clamp(1 - g.timeLeft / 420, 0.04, 1);
    g.wind = Math.sin(g.time * 0.11 + g.gustSeed) * 6.5
      + Math.sin(g.time * 0.53 + g.gustSeed * 2) * 3.4
      + Math.sin(g.time * 1.9) * 1.1;

    // --- flight controls ----------------------------------------------
    const mouse = input.mouse();
    const pitchIn = (input.held('ArrowUp') ? 1 : 0) - (input.held('ArrowDown') ? 1 : 0)
      + (mouse.active ? -mouse.y : 0);
    const rollIn = (input.held('ArrowRight') ? 1 : 0) - (input.held('ArrowLeft') ? 1 : 0)
      + (mouse.active ? mouse.x : 0);
    const yawIn = (input.held('KeyD') ? 1 : 0) - (input.held('KeyA') ? 1 : 0);
    if (input.held('KeyW', 'ShiftLeft', 'ShiftRight')) heli.collective += dt * 0.55;
    if (input.held('KeyS', 'ControlLeft', 'ControlRight')) heli.collective -= dt * 0.55;
    heli.collective = clamp(heli.collective, 0, 1);

    heli.pitch += (clamp(pitchIn, -1, 1) * 0.42 - heli.pitch) * Math.min(1, dt * 3.2);
    heli.roll += (clamp(rollIn, -1, 1) * 0.5 - heli.roll) * Math.min(1, dt * 3.2);
    heli.heading += yawIn * dt * 0.85 + heli.roll * dt * 0.34;

    const fx = Math.sin(heli.heading), fz = -Math.cos(heli.heading);
    const rx = Math.cos(heli.heading), rz = Math.sin(heli.heading);
    const groundY = Math.max(W.groundHeight(heli.x, heli.z), W.WATER_Y);
    const agl = heli.y - groundY;

    // Ground effect: the rotor cushion firms up near the snow.
    const cushion = agl < 16 ? (16 - agl) / 16 * 2.6 : 0;
    const lift = g.fuel > 0 ? (heli.collective - 0.42) * 15.5 + cushion : -4;
    heli.vy += (lift - heli.vy * 0.55) * dt * 2.1;
    const thrust = 17;
    heli.vx += (fx * heli.pitch * thrust + rx * heli.roll * thrust * 0.85) * dt;
    heli.vz += (fz * heli.pitch * thrust + rz * heli.roll * thrust * 0.85) * dt;
    // Wind pushes the airframe; drag bleeds speed.
    heli.vx += g.wind * dt * 0.55;
    const drag = Math.exp(-dt * 0.42);
    heli.vx *= drag; heli.vz *= drag;
    heli.x += heli.vx * dt;
    heli.z += heli.vz * dt;
    heli.y += heli.vy * dt;
    heli.x = clamp(heli.x, -W.SIZE / 2 + 60, W.SIZE / 2 - 60);
    heli.z = clamp(heli.z, -W.SIZE / 2 + 60, W.SIZE / 2 - 60);
    heli.y = Math.min(heli.y, 980);

    if (g.fuel > 0) g.fuel = Math.max(0, g.fuel - dt * (0.16 + heli.collective * 0.30));
    const speed = Math.hypot(heli.vx, heli.vz);

    // --- terrain contact ----------------------------------------------
    const floorY = Math.max(W.groundHeight(heli.x, heli.z), W.WATER_Y) + 3.2;
    g.landed = false;
    if (heli.y <= floorY) {
      const impact = -heli.vy;
      heli.y = floorY;
      const onPad = Math.hypot(heli.x - W.HELIPAD.x, heli.z - W.HELIPAD.z) < W.HELIPAD.r;
      if (impact > 7.5 || (speed > 15 && !onPad)) {
        g.hull -= (impact - 6) * 9 + Math.max(0, speed - 13) * 2.2;
        AR.audio.thud();
        spraySnow(26);
        say(g.hull > 0 ? 'Hard arrival! The airframe groans…' : 'The helicopter breaks up on the slope.', 3);
        heli.vy = Math.abs(heli.vy) * 0.22;
        heli.vx *= 0.4; heli.vz *= 0.4;
        if (g.hull <= 0) { endGame(false, 'Hull destroyed in a hard landing.'); return; }
      } else {
        g.landed = true;
        if (impact > 1.2 && onPad && g.aboard > 0) deliver(impact);
        heli.vy = 0;
        heli.vx *= Math.exp(-dt * 3.4);
        heli.vz *= Math.exp(-dt * 3.4);
        if (onPad && g.fuel < 100) {
          g.fuel = Math.min(100, g.fuel + dt * 7);
          if (Math.random() < dt * 0.7) say('Refuelling on the pad…', 1.6);
        }
      }
    }
    if (agl < 13 && heli.collective > 0.3 && Math.random() < dt * 22) spraySnow(2);

    // --- rescue hover and winch ---------------------------------------
    g.hoverTarget = null;
    let nearest = null, nearestD = Infinity;
    for (const c of W.climbers) {
      if (c.state !== 'waiting') continue;
      const d = Math.hypot(c.x - heli.x, c.z - heli.z);
      if (d < nearestD) { nearestD = d; nearest = c; }
    }
    const hoverAlt = nearest ? heli.y - nearest.y : 999;
    const inHoverBox = nearest && nearestD < 52 && hoverAlt > 13 && hoverAlt < 46 && speed < 7.5;
    if (inHoverBox && g.aboard >= 2) {
      say('Cabin full — two aboard. Back to the helipad!', 2.2);
    } else if (inHoverBox) {
      g.hoverTarget = nearest;
      const steadiness = clamp(1 - speed / 7.5, 0, 1) * clamp(1 - Math.abs(hoverAlt - 27) / 24, 0.25, 1);
      g.hoverProgress = clamp(g.hoverProgress + dt * (0.24 + steadiness * 0.30), 0, 1);
      g.winching = g.hoverProgress > 0.06;
      g.winchDrop = g.hoverProgress < 0.45
        ? g.hoverProgress / 0.45
        : 1 - (g.hoverProgress - 0.45) / 0.55;
      if (Math.random() < dt * 9) spraySnow(1);
      if (g.hoverProgress >= 1) {
        nearest.state = 'aboard';
        g.aboard += 1;
        const bonus = Math.round(420 + steadiness * 380 + Math.max(0, 240 - (g.time - g.startedAt)) );
        g.score += bonus;
        g.smoothBonus += Math.round(steadiness * 100);
        AR.audio.chime();
        say(`${nearest.name} is aboard! +${bonus}  (${g.aboard}/2 in the cabin)`, 3.6);
        g.hoverProgress = 0;
        g.winching = false;
        g.hoverTarget = null;
      }
    } else {
      g.hoverProgress = Math.max(0, g.hoverProgress - dt * 0.35);
      g.winching = g.hoverProgress > 0.06 && !!nearest && nearestD < 80;
      if (nearest && nearestD < 90 && hoverAlt <= 13 && !g.landed) {
        say('Too low to winch — climb a little and hold steady.', 1.8);
      }
    }

    // Gentle hover drop-off over the pad also counts.
    const padDist = Math.hypot(heli.x - W.HELIPAD.x, heli.z - W.HELIPAD.z);
    if (g.aboard > 0 && padDist < W.HELIPAD.r && heli.y - W.padY < 17 && speed < 5 && !g.landed) {
      deliver(1);
    }

    // --- warnings and endings ------------------------------------------
    g.warning = '';
    if (g.fuel <= 0) g.warning = 'FUEL EMPTY — PUT HER DOWN GENTLY';
    else if (g.fuel < 18) g.warning = 'LOW FUEL';
    else if (agl < 18 && heli.vy < -6) g.warning = 'SINK RATE — PULL COLLECTIVE';
    else if (g.timeLeft < 45) g.warning = 'DAWN IS BREAKING';
    if (g.warning && g.time > g.beepAt) { AR.audio.beep(); g.beepAt = g.time + 1.15; }

    if (g.delivered >= 5) { endGame(true); return; }
    if (g.timeLeft <= 0) { endGame(false, 'Dawn broke with climbers still on the mountain.'); return; }
    if (g.fuel <= 0 && g.landed && padDist > W.HELIPAD.r) {
      endGame(false, 'Out of fuel, down in the snow, short of home.');
      return;
    }

    g.objective = objective();
    AR.audio.update(heli.collective, speed, g.winching, g.state === 'flying');
  }

  function deliver(impact) {
    const n = g.aboard;
    g.delivered += n;
    g.aboard = 0;
    W.climbers.forEach((c) => { if (c.state === 'aboard') c.state = 'delivered'; });
    const gentle = clamp(1 - impact / 6, 0, 1);
    const pts = Math.round(n * 520 + gentle * 260);
    g.score += pts;
    AR.audio.delivered();
    say(n > 1 ? `Both survivors safe at the hospital! +${pts}` : `Survivor safe at the hospital! +${pts}`, 3.8);
  }

  // --- staged scenes for screenshots (?shot=1..4) ----------------------
  function stageShot(n) {
    g = newGame();
    g.shotMode = true;
    const heli = g.heli;
    if (n === 1) {
      g.state = 'title';
      heli.x = -720; heli.z = W.fjordCentreZ(-720) + 40;
      heli.y = 205; heli.heading = -0.5; heli.collective = 0.55;
      g.time = 14; g.dawn = 0.06;
    } else if (n === 2) {
      g.state = 'flying';
      const c = W.climbers[0];
      heli.x = c.x + 430; heli.z = W.fjordCentreZ(c.x + 430) + 60;
      heli.y = c.y + 55;
      heli.heading = Math.atan2(c.x - heli.x, -(c.z - heli.z));
      heli.pitch = 0.3; heli.roll = 0.14; heli.collective = 0.62;
      heli.vx = Math.sin(heli.heading) * 26; heli.vz = -Math.cos(heli.heading) * 26;
      g.score = 840; g.delivered = 1; g.aboard = 1; g.fuel = 78; g.timeLeft = 318;
      W.climbers[4].state = 'delivered'; W.climbers[1].state = 'aboard';
      g.time = 96; g.dawn = 0.24; g.wind = 4;
      say('Ingrid\'s beacon ahead — ease into the hover', 99);
    } else if (n === 3) {
      g.state = 'flying';
      const c = W.climbers[2];
      heli.x = c.x - 26; heli.z = c.z + 34;
      heli.y = c.y + 29;
      heli.heading = Math.atan2(c.x - heli.x, -(c.z - heli.z)) + 0.35;
      heli.pitch = 0.05; heli.roll = -0.08; heli.collective = 0.47;
      g.hoverTarget = c; g.hoverProgress = 0.68; g.winching = true; g.winchDrop = 0.55;
      g.score = 2310; g.delivered = 2; g.aboard = 0; g.fuel = 57; g.timeLeft = 226;
      W.climbers[0].state = 'delivered'; W.climbers[4].state = 'delivered';
      g.time = 188; g.dawn = 0.42; g.wind = -6;
      say('Steady… steady… winch running', 99);
    } else {
      g.state = 'flying';
      heli.x = W.HELIPAD.x - 370; heli.z = W.HELIPAD.z - 40;
      heli.y = W.padY + 155;
      heli.heading = Math.atan2(W.HELIPAD.x - heli.x, -(W.HELIPAD.z - heli.z));
      heli.pitch = 0.22; heli.roll = 0.1; heli.collective = 0.5;
      heli.vx = Math.sin(heli.heading) * 17; heli.vz = -Math.cos(heli.heading) * 17;
      g.score = 3980; g.delivered = 3; g.aboard = 2; g.fuel = 34; g.timeLeft = 118;
      W.climbers[0].state = 'delivered'; W.climbers[2].state = 'delivered';
      W.climbers[4].state = 'delivered';
      W.climbers[1].state = 'aboard'; W.climbers[3].state = 'aboard';
      g.time = 302; g.dawn = 0.86; g.wind = 3;
      say('Two aboard — helipad in sight, bring her in gentle', 99);
    }
    g.objective = objective();
    // A whisper of rotor-wash snow so stills feel alive.
    for (let i = 0; i < 7; i++) spraySnow(1);
  }

  // --- screens ----------------------------------------------------------
  function centrePanel(w, h) {
    const x = canvas.width / 2 - w / 2, y = canvas.height / 2 - h / 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 20);
    ctx.fillStyle = 'rgba(6,16,40,0.74)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(127,216,255,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    return { x, y };
  }
  function line(str, x, y, size, colour, weight) {
    ctx.font = `${weight || 600} ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.fillText(str, x, y);
  }

  function drawTitle() {
    const w = canvas.width, cx = w / 2;
    const p = centrePanel(640, 470);
    line('AURORA RESCUE', cx, p.y + 76, 54, '#aef2ff', 900);
    line('— ALPINE NIGHT FLIGHT —', cx, p.y + 112, 19, '#ffd166', 800);
    line('Five climbers are stranded on the slopes under the aurora.', cx, p.y + 156, 18, '#e6f4ff');
    line('Winch them up two at a time and ferry them to the hospital', cx, p.y + 184, 18, '#e6f4ff');
    line('helipad before dawn — on one tank, in gusting mountain wind.', cx, p.y + 212, 18, '#e6f4ff');
    const rows = [
      ['W / S', 'collective (climb / descend)'],
      ['↑ ↓', 'pitch forward / back'],
      ['← →', 'roll left / right'],
      ['A / D', 'yaw (tail rotor)'],
      ['mouse drag', 'steer · P pause · M mute · R restart'],
    ];
    rows.forEach(([k, v], i) => {
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.textAlign = 'right'; ctx.fillStyle = '#8affd1';
      ctx.fillText(k, cx - 24, p.y + 258 + i * 30);
      ctx.textAlign = 'left'; ctx.fillStyle = '#cfe8fb';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText(v, cx + 4, p.y + 258 + i * 30);
    });
    const pulse = 0.72 + 0.28 * Math.sin(g.time * 3.4);
    line('PRESS ENTER TO FLY THE NIGHT SHIFT', cx, p.y + 442, 20,
      `rgba(255,209,102,${pulse.toFixed(2)})`, 900);
  }

  function drawEnd() {
    const cx = canvas.width / 2;
    const won = g.state === 'won';
    const p = centrePanel(600, 430);
    line(won ? 'ALL FIVE HOME SAFE' : 'THE NIGHT WINS THIS ONE', cx, p.y + 74, 38,
      won ? '#8affd1' : '#ff8fa3', 900);
    if (!won) line(g.lostReason, cx, p.y + 112, 17, '#e6f4ff');
    else line('Dawn breaks over the fjord. Coffee is on the hospital.', cx, p.y + 112, 17, '#e6f4ff');
    ctx.beginPath(); ctx.arc(cx, p.y + 196, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,209,102,0.16)'; ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
    line(grade(), cx, p.y + 220, 64, '#ffd166', 900);
    line('RESCUE GRADE', cx, p.y + 272, 13, '#8fb8d8', 800);
    const stats = [
      `climbers safe   ${g.delivered} / 5`,
      `score           ${g.score}`,
      `fuel remaining  ${Math.round(g.fuel)}%`,
      `hull            ${Math.max(0, Math.round(g.hull))}%`,
    ];
    stats.forEach((s, i) => line(s, cx, p.y + 308 + i * 28, 17, '#e6f4ff', 700));
    line('PRESS R TO FLY AGAIN', cx, p.y + 412, 18, '#ffd166', 900);
  }

  function drawPaused() {
    const cx = canvas.width / 2;
    centrePanel(420, 190);
    line('PAUSED', cx, canvas.height / 2 - 18, 40, '#aef2ff', 900);
    line('P to resume · R to restart the shift', cx, canvas.height / 2 + 26, 17, '#e6f4ff');
  }

  // --- main loop ---------------------------------------------------------
  g = newGame();
  if (shot) stageShot(clamp(parseInt(shot, 10) || 1, 1, 4));
  AR.input.bindPointer(canvas);
  AR.input.onGesture(() => AR.audio.unlock());
  canvas.addEventListener('pointerdown', () => {
    if (g.state === 'title') startFlying();
  });

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!shot) step(dt);
    else g.time += dt * 0.35; // gentle life in staged stills
    AR.render.draw(ctx, g, g.time, shot ? 0.016 : dt);
    AR.hud.draw(ctx, g);
    if (g.state === 'title') drawTitle();
    else if (g.state === 'won' || g.state === 'lost') drawEnd();
    else if (g.state === 'paused') drawPaused();
    AR.input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Harmless hooks for automated playtests.
  window.__aurora = {
    state: () => ({ state: g.state, score: g.score, delivered: g.delivered,
      aboard: g.aboard, fuel: Math.round(g.fuel), hull: Math.round(g.hull),
      x: Math.round(g.heli.x), y: Math.round(g.heli.y), z: Math.round(g.heli.z) }),
    start: () => { if (g.state === 'title') startFlying(); },
  };
})();
