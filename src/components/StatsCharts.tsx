// 图表独立 chunk：recharts 动态 import，不进首屏 bundle。
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StatsOverview } from "@/shared/contracts";

const AXIS = { stroke: "var(--text-2)", fontSize: 12 };
const GRID = "var(--line)";

function tooltipStyle() {
  return {
    background: "var(--glass-strong)",
    border: "1px solid var(--line)",
    borderRadius: 12,
    color: "var(--text)",
    fontSize: 12,
    boxShadow: "var(--shadow-pop)",
    backdropFilter: "blur(8px)",
  } as const;
}

export default function StatsCharts({ data }: { data: StatsOverview }) {
  const series = data.series.map((s) => ({ ...s, day: s.date.slice(5) }));
  const provinces = data.byProvince.slice(0, 8);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="glass rounded-2xl p-5">
        <h2 className="font-semibold">每日扫描与命中趋势</h2>
        <p className="mt-1 text-xs text-muted-foreground">扫描量（面积）与红/黄/绿命中次数（线）</p>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="gScans" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--brand-bright)" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="var(--brand-bright)" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle()} labelStyle={{ color: "var(--text-2)" }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="scans" name="扫描量" stroke="var(--brand-1)" fill="url(#gScans)" strokeWidth={2} isAnimationActive={false} />
              <Area type="monotone" dataKey="red" name="涉嫌违法" stroke="var(--red)" fill="transparent" strokeWidth={2} isAnimationActive={false} />
              <Area type="monotone" dataKey="yellow" name="政策禁止" stroke="var(--yellow)" fill="transparent" strokeWidth={2} isAnimationActive={false} />
              <Area type="monotone" dataKey="green" name="合理要求" stroke="var(--green)" fill="transparent" strokeWidth={2} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="glass rounded-2xl p-5">
        <h2 className="font-semibold">省份对比（Top 8）</h2>
        <p className="mt-1 text-xs text-muted-foreground">扫描量与涉嫌违法命中次数</p>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={provinces} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle()} labelStyle={{ color: "var(--text-2)" }} cursor={{ fill: "color-mix(in srgb, var(--brand-1) 8%, transparent)" }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="scans" name="扫描量" fill="var(--brand-2)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="red" name="涉嫌违法" fill="var(--red)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}