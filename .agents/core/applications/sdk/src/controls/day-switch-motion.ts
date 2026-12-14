import { clamp, dayPainter } from './day-switch-art';

// Damped spring from the M14 reference. Analytic integration
// keeps the cap and its slower contents in phase across refresh rates.
class Axis {
  x: number;
  target: number;
  v = 0;
  constructor(
    x: number,
    public frequency: number,
    public damping: number,
  ) {
    this.x = this.target = x;
  }

  snap(x = this.target) {
    this.x = this.target = x;
    this.v = 0;
  }

  step(dt: number) {
    if (this.x === this.target && !this.v) return false;
    const a = this.x - this.target,
      w = this.frequency,
      b = w * this.damping;
    const q = w * Math.sqrt(1 - this.damping ** 2);
    const s = Math.sin(q * dt) / q,
      m = Math.cos(q * dt),
      k = Math.exp(-b * dt);
    this.x = this.target + k * (a * m + (this.v + b * a) * s);
    this.v = k * (this.v * m - (b * this.v + w * w * a) * s);
    if (Math.abs(this.v) < 0.008 && Math.abs(this.x - this.target) < 0.0008) this.snap();
    return this.x !== this.target || this.v !== 0;
  }
}

const travel = 118;
function stop(x: number) {
  const bound = clamp(x),
    limit = 1.8 / travel;
  return x === bound ? x : bound + limit * Math.tanh((x - bound) / limit);
}

export function dayMotion(frame: HTMLElement, light: boolean) {
  const win = frame.ownerDocument.defaultView!;
  const draw = dayPainter(frame);
  const head = new Axis(+light, 15.6, 0.804),
    tail = new Axis(+light, 11.5, 0.78);
  const impact = new Axis(0, 27, 0.6),
    hover = new Axis(0, 27, 0.86),
    load = new Axis(0, 56, 0.88);
  const ax = new Axis(0, 32, 0.81),
    ay = new Axis(0, 30, 0.84);
  const eyeX = new Axis(0, 15, 0.74),
    eyeY = new Axis(0, 15, 0.74);
  const axes = [head, tail, impact, hover, load, ax, ay, eyeX, eyeY];
  let raf = 0,
    last = 0,
    distance = 0,
    direction = 0,
    animated = false;
  function paint() {
    draw({
      p: stop(head.x),
      q: tail.x,
      impact: impact.x,
      hover: hover.x,
      press: load.x,
      velocity: head.v,
      ax: ax.x * load.x,
      ay: ay.x * load.x,
      gazeX: eyeX.x,
      gazeY: eyeY.x,
    });
  }
  function step(now: number) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    let more = false;
    for (const axis of axes) if (axis.step(dt)) more = true;
    // The landing impulse comes from contact with the end stop, not pointer-up.
    if (direction && (head.target - head.x) * direction <= clamp(distance * 0.055, 0.001, 0.025)) {
      direction = 0;
      impact.v += clamp(2.3 + Math.sqrt(distance) * 5 + Math.abs(head.v) * 1.2, 2, 13);
      more = true;
    }
    paint();
    raf = more ? win.requestAnimationFrame(step) : 0;
  }
  function wake() {
    if (!animated || raf) return;
    last = win.performance.now();
    raf = win.requestAnimationFrame(step);
  }
  function stopFrame() {
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
  }
  function settle(on: boolean) {
    stopFrame();
    direction = 0;
    for (const axis of axes) axis.snap(0);
    head.snap(+on);
    tail.snap(+on);
    paint();
  }
  function to(on: boolean) {
    if (!animated) return settle(on);
    head.target = tail.target = +on;
    const diff = +on - head.x;
    distance = Math.abs(diff);
    direction = distance > 0.0015 || Math.abs(head.v) > 0.18 ? Math.sign(diff) : 0;
    wake();
  }
  function press() {
    if (!animated || load.target) return;
    load.frequency = 56;
    load.damping = 0.88;
    load.target = 1;
    load.v = Math.max(16, load.v);
    wake();
  }
  function release(tap: boolean) {
    if (!load.target) return;
    ax.target = ay.target = 0;
    load.frequency = 37;
    load.damping = 0.66;
    load.target = 0;
    if (tap && load.x < 0.56) load.v = Math.max(load.v, 61 * (1 - load.x));
    else if (load.x > 0.5) load.v -= 4 * load.x;
    wake();
  }
  return {
    sync(enabled: boolean, on: boolean) {
      const changed = enabled !== animated;
      animated = enabled;
      if (!animated || changed) settle(on);
      else to(on);
    },
    press,
    release,
    hover(inside: boolean) {
      if (!animated) return;
      hover.target = +inside;
      if (!inside) eyeX.target = eyeY.target = 0;
      wake();
    },
    gaze(x: number, y: number) {
      if (!animated) return;
      eyeX.target = clamp(x - 0.5, -0.5, 0.5);
      eyeY.target = clamp(y - 0.5, -0.5, 0.5);
      wake();
    },
    grab(x: number, y: number) {
      direction = 0;
      head.snap(stop(head.x));
      tail.target = head.x;
      if (animated) {
        ax.target = x;
        ay.target = y;
        press();
      }
      return head.x;
    },
    pull(ratio: number, x: number, y: number) {
      // With reduced motion follow the finger without lag or overshoot.
      if (!animated) {
        head.snap(clamp(ratio));
        tail.snap(head.x);
        paint();
        return;
      }
      head.snap(stop(ratio));
      tail.target = head.x;
      ax.target = clamp(x, -1, 1);
      ay.target = clamp(y, -1, 1);
      wake();
    },
    finish(on: boolean, speed: number, cancelled: boolean) {
      release(!cancelled);
      if (speed && !cancelled && animated)
        head.v = clamp(speed / travel, -head.frequency * 0.58, head.frequency * 0.58);
      to(on);
    },
    dispose: stopFrame,
  };
}
