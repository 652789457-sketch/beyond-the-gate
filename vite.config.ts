import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const proxy = { "/functions/v1/app": "http://127.0.0.1:8000" };

// 首屏关键路径优化：把「当前路由」的懒加载 chunk 及其依赖在 HTML 解析期就
// modulepreload，与主 bundle 并行下载（否则要等主 bundle 执行后才串行请求）。
// 只预载当前路由所需 chunk，不预载其它页面；注入失败时静默回退到原有懒加载。
function routePreload(): Plugin {
  const pages: Record<string, string> = {
    "/": "src/pages/Home.tsx",
    "/scan": "src/pages/Scan.tsx",
    "/result": "src/pages/Result.tsx",
    "/rules": "src/pages/Rules.tsx",
    "/policy": "src/pages/Policy.tsx",
    "/stats": "src/pages/Stats.tsx",
    "/about": "src/pages/About.tsx",
    "/support": "src/pages/Support.tsx",
    "/admin": "src/pages/Admin.tsx",
  };
  return {
    name: "otg-route-preload",
    enforce: "post",
    transformIndexHtml(html, ctx) {
      const bundle = ctx.bundle;
      if (!bundle) return html;
      const chunks = Object.values(bundle).filter((o) => o.type === "chunk");
      const closure = (fileName: string, seen: Set<string>): string[] => {
        if (seen.has(fileName)) return [];
        seen.add(fileName);
        const c = bundle[fileName];
        if (!c || c.type !== "chunk") return [];
        return [fileName, ...c.imports.flatMap((i) => closure(i, seen))];
      };
      const manifest: Record<string, string[]> = {};
      for (const [route, mod] of Object.entries(pages)) {
        const chunk = chunks.find((c) =>
          (c.facadeModuleId ?? "").replace(/\\/g, "/").endsWith(mod),
        );
        if (chunk) manifest[route] = closure(chunk.fileName, new Set()).map((f) => `/${f}`);
      }
      const script =
        `(function(){try{var m=${JSON.stringify(manifest)};` +
        `var p=location.pathname;var k=p==="/"?"/":(p.indexOf("/result/")===0?"/result":p);` +
        `var l=m[k]||m["/"];for(var i=0;i<l.length;i++){var e=document.createElement("link");` +
        `e.rel="modulepreload";e.href=l[i];document.head.appendChild(e);}}catch(e){}})();`;
      return {
        html,
        tags: [{ tag: "script", children: script, injectTo: "head-prepend" }],
      };
    },
  };
}

// Hero 实拍图是 LCP 候选：构建期把带哈希的产物地址注入 <link rel=preload>，
// 让图片与 JS 并行下载，而不是等 React 渲染出 <img> 才开始请求。
function heroPreload(): Plugin {
  return {
    name: "otg-hero-preload",
    enforce: "post",
    transformIndexHtml(html, ctx) {
      const bundle = ctx.bundle;
      if (!bundle) return html;
      const hero = Object.keys(bundle).find((k) => /assets\/hero-[\w-]+\.webp$/.test(k));
      if (!hero) return html;
      return {
        html,
        tags: [
          {
            tag: "link",
            attrs: { rel: "preload", as: "image", href: `/${hero}`, fetchpriority: "high" },
            injectTo: "head-prepend",
          },
        ],
      };
    },
  };
}

export default defineConfig({
  plugins: [react(), routePreload(), heroPreload()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { host: "127.0.0.1", proxy },
  preview: { host: "127.0.0.1", proxy },
  build: { outDir: "dist" },
});
