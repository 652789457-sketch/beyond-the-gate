import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { RuleLevel } from "@/shared/contracts";
import { useBases, useRules } from "@/lib/queries";
import { LevelBadge } from "@/components/LevelBadge";
import { Reveal } from "@/components/Reveal";
import { ErrorState, LoadingBlock } from "@/components/StateBlocks";
import { LEVEL_META } from "@/lib/format";

const FILTERS: { key: RuleLevel | "all"; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "red", label: "涉嫌违法" },
  { key: "yellow", label: "政策禁止" },
  { key: "green", label: "合理要求" },
  { key: "notice", label: "待确认" },
];

export default function Rules() {
  const rules = useRules();
  const bases = useBases();
  const [filter, setFilter] = useState<RuleLevel | "all">("all");

  const list = useMemo(
    () => (rules.data ?? []).filter((r) => filter === "all" || r.level === filter),
    [rules.data, filter],
  );

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <Reveal>
        <h1 className="grad-title text-3xl font-bold">公开规则库</h1>
        <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
          透明度是卖点：判定用的每一条规则都公开在这里——正则、人话解释、回应话术、法规依据。
          你可以逐条复核，也可以在后台热改后回到这里看变化。否定词（"不限""不要求"）命中自动排除。
        </p>
      </Reveal>

      <Reveal stagger={60}>
        <div role="group" aria-label="按级别筛选" className="mt-6 flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            const color = f.key === "all" ? "var(--brand-1)" : LEVEL_META[f.key].color;
            const count =
              f.key === "all"
                ? (rules.data?.length ?? 0)
                : (rules.data?.filter((r) => r.level === f.key).length ?? 0);
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.key)}
                className="min-h-11 rounded-full border px-4 py-2 text-sm font-medium transition-colors"
                style={{
                  borderColor: active ? color : "var(--line)",
                  color: active ? color : "var(--text-2)",
                  background: active
                    ? `color-mix(in srgb, ${color} 12%, transparent)`
                    : "transparent",
                }}
              >
                {f.label} <span className="tnum opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </Reveal>

      {rules.isLoading ? (
        <LoadingBlock />
      ) : rules.isError ? (
        <ErrorState error={rules.error} onRetry={() => rules.refetch()} />
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {list.map((r, i) => {
            const basis = bases.data?.find((b) => b.code === r.basisCode);
            return (
              <Reveal key={r.id} stagger={Math.min(i, 5) * 60}>
                <article className="glass flex h-full flex-col gap-3 rounded-2xl p-5 transition-all duration-200 hover:-translate-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold">{r.title}</h2>
                    <LevelBadge level={r.level} size="sm" />
                  </div>
                  <code
                    className="scrollbar-thin block overflow-x-auto rounded-lg border px-3 py-2 font-mono text-xs"
                    style={{
                      borderColor: "var(--line)",
                      background: "color-mix(in srgb, var(--bg-base) 60%, transparent)",
                      color: "var(--brand-1)",
                    }}
                  >
                    {r.pattern}
                  </code>
                  {r.negate && (
                    <p className="text-xs text-muted-foreground">
                      否定排除：<code className="font-mono">{r.negate}</code>（命中点前 6
                      字内出现即跳过）
                    </p>
                  )}
                  <p className="text-sm leading-relaxed text-muted-foreground">{r.explain}</p>
                  <p
                    className="rounded-lg border-l-2 pl-3 text-sm text-muted-foreground"
                    style={{ borderColor: LEVEL_META[r.level].color }}
                  >
                    {r.tip}
                  </p>
                  {basis ? (
                    <p className="mt-auto text-xs text-muted-foreground">
                      依据：
                      <span style={{ color: "var(--brand-1)" }}>{basis.title}</span>
                      {basis.docNo ? `（${basis.docNo}）` : ""} ·{" "}
                      {basis.status === "verified" ? `已核实 ${basis.verifiedAt}` : "待核实"}
                      {basis.url && (
                        <>
                          {" · "}
                          <a
                            href={basis.url}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="underline-offset-2 hover:underline"
                            style={{ color: "var(--brand-1)" }}
                          >
                            原文 ↗
                          </a>
                        </>
                      )}
                    </p>
                  ) : (
                    <p className="mt-auto text-xs text-muted-foreground">
                      依据：无（合理要求 / 提示类，不下法律结论）
                    </p>
                  )}
                </article>
              </Reveal>
            );
          })}
        </div>
      )}

      <Reveal>
        <p className="glass mt-8 rounded-xl p-4 text-sm text-muted-foreground">
          觉得某条规则判错了？规则与依据都在数据库里，欢迎对照
          <Link
            to="/policy"
            className="mx-1 underline-offset-2 hover:underline"
            style={{ color: "var(--brand-1)" }}
          >
            政策库
          </Link>
          与官方原文复核。判定为线索提示，不构成法律意见。
        </p>
      </Reveal>
    </div>
  );
}
