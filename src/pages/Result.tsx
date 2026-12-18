import { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import type { EvidenceReceipt, RuleHit, RuleLevel } from "@/shared/contracts";
import { api } from "@/lib/api";
import { useBases, useScan } from "@/lib/queries";
import { useAppState } from "@/state/app-state";
import { ScoreDial } from "@/components/ScoreDial";
import { HighlightText } from "@/components/HighlightText";
import { LevelBadge } from "@/components/LevelBadge";
import { Reveal } from "@/components/Reveal";
import { ErrorState, LoadingBlock } from "@/components/StateBlocks";
import { LEVEL_META, formatDateTime } from "@/lib/format";

const ORDER: RuleLevel[] = ["red", "yellow", "notice", "green"];

// 话术按本机身份微调语气（不上传）。
function tipPrefix(identity: string | null): string {
  switch (identity) {
    case "在校":
    case "应届":
      return "作为求职者，我可以这样回应：";
    case "已工作":
      return "结合我的工作经历，可以这样回应：";
    case "HR":
      return "从合规角度，建议这样自查：";
    case "研究者":
      return "研究记录建议：";
    default:
      return "我可以这样回应：";
  }
}

export default function Result() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const originalText = (location.state as { text?: string } | null)?.text ?? null;
  const { prefs } = useAppState();
  const scan = useScan(id);
  const bases = useBases();
  const [receipt, setReceipt] = useState<EvidenceReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const evidence = useMutation({
    mutationFn: () => api<EvidenceReceipt>(`/scans/${id}/evidence`, { method: "POST" }),
    onSuccess: setReceipt,
  });

  const grouped = useMemo(() => {
    const hits = scan.data?.hits ?? [];
    return ORDER.map((level) => ({ level, hits: hits.filter((h) => h.level === level) })).filter(
      (g) => g.hits.length > 0,
    );
  }, [scan.data]);

  if (scan.isLoading)
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <LoadingBlock />
      </div>
    );
  if (scan.isError || !scan.data) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <ErrorState error={scan.error} onRetry={() => scan.refetch()} />
        <p className="mt-3 text-sm text-muted-foreground">
          结果仅对扫描时的浏览器匿名可见。若更换浏览器或清除 cookie，将无法回看。
        </p>
        <Link
          to="/scan"
          className="mt-4 inline-block text-sm underline-offset-4 hover:underline"
          style={{ color: "var(--brand-1)" }}
        >
          重新扫描 →
        </Link>
      </div>
    );
  }

  const result = scan.data;
  const basisOf = (code: string | null) => bases.data?.find((b) => b.code === code) ?? null;

  async function copyReceipt() {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(
        `门槛之外留证回执\n凭证码：${receipt.code}\n内容哈希：${receipt.contentHash}\n服务端时间：${receipt.serverTime}\n扫描ID：${receipt.scanId}\n（单方记录，不构成法律证据）`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6">
      <Reveal>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="grad-title text-3xl font-bold">扫描结果</h1>
          <span className="text-xs text-muted-foreground">{formatDateTime(result.createdAt)}</span>
          <Link
            to="/scan"
            className="ml-auto text-sm underline-offset-4 hover:underline"
            style={{ color: "var(--brand-1)" }}
          >
            再扫一条 →
          </Link>
        </div>
      </Reveal>

      <Reveal stagger={60}>
        <section className="glass mt-6 rounded-2xl p-6">
          <ScoreDial score={result.score} label={result.conclusion} />
        </section>
      </Reveal>

      <Reveal stagger={120}>
        <section className="glass mt-4 rounded-2xl p-6">
          <h2 className="font-semibold">原文与命中高亮</h2>
          {originalText ? (
            <div
              className="mt-3 rounded-xl border p-4 text-sm"
              style={{
                borderColor: "var(--line)",
                background: "color-mix(in srgb, var(--bg-elev) 78%, transparent)",
                boxShadow: "var(--sheen)",
              }}
            >
              <HighlightText text={originalText} hits={result.hits} />
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              出于隐私设计，服务器不保存 JD 原文，回看时仅展示命中片段。
              如需全文高亮，请从扫描页进入结果页。
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {ORDER.map((level) => {
              const count = result.hits.filter((h) => h.level === level).length;
              if (count === 0) return null;
              return (
                <span
                  key={level}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <LevelBadge level={level} size="sm" /> × {count}
                </span>
              );
            })}
          </div>
        </section>
      </Reveal>

      {grouped.map((g, gi) => (
        <section key={g.level} className="mt-8">
          <Reveal stagger={gi * 60}>
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <LevelBadge level={g.level} />
              <span className="text-sm font-normal text-muted-foreground">
                {LEVEL_META[g.level].desc}
              </span>
            </h2>
          </Reveal>
          <div className="mt-4 flex flex-col gap-3">
            {g.hits.map((hit: RuleHit, i) => {
              const basis = basisOf(hit.basisCode);
              return (
                <Reveal key={`${hit.ruleCode}-${hit.start}-${i}`} stagger={Math.min(i, 4) * 60}>
                  <article className="glass rounded-2xl p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <mark
                        className="rounded px-1.5 py-0.5 text-sm font-medium"
                        style={{
                          background: `color-mix(in srgb, ${LEVEL_META[hit.level].color} 18%, transparent)`,
                          color: "var(--text)",
                          boxShadow: `inset 0 -2px 0 ${LEVEL_META[hit.level].color}`,
                        }}
                      >
                        {hit.matchedText}
                      </mark>
                      <span className="text-xs text-muted-foreground">规则 {hit.ruleCode}</span>
                      {hit.basisStatus === "pending" && (
                        <span
                          className="rounded-full border px-2 py-0.5 text-xs"
                          style={{ borderColor: "var(--yellow)", color: "var(--yellow)" }}
                        >
                          依据待核实
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-sm leading-relaxed">{hit.explain}</p>
                    <p
                      className="mt-2 rounded-lg border-l-2 pl-3 text-sm leading-relaxed text-muted-foreground"
                      style={{ borderColor: LEVEL_META[hit.level].color }}
                    >
                      {tipPrefix(prefs?.identity ?? null)}
                      {hit.tip}
                    </p>
                    {basis && (
                      <div
                        className="mt-3 rounded-lg border p-3 text-xs leading-relaxed"
                        style={{ borderColor: "var(--line)" }}
                      >
                        <p className="font-medium" style={{ color: "var(--brand-1)" }}>
                          {basis.title}
                          {basis.docNo ? `（${basis.docNo}）` : ""}
                          {basis.article ? ` · ${basis.article.split("：")[0]}` : ""}
                        </p>
                        <p className="mt-1 text-muted-foreground">{basis.article}</p>
                        <p className="mt-1 text-muted-foreground">
                          {basis.issuer} · 发布 {basis.publishedAt ?? "—"} · 核实{" "}
                          {basis.verifiedAt ?? "待核实"}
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
                                官方原文 ↗
                              </a>
                            </>
                          )}
                        </p>
                      </div>
                    )}
                  </article>
                </Reveal>
              );
            })}
          </div>
        </section>
      ))}

      <Reveal>
        <section
          className="glass mt-10 rounded-2xl border-l-4 p-6"
          style={{ borderLeftColor: "var(--gold)" }}
        >
          <h2 className="text-lg font-bold" style={{ color: "var(--gold)" }}>
            一键留证
          </h2>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            生成 SHA-256 内容哈希 + 服务端时间 + 16 位凭证码，绑定本次扫描。
            <strong style={{ color: "var(--text)" }}> 单方记录 ≠ 法律证据</strong>
            ：它证明"某时刻存在这样一份扫描结果"，是否采信由有权机构决定。
          </p>
          {!receipt ? (
            <button
              type="button"
              onClick={() => evidence.mutate()}
              disabled={evidence.isPending}
              className="mt-4 min-h-11 rounded-xl px-6 py-2.5 text-sm font-semibold transition-transform active:scale-[.98] disabled:opacity-50"
              style={{
                background:
                  "linear-gradient(92deg, var(--gold), color-mix(in srgb, var(--gold) 60%, var(--red)))",
                color: "var(--site-on-accent)",
                boxShadow: "0 10px 26px -12px color-mix(in srgb, var(--gold) 75%, transparent)",
              }}
            >
              {evidence.isPending ? "生成中…" : "生成留证回执"}
            </button>
          ) : (
            <div
              className="mt-4 rounded-xl border p-4"
              style={{
                borderColor: "color-mix(in srgb, var(--gold) 45%, transparent)",
                background: "color-mix(in srgb, var(--gold) 7%, var(--glass-strong))",
                boxShadow: "var(--sheen)",
              }}
            >
              <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="text-muted-foreground">凭证码</dt>
                <dd className="tnum font-bold tracking-widest" style={{ color: "var(--gold)" }}>
                  {receipt.code}
                </dd>
                <dt className="text-muted-foreground">内容哈希</dt>
                <dd className="break-all font-mono text-xs">{receipt.contentHash}</dd>
                <dt className="text-muted-foreground">服务端时间</dt>
                <dd>{formatDateTime(receipt.serverTime)}（Asia/Shanghai）</dd>
                <dt className="text-muted-foreground">扫描 ID</dt>
                <dd className="break-all font-mono text-xs">{receipt.scanId}</dd>
              </dl>
              <button
                type="button"
                onClick={copyReceipt}
                className="mt-3 min-h-11 rounded-lg border px-4 py-2 text-sm transition-colors hover:border-[var(--gold)]"
                style={{ borderColor: "var(--line)" }}
              >
                {copied ? "已复制 ✓" : "复制回执文本"}
              </button>
            </div>
          )}
          {evidence.isError && (
            <div className="mt-3">
              <ErrorState error={evidence.error} onRetry={() => evidence.mutate()} />
            </div>
          )}
        </section>
      </Reveal>
    </div>
  );
}
