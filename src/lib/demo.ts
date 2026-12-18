// 演示模式与自动降级：?demo=1 或请求超时/后端不可用时，
// 用与云端同一份种子数据 + 同一套扫描引擎在浏览器本地跑真实逻辑（非假接口）。
// 种子与引擎放在异步 chunk（demo-store）：首屏不下载、不执行。
const DEMO_KEY = "otg.demo";

export function isDemoMode(): boolean {
  if (typeof window === "undefined") return false;
  if (new URLSearchParams(window.location.search).get("demo") === "1") {
    sessionStorage.setItem(DEMO_KEY, "1");
    return true;
  }
  return sessionStorage.getItem(DEMO_KEY) === "1";
}

// ---- 降级角标的全局状态 ----
let fallbackActive = false;
const listeners = new Set<(active: boolean) => void>();
export function onFallbackChange(fn: (active: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function isFallbackActive(): boolean {
  return fallbackActive;
}
function setFallback(active: boolean) {
  if (fallbackActive === active) return;
  fallbackActive = active;
  listeners.forEach((fn) => fn(active));
}
export function markFallback() {
  setFallback(true);
}

export type { DemoResponse } from "./demo-store";

export async function demoHandle(
  method: string,
  path: string,
  body: unknown,
  search: URLSearchParams,
): Promise<import("./demo-store").DemoResponse> {
  const store = await import("./demo-store");
  return store.demoHandle(method, path, body, search);
}