/**
 * 키 입력 처리. 브라우저 키 반복을 쓰지 않고 DAS·ARR·DCD·SDF를 직접 계산해서
 * 기기와 상관없이 항상 같은 속도로 움직인다 (가속 없음).
 *   DAS: 좌우 키를 누른 뒤 자동 이동이 시작될 때까지 걸리는 시간
 *   ARR: 자동 이동 중 한 칸 움직이는 간격 (0이면 바로 끝까지)
 *   DCD: 자동 이동 중 회전·홀드·드롭을 하면 자동 이동을 잠깐 멈추는 시간
 *   SDF: 소프트드롭 속도 (초당 칸 수, Infinity면 바로 바닥까지)
 * 시간은 모두 프레임(1/60초) 단위로 저장한다.
 */
export type Action = 'left' | 'right' | 'sl' | 'sr' | 'soft' | 'bottom' | 'cw' | 'ccw' | '180' | 'hold' | 'drop';

export interface Handling {
  arr: number;
  das: number;
  dcd: number;
  /** 소프트드롭 배수, Infinity = 즉시 */
  sdf: number;
}

export const FRAME = 1000 / 60;
export const DEFAULT_HANDLING: Handling = { arr: 2, das: 10, dcd: 2, sdf: Infinity };

const KEY = 'pc-library:handling';
export function loadHandling(): Handling {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      return {
        arr: num(raw.arr, DEFAULT_HANDLING.arr),
        das: num(raw.das, DEFAULT_HANDLING.das),
        dcd: num(raw.dcd, DEFAULT_HANDLING.dcd),
        sdf: raw.sdf === null || raw.sdf === 'inf' ? Infinity : num(raw.sdf, 40),
      };
    }
  } catch {}
  return { ...DEFAULT_HANDLING };
}
function num(v: unknown, d: number) {
  return typeof v === 'number' && isFinite(v) && v >= 0 ? v : d;
}
function saveHandling(h: Handling) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...h, sdf: h.sdf === Infinity ? 'inf' : h.sdf }));
  } catch {}
}

/** 연습·테스트가 함께 쓰는 현재 감도 */
let handling: Handling = loadHandling();
export const getHandling = () => handling;
export function setHandling(h: Handling) {
  handling = h;
  saveHandling(h);
}

/** 한 번 누르면 한 번만 실행되는 키 */
const ONE_SHOT: Record<string, Action> = {
  ArrowUp: 'cw',
  KeyX: 'cw',
  KeyZ: 'ccw',
  ControlLeft: 'ccw',
  ControlRight: 'ccw',
  KeyA: '180',
  KeyC: 'hold',
  ShiftLeft: 'hold',
  ShiftRight: 'hold',
  Space: 'drop',
};

export class InputController {
  private held = { left: false, right: false, down: false };
  /** 지금 자동 이동하는 방향 (나중에 누른 쪽이 우선) */
  private dir: -1 | 0 | 1 = 0;
  private charged = false;
  private nextShift = 0;
  private nextSoft = 0;
  private raf = 0;

  constructor(
    private isActive: () => boolean,
    private run: (a: Action) => void,
  ) {
    window.addEventListener('blur', () => this.releaseAll());
  }

  private get handling() {
    return getHandling();
  }

  releaseAll() {
    this.held = { left: false, right: false, down: false };
    this.dir = 0;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** keydown. 처리했으면 true */
  keydown(e: KeyboardEvent): boolean {
    if (!this.isActive()) return false;
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      e.preventDefault();
      if (e.repeat) return true;
      const d = code === 'ArrowLeft' ? -1 : 1;
      this.held[d < 0 ? 'left' : 'right'] = true;
      this.startDir(d);
      return true;
    }
    if (code === 'ArrowDown') {
      e.preventDefault();
      if (e.repeat) return true;
      this.held.down = true;
      this.softStep(performance.now(), true);
      this.loop();
      return true;
    }
    const a = ONE_SHOT[code];
    if (a) {
      e.preventDefault();
      if (e.repeat) return true;
      this.run(a);
      this.afterAction(a);
      return true;
    }
    return false;
  }

  keyup(e: KeyboardEvent) {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      const d = code === 'ArrowLeft' ? -1 : 1;
      this.held[d < 0 ? 'left' : 'right'] = false;
      if (this.dir === d) {
        const other = d < 0 ? this.held.right : this.held.left;
        if (other) this.startDir(-d as -1 | 1);
        else this.dir = 0;
      }
    } else if (code === 'ArrowDown') this.held.down = false;
  }

  /** 화면 버튼 등 바깥에서 실행한 동작도 DCD에 반영 */
  afterAction(a: Action) {
    if (a !== 'cw' && a !== 'ccw' && a !== '180' && a !== 'hold' && a !== 'drop') return;
    const now = performance.now();
    if (this.dir !== 0 && this.charged) this.nextShift = Math.max(this.nextShift, now + this.handling.dcd * FRAME);
    // 소프트드롭 ∞를 누른 채면 새 피스도 바로 바닥으로
    if (this.held.down && (a === 'drop' || a === 'hold')) this.softStep(now, true);
  }

  private startDir(d: -1 | 1) {
    this.dir = d;
    this.charged = false;
    this.run(d < 0 ? 'left' : 'right');
    this.nextShift = performance.now() + this.handling.das * FRAME;
    this.loop();
  }

  private softStep(now: number, first = false) {
    const sdf = this.handling.sdf;
    if (sdf === Infinity) {
      this.run('bottom');
      return;
    }
    if (first || now >= this.nextSoft) {
      this.run('soft');
      this.nextSoft = now + 1000 / Math.max(1, sdf);
    }
  }

  private loop() {
    if (this.raf) return;
    const tick = (now: number) => {
      this.raf = 0;
      if (!this.isActive()) {
        this.releaseAll();
        return;
      }
      if (this.dir !== 0 && now >= this.nextShift) {
        this.charged = true;
        const arr = this.handling.arr;
        if (arr === 0) {
          this.run(this.dir < 0 ? 'sl' : 'sr');
          this.nextShift = now; // 다음 피스도 바로 끝까지
        } else {
          let steps = 0;
          while (now >= this.nextShift && steps < 10) {
            this.run(this.dir < 0 ? 'left' : 'right');
            this.nextShift += arr * FRAME;
            steps++;
          }
          if (steps >= 10) this.nextShift = now + arr * FRAME;
        }
      }
      if (this.held.down) this.softStep(now);
      if (this.dir !== 0 || this.held.down) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
}
