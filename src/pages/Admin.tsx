// 后台（不进导航）：单密码登录 + 落库 session + CSRF。
// 保存即写库，前台内容查询 staleTime:0 → 刷新即变。
import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useBases, usePolicies, useRegions, useSite } from "@/lib/queries";
import type { JdSample, Policy, Rule, RuleLevel, SiteConfig } from "@/shared/contracts";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import { ErrorState, LoadingBlock } from "@/components/StateBlocks";
import { formatDateTime } from "@/lib/format";

const CSRF_KEY = "otg.admin.csrf";
const LEVELS: RuleLevel[] = ["red", "yellow", "green", "notice"];
const LEVEL_LABEL: Record<RuleLevel, string> = {
  red: "红 · 涉嫌违法",
  yellow: "黄 · 政策禁止",
  green: "绿 · 合理要求",
  notice: "白 · 待确认",
};

type Overview = { counts: Record<string, number>; recentLogs: LogItem[] };
type LogItem = { id: string; action: string; target: string; created_at: string };

function readCsrf(): string | null {
  try {
    return sessionStorage.getItem(CSRF_KEY);
  } catch {
    return null;
  }
}

// ---- 通用小件 ----
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full min-w-0 rounded-lg border bg-transparent px-3 py-2 text-base outline-none focus:border-[var(--brand-1)]";
const inputStyle = { borderColor: "var(--line)" } as const;

function Hint({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      role="status"
      className="text-sm font-medium"
      style={{ color: ok ? "var(--green)" : "var(--red)" }}
    >
      {ok ? "✓ " : "✕ "}
      {text}
    </p>
  );
}

function useSaver(csrf: string, onUnauthorized: () => void) {
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<{ ok: boolean; text: string } | null>(null);
  const save = useCallback(
    async (fn: () => Promise<unknown>, okText: string) => {
      setBusy(true);
      setHint(null);
      try {
        await fn();
        setHint({ ok: true, text: okText });
      } catch (e) {
        if (e instanceof ApiError && e.code === 40101) {
          onUnauthorized();
          return;
        }
        setHint({ ok: false, text: e instanceof ApiError ? e.message : "保存失败，请重试" });
      } finally {
        setBusy(false);
      }
    },
    [onUnauthorized],
  );
  return { busy, hint, save, csrf };
}

// ---- 文案 ----
function SiteTab({ csrf, onUnauthorized }: { csrf: string; onUnauthorized: () => void }) {
  const site = useSite();
  const qc = useQueryClient();
  const { busy, hint, save } = useSaver(csrf, onUnauthorized);
  const [form, setForm] = useState<SiteConfig | null>(null);
  useEffect(() => {
    if (site.data && !form) setForm({ ...site.data });
  }, [site.data, form]);
  if (site.isLoading || !form) return <LoadingBlock />;
  if (site.isError) return <ErrorState error={site.error} onRetry={() => site.refetch()} />;

  const set = (key: keyof SiteConfig, value: string | boolean) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    await save(async () => {
      await api("/admin/site", { method: "PUT", body: form, admin: true, csrf });
      await qc.invalidateQueries({ queryKey: ["site"] });
    }, "已保存。前台刷新页面即可看到新文案。");
  }

  return (
    <form onSubmit={onSubmit} className="glass space-y-4 rounded-2xl p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hero 主标题">
          <input
            className={inputCls}
            style={inputStyle}
            value={form.heroTitle}
            maxLength={200}
            onChange={(e) => set("heroTitle", e.target.value)}
          />
        </Field>
        <Field label="口号（Slogan）">
          <input
            className={inputCls}
            style={inputStyle}
            value={form.slogan}
            maxLength={200}
            onChange={(e) => set("slogan", e.target.value)}
          />
        </Field>
      </div>
      <Field label="Hero 副标题">
        <textarea
          className={inputCls}
          style={inputStyle}
          rows={2}
          value={form.heroSubtitle}
          maxLength={500}
          onChange={(e) => set("heroSubtitle", e.target.value)}
        />
      </Field>
      <Field label="免责声明（页脚/关于页）">
        <textarea
          className={inputCls}
          style={inputStyle}
          rows={3}
          value={form.disclaimer}
          maxLength={1000}
          onChange={(e) => set("disclaimer", e.target.value)}
        />
      </Field>
      <Field label="隐私说明">
        <textarea
          className={inputCls}
          style={inputStyle}
          rows={2}
          value={form.privacyNote}
          maxLength={1000}
          onChange={(e) => set("privacyNote", e.target.value)}
        />
      </Field>
      <Field label="统计口径说明（看板页）">
        <textarea
          className={inputCls}
          style={inputStyle}
          rows={2}
          value={form.statsNote}
          maxLength={1000}
          onChange={(e) => set("statsNote", e.target.value)}
        />
      </Field>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={form.onboardingEnabled}
          onChange={(e) => set("onboardingEnabled", e.target.checked)}
          className="size-4 accent-[var(--brand-1)]"
        />
        首次访问自动弹出引导
      </label>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "保存中…" : "保存文案"}
        </button>
        {hint && <Hint ok={hint.ok} text={hint.text} />}
      </div>
    </form>
  );
}

// ---- 规则 ----
function RuleEditor({
  rule,
  bases,
  csrf,
  onUnauthorized,
  onDone,
}: {
  rule: Rule | null;
  bases: { code: string; title: string }[];
  csrf: string;
  onUnauthorized: () => void;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const { busy, hint, save } = useSaver(csrf, onUnauthorized);
  const [form, setForm] = useState({
    code: rule?.code ?? "",
    level: (rule?.level ?? "yellow") as RuleLevel,
    title: rule?.title ?? "",
    pattern: rule?.pattern ?? "",
    negate: rule?.negate ?? "",
    explain: rule?.explain ?? "",
    tip: rule?.tip ?? "",
    basisCode: rule?.basisCode ?? "",
    sort: rule?.sort ?? 100,
    enabled: rule?.enabled ?? true,
  });
  const set = (key: keyof typeof form, value: string | number | boolean) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = {
      ...form,
      negate: form.negate.trim() === "" ? null : form.negate,
      basisCode: form.basisCode.trim() === "" ? null : form.basisCode,
      sort: Number(form.sort),
    };
    await save(
      async () => {
        if (rule) {
          const { code: _code, ...patch } = body;
          await api(`/admin/rules/${rule.id}`, { method: "PUT", body: patch, admin: true, csrf });
        } else {
          await api("/admin/rules", { method: "POST", body, admin: true, csrf });
        }
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["rules"] }),
          qc.invalidateQueries({ queryKey: ["admin-rules"] }),
        ]);
        onDone();
      },
      rule ? "规则已更新，前台刷新即生效。" : "规则已创建。",
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-xl border p-4"
      style={{ borderColor: "var(--brand-1)", background: "var(--bg-elev)" }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {!rule && (
          <Field label="规则代码（大写字母/数字/下划线）">
            <input
              className={inputCls}
              style={inputStyle}
              value={form.code}
              required
              pattern="[A-Z0-9_]{2,40}"
              onChange={(e) => set("code", e.target.value)}
            />
          </Field>
        )}
        <Field label="级别">
          <select
            className={inputCls}
            style={inputStyle}
            value={form.level}
            onChange={(e) => set("level", e.target.value)}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="排序">
          <input
            type="number"
            className={inputCls}
            style={inputStyle}
            value={form.sort}
            min={0}
            max={10000}
            onChange={(e) => set("sort", e.target.value)}
          />
        </Field>
      </div>
      <Field label="标题">
        <input
          className={inputCls}
          style={inputStyle}
          value={form.title}
          required
          maxLength={100}
          onChange={(e) => set("title", e.target.value)}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="匹配正则（服务端执行，保存前会校验合法性）">
          <input
            className={`${inputCls} font-mono text-sm`}
            style={inputStyle}
            value={form.pattern}
            required
            maxLength={500}
            onChange={(e) => set("pattern", e.target.value)}
          />
        </Field>
        <Field label="否定正则（可空，如「不|无|无需」）">
          <input
            className={`${inputCls} font-mono text-sm`}
            style={inputStyle}
            value={form.negate}
            maxLength={200}
            onChange={(e) => set("negate", e.target.value)}
          />
        </Field>
      </div>
      <Field label="人话解释">
        <textarea
          className={inputCls}
          style={inputStyle}
          rows={2}
          value={form.explain}
          required
          maxLength={1000}
          onChange={(e) => set("explain", e.target.value)}
        />
      </Field>
      <Field label="回应话术">
        <textarea
          className={inputCls}
          style={inputStyle}
          rows={2}
          value={form.tip}
          maxLength={500}
          onChange={(e) => set("tip", e.target.value)}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="法规依据">
          <select
            className={inputCls}
            style={inputStyle}
            value={form.basisCode}
            onChange={(e) => set("basisCode", e.target.value)}
          >
            <option value="">（无依据）</option>
            {bases.map((b) => (
              <option key={b.code} value={b.code}>
                {b.title}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex min-h-11 items-end gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => set("enabled", e.target.checked)}
            className="size-4 accent-[var(--brand-1)]"
          />
          启用（停用后不再参与扫描）
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "保存中…" : rule ? "保存规则" : "创建规则"}
        </button>
        <button type="button" onClick={onDone} className="btn-ghost">
          取消
        </button>
        {hint && <Hint ok={hint.ok} text={hint.text} />}
      </div>
    </form>
  );
}

function RulesTab({ csrf, onUnauthorized }: { csrf: string; onUnauthorized: () => void }) {
  const rules = useQuery({
    queryKey: ["admin-rules"],
    queryFn: () => api<Rule[]>("/admin/rules", { admin: true, csrf }),
    staleTime: 0,
  });
  const bases = useBases();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  if (rules.isLoading) return <LoadingBlock />;
  if (rules.isError) return <ErrorState error={rules.error} onRetry={() => rules.refetch()} />;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          共 {rules.data!.length} 条（含停用）。改动保存后前台刷新即生效。
        </p>
        <button type="button" className="btn-ghost" onClick={() => setEditing("new")}>
          ＋ 新建规则
        </button>
      </div>
      {editing === "new" && (
        <RuleEditor
          rule={null}
          bases={bases.data ?? []}
          csrf={csrf}
          onUnauthorized={onUnauthorized}
          onDone={() => setEditing(null)}
        />
      )}
      {rules.data!.map((r) => (
        <div key={r.id}>
          {editing === r.id ? (
            <RuleEditor
              rule={r}
              bases={bases.data ?? []}
              csrf={csrf}
              onUnauthorized={onUnauthorized}
              onDone={() => setEditing(null)}
            />
          ) : (
            <div className="glass flex flex-wrap items-center gap-3 rounded-xl px-4 py-3">
              <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.title}</span>
              <span
                className="text-xs"
                style={{
                  color:
                    r.level === "red"
                      ? "var(--red)"
                      : r.level === "yellow"
                        ? "var(--yellow)"
                        : r.level === "green"
                          ? "var(--green)"
                          : "var(--text-2)",
                }}
              >
                {LEVEL_LABEL[r.level]}
              </span>
              <span
                className="text-xs"
                style={{ color: r.enabled ? "var(--green)" : "var(--text-2)" }}
              >
                {r.enabled ? "启用" : "停用"}
              </span>
              <button
                type="button"
                className="btn-ghost min-h-9 px-3 py-1 text-sm"
                onClick={() => setEditing(r.id)}
              >
                编辑
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ---- 政策 ----
function PoliciesTab({ csrf, onUnauthorized }: { csrf: string; onUnauthorized: () => void }) {
  const regions = useRegions();
  const [code, setCode] = useState<string | null>("110000");
  const [page, setPage] = useState(1);
  const policies = usePolicies(code, page);
  const qc = useQueryClient();
  const { busy, hint, save } = useSaver(csrf, onUnauthorized);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Policy>>({});

  function startEdit(p: Policy) {
    setEditing(p.id);
    setForm({ ...p });
  }
  async function submitEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const body = {
      category: form.category,
      title: form.title,
      issuer: form.issuer,
      publishedAt: form.publishedAt || null,
      url: form.url || null,
      summary: form.summary,
      status: form.status,
      sort: Number(form.sort ?? 0),
    };
    await save(async () => {
      await api(`/admin/policies/${editing}`, { method: "PUT", body, admin: true, csrf });
      await qc.invalidateQueries({ queryKey: ["policies"] });
      setEditing(null);
    }, "政策已更新，前台刷新即生效。");
  }

  return (
    <div className="space-y-4">
      <div className="max-w-72">
        <ProvinceSelect
          provinces={regions.data ?? []}
          value={code}
          onChange={(c) => {
            setCode(c);
            setPage(1);
            setEditing(null);
          }}
          allowNational={false}
          compact
        />
      </div>
      {policies.isLoading ? (
        <LoadingBlock />
      ) : policies.isError ? (
        <ErrorState error={policies.error} onRetry={() => policies.refetch()} />
      ) : policies.data!.list.length === 0 ? (
        <p className="text-sm text-muted-foreground">该省份暂无政策条目（前台显示「待补充」）。</p>
      ) : (
        <>
          {policies.data!.list.map((p) =>
            editing === p.id ? (
              <form
                key={p.id}
                onSubmit={submitEdit}
                className="space-y-3 rounded-xl border p-4"
                style={{ borderColor: "var(--brand-1)", background: "var(--bg-elev)" }}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="标题">
                    <input
                      className={inputCls}
                      style={inputStyle}
                      value={form.title ?? ""}
                      required
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    />
                  </Field>
                  <Field label="分类">
                    <input
                      className={inputCls}
                      style={inputStyle}
                      value={form.category ?? ""}
                      required
                      onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    />
                  </Field>
                  <Field label="发布机关">
                    <input
                      className={inputCls}
                      style={inputStyle}
                      value={form.issuer ?? ""}
                      required
                      onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))}
                    />
                  </Field>
                  <Field label="发布日期（YYYY-MM-DD，可空）">
                    <input
                      className={inputCls}
                      style={inputStyle}
                      value={form.publishedAt ?? ""}
                      placeholder="2023-01-01"
                      onChange={(e) => setForm((f) => ({ ...f, publishedAt: e.target.value }))}
                    />
                  </Field>
                  <Field label="官方链接（可空）">
                    <input
                      className={inputCls}
                      style={inputStyle}
                      value={form.url ?? ""}
                      onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                    />
                  </Field>
                  <Field label="核实状态">
                    <select
                      className={inputCls}
                      style={inputStyle}
                      value={form.status ?? "pending"}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, status: e.target.value as Policy["status"] }))
                      }
                    >
                      <option value="verified">已核实</option>
                      <option value="pending">待核实</option>
                      <option value="outdated">已过时</option>
                    </select>
                  </Field>
                </div>
                <Field label="摘要">
                  <textarea
                    className={inputCls}
                    style={inputStyle}
                    rows={2}
                    value={form.summary ?? ""}
                    required
                    onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  />
                </Field>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={busy} className="btn-primary">
                    {busy ? "保存中…" : "保存政策"}
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                    取消
                  </button>
                  {hint && <Hint ok={hint.ok} text={hint.text} />}
                </div>
              </form>
            ) : (
              <div
                key={p.id}
                className="glass flex flex-wrap items-center gap-3 rounded-xl px-4 py-3"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.title}</span>
                <span className="text-xs text-muted-foreground">{p.category}</span>
                <span
                  className="text-xs"
                  style={{ color: p.status === "verified" ? "var(--green)" : "var(--yellow)" }}
                >
                  {p.status === "verified" ? "✓ 已核实" : "! 待核实"}
                </span>
                <button
                  type="button"
                  className="btn-ghost min-h-9 px-3 py-1 text-sm"
                  onClick={() => startEdit(p)}
                >
                  编辑
                </button>
              </div>
            ),
          )}
          {policies.data!.total > policies.data!.pageSize && (
            <div className="flex gap-3">
              <button
                type="button"
                className="btn-ghost"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                上一页
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={page * policies.data!.pageSize >= policies.data!.total}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---- 示例 JD ----
function SamplesTab({ csrf, onUnauthorized }: { csrf: string; onUnauthorized: () => void }) {
  const samples = useQuery({
    queryKey: ["admin-samples"],
    queryFn: () => api<JdSample[]>("/admin/samples", { admin: true, csrf }),
    staleTime: 0,
  });
  const qc = useQueryClient();
  const { busy, hint, save } = useSaver(csrf, onUnauthorized);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<JdSample>>({});

  async function submitEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const body = {
      industry: form.industry,
      companySize: form.companySize,
      text: form.text,
      level: form.level,
      enabled: form.enabled,
      sort: Number(form.sort ?? 0),
    };
    await save(async () => {
      await api(`/admin/samples/${editing}`, { method: "PUT", body, admin: true, csrf });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["samples"] }),
        qc.invalidateQueries({ queryKey: ["admin-samples"] }),
      ]);
      setEditing(null);
    }, "示例已更新，首页刷新即生效。");
  }

  if (samples.isLoading) return <LoadingBlock />;
  if (samples.isError)
    return <ErrorState error={samples.error} onRetry={() => samples.refetch()} />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        共 {samples.data!.length} 条示例（含停用）。示例为改写文本，禁止出现真实企业名。
      </p>
      {samples.data!.map((s) =>
        editing === s.id ? (
          <form
            key={s.id}
            onSubmit={submitEdit}
            className="space-y-3 rounded-xl border p-4"
            style={{ borderColor: "var(--brand-1)", background: "var(--bg-elev)" }}
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="行业">
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.industry ?? ""}
                  required
                  onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
                />
              </Field>
              <Field label="公司规模">
                <input
                  className={inputCls}
                  style={inputStyle}
                  value={form.companySize ?? ""}
                  required
                  onChange={(e) => setForm((f) => ({ ...f, companySize: e.target.value }))}
                />
              </Field>
              <Field label="预期级别">
                <select
                  className={inputCls}
                  style={inputStyle}
                  value={form.level ?? "yellow"}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, level: e.target.value as JdSample["level"] }))
                  }
                >
                  <option value="red">红</option>
                  <option value="yellow">黄</option>
                  <option value="green">绿</option>
                </select>
              </Field>
            </div>
            <Field label="JD 文本（≤8000 字）">
              <textarea
                className={inputCls}
                style={inputStyle}
                rows={4}
                value={form.text ?? ""}
                required
                maxLength={8000}
                onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
              />
            </Field>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.enabled ?? true}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
                className="size-4 accent-[var(--brand-1)]"
              />
              启用（停用后首页不再展示）
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={busy} className="btn-primary">
                {busy ? "保存中…" : "保存示例"}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                取消
              </button>
              {hint && <Hint ok={hint.ok} text={hint.text} />}
            </div>
          </form>
        ) : (
          <div key={s.id} className="glass flex flex-wrap items-center gap-3 rounded-xl px-4 py-3">
            <span className="text-xs text-muted-foreground">
              {s.industry} · {s.companySize}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm">{s.text}</span>
            <span
              className="text-xs"
              style={{ color: s.enabled ? "var(--green)" : "var(--text-2)" }}
            >
              {s.enabled ? "启用" : "停用"}
            </span>
            <button
              type="button"
              className="btn-ghost min-h-9 px-3 py-1 text-sm"
              onClick={() => {
                setEditing(s.id);
                setForm({ ...s });
              }}
            >
              编辑
            </button>
          </div>
        ),
      )}
    </div>
  );
}

// ---- 统计 ----
function StatsTab({ csrf, onUnauthorized }: { csrf: string; onUnauthorized: () => void }) {
  const regions = useRegions();
  const qc = useQueryClient();
  const { busy, hint, save } = useSaver(csrf, onUnauthorized);
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    stat_date: today,
    province_code: "110000",
    scans: 0,
    red: 0,
    yellow: 0,
    green: 0,
    evidence_cnt: 0,
  });
  const setNum = (key: "scans" | "red" | "yellow" | "green" | "evidence_cnt", v: string) =>
    setForm((f) => ({ ...f, [key]: Math.max(0, Math.floor(Number(v) || 0)) }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await save(async () => {
      await api("/admin/stats", { method: "PUT", body: form, admin: true, csrf });
      await qc.invalidateQueries({ queryKey: ["stats"] });
    }, "统计行已写入（upsert）。看板刷新即生效。");
  }

  return (
    <form onSubmit={onSubmit} className="glass max-w-2xl space-y-4 rounded-2xl p-5">
      <p className="text-sm text-muted-foreground">
        看板只读 stats_daily 聚合表。这里按「日期 ×
        省份」写入一行（存在则覆盖）——现场改一个数字，看板立刻变。
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="日期">
          <input
            type="date"
            className={inputCls}
            style={inputStyle}
            value={form.stat_date}
            required
            onChange={(e) => setForm((f) => ({ ...f, stat_date: e.target.value }))}
          />
        </Field>
        <Field label="省份">
          <ProvinceSelect
            provinces={regions.data ?? []}
            value={form.province_code}
            onChange={(c) => setForm((f) => ({ ...f, province_code: c ?? "110000" }))}
            allowNational={false}
            compact
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {(["scans", "red", "yellow", "green", "evidence_cnt"] as const).map((k) => (
          <Field
            key={k}
            label={{ scans: "扫描", red: "红", yellow: "黄", green: "绿", evidence_cnt: "留证" }[k]}
          >
            <input
              type="number"
              min={0}
              max={1000000}
              className={`${inputCls} tnum`}
              style={inputStyle}
              value={form[k]}
              onChange={(e) => setNum(k, e.target.value)}
            />
          </Field>
        ))}
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="btn-primary">
          {busy ? "写入中…" : "写入统计行"}
        </button>
        {hint && <Hint ok={hint.ok} text={hint.text} />}
      </div>
    </form>
  );
}

// ---- 日志 ----
function LogsTab({ csrf }: { csrf: string }) {
  const [page, setPage] = useState(1);
  const logs = useQuery({
    queryKey: ["admin-logs", page],
    queryFn: () =>
      api<{ list: LogItem[]; total: number; page: number; pageSize: number }>(
        `/admin/logs?page=${page}&pageSize=20`,
        { admin: true, csrf },
      ),
    staleTime: 0,
  });
  if (logs.isLoading) return <LoadingBlock />;
  if (logs.isError) return <ErrorState error={logs.error} onRetry={() => logs.refetch()} />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        共 {logs.data!.total} 条审计记录（手机号/证件号/邮箱已打码，不记录 JD 原文）。
      </p>
      <div className="glass overflow-hidden rounded-xl">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr
                className="text-left text-xs text-muted-foreground"
                style={{ background: "var(--bg-elev)" }}
              >
                <th className="px-4 py-2 font-medium">时间</th>
                <th className="px-4 py-2 font-medium">动作</th>
                <th className="px-4 py-2 font-medium">对象</th>
              </tr>
            </thead>
            <tbody>
              {logs.data!.list.map((l) => (
                <tr key={l.id} className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td className="tnum whitespace-nowrap px-4 py-2 text-muted-foreground">
                    {formatDateTime(l.created_at)}
                  </td>
                  <td className="px-4 py-2 font-mono text-xs">{l.action}</td>
                  <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{l.target}</td>
                </tr>
              ))}
              {logs.data!.list.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-muted-foreground">
                    暂无日志
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {logs.data!.total > 20 && (
        <div className="flex gap-3">
          <button
            type="button"
            className="btn-ghost"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            上一页
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={page * 20 >= logs.data!.total}
            onClick={() => setPage((p) => p + 1)}
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}

// ---- 恢复种子 ----
function RestoreTab({ csrf, onUnauthorized }: { csrf: string; onUnauthorized: () => void }) {
  const qc = useQueryClient();
  const { busy, hint, save } = useSaver(csrf, onUnauthorized);
  const [confirmed, setConfirmed] = useState(false);
  async function restore() {
    await save(async () => {
      const res = await api<{ restored: string[] }>("/admin/restore-seed", {
        method: "POST",
        admin: true,
        csrf,
      });
      await qc.invalidateQueries();
      return res;
    }, "种子数据已恢复（7 张内容表）。扫描/留证/日志不受影响。");
    setConfirmed(false);
  }
  return (
    <div
      className="glass max-w-2xl space-y-4 rounded-2xl border-l-4 p-5"
      style={{ borderLeftColor: "var(--red)" }}
    >
      <h3 className="font-semibold" style={{ color: "var(--red)" }}>
        一键恢复初始内容
      </h3>
      <p className="text-sm leading-relaxed text-muted-foreground">
        清空并重写 7 张内容表：站点文案、规则、法律依据、省份、分省政策、示例 JD、14 天统计。 与种子
        migration 使用同一份数据，可重复执行。用户扫描记录、留证与审计日志不受影响。
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="size-4 accent-[var(--red)]"
        />
        我确认要覆盖当前全部内容数据
      </label>
      <div className="flex items-center gap-4">
        <button
          type="button"
          disabled={!confirmed || busy}
          onClick={restore}
          className="btn-primary"
          style={{ background: "var(--red)", color: "#fff" }}
        >
          {busy ? "恢复中…" : "恢复种子数据"}
        </button>
        {hint && <Hint ok={hint.ok} text={hint.text} />}
      </div>
    </div>
  );
}

// ---- 主组件 ----
const TABS = ["文案", "规则", "政策", "示例", "统计", "日志", "恢复种子"] as const;
type Tab = (typeof TABS)[number];

export default function Admin() {
  const [phase, setPhase] = useState<"checking" | "login" | "ready">("checking");
  const [csrf, setCsrf] = useState<string | null>(readCsrf);
  const [password, setPassword] = useState("");
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [tab, setTab] = useState<Tab>("文案");
  const [overview, setOverview] = useState<Overview | null>(null);

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem(CSRF_KEY);
    } catch {
      /* ignore */
    }
    setCsrf(null);
    setOverview(null);
    setPhase("login");
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      const token = readCsrf();
      if (!token) {
        setPhase("login");
        return;
      }
      try {
        const data = await api<Overview>("/admin/overview", { admin: true, csrf: token });
        if (!cancelled) {
          setCsrf(token);
          setOverview(data);
          setPhase("ready");
        }
      } catch {
        if (!cancelled) logout();
      }
    }
    check();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  async function login(e: FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginErr(null);
    try {
      const res = await api<{ csrf: string; expiresAt: string }>("/admin/login", {
        method: "POST",
        body: { password },
      });
      sessionStorage.setItem(CSRF_KEY, res.csrf);
      setCsrf(res.csrf);
      setPassword("");
      const data = await api<Overview>("/admin/overview", { admin: true, csrf: res.csrf });
      setOverview(data);
      setPhase("ready");
    } catch (err) {
      // 登录接口的 40101 只可能是密码错误，通用文案「请先登录」会误导。
      setLoginErr(
        err instanceof ApiError
          ? err.code === 40101
            ? "管理密码不正确，请重试"
            : err.message
          : "登录失败，请重试",
      );
    } finally {
      setLoggingIn(false);
    }
  }

  async function doLogout() {
    if (csrf) {
      try {
        await api("/admin/logout", { method: "POST", admin: true, csrf });
      } catch {
        /* 会话可能已过期，直接清本地 */
      }
    }
    logout();
  }

  if (phase === "checking") return <LoadingBlock />;

  if (phase === "login") {
    return (
      <div
        className="mx-auto flex max-w-md items-center px-4"
        style={{ minHeight: "calc(100svh - 200px)" }}
      >
        <form onSubmit={login} className="glass w-full space-y-4 rounded-2xl p-6">
          <h1 className="text-xl font-bold">内容管理后台</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            仅管理员使用。密码由平台 Secrets 注入，不落代码；会话存数据库，12 小时过期。
          </p>
          <Field label="管理密码">
            <input
              type="password"
              className={inputCls}
              style={inputStyle}
              value={password}
              required
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {loginErr && <Hint ok={false} text={loginErr} />}
          <button type="submit" disabled={loggingIn} className="btn-primary w-full">
            {loggingIn ? "登录中…" : "登录"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">内容管理后台</h1>
          {overview && (
            <p className="tnum mt-1 text-xs text-muted-foreground">
              规则 {overview.counts.enabledRules}/{overview.counts.rules} 启用 · 依据{" "}
              {overview.counts.bases} · 省份 {overview.counts.provinces} · 示例{" "}
              {overview.counts.samples} · 日志 {overview.counts.logs}
            </p>
          )}
        </div>
        <button type="button" onClick={doLogout} className="btn-ghost">
          退出登录
        </button>
      </div>

      <div
        role="tablist"
        aria-label="后台功能"
        className="scrollbar-thin mt-6 flex gap-2 overflow-x-auto pb-1"
      >
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className="min-h-11 shrink-0 rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
            style={{
              borderColor: tab === t ? "var(--brand-1)" : "var(--line)",
              color: tab === t ? "var(--brand-1)" : "var(--text-2)",
              background:
                tab === t ? "color-mix(in srgb, var(--brand-1) 12%, transparent)" : "transparent",
            }}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-5" role="tabpanel">
        {csrf && tab === "文案" && <SiteTab csrf={csrf} onUnauthorized={logout} />}
        {csrf && tab === "规则" && <RulesTab csrf={csrf} onUnauthorized={logout} />}
        {csrf && tab === "政策" && <PoliciesTab csrf={csrf} onUnauthorized={logout} />}
        {csrf && tab === "示例" && <SamplesTab csrf={csrf} onUnauthorized={logout} />}
        {csrf && tab === "统计" && <StatsTab csrf={csrf} onUnauthorized={logout} />}
        {csrf && tab === "日志" && <LogsTab csrf={csrf} />}
        {csrf && tab === "恢复种子" && <RestoreTab csrf={csrf} onUnauthorized={logout} />}
      </div>
    </div>
  );
}
