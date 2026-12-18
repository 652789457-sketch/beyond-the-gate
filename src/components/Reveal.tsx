import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

// 入场揭示：opacity 0→1 + translateY(16px)→0，320ms，stagger 60ms。
// 实现要点：共享一个 IntersectionObserver，直接给 DOM 加 class——
// 不触发 React 重渲染、不做同步 getBoundingClientRect（强制回流），
// 首屏多个揭示会被 IO 回调合并进同一次样式/布局计算，保住 LCP 预算。
let shared: IntersectionObserver | null = null;
function observer(): IntersectionObserver | null {
  if (typeof IntersectionObserver === "undefined") return null;
  if (!shared) {
    shared = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("reveal-on");
            shared!.unobserve(e.target);
          }
        }
      },
      { threshold: 0.12 },
    );
  }
  return shared;
}

export function Reveal({
  children,
  stagger = 0,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  stagger?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
}) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("reveal-on");
      return;
    }
    const ob = observer();
    if (!ob) {
      el.classList.add("reveal-on");
      return;
    }
    ob.observe(el);
    return () => ob.unobserve(el);
  }, []);
  const style: CSSProperties = stagger ? { transitionDelay: `${stagger}ms` } : {};
  return (
    <Tag ref={ref as never} className={`reveal ${className}`} style={style}>
      {children}
    </Tag>
  );
}