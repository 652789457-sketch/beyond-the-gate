import { useAppState } from "@/state/app-state";

// 示例数据角标：?demo=1 或自动降级时常驻提示，绝不把示例数据冒充真实数据。
export function DemoBadge() {
  const { demoMode, fallbackActive } = useAppState();
  if (!demoMode && !fallbackActive) return null;
  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium shadow-lg"
      style={{
        borderColor: "color-mix(in srgb, var(--gold) 50%, transparent)",
        background: "color-mix(in srgb, var(--gold) 14%, var(--bg-elev))",
        color: "var(--gold)",
        paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom, 0px))",
      }}
    >
      <span aria-hidden="true">◉</span>
      {fallbackActive && !demoMode ? "服务暂不可用 · 已使用本地示例数据" : "示例数据 · 非真实统计"}
    </div>
  );
}