import { useState } from "react";
import { useBases, usePolicies, useRegions } from "@/lib/queries";
import { useAppState } from "@/state/app-state";
import { ProvinceSelect } from "@/components/ProvinceSelect";
import { PhotoImage } from "@/components/PhotoImage";
import { Reveal } from "@/components/Reveal";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/StateBlocks";
import { formatDate } from "@/lib/format";
import policyImg from "@/assets/images/policy.webp";

export default function Policy() {
  const regions = useRegions();
  const bases = useBases();
  const { prefs } = useAppState();
  const [province, setProvince] = useState<string | null>(prefs?.provinceCode ?? "110000");
  const [page, setPage] = useState(1);
  const policies = usePolicies(province, page);

  const selected = regions.data?.find((p) => p.code === province);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6">
      <Reveal>
        <div className="grid items-center gap-6 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="grad-title text-3xl font-bold">分省政策库</h1>
            <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
              反就业歧视的国家法律在全国适用；本页按省份索引适用法规与地方政策。
              每张政策卡带官方链接与核实状态；省级实施细则未核实的明确标"待补充"，不编造。
            </p>
          </div>
          <PhotoImage
            src={policyImg}
            alt="手持笔在文件上书写，象征政策文本与留证记录"
            width={1200}
            height={800}
            className="rounded-2xl border"
          />
        </div>
      </Reveal>

      <Reveal stagger={60}>
        <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,320px)_1fr]">
          <div>
            <label className="mb-1 block text-sm font-medium">选择省份</label>
            <ProvinceSelect
              provinces={regions.data ?? []}
              value={province}
              onChange={(code) => {
                setProvince(code);
                setPage(1);
              }}
              allowNational={false}
            />
          </div>
          <div className="glass flex items-center rounded-xl px-4 py-3 text-sm text-muted-foreground">
            {selected
              ? `${selected.name} · ${selected.region} · ${selected.note ?? ""}`
              : "请选择省份"}
          </div>
        </div>
      </Reveal>

      {policies.isLoading ? (
        <LoadingBlock />
      ) : policies.isError ? (
        <ErrorState error={policies.error} onRetry={() => policies.refetch()} />
      ) : policies.data!.list.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="该省份暂无已收录政策" hint="国家法律同样适用；省级细则待补充核实。" />
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-4">
            {policies.data!.list.map((p, i) => {
              const basis = bases.data?.find((b) => b.url && b.url === p.url);
              return (
                <Reveal key={p.id} stagger={Math.min(i, 4) * 60}>
                  <article className="glass rounded-2xl p-5 transition-all duration-200 hover:-translate-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full border px-2.5 py-0.5 text-xs"
                        style={{ borderColor: "var(--line)", color: "var(--text-2)" }}
                      >
                        {p.category}
                      </span>
                      <span
                        className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                        style={{
                          borderColor: p.status === "verified" ? "var(--green)" : "var(--yellow)",
                          color: p.status === "verified" ? "var(--green)" : "var(--yellow)",
                        }}
                      >
                        {p.status === "verified"
                          ? "✓ 已核实"
                          : p.status === "pending"
                            ? "! 待核实"
                            : "已过期"}
                      </span>
                    </div>
                    <h2 className="mt-2 font-semibold leading-snug">{p.title}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {p.summary}
                    </p>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {p.issuer} · 发布 {formatDate(p.publishedAt)}
                      {basis?.verifiedAt ? ` · 依据核实日期 ${formatDate(basis.verifiedAt)}` : ""}
                      {p.url && (
                        <>
                          {" · "}
                          <a
                            href={p.url}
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
                  </article>
                </Reveal>
              );
            })}
          </div>
          {policies.data!.total > policies.data!.pageSize && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="min-h-11 rounded-lg border px-4 py-2 text-sm disabled:opacity-40"
                style={{ borderColor: "var(--line)" }}
              >
                上一页
              </button>
              <span className="tnum text-sm text-muted-foreground">
                {page} / {Math.ceil(policies.data!.total / policies.data!.pageSize)}
              </span>
              <button
                type="button"
                disabled={page >= Math.ceil(policies.data!.total / policies.data!.pageSize)}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-11 rounded-lg border px-4 py-2 text-sm disabled:opacity-40"
                style={{ borderColor: "var(--line)" }}
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
