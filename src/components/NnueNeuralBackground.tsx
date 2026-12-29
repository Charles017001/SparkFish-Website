import React, { useEffect, useRef } from 'react';

interface NnueNeuralBackgroundProps {
  /** Change this value to trigger a forward-propagation wave across the network. */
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
 * Laboratory cool-white engineering grid with a real-time neural network canvas.
 * Supports subtle pointer interaction and forward-propagation waves on slide change.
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
      const base = Math.round(area / (subtle ? 34000 : 22000));
      const minCount = subtle ? 18 : 28;
      const maxCount = subtle ? 36 : w < 640 ? 34 : 68;
      return Math.max(minCount, Math.min(maxCount, base));
    };

    const maxDist = subtle ? 150 : 175;
    let neurons: Neuron[] = [];
    let pulses: SignalPulse[] = [];

    const seedNeurons = () => {
      const count = getNeuronCount(width, height);
      neurons = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (subtle ? 0.16 : 0.28),
        vy: (Math.random() - 0.5) * (subtle ? 0.16 : 0.28),
        radius: 1.8 + Math.random() * (subtle ? 1.4 : 2.1),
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
          speed: 0.012 + Math.random() * 0.016,
          hueType: a.hueType,
        });
      }
    };

    const drawFrame = (staticOnly = false) => {
      frameCount++;
      ctx.clearRect(0, 0, width, height);

      const waveActive = waveRef.current >= 0;
      const waveX = waveRef.current * (width + 260) - 130;
      if (waveActive && !staticOnly) {
        waveRef.current += 0.016;
        if (waveRef.current > 1.05) {
          waveRef.current = -1;
        }
      }

      const pointer = pointerRef.current;

      // Update neuron positions and activation levels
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

        // Decay activation smoothly
        n.activation = Math.max(0, n.activation - 0.018);

        // Forward-propagation wave excitation
        if (waveActive) {
          const distToWave = Math.abs(n.x - waveX);
          if (distToWave < 95) {
            const strength = 1 - distToWave / 95;
            if (strength > n.activation) n.activation = strength;
          }
        }

        // Pointer proximity excitation
        if (pointer.active && !subtle) {
          const pd = Math.hypot(n.x - pointer.x, n.y - pointer.y);
          if (pd < 150) {
            const boost = (1 - pd / 150) * 0.85;
            if (boost > n.activation) n.activation = boost;
          }
        }
      }

      // Draw forward-propagation subtle light band
      if (waveActive && !staticOnly) {
        const grad = ctx.createLinearGradient(waveX - 120, 0, waveX + 120, 0);
        grad.addColorStop(0, 'rgba(2, 132, 199, 0)');
        grad.addColorStop(0.5, 'rgba(2, 132, 199, 0.055)');
        grad.addColorStop(1, 'rgba(79, 70, 229, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(waveX - 120, 0, 240, height);
      }

      // Draw synaptic edges
      const baseEdgeAlpha = subtle ? 0.08 : 0.14;
      for (let i = 0; i < neurons.length; i++) {
        const a = neurons[i];
        for (let j = i + 1; j < neurons.length; j++) {
          const b = neurons[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > maxDist) continue;

          const falloff = 1 - dist / maxDist;
          const activeBoost = Math.max(a.activation, b.activation);
          const alpha = falloff * (baseEdgeAlpha + activeBoost * (subtle ? 0.1 : 0.24));

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineWidth = activeBoost > 0.35 ? 1.15 : 0.75;
          if (activeBoost > 0.28) {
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

      // Spawn and render traveling signal pulses
      if (!staticOnly) {
        const spawnEvery = subtle ? 28 : 11;
        const maxPulses = subtle ? 5 : 16;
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
            b.activation = Math.min(1, b.activation + 0.78);
            pulses.splice(i, 1);
            continue;
          }

          const headX = a.x + (b.x - a.x) * p.progress;
          const headY = a.y + (b.y - a.y) * p.progress;
          const tailProg = Math.max(0, p.progress - 0.22);
          const tailX = a.x + (b.x - a.x) * tailProg;
          const tailY = a.y + (b.y - a.y) * tailProg;

          const rgb = p.hueType === 1 ? '79, 70, 229' : '2, 132, 199';
          const tailGrad = ctx.createLinearGradient(tailX, tailY, headX, headY);
          tailGrad.addColorStop(0, `rgba(${rgb}, 0)`);
          tailGrad.addColorStop(1, `rgba(${rgb}, ${subtle ? 0.45 : 0.78})`);

          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(headX, headY);
          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = subtle ? 1.4 : 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(headX, headY, subtle ? 1.8 : 2.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${subtle ? 0.5 : 0.85})`;
          ctx.fill();
        }
      }

      // Draw neurons and activation halos
      for (let i = 0; i < neurons.length; i++) {
        const n = neurons[i];
        const rgb = n.hueType === 1 ? '79, 70, 229' : '2, 132, 199';

        if (n.activation > 0.08) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 3 + n.activation * 6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(n.activation * (subtle ? 0.1 : 0.18)).toFixed(3)})`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + n.activation * 0.9, 0, Math.PI * 2);
        const coreAlpha = subtle ? 0.25 + n.activation * 0.35 : 0.36 + n.activation * 0.55;
        ctx.fillStyle =
          n.activation > 0.18
            ? `rgba(${rgb}, ${Math.min(0.95, coreAlpha).toFixed(3)})`
            : `rgba(71, 85, 105, ${coreAlpha.toFixed(3)})`;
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
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#F4F7FB]"
    >
      {/* Subtle laboratory engineering grid */}
      <div className="absolute inset-0 sf-tech-grid opacity-80" />
      {/* Soft top cool radial vignette to keep focus centered */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 72% 55% at 50% 0%, rgba(2, 132, 199, 0.065), transparent 72%), radial-gradient(ellipse 55% 45% at 88% 92%, rgba(79, 70, 229, 0.055), transparent 72%)',
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
    </div>
  );
};
