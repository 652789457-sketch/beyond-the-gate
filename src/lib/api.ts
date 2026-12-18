// 统一 API 客户端：envelope 解包、错误码映射、3 秒超时、演示降级。
import { API_BASE, ERROR_TEXT } from "@/shared/contracts";
import type { ApiResponse } from "@/shared/contracts";
import { demoHandle, isDemoMode, markFallback } from "./demo";

export class ApiError extends Error {
  code: number;
  traceId: string | null;
  constructor(code: number, traceId: string | null = null) {
    super(ERROR_TEXT[code] ?? "未知错误");
    this.code = code;
    this.traceId = traceId;
  }
}

const TIMEOUT_MS = 3000;

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; admin?: boolean; csrf?: string } = {},
): Promise<T> {
  const method = opts.method ?? "GET";
  const url = new URL(API_BASE + "/api/v1" + path, window.location.origin);
  // 降级路由匹配用的是不带查询串的路径（查询参数走 url.searchParams）。
  const routePath = path.split("?")[0] ?? path;
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.admin && opts.csrf) headers["X-CSRF-Token"] = opts.csrf;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
      credentials: "same-origin",
    });
    if (res.status === 304) throw new ApiError(50001); // 由 Query 缓存处理，正常不会到这里
    const json = (await res.json()) as ApiResponse<T>;
    if (json.code === 0) return json.data as T;
    // 4xx 是真实业务错误，不降级；5xx 在演示模式下降级
    if (json.code >= 50001 && isDemoMode()) {
      const demo = await demoHandle(method, routePath, opts.body, url.searchParams);
      if (demo.handled) {
        markFallback();
        return demo.data as T;
      }
    }
    throw new ApiError(json.code, json.traceId);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // 网络错误 / 超时：演示模式下用本地 fixture + 真实引擎降级
    if (isDemoMode()) {
      const demo = await demoHandle(method, routePath, opts.body, url.searchParams);
      if (demo.handled) {
        markFallback();
        return demo.data as T;
      }
    }
    throw new ApiError(50001);
  } finally {
    clearTimeout(timer);
  }
}