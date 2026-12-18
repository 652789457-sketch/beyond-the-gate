import type { RuleLevel } from "@/shared/contracts";
import { LEVEL_META } from "@/lib/format";

// 级别徽章：颜色 + 图标 + 文字三重编码，不只靠颜色。
export function LevelBadge({ level, size = "md" }: { level: RuleLevel; size?: "sm" | "md" }) {
  const meta = LEVEL_META[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      }`}
      style={{
        color: meta.color,
        borderColor: `color-mix(in srgb, ${meta.color} 45%, transparent)`,
        background: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
      }}
    >
      <span aria-hidden="true" className="font-bold">
        {meta.icon}
      </span>
      {meta.label}
    </span>
  );
}