// 全局应用状态：引导偏好（仅本机 localStorage）+ 引导开关 + 演示角标。
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ONBOARDING_KEY } from "@/shared/contracts";
import type { Identity } from "@/shared/contracts";
import { isDemoMode, isFallbackActive, onFallbackChange } from "@/lib/demo";
import { useSite } from "@/lib/queries";

export interface OnboardingPrefs {
  version: 1;
  provinceCode: string | null;
  identity: Identity | null;
  completedAt: string;
}

interface AppState {
  prefs: OnboardingPrefs | null;
  onboardingOpen: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  completeOnboarding: (p: { provinceCode: string | null; identity: Identity | null }) => void;
  demoMode: boolean;
  fallbackActive: boolean;
}

const Ctx = createContext<AppState | null>(null);

function readPrefs(): OnboardingPrefs | null {
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnboardingPrefs;
    return parsed.version === 1 ? parsed : null;
  } catch {
    return null;
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<OnboardingPrefs | null>(readPrefs);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [autoChecked, setAutoChecked] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(isFallbackActive);
  const demoMode = useMemo(() => isDemoMode(), []);
  const site = useSite();

  useEffect(() => {
    // 订阅前先同步一次：降级可能发生在挂载与订阅之间（StrictMode 双挂载亦然）。
    setFallbackActive(isFallbackActive());
    return onFallbackChange(setFallbackActive);
  }, []);

  // 首访自动弹引导：?demo=1 不自动弹；后台可关闭引导开关
  useEffect(() => {
    if (autoChecked) return;
    if (site.isLoading) return;
    setAutoChecked(true);
    const enabled = site.data?.onboardingEnabled ?? true;
    if (!demoMode && enabled && !readPrefs()) setOnboardingOpen(true);
  }, [autoChecked, demoMode, site.isLoading, site.data]);

  const openOnboarding = useCallback(() => {
    localStorage.removeItem(ONBOARDING_KEY);
    setPrefs(null);
    setOnboardingOpen(true);
  }, []);

  const closeOnboarding = useCallback(() => setOnboardingOpen(false), []);

  const completeOnboarding = useCallback(
    (p: { provinceCode: string | null; identity: Identity | null }) => {
      const next: OnboardingPrefs = { version: 1, ...p, completedAt: new Date().toISOString() };
      localStorage.setItem(ONBOARDING_KEY, JSON.stringify(next));
      setPrefs(next);
      setOnboardingOpen(false);
    },
    [],
  );

  const value = useMemo<AppState>(
    () => ({
      prefs,
      onboardingOpen,
      openOnboarding,
      closeOnboarding,
      completeOnboarding,
      demoMode,
      fallbackActive,
    }),
    [
      prefs,
      onboardingOpen,
      openOnboarding,
      closeOnboarding,
      completeOnboarding,
      demoMode,
      fallbackActive,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppState must be used within AppStateProvider");
  return ctx;
}
