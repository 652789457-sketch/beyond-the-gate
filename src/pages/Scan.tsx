import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { JD_TEXT_MAX } from "@/shared/contracts";
import type { ScanResult } from "@/shared/contracts";
import { api } from "@/lib/api";
import { queryKeys, useRegions, useSamples, useScanHistory } from "@/lib/queries";
import { useAppState } from "@/state/app-state";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import { ScanProgress } from "@/components/ScanProgress";
import { ErrorState, LoadingBlock } from "@/components/StateBlocks";
import { Reveal } from "@/components/Reveal";
import { formatDateTime } from "@/lib/format";

export default function Scan() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { prefs } = useAppState();
  const regions = useRegions();
  const samples = useSamples();
  const history = useScanHistory();

  const [text, setText] = useState("");
  const [province, setProvince] = useState<string | null>(prefs?.provinceCode ?? null);
  const [loadedSample, setLoadedSample] = useState<string | null>(null);

  const sampleId = params.get("sample");
  useEffect(() => {
    if (!sampleId || loadedSample === sampleId || !samples.data) return;
    const found = samples.data.find((s) => s.id === sampleId);
    if (found) {
      setText(found.text);
      if (found.provinceCode) setProvince(found.provinceCode);
      setLoadedSample(sampleId);
    }
  }, [sampleId, samples.data, loadedSample]);

  const scan = useMutation({
    mutationFn: () =>
      api<ScanResult>("/scans", { method: "POST", body: { text, provinceCode: province } }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.history });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      navigate(`/result/${result.scanId}`, { state: { text } });
    },
  });

  const tooLong = text.length > JD_TEXT_MAX;
  const canScan = text.trim().length > 0 && !tooLong && !scan.isPending;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6">
      <Reveal>
        <h1 className="grad-title text-3xl font-bold">雷达扫描</h1>
        <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
          粘贴招聘 JD 原文。原文只在本机参与匹配，服务器仅保存 SHA-256 哈希与结构化结果； 匿名
          cookie 用于回看与留证，无注册无密码。
        </p>
      </Reveal>

      <Reveal stagger={60}>
        <section className="glass mt-6 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="jd-text" className="text-sm font-medium">
              JD 原文
            </label>
            <span
              className={`tnum ml-auto text-xs ${tooLong ? "font-bold" : "text-muted-foreground"}`}
              style={tooLong ? { color: "var(--red)" } : undefined}
            >
              {text.length} / {JD_TEXT_MAX}
            </span>
            {samples.data && samples.data.length > 0 && (
              <select
                aria-label="填入示例 JD"
                value=""
                onChange={(e) => {
                  const found = samples.data!.find((s) => s.id === e.target.value);
                  if (found) {
                    setText(found.text);
                    if (found.provinceCode) setProvince(found.provinceCode);
                  }
                }}
                className="min-h-11 w-full min-w-0 max-w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--brand-1)] sm:w-auto sm:max-w-[280px]"
                style={{ borderColor: "var(--line)", background: "var(--glass-strong)" }}
              >
                <option value="">填入示例…</option>
                {samples.data.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.level === "red" ? "红" : s.level === "yellow" ? "黄" : "绿"}] {s.industry} ·{" "}
                    {s.text.slice(0, 18)}…
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="relative mt-3">
            <textarea
              id="jd-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={9}
              placeholder={
                "例如：\n销售专员：限男性，35周岁以下，已婚已育优先，本地户籍优先。\n或：Java工程师：第一学历须统招本科，985/211优先……"
              }
              className="scrollbar-thin w-full resize-y rounded-xl border bg-transparent p-4 text-base leading-relaxed outline-none focus:border-[var(--brand-1)]"
              style={{
                borderColor: tooLong ? "var(--red)" : "var(--line)",
                background: "color-mix(in srgb, var(--bg-elev) 78%, transparent)",
                boxShadow: "var(--sheen)",
              }}
            />
            <ScanProgress active={scan.isPending} />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor="province-trigger">
                求职省份（可选）
              </label>
              <ProvinceSelect
                id="province-trigger"
                provinces={regions.data ?? []}
                value={province}
                onChange={setProvince}
                compact
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => setText("")}
                disabled={!text}
                className="min-h-11 rounded-xl border px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:border-[var(--brand-1)] disabled:opacity-40"
                style={{ borderColor: "var(--line)" }}
              >
                清空
              </button>
              <button
                type="button"
                onClick={() => scan.mutate()}
                disabled={!canScan}
                className="min-h-11 rounded-xl px-6 py-2.5 text-sm font-semibold transition-transform active:scale-[.98] disabled:opacity-50"
                style={{
                  background: "linear-gradient(92deg, var(--brand-1), var(--brand-2))",
                  color: "var(--site-on-accent)",
                  boxShadow: "var(--shadow-cta)",
                }}
              >
                {scan.isPending ? "扫描中…" : "开始扫描"}
              </button>
            </div>
          </div>
          {tooLong && (
            <p role="alert" className="mt-2 text-sm" style={{ color: "var(--red)" }}>
              超出 {JD_TEXT_MAX} 字上限，请精简后再扫。
            </p>
          )}
          {scan.isError && (
            <div className="mt-3">
              <ErrorState error={scan.error} onRetry={() => scan.mutate()} />
            </div>
          )}
        </section>
      </Reveal>

      <Reveal stagger={120}>
        <section className="mt-10">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-bold">本机扫描历史</h2>
            <span className="text-xs text-muted-foreground">仅本浏览器匿名可见，最多 20 条</span>
          </div>
          {history.isLoading ? (
            <LoadingBlock />
          ) : history.isError ? (
            <ErrorState error={history.error} onRetry={() => history.refetch()} />
          ) : history.data!.length === 0 ? (
            <p className="glass mt-4 rounded-xl p-6 text-sm text-muted-foreground">
              还没有扫描记录。扫一条试试，结果与留证回执都只对本浏览器可见。
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {history.data!.map((h) => (
                <li key={h.scanId}>
                  <Link
                    to={`/result/${h.scanId}`}
                    className="glass flex min-h-11 items-center gap-3 rounded-xl px-4 py-3 text-sm transition-colors hover:border-[var(--brand-1)]"
                  >
                    <span
                      className="tnum font-bold"
                      style={{
                        color:
                          h.score >= 80
                            ? "var(--green)"
                            : h.score >= 50
                              ? "var(--yellow)"
                              : "var(--red)",
                      }}
                    >
                      {h.score}
                    </span>
                    <span className="text-muted-foreground">{h.hitCount} 处命中</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {formatDateTime(h.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Reveal>
    </div>
  );
}
