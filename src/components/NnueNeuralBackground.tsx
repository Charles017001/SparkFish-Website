import React, { useEffect, useState } from 'react';

interface AuroraOrb {
  id: string;
  color: string;
  sizeClass: string;
  posClass: string;
  speed: number;
  animClass: string;
  opacity: number;
}

const AURORA_ORBS: AuroraOrb[] = [
  {
    id: 'coral',
    color: '#F43F5E',
    sizeClass: 'w-[340px] h-[340px] sm:w-[460px] sm:h-[460px]',
    posClass: '-top-24 -left-20',
    speed: 0.08,
    animClass: 'spark-aurora-a',
    opacity: 0.17,
  },
  {
    id: 'amber',
    color: '#F59E0B',
    sizeClass: 'w-[300px] h-[300px] sm:w-[420px] sm:h-[420px]',
    posClass: 'top-[12%] right-[-8%]',
    speed: -0.06,
    animClass: 'spark-aurora-b',
    opacity: 0.15,
  },
  {
    id: 'emerald',
    color: '#10B981',
    sizeClass: 'w-[320px] h-[320px] sm:w-[440px] sm:h-[440px]',
    posClass: 'top-[42%] -left-24',
    speed: 0.1,
    animClass: 'spark-aurora-b',
    opacity: 0.14,
  },
  {
    id: 'blue',
    color: '#3B82F6',
    sizeClass: 'w-[340px] h-[340px] sm:w-[480px] sm:h-[480px]',
    posClass: 'top-[58%] right-[-10%]',
    speed: -0.09,
    animClass: 'spark-aurora-a',
    opacity: 0.16,
  },
  {
    id: 'violet',
    color: '#8B5CF6',
    sizeClass: 'w-[320px] h-[320px] sm:w-[440px] sm:h-[440px]',
    posClass: 'bottom-[-10%] left-[18%]',
    speed: 0.07,
    animClass: 'spark-aurora-a',
    opacity: 0.15,
  },
  {
    id: 'cyan',
    color: '#06B6D4',
    sizeClass: 'w-[280px] h-[280px] sm:w-[380px] sm:h-[380px]',
    posClass: 'top-[28%] left-[42%]',
    speed: -0.05,
    animClass: 'spark-aurora-b',
    opacity: 0.12,
  },
];

/**
 * Drifting, breathing multi-color aurora glow layer with subtle scroll parallax.
 */
export const NnueNeuralBackground: React.FC = () => {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        setScrollY(window.scrollY || 0);
        rafId = 0;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#FAF9F6]"
    >
      {AURORA_ORBS.map((orb) => {
        const offset = Math.max(-120, Math.min(120, scrollY * orb.speed));
        return (
          <div
            key={orb.id}
            className={`absolute ${orb.posClass} ${orb.sizeClass}`}
            style={{
              transform: `translate3d(0, ${offset}px, 0)`,
              transition: 'transform 0.12s ease-out',
            }}
          >
            <div
              className={`w-full h-full rounded-full blur-[90px] sm:blur-[110px] ${orb.animClass}`}
              style={{
                background: `radial-gradient(circle, ${orb.color} 0%, transparent 72%)`,
                opacity: orb.opacity,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
