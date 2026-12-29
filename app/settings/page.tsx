"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  LogOut,
  Trash2,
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
      showToast("Key removed", "info");
      return;
    }
    if (!GEMINI_KEY_FORMAT.test(cleaned)) {
      setKeyError('Google Gemini keys usually start with "AIza…".');
      return;
    }
    setKeyError(null);
    updateSettings({ geminiApiKey: cleaned });
    showToast("Gemini key saved", "success");
  };

  const handleSignOut = () => {
    signOut();
    router.push("/signin");
  };

  const handleDeleteAll = () => {
    deleteAllLocalData();
    signOut();
    setDeleteOpen(false);
    showToast("All device data deleted", "info");
    router.push("/");
  };

  const aiLabel = settings.geminiApiKey
    ? "Custom key saved"
    : serverKeyConfigured
    ? "Live AI active"
    : "Offline demo";

  return (
    <div className="max-w-[640px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <h1 className="text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
        Settings
      </h1>

      {/* General grouped list (macOS Settings style) */}
      <div className="surface-card rounded-[16px] divide-y divide-[var(--separator)] overflow-hidden">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[14.5px] font-semibold text-[var(--label)]">
              {session?.name}
            </p>
            <p className="text-[13px] text-[var(--label-2)]">
              {session?.isGuest ? "Guest profile" : session?.email}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleSignOut}>
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </Button>
        </div>

        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-[14.5px] font-medium text-[var(--label)]">Role</p>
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
              { value: "doer", label: "Task Doer" },
              { value: "giver", label: "Task Giver" },
            ]}
          />
        </div>

        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-[14.5px] font-medium text-[var(--label)]">
            Appearance
          </p>
          <SegmentedControl<ThemeMode>
            ariaLabel="Appearance theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "system", label: "System" },
            ]}
          />
        </div>
      </div>

      {/* AI Connection */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
            AI Connection
          </h2>
          <span className="text-[12px] font-medium text-[var(--label-2)]">
            {aiLabel}
          </span>
        </div>

        <form
          onSubmit={handleSaveKey}
          className="surface-card rounded-[16px] p-5 space-y-3"
        >
          <p className="text-[13px] text-[var(--label-2)]">
            Optional Google Gemini key. Stays in this browser and is never included in share links.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Input
                type={showKey ? "text" : "password"}
                aria-label="Google Gemini API key"
                placeholder="AIza…"
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setKeyError(null);
                }}
                className="pr-11 font-mono text-[13.5px] min-h-[40px]"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? "Hide key" : "Show key"}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--label)] cursor-pointer"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <Button type="submit" size="sm" variant="primary">
              Save
            </Button>
          </div>
          {keyError && (
            <p className="text-[12.5px] text-[var(--status-unclear-fg)] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{keyError}</span>
            </p>
          )}
        </form>
      </section>

      {/* Data */}
      <section className="space-y-2">
        <h2 className="px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          Privacy
        </h2>
        <div className="surface-card rounded-[16px] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-[14px] text-[var(--label-2)]">
            Delete all briefs, profiles, and settings on this device.
          </p>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Delete All Data
          </Button>
        </div>
      </section>

      <Sheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete all data on this device?"
        description="Removes every brief, request, profile, and setting saved in this browser."
      >
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDeleteAll}>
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
