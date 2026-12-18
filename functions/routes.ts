// 路由层：协议解析、Zod 校验、匿名 Cookie、管理端会话 + CSRF、限流、ETag。
// 业务全部委托 services；本层不直接触碰 DB。
import { z } from "zod";
import {
  ANON_COOKIE,
  ERROR_CODES,
  JD_TEXT_MAX,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
} from "../src/shared/contracts.ts";
import type { SiteConfig } from "../src/shared/contracts.ts";
import { AppError, type AppEnv, type Services } from "./services.ts";
import { randomHex } from "./scan-engine.ts";

export interface RouteResult {
  data?: unknown;
  status?: number;
  headers?: Record<string, string>;
  notModified?: boolean;
}

const ADMIN_COOKIE = "otg_admin";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// ---- 限流（尽力而为：Serverless 实例间不共享内存，见 docs/contract.md）----
const buckets = new Map<string, { count: number; reset: number }>();
function rateLimit(scope: string, ip: string, limit: number, windowMs: number): void {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  }
  const key = `${scope}:${ip}`;
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit) throw new AppError(ERROR_CODES.RATE_LIMIT, "rate_limited");
}

function parseCookies(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) return map;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
  }
  return map;
}

function cookie(name: string, value: string, maxAge: number, secure: boolean): string {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

// ---- Zod schemas ----
const scanBody = z.strictObject({
  text: z.string().trim().min(1).max(JD_TEXT_MAX),
  provinceCode: z
    .string()
    .regex(/^\d{6}$/)
    .nullable()
    .optional(),
});
const loginBody = z.strictObject({ password: z.string().min(1).max(200) });
const configBody = z.strictObject({
  heroTitle: z.string().min(1).max(200).optional(),
  heroSubtitle: z.string().min(1).max(500).optional(),
  slogan: z.string().min(1).max(200).optional(),
  disclaimer: z.string().min(1).max(1000).optional(),
  privacyNote: z.string().min(1).max(1000).optional(),
  statsNote: z.string().min(1).max(1000).optional(),
  onboardingEnabled: z.boolean().optional(),
});
const ruleFields = {
  code: z.string().regex(/^[A-Z0-9_]{2,40}$/),
  level: z.enum(["green", "yellow", "red", "notice"]),
  title: z.string().min(1).max(100),
  pattern: z.string().min(1).max(500),
  negate: z.string().max(200).nullable(),
  explain: z.string().min(1).max(1000),
  tip: z.string().max(500),
  basisCode: z.string().max(40).nullable(),
  sort: z.number().int().min(0).max(10000),
  enabled: z.boolean(),
};
const ruleCreate = z.strictObject(ruleFields);
const rulePatch = z.strictObject(ruleFields).omit({ code: true }).partial();
const policyPatch = z
  .strictObject({
    category: z.string().min(1).max(60),
    title: z.string().min(1).max(200),
    issuer: z.string().min(1).max(100),
    publishedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    url: z.string().url().max(500).nullable(),
    summary: z.string().min(1).max(1000),
    status: z.enum(["verified", "pending", "outdated"]),
    sort: z.number().int().min(0).max(10000),
  })
  .partial();
const samplePatch = z
  .strictObject({
    industry: z.string().min(1).max(40),
    companySize: z.string().min(1).max(40),
    text: z.string().min(1).max(JD_TEXT_MAX),
    level: z.enum(["green", "yellow", "red"]),
    enabled: z.boolean(),
    sort: z.number().int().min(0).max(10000),
  })
  .partial();
const statsBody = z.strictObject({
  stat_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  province_code: z.string().regex(/^\d{6}$/),
  scans: z.number().int().min(0).max(1000000),
  red: z.number().int().min(0).max(1000000),
  yellow: z.number().int().min(0).max(1000000),
  green: z.number().int().min(0).max(1000000),
  evidence_cnt: z.number().int().min(0).max(1000000),
});

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(ERROR_CODES.VALIDATION, "validation_failed");
  return result.data;
}

async function body(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError(ERROR_CODES.VALIDATION, "invalid_json");
  }
}

function pagination(url: URL): { page: number; pageSize: number } {
  const page = Number(url.searchParams.get("page") ?? "1");
  const pageSize = Number(url.searchParams.get("pageSize") ?? String(PAGE_SIZE_DEFAULT));
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > PAGE_SIZE_MAX
  ) {
    throw new AppError(ERROR_CODES.VALIDATION, "invalid_pagination");
  }
  return { page, pageSize };
}

export function createRouter(services: Services, env: AppEnv) {
  const secure = env.NODE_ENV === "production";
  const CONTENT_PATHS = new Set(["/site", "/rules", "/bases", "/regions", "/samples"]);

  async function adminGuard(request: Request, mutate: boolean): Promise<void> {
    const cookies = parseCookies(request.headers.get("cookie"));
    const session = await services.adminSession(cookies.get(ADMIN_COOKIE) ?? null);
    if (!session) throw new AppError(ERROR_CODES.UNAUTH, "admin_unauthorized");
    if (mutate && request.headers.get("x-csrf-token") !== session.csrf) {
      throw new AppError(ERROR_CODES.FORBIDDEN, "csrf_mismatch");
    }
  }

  function anonOf(request: Request): { anonId: string | null; setCookie?: string } {
    const cookies = parseCookies(request.headers.get("cookie"));
    const existing = cookies.get(ANON_COOKIE);
    if (existing && /^[0-9a-f]{64}$/.test(existing)) return { anonId: existing };
    const anonId = randomHex(32);
    return { anonId, setCookie: cookie(ANON_COOKIE, anonId, 365 * 86400, secure) };
  }

  return async function route(request: Request, path: string): Promise<RouteResult> {
    const method = request.method;
    const url = new URL(request.url);
    const ip = clientIp(request);
    rateLimit("global", ip, 120, 60000);

    // ---- 公开内容（ETag 协商缓存）----
    const isContentGet =
      method === "GET" &&
      (CONTENT_PATHS.has(path) || path.startsWith("/regions/") || path === "/policies");
    let etag: string | null = null;
    if (isContentGet) {
      etag = `"${await services.contentEtag()}"`;
      if (request.headers.get("if-none-match") === etag) {
        return { notModified: true, headers: { ETag: etag, "Cache-Control": "no-cache" } };
      }
    }
    const contentHeaders = etag ? { ETag: etag, "Cache-Control": "no-cache" } : undefined;

    if (method === "GET" && path === "/site") {
      return { data: await services.siteConfig(), headers: contentHeaders };
    }
    if (method === "GET" && path === "/regions") {
      return { data: await services.provinces(), headers: contentHeaders };
    }
    const region = path.match(/^\/regions\/(\d{6})$/);
    if (method === "GET" && region) {
      const provinces = await services.provinces();
      const province = provinces.find((p) => p.code === region[1]);
      if (!province) throw new AppError(ERROR_CODES.NOT_FOUND, "province_not_found");
      const { page, pageSize } = pagination(url);
      const { list, total } = await services.policies(region[1], page, pageSize);
      return {
        data: { province, policies: { list, page, pageSize, total } },
        headers: contentHeaders,
      };
    }
    if (method === "GET" && path === "/policies") {
      const provinceCode = url.searchParams.get("province");
      if (!provinceCode || !/^\d{6}$/.test(provinceCode))
        throw new AppError(ERROR_CODES.VALIDATION, "province_required");
      const { page, pageSize } = pagination(url);
      const { list, total } = await services.policies(provinceCode, page, pageSize);
      return { data: { list, page, pageSize, total }, headers: contentHeaders };
    }
    if (method === "GET" && path === "/rules") {
      return { data: await services.rules(), headers: contentHeaders };
    }
    if (method === "GET" && path === "/bases") {
      return { data: await services.bases(), headers: contentHeaders };
    }
    if (method === "GET" && path === "/samples") {
      return { data: await services.samples(), headers: contentHeaders };
    }
    const sample = path.match(/^\/samples\/([0-9a-f-]{36})$/);
    if (method === "GET" && sample && UUID_RE.test(sample[1])) {
      const found = await services.sample(sample[1]);
      if (!found) throw new AppError(ERROR_CODES.NOT_FOUND, "sample_not_found");
      return { data: found };
    }

    // ---- 扫描与留证 ----
    if (method === "POST" && path === "/scans") {
      rateLimit("scan", ip, 10, 60000);
      const input = parse(scanBody, await body(request));
      const anon = anonOf(request);
      const result = await services.scan(input.text, input.provinceCode ?? null, anon.anonId!);
      return {
        data: result,
        status: 201,
        headers: anon.setCookie ? { "Set-Cookie": anon.setCookie } : undefined,
      };
    }
    if (method === "GET" && path === "/scans") {
      const cookies = parseCookies(request.headers.get("cookie"));
      const anonId = cookies.get(ANON_COOKIE);
      if (!anonId) return { data: [] };
      return { data: await services.scanHistory(anonId) };
    }
    const scan = path.match(/^\/scans\/([0-9a-f-]{36})$/);
    if (method === "GET" && scan && UUID_RE.test(scan[1])) {
      const cookies = parseCookies(request.headers.get("cookie"));
      const anonId = cookies.get(ANON_COOKIE);
      if (!anonId) throw new AppError(ERROR_CODES.NOT_FOUND, "scan_not_found");
      return { data: await services.getScan(scan[1], anonId) };
    }
    const evidence = path.match(/^\/scans\/([0-9a-f-]{36})\/evidence$/);
    if (method === "POST" && evidence && UUID_RE.test(evidence[1])) {
      rateLimit("evidence", ip, 10, 60000);
      const anon = anonOf(request);
      const receipt = await services.makeEvidence(evidence[1], anon.anonId!);
      return {
        data: receipt,
        status: 201,
        headers: anon.setCookie ? { "Set-Cookie": anon.setCookie } : undefined,
      };
    }

    // ---- 统计 ----
    if (method === "GET" && path === "/stats/overview") {
      const days = Number(url.searchParams.get("days") ?? "14");
      if (!Number.isInteger(days) || days < 1 || days > 90)
        throw new AppError(ERROR_CODES.VALIDATION, "invalid_days");
      const province = url.searchParams.get("province");
      if (province !== null && !/^\d{6}$/.test(province))
        throw new AppError(ERROR_CODES.VALIDATION, "invalid_province");
      return {
        data: await services.statsOverview(days, province),
        headers: { "Cache-Control": "no-store" },
      };
    }

    // ---- 管理端 ----
    if (method === "POST" && path === "/admin/login") {
      rateLimit("login", ip, 5, 60000);
      const input = parse(loginBody, await body(request));
      const session = await services.adminLogin(input.password, ip);
      return {
        data: { csrf: session.csrf, expiresAt: session.expiresAt },
        headers: { "Set-Cookie": cookie(ADMIN_COOKIE, session.token, 12 * 3600, secure) },
      };
    }
    if (path.startsWith("/admin/")) {
      const mutate = method !== "GET";
      await adminGuard(request, mutate);
      if (method === "POST" && path === "/admin/logout") {
        const cookies = parseCookies(request.headers.get("cookie"));
        await services.adminLogout(cookies.get(ADMIN_COOKIE) ?? null, ip);
        return {
          data: { ok: true },
          headers: { "Set-Cookie": cookie(ADMIN_COOKIE, "", 0, secure) },
        };
      }
      if (method === "GET" && path === "/admin/overview") {
        return { data: await services.adminOverview(), headers: { "Cache-Control": "no-store" } };
      }
      if (method === "GET" && path === "/admin/rules") {
        return { data: await services.allRules(), headers: { "Cache-Control": "no-store" } };
      }
      if (method === "GET" && path === "/admin/samples") {
        return { data: await services.allSamples(), headers: { "Cache-Control": "no-store" } };
      }
      if (method === "PUT" && path === "/admin/site") {
        const patch = parse(configBody, await body(request));
        if (Object.keys(patch).length === 0)
          throw new AppError(ERROR_CODES.VALIDATION, "empty_patch");
        return { data: await services.updateSiteConfig(patch as Partial<SiteConfig>, ip) };
      }
      if (method === "POST" && path === "/admin/rules") {
        const input = parse(ruleCreate, await body(request));
        return { data: await services.createRule(input, ip), status: 201 };
      }
      const rule = path.match(/^\/admin\/rules\/([0-9a-f-]{36})$/);
      if (method === "PUT" && rule && UUID_RE.test(rule[1])) {
        const patch = parse(rulePatch, await body(request));
        return { data: await services.updateRule(rule[1], patch, ip) };
      }
      const policy = path.match(/^\/admin\/policies\/([0-9a-f-]{36})$/);
      if (method === "PUT" && policy && UUID_RE.test(policy[1])) {
        const patch = parse(policyPatch, await body(request));
        return { data: await services.updatePolicy(policy[1], patch, ip) };
      }
      const admSample = path.match(/^\/admin\/samples\/([0-9a-f-]{36})$/);
      if (method === "PUT" && admSample && UUID_RE.test(admSample[1])) {
        const patch = parse(samplePatch, await body(request));
        return { data: await services.updateSample(admSample[1], patch, ip) };
      }
      if (method === "PUT" && path === "/admin/stats") {
        const input = parse(statsBody, await body(request));
        return { data: await services.updateStatsRow(input, ip) };
      }
      if (method === "POST" && path === "/admin/restore-seed") {
        rateLimit("restore", ip, 3, 60000);
        return { data: await services.restoreSeed(ip) };
      }
      if (method === "GET" && path === "/admin/logs") {
        const { page, pageSize } = pagination(url);
        const { list, total } = await services.logs(page, pageSize);
        return { data: { list, page, pageSize, total }, headers: { "Cache-Control": "no-store" } };
      }
    }

    throw new AppError(ERROR_CODES.NOT_FOUND, "route_not_found");
  };
}
