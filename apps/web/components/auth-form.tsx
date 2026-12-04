"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Wallet } from "lucide-react";
import Button from "./ui/button";
import Card from "./ui/card";
import Dialog from "./ui/dialog";
import WizardConnect from "./wizard-connect";
import { Field, Input } from "./ui/field";
import { cn } from "@/lib/cn";

function buttonLink(className: string) {
  return cn(
    "inline-flex h-10 items-center rounded-md px-4 text-body font-medium transition-colors",
    className,
  );
}

export default function AuthForm() {
  const [mode, setMode] = useState<"signin" | "create">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
  const passwordValid = password.length >= 8;
  const confirmValid = mode === "create" ? confirm === password : true;
  const canSubmit = emailValid && passwordValid && confirmValid;

  function submit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    if (!canSubmit) return;
    setSubmitting(true);
    // Demo only: no backend yet.
    setTimeout(() => {
      setSubmitting(false);
      setDone(true);
    }, 900);
  }

  if (done) {
    return (
      <Card className="p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-green-600 dark:text-green-300" />
        <h2 className="mt-3 text-headline text-ink">You&apos;re signed in</h2>
        <p className="mt-1 text-body-sm text-ink-muted">
          Your wallet stays the on-chain authority; the account only manages your
          channel, plans and links.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link
            href="/dashboard"
            className={buttonLink("bg-cyan-500 text-on-accent hover:bg-cyan-600")}
          >
            Dashboard
          </Link>
          <Link
            href="/channel/1/manage"
            className={buttonLink("border border-border bg-paper text-ink hover:bg-paper-muted")}
          >
            Manage channel
          </Link>
        </div>
        <Button
          variant="ghost"
          className="mt-4"
          onClick={() => {
            setDone(false);
            setAttempted(false);
          }}
        >
          Sign out
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <div className="flex rounded-pill border border-border bg-paper-muted p-1">
        <button
          type="button"
          onClick={() => setMode("signin")}
          className={cn(
            "flex-1 rounded-pill px-3 py-1.5 text-body-sm transition-colors",
            mode === "signin"
              ? "bg-cyan-500 text-on-accent"
              : "text-ink-muted hover:text-ink",
          )}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => setMode("create")}
          className={cn(
            "flex-1 rounded-pill px-3 py-1.5 text-body-sm transition-colors",
            mode === "create"
              ? "bg-cyan-500 text-on-accent"
              : "text-ink-muted hover:text-ink",
          )}
        >
          Create account
        </button>
      </div>

      <h2 className="mt-5 text-headline text-ink">
        {mode === "signin" ? "Welcome back" : "Create your account"}
      </h2>
      <p className="mt-1 text-body-sm text-ink-muted">
        {mode === "signin"
          ? "Sign in to manage your channel, plans and subscriptions."
          : "An account manages your channel, plans and links. Your wallet remains the on-chain authority."}
      </p>

      <form className="mt-4 space-y-4" onSubmit={submit} noValidate>
        <Field
          label="Email"
          required
          error={attempted && !emailValid ? "Enter a valid email." : undefined}
        >
          {(props) => (
            <Input
              {...props}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          )}
        </Field>

        <Field
          label="Password"
          required
          hint="At least 8 characters."
          error={attempted && !passwordValid ? "At least 8 characters." : undefined}
        >
          {(props) => (
            <Input
              {...props}
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>

        {mode === "create" && (
          <Field
            label="Confirm password"
            required
            error={
              attempted && !confirmValid ? "Passwords don't match." : undefined
            }
          >
            {(props) => (
              <Input
                {...props}
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            )}
          </Field>
        )}

        <Button
          type="submit"
          className="w-full"
          loading={submitting}
          disabled={submitting}
        >
          {submitting
            ? mode === "signin"
              ? "Signing in…"
              : "Creating…"
            : mode === "signin"
              ? "Sign in"
              : "Create account"}
        </Button>
      </form>

      {/* Hidden until NFT accounts are ready — wallet login needs them. */}
      <div className="hidden">
        <div className="my-5 flex items-center gap-3 text-body-sm text-ink-subtle">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>

        <Button
          variant="secondary"
          className="w-full"
          onClick={() => setWalletOpen(true)}
        >
          <Wallet className="h-4 w-4" />
          Continue with wallet
        </Button>
      </div>

      <p className="mt-4 text-body-sm text-ink-subtle">
        Your wallet is the on-chain authority. The account only manages off-chain
        data — channel, plans, and subscription links.
      </p>

      <Dialog
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        title="Connect wallet"
        description="WizardConnect"
      >
        <WizardConnect
          onConnected={() => {
            setWalletOpen(false);
            setDone(true);
          }}
        />
      </Dialog>
    </Card>
  );
}