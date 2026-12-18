// Function 外壳：统一响应信封、安全头、traceId、错误映射、健康检查。
// 本地（Node fixture）与云端（Deno + 平台 SDK）共用本模块。
import { ERROR_CODES, ERROR_TEXT, HTTP_STATUS } from "../src/shared/contracts.ts";
import type { ApiResponse } from "../src/shared/contracts.ts";
import { createRepo, RepoError, type DbClient } from "./repo.ts";
import { createRouter, type RouteResult } from "./routes.ts";
import { AppError, createServices, type AppEnv } from "./services.ts";
import { randomHex } from "./scan-engine.ts";

export type { AppEnv };

export function readEnv(source: (key: string) => string | undefined): AppEnv {
  const ADMIN_PASSWORD = source("ADMIN_PASSWORD");
  const APP_SECRET = source("APP_SECRET");
  const NODE_ENV = source("NODE_ENV");
  if (!ADMIN_PASSWORD || !APP_SECRET || !NODE_ENV) {
    throw new Error("missing required env: ADMIN_PASSWORD / APP_SECRET / NODE_ENV");
  }
  return { ADMIN_PASSWORD, APP_SECRET, NODE_ENV };
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'",
  "Cache-Control": "no-store",
};

const MAX_BODY_BYTES = 65536;

function envelopeHeaders(traceId: string, extra?: Record<string, string>): Headers {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("X-Trace-Id", traceId);
  if (extra) for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return headers;
}

function ok<T>(data: T, traceId: string, result: RouteResult = {}): Response {
  const payload: ApiResponse<T> = { code: 0, message: "ok", data, traceId };
  return new Response(JSON.stringify(payload), {
    status: result.status ?? 200,
    headers: envelopeHeaders(traceId, result.headers),
  });
}

function fail(code: number, traceId: string): Response {
  const payload: ApiResponse<null> = {
    code,
    message: ERROR_TEXT[code] ?? "未知错误",
    data: null,
    traceId,
  };
  return new Response(JSON.stringify(payload), {
    status: HTTP_STATUS[code] ?? 500,
    headers: envelopeHeaders(traceId),
  });
}

// 网关可能保留 /functions/v1/app 前缀，也可能剥离；物理函数名 app-d<hash> 同样兼容。
function stripPrefix(pathname: string): string | null {
  const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
  if (!match) return null;
  return match[1] || "/";
}

export function createApp(deps: {
  env: AppEnv;
  db: DbClient;
}): (request: Request) => Promise<Response> {
  const { env, db } = deps;
  if (!env.ADMIN_PASSWORD || !env.APP_SECRET || !env.NODE_ENV) {
    throw new Error("createApp: env not validated");
  }
  const repo = createRepo(db);
  const services = createServices(repo, env);
  const route = createRouter(services, env);

  return async function app(request: Request): Promise<Response> {
    const traceId = randomHex(8);
    try {
      const pathname = new URL(request.url).pathname;
      const path = stripPrefix(pathname);
      if (path === null) return fail(ERROR_CODES.NOT_FOUND, traceId);

      if (path === "/api/v1/healthz" && request.method === "GET") {
        return ok({ status: "alive", nodeEnv: env.NODE_ENV }, traceId);
      }
      if (path === "/api/v1/readyz" && request.method === "GET") {
        const ping = await repo.ping();
        if (!ping.ok) return fail(ERROR_CODES.INTERNAL, traceId);
        return ok({ database: "up", schemaVersion: ping.schemaVersion }, traceId);
      }

      if (!path.startsWith("/api/v1/")) return fail(ERROR_CODES.NOT_FOUND, traceId);
      const routePath = path.slice("/api/v1".length) || "/";

      const length = Number(request.headers.get("content-length") ?? "0");
      if (length > MAX_BODY_BYTES) return fail(ERROR_CODES.VALIDATION, traceId);

      const result = await route(request, routePath);
      if (result.notModified) {
        return new Response(null, {
          status: 304,
          headers: envelopeHeaders(traceId, result.headers),
        });
      }
      return ok(result.data, traceId, result);
    } catch (error) {
      if (error instanceof AppError) return fail(error.code, traceId);
      if (error instanceof RepoError) {
        console.error(`[${traceId}] repo_error ${error.message}`);
        return fail(ERROR_CODES.INTERNAL, traceId);
      }
      // 不打印请求体 / JD 原文 / 凭据，仅记录错误类型
      console.error(
        `[${traceId}] internal_error ${error instanceof Error ? error.name : "unknown"}`,
      );
      return fail(ERROR_CODES.INTERNAL, traceId);
    }
  };
}
