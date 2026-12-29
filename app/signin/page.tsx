"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, Loader2, ShieldAlert, UserCheck } from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useApp } from "@/components/AppProvider";
import { registerLocalAccount, signInLocalAccount } from "@/lib/storage";

type AuthMode = "signin" | "signup";

export default function SignInPage() {
  const router = useRouter();
  const { session, authReady, setSession, continueAsGuest, showToast } = useApp();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authReady && session) {
      router.replace("/dashboard");
    }
  }, [authReady, session, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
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
          ? await signInLocalAccount(email, password)
          : await registerLocalAccount(email, password, name);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSession(result.session);
      showToast(
        mode === "signin"
          ? `Welcome back, ${result.session.name}`
          : "Local account created",
        "success"
      );
      router.push("/dashboard");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = () => {
    continueAsGuest();
    showToast("Continuing as Guest (local-only session)", "info");
    router.push("/dashboard");
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="surface-card rounded-[24px] p-7 sm:p-8 w-full max-w-[440px]">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-[14px] bg-[var(--accent)] text-white inline-flex items-center justify-center mb-4">
            <FileCheck2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {mode === "signin" ? "Sign in to BriefReady" : "Create your account"}
          </h1>
          <p className="mt-1.5 text-[14px] text-[var(--label-2)]">
            Local demo auth — runs 100% in your browser with zero external database setup.
          </p>
        </div>

        <div className="mb-6">
          <SegmentedControl<AuthMode>
            ariaLabel="Authentication mode"
            fullWidth
            value={mode}
            onChange={(next) => {
              setMode(next);
              setError(null);
            }}
            options={[
              { value: "signin", label: "Sign In" },
              { value: "signup", label: "Create Account" },
            ]}
          />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
              >
                Display Name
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
              required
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
            <Input
              id="auth-password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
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
              "Sign In"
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

        <Button
          variant="secondary"
          className="w-full"
          onClick={handleGuest}
        >
          <UserCheck className="w-4 h-4" aria-hidden="true" />
          <span>Continue as Guest (Local-Only)</span>
        </Button>

        <p className="mt-5 text-[12px] text-center text-[var(--label-3)] leading-relaxed">
          Credentials are hashed with SHA-256 and stored solely in this browser’s localStorage.
        </p>
      </div>
    </div>
  );
}
