"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  ShieldAlert,
  Sun,
  Trash2,
} from "lucide-react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/components/AppProvider";
import { deleteAllLocalData } from "@/lib/storage";
import type { ThemeMode } from "@/lib/types";

function SettingsContent() {
  const router = useRouter();
  const { session, signOut, theme, setTheme, settings, updateSettings, showToast } =
    useApp();

  const [apiKeyInput, setApiKeyInput] = useState(
    () => settings.geminiApiKey ?? ""
  );
  const [showKey, setShowKey] = useState(false);
  const [serverKeyConfigured, setServerKeyConfigured] = useState<boolean | null>(
    null
  );
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    fetch("/api/analyze")
      .then((r) => r.json())
      .then((data) => setServerKeyConfigured(Boolean(data.serverKey)))
      .catch(() => setServerKeyConfigured(null));
  }, []);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = apiKeyInput.trim();
    updateSettings({ geminiApiKey: cleaned || undefined });
    showToast(
      cleaned
        ? "Custom Gemini API key saved locally"
        : "Custom API key removed",
      "success"
    );
  };

  const handleClearKey = () => {
    setApiKeyInput("");
    updateSettings({ geminiApiKey: undefined });
    showToast("Custom API key removed", "info");
  };

  const handleSignOut = () => {
    signOut();
    showToast("Signed out", "info");
    router.push("/signin");
  };

  const handleDeleteAll = () => {
    deleteAllLocalData();
    signOut();
    setDeleteOpen(false);
    showToast("All local data deleted", "info");
    router.push("/");
  };

  return (
    <div className="max-w-[760px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
          Settings
        </h1>
        <p className="mt-1 text-[15px] text-[var(--label-2)]">
          Manage your local account, appearance, Gemini API key, and privacy preferences.
        </p>
      </div>

      {/* Account group */}
      <section aria-label="Account" className="space-y-2">
        <h2 className="px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          Account
        </h2>
        <div className="surface-card rounded-[18px] divide-y divide-[var(--separator)] overflow-hidden">
          <div className="p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[16px] font-semibold text-[var(--label)]">
                {session?.name}
              </p>
              <p className="text-[14px] text-[var(--label-2)]">
                {session?.email} ·{" "}
                {session?.isGuest ? "Local-Only Guest" : "Local Demo Account"}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </div>
      </section>

      {/* Appearance group */}
      <section aria-label="Appearance" className="space-y-2">
        <h2 className="px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          Appearance
        </h2>
        <div className="surface-card rounded-[18px] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {theme === "dark" ? (
              <Moon className="w-5 h-5 text-[var(--label-2)]" aria-hidden="true" />
            ) : theme === "light" ? (
              <Sun className="w-5 h-5 text-[var(--label-2)]" aria-hidden="true" />
            ) : (
              <Monitor className="w-5 h-5 text-[var(--label-2)]" aria-hidden="true" />
            )}
            <div>
              <p className="text-[15px] font-semibold text-[var(--label)]">
                Theme
              </p>
              <p className="text-[13px] text-[var(--label-2)]">
                Follows Apple light and dark semantic surfaces.
              </p>
            </div>
          </div>
          <SegmentedControl<ThemeMode>
            ariaLabel="Appearance theme"
            value={theme}
            onChange={(next) => {
              setTheme(next);
              showToast(`Theme set to ${next}`, "info");
            }}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "system", label: "System" },
            ]}
          />
        </div>
      </section>

      {/* Gemini API Key group */}
      <section aria-label="AI Provider" className="space-y-2">
        <h2 className="px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          AI Provider (Gemini 2.5 Flash)
        </h2>
        <div className="surface-card rounded-[18px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--label)]">
              <KeyRound className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Custom GEMINI_API_KEY Override</span>
            </div>
            {serverKeyConfigured !== null && (
              <span
                className="inline-flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1 rounded-full border"
                style={{
                  color: serverKeyConfigured
                    ? "var(--status-confirmed-fg)"
                    : "var(--label-2)",
                  backgroundColor: serverKeyConfigured
                    ? "var(--status-confirmed-bg)"
                    : "var(--surface-inset)",
                  borderColor: serverKeyConfigured
                    ? "var(--status-confirmed-border)"
                    : "var(--separator)",
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {serverKeyConfigured
                  ? "Server .env.local key active"
                  : "No server key — Demo fallback active"}
              </span>
            )}
          </div>

          <p className="text-[13px] text-[var(--label-2)] leading-relaxed">
            Optional. Stored only in this browser’s localStorage and sent only on analysis requests to your own server route. Never logged or persisted on the backend.
          </p>

          <form onSubmit={handleSaveKey} className="space-y-3">
            <div className="relative">
              <Input
                type={showKey ? "text" : "password"}
                aria-label="Gemini API key"
                placeholder="AIza..."
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                className="pr-12 font-mono text-[14px]"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" variant="primary">
                Save Key Locally
              </Button>
              {settings.geminiApiKey && (
                <Button size="sm" variant="secondary" onClick={handleClearKey}>
                  Remove Key
                </Button>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Privacy & Data group */}
      <section aria-label="Privacy and Data" className="space-y-2">
        <h2 className="px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          Privacy &amp; Data
        </h2>
        <div className="surface-card rounded-[18px] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 max-w-[460px]">
            <ShieldAlert
              className="w-5 h-5 text-[var(--status-review-fg)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="text-[15px] font-semibold text-[var(--label)]">
                Delete All Local Data
              </p>
              <p className="text-[13px] text-[var(--label-2)] mt-0.5">
                Permanently removes all saved briefs, local accounts, session state, and custom API keys from this browser.
              </p>
            </div>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete All Local Data
          </Button>
        </div>
      </section>

      <Sheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete all local data?"
        description="This clears every brief, account, session, and setting stored in this browser. Sample briefs will reload the next time you visit the dashboard."
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDeleteAll}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete Everything
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AuthGuard>
      <SettingsContent />
    </AuthGuard>
  );
}
