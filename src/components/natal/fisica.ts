type Callback = (dt: number, t: number) => void;

const assinantes = new Set<Callback>();
let raf = 0;
let ultimo = 0;

function quadro(agora: number) {
  const dt = Math.min(0.05, Math.max(0.001, (agora - ultimo) / 1000));
  ultimo = agora;
  const t = agora / 1000;
  assinantes.forEach((cb) => cb(dt, t));
  raf = assinantes.size ? requestAnimationFrame(quadro) : 0;
}

export function assinarTicker(cb: Callback): () => void {
  assinantes.add(cb);
  if (!raf) {
    ultimo = performance.now();
    raf = requestAnimationFrame(quadro);
  }
  return () => {
    assinantes.delete(cb);
    if (!assinantes.size && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}

export interface PenduloOpts {
  periodo: number;
  zeta?: number;
  idleAmp: number;
  idlePeriodos?: [number, number];
  fase?: number;
  limite?: number;
}

export class Pendulo {
  ang = 0;
  vel = 0;
  private readonly k: number;
  private readonly c: number;
  private readonly opts: Required<PenduloOpts>;

  constructor(opts: PenduloOpts) {
    this.opts = {
      zeta: 0.1,
      idlePeriodos: [3.7, 5.9],
      fase: 0,
      limite: 60,
      ...opts,
    };
    const w0 = (2 * Math.PI) / this.opts.periodo;
    this.k = w0 * w0;
    this.c = 2 * this.opts.zeta * w0;
  }

  passo(dt: number, t: number, forcaExterna = 0): number {
    const { idleAmp, idlePeriodos, fase, limite } = this.opts;
    const alvo =
      idleAmp *
      (Math.sin((2 * Math.PI * t) / idlePeriodos[0] + fase) +
        0.55 * Math.sin((2 * Math.PI * t) / idlePeriodos[1] + fase * 1.7));
    const acc = -this.k * (this.ang - alvo) - this.c * this.vel + forcaExterna;
    this.vel += acc * dt;
    this.ang += this.vel * dt;
    if (this.ang > limite) {
      this.ang = limite;
      this.vel = -Math.abs(this.vel) * 0.4;
    } else if (this.ang < -limite) {
      this.ang = -limite;
      this.vel = Math.abs(this.vel) * 0.4;
    }
    return this.ang;
  }

  impulso(v: number, teto = 260) {
    this.vel = Math.max(-teto, Math.min(teto, this.vel + v));
  }
}

export function criarRastreadorPonteiro(aoMover: (alvo: string, dx: number, dy: number) => void) {
  const ultimo = new Map<number, { x: number; y: number }>();
  return {
    onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
      const alvoEl = (e.target as Element).closest?.("[data-alvo]") as Element | null;
      const prev = ultimo.get(e.pointerId);
      ultimo.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!alvoEl || !prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
      aoMover(alvoEl.getAttribute("data-alvo") || "", dx, dy);
    },
    onPointerLeave(e: React.PointerEvent<SVGSVGElement>) {
      ultimo.delete(e.pointerId);
    },
  };
}
