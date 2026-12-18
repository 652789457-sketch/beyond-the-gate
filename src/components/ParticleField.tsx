// 粒子场：原生 Canvas 2D。桌面 90 / 平板 60 / 移动 0；连线 120px；DPR≤1.5；
// visibilitychange 暂停；reduced-motion 静态一帧；连续 3 帧 <45fps 自动关闭。
import { useEffect, useRef, useState } from "react";

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.trim().replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function ParticleField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // 移动端不挂画布：0 粒子时全屏 canvas 仍占一个合成层，白白推迟首屏绘制。
  const [mounted] = useState(() => window.innerWidth >= 768);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const styles = getComputedStyle(document.documentElement);
    const c1 = hexToRgb(styles.getPropertyValue("--brand-bright") || "#38BDF8");
    const c2 = hexToRgb(styles.getPropertyValue("--brand-2") || "#4F46E5");

    let width = 0;
    let height = 0;
    let raf = 0;
    let running = true;
    let disabled = false;
    let slowFrames = 0;
    let lastTime = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    interface P {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      c: [number, number, number];
    }
    let particles: P[] = [];

    function count(): number {
      if (window.innerWidth >= 1024) return 90;
      if (window.innerWidth >= 768) return 60;
      return 0;
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = Math.floor(width * dpr);
      canvas!.height = Math.floor(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = count();
      particles = Array.from({ length: n }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: 1 + Math.random() * 1.6,
        c: Math.random() > 0.5 ? c1 : c2,
      }));
    }

    function draw() {
      ctx!.clearRect(0, 0, width, height);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 120) {
            const alpha = (1 - dist / 120) * 0.14;
            ctx!.strokeStyle = `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${alpha})`;
            ctx!.lineWidth = 0.6;
            ctx!.beginPath();
            ctx!.moveTo(p.x, p.y);
            ctx!.lineTo(q.x, q.y);
            ctx!.stroke();
          }
        }
      }
      for (const p of particles) {
        ctx!.fillStyle = `rgba(${p.c[0]},${p.c[1]},${p.c[2]},0.42)`;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    function step(now: number) {
      if (!running || disabled) return;
      const delta = now - lastTime;
      lastTime = now;
      if (delta > 0 && delta < 1000) {
        const fps = 1000 / delta;
        slowFrames = fps < 45 ? slowFrames + 1 : 0;
        if (slowFrames >= 3) {
          disabled = true;
          ctx!.clearRect(0, 0, width, height);
          return;
        }
      }
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;
      }
      draw();
      raf = requestAnimationFrame(step);
    }

    resize();
    if (reduced || particles.length === 0) {
      draw(); // 静态一帧（移动端 0 粒子时即空画布）
    } else {
      raf = requestAnimationFrame(step);
    }

    const onResize = () => {
      resize();
      if (reduced || disabled) draw();
    };
    const onVis = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!reduced && !disabled && particles.length > 0) {
        running = true;
        lastTime = performance.now();
        raf = requestAnimationFrame(step);
      }
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  if (!mounted) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 opacity-70"
    />
  );
}