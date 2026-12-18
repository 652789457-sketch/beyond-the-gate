import type { Level, RuleLevel } from "@/shared/contracts";

export const LEVEL_META: Record<
  RuleLevel,
  { label: string; icon: string; color: string; desc: string }
> = {
  red: { label: "涉嫌违法", icon: "✕", color: "var(--red)", desc: "法律明确禁止或涉嫌违法的条款" },
  yellow: { label: "政策禁止", icon: "!", color: "var(--yellow)", desc: "政策文件明令禁止的门槛表述" },
  green: { label: "合理要求", icon: "✓", color: "var(--green)", desc: "与岗位能力相关的正常招聘条件" },
  notice: { label: "待确认", icon: "?", color: "var(--notice)", desc: "模糊表述，只提示不下结论" },
};

export function levelColor(level: Level | RuleLevel): string {
  return LEVEL_META[level].color;
}

const dateFmt = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFmt = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : timeFmt.format(d);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("zh-CN").format(n);
}