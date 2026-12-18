import { useEffect, useRef } from "react";

// 扫描进度：Canvas 扫描线，1.2s 循环，最多 3 次；出结果即随卸载销毁。
export function ScanProgress({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const styles = getComputedStyle(document.documentElement);
    const brand = styles.getPropertyValue("--brand-1").trim() || "#38BDF8";

    let raf = 0;
    const start = performance.now();
    const LOOP = 1200;
    const MAX_LOOPS = 3;

    function frame(now: number) {
      const elapsed = now - start;
      const loops = Math.floor(elapsed / LOOP);
      ctx!.clearRect(0, 0, rect.width, rect.height);
      if (loops >= MAX_LOOPS) return; // 3 次后停线，等待结果
      const t = reduced ? 0.5 : (elapsed % LOOP) / LOOP;
      const y = t * rect.height;
      const grad = ctx!.createLinearGradient(0, y - 24, 0, y + 24);
      grad.addColorStop(0, "transparent");
      grad.addColorStop(0.5, brand);
      grad.addColorStop(1, "transparent");
      ctx!.globalAlpha = 0.35;
      ctx!.fillStyle = grad;
      ctx!.fillRect(0, y - 24, rect.width, 48);
      ctx!.globalAlpha = 0.9;
      ctx!.fillStyle = brand;
      ctx!.fillRect(0, y - 1, rect.width, 2);
      ctx!.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full rounded-xl"
    />
  );
}