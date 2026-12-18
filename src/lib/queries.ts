// TanStack Query hooks：内容类 staleTime 0（后台热改 → 前台刷新即变），统计类 30s。
import { useQuery } from "@tanstack/react-query";
import type {
  JdSample,
  LegalBasis,
  Page,
  Policy,
  Province,
  Rule,
  ScanResult,
  SiteConfig,
  StatsOverview,
} from "@/shared/contracts";
import { api } from "./api";

export const queryKeys = {
  site: ["site"] as const,
  regions: ["regions"] as const,
  rules: ["rules"] as const,
  bases: ["bases"] as const,
  samples: ["samples"] as const,
  policies: (code: string, page: number) => ["policies", code, page] as const,
  region: (code: string) => ["region", code] as const,
  stats: (days: number, province: string | null) => ["stats", days, province] as const,
  history: ["history"] as const,
  scan: (id: string) => ["scan", id] as const,
};

export function useSite() {
  return useQuery({
    queryKey: queryKeys.site,
    queryFn: () => api<SiteConfig>("/site"),
    staleTime: 0,
  });
}

export function useRegions() {
  return useQuery({
    queryKey: queryKeys.regions,
    queryFn: () => api<Province[]>("/regions"),
    staleTime: 0,
  });
}

export function useRules() {
  return useQuery({
    queryKey: queryKeys.rules,
    queryFn: () => api<Rule[]>("/rules"),
    staleTime: 0,
  });
}

export function useBases() {
  return useQuery({
    queryKey: queryKeys.bases,
    queryFn: () => api<LegalBasis[]>("/bases"),
    staleTime: 0,
  });
}

export function useSamples() {
  return useQuery({
    queryKey: queryKeys.samples,
    queryFn: () => api<JdSample[]>("/samples"),
    staleTime: 0,
  });
}

export function usePolicies(code: string | null, page = 1) {
  return useQuery({
    queryKey: queryKeys.policies(code ?? "", page),
    queryFn: () => api<Page<Policy>>(`/policies?province=${code}&page=${page}&pageSize=20`),
    enabled: !!code,
    staleTime: 0,
  });
}

export function useStats(days: number, province: string | null) {
  return useQuery({
    queryKey: queryKeys.stats(days, province),
    queryFn: () =>
      api<StatsOverview>(
        `/stats/overview?days=${days}${province ? `&province=${province}` : ""}`,
      ),
    staleTime: 30_000,
  });
}

export interface HistoryItem {
  scanId: string;
  score: number;
  createdAt: string;
  hitCount: number;
}

export function useScanHistory() {
  return useQuery({
    queryKey: queryKeys.history,
    queryFn: () => api<HistoryItem[]>("/scans"),
    staleTime: 0,
  });
}

export function useScan(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.scan(id ?? ""),
    queryFn: () => api<ScanResult>(`/scans/${id}`),
    enabled: !!id,
    staleTime: 0,
    retry: 0,
  });
}