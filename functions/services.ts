// 服务层：业务编排。路由层只做协议解析与鉴权，数据层只做存取。
import { createHash, scryptSync, timingSafeEqual } from "node:crypto";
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
} from "../src/shared/contracts.ts";
import { ERROR_CODES } from "../src/shared/contracts.ts";
import type { Repo, RuleRow, SampleRow, StatsRow } from "./repo.ts";
import { evidenceCode, isPatternValid, randomHex, scanText, sha256Hex } from "./scan-engine.ts";
import { buildSeed } from "./seed.ts";

export class AppError extends Error {
  code: number;
  constructor(code: number, message?: string) {
    super(message ?? String(code));
    this.code = code;
  }
}

export interface AppEnv {
  ADMIN_PASSWORD: string;
  APP_SECRET: string;
  NODE_ENV: string;
}

const LEVELS: RuleLevel[] = ["green", "yellow", "red", "notice"];
const STATUSES = ["verified", "pending", "outdated"] as const;

function sha256Sync(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

// 日志脱敏：手机号 / 身份证 / 邮箱一律替换，JD 原文绝不入日志。
function maskString(s: string): string {
  return s
    .replace(/1[3-9]\d{9}/g, "[手机号已脱敏]")
    .replace(/\d{17}[\dXx]/g, "[证件已脱敏]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[邮箱已脱敏]");
}
function maskValue(v: unknown): unknown {
  if (typeof v === "string") return maskString(v);
  if (Array.isArray(v)) return v.map(maskValue);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, maskValue(val)]));
  }
  return v;
}

const CONFIG_DEFAULTS: SiteConfig = {
  heroTitle: "把招聘门槛，拆给你看",
  heroSubtitle: "粘贴一段招聘 JD，识别涉嫌歧视条款，附法规依据与匿名留证。",
  slogan: "别人用 AI 帮你过筛，我们用 AI 拆筛。",
  disclaimer: "本工具输出为线索提示，不构成法律意见，不承诺维权结果。",
  privacyNote: "无需注册；只保存 JD 哈希与扫描结果，不保存 JD 原文。",
  statsNote: "统计为匿名扫描的脱敏聚合，不含 JD 原文与企业标识。",
  onboardingEnabled: true,
};

export function createServices(repo: Repo, env: AppEnv) {
  const passwordDigest = scryptSync(env.ADMIN_PASSWORD, env.APP_SECRET, 32);

  async function writeLog(action: string, target: string, payload: unknown, ip: string | null) {
    try {
      await repo.insertLog({
        id: crypto.randomUUID(),
        action,
        target,
        payload: maskValue(payload),
        ip_hash: ip ? sha256Sync(ip + env.APP_SECRET).slice(0, 16) : null,
      });
    } catch {
      // 日志失败不阻断业务
    }
  }

  async function bumpStats(provinceCode: string | null, delta: Partial<StatsRow>) {
    if (!provinceCode) return;
    try {
      const date = new Date().toISOString().slice(0, 10);
      const existing = await repo.statsRow(date, provinceCode);
      if (existing) {
        await repo.updateStats({
          ...existing,
          scans: existing.scans + (delta.scans ?? 0),
          red: existing.red + (delta.red ?? 0),
          yellow: existing.yellow + (delta.yellow ?? 0),
          green: existing.green + (delta.green ?? 0),
          evidence_cnt: existing.evidence_cnt + (delta.evidence_cnt ?? 0),
        });
      } else {
        await repo.upsertStats({
          stat_date: date,
          province_code: provinceCode,
          scans: delta.scans ?? 0,
          red: delta.red ?? 0,
          yellow: delta.yellow ?? 0,
          green: delta.green ?? 0,
          evidence_cnt: delta.evidence_cnt ?? 0,
        });
      }
    } catch {
      // 统计为尽力而为，失败不影响扫描主流程
    }
  }

  function mapRule(r: RuleRow): Rule {
    return {
      id: r.id,
      code: r.code,
      level: r.level as RuleLevel,
      title: r.title,
      pattern: r.pattern,
      negate: r.negate,
      explain: r.explain,
      tip: r.tip,
      basisCode: r.basis_code,
      sort: r.sort,
      enabled: r.enabled,
      updatedAt: r.updated_at,
    };
  }

  function mapSample(s: SampleRow): JdSample {
    return {
      id: s.id,
      provinceCode: s.province_code,
      industry: s.industry,
      companySize: s.company_size,
      text: s.jd_text,
      level: s.level as JdSample["level"],
      enabled: s.enabled,
      sort: s.sort,
    };
  }

  async function assertProvince(code: string): Promise<void> {
    const provinces = await repo.provinces();
    if (!provinces.some((p) => p.code === code))
      throw new AppError(ERROR_CODES.NOT_FOUND, "province_not_found");
  }

  async function assertBasis(code: string | null): Promise<void> {
    if (!code) return;
    const bases = await repo.bases();
    if (!bases.some((b) => b.code === code))
      throw new AppError(ERROR_CODES.VALIDATION, "basis_not_found");
  }

  return {
    writeLog,

    async contentEtag(): Promise<string> {
      return repo.contentEtag();
    },

    async siteConfig(): Promise<SiteConfig> {
      const rows = await repo.siteConfig();
      const map = new Map(rows.map((r) => [r.key, r.value]));
      return {
        heroTitle: map.get("heroTitle") ?? CONFIG_DEFAULTS.heroTitle,
        heroSubtitle: map.get("heroSubtitle") ?? CONFIG_DEFAULTS.heroSubtitle,
        slogan: map.get("slogan") ?? CONFIG_DEFAULTS.slogan,
        disclaimer: map.get("disclaimer") ?? CONFIG_DEFAULTS.disclaimer,
        privacyNote: map.get("privacyNote") ?? CONFIG_DEFAULTS.privacyNote,
        statsNote: map.get("statsNote") ?? CONFIG_DEFAULTS.statsNote,
        onboardingEnabled: (map.get("onboardingEnabled") ?? "true") === "true",
      };
    },

    async rules(): Promise<Rule[]> {
      return (await repo.rules(true)).map(mapRule);
    },
    async allRules(): Promise<Rule[]> {
      return (await repo.rules(false)).map(mapRule);
    },
    async bases(): Promise<LegalBasis[]> {
      return (await repo.bases()).map((b) => ({
        code: b.code,
        title: b.title,
        issuer: b.issuer,
        docNo: b.doc_no,
        publishedAt: b.published_at,
        article: b.article,
        url: b.url,
        verifiedAt: b.verified_at,
        status: b.status as LegalBasis["status"],
      }));
    },
    async provinces(): Promise<Province[]> {
      return (await repo.provinces()).map((p) => ({
        code: p.code,
        name: p.name,
        shortName: p.short_name,
        region: p.region,
        note: p.note,
      }));
    },
    async policies(
      provinceCode: string,
      page: number,
      pageSize: number,
    ): Promise<{ list: Policy[]; total: number }> {
      await assertProvince(provinceCode);
      const { list, total } = await repo.policies(provinceCode, page, pageSize);
      return {
        list: list.map((p) => ({
          id: p.id,
          provinceCode: p.province_code,
          category: p.category,
          title: p.title,
          issuer: p.issuer,
          publishedAt: p.published_at,
          url: p.url,
          summary: p.summary,
          status: p.status as Policy["status"],
          sort: p.sort,
        })),
        total,
      };
    },
    async samples(): Promise<JdSample[]> {
      return (await repo.samples()).map(mapSample);
    },
    async allSamples(): Promise<JdSample[]> {
      return (await repo.allSamples()).map(mapSample);
    },
    async sample(id: string): Promise<JdSample | null> {
      const s = await repo.sampleById(id);
      return s ? mapSample(s) : null;
    },

    async scan(text: string, provinceCode: string | null, anonId: string): Promise<ScanResult> {
      if (provinceCode) await assertProvince(provinceCode);
      const [rules, bases] = await Promise.all([repo.rules(true), repo.bases()]);
      const outcome = scanText(text, rules, bases);
      const scanId = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const result: ScanResult = {
        scanId,
        score: outcome.score,
        conclusion: outcome.conclusion,
        hits: outcome.hits,
        provinceCode,
        createdAt,
      };
      await repo.insertScan({
        id: scanId,
        anon_id: anonId,
        province_code: provinceCode,
        text_hash: await sha256Hex(text),
        result_json: result,
      });
      await bumpStats(provinceCode, {
        scans: 1,
        red: outcome.counts.red,
        yellow: outcome.counts.yellow,
        green: outcome.counts.green,
      });
      return result;
    },

    async getScan(id: string, anonId: string): Promise<ScanResult> {
      const row = await repo.scanById(id, anonId);
      if (!row) throw new AppError(ERROR_CODES.NOT_FOUND, "scan_not_found");
      return row.result_json as ScanResult;
    },

    async scanHistory(
      anonId: string,
    ): Promise<{ scanId: string; score: number; createdAt: string; hitCount: number }[]> {
      const rows = await repo.scansByAnon(anonId, 20);
      return rows.map((r) => {
        const result = r.result_json as ScanResult;
        return {
          scanId: r.id,
          score: result.score,
          createdAt: r.created_at,
          hitCount: result.hits.length,
        };
      });
    },

    async makeEvidence(scanId: string, anonId: string): Promise<EvidenceReceipt> {
      const scan = await repo.scanById(scanId, anonId);
      if (!scan) throw new AppError(ERROR_CODES.NOT_FOUND, "scan_not_found");
      const existing = await repo.evidenceByScan(scanId, anonId);
      if (existing) {
        return {
          code: existing.code,
          contentHash: existing.content_hash,
          serverTime: existing.created_at,
          scanId,
        };
      }
      const serverTime = new Date().toISOString();
      const contentHash = await sha256Hex(JSON.stringify(scan.result_json) + serverTime);
      const code = evidenceCode();
      await repo.insertEvidence({
        id: crypto.randomUUID(),
        anon_id: anonId,
        scan_id: scanId,
        content_hash: contentHash,
        code,
      });
      await bumpStats(scan.province_code, { evidence_cnt: 1 });
      return { code, contentHash, serverTime, scanId };
    },

    async statsOverview(days: number, provinceCode: string | null): Promise<StatsOverview> {
      if (provinceCode) await assertProvince(provinceCode);
      const now = new Date();
      const since = new Date(now.getTime() - (days - 1) * 86400000).toISOString().slice(0, 10);
      const provinces = await repo.provinces();
      // 云端 select 默认截断 100 行：全国视图按省份分块（每省 ≤days≤90 行）再合并，避免漏算。
      // 云端 backend 高并发时直接抛 BackendError（非 unwrap 的 RepoError），故限并发 + 单次重试；
      // 全量 Promise.all 并行会偶发 500。
      async function pool<R>(
        items: string[],
        limit: number,
        fn: (code: string) => Promise<R>,
      ): Promise<R[]> {
        const out: R[] = new Array(items.length);
        let next = 0;
        const worker = async () => {
          while (next < items.length) {
            const i = next++;
            out[i] = await fn(items[i]);
          }
        };
        await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
        return out;
      }
      const fetchProv = async (code: string) => {
        try {
          return await repo.statsSince(since, code);
        } catch {
          return await repo.statsSince(since, code);
        }
      };
      const rows = provinceCode
        ? await repo.statsSince(since, provinceCode)
        : (await pool(provinces.map((p) => p.code), 6, fetchProv)).flat();
      const nameOf = new Map(provinces.map((p) => [p.code, p.short_name]));
      const totals = { scans: 0, red: 0, yellow: 0, green: 0, evidence: 0 };
      const byDate = new Map<
        string,
        { scans: number; red: number; yellow: number; green: number }
      >();
      const byProv = new Map<string, { scans: number; red: number }>();
      for (const r of rows) {
        totals.scans += r.scans;
        totals.red += r.red;
        totals.yellow += r.yellow;
        totals.green += r.green;
        totals.evidence += r.evidence_cnt;
        const d = byDate.get(r.stat_date) ?? { scans: 0, red: 0, yellow: 0, green: 0 };
        d.scans += r.scans;
        d.red += r.red;
        d.yellow += r.yellow;
        d.green += r.green;
        byDate.set(r.stat_date, d);
        const p = byProv.get(r.province_code) ?? { scans: 0, red: 0 };
        p.scans += r.scans;
        p.red += r.red;
        byProv.set(r.province_code, p);
      }
      const series: StatsOverview["series"] = [];
      for (let i = days - 1; i >= 0; i--) {
        const date = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
        const d = byDate.get(date) ?? { scans: 0, red: 0, yellow: 0, green: 0 };
        series.push({ date, ...d });
      }
      const byProvince = [...byProv.entries()]
        .map(([code, v]) => ({ provinceCode: code, name: nameOf.get(code) ?? code, ...v }))
        .sort((a, b) => b.scans - a.scans);
      return { days, provinceCode, totals, series, byProvince };
    },

    // ---- 管理端 ----
    async adminLogin(
      password: string,
      ip: string | null,
    ): Promise<{ token: string; csrf: string; expiresAt: string }> {
      const attempt = scryptSync(password, env.APP_SECRET, 32);
      if (!timingSafeEqual(attempt, passwordDigest)) {
        await writeLog("admin.login_failed", "session", { reason: "bad_password" }, ip);
        throw new AppError(ERROR_CODES.UNAUTH, "bad_credentials");
      }
      const token = randomHex(32);
      const csrf = randomHex(16);
      const expiresAt = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
      await repo.insertSession({
        token_hash: sha256Sync(token),
        csrf_token: csrf,
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      });
      await writeLog("admin.login", "session", {}, ip);
      return { token, csrf, expiresAt };
    },

    async adminSession(token: string | null): Promise<{ csrf: string } | null> {
      if (!token) return null;
      const row = await repo.sessionByHash(sha256Sync(token));
      if (!row || row.expires_at < new Date().toISOString()) return null;
      return { csrf: row.csrf_token };
    },

    async adminLogout(token: string | null, ip: string | null): Promise<void> {
      if (token) await repo.deleteSession(sha256Sync(token));
      await writeLog("admin.logout", "session", {}, ip);
    },

    async adminOverview(): Promise<{ counts: Record<string, number>; recentLogs: unknown[] }> {
      const [rules, bases, provinces, samples, logs] = await Promise.all([
        repo.rules(false),
        repo.bases(),
        repo.provinces(),
        repo.samples(),
        repo.logs(1, 10),
      ]);
      return {
        counts: {
          rules: rules.length,
          enabledRules: rules.filter((r) => r.enabled).length,
          bases: bases.length,
          provinces: provinces.length,
          samples: samples.length,
          logs: logs.total,
        },
        recentLogs: logs.list,
      };
    },

    async updateSiteConfig(patch: Partial<SiteConfig>, ip: string | null): Promise<SiteConfig> {
      for (const [key, value] of Object.entries(patch)) {
        if (!(key in CONFIG_DEFAULTS))
          throw new AppError(ERROR_CODES.VALIDATION, "unknown_config_key");
        const stored = typeof value === "boolean" ? String(value) : String(value);
        if (stored.length > 2000) throw new AppError(ERROR_CODES.VALIDATION, "config_too_long");
        await repo.setSiteConfig(key, stored);
      }
      await writeLog("admin.site_config", "site_config", patch, ip);
      return this.siteConfig();
    },

    async createRule(input: Omit<Rule, "id" | "updatedAt">, ip: string | null): Promise<Rule> {
      if (!isPatternValid(input.pattern))
        throw new AppError(ERROR_CODES.VALIDATION, "invalid_pattern");
      if (!LEVELS.includes(input.level))
        throw new AppError(ERROR_CODES.VALIDATION, "invalid_level");
      await assertBasis(input.basisCode);
      const now = new Date().toISOString();
      const row = await repo.insertRule({
        id: crypto.randomUUID(),
        code: input.code,
        level: input.level,
        title: input.title,
        pattern: input.pattern,
        negate: input.negate,
        explain: input.explain,
        tip: input.tip,
        basis_code: input.basisCode,
        sort: input.sort,
        enabled: input.enabled,
        created_at: now,
        updated_at: now,
      });
      if (!row) throw new AppError(ERROR_CODES.INTERNAL, "insert_rule_failed");
      await writeLog(
        "admin.rule_create",
        input.code,
        { title: input.title, level: input.level },
        ip,
      );
      return mapRule(row);
    },

    async updateRule(id: string, patch: Partial<Rule>, ip: string | null): Promise<Rule> {
      if (patch.pattern !== undefined && !isPatternValid(patch.pattern)) {
        throw new AppError(ERROR_CODES.VALIDATION, "invalid_pattern");
      }
      if (patch.level !== undefined && !LEVELS.includes(patch.level)) {
        throw new AppError(ERROR_CODES.VALIDATION, "invalid_level");
      }
      if (patch.basisCode !== undefined) await assertBasis(patch.basisCode);
      const dbPatch: Partial<RuleRow> = { updated_at: new Date().toISOString() };
      if (patch.level !== undefined) dbPatch.level = patch.level;
      if (patch.title !== undefined) dbPatch.title = patch.title;
      if (patch.pattern !== undefined) dbPatch.pattern = patch.pattern;
      if (patch.negate !== undefined) dbPatch.negate = patch.negate;
      if (patch.explain !== undefined) dbPatch.explain = patch.explain;
      if (patch.tip !== undefined) dbPatch.tip = patch.tip;
      if (patch.basisCode !== undefined) dbPatch.basis_code = patch.basisCode;
      if (patch.sort !== undefined) dbPatch.sort = patch.sort;
      if (patch.enabled !== undefined) dbPatch.enabled = patch.enabled;
      const row = await repo.updateRule(id, dbPatch);
      if (!row) throw new AppError(ERROR_CODES.NOT_FOUND, "rule_not_found");
      await writeLog("admin.rule_update", row.code, patch, ip);
      return mapRule(row);
    },

    async updatePolicy(id: string, patch: Partial<Policy>, ip: string | null): Promise<Policy> {
      if (patch.status !== undefined && !STATUSES.includes(patch.status)) {
        throw new AppError(ERROR_CODES.VALIDATION, "invalid_status");
      }
      const row = await repo.updatePolicy(id, {
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.issuer !== undefined ? { issuer: patch.issuer } : {}),
        ...(patch.publishedAt !== undefined ? { published_at: patch.publishedAt } : {}),
        ...(patch.url !== undefined ? { url: patch.url } : {}),
        ...(patch.summary !== undefined ? { summary: patch.summary } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.sort !== undefined ? { sort: patch.sort } : {}),
        updated_at: new Date().toISOString(),
      });
      if (!row) throw new AppError(ERROR_CODES.NOT_FOUND, "policy_not_found");
      await writeLog("admin.policy_update", id, patch, ip);
      return {
        id: row.id,
        provinceCode: row.province_code,
        category: row.category,
        title: row.title,
        issuer: row.issuer,
        publishedAt: row.published_at,
        url: row.url,
        summary: row.summary,
        status: row.status as Policy["status"],
        sort: row.sort,
      };
    },

    async updateSample(id: string, patch: Partial<JdSample>, ip: string | null): Promise<JdSample> {
      const row = await repo.updateSample(id, {
        ...(patch.industry !== undefined ? { industry: patch.industry } : {}),
        ...(patch.companySize !== undefined ? { company_size: patch.companySize } : {}),
        ...(patch.text !== undefined ? { jd_text: patch.text } : {}),
        ...(patch.level !== undefined ? { level: patch.level } : {}),
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
        ...(patch.sort !== undefined ? { sort: patch.sort } : {}),
        updated_at: new Date().toISOString(),
      });
      if (!row) throw new AppError(ERROR_CODES.NOT_FOUND, "sample_not_found");
      await writeLog("admin.sample_update", id, { enabled: row.enabled, level: row.level }, ip);
      return {
        id: row.id,
        provinceCode: row.province_code,
        industry: row.industry,
        companySize: row.company_size,
        text: row.jd_text,
        level: row.level as JdSample["level"],
        enabled: row.enabled,
        sort: row.sort,
      };
    },

    async updateStatsRow(row: StatsRow, ip: string | null): Promise<StatsRow> {
      const existing = await repo.statsRow(row.stat_date, row.province_code);
      if (existing) await repo.updateStats(row);
      else await repo.upsertStats(row);
      await writeLog("admin.stats_update", `${row.stat_date}/${row.province_code}`, row, ip);
      return row;
    },

    async restoreSeed(ip: string | null): Promise<{ restored: string[] }> {
      const seed = buildSeed(new Date());
      const tables = [
        ["site_config", "key", seed.site_config],
        ["rules", "code", seed.rules],
        ["legal_bases", "code", seed.legal_bases],
        ["provinces", "code", seed.provinces],
        ["province_policies", "id", seed.province_policies],
        ["jd_samples", "id", seed.jd_samples],
        ["stats_daily", "stat_date", seed.stats_daily],
      ] as const;
      for (const [table, keyCol] of tables) {
        await repo.clearTable(table, keyCol);
      }
      for (const [table, , rows] of tables) {
        await repo.insertMany(table, rows as unknown as Record<string, unknown>[]);
      }
      await writeLog("admin.restore_seed", "seed", { tables: tables.map((t) => t[0]) }, ip);
      return { restored: tables.map((t) => t[0]) };
    },

    async logs(page: number, pageSize: number) {
      return repo.logs(page, pageSize);
    },
  };
}

export type Services = ReturnType<typeof createServices>;
