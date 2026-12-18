import { useCountUp, useInView } from "@/hooks/motion";

// 评分环：SVG 描边动画 + 数字滚动；颜色随分数分级，附文字结论。
export function ScoreDial({ score, label }: { score: number; label: string }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const shown = useCountUp(score, 800, inView);
  const color = score >= 80 ? "var(--green)" : score >= 50 ? "var(--yellow)" : "var(--red)";
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - score / 100);
  return (
    <div className="flex items-center gap-5">
      <div ref={ref} className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 800ms cubic-bezier(.22,1,.36,1)" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tnum text-3xl font-bold" style={{ color }}>
            {shown}
          </span>
          <span className="text-xs text-muted-foreground">友好度</span>
        </div>
      </div>
      <div>
        <p className="text-sm font-medium" style={{ color }}>
          {score >= 80 ? "总体友好" : score >= 50 ? "存在门槛" : "门槛密集"}
        </p>
        <p className="mt-1 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}