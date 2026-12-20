'use strict';
/* Aurora Rescue world: a seeded snowy fjord valley at night.
   Coordinates are metres: x east, z south, y up. The frozen fjord winds
   along x; peaks rise either side; the village and hospital helipad sit
   on the south shore; five climbers wait on the slopes with beacons. */
window.AR = window.AR || {};

AR.mulberry = function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

AR.WORLD = (() => {
  const SIZE = 4200;              // valley is SIZE x SIZE metres
  const WATER_Y = 4;              // frozen fjord surface height
  const rng = AR.mulberry(20261220);

  // Seeded summit cones scattered away from the fjord channel.
  const peaks = [];
  for (let i = 0; i < 34; i++) {
    const x = (rng() - 0.5) * SIZE * 0.96;
    const side = rng() < 0.5 ? -1 : 1;
    const z = side * (520 + rng() * 1350) + 260 * Math.sin(x / 900);
    peaks.push({ x, z, h: 110 + rng() * 230, r: 420 + rng() * 560 });
  }

  const fjordCentreZ = (x) => 300 * Math.sin(x / 850) + 90 * Math.sin(x / 310);

  const HELIPAD = { x: -1250, z: 640, r: 46 };
  const VILLAGE = { x: -1080, z: 760 };

  function rawHeight(x, z) {
    const d = Math.abs(z - fjordCentreZ(x));
    // Valley walls: flat ice, shore shelf, then steepening slopes.
    let h = WATER_Y - 6 + Math.pow(Math.max(0, d - 210) / 24, 1.38);
    for (const p of peaks) {
      const dx = x - p.x, dz = z - p.z;
      const q = (dx * dx + dz * dz) / (p.r * p.r);
      if (q < 1.6) h += p.h * Math.exp(-q * 3.1);
    }
    // Gentle seeded undulation so slopes are never billiard-smooth.
    h += 14 * Math.sin(x / 173 + z / 211) + 9 * Math.sin(x / 61 - z / 97);
    // Rim of the world always rises, so the valley feels enclosed.
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (SIZE / 2);
    if (edge > 0.82) h += (edge - 0.82) * 1500;
    return h;
  }

  // Flatten a shelf for the village and the hospital helipad.
  function groundHeight(x, z) {
    let h = rawHeight(x, z);
    const shelf = (cx, cz, r, level) => {
      const d = Math.hypot(x - cx, z - cz);
      if (d < r * 2.2) {
        const t = Math.min(1, Math.max(0, (d - r) / (r * 1.2)));
        h = level * (1 - t * t) + h * t * t;
      }
    };
    shelf(VILLAGE.x, VILLAGE.z, 190, 46);
    shelf(HELIPAD.x, HELIPAD.z, 95, 52);
    return h;
  }

  const padY = groundHeight(HELIPAD.x, HELIPAD.z);

  // Five stranded climbers: name, spot, beacon colour.
  const CLIMBER_SPOTS = [
    { name: 'Ingrid', x: -420, z: -760, hue: '#ffd166' },
    { name: 'Tomas', x: 380, z: 880, hue: '#ff8fa3' },
    { name: 'Aila', x: 900, z: -800, hue: '#8affd1' },
    { name: 'Rune', x: 1520, z: 900, hue: '#9ecbff' },
    { name: 'Sigrun', x: -1580, z: -620, hue: '#e3b3ff' },
  ];
  const climbers = CLIMBER_SPOTS.map((c) => ({
    ...c, y: groundHeight(c.x, c.z), state: 'waiting', winch: 0,
  }));

  // Village houses with warm windows, deterministic.
  const houses = [];
  const houseRng = AR.mulberry(777);
  for (let i = 0; i < 42; i++) {
    const x = VILLAGE.x + (houseRng() - 0.5) * 380;
    const z = VILLAGE.z + (houseRng() - 0.5) * 260;
    if (Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < 110) continue;
    houses.push({ x, z, y: groundHeight(x, z), w: 16 + houseRng() * 14,
      h: 10 + houseRng() * 9, rot: houseRng() * Math.PI, lit: 0.55 + houseRng() * 0.45 });
  }

  // Pine forest sample points on the lower slopes.
  const pines = [];
  const pineRng = AR.mulberry(4242);
  for (let i = 0; i < 7000; i++) {
    const x = (pineRng() - 0.5) * SIZE * 0.94;
    const z = (pineRng() - 0.5) * SIZE * 0.94;
    const y = groundHeight(x, z);
    const dFjord = Math.abs(z - fjordCentreZ(x));
    if (y > 24 && y < 370 && dFjord > 290 && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > 240) {
      pines.push({ x, z, y, s: 0.75 + pineRng() * 0.9, tone: pineRng() });
    }
  }

  // Stars fixed on the sky dome.
  const stars = [];
  const starRng = AR.mulberry(99);
  for (let i = 0; i < 420; i++) {
    stars.push({ az: starRng() * Math.PI * 2, el: 0.06 + starRng() * 1.35,
      r: 0.6 + starRng() * 1.5, tw: starRng() * Math.PI * 2 });
  }

  return { SIZE, WATER_Y, HELIPAD, VILLAGE, padY, climbers, houses, pines, stars,
    fjordCentreZ, groundHeight };
})();
