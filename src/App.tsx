import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { Background } from "@/components/Background";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { DemoBadge } from "@/components/DemoBadge";
import { Onboarding } from "@/components/Onboarding";
import { LoadingBlock } from "@/components/StateBlocks";

// 路由级代码分割：首屏只加载首页所需 JS。
const Home = lazy(() => import("@/pages/Home"));
const Scan = lazy(() => import("@/pages/Scan"));
const Result = lazy(() => import("@/pages/Result"));
const Rules = lazy(() => import("@/pages/Rules"));
const Policy = lazy(() => import("@/pages/Policy"));
const Stats = lazy(() => import("@/pages/Stats"));
const About = lazy(() => import("@/pages/About"));
const Support = lazy(() => import("@/pages/Support"));
const Admin = lazy(() => import("@/pages/Admin"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div
      className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 text-center"
      style={{ minHeight: "calc(100svh - 200px)" }}
    >
      <p className="tnum text-6xl font-bold" style={{ color: "var(--brand-1)" }}>
        404
      </p>
      <p className="mt-4 text-muted-foreground">这个页面不存在。回到首页，继续拆筛。</p>
      <a href="/" className="btn-primary mt-6">
        返回首页
      </a>
    </div>
  );
}

export default function App() {
  return (
    <div className="relative flex min-h-screen flex-col" style={{ minHeight: "100svh" }}>
      <Background />
      <Nav />
      <ScrollToTop />
      {/* minHeight 把页脚始终推到首屏折线以下：懒加载路由切换时内容增高不会把
          可见页脚挤出视口（那会被记为一次大幅 layout shift）。 */}
      <main id="main" className="flex-1 pt-24 pb-16" style={{ minHeight: "calc(100svh - 40px)" }}>
        <Suspense fallback={<LoadingBlock />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/scan" element={<Scan />} />
            <Route path="/result/:id" element={<Result />} />
            <Route path="/rules" element={<Rules />} />
            <Route path="/policy" element={<Policy />} />
            <Route path="/stats" element={<Stats />} />
            <Route path="/about" element={<About />} />
            <Route path="/support" element={<Support />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <DemoBadge />
      <Onboarding />
    </div>
  );
}
