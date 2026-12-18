import { ERROR_TEXT } from "@/shared/contracts";
import { ApiError } from "@/lib/api";

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`glass animate-pulse rounded-xl ${className}`}
      style={{ background: "var(--bg-raise)" }}
    />
  );
}

export function LoadingBlock({ label = "加载中…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3 py-8">
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const code = error instanceof ApiError ? error.code : 50001;
  const traceId = error instanceof ApiError ? error.traceId : null;
  return (
    <div role="alert" className="glass flex flex-col items-start gap-3 p-6">
      <p className="font-medium" style={{ color: "var(--red)" }}>
        {ERROR_TEXT[code] ?? "出了点问题"}
      </p>
      <p className="text-sm text-muted-foreground">
        错误码 {code}
        {traceId ? ` · 追踪号 ${traceId}` : ""}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border px-4 py-2 text-sm transition-colors hover:border-[var(--brand-1)]"
          style={{ borderColor: "var(--line)" }}
        >
          重试
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="glass flex flex-col items-center gap-2 p-10 text-center">
      <span aria-hidden="true" className="text-3xl opacity-60">
        ◌
      </span>
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}