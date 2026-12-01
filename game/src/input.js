// Keyboard and mouse, read once a frame. The skiff follows the arrow keys (or
// A/D) and the mouse: moving the mouse steers it, clicking (or Space) fires.
// P pauses, M mutes, R restarts from the game-over screen, Enter launches
// from the title screen.
export function makeInput(canvas) {
  const held = new Set();
  const fresh = new Set();
  let pointerX = null;
  let pointerDown = false;
  let clickedOnce = false;

  const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'a', 'd', 'A', 'D']);

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.key)) event.preventDefault();
    if (!event.repeat) fresh.add(event.key);
    held.add(event.key);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.key);
  });
  window.addEventListener('blur', () => {
    held.clear();
    pointerDown = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / rect.width) * canvas.width;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      pointerDown = true;
      clickedOnce = true;
    }
  });
  window.addEventListener('mouseup', () => {
    pointerDown = false;
  });

  return {
    /** -1, 0 or 1 from the keys held this frame (mouse steering overrides it). */
    moveDirection() {
      if (pointerX !== null) return 0;
      const left = held.has('ArrowLeft') || held.has('a') || held.has('A');
      const right = held.has('ArrowRight') || held.has('d') || held.has('D');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The mouse's x in canvas pixels, or null while the mouse never moved. */
    mouseX() {
      return pointerX;
    },
    firing() {
      return held.has(' ') || held.has('z') || held.has('Z') || pointerDown;
    },
    /** True once when `key` was pressed since the last frame; consumed by the call. */
    wasPressed(key) {
      if (!fresh.has(key)) return false;
      fresh.delete(key);
      return true;
    },
    /** True once when the canvas was clicked since the last frame; consumed. */
    wasClicked() {
      const hit = clickedOnce;
      clickedOnce = false;
      return hit;
    },
    endFrame() {
      fresh.clear();
      clickedOnce = false;
    },
  };
}
