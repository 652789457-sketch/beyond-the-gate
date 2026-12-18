import { Fragment } from "react";
import type { RuleHit } from "@/shared/contracts";
import { LEVEL_META } from "@/lib/format";

const SEVERITY: Record<string, number> = { red: 3, yellow: 2, notice: 1, green: 0 };

// 原文高亮：按命中区间切分文本，重叠区间取最高严重级；mark 带级别样式与规则说明。
export function HighlightText({ text, hits }: { text: string; hits: RuleHit[] }) {
  if (hits.length === 0) return <p className="whitespace-pre-wrap leading-relaxed">{text}</p>;

  const points = new Set<number>([0, text.length]);
  for (const h of hits) {
    points.add(Math.max(0, h.start));
    points.add(Math.min(text.length, h.end));
  }
  const sorted = [...points].sort((a, b) => a - b);
  const segments: { start: number; end: number; hit: RuleHit | null }[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;
    const covering = hits.filter((h) => h.start <= start && h.end >= end);
    const hit = covering.sort((a, b) => SEVERITY[b.level] - SEVERITY[a.level])[0] ?? null;
    segments.push({ start, end, hit });
  }

  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {segments.map((seg) => {
        const content = text.slice(seg.start, seg.end);
        if (!seg.hit) return <Fragment key={seg.start}>{content}</Fragment>;
        const meta = LEVEL_META[seg.hit.level];
        return (
          <mark
            key={seg.start}
            title={`${meta.label} · ${seg.hit.explain}`}
            className="rounded px-0.5"
            style={{
              background: `color-mix(in srgb, ${meta.color} 20%, transparent)`,
              color: "var(--text)",
              boxShadow: `inset 0 -2px 0 ${meta.color}`,
            }}
          >
            {content}
          </mark>
        );
      })}
    </p>
  );
}