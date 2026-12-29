"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Eye,
  EyeOff,
  FileCheck2,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useApp } from "@/components/AppProvider";
import { registerLocalAccount, signInLocalAccount } from "@/lib/storage";
import type { UserRole } from "@/lib/types";

type AuthMode = "signin" | "signup";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function SignInClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session, authReady, setSession, continueAsGuest, showToast } = useApp();

  const nextParam = searchParams.get("next");
  const destination =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/dashboard";

  const [mode, setMode] = useState<AuthMode>("signin");
  const [role, setRole] = useState<UserRole>("doer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authReady && session) {
      router.replace(destination);
    }
  }, [authReady, session, router, destination]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setPassword("");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "signup" && name.length > 0 && name.trim().length === 0) {
      setError("Enter a display name or leave it blank.");
      return;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError("Enter a valid email address (for example, name@domain.com).");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === "signin"
          ? await signInLocalAccount(email, password, role)
          : await registerLocalAccount(email, password, name, role);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSession(result.session);
      showToast(
        mode === "signin" ? `Welcome back, ${result.session.name}` : "Profile created",
        "success"
      );
      router.push(destination);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = () => {
    continueAsGuest(role);
    showToast(
      `Signed in as Guest (${role === "giver" ? "Task Giver" : "Task Doer"})`,
      "info"
    );
    router.push(destination);
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="surface-card rounded-[22px] p-7 w-full max-w-[400px] space-y-5">
        <div className="text-center">
          <div className="w-10 h-10 rounded-[12px] bg-[var(--accent)] text-white inline-flex items-center justify-center mb-3">
            <FileCheck2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {mode === "signin" ? "Sign in to BriefReady" : "Create profile"}
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--label-2)]">
            Everything stays private on this device.
          </p>
        </div>

        {/* Clean segmented role choice */}
        <div className="space-y-1.5 text-center">
          <SegmentedControl<UserRole>
            ariaLabel="How will you use BriefReady?"
            fullWidth
            value={role}
            onChange={setRole}
            options={[
              { value: "doer", label: "I do tasks" },
              { value: "giver", label: "I give tasks" },
            ]}
          />
          <p className="text-[12px] text-[var(--label-3)]">
            {role === "giver"
              ? "Write clear requests and answer questions."
              : "Turn messages into verified briefs."}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          {mode === "signup" && (
            <Input
              id="auth-name"
              type="text"
              autoComplete="name"
              aria-label="Display name (optional)"
              placeholder="Display name (optional)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}

          <Input
            id="auth-email"
            type="email"
            autoComplete="email"
            aria-label="Email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <div className="relative">
            <Input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              autoComplete={
                mode === "signin" ? "current-password" : "new-password"
              }
              aria-label="Password"
              placeholder="Password (6+ characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--label)] cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="text-[13px] text-[var(--status-review-fg)] flex items-start gap-1.5 px-1"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : mode === "signin" ? (
              "Continue"
            ) : (
              "Create Account"
            )}
          </Button>
        </form>

        <div className="space-y-2.5 pt-1 border-t border-[var(--separator)]">
          <Button variant="secondary" className="w-full" onClick={handleGuest}>
            Continue as Guest
          </Button>

          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="w-full text-center text-[13px] font-medium text-[var(--accent)] hover:underline cursor-pointer pt-1"
          >
            {mode === "signin"
              ? "New here? Create an account"
              : "Already have a profile? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
