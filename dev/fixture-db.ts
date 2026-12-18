// 本地 fixture 数据库：实现与平台 SDK 相同的 Builder 契约（内存版）。
// 仅用于本地开发与测试，云端使用平台注入的真实 client。
import type { Builder, DbClient, QueryResult, TableName } from "../functions/repo.ts";
import { buildSeed, type SeedBundle } from "../functions/seed.ts";

type Row = Record<string, unknown>;

const PRIMARY_KEYS: Record<TableName, string[]> = {
  site_config: ["key"],
  rules: ["id"],
  legal_bases: ["code"],
  provinces: ["code"],
  province_policies: ["id"],
  jd_samples: ["id"],
  stats_daily: ["stat_date", "province_code"],
  scans: ["id"],
  evidence: ["id"],
  admin_logs: ["id"],
  admin_sessions: ["token_hash"],
};
const UNIQUE_KEYS: Partial<Record<TableName, string[]>> = {
  rules: ["code"],
  evidence: ["code"],
};
const HAS_CREATED_AT: TableName[] = [
  "rules",
  "legal_bases",
  "province_policies",
  "jd_samples",
  "scans",
  "evidence",
  "admin_logs",
  "admin_sessions",
];

type Filter = (row: Row) => boolean;

class FixtureBuilder implements Builder<Row> {
  private filters: Filter[] = [];
  private orderCol: string | null = null;
  private ascending = true;
  private limitN: number | null = null;
  private cols: string | null = null;
  private mode: "select" | "update" | "delete" | "insert" = "select";
  private updateValues: Row = {};
  private insertValues: Row[] = [];

  private table: TableName;
  private store: Map<TableName, Row[]>;

  constructor(table: TableName, store: Map<TableName, Row[]>) {
    this.table = table;
    this.store = store;
  }

  select(cols?: string): Builder<Row> {
    this.cols = cols ?? "*";
    return this;
  }
  eq(col: string, val: unknown): Builder<Row> {
    this.filters.push((r) => r[col] === val);
    return this;
  }
  neq(col: string, val: unknown): Builder<Row> {
    this.filters.push((r) => r[col] !== val);
    return this;
  }
  gte(col: string, val: unknown): Builder<Row> {
    this.filters.push((r) => (r[col] as string | number) >= (val as string | number));
    return this;
  }
  lte(col: string, val: unknown): Builder<Row> {
    this.filters.push((r) => (r[col] as string | number) <= (val as string | number));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }): Builder<Row> {
    this.orderCol = col;
    this.ascending = opts?.ascending ?? true;
    return this;
  }
  limit(n: number): Builder<Row> {
    this.limitN = n;
    return this;
  }
  update(values: Row): Builder<Row> {
    this.mode = "update";
    this.updateValues = values;
    return this;
  }
  delete(): Builder<Row> {
    this.mode = "delete";
    return this;
  }

  private matches(): Row[] {
    const rows = (this.store.get(this.table) ?? []).filter((r) => this.filters.every((f) => f(r)));
    if (this.orderCol) {
      const col = this.orderCol;
      const dir = this.ascending ? 1 : -1;
      rows.sort((a, b) => {
        const av = a[col] as string | number;
        const bv = b[col] as string | number;
        return av < bv ? -dir : av > bv ? dir : 0;
      });
    }
    return this.limitN !== null ? rows.slice(0, this.limitN) : rows;
  }

  private project(rows: Row[]): Row[] {
    if (!this.cols || this.cols === "*") return rows.map((r) => ({ ...r }));
    const keys = this.cols.split(",").map((s) => s.trim());
    return rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k]])));
  }

  private conflict(row: Row): boolean {
    const rows = this.store.get(this.table) ?? [];
    const pk = PRIMARY_KEYS[this.table];
    const unique = UNIQUE_KEYS[this.table] ?? [];
    return rows.some(
      (r) =>
        pk.every((k) => r[k] === row[k]) ||
        (unique.length > 0 && unique.every((k) => r[k] === row[k])),
    );
  }

  private exec(): QueryResult<Row> {
    const rows = this.store.get(this.table) ?? [];
    if (this.mode === "insert") {
      const inserted: Row[] = [];
      for (const value of this.insertValues) {
        const row: Row = { ...value };
        if (HAS_CREATED_AT.includes(this.table) && row.created_at === undefined) {
          row.created_at = new Date().toISOString();
        }
        if (this.conflict(row)) {
          return { data: null, error: { code: "unique_violation", status: 409 } };
        }
        rows.push(row);
        inserted.push({ ...row });
      }
      this.store.set(this.table, rows);
      return { data: this.project(inserted), error: null };
    }
    if (this.mode === "select") {
      return { data: this.project(this.matches()), error: null };
    }
    if (this.mode === "update") {
      const targets = this.matches();
      for (const t of targets) Object.assign(t, this.updateValues);
      return { data: this.project(targets), error: null };
    }
    const targets = new Set(this.matches());
    const removed = rows.filter((r) => targets.has(r));
    this.store.set(
      this.table,
      rows.filter((r) => !targets.has(r)),
    );
    return { data: removed, error: null };
  }

  then<R1 = QueryResult<Row>, R2 = never>(
    onfulfilled?: ((value: QueryResult<Row>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve()
      .then(() => this.exec())
      .then(onfulfilled, onrejected);
  }

  insert(values: Row | Row[]): Builder<Row> {
    this.mode = "insert";
    this.insertValues = Array.isArray(values) ? values : [values];
    return this;
  }

  insertIfAbsent(
    values: Row | Row[],
    opts: { onConflict: string },
  ): { select(cols?: string): PromiseLike<QueryResult<Row>> } {
    const keys = opts.onConflict.split(",").map((s) => s.trim());
    const list = Array.isArray(values) ? values : [values];
    const run = (): QueryResult<Row> => {
      const rows = this.store.get(this.table) ?? [];
      const inserted: Row[] = [];
      for (const value of list) {
        const row: Row = { ...value };
        if (HAS_CREATED_AT.includes(this.table) && row.created_at === undefined) {
          row.created_at = new Date().toISOString();
        }
        const exists = rows.some((r) => keys.every((k) => r[k] === row[k]));
        if (exists) continue;
        rows.push(row);
        inserted.push({ ...row });
      }
      this.store.set(this.table, rows);
      return { data: inserted, error: null };
    };
    return {
      select: () => Promise.resolve().then(run),
    };
  }
}

export function createFixtureDb(seed: SeedBundle = buildSeed(new Date())): DbClient {
  const store = new Map<TableName, Row[]>();
  for (const [table, rows] of Object.entries(seed)) {
    store.set(
      table as TableName,
      (rows as Row[]).map((r) => ({ ...r })),
    );
  }
  for (const table of ["scans", "evidence", "admin_logs", "admin_sessions"] as TableName[]) {
    if (!store.has(table)) store.set(table, []);
  }
  return {
    from<T>(table: TableName): Builder<T> {
      return new FixtureBuilder(table, store) as unknown as Builder<T>;
    },
  };
}
