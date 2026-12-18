// 端到端冒烟测试：对本地 fixture Function 跑完整业务流。
// 运行：node dev/smoke.ts （需先启动 node dev/function-local.ts）
import assert from "node:assert/strict";

const B = "http://127.0.0.1:8000/functions/v1/app/api/v1";
let anonCookie = "";
let adminCookie = "";
let csrf = "";
let passed = 0;

interface Res {
  status: number;
  json: { code: number; data: unknown; message: string };
  setCookie: string[];
  etag: string | null;
}

async function req(
  method: string,
  path: string,
  opts: {
    body?: unknown;
    admin?: boolean;
    csrfHeader?: boolean;
    headers?: Record<string, string>;
  } = {},
): Promise<Res> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  const cookies = [anonCookie, adminCookie].filter(Boolean).join("; ");
  if (cookies) headers.cookie = cookies;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.admin && opts.csrfHeader) headers["x-csrf-token"] = csrf;
  const res = await fetch(B + path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const setCookie = res.headers.getSetCookie();
  for (const c of setCookie) {
    if (c.startsWith("otg_anon=")) anonCookie = c.split(";")[0];
    if (c.startsWith("otg_admin=")) adminCookie = c.split(";")[0];
  }
  const text = await res.text();
  return {
    status: res.status,
    json: text ? JSON.parse(text) : { code: -1, data: null, message: "empty" },
    setCookie,
    etag: res.headers.get("etag"),
  };
}

function ok(name: string, cond: boolean) {
  assert.ok(cond, name);
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log("== 健康检查 ==");
let r = await req("GET", "/healthz");
ok("healthz alive", r.status === 200 && (r.json.data as { status: string }).status === "alive");
r = await req("GET", "/readyz");
ok(
  "readyz database up",
  r.status === 200 && (r.json.data as { database: string }).database === "up",
);

console.log("== 公开内容 ==");
r = await req("GET", "/site");
const site = r.json.data as { heroTitle: string };
ok("site config", r.status === 200 && site.heroTitle.length > 0);
r = await req("GET", "/rules");
const rules = r.json.data as { id: string; code: string; enabled: boolean }[];
ok("25 条规则", rules.length === 25);
const rulesEtag = r.etag;
r = await req("GET", "/bases");
ok("12 条法条依据", (r.json.data as unknown[]).length === 12);
r = await req("GET", "/regions");
ok("34 个省级行政区", (r.json.data as unknown[]).length === 34);
r = await req("GET", "/regions/440000");
ok(
  "广东政策分页",
  r.status === 200 && (r.json.data as { policies: { total: number } }).policies.total >= 1,
);
r = await req("GET", "/samples");
const samples = r.json.data as { id: string; text: string; level: string }[];
ok("30 条示例 JD", samples.length === 30);
r = await req("GET", "/rules", { headers: { "if-none-match": rulesEtag ?? "" } });
ok("ETag 304 协商缓存", r.status === 304);

console.log("== 扫描与留证 ==");
r = await req("POST", "/scans", {
  body: {
    text: "销售专员：限男性，35周岁以下，已婚已育优先，本地户籍优先。",
    provinceCode: "440000",
  },
});
const scan = r.json.data as { scanId: string; score: number; hits: { ruleCode: string }[] };
ok("红级扫描 201", r.status === 201);
ok(
  "命中 R_MALE/R_AGE/R_MARRIED/R_HUKOU",
  ["R_MALE", "R_AGE", "R_MARRIED", "R_HUKOU"].every((c) => scan.hits.some((h) => h.ruleCode === c)),
);
ok("评分扣减", scan.score < 100);
ok("匿名 Cookie 下发", anonCookie.startsWith("otg_anon="));
const scanId = scan.scanId;
r = await req("GET", `/scans/${scanId}`);
ok("按匿名身份取回扫描", r.status === 200 && (r.json.data as { scanId: string }).scanId === scanId);
r = await req("POST", `/scans/${scanId}/evidence`);
const receipt = r.json.data as { code: string; contentHash: string };
ok(
  "留证回执 201",
  r.status === 201 && receipt.code.length === 16 && receipt.contentHash.length === 64,
);
r = await req("POST", `/scans/${scanId}/evidence`);
ok("留证幂等（同码）", (r.json.data as { code: string }).code === receipt.code);
r = await req("GET", "/scans");
ok("扫描历史", (r.json.data as unknown[]).length >= 1);

const greenSample = samples.find((s) => s.level === "green")!;
r = await req("POST", "/scans", { body: { text: greenSample.text, provinceCode: "440000" } });
ok("绿级示例满分", (r.json.data as { score: number }).score === 100);

r = await req("POST", "/scans", {
  body: { text: "本岗位不限985/211，第一学历不做要求，年龄不限。" },
});
const neg = r.json.data as { hits: { level: string }[] };
ok("否定语境不误报", !neg.hits.some((h) => h.level === "red" || h.level === "yellow"));

r = await req("POST", "/scans", { body: { text: "   " } });
ok("空文本 40001", r.status === 400 && r.json.code === 40001);
r = await req("POST", "/scans", { body: { text: "长".repeat(8001) } });
ok("超长文本 40001", r.status === 400 && r.json.code === 40001);
r = await req("POST", "/scans", { body: { text: "正常文本", extra: 1 } });
ok("多余字段拒绝（strict）", r.status === 400);

console.log("== 统计 ==");
r = await req("GET", "/stats/overview?days=14");
const stats = r.json.data as { totals: { scans: number }; series: unknown[] };
ok("统计概览", r.status === 200 && stats.totals.scans > 0 && stats.series.length === 14);

console.log("== 管理端 ==");
r = await req("GET", "/admin/overview");
ok("未登录 40101", r.status === 401 && r.json.code === 40101);
r = await req("POST", "/admin/login", { body: { password: "wrong-password" } });
ok("错误密码 40101", r.status === 401);
r = await req("POST", "/admin/login", { body: { password: "local-dev-admin-password" } });
ok("登录成功", r.status === 200 && adminCookie.startsWith("otg_admin="));
csrf = (r.json.data as { csrf: string }).csrf;
r = await req("GET", "/admin/overview", { admin: true });
ok(
  "后台概览",
  r.status === 200 && (r.json.data as { counts: { rules: number } }).counts.rules === 25,
);
r = await req("PUT", "/admin/site", { admin: true, body: { heroTitle: "热改测试标题" } });
ok("无 CSRF 40301", r.status === 403 && r.json.code === 40301);
r = await req("PUT", "/admin/site", {
  admin: true,
  csrfHeader: true,
  body: { heroTitle: "热改测试标题" },
});
ok("CSRF 通过热改文案", r.status === 200);
r = await req("GET", "/site");
ok("前台即时生效", (r.json.data as { heroTitle: string }).heroTitle === "热改测试标题");
const targetRule = rules.find((x) => x.code === "N_PRIORITY")!;
r = await req("PUT", `/admin/rules/${targetRule.id}`, {
  admin: true,
  csrfHeader: true,
  body: { enabled: false },
});
ok("规则热改停用", r.status === 200 && (r.json.data as { enabled: boolean }).enabled === false);
r = await req("POST", "/scans", { body: { text: "本科及以上，相关专业，男士优先。" } });
ok(
  "停用后不再命中 N_PRIORITY",
  !(r.json.data as { hits: { ruleCode: string }[] }).hits.some((h) => h.ruleCode === "N_PRIORITY"),
);
r = await req("PUT", `/admin/rules/${targetRule.id}`, {
  admin: true,
  csrfHeader: true,
  body: { pattern: "[" },
});
ok("非法正则 40001", r.status === 400);
r = await req("POST", "/admin/restore-seed", { admin: true, csrfHeader: true });
ok(
  "一键恢复种子",
  r.status === 200 && (r.json.data as { restored: string[] }).restored.length === 7,
);
r = await req("GET", "/site");
ok(
  "恢复后文案回到种子",
  (r.json.data as { heroTitle: string }).heroTitle === "把招聘门槛，拆给你看",
);
r = await req("GET", "/admin/logs?page=1&pageSize=5", { admin: true });
ok("操作日志脱敏记录", r.status === 200 && (r.json.data as { list: unknown[] }).list.length >= 1);
r = await req("POST", "/admin/logout", { admin: true, csrfHeader: true });
ok("登出", r.status === 200);
r = await req("GET", "/admin/overview", { admin: true });
ok("登出后 40101", r.status === 401);

console.log(`\n全部通过：${passed} 项断言 ✔`);
