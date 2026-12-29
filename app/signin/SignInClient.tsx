"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ClipboardEdit,
  Eye,
  EyeOff,
  FileCheck2,
  Loader2,
  ShieldAlert,
  UserCheck,
  Wrench,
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
      setError("Please enter a valid display name or leave it blank.");
      return;
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      setError("Please enter a valid email address (for example, name@domain.com).");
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
        mode === "signin"
          ? `Welcome back, ${result.session.name}`
          : "Account created on this device",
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
      `Continuing as Guest (${role === "giver" ? "Task Giver" : "Task Doer"})`,
      "info"
    );
    router.push(destination);
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-10 sm:py-12">
      <div className="surface-card rounded-[24px] p-6 sm:p-8 w-full max-w-[460px]">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-[14px] bg-[var(--accent)] text-white inline-flex items-center justify-center mb-4">
            <FileCheck2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {mode === "signin" ? "Welcome back" : "Create your profile"}
          </h1>
          <p className="mt-1.5 text-[14px] text-[var(--label-2)]">
            Your briefs and profile stay right in this browser.
          </p>
        </div>

        {/* Role Selector */}
        <fieldset className="mb-6">
          <legend className="text-[13px] font-semibold text-[var(--label)] mb-2">
            How will you use BriefReady?
          </legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                {
                  id: "giver" as const,
                  title: "I give tasks",
                  desc: "Client, manager, or founder",
                  Icon: ClipboardEdit,
                },
                {
                  id: "doer" as const,
                  title: "I do tasks",
                  desc: "Freelancer, agency, or builder",
                  Icon: Wrench,
                },
              ] as const
            ).map(({ id, title, desc, Icon }) => {
              const active = role === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRole(id)}
                  className={`text-left rounded-[16px] p-3.5 border transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? "bg-[var(--accent-soft)] border-[var(--accent)]"
                      : "bg-[var(--surface-2)] border-[var(--separator)] hover:border-[var(--separator-strong)]"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mb-2 ${
                      active ? "text-[var(--accent)]" : "text-[var(--label-2)]"
                    }`}
                    aria-hidden="true"
                  />
                  <p className="text-[14px] font-semibold text-[var(--label)]">
                    {title}
                  </p>
                  <p className="text-[12px] text-[var(--label-2)] mt-0.5 leading-snug">
                    {desc}
                  </p>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[12px] text-[var(--label-3)]">
            You can switch roles anytime from your account menu or Settings.
          </p>
        </fieldset>

        <div className="mb-5">
          <SegmentedControl<AuthMode>
            ariaLabel="Account mode"
            fullWidth
            value={mode}
            onChange={switchMode}
            options={[
              { value: "signin", label: "Existing Account" },
              { value: "signup", label: "Create Account" },
            ]}
          />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode === "signup" && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
              >
                Display Name <span className="text-[var(--label-3)]">(optional)</span>
              </label>
              <Input
                id="auth-name"
                type="text"
                autoComplete="name"
                placeholder="Alex Rivera"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
            >
              Email
            </label>
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="you@studio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-12"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[12px] px-3.5 py-2.5 bg-[var(--status-review-bg)] border border-[var(--status-review-border)] text-[13px] text-[var(--status-review-fg)] flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Please wait…</span>
              </>
            ) : mode === "signin" ? (
              "Continue"
            ) : (
              "Create Account"
            )}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3 text-[12px] text-[var(--label-3)]">
          <div className="h-px flex-1 bg-[var(--separator)]" />
          <span>or</span>
          <div className="h-px flex-1 bg-[var(--separator)]" />
        </div>

        <Button variant="secondary" className="w-full" onClick={handleGuest}>
          <UserCheck className="w-4 h-4" aria-hidden="true" />
          <span>
            Continue as Guest ({role === "giver" ? "Task Giver" : "Task Doer"})
          </span>
        </Button>

        <p className="mt-5 text-[12px] text-center text-[var(--label-3)] leading-relaxed">
          No external account is created. Everything stays private on this device unless you share a brief link.
        </p>
      </div>
    </div>
  );
}
