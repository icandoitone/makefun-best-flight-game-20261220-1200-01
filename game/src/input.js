'use strict';
/* Aurora Rescue input: keyboard flight controls, optional mouse
   steering (hold and drag, or just move with the button down), and
   on-screen touch buttons for tablets. */
window.AR = window.AR || {};

AR.input = (() => {
  const down = new Set();
  const pressed = new Set();
  let mouseSteer = { x: 0, y: 0, active: false };
  let anyGesture = null;

  const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    down.add(e.code);
    if (anyGesture) anyGesture();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  function bindPointer(canvas) {
    let dragging = false, startX = 0, startY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; startX = e.clientX; startY = e.clientY;
      mouseSteer.active = true;
      if (anyGesture) anyGesture();
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      mouseSteer.x = Math.max(-1, Math.min(1, (e.clientX - startX) / 160));
      mouseSteer.y = Math.max(-1, Math.min(1, (e.clientY - startY) / 160));
    });
    window.addEventListener('pointerup', () => {
      dragging = false; mouseSteer = { x: 0, y: 0, active: false };
    });
    document.querySelectorAll('#touch button').forEach((btn) => {
      const code = btn.dataset.k;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); down.add(code); if (anyGesture) anyGesture(); });
      btn.addEventListener('pointerup', () => down.delete(code));
      btn.addEventListener('pointerleave', () => down.delete(code));
    });
  }

  return {
    bindPointer,
    onGesture(fn) { anyGesture = fn; },
    held: (...codes) => codes.some((c) => down.has(c)),
    // True once per physical press; the frame loop clears the set.
    tapped: (code) => pressed.has(code),
    endFrame() { pressed.clear(); },
    mouse: () => mouseSteer,
  };
})();
