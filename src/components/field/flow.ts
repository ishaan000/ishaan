/**
 * A small fluid behind the letters. The pointer pushes it, it swirls, and it comes to rest.
 * It runs on a coarse grid, and the shader reads it as a texture: velocity x, velocity y.
 */
const LONG_SIDE = 96;
const PRESSURE_STEPS = 10;
// Grid cells per second. The shader uses the same limit to read the bytes.
const MAX_SPEED = 60;
const CALM_DOWN = 3;

export class Flow {
  readonly columns: number;
  readonly rows: number;
  readonly bytes: Uint8Array;
  private readonly unit: number;
  private vx: Float32Array;
  private vy: Float32Array;
  private nextX: Float32Array;
  private nextY: Float32Array;
  private pressure: Float32Array;
  private readonly divergence: Float32Array;

  constructor(width: number, height: number) {
    this.unit = Math.max(width, height, 1) / LONG_SIDE;
    this.columns = Math.max(Math.ceil(width / this.unit), 4);
    this.rows = Math.max(Math.ceil(height / this.unit), 4);
    const grid = () => new Float32Array(this.columns * this.rows);
    this.vx = grid();
    this.vy = grid();
    this.nextX = grid();
    this.nextY = grid();
    this.pressure = grid();
    this.divergence = grid();
    this.bytes = new Uint8Array(this.columns * this.rows * 4);
    this.write();
  }

  /** Screen size that the grid covers, in pixels. */
  get span(): [number, number] {
    return [this.columns * this.unit, this.rows * this.unit];
  }

  /** Pushes the fluid along a pointer move, in pixels. */
  push(fromX: number, fromY: number, toX: number, toY: number, seconds: number) {
    const { columns, rows, unit } = this;
    const dx = (toX - fromX) / unit;
    const dy = (toY - fromY) / unit;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.01) return;
    const speed = Math.min(distance / Math.max(seconds, 0.008), MAX_SPEED);
    const reach = 5.5;
    const x0 = fromX / unit;
    const y0 = fromY / unit;
    const left = Math.max(Math.floor(Math.min(x0, x0 + dx) - reach * 2), 1);
    const right = Math.min(Math.ceil(Math.max(x0, x0 + dx) + reach * 2), columns - 2);
    const top = Math.max(Math.floor(Math.min(y0, y0 + dy) - reach * 2), 1);
    const bottom = Math.min(Math.ceil(Math.max(y0, y0 + dy) + reach * 2), rows - 2);
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const px = x + 0.5 - x0;
        const py = y + 0.5 - y0;
        const along = Math.min(Math.max((px * dx + py * dy) / (distance * distance), 0), 1);
        const gap = Math.hypot(px - dx * along, py - dy * along) / reach;
        const hold = Math.exp(-gap * gap);
        const i = y * columns + x;
        this.vx[i] += ((dx / distance) * speed - this.vx[i]) * hold * 0.35;
        this.vy[i] += ((dy / distance) * speed - this.vy[i]) * hold * 0.35;
      }
    }
  }

  step(seconds: number) {
    this.balance();
    const { columns, rows, vx, vy, nextX, nextY } = this;
    const slow = Math.exp(-seconds * CALM_DOWN);
    // The fluid carries its own motion.
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < columns - 1; x++) {
        const i = y * columns + x;
        const sx = Math.min(Math.max(x - vx[i] * seconds, 0), columns - 1.001);
        const sy = Math.min(Math.max(y - vy[i] * seconds, 0), rows - 1.001);
        const ix = Math.floor(sx);
        const iy = Math.floor(sy);
        const fx = sx - ix;
        const fy = sy - iy;
        const a = iy * columns + ix;
        const w0 = (1 - fx) * (1 - fy);
        const w1 = fx * (1 - fy);
        const w2 = (1 - fx) * fy;
        const w3 = fx * fy;
        const b = a + columns;
        nextX[i] = (vx[a] * w0 + vx[a + 1] * w1 + vx[b] * w2 + vx[b + 1] * w3) * slow;
        nextY[i] = (vy[a] * w0 + vy[a + 1] * w1 + vy[b] * w2 + vy[b + 1] * w3) * slow;
      }
    }
    [this.vx, this.nextX] = [nextX, vx];
    [this.vy, this.nextY] = [nextY, vy];
    this.write();
  }

  /** Removes the pressure, so that a push turns into swirls. */
  private balance() {
    const { columns, rows, vx, vy, divergence, pressure: p } = this;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < columns - 1; x++) {
        const i = y * columns + x;
        divergence[i] = (vx[i + 1] - vx[i - 1] + vy[i + columns] - vy[i - columns]) / 2;
      }
    }
    for (let n = 0; n < PRESSURE_STEPS; n++) {
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < columns - 1; x++) {
          const i = y * columns + x;
          p[i] = (p[i - 1] + p[i + 1] + p[i - columns] + p[i + columns] - divergence[i]) / 4;
        }
      }
    }
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < columns - 1; x++) {
        const i = y * columns + x;
        vx[i] -= (p[i + 1] - p[i - 1]) / 2;
        vy[i] -= (p[i + columns] - p[i - columns]) / 2;
      }
    }
  }

  private write() {
    // The square root keeps small speeds exact, so that the letters come to rest without steps.
    const pack = (v: number) => {
      const part = Math.max(-1, Math.min(1, v / MAX_SPEED));
      return 128 + Math.round(Math.sign(part) * Math.sqrt(Math.abs(part)) * 127);
    };
    for (let i = 0; i < this.vx.length; i++) {
      this.bytes[i * 4] = pack(this.vx[i]);
      this.bytes[i * 4 + 1] = pack(this.vy[i]);
    }
  }
}
