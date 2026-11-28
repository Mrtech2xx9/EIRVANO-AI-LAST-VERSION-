import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  alphaDir: number;
  shape: 'dot' | 'square' | 'star';
  rotation: number;
  rotSpeed: number;
}

const COLORS = ['#E7C84B', '#45C8FF', '#4F8CFF', '#A855F7'];

export function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useApp();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const isMobile = width < 768;
    const count = prefersReduced ? 14 : isMobile ? 28 : 54;
    const shapes: Particle['shape'][] = ['dot', 'dot', 'dot', 'square', 'star'];

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const color = COLORS[idx % COLORS.length];
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -0.08 - Math.random() * 0.25,
        size: 1.5 + Math.random() * 3.0,
        color,
        alpha: 0.22 + Math.random() * 0.55,
        alphaDir: (Math.random() > 0.5 ? 1 : -1) * (0.002 + Math.random() * 0.004),
        shape: shapes[idx % shapes.length],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.012,
      };
    });

    const drawParticles = () => {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          p.rotation += p.rotSpeed;
          p.alpha += p.alphaDir;
          if (p.alpha > 0.78 || p.alpha < 0.16) {
            p.alphaDir *= -1;
          }
          if (p.y < -12) p.y = height + 12;
          if (p.y > height + 12) p.y = -12;
          if (p.x < -12) p.x = width + 12;
          if (p.x > width + 12) p.x = -12;
        }

        const effectiveAlpha = theme === 'dark' ? p.alpha : p.alpha * 0.45;
        ctx.save();
        ctx.globalAlpha = effectiveAlpha;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;
        ctx.shadowBlur = theme === 'dark' ? 10 : 4;
        ctx.shadowColor = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.shape === 'dot') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'square') {
          const s = p.size * 1.45;
          ctx.fillRect(-s / 2, -s / 2, s, s);
        } else {
          // Delicate 4-point sparkle
          const r = p.size * 1.5;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(0, r);
          ctx.moveTo(-r, 0);
          ctx.lineTo(r, 0);
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }

        ctx.restore();
      }
    };

    drawParticles();
    if (!prefersReduced) {
      const tick = () => {
        drawParticles();
        animId = window.requestAnimationFrame(tick);
      };
      animId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [theme]);

  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
      {/* Ambient nebula gradient orbs */}
      <div className="futuristic-aura-top" />
      <div className="futuristic-aura-bottom" />
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
