import { Link } from "react-router-dom";
import { useBases, useSite } from "@/lib/queries";
import { Reveal } from "@/components/Reveal";
import { PhotoImage } from "@/components/PhotoImage";
import { ErrorState, LoadingBlock } from "@/components/StateBlocks";
import { formatDate } from "@/lib/format";
import aboutImg from "@/assets/images/about.webp";

const BOUNDARIES = [
  {
    title: "不承诺维权胜诉",
    desc: "现行《就业促进法》第三条列举的歧视类型是民族、种族、性别、宗教信仰，学历尚未明确列入——这正是我们要指出的问题。我们提供识别与留证工具，不提供法律结果承诺。",
  },
  {
    title: "不点名企业",
    desc: "只做匿名留证与脱敏聚合。示例 JD 全部改写自公开表述，不含公司名、logo 或可识别标识；看板只呈现次数与级别分布。",
  },
  {
    title: "不教绕过筛选",
    desc: "不指导简历造假、学历包装或任何欺骗性手段。我们相信问题出在筛选条款，而不是求职者。",
  },
];

const PRIVACY_FACTS = [
  {
    title: "不存 JD 原文",
    desc: "服务器只保存 SHA-256 哈希与结构化判定结果，原文仅在你的浏览器里参与扫描与高亮。",
  },
  {
    title: "匿名，无注册",
    desc: "一个 httpOnly 匿名 cookie 用于关联你的扫描记录，没有账号、没有密码、没有手机号。",
  },
  {
    title: "偏好只存本机",
    desc: "首次引导的省份与身份选择写入本机 localStorage，不上传服务器；身份仅用于微调结果页话术语气。",
  },
];

const PHOTOS = [
  {
    id: "photo-1521791136064-7986c2920216",
    where: "首页 Hero",
    note: "握手场景，象征平等的雇佣关系",
  },
  { id: "photo-1499750310107-5fef28a66643", where: "本页配图", note: "伏案查阅资料的桌面场景" },
  { id: "photo-1450101499163-c8848c66ca85", where: "政策库页头", note: "手写记录场景" },
];

const STATUS_META = {
  verified: { label: "已核实", color: "var(--green)", icon: "✓" },
  pending: { label: "待核实", color: "var(--yellow)", icon: "!" },
  outdated: { label: "已过时", color: "var(--red)", icon: "✕" },
} as const;

export default function About() {
  const site = useSite();
  const bases = useBases();

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <Reveal>
        <div className="grid items-center gap-8 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-sm font-medium tracking-wide" style={{ color: "var(--brand-1)" }}>
              关于我们
            </p>
            <h1 className="grad-title mt-2 text-3xl font-bold leading-snug">
              别人用 AI 帮你过筛，
              <br />
              我们用 AI 拆筛。
            </h1>
            <p className="mt-4 max-w-[68ch] leading-relaxed text-muted-foreground">
              招聘 JD 里的「第一学历须本科」「仅限 985/211」「全日制统招」「35
              岁以下」，多数与岗位能力无关。「门槛之外」帮求职者识别这些条款、匿名留证，
              并把它变成可公开引用的脱敏数据——让门槛被看见，而不是被默认。
            </p>
          </div>
          <PhotoImage
            src={aboutImg}
            alt="年轻人伏案查阅招聘资料的桌面场景"
            width={1200}
            height={800}
            className="rounded-3xl border [box-shadow:var(--shadow-pop)]"
            imgClassName=""
          />
        </div>
      </Reveal>

      <Reveal>
        <section className="mt-12">
          <h2 className="text-xl font-bold">三条不可越界</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {BOUNDARIES.map((b, i) => (
              <Reveal key={b.title} stagger={i * 60}>
                <article
                  className="glass h-full rounded-2xl border-l-4 p-5"
                  style={{ borderLeftColor: "var(--gold)" }}
                >
                  <h3 className="font-semibold" style={{ color: "var(--gold)" }}>
                    {b.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{b.desc}</p>
                </article>
              </Reveal>
            ))}
          </div>
          {site.data?.disclaimer && (
            <p className="mt-4 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
              {site.data.disclaimer}
            </p>
          )}
        </section>
      </Reveal>

      <Reveal>
        <section className="mt-12">
          <h2 className="text-xl font-bold">隐私说明</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {PRIVACY_FACTS.map((f, i) => (
              <Reveal key={f.title} stagger={i * 60}>
                <article className="glass h-full rounded-2xl p-5">
                  <h3 className="font-semibold" style={{ color: "var(--brand-1)" }}>
                    {f.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="mt-12">
          <h2 className="text-xl font-bold">法律与政策依据（核实状态公开）</h2>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            规则库中每条判定都必须挂依据；依据未核实（待核实）时，结果页只作提示、不当结论。
            我们不编造法条、文号与日期——拿不到权威来源的，一律标注待核实。
          </p>
          {bases.isLoading ? (
            <LoadingBlock />
          ) : bases.isError ? (
            <ErrorState error={bases.error} onRetry={() => bases.refetch()} />
          ) : (
            <div
              className="mt-4 overflow-hidden rounded-2xl border"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="scrollbar-thin overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr
                      className="text-left text-xs text-muted-foreground"
                      style={{ background: "var(--bg-elev)" }}
                    >
                      <th className="px-4 py-3 font-medium">依据</th>
                      <th className="px-4 py-3 font-medium">发布机关</th>
                      <th className="px-4 py-3 font-medium">核实日期</th>
                      <th className="px-4 py-3 font-medium">状态</th>
                      <th className="px-4 py-3 font-medium">官方原文</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bases.data!.map((b) => {
                      const meta = STATUS_META[b.status];
                      return (
                        <tr
                          key={b.code}
                          className="border-t"
                          style={{ borderColor: "var(--line)" }}
                        >
                          <td className="px-4 py-3">
                            <span className="font-medium">{b.title}</span>
                            {b.article && (
                              <span className="ml-2 text-xs text-muted-foreground">
                                {b.article}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">{b.issuer}</td>
                          <td className="tnum px-4 py-3 text-muted-foreground">
                            {b.verifiedAt ? formatDate(b.verifiedAt) : "—"}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className="inline-flex items-center gap-1 font-medium"
                              style={{ color: meta.color }}
                            >
                              <span aria-hidden="true">{meta.icon}</span>
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {b.url ? (
                              <a
                                href={b.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline decoration-dotted underline-offset-4 hover:text-[var(--brand-1)]"
                                style={{ color: "var(--brand-1)" }}
                              >
                                查看 ↗
                              </a>
                            ) : (
                              <span className="text-muted-foreground">待补充</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </Reveal>

      <Reveal>
        <section className="mt-12">
          <h2 className="text-xl font-bold">数据来源与配图</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <article className="glass rounded-2xl p-5">
              <h3 className="font-semibold">统计数据口径</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {site.data?.statsNote ??
                  "统计看板按扫描日期与省份脱敏聚合，只统计次数与级别分布，不含 JD 原文与企业标识。"}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                示例 JD
                为改写文本，不对应任何真实企业；分省政策以官方发布为准，未收录省份标注「待补充」。
              </p>
            </article>
            <article className="glass rounded-2xl p-5">
              <h3 className="font-semibold">配图来源（Unsplash，免费可商用）</h3>
              <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                {PHOTOS.map((p) => (
                  <li key={p.id}>
                    <span className="text-foreground">{p.where}</span>：{p.note}。
                    <a
                      href={`https://images.unsplash.com/${p.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-1 underline decoration-dotted underline-offset-4"
                      style={{ color: "var(--brand-1)" }}
                    >
                      原图 ↗
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                全部图片已本地化存储，不热链外部地址；不含企业 logo 与可识别真人隐私信息。
              </p>
            </article>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <Link to="/support" className="glass mt-12 flex items-center justify-between gap-4 rounded-2xl p-5">
          <span>
            <span className="block font-semibold">支持我们</span>
            <span className="mt-1 block text-sm text-muted-foreground">
              个人维护的公益项目 · 自愿赞赏，不解锁任何功能
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium" style={{ color: "var(--brand-1)" }}>
            去看看 →
          </span>
        </Link>
      </Reveal>

      <Reveal>
        <section className="glass mt-12 rounded-2xl p-6">
          <h2 className="text-xl font-bold">技术说明</h2>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            本站为静态前端 + 单个边缘函数 + 平台数据库的轻量架构：规则引擎在服务端执行，
            全部规则、依据、文案与统计口径存于数据库，可热更新、可公开复核。 扫描接口不记录 JD
            原文，日志对手机号、证件号、邮箱自动打码。
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/rules" className="btn-ghost">
              查看公开规则库
            </Link>
            <Link to="/scan" className="btn-primary">
              立即扫描一条 JD
            </Link>
          </div>
        </section>
      </Reveal>
    </div>
  );
}
