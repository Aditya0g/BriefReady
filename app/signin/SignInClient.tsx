"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, FileCheck2, Loader2, ShieldAlert } from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { LAST_EMAIL_KEY, useApp } from "@/components/AppProvider";
import type { UserRole } from "@/lib/types";

type AuthMode = "signin" | "signup";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function SignInClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session, authReady, signIn, signUp, continueAsGuest, showToast } = useApp();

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
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirectedRef = useRef(false);

  // Pre-fill last used email cleanly after mount (no hydration mismatch)
  useEffect(() => {
    try {
      const last = window.localStorage.getItem(LAST_EMAIL_KEY);
      if (last) {
        const frame = window.requestAnimationFrame(() => {
          setEmail((prev) => prev || last);
        });
        return () => window.cancelAnimationFrame(frame);
      }
    } catch {
      // ignore
    }
  }, []);

  // Single-fire redirect when session becomes active (prevents double navigation)
  useEffect(() => {
    if (authReady && session && !redirectedRef.current) {
      redirectedRef.current = true;
      router.replace(destination);
    }
  }, [authReady, session, router, destination]);

  const navigateOnce = () => {
    if (redirectedRef.current) return;
    redirectedRef.current = true;
    router.replace(destination);
  };

  const switchMode = (next: AuthMode, keepPassword = false) => {
    setMode(next);
    if (!keepPassword) setPassword("");
    setError(null);
    setErrorCode(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);

    if (mode === "signup" && name.trim().length === 0) {
      setError("Enter your name.");
      return;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError("Enter a valid email address.");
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
          ? await signIn(email.trim(), password)
          : await signUp(name.trim(), email.trim(), password, role);

      if (!result.ok) {
        setError(result.error);
        setErrorCode(
          "code" in result && typeof result.code === "string"
            ? result.code
            : null
        );
        return;
      }

      showToast(
        mode === "signin" ? `Welcome back, ${result.session.name}` : "Account created",
        "success"
      );
      navigateOnce();
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async (guestRole: UserRole) => {
    setSubmitting(true);
    try {
      const guest = await continueAsGuest(guestRole);
      if (!guest) return;
      showToast(`Guest · ${guestRole === "giver" ? "Giver" : "Doer"}`, "info");
      navigateOnce();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="surface-card rounded-[22px] p-7 w-full max-w-[390px] space-y-5">
        <div className="text-center">
          <div className="w-10 h-10 rounded-[12px] bg-[var(--accent)] text-white inline-flex items-center justify-center mb-3">
            <FileCheck2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {mode === "signin" ? "Sign in" : "Create account"}
          </h1>
        </div>

        {mode === "signup" && (
          <SegmentedControl<UserRole>
            ariaLabel="Account role"
            fullWidth
            value={role}
            onChange={setRole}
            options={[
              { value: "doer", label: "I do tasks" },
              { value: "giver", label: "I give tasks" },
            ]}
          />
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          {mode === "signup" && (
            <Input
              id="auth-name"
              type="text"
              autoComplete="name"
              aria-label="Name"
              placeholder="Your name"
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
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              aria-label="Password"
              placeholder="Password"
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
            <div role="alert" className="space-y-1.5 px-1">
              <p className="text-[13px] text-[var(--status-review-fg)] flex items-start gap-1.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </p>
              {errorCode === "USER_NOT_FOUND" && (
                <button
                  type="button"
                  onClick={() => switchMode("signup", true)}
                  className="text-[12.5px] font-semibold text-[var(--accent)] hover:underline cursor-pointer pl-5.5"
                >
                  Create this account →
                </button>
              )}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              "Continue"
            )}
          </Button>
        </form>

        <div className="space-y-2.5 pt-3 border-t border-[var(--separator)]">
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => void handleGuest("doer")}
            >
              Guest (Doer)
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => void handleGuest("giver")}
            >
              Guest (Giver)
            </Button>
          </div>

          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="w-full text-center text-[13px] font-medium text-[var(--accent)] hover:underline cursor-pointer pt-1"
          >
            {mode === "signin" ? "Create account" : "Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
