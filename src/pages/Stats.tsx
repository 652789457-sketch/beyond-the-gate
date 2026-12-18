import { lazy, Suspense, useState } from "react";
import { useRegions, useSite, useStats } from "@/lib/queries";
import { useAppState } from "@/state/app-state";
import { useCountUp, useInView } from "@/hooks/motion";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import { Reveal } from "@/components/Reveal";
import { ErrorState, LoadingBlock, Skeleton } from "@/components/StateBlocks";
import { formatNumber } from "@/lib/format";

const StatsCharts = lazy(() => import("@/components/StatsCharts"));

function TotalCard({ value, label, color }: { value: number; label: string; color: string }) {
  const { ref, inView } = useInView<HTMLParagraphElement>();
  const shown = useCountUp(value, 800, inView);
  return (
    <div className="glass rounded-2xl p-5">
      <p ref={ref} className="tnum text-3xl font-bold" style={{ color }}>
        {formatNumber(shown)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

export default function Stats() {
  const [days, setDays] = useState(14);
  const { prefs } = useAppState();
  const [province, setProvince] = useState<string | null>(prefs?.provinceCode ?? null);
  const regions = useRegions();
  const site = useSite();
  const stats = useStats(days, province);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Reveal>
        <h1 className="grad-title text-3xl font-bold">数据看板</h1>
        <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
          匿名扫描的脱敏聚合：只统计次数与级别分布，不含任何 JD 原文与企业标识。
        </p>
      </Reveal>

      <Reveal stagger={60}>
        <div className="mt-6 flex flex-wrap items-end gap-3">
          <div role="group" aria-label="时间范围" className="flex gap-2">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className="min-h-11 rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
                style={{
                  borderColor: days === d ? "var(--brand-1)" : "var(--line)",
                  color: days === d ? "var(--brand-1)" : "var(--text-2)",
                  background:
                    days === d
                      ? "color-mix(in srgb, var(--brand-1) 12%, transparent)"
                      : "transparent",
                }}
              >
                近 {d} 天
              </button>
            ))}
          </div>
          <div className="min-w-56 flex-1 sm:max-w-72">
            <ProvinceSelect
              provinces={regions.data ?? []}
              value={province}
              onChange={setProvince}
              compact
            />
          </div>
        </div>
      </Reveal>

      {stats.isLoading ? (
        <LoadingBlock />
      ) : stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => stats.refetch()} />
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Reveal>
              <TotalCard value={stats.data!.totals.scans} label="扫描总数" color="var(--brand-1)" />
            </Reveal>
            <Reveal stagger={60}>
              <TotalCard value={stats.data!.totals.red} label="涉嫌违法命中" color="var(--red)" />
            </Reveal>
            <Reveal stagger={120}>
              <TotalCard
                value={stats.data!.totals.yellow}
                label="政策禁止命中"
                color="var(--yellow)"
              />
            </Reveal>
            <Reveal stagger={180}>
              <TotalCard
                value={stats.data!.totals.green}
                label="合理要求命中"
                color="var(--green)"
              />
            </Reveal>
            <Reveal stagger={240}>
              <TotalCard value={stats.data!.totals.evidence} label="匿名留证" color="var(--gold)" />
            </Reveal>
          </div>
          <div className="mt-6">
            <Suspense
              fallback={
                <div className="grid gap-6 lg:grid-cols-2">
                  <Skeleton className="h-80" />
                  <Skeleton className="h-80" />
                </div>
              }
            >
              <StatsCharts data={stats.data!} />
            </Suspense>
          </div>
        </>
      )}

      <Reveal>
        <section
          className="glass mt-8 rounded-2xl border-l-4 p-5"
          style={{ borderLeftColor: "var(--gold)" }}
        >
          <h2 className="font-semibold" style={{ color: "var(--gold)" }}>
            口径说明
          </h2>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            {site.data?.statsNote ??
              "按扫描日期与省份脱敏聚合；留证数=生成回执次数。"}
          </p>
        </section>
      </Reveal>
    </div>
  );
}
