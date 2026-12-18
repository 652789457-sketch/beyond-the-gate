import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Province } from "@/shared/contracts";

// 可搜索省份选择器：数据来自 GET /regions，前端不写死；键盘可操作。
export function ProvinceSelect({
  provinces,
  value,
  onChange,
  allowNational = true,
  placeholder = "搜索省份…",
  compact = false,
  id,
}: {
  provinces: Province[];
  value: string | null;
  onChange: (code: string | null) => void;
  allowNational?: boolean;
  placeholder?: string;
  compact?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();

  const selected = provinces.find((p) => p.code === value) ?? null;
  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? provinces.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.shortName.toLowerCase().includes(q) ||
            p.code.includes(q) ||
            p.region.toLowerCase().includes(q),
        )
      : provinces;
    return allowNational
      ? [{ code: "", name: "全国（不限省份）", shortName: "全国", region: "", note: null } as Province, ...filtered]
      : filtered;
  }, [provinces, query, allowNational]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function choose(code: string) {
    onChange(code === "" ? null : code);
    setOpen(false);
    setQuery("");
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setActive(0);
          setTimeout(() => inputRef.current?.focus(), 0);
        }}
        className={`glass flex w-full items-center justify-between gap-2 rounded-lg px-3 text-left transition-colors hover:border-[var(--brand-1)] ${
          compact ? "min-h-11 py-2 text-sm" : "min-h-12 py-2.5"
        }`}
        style={{ borderColor: open ? "var(--brand-1)" : "var(--line)" }}
      >
        <span className={selected || !allowNational ? "" : "text-muted-foreground"}>
          {selected ? `${selected.name}（${selected.shortName}）` : allowNational ? "全国（不限省份）" : placeholder}
        </span>
        <span aria-hidden="true" className="text-muted-foreground">
          ▾
        </span>
      </button>
      {open && (
        <div className="glass absolute z-30 mt-2 w-full min-w-64 overflow-hidden rounded-xl shadow-xl" style={{ background: "var(--glass-strong)", boxShadow: "var(--shadow-pop)" }}>
          <div className="border-b p-2" style={{ borderColor: "var(--line)" }}>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((i) => Math.min(options.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const opt = options[active];
                  if (opt) choose(opt.code);
                } else if (e.key === "Escape") {
                  setOpen(false);
                }
              }}
              placeholder={placeholder}
              aria-label="搜索省份"
              aria-controls={listId}
              role="combobox"
              aria-expanded="true"
              className="w-full rounded-md border bg-transparent px-3 py-2 text-base outline-none focus:border-[var(--brand-1)]"
              style={{ borderColor: "var(--line)" }}
            />
          </div>
          <ul id={listId} role="listbox" aria-label="省级行政区" className="scrollbar-thin max-h-64 overflow-y-auto p-1">
            {options.length === 0 && (
              <li className="px-3 py-2 text-sm text-muted-foreground">没有匹配的省份</li>
            )}
            {options.map((p, i) => {
              const isSelected = (p.code || null) === value;
              return (
                <li key={p.code || "national"} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => choose(p.code)}
                    onMouseEnter={() => setActive(i)}
                    className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors"
                    style={{
                      background: i === active ? "var(--bg-raise)" : "transparent",
                      color: isSelected ? "var(--brand-1)" : "var(--text)",
                    }}
                  >
                    <span>{p.name}</span>
                    <span className="text-xs text-muted-foreground">{p.region}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}