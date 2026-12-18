// 演示数据仓：与云端同一份种子 + 同一套扫描引擎。
// 独立成异步 chunk：只有真正触发降级时才下载与执行，不占首屏 JS 与启动时间。
import type {
  EvidenceReceipt,
  JdSample,
  LegalBasis,
  Policy,
  Province,
  Rule,
  RuleLevel,
  ScanResult,
  SiteConfig,
  StatsOverview,
} from "@/shared/contracts";
import { buildSeed, type SeedBundle } from "../../functions/seed.ts";
import { evidenceCode, scanText, sha256Hex } from "../../functions/scan-engine.ts";

const bundle: SeedBundle = buildSeed(new Date());
const demoScans = new Map<string, ScanResult>();
const demoEvidence = new Map<string, EvidenceReceipt>();
const scanOrder: string[] = [];

function mapRule(r: SeedBundle["rules"][number]): Rule {
  return {
    id: r.id, code: r.code, level: r.level as RuleLevel, title: r.title,
    pattern: r.pattern, negate: r.negate, explain: r.explain, tip: r.tip,
    basisCode: r.basis_code, sort: r.sort, enabled: r.enabled, updatedAt: r.updated_at,
  };
}
function mapBasis(b: SeedBundle["legal_bases"][number]): LegalBasis {
  return {
    code: b.code, title: b.title, issuer: b.issuer, docNo: b.doc_no,
    publishedAt: b.published_at, article: b.article, url: b.url,
    verifiedAt: b.verified_at, status: b.status as LegalBasis["status"],
  };
}
function mapProvince(p: SeedBundle["provinces"][number]): Province {
  return { code: p.code, name: p.name, shortName: p.short_name, region: p.region, note: p.note };
}
function mapPolicy(p: SeedBundle["province_policies"][number]): Policy {
  return {
    id: p.id, provinceCode: p.province_code, category: p.category, title: p.title,
    issuer: p.issuer, publishedAt: p.published_at, url: p.url, summary: p.summary,
    status: p.status as Policy["status"], sort: p.sort,
  };
}
function mapSample(s: SeedBundle["jd_samples"][number]): JdSample {
  return {
    id: s.id, provinceCode: s.province_code, industry: s.industry,
    companySize: s.company_size, text: s.jd_text, level: s.level as JdSample["level"],
    enabled: s.enabled, sort: s.sort,
  };
}

function demoConfig(): SiteConfig {
  const map = new Map(bundle.site_config.map((r) => [r.key, r.value]));
  return {
    heroTitle: map.get("heroTitle") ?? "",
    heroSubtitle: map.get("heroSubtitle") ?? "",
    slogan: map.get("slogan") ?? "",
    disclaimer: map.get("disclaimer") ?? "",
    privacyNote: map.get("privacyNote") ?? "",
    statsNote: map.get("statsNote") ?? "",
    onboardingEnabled: (map.get("onboardingEnabled") ?? "true") === "true",
  };
}

function demoStats(days: number, provinceCode: string | null): StatsOverview {
  const now = new Date();
  const since = new Date(now.getTime() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const rows = bundle.stats_daily.filter(
    (r) => r.stat_date >= since && (!provinceCode || r.province_code === provinceCode),
  );
  const totals = { scans: 0, red: 0, yellow: 0, green: 0, evidence: 0 };
  const byDate = new Map<string, { scans: number; red: number; yellow: number; green: number }>();
  const byProv = new Map<string, { scans: number; red: number }>();
  for (const r of rows) {
    totals.scans += r.scans; totals.red += r.red; totals.yellow += r.yellow;
    totals.green += r.green; totals.evidence += r.evidence_cnt;
    const d = byDate.get(r.stat_date) ?? { scans: 0, red: 0, yellow: 0, green: 0 };
    d.scans += r.scans; d.red += r.red; d.yellow += r.yellow; d.green += r.green;
    byDate.set(r.stat_date, d);
    const p = byProv.get(r.province_code) ?? { scans: 0, red: 0 };
    p.scans += r.scans; p.red += r.red;
    byProv.set(r.province_code, p);
  }
  const series: StatsOverview["series"] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    series.push({ date, ...(byDate.get(date) ?? { scans: 0, red: 0, yellow: 0, green: 0 }) });
  }
  const nameOf = new Map(bundle.provinces.map((p) => [p.code, p.short_name]));
  const byProvince = [...byProv.entries()]
    .map(([code, v]) => ({ provinceCode: code, name: nameOf.get(code) ?? code, ...v }))
    .sort((a, b) => b.scans - a.scans);
  return { days, provinceCode, totals, series, byProvince };
}

export interface DemoResponse {
  handled: boolean;
  data?: unknown;
}

export async function demoHandle(
  method: string,
  path: string,
  body: unknown,
  search: URLSearchParams,
): Promise<DemoResponse> {
  if (path.startsWith("/admin/")) return { handled: false };
  if (method === "GET") {
    if (path === "/site") return { handled: true, data: demoConfig() };
    if (path === "/regions") return { handled: true, data: bundle.provinces.map(mapProvince) };
    if (path === "/rules") return { handled: true, data: bundle.rules.filter((r) => r.enabled).map(mapRule) };
    if (path === "/bases") return { handled: true, data: bundle.legal_bases.map(mapBasis) };
    if (path === "/samples") return { handled: true, data: bundle.jd_samples.filter((s) => s.enabled).map(mapSample) };
    if (path === "/policies") {
      const code = search.get("province") ?? "";
      const list = bundle.province_policies.filter((p) => p.province_code === code).map(mapPolicy);
      const page = Number(search.get("page") ?? "1");
      const pageSize = Number(search.get("pageSize") ?? "20");
      return { handled: true, data: { list: list.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: list.length } };
    }
    const region = path.match(/^\/regions\/(\d{6})$/);
    if (region) {
      const province = bundle.provinces.find((p) => p.code === region[1]);
      if (!province) return { handled: false };
      const list = bundle.province_policies.filter((p) => p.province_code === region[1]).map(mapPolicy);
      return { handled: true, data: { province: mapProvince(province), policies: { list, page: 1, pageSize: 20, total: list.length } } };
    }
    if (path === "/stats/overview") {
      return { handled: true, data: demoStats(Number(search.get("days") ?? "14"), search.get("province")) };
    }
    if (path === "/scans") {
      return {
        handled: true,
        data: scanOrder.map((id) => {
          const s = demoScans.get(id)!;
          return { scanId: id, score: s.score, createdAt: s.createdAt, hitCount: s.hits.length };
        }),
      };
    }
    const scan = path.match(/^\/scans\/([0-9a-f-]{36})$/);
    if (scan) {
      const found = demoScans.get(scan[1]);
      return found ? { handled: true, data: found } : { handled: false };
    }
    const sample = path.match(/^\/samples\/([0-9a-f-]{36})$/);
    if (sample) {
      const found = bundle.jd_samples.find((s) => s.id === sample[1]);
      return found ? { handled: true, data: mapSample(found) } : { handled: false };
    }
    return { handled: false };
  }
  if (method === "POST") {
    if (path === "/scans") {
      const input = body as { text: string; provinceCode?: string | null };
      const outcome = scanText(input.text, bundle.rules.filter((r) => r.enabled), bundle.legal_bases);
      const result: ScanResult = {
        scanId: crypto.randomUUID(),
        score: outcome.score,
        conclusion: outcome.conclusion,
        hits: outcome.hits,
        provinceCode: input.provinceCode ?? null,
        createdAt: new Date().toISOString(),
      };
      demoScans.set(result.scanId, result);
      scanOrder.unshift(result.scanId);
      return { handled: true, data: result };
    }
    const evidence = path.match(/^\/scans\/([0-9a-f-]{36})\/evidence$/);
    if (evidence) {
      const scanId = evidence[1];
      const existing = demoEvidence.get(scanId);
      if (existing) return { handled: true, data: existing };
      const scan = demoScans.get(scanId);
      if (!scan) return { handled: false };
      const serverTime = new Date().toISOString();
      const receipt: EvidenceReceipt = {
        code: evidenceCode(),
        contentHash: await sha256Hex(JSON.stringify(scan) + serverTime),
        serverTime,
        scanId,
      };
      demoEvidence.set(scanId, receipt);
      return { handled: true, data: receipt };
    }
  }
  return { handled: false };
}