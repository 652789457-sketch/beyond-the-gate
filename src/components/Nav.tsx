import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAppState } from "@/state/app-state";

const LINKS = [
  { to: "/", label: "首页" },
  { to: "/scan", label: "雷达扫描" },
  { to: "/rules", label: "规则库" },
  { to: "/policy", label: "政策库" },
  { to: "/stats", label: "数据看板" },
  { to: "/about", label: "关于" },
];

// 固定导航：滚动后玻璃化；当前路由高亮；移动端抽屉；"重看引导"固定入口。
export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { openOnboarding } = useAppState();
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  return (
    <header
      className="fixed inset-x-0 top-0 z-40 transition-colors duration-200"
      style={{
        background: scrolled ? "var(--nav-bg)" : "transparent",
        backdropFilter: scrolled ? "blur(14px) saturate(1.4)" : undefined,
        borderBottom: scrolled ? "1px solid var(--line)" : "1px solid transparent",
        boxShadow: scrolled ? "var(--shadow-card)" : undefined,
      }}
    >
      <nav aria-label="主导航" className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
          <span aria-hidden="true" className="grad-title text-xl">◈</span>
          <span className="grad-title text-lg">门槛之外</span>
        </Link>
        <div className="ml-auto hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === "/"}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm transition-colors ${
                  isActive ? "font-medium" : "text-muted-foreground hover:text-[var(--text)]"
                }`
              }
              style={({ isActive }) => ({
                color: isActive ? "var(--brand-1)" : undefined,
                background: isActive ? "color-mix(in srgb, var(--brand-1) 10%, transparent)" : undefined,
              })}
            >
              {l.label}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={openOnboarding}
            className="ml-1 rounded-lg border px-3 py-2 text-sm text-muted-foreground transition-colors hover:border-[var(--brand-1)] hover:text-[var(--text)]"
            style={{ borderColor: "var(--line)" }}
          >
            重看引导
          </button>
          <Link
            to="/scan"
            className="ml-2 rounded-lg px-4 py-2 text-sm font-medium transition-transform active:scale-[.98]"
            style={{ background: "linear-gradient(92deg, var(--brand-1), var(--brand-2))", color: "var(--site-on-accent)", boxShadow: "var(--shadow-cta)" }}
          >
            立即扫描
          </Link>
        </div>
        <button
          type="button"
          aria-label={menuOpen ? "关闭菜单" : "打开菜单"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="ml-auto flex min-h-11 min-w-11 items-center justify-center rounded-lg border md:hidden"
          style={{ borderColor: "var(--line)" }}
        >
          <span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span>
        </button>
      </nav>
      {menuOpen && (
        <div className="glass mx-4 mb-3 rounded-xl p-2 md:hidden" style={{ background: "var(--glass-strong)" }}>
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === "/"}
              className={({ isActive }) =>
                `block rounded-lg px-4 py-3 text-sm ${isActive ? "font-medium" : "text-muted-foreground"}`
              }
              style={({ isActive }) => ({ color: isActive ? "var(--brand-1)" : undefined })}
            >
              {l.label}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              openOnboarding();
            }}
            className="block w-full rounded-lg px-4 py-3 text-left text-sm text-muted-foreground"
          >
            重看引导
          </button>
          <Link
            to="/scan"
            className="mt-1 block rounded-lg px-4 py-3 text-center text-sm font-medium"
            style={{ background: "linear-gradient(92deg, var(--brand-1), var(--brand-2))", color: "var(--site-on-accent)", boxShadow: "var(--shadow-cta)" }}
          >
            立即扫描
          </Link>
        </div>
      )}
    </header>
  );
}