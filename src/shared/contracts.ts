// 契约唯一真源：前端与 Function 共用。改动必须同步 docs/contract.md。
export type Level = "green" | "yellow" | "red";
// notice = ⚪待确认（"优先/倾向于/原则上"），只提示不下结论。
// 相对 v3 表结构的唯一扩展：rules.level CHECK 增加 'notice'，见 docs/contract.md 偏差记录。
export type RuleLevel = Level | "notice";

export type ApiResponse<T> =
  | { code: 0; message: "ok"; data: T; traceId: string }
  | { code: number; message: string; data: null; traceId: string };

export type Page<T> = { list: T[]; page: number; pageSize: number; total: number };

export const ERROR_CODES = {
  VALIDATION: 40001,
  UNAUTH: 40101,
  FORBIDDEN: 40301,
  NOT_FOUND: 40401,
  CONFLICT: 40901,
  RATE_LIMIT: 42901,
  INTERNAL: 50001,
} as const;

export const HTTP_STATUS: Record<number, number> = {
  40001: 400,
  40101: 401,
  40301: 403,
  40401: 404,
  40901: 409,
  42901: 429,
  50001: 500,
};

export const ERROR_TEXT: Record<number, string> = {
  40001: "提交内容不符合要求，请检查后重试",
  40101: "请先登录",
  40301: "没有权限执行该操作",
  40401: "内容不存在或已被移除",
  40901: "操作冲突，请刷新后重试",
  42901: "操作太频繁，请稍后再试",
  50001: "服务暂时不可用，请稍后再试",
};

export interface Rule {
  id: string;
  code: string;
  level: RuleLevel;
  title: string;
  pattern: string;
  negate: string | null;
  explain: string;
  tip: string;
  basisCode: string | null;
  sort: number;
  enabled: boolean;
  updatedAt: string;
}

export interface LegalBasis {
  code: string;
  title: string;
  issuer: string;
  docNo: string | null;
  publishedAt: string | null;
  article: string | null;
  url: string | null;
  verifiedAt: string | null;
  status: "verified" | "pending" | "outdated";
}

export interface Province {
  code: string;
  name: string;
  shortName: string;
  region: string;
  note: string | null;
}

export interface Policy {
  id: string;
  provinceCode: string;
  category: string;
  title: string;
  issuer: string;
  publishedAt: string | null;
  url: string | null;
  summary: string;
  status: "verified" | "pending" | "outdated";
  sort: number;
}

export interface JdSample {
  id: string;
  provinceCode: string | null;
  industry: string;
  companySize: string;
  text: string;
  level: Level;
  enabled: boolean;
  sort: number;
}

export interface RuleHit {
  ruleCode: string;
  level: RuleLevel;
  matchedText: string;
  start: number;
  end: number;
  explain: string;
  tip: string;
  basisCode: string | null;
  basisStatus: "verified" | "pending" | "outdated" | null;
}

export interface ScanResult {
  scanId: string;
  score: number;
  conclusion: string;
  hits: RuleHit[];
  provinceCode: string | null;
  createdAt: string;
}

export interface EvidenceReceipt {
  code: string;
  contentHash: string;
  serverTime: string;
  scanId: string;
}

export interface StatsOverview {
  days: number;
  provinceCode: string | null;
  totals: { scans: number; red: number; yellow: number; green: number; evidence: number };
  series: { date: string; scans: number; red: number; yellow: number; green: number }[];
  byProvince: { provinceCode: string; name: string; scans: number; red: number }[];
}

export interface SiteConfig {
  heroTitle: string;
  heroSubtitle: string;
  slogan: string;
  disclaimer: string;
  privacyNote: string;
  statsNote: string;
  onboardingEnabled: boolean;
}

export const IDENTITIES = ["在校", "应届", "已工作", "HR", "研究者"] as const;
export type Identity = (typeof IDENTITIES)[number];

export const ONBOARDING_KEY = "otg.onboarding.v1";
export const ANON_COOKIE = "otg_anon";
export const API_BASE = "/functions/v1/app";
export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 100;
export const JD_TEXT_MAX = 8000;
