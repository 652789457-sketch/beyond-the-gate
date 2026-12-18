import { Link } from "react-router-dom";
import { useSite } from "@/lib/queries";

// 页脚：三条边界 + 免责 + 隐私说明，全部来自站点配置（可热改）。
export function Footer() {
  const site = useSite();
  const disclaimer =
    site.data?.disclaimer ??
    "本工具输出为线索提示，不构成法律意见，不承诺维权结果；不点名企业；不教绕过筛选。";
  const privacy =
    site.data?.privacyNote ?? "无需注册；只保存 JD 哈希与扫描结果，不保存 JD 原文。";
  return (
    <footer className="mt-20 border-t" style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--bg-elev) 60%, transparent)" }}>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <p className="grad-title text-lg font-bold">门槛之外 · Beyond the Gate</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            别人用 AI 帮你过筛，我们用 AI 拆筛。
          </p>
        </div>
        <div>
          <p className="text-sm font-medium">三条边界</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{disclaimer}</p>
        </div>
        <div>
          <p className="text-sm font-medium">隐私与数据</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{privacy}</p>
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <Link to="/about" className="underline-offset-4 hover:underline" style={{ color: "var(--brand-1)" }}>
              关于与数据来源
            </Link>
            <Link to="/rules" className="underline-offset-4 hover:underline" style={{ color: "var(--brand-1)" }}>
              公开规则库
            </Link>
            <Link to="/support" className="underline-offset-4 hover:underline" style={{ color: "var(--brand-1)" }}>
              支持我们
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t px-4 py-4 text-center text-xs text-muted-foreground" style={{ borderColor: "var(--line)", paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}>
        法条以官方发布文本为准 · 版权所属：土豆不需皮
      </div>
    </footer>
  );
}