// 数据访问层：唯一允许接触 DB client 的模块。
// client 契约与平台注入 SDK（postgrest 风格）一致；本地 fixture 实现同一接口。
export type TableName =
  | "site_config"
  | "rules"
  | "legal_bases"
  | "provinces"
  | "province_policies"
  | "jd_samples"
  | "stats_daily"
  | "scans"
  | "evidence"
  | "admin_logs"
  | "admin_sessions";

export interface QueryError {
  code: string;
  status: number;
}

export interface QueryResult<T> {
  data: T[] | null;
  error: QueryError | null;
}

export interface Builder<T> extends PromiseLike<QueryResult<T>> {
  select(cols?: string): Builder<T>;
  eq(col: string, val: unknown): Builder<T>;
  neq(col: string, val: unknown): Builder<T>;
  gte(col: string, val: unknown): Builder<T>;
  lte(col: string, val: unknown): Builder<T>;
  order(col: string, opts?: { ascending?: boolean }): Builder<T>;
  limit(n: number): Builder<T>;
  insert(values: Partial<T> | Partial<T>[]): Builder<T>;
  insertIfAbsent(
    values: Partial<T> | Partial<T>[],
    opts: { onConflict: string },
  ): { select(cols?: string): PromiseLike<QueryResult<T>> };
  update(values: Partial<T>): Builder<T>;
  delete(): Builder<T>;
}

export interface DbClient {
  from<T>(table: TableName): Builder<T>;
}

export interface SiteConfigRow {
  key: string;
  value: string;
  remark: string | null;
  updated_at: string;
}
export interface RuleRow {
  id: string;
  code: string;
  level: string;
  title: string;
  pattern: string;
  negate: string | null;
  explain: string;
  tip: string;
  basis_code: string | null;
  sort: number;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}
export interface LegalBasisRow {
  code: string;
  title: string;
  issuer: string;
  doc_no: string | null;
  published_at: string | null;
  article: string | null;
  url: string | null;
  verified_at: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}
export interface ProvinceRow {
  code: string;
  name: string;
  short_name: string;
  region: string;
  note: string | null;
}
export interface PolicyRow {
  id: string;
  province_code: string;
  category: string;
  title: string;
  issuer: string;
  published_at: string | null;
  url: string | null;
  summary: string;
  status: string;
  sort: number;
  created_at: string;
  updated_at: string;
}
export interface SampleRow {
  id: string;
  province_code: string | null;
  industry: string;
  company_size: string;
  jd_text: string;
  level: string;
  expect_json: unknown;
  enabled: boolean;
  sort: number;
  created_at: string;
  updated_at: string;
}
export interface StatsRow {
  stat_date: string;
  province_code: string;
  scans: number;
  red: number;
  yellow: number;
  green: number;
  evidence_cnt: number;
}
export interface ScanRow {
  id: string;
  anon_id: string;
  province_code: string | null;
  text_hash: string;
  result_json: unknown;
  created_at: string;
}
export interface EvidenceRow {
  id: string;
  anon_id: string;
  scan_id: string;
  content_hash: string;
  code: string;
  created_at: string;
}
export interface AdminLogRow {
  id: string;
  action: string;
  target: string;
  payload: unknown;
  ip_hash: string | null;
  created_at: string;
}
export interface AdminSessionRow {
  token_hash: string;
  csrf_token: string;
  expires_at: string;
  created_at: string;
}

export class RepoError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

export function unwrap<T>(result: QueryResult<T>): T[] {
  if (result.error) throw new RepoError(50001, result.error.code);
  return result.data ?? [];
}

export function createRepo(db: DbClient) {
  return {
    async siteConfig(): Promise<SiteConfigRow[]> {
      return unwrap(await db.from<SiteConfigRow>("site_config").select("*"));
    },
    async setSiteConfig(key: string, value: string): Promise<void> {
      unwrap(
        await db
          .from<SiteConfigRow>("site_config")
          .update({ value, updated_at: new Date().toISOString() })
          .eq("key", key),
      );
    },
    async rules(enabledOnly: boolean): Promise<RuleRow[]> {
      const q = db.from<RuleRow>("rules").select("*").order("sort", { ascending: true });
      return unwrap(enabledOnly ? await q.eq("enabled", true) : await q);
    },
    async bases(): Promise<LegalBasisRow[]> {
      return unwrap(await db.from<LegalBasisRow>("legal_bases").select("*"));
    },
    async provinces(): Promise<ProvinceRow[]> {
      return unwrap(await db.from<ProvinceRow>("provinces").select("*").order("code"));
    },
    async policies(
      provinceCode: string,
      page: number,
      pageSize: number,
    ): Promise<{ list: PolicyRow[]; total: number }> {
      const all = unwrap(
        await db
          .from<PolicyRow>("province_policies")
          .select("*")
          .eq("province_code", provinceCode)
          .order("sort", { ascending: true }),
      );
      return { list: all.slice((page - 1) * pageSize, page * pageSize), total: all.length };
    },
    async samples(): Promise<SampleRow[]> {
      return unwrap(
        await db.from<SampleRow>("jd_samples").select("*").eq("enabled", true).order("sort"),
      );
    },
    async allSamples(): Promise<SampleRow[]> {
      return unwrap(await db.from<SampleRow>("jd_samples").select("*").order("sort"));
    },
    async sampleById(id: string): Promise<SampleRow | null> {
      const rows = unwrap(await db.from<SampleRow>("jd_samples").select("*").eq("id", id).limit(1));
      return rows[0] ?? null;
    },
    async insertScan(row: Omit<ScanRow, "created_at">): Promise<ScanRow> {
      const rows = unwrap(await db.from<ScanRow>("scans").insert(row).select("*"));
      if (!rows[0]) throw new RepoError(50001, "insert_scan_failed");
      return rows[0];
    },
    async scanById(id: string, anonId: string): Promise<ScanRow | null> {
      const rows = unwrap(
        await db.from<ScanRow>("scans").select("*").eq("id", id).eq("anon_id", anonId).limit(1),
      );
      return rows[0] ?? null;
    },
    async scansByAnon(anonId: string, limit: number): Promise<ScanRow[]> {
      return unwrap(
        await db
          .from<ScanRow>("scans")
          .select("*")
          .eq("anon_id", anonId)
          .order("created_at", { ascending: false })
          .limit(limit),
      );
    },
    async insertEvidence(row: Omit<EvidenceRow, "created_at">): Promise<EvidenceRow> {
      const rows = unwrap(await db.from<EvidenceRow>("evidence").insert(row).select("*"));
      if (!rows[0]) throw new RepoError(50001, "insert_evidence_failed");
      return rows[0];
    },
    async evidenceByScan(scanId: string, anonId: string): Promise<EvidenceRow | null> {
      const rows = unwrap(
        await db
          .from<EvidenceRow>("evidence")
          .select("*")
          .eq("scan_id", scanId)
          .eq("anon_id", anonId)
          .limit(1),
      );
      return rows[0] ?? null;
    },
    async statsSince(sinceDate: string, provinceCode: string | null): Promise<StatsRow[]> {
      const q = db.from<StatsRow>("stats_daily").select("*").gte("stat_date", sinceDate);
      return unwrap(provinceCode ? await q.eq("province_code", provinceCode) : await q);
    },
    async statsRow(date: string, provinceCode: string): Promise<StatsRow | null> {
      const rows = unwrap(
        await db
          .from<StatsRow>("stats_daily")
          .select("*")
          .eq("stat_date", date)
          .eq("province_code", provinceCode)
          .limit(1),
      );
      return rows[0] ?? null;
    },
    async upsertStats(row: StatsRow): Promise<void> {
      unwrap(
        await db
          .from<StatsRow>("stats_daily")
          .insertIfAbsent(row, { onConflict: "stat_date,province_code" })
          .select("*"),
      );
    },
    async updateStats(row: StatsRow): Promise<void> {
      unwrap(
        await db
          .from<StatsRow>("stats_daily")
          .update(row)
          .eq("stat_date", row.stat_date)
          .eq("province_code", row.province_code),
      );
    },
    async sessionByHash(hash: string): Promise<AdminSessionRow | null> {
      const rows = unwrap(
        await db
          .from<AdminSessionRow>("admin_sessions")
          .select("*")
          .eq("token_hash", hash)
          .limit(1),
      );
      return rows[0] ?? null;
    },
    async insertSession(row: AdminSessionRow): Promise<void> {
      unwrap(await db.from<AdminSessionRow>("admin_sessions").insert(row));
    },
    async deleteSession(hash: string): Promise<void> {
      unwrap(await db.from<AdminSessionRow>("admin_sessions").delete().eq("token_hash", hash));
    },
    async insertLog(row: Omit<AdminLogRow, "created_at">): Promise<void> {
      unwrap(await db.from<AdminLogRow>("admin_logs").insert(row));
    },
    async logs(page: number, pageSize: number): Promise<{ list: AdminLogRow[]; total: number }> {
      const all = unwrap(
        await db
          .from<AdminLogRow>("admin_logs")
          .select("*")
          .order("created_at", { ascending: false }),
      );
      return { list: all.slice((page - 1) * pageSize, page * pageSize), total: all.length };
    },
    async clearTable(table: TableName, keyCol: string): Promise<void> {
      unwrap(await db.from(table).delete().neq(keyCol, ""));
    },
    async insertMany<T>(table: TableName, rows: Partial<T>[]): Promise<void> {
      if (rows.length === 0) return;
      unwrap(await db.from<T>(table).insert(rows));
    },
    async updateRule(id: string, patch: Partial<RuleRow>): Promise<RuleRow | null> {
      const rows = unwrap(await db.from<RuleRow>("rules").update(patch).eq("id", id).select("*"));
      return rows[0] ?? null;
    },
    async insertRule(row: Partial<RuleRow>): Promise<RuleRow | null> {
      const rows = unwrap(await db.from<RuleRow>("rules").insert(row).select("*"));
      return rows[0] ?? null;
    },
    async updatePolicy(id: string, patch: Partial<PolicyRow>): Promise<PolicyRow | null> {
      const rows = unwrap(
        await db.from<PolicyRow>("province_policies").update(patch).eq("id", id).select("*"),
      );
      return rows[0] ?? null;
    },
    async updateSample(id: string, patch: Partial<SampleRow>): Promise<SampleRow | null> {
      const rows = unwrap(
        await db.from<SampleRow>("jd_samples").update(patch).eq("id", id).select("*"),
      );
      return rows[0] ?? null;
    },
    async contentEtag(): Promise<string> {
      const tables: TableName[] = [
        "site_config",
        "rules",
        "province_policies",
        "jd_samples",
        "legal_bases",
      ];
      let max = "";
      for (const table of tables) {
        const rows = unwrap(
          await db
            .from<{ updated_at: string }>(table)
            .select("updated_at")
            .order("updated_at", { ascending: false })
            .limit(1),
        );
        if (rows[0]?.updated_at && rows[0].updated_at > max) max = rows[0].updated_at;
      }
      return max || "seed";
    },
    async ping(): Promise<{ ok: boolean; schemaVersion: string | null }> {
      try {
        unwrap(await db.from<ProvinceRow>("provinces").select("code").limit(1));
        return { ok: true, schemaVersion: "0001_business_schema" };
      } catch {
        return { ok: false, schemaVersion: null };
      }
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
