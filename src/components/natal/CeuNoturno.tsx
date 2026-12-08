import { useEffect, useRef } from "react";
import { assinarTicker } from "./fisica";
import { prefereMenosMovimento } from "./useNatalAtivo";

interface Estrela {
  x: number;
  y: number;
  r: number;
  alfa: number;
  vel: number;
  fase: number;
}

interface Cadente {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
  vidaMax: number;
  comprimento: number;
}

interface Floco {
  x: number;
  y: number;
  r: number;
  prof: number;
  vy: number;
  fase: number;
  freq: number;
  amp: number;
}

const aleatorio = (min: number, max: number) => min + Math.random() * (max - min);

function criarEstrelas(w: number, h: number): Estrela[] {
  const n = Math.round(Math.min(260, Math.max(70, (w * h) / 9000)));
  return Array.from({ length: n }, () => {
    const grande = Math.random() < 0.12;
    return {
      x: Math.random() * w,
      y: Math.pow(Math.random(), 1.35) * h,
      r: grande ? aleatorio(1.1, 1.8) : aleatorio(0.4, 1.0),
      alfa: grande ? aleatorio(0.7, 1) : aleatorio(0.35, 0.85),
      vel: aleatorio(0.4, 1.6),
      fase: Math.random() * Math.PI * 2,
    };
  });
}

function criarFlocos(w: number, h: number): Floco[] {
  const n = Math.round(Math.min(220, Math.max(50, (w * h) / 7500)));
  return Array.from({ length: n }, () => novoFloco(w, h, true));
}

function novoFloco(w: number, h: number, inicial: boolean): Floco {
  const prof = Math.pow(Math.random(), 1.6);
  return {
    x: Math.random() * w,
    y: inicial ? Math.random() * h : -10 - Math.random() * 40,
    r: 0.8 + prof * 2.6,
    prof,
    vy: 22 + prof * 48 + Math.random() * 10,
    fase: Math.random() * Math.PI * 2,
    freq: aleatorio(0.35, 0.9),
    amp: 8 + prof * 16,
  };
}

function novaCadente(w: number, h: number): Cadente {
  const daDireita = Math.random() < 0.5;
  const vel = aleatorio(650, 1050);
  const ang = aleatorio(0.42, 0.7);
  return {
    x: daDireita ? aleatorio(w * 0.35, w * 1.05) : aleatorio(-w * 0.05, w * 0.65),
    y: aleatorio(-20, h * 0.35),
    vx: (daDireita ? -1 : 1) * vel * Math.cos(ang),
    vy: vel * Math.sin(ang),
    vida: 0,
    vidaMax: aleatorio(0.7, 1.3),
    comprimento: aleatorio(110, 220),
  };
}

export function CeuNoturno() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (import.meta.env.MODE === "test") return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const estatico = prefereMenosMovimento();
    let w = 0;
    let h = 0;
    let dpr = 1;
    let estrelas: Estrela[] = [];
    let flocos: Floco[] = [];
    const cadentes: Cadente[] = [];
    let proximaCadente = aleatorio(0.6, 1.8);

    const redimensionar = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      estrelas = criarEstrelas(w, h);
      flocos = criarFlocos(w, h);
      if (estatico) desenharEstatico();
    };

    const desenharEstrelas = (t: number) => {
      for (const e of estrelas) {
        const brilho = estatico ? 1 : 0.65 + 0.35 * Math.sin(t * e.vel + e.fase);
        ctx.globalAlpha = e.alfa * brilho;
        ctx.fillStyle = "#ffffff";
        if (e.r < 0.9) {
          ctx.fillRect(e.x, e.y, e.r * 1.6, e.r * 1.6);
        } else {
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fill();
          if (e.r > 1.4) {
            ctx.globalAlpha = e.alfa * brilho * 0.45;
            ctx.fillRect(e.x - e.r * 3, e.y - 0.35, e.r * 6, 0.7);
            ctx.fillRect(e.x - 0.35, e.y - e.r * 3, 0.7, e.r * 6);
          }
        }
      }
      ctx.globalAlpha = 1;
    };

    const desenharCadentes = (dt: number) => {
      for (let i = cadentes.length - 1; i >= 0; i--) {
        const c = cadentes[i];
        c.vida += dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        const p = c.vida / c.vidaMax;
        if (p >= 1 || c.y > h + 50) {
          cadentes.splice(i, 1);
          continue;
        }
        const alfa = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
        const norma = Math.hypot(c.vx, c.vy);
        const tx = c.x - (c.vx / norma) * c.comprimento;
        const ty = c.y - (c.vy / norma) * c.comprimento;
        const grad = ctx.createLinearGradient(c.x, c.y, tx, ty);
        grad.addColorStop(0, `rgba(255,255,255,${0.95 * alfa})`);
        grad.addColorStop(0.3, `rgba(190,215,255,${0.55 * alfa})`);
        grad.addColorStop(1, "rgba(150,190,255,0)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.globalAlpha = alfa;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(c.x, c.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };

    const desenharNeve = (dt: number, t: number) => {
      const vento = 14 * Math.sin(t * 0.11) + 9 * Math.sin(t * 0.043 + 1.3);
      for (const f of flocos) {
        f.y += f.vy * dt;
        f.x += (Math.cos(t * f.freq + f.fase) * f.amp + vento * (0.4 + f.prof)) * dt;
        if (f.y > h + 8) {
          Object.assign(f, novoFloco(w, h, false), { x: Math.random() * w });
        }
        if (f.x < -12) f.x = w + 10;
        else if (f.x > w + 12) f.x = -10;

        ctx.globalAlpha = 0.3 + f.prof * 0.6;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        if (f.prof > 0.75) {
          ctx.globalAlpha = 0.12;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const desenharEstatico = () => {
      ctx.clearRect(0, 0, w, h);
      desenharEstrelas(0);
    };

    redimensionar();
    window.addEventListener("resize", redimensionar);

    let cancelar: (() => void) | undefined;
    if (!estatico) {
      cancelar = assinarTicker((dt, t) => {
        ctx.clearRect(0, 0, w, h);
        desenharEstrelas(t);
        proximaCadente -= dt;
        if (proximaCadente <= 0) {
          cadentes.push(novaCadente(w, h));
          proximaCadente = aleatorio(0.9, 3.2);
          if (Math.random() < 0.25) cadentes.push(novaCadente(w, h));
        }
        desenharCadentes(dt);
        desenharNeve(dt, t);
      });
    }

    return () => {
      window.removeEventListener("resize", redimensionar);
      cancelar?.();
    };
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        background:
          "radial-gradient(ellipse 120% 70% at 50% 110%, #16336b 0%, rgba(22,51,107,0) 60%)," +
          "linear-gradient(180deg, #040918 0%, #081536 45%, #0d2250 100%)",
      }}
    >
      <canvas ref={canvasRef} className="block" />
    </div>
  );
}
