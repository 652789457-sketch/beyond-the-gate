import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { IDENTITIES } from "@/shared/contracts";
import type { Identity } from "@/shared/contracts";
import { useRegions } from "@/lib/queries";
import { useAppState } from "@/state/app-state";
import { ProvinceSelect } from "./ProvinceSelect";
import { ErrorState } from "./StateBlocks";

// 省会近似坐标（公开地理常识），仅用于"使用定位"的就近匹配，页面明示为近似。
const CAPITALS: Record<string, [number, number]> = {
  "110000": [39.9, 116.4], "120000": [39.1, 117.2], "130000": [38.0, 114.5],
  "140000": [37.9, 112.5], "150000": [40.8, 111.7], "210000": [41.8, 123.4],
  "220000": [43.9, 125.3], "230000": [45.8, 126.5], "310000": [31.2, 121.5],
  "320000": [32.1, 118.8], "330000": [30.3, 120.2], "340000": [31.8, 117.2],
  "350000": [26.1, 119.3], "360000": [28.7, 115.9], "370000": [36.7, 117.0],
  "410000": [34.7, 113.6], "420000": [30.6, 114.3], "430000": [28.2, 112.9],
  "440000": [23.1, 113.3], "450000": [22.8, 108.3], "460000": [20.0, 110.3],
  "500000": [29.6, 106.5], "510000": [30.6, 104.1], "520000": [26.6, 106.7],
  "530000": [25.0, 102.7], "540000": [29.6, 91.1], "610000": [34.3, 108.9],
  "620000": [36.1, 103.8], "630000": [36.6, 101.8], "640000": [38.5, 106.2],
  "650000": [43.8, 87.6], "710000": [25.0, 121.5], "810000": [22.3, 114.2],
  "820000": [22.2, 113.5],
};

const STEP_TITLES = ["欢迎来到门槛之外", "你在哪个省份求职？", "你的身份是？", "隐私说明"];

export function Onboarding() {
  const { onboardingOpen, closeOnboarding, completeOnboarding } = useAppState();
  const regions = useRegions();
  const [step, setStep] = useState(0);
  const [provinceCode, setProvinceCode] = useState<string | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [geoState, setGeoState] = useState<"idle" | "consent" | "locating" | "done" | "denied">("idle");
  const [geoNote, setGeoNote] = useState("");
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  const finish = useCallback(
    (p: { provinceCode: string | null; identity: Identity | null }) => {
      completeOnboarding(p);
      setStep(0);
      setGeoState("idle");
    },
    [completeOnboarding],
  );

  const skip = useCallback(() => finish({ provinceCode, identity }), [finish, provinceCode, identity]);
  // Esc 处理需要读到最新的 provinceCode/identity，但不能让焦点陷阱 effect 随之重跑（会抢焦点）。
  const skipRef = useRef(skip);
  skipRef.current = skip;

  // 仅在「关闭→打开」时重置到第 1 步；不随 provinceCode/identity 变化而重置。
  useEffect(() => {
    if (!onboardingOpen) return;
    setStep(0);
    setGeoState("idle");
    setGeoNote("");
    restoreFocus.current = document.activeElement as HTMLElement;
  }, [onboardingOpen]);

  // 焦点陷阱 + Esc 跳过 + 锁定背景滚动
  useEffect(() => {
    if (!onboardingOpen) return;
    const dialog = dialogRef.current;
    const focusables = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => !el.hasAttribute("disabled"));
    const first = focusables()[0];
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        skipRef.current();
        return;
      }
      if (e.key === "Tab") {
        const items = focusables();
        if (items.length === 0) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      restoreFocus.current?.focus();
    };
  }, [onboardingOpen]);

  if (!onboardingOpen) return null;

  function requestGeo() {
    setGeoState("locating");
    if (!navigator.geolocation) {
      setGeoState("denied");
      setGeoNote("此浏览器不支持定位，可直接手动选择省份。");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let best: string | null = null;
        let bestDist = Infinity;
        for (const [code, [lat, lng]] of Object.entries(CAPITALS)) {
          const d = (lat - latitude) ** 2 + (lng - longitude) ** 2;
          if (d < bestDist) {
            bestDist = d;
            best = code;
          }
        }
        if (best) {
          setProvinceCode(best);
          setGeoState("done");
          setGeoNote("已按省会距离近似匹配，可手动更正。定位坐标不会上传服务器。");
        }
      },
      () => {
        setGeoState("denied");
        setGeoNote("定位被拒绝或失败，不影响使用，手动选择即可。");
      },
      { timeout: 8000, maximumAge: 600000 },
    );
  }

  const btnBase =
    "min-h-11 rounded-lg px-5 py-2.5 text-sm font-medium transition-transform active:scale-[.98]";
  const primaryStyle = {
    background: "linear-gradient(92deg, var(--brand-1), var(--brand-2))",
    color: "var(--site-on-accent)",
    boxShadow: "var(--shadow-cta)",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center overflow-y-auto p-0 sm:items-center sm:p-6"
      style={{ background: "var(--scrim)", backdropFilter: "blur(7px)" }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`首次访问引导，第 ${step + 1} 步，共 4 步：${STEP_TITLES[step]}`}
        className="glass flex h-full w-full flex-col overflow-y-auto p-6 sm:h-auto sm:max-w-lg sm:rounded-2xl sm:p-8"
        style={{ background: "var(--glass-strong)", boxShadow: "var(--shadow-pop)" }}
      >
        {/* 4 段进度条 */}
        <div className="flex gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-1 flex-1 rounded-full transition-colors duration-300"
              style={{ background: i <= step ? "var(--brand-1)" : "var(--line)" }}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          第 {step + 1} / 4 步 · {STEP_TITLES[step]}
        </p>

        <div key={step} className="step-enter mt-5 flex-1">
          {step === 0 && (
            <div className="flex flex-col gap-4">
              <h2 className="grad-title text-2xl font-bold">别人用 AI 帮你过筛，我们用 AI 拆筛。</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                招聘 JD 里的“第一学历”“仅限 985/211”“35 岁以下”，多数与岗位能力无关。
                门槛之外帮你识别这些条款、匿名留证，并把它们变成可公开引用的数据。
              </p>
              <ul className="flex flex-col gap-2 text-sm">
                {["不承诺维权胜诉，只提供线索与依据", "不点名任何企业，只做匿名留证与脱敏聚合", "不教简历包装或绕过筛选"].map((t) => (
                  <li key={t} className="flex items-start gap-2">
                    <span aria-hidden="true" style={{ color: "var(--brand-1)" }}>◆</span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">
                省份用于匹配地方政策与看板口径，可跳过（默认全国）。列表来自接口，共 34 个省级行政区。
              </p>
              {regions.isError ? (
                <ErrorState error={regions.error} onRetry={() => regions.refetch()} />
              ) : (
                <ProvinceSelect
                  provinces={regions.data ?? []}
                  value={provinceCode}
                  onChange={setProvinceCode}
                />
              )}
              {geoState === "consent" ? (
                <div className="rounded-lg border p-3 text-sm" style={{ borderColor: "var(--line)" }}>
                  <p className="text-muted-foreground">
                    将请求浏览器定位权限，仅在本机按省会距离近似匹配省份；坐标不会上传服务器。是否同意？
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className={`${btnBase} border`} style={{ borderColor: "var(--line)" }} onClick={requestGeo}>
                      同意并定位
                    </button>
                    <button type="button" className={`${btnBase} border text-muted-foreground`} style={{ borderColor: "var(--line)" }} onClick={() => setGeoState("idle")}>
                      拒绝
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setGeoState("consent")}
                  disabled={geoState === "locating"}
                  className="self-start text-sm underline-offset-4 hover:underline disabled:opacity-60"
                  style={{ color: "var(--brand-1)" }}
                >
                  {geoState === "locating" ? "定位中…" : "使用定位（需先征得同意）"}
                </button>
              )}
              {geoNote && <p className="text-xs text-muted-foreground">{geoNote}</p>}
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">
                仅存本机，用于结果页话术语气微调；不上传、不做账号，可跳过。
              </p>
              <div role="radiogroup" aria-label="身份" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {IDENTITIES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={identity === id}
                    onClick={() => setIdentity(id)}
                    className="min-h-11 rounded-xl border px-4 py-3 text-sm font-medium transition-colors"
                    style={{
                      borderColor: identity === id ? "var(--brand-1)" : "var(--line)",
                      background: identity === id ? "color-mix(in srgb, var(--brand-1) 12%, transparent)" : "transparent",
                      color: identity === id ? "var(--brand-1)" : "var(--text)",
                    }}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-4">
              <ul className="flex flex-col gap-3 text-sm leading-relaxed">
                <li className="glass rounded-xl p-3">
                  <strong style={{ color: "var(--green)" }}>不存 JD 原文。</strong>
                  <span className="text-muted-foreground"> 只保存 SHA-256 哈希与结构化扫描结果。</span>
                </li>
                <li className="glass rounded-xl p-3">
                  <strong style={{ color: "var(--green)" }}>匿名 cookie，无注册。</strong>
                  <span className="text-muted-foreground"> 不收集姓名、手机号等身份信息。</span>
                </li>
                <li className="glass rounded-xl p-3">
                  <strong style={{ color: "var(--green)" }}>引导偏好只存本机。</strong>
                  <span className="text-muted-foreground"> localStorage 记录省份与身份，可随时清除。</span>
                </li>
              </ul>
              <Link
                to="/about"
                onClick={closeOnboarding}
                className="self-start text-sm underline-offset-4 hover:underline"
                style={{ color: "var(--brand-1)" }}
              >
                阅读完整的关于与隐私说明 →
              </Link>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center gap-2 border-t pt-4" style={{ borderColor: "var(--line)" }}>
          {step > 0 && (
            <button type="button" className={`${btnBase} border text-muted-foreground`} style={{ borderColor: "var(--line)" }} onClick={() => setStep((s) => s - 1)}>
              上一步
            </button>
          )}
          <button type="button" className={`${btnBase} border text-muted-foreground`} style={{ borderColor: "var(--line)" }} onClick={skip}>
            跳过
          </button>
          <div className="ml-auto">
            {step < 3 ? (
              <button type="button" className={btnBase} style={primaryStyle} onClick={() => setStep((s) => s + 1)}>
                {step === 0 ? "开始" : "下一步"}
              </button>
            ) : (
              <button type="button" className={btnBase} style={primaryStyle} onClick={() => finish({ provinceCode, identity })}>
                完成
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}