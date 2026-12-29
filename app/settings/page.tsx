"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  ShieldAlert,
  Sun,
  Trash2,
  Wrench,
} from "lucide-react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/components/AppProvider";
import { deleteAllLocalData } from "@/lib/storage";
import type { ThemeMode, UserRole } from "@/lib/types";

const GEMINI_KEY_FORMAT = /^AIza[\w-]{20,}$/;

function SettingsContent() {
  const router = useRouter();
  const {
    session,
    role,
    setRole,
    signOut,
    theme,
    setTheme,
    settings,
    updateSettings,
    showToast,
  } = useApp();

  const [apiKeyInput, setApiKeyInput] = useState(
    () => settings.geminiApiKey ?? ""
  );
  const [keyError, setKeyError] = useState<string | null>(null);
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
    if (!cleaned) {
      setKeyError(null);
      updateSettings({ geminiApiKey: undefined });
      showToast("Custom API key removed", "info");
      return;
    }
    if (!GEMINI_KEY_FORMAT.test(cleaned)) {
      setKeyError(
        'That does not look like a Google AI Studio key (keys usually start with "AIza…").'
      );
      return;
    }
    setKeyError(null);
    updateSettings({ geminiApiKey: cleaned });
    showToast("Custom Gemini key saved", "success");
  };

  const handleClearKey = () => {
    setApiKeyInput("");
    setKeyError(null);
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
    showToast("All device data deleted", "info");
    router.push("/");
  };

  const aiStatus = settings.geminiApiKey
    ? {
        label: "Custom browser key saved",
        tone: "active" as const,
      }
    : serverKeyConfigured
    ? {
        label: "Live Gemini active",
        tone: "active" as const,
      }
    : {
        label: "Offline demo mode active",
        tone: "neutral" as const,
      };

  return (
    <div className="max-w-[760px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
          Settings
        </h1>
        <p className="mt-1 text-[15px] text-[var(--label-2)]">
          Manage your role, appearance, AI connection, and privacy preferences.
        </p>
      </div>

      {/* Role switcher */}
      <section aria-label="Role" className="space-y-2">
        <h2 className="px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          Your Role
        </h2>
        <div className="surface-card rounded-[18px] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {role === "giver" ? (
              <ClipboardEdit className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
            ) : (
              <Wrench className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
            )}
            <div>
              <p className="text-[15px] font-semibold text-[var(--label)]">
                {role === "giver" ? "Task Giver" : "Task Doer"}
              </p>
              <p className="text-[13px] text-[var(--label-2)]">
                {role === "giver"
                  ? "Write guided requests and answer open questions."
                  : "Review incoming messages, verify quotes, and ask questions."}
              </p>
            </div>
          </div>
          <SegmentedControl<UserRole>
            ariaLabel="Switch role"
            value={role}
            onChange={(next) => {
              setRole(next);
              showToast(
                `Switched to ${next === "giver" ? "Task Giver" : "Task Doer"}`,
                "info"
              );
            }}
            options={[
              { value: "giver", label: "Task Giver" },
              { value: "doer", label: "Task Doer" },
            ]}
          />
        </div>
      </section>

      {/* Account group */}
      <section aria-label="Account" className="space-y-2">
        <h2 className="px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          Account
        </h2>
        <div className="surface-card rounded-[18px] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[16px] font-semibold text-[var(--label)]">
              {session?.name}
            </p>
            <p className="text-[14px] text-[var(--label-2)]">
              {session?.isGuest ? "Guest profile (this device only)" : session?.email}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleSignOut}>
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </Button>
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
                Match your device or choose Light or Dark.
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

      {/* AI Provider group */}
      <section aria-label="AI Provider" className="space-y-2">
        <h2 className="px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          AI Connection
        </h2>
        <div className="surface-card rounded-[18px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--label)]">
              <KeyRound className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Personal Google Gemini Key</span>
            </div>
            <span
              className="inline-flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1 rounded-full border"
              style={{
                color:
                  aiStatus.tone === "active"
                    ? "var(--status-confirmed-fg)"
                    : "var(--label-2)",
                backgroundColor:
                  aiStatus.tone === "active"
                    ? "var(--status-confirmed-bg)"
                    : "var(--surface-inset)",
                borderColor:
                  aiStatus.tone === "active"
                    ? "var(--status-confirmed-border)"
                    : "var(--separator)",
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {aiStatus.label}
            </span>
          </div>

          <p className="text-[13px] text-[var(--label-2)] leading-relaxed">
            Optional. BriefReady works offline out of the box using the built-in analyzer. Add your own Google Gemini key to run live analysis — it stays on this device and is never included in share links.
          </p>

          <form onSubmit={handleSaveKey} className="space-y-3">
            <div className="relative">
              <Input
                type={showKey ? "text" : "password"}
                aria-label="Google Gemini API key"
                placeholder="AIza..."
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setKeyError(null);
                }}
                className="pr-12 font-mono text-[14px]"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {keyError && (
              <p className="text-[13px] text-[var(--status-unclear-fg)] flex items-start gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{keyError}</span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" variant="primary">
                Save Key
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
                Delete All Data on This Device
              </p>
              <p className="text-[13px] text-[var(--label-2)] mt-0.5">
                Removes all saved briefs, requests, profiles, and your personal AI key from this browser.
              </p>
            </div>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete All Data
          </Button>
        </div>
      </section>

      <Sheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete all data on this device?"
        description="This permanently clears every brief, request, profile, and setting saved in this browser."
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
