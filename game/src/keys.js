// NOVA SALVAGE — keyboard and mouse input.
//
// The pad keeps two layers of state: what is held down right now, and
// which keys were freshly pressed since the last frame was consumed.
// The game reads `held` for movement and `tapped` for one-shot actions
// (pause, restart, mute), so a held key never re-triggers an action.

export class Pad {
  constructor(canvas) {
    this.held = new Set();
    this.fresh = new Set();
    this.mouseX = null; // last mouse x over the canvas, null when untouched
    this.mouseDown = false;
    this.canvas = canvas;

    window.addEventListener('keydown', (ev) => {
      if (ev.repeat) return;
      this.held.add(ev.code);
      this.fresh.add(ev.code);
      // Space and arrows scroll the page by default; the game owns them.
      if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
    });
    window.addEventListener('keyup', (ev) => {
      this.held.delete(ev.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouseDown = false;
    });

    canvas.addEventListener('mousemove', (ev) => {
      const box = canvas.getBoundingClientRect();
      // Map the pointer back into the canvas's own 1280-wide space.
      this.mouseX = ((ev.clientX - box.left) / box.width) * canvas.width;
    });
    canvas.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      this.mouseDown = true;
      this.fresh.add('MouseFire');
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
  }

  // Was this key pressed since the last endFrame()? Edge-triggered.
  tapped(code) {
    return this.fresh.has(code);
  }

  // Is this key (or any of the given codes) held down right now?
  anyHeld(codes) {
    for (const c of codes) if (this.held.has(c)) return true;
    return false;
  }

  // -1 for left, +1 for right, 0 for neither / both.
  steerAxis() {
    const left = this.anyHeld(['ArrowLeft', 'KeyA']);
    const right = this.anyHeld(['ArrowRight', 'KeyD']);
    if (left === right) return 0;
    return left ? -1 : 1;
  }

  firing() {
    return (
      this.anyHeld(['Space', 'KeyZ']) ||
      this.mouseDown ||
      this.fresh.has('MouseFire')
    );
  }

  // Call once per frame after the game has read the fresh set.
  endFrame() {
    this.fresh.clear();
  }
}
