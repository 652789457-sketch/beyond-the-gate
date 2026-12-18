import { Link, useNavigate } from "react-router-dom";
import { useSamples, useSite, useStats } from "@/lib/queries";
import { useCountUp, useInView } from "@/hooks/motion";
import { Reveal } from "@/components/Reveal";
import { PhotoImage } from "@/components/PhotoImage";
import { LevelBadge } from "@/components/LevelBadge";
import { ErrorState, Skeleton } from "@/components/StateBlocks";
import { formatNumber } from "@/lib/format";
import heroImg from "@/assets/images/hero.webp";

function StatNumber({ value, label, color }: { value: number; label: string; color: string }) {
  const { ref, inView } = useInView<HTMLSpanElement>();
  const shown = useCountUp(value, 800, inView);
  return (
    <div className="flex flex-col items-center gap-1 px-4 py-3">
      <span
        ref={ref}
        className="tnum inline-block min-w-[6ch] text-center text-2xl font-bold sm:text-3xl"
        style={{ color }}
      >
        {formatNumber(shown)}
      </span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

const ENTRIES = [
  {
    to: "/scan",
    icon: "◎",
    title: "雷达扫描",
    desc: "粘贴 JD，30 秒拆出第一学历、985/211、年龄、性别等门槛条款。",
    tint: "var(--brand-bright)",
  },
  {
    to: "/rules",
    icon: "▤",
    title: "公开规则库",
    desc: "25 条判定规则全部公开：正则、解释、回应话术、法规依据，可逐条复核。",
    tint: "var(--accent-mint)",
  },
  {
    to: "/policy",
    icon: "§",
    title: "分省政策库",
    desc: "34 个省级行政区入口，国家法律与地方政策索引，附官方链接与核实状态。",
    tint: "var(--brand-2)",
  },
];

const STEPS = [
  { n: "01", title: "粘贴 JD", desc: "无需注册。原文只在本机参与扫描，服务器只收哈希与结果。" },
  {
    n: "02",
    title: "规则引擎分级",
    desc: "红=涉嫌违法、黄=政策禁止、绿=合理、白=待确认；否定词自动排除。",
  },
  {
    n: "03",
    title: "依据与留证",
    desc: "每条命中挂法规依据与回应话术；一键生成哈希回执，匿名可复查。",
  },
];

export default function Home() {
  const site = useSite();
  const stats = useStats(14, null);
  const samples = useSamples();
  const navigate = useNavigate();

  const heroTitle = site.data?.heroTitle ?? "把招聘门槛，拆给你看";
  const heroSubtitle =
    site.data?.heroSubtitle ?? "粘贴一段招聘 JD，识别涉嫌歧视条款，附法规依据与匿名留证。";
  const slogan = site.data?.slogan ?? "别人用 AI 帮你过筛，我们用 AI 拆筛。";

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      {/* Hero：文字在左，实拍图在右；浅色玻璃底衬保证图注对比度 */}
      <section className="grid items-center gap-8 pt-10 pb-14 md:grid-cols-[1.05fr_1fr] md:pt-16">
        <Reveal>
          <p
            className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
            style={{
              borderColor: "color-mix(in srgb, var(--brand-1) 40%, transparent)",
              color: "var(--brand-1)",
            }}
          >
            <span aria-hidden="true">◈</span> {slogan}
          </p>
          <h1 className="grad-title mt-4 text-4xl font-bold leading-tight tracking-tight text-balance sm:text-5xl">
            {heroTitle}
          </h1>
          <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-muted-foreground">
            {heroSubtitle}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/scan"
              className="min-h-11 rounded-xl px-6 py-3 text-sm font-semibold transition-transform active:scale-[.98]"
              style={{
                background: "linear-gradient(92deg, var(--brand-1), var(--brand-2))",
                color: "var(--site-on-accent)",
                boxShadow: "var(--shadow-cta)",
              }}
            >
              立即扫描一段 JD
            </Link>
            <Link
              to="/rules"
              className="glass min-h-11 rounded-xl px-6 py-3 text-sm font-medium transition-colors hover:border-[var(--brand-1)]"
            >
              查看判定规则
            </Link>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            无需注册 · 不存 JD 原文 · 匿名留证 · 不点名企业
          </p>
        </Reveal>
        {/* Hero 图不做 opacity 入场：LCP 候选元素首帧即全不透明，避免淡入推迟首屏最大内容绘制 */}
        <div className="relative">
          {/* 玻璃相框后的天蓝光晕（仅桌面，静态一次绘制） */}
          <div
            aria-hidden="true"
            className="absolute -inset-5 -z-10 hidden rounded-[36px] opacity-70 blur-2xl md:block"
            style={{
              background:
                "linear-gradient(120deg, color-mix(in srgb, var(--brand-bright) 55%, transparent), color-mix(in srgb, var(--brand-2) 40%, transparent))",
            }}
          />
          <div
            className="relative overflow-hidden rounded-3xl border"
            style={{ borderColor: "var(--line)", boxShadow: "var(--shadow-pop)" }}
          >
            <PhotoImage
              src={heroImg}
              alt="办公场景中两只手相握，象征招聘录用与平等机会"
              width={1200}
              height={800}
              priority
              className="w-full"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(0deg, color-mix(in srgb, var(--bg-elev) 90%, transparent) 0%, color-mix(in srgb, var(--bg-elev) 38%, transparent) 22%, transparent 50%)",
              }}
            />
            <p
              className="absolute top-3 right-3 rounded-full border px-3 py-1 text-xs font-medium"
              style={{
                color: "var(--brand-1)",
                borderColor: "var(--line)",
                background: "var(--glass-strong)",
                backdropFilter: "blur(6px)",
                boxShadow: "var(--sheen)",
              }}
            >
              不存 JD 原文 · 匿名留证
            </p>
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
              <p
                className="rounded-lg border px-2.5 py-1.5 text-xs"
                style={{
                  color: "var(--text)",
                  // 局部玻璃底衬：即使照片此处是纯白，82% 白底也保证 ≥4.5:1
                  background: "var(--glass-strong)",
                  borderColor: "var(--line)",
                  backdropFilter: "blur(6px)",
                  boxShadow: "var(--sheen)",
                }}
              >
                每一次握手，都该发生在能力之后，而非门槛之前。
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 实时数据条 */}
      <Reveal>
        <section aria-label="近 14 天数据概览" className="glass rounded-2xl">
          {!stats.data ? (
            stats.isError ? (
              <div className="p-4">
                <ErrorState error={stats.error} onRetry={() => stats.refetch()} />
              </div>
            ) : (
              // 骨架与真实数据条同高，避免加载完成时整页跳动（CLS）
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-around divide-x divide-[var(--line)]"
              >
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex flex-col items-center gap-1 px-4 py-3">
                    <Skeleton className="h-8 w-16 rounded-md sm:h-9" />
                    <Skeleton className="h-4 w-20 rounded-md" />
                  </div>
                ))}
                <div className="px-4 py-3">
                  <Skeleton className="h-5 w-20 rounded-md" />
                </div>
                <span className="sr-only">加载中…</span>
              </div>
            )
          ) : (
            <div className="flex flex-wrap items-center justify-around divide-x divide-[var(--line)]">
              <StatNumber
                value={stats.data.totals.scans}
                label="近 14 天扫描"
                color="var(--brand-1)"
              />
              <StatNumber value={stats.data.totals.red} label="涉嫌违法命中" color="var(--red)" />
              <StatNumber
                value={stats.data.totals.yellow}
                label="政策禁止命中"
                color="var(--yellow)"
              />
              <StatNumber value={stats.data.totals.evidence} label="匿名留证" color="var(--gold)" />
              <Link
                to="/stats"
                className="px-4 py-3 text-sm underline-offset-4 hover:underline"
                style={{ color: "var(--brand-1)" }}
              >
                完整看板 →
              </Link>
            </div>
          )}
          <p
            className="border-t px-4 py-2 text-xs text-muted-foreground"
            style={{ borderColor: "var(--line)" }}
          >
            {site.data?.statsNote ?? "统计为匿名扫描的脱敏聚合，不含 JD 原文与企业标识。"}
          </p>
        </section>
      </Reveal>

      {/* 三个入口 */}
      <section className="cv-auto mt-14 grid gap-4 md:grid-cols-3">
        {ENTRIES.map((e, i) => (
          <Reveal key={e.to} stagger={i * 60}>
            <Link
              to={e.to}
              className="glass group flex h-full flex-col gap-3 rounded-2xl p-6 transition-all duration-200 hover:-translate-y-1"
              style={{
                background: `linear-gradient(165deg, color-mix(in srgb, ${e.tint} 12%, var(--glass)) 0%, var(--glass) 62%)`,
              }}
            >
              <span aria-hidden="true" className="text-2xl" style={{ color: "var(--brand-1)" }}>
                {e.icon}
              </span>
              <h2 className="text-lg font-semibold">{e.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{e.desc}</p>
              <span
                className="mt-auto text-sm opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                style={{ color: "var(--brand-1)" }}
              >
                进入 →
              </span>
            </Link>
          </Reveal>
        ))}
      </section>

      {/* 工作原理 */}
      <section className="cv-auto mt-16">
        <Reveal>
          <h2 className="text-2xl font-bold">三步拆筛</h2>
          <p className="mt-1 text-sm text-muted-foreground">识别 → 分级 → 留证，全程匿名。</p>
        </Reveal>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} stagger={i * 60}>
              <div className="glass h-full rounded-2xl p-6">
                <span className="tnum grad-title text-3xl font-bold">{s.n}</span>
                <h3 className="mt-2 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 示例 JD 轮播 */}
      <section className="cv-auto mt-16">
        <Reveal>
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">脱敏示例 JD</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                脱敏示例，不含任何企业标识。点一条直接试扫。
              </p>
            </div>
            <Link
              to="/scan"
              className="shrink-0 text-sm underline-offset-4 hover:underline"
              style={{ color: "var(--brand-1)" }}
            >
              自己扫一条 →
            </Link>
          </div>
        </Reveal>
        {!samples.data ? (
          samples.isError ? (
            <ErrorState error={samples.error} onRetry={() => samples.refetch()} />
          ) : (
            // 轮播行固定高度：骨架与真实卡片同高，加载完成不推动下方内容（CLS）
            <div
              role="status"
              aria-live="polite"
              className="scrollbar-thin mt-6 flex h-[240px] gap-4 overflow-x-auto pb-4"
            >
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="glass flex h-full w-72 shrink-0 flex-col gap-3 rounded-2xl p-5 sm:w-80"
                >
                  <Skeleton className="h-5 w-28 rounded-md" />
                  <Skeleton className="h-[91px] w-full rounded-md" />
                  <Skeleton className="mt-auto h-11 w-full rounded-lg" />
                </div>
              ))}
              <span className="sr-only">加载中…</span>
            </div>
          )
        ) : (
          <div className="scrollbar-thin mt-6 flex h-[240px] snap-x snap-mandatory gap-4 overflow-x-auto pb-4">
            {samples.data.slice(0, 12).map((s, i) => (
              <Reveal
                key={s.id}
                stagger={Math.min(i, 5) * 60}
                className="h-full w-72 shrink-0 snap-start sm:w-80"
              >
                <article className="glass flex h-full flex-col gap-3 rounded-2xl p-5 transition-all duration-200 hover:-translate-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <LevelBadge level={s.level} size="sm" />
                    <span className="text-xs text-muted-foreground">
                      {s.industry} · {s.companySize}
                    </span>
                  </div>
                  <p className="line-clamp-4 text-sm leading-relaxed text-muted-foreground">
                    {s.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/scan?sample=${s.id}`)}
                    className="mt-auto min-h-11 rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:border-[var(--brand-1)]"
                    style={{ borderColor: "var(--line)", color: "var(--brand-1)" }}
                  >
                    扫这条
                  </button>
                </article>
              </Reveal>
            ))}
          </div>
        )}
      </section>

      {/* 边界声明 */}
      <Reveal>
        <section
          className="glass cv-auto mt-16 rounded-2xl border-l-4 p-6"
          style={{ borderLeftColor: "var(--gold)" }}
        >
          <h2 className="font-semibold" style={{ color: "var(--gold)" }}>
            三条不可越界
          </h2>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            {site.data?.disclaimer ??
              "不承诺维权胜诉；不做企业点名曝光，只做匿名留证与脱敏聚合；不教人绕过筛选。"}
          </p>
        </section>
      </Reveal>
    </div>
  );
}
