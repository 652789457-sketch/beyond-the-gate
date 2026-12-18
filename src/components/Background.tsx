// 背景层：浅蓝天光渐变 + 漂移极光（天蓝/靛蓝）+ 双径向光斑（鼠标视差 ±12px）+ 细噪点。
import { useEffect, useRef } from "react";
import { ParticleField } from "./ParticleField";

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

export function Background() {
  const spotA = useRef<HTMLDivElement | null>(null);
  const spotB = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.innerWidth < 1024) return; // 移动端关视差
    let raf = 0;
    let tx = 0;
    let ty = 0;
    const onMove = (e: MouseEvent) => {
      tx = (e.clientX / window.innerWidth - 0.5) * 24; // ±12px
      ty = (e.clientY / window.innerHeight - 0.5) * 24;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (spotA.current) spotA.current.style.transform = `translate3d(${tx}px,${ty}px,0)`;
          if (spotB.current) spotB.current.style.transform = `translate3d(${-tx}px,${-ty}px,0)`;
        });
      }
    };
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-20 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, var(--bg-elev) 0%, var(--bg-base) 46%, color-mix(in srgb, var(--brand-bright) 10%, var(--bg-base)) 100%)",
        }}
      />
      {/* 极光：天蓝 + 靛蓝两团柔光缓慢漂移，玻璃卡片模糊时透出的就是它 */}
      <div
        className="aurora absolute -inset-[12%]"
        style={{
          background:
            "radial-gradient(46% 42% at 18% 12%, color-mix(in srgb, var(--brand-bright) 32%, transparent) 0%, transparent 70%), radial-gradient(40% 38% at 84% 26%, color-mix(in srgb, var(--brand-2) 20%, transparent) 0%, transparent 72%), radial-gradient(52% 46% at 62% 96%, color-mix(in srgb, var(--accent-mint) 18%, transparent) 0%, transparent 74%)",
        }}
      />
      <div
        ref={spotA}
        className="absolute -top-40 -left-32 h-[560px] w-[560px] rounded-full transition-transform duration-600 ease-out"
        style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--brand-bright) 28%, transparent) 0%, transparent 65%)" }}
      />
      <div
        ref={spotB}
        className="absolute top-1/3 -right-40 h-[640px] w-[640px] rounded-full transition-transform duration-600 ease-out"
        style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--accent-warm) 14%, transparent) 0%, transparent 65%)" }}
      />
      <div className="bg-noise absolute inset-0 opacity-[0.035]" style={{ backgroundImage: NOISE }} />
      <ParticleField />
    </div>
  );
}