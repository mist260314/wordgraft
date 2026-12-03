// WORDGRAFT — input: mouse clicks (via renderer hit rects) and keyboard.
// Keyboard: 1-4 select a surgery, type letters to fill the target box,
// ENTER applies the typed word, E ends the turn, P pauses, M mutes.

export function createInput(canvas, onEvent) {
  const state = { keys: new Set() };

  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    onEvent({ type: 'pointer', ...toLogical(e) });
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key;
    if (k === 'Enter') onEvent({ type: 'key', key: 'Enter' });
    else if (k === 'Escape') onEvent({ type: 'key', key: 'Escape' });
    else if (k === 'Backspace') onEvent({ type: 'key', key: 'Backspace' });
    else if (/^[a-zA-Z]$/.test(k)) onEvent({ type: 'key', key: k.toLowerCase() });
    else if (k === ' ') { e.preventDefault(); onEvent({ type: 'key', key: ' ' }); }
    else onEvent({ type: 'key', key: k });
  });

  return state;
}

/** True when the point (logical coords) is inside rect {x,y,w,h}. */
export function inside(p, rect) {
  return !!rect && p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
}
