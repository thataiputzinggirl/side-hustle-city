// Keyboard and on-screen touch controls merged into one input state.
export class Controls {
  constructor() {
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false };
    this.handlers = {};
    this.enabled = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && this.enabled) e.preventDefault();
      if (!e.repeat && this.handlers[e.code]) this.handlers[e.code]();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.releaseTouch(); });
  }

  on(code, fn) { this.handlers[code] = fn; }

  bindTouch(root) {
    const active = new Map();
    root.querySelectorAll('[data-k]').forEach((btn) => {
      const k = btn.dataset.k;
      const down = (e) => { e.preventDefault(); active.set(e.pointerId, k); this.touch[k] = true; btn.classList.add('down'); };
      const up = (e) => {
        if (active.get(e.pointerId) !== k) return;
        active.delete(e.pointerId);
        if (![...active.values()].includes(k)) { this.touch[k] = false; btn.classList.remove('down'); }
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  releaseTouch() { for (const k in this.touch) this.touch[k] = false; document.querySelectorAll('#touch .down').forEach((b) => b.classList.remove('down')); }

  get state() {
    const k = this.keys, t = this.touch;
    const left = k.has('KeyA') || k.has('ArrowLeft') || t.left;
    const right = k.has('KeyD') || k.has('ArrowRight') || t.right;
    return {
      gas: k.has('KeyW') || k.has('ArrowUp') || t.gas,
      back: k.has('KeyS') || k.has('ArrowDown') || t.brake,
      brake: k.has('Space'),
      steer: (left ? 1 : 0) - (right ? 1 : 0),
    };
  }
}
