import React, { useEffect, useRef } from 'react';

interface NnueNeuralBackgroundProps {
  /** Change this value to trigger a gentle forward-propagation wave across the desk. */
  pulseKey?: string | number;
  /** Lower density and gentler motion for board-focused sub-views. */
  subtle?: boolean;
}

interface Neuron {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  activation: number;
  hueType: 0 | 1;
}

interface SignalPulse {
  from: number;
  to: number;
  progress: number;
  speed: number;
  hueType: 0 | 1;
}

/**
 * Light pastel studio dot-grid desk with very faint neural-network lines and pulses.
 */
export const NnueNeuralBackground: React.FC<NnueNeuralBackgroundProps> = ({
  pulseKey,
  subtle = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveRef = useRef<number>(-1);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });

  useEffect(() => {
    if (pulseKey !== undefined) {
      waveRef.current = 0;
    }
  }, [pulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const getNeuronCount = (w: number, h: number) => {
      const area = w * h;
      const base = Math.round(area / (subtle ? 38000 : 28000));
      const minCount = subtle ? 16 : 24;
      const maxCount = subtle ? 30 : w < 640 ? 28 : 54;
      return Math.max(minCount, Math.min(maxCount, base));
    };

    const maxDist = subtle ? 150 : 170;
    let neurons: Neuron[] = [];
    let pulses: SignalPulse[] = [];

    const seedNeurons = () => {
      const count = getNeuronCount(width, height);
      neurons = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (subtle ? 0.14 : 0.22),
        vy: (Math.random() - 0.5) * (subtle ? 0.14 : 0.22),
        radius: 1.5 + Math.random() * 1.4,
        activation: 0,
        hueType: idx % 3 === 0 ? 1 : 0,
      }));
      pulses = [];
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedNeurons();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (subtle) return;
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      pointerRef.current.active = true;
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let rafId = 0;
    let frameCount = 0;

    const spawnRandomPulse = () => {
      if (neurons.length < 2) return;
      const from = Math.floor(Math.random() * neurons.length);
      const a = neurons[from];
      let bestTo = -1;
      let bestDist = maxDist;
      for (let i = 0; i < neurons.length; i++) {
        if (i === from) continue;
        const b = neurons[i];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < bestDist && (Math.random() < 0.35 || bestTo === -1)) {
          bestDist = d;
          bestTo = i;
        }
      }
      if (bestTo !== -1) {
        pulses.push({
          from,
          to: bestTo,
          progress: 0,
          speed: 0.01 + Math.random() * 0.012,
          hueType: a.hueType,
        });
      }
    };

    const drawFrame = (staticOnly = false) => {
      frameCount++;
      ctx.clearRect(0, 0, width, height);

      const waveActive = waveRef.current >= 0;
      const waveX = waveRef.current * (width + 240) - 120;
      if (waveActive && !staticOnly) {
        waveRef.current += 0.015;
        if (waveRef.current > 1.05) {
          waveRef.current = -1;
        }
      }

      const pointer = pointerRef.current;

      for (let i = 0; i < neurons.length; i++) {
        const n = neurons[i];
        if (!staticOnly) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -20) n.x = width + 20;
          if (n.x > width + 20) n.x = -20;
          if (n.y < -20) n.y = height + 20;
          if (n.y > height + 20) n.y = -20;
        }

        n.activation = Math.max(0, n.activation - 0.016);

        if (waveActive) {
          const distToWave = Math.abs(n.x - waveX);
          if (distToWave < 95) {
            const strength = (1 - distToWave / 95) * 0.7;
            if (strength > n.activation) n.activation = strength;
          }
        }

        if (pointer.active && !subtle) {
          const pd = Math.hypot(n.x - pointer.x, n.y - pointer.y);
          if (pd < 140) {
            const boost = (1 - pd / 140) * 0.55;
            if (boost > n.activation) n.activation = boost;
          }
        }
      }

      // Very faint synaptic lines
      const baseEdgeAlpha = subtle ? 0.055 : 0.085;
      for (let i = 0; i < neurons.length; i++) {
        const a = neurons[i];
        for (let j = i + 1; j < neurons.length; j++) {
          const b = neurons[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist > maxDist) continue;

          const falloff = 1 - dist / maxDist;
          const activeBoost = Math.max(a.activation, b.activation);
          const alpha = falloff * (baseEdgeAlpha + activeBoost * (subtle ? 0.06 : 0.14));

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineWidth = 0.75;
          if (activeBoost > 0.25) {
            ctx.strokeStyle =
              a.hueType === 1 || b.hueType === 1
                ? `rgba(79, 70, 229, ${alpha.toFixed(3)})`
                : `rgba(2, 132, 199, ${alpha.toFixed(3)})`;
          } else {
            ctx.strokeStyle = `rgba(100, 116, 139, ${alpha.toFixed(3)})`;
          }
          ctx.stroke();
        }
      }

      // Subtle traveling signal pulses
      if (!staticOnly) {
        const spawnEvery = subtle ? 34 : 16;
        const maxPulses = subtle ? 4 : 10;
        if (frameCount % spawnEvery === 0 && pulses.length < maxPulses) {
          spawnRandomPulse();
        }

        for (let i = pulses.length - 1; i >= 0; i--) {
          const p = pulses[i];
          const a = neurons[p.from];
          const b = neurons[p.to];
          if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) > maxDist * 1.15) {
            pulses.splice(i, 1);
            continue;
          }

          p.progress += p.speed;
          if (p.progress >= 1) {
            b.activation = Math.min(1, b.activation + 0.55);
            pulses.splice(i, 1);
            continue;
          }

          const headX = a.x + (b.x - a.x) * p.progress;
          const headY = a.y + (b.y - a.y) * p.progress;
          const tailProg = Math.max(0, p.progress - 0.2);
          const tailX = a.x + (b.x - a.x) * tailProg;
          const tailY = a.y + (b.y - a.y) * tailProg;

          const rgb = p.hueType === 1 ? '79, 70, 229' : '2, 132, 199';
          const tailGrad = ctx.createLinearGradient(tailX, tailY, headX, headY);
          tailGrad.addColorStop(0, `rgba(${rgb}, 0)`);
          tailGrad.addColorStop(1, `rgba(${rgb}, ${subtle ? 0.25 : 0.42})`);

          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(headX, headY);
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(headX, headY, 1.8, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${subtle ? 0.32 : 0.48})`;
          ctx.fill();
        }
      }

      // Faint neuron dots
      for (let i = 0; i < neurons.length; i++) {
        const n = neurons[i];
        const rgb = n.hueType === 1 ? '79, 70, 229' : '2, 132, 199';

        if (n.activation > 0.1) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 2 + n.activation * 4.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(n.activation * 0.11).toFixed(3)})`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        const coreAlpha = subtle ? 0.16 + n.activation * 0.2 : 0.22 + n.activation * 0.32;
        ctx.fillStyle =
          n.activation > 0.2
            ? `rgba(${rgb}, ${coreAlpha.toFixed(3)})`
            : `rgba(100, 116, 139, ${coreAlpha.toFixed(3)})`;
        ctx.fill();
      }
    };

    if (prefersReducedMotion) {
      drawFrame(true);
    } else {
      const loop = () => {
        drawFrame(false);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [subtle]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      style={{
        backgroundColor: '#EEF2F7',
        backgroundImage: [
          'radial-gradient(circle at 14% 18%, rgba(255, 182, 182, 0.22), transparent 44%)',
          'radial-gradient(circle at 86% 20%, rgba(186, 230, 253, 0.32), transparent 46%)',
          'radial-gradient(circle at 78% 84%, rgba(253, 230, 138, 0.24), transparent 48%)',
          'radial-gradient(circle at 22% 82%, rgba(199, 210, 254, 0.26), transparent 46%)',
          'radial-gradient(rgba(100, 116, 139, 0.16) 1px, transparent 1px)',
        ].join(', '),
        backgroundSize: '100% 100%, 100% 100%, 100% 100%, 100% 100%, 28px 28px',
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
    </div>
  );
};
