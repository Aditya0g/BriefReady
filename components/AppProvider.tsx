"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  createGuestSession,
  loadSession,
  loadSettings,
  saveSession,
  saveSettings,
  updateUserRole,
} from "@/lib/storage";
import type { AppSettings, ThemeMode, UserRole, UserSession } from "@/lib/types";
import {
  ToastContainer,
  type ToastAction,
  type ToastMessage,
} from "@/components/ui/Toast";

interface AppContextValue {
  session: UserSession | null;
  role: UserRole;
  authReady: boolean;
  setSession: (session: UserSession | null) => void;
  setRole: (role: UserRole) => void;
  continueAsGuest: (role?: UserRole) => UserSession;
  signOut: () => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  showToast: (
    message: string,
    tone?: "info" | "success" | "warning" | "error",
    action?: ToastAction
  ) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeToDom(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", theme);
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = useState<UserSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [settings, setSettingsState] = useState<AppSettings>({ theme: "system" });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const initialSession = loadSession();
    const initialSettings = loadSettings();
    applyThemeToDom(initialSettings.theme);
    const id = window.requestAnimationFrame(() => {
      setSessionState(initialSession);
      setSettingsState(initialSettings);
      setAuthReady(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const setSession = useCallback((next: UserSession | null) => {
    saveSession(next);
    setSessionState(next);
  }, []);

  const setRole = useCallback((role: UserRole) => {
    const updated = updateUserRole(role);
    if (updated) {
      setSessionState(updated);
    }
  }, []);

  const continueAsGuest = useCallback((role: UserRole = "doer") => {
    const guest = createGuestSession(role);
    setSessionState(guest);
    return guest;
  }, []);

  const signOut = useCallback(() => {
    saveSession(null);
    setSessionState(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      if (patch.theme !== undefined) {
        applyThemeToDom(patch.theme);
      }
      return next;
    });
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      updateSettings({ theme });
    },
    [updateSettings]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      tone: "info" | "success" | "warning" | "error" = "info",
      action?: ToastAction
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone, action }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, action ? 5200 : 3200);
    },
    [dismissToast]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      role: session?.role ?? "doer",
      authReady,
      setSession,
      setRole,
      continueAsGuest,
      signOut,
      settings,
      updateSettings,
      theme: settings.theme,
      setTheme,
      showToast,
    }),
    [
      session,
      authReady,
      setSession,
      setRole,
      continueAsGuest,
      signOut,
      settings,
      updateSettings,
      setTheme,
      showToast,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
