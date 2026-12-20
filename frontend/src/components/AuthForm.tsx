"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, Boxes } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { api } from "@/lib/api";
import { getSupabase } from "@/lib/supabase";

type Mode = "login" | "signup" | "forgot" | "reset";

const copy = {
  login: { title: "Welcome back", subtitle: "Sign in to pick up where your shop left off.", submit: "Sign in" },
  signup: { title: "Create your account", subtitle: "Your new workspace is just a few details away.", submit: "Create account" },
  forgot: { title: "Reset your password", subtitle: "We’ll send a secure reset link to your email.", submit: "Send reset link" },
  reset: { title: "Choose a new password", subtitle: "Use at least 8 characters for your new password.", submit: "Save new password" },
};

async function verifySession(session: Session, supabase: NonNullable<ReturnType<typeof getSupabase>>) {
  const tokenRole = session.user.app_metadata.role;
  if (tokenRole !== "owner" && tokenRole !== "cashier") {
    await supabase.auth.signOut();
    throw new Error("Your account is missing a shop role. Ask an owner to check the Supabase role setup.");
  }
  if (session.user.app_metadata.approved !== true) {
    await supabase.auth.signOut();
    throw new Error("Your cashier account is waiting for owner approval.");
  }

  const user = await api<{ role: string }>("/auth/me/");
  if (user.role !== tokenRole) {
    await supabase.auth.signOut();
    throw new Error("Your shop role could not be verified. Sign in again or ask an owner to check your account.");
  }
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const url = new URL(window.location.href);
    if (mode === "login" && url.searchParams.get("error") === "role") {
      setError("Your account is missing a shop role. Ask an owner to check the Supabase role setup.");
    }

    if (url.searchParams.has("email") || url.searchParams.has("password")) {
      url.searchParams.delete("email");
      url.searchParams.delete("password");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const fullName = String(form.get("fullName") ?? "").trim();
    try {
      const supabase = getSupabase();
      if (!supabase) {
        setError("Authentication is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to the frontend environment (Vercel Project Settings → Environment Variables for the live site), then redeploy.");
        return;
      }

      if (mode === "signup") {
        const { data, error: resultError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (resultError) throw resultError;
        if (!data.session) {
          setMessage("Check your email to confirm your account. Then ask the owner to approve your cashier account before signing in.");
          return;
        }
        await verifySession(data.session, supabase);
        router.replace("/app");
        return;
      }

      if (mode === "login") {
        const { data, error: resultError } = await supabase.auth.signInWithPassword({ email, password });
        if (resultError) throw resultError;
        if (!data.session) throw new Error("Sign-in completed without an access session. Please try again.");
        await verifySession(data.session, supabase);
        router.replace("/app");
        return;
      }

      if (mode === "forgot") {
        const { error: resultError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (resultError) throw resultError;
        setMessage("If an account exists for that address, a password reset link is on its way.");
        return;
      }

      const { error: resultError } = await supabase.auth.updateUser({ password });
      if (resultError) throw resultError;
      setMessage("Your password has been updated. You can now sign in.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const current = copy[mode];
  const formAction = mode === "signup" ? "/signup"
    : mode === "forgot" ? "/forgot-password"
    : mode === "reset" ? "/auth/reset-password"
    : "/login";
  return (
    <main className="auth-page">
      <aside className="auth-side">
        <Link className="brand" href="/"><span className="brand-mark"><Boxes size={18} /></span> Cornerstone</Link>
        <div className="auth-message"><span className="eyebrow">A better rhythm for your shop</span><h1>Good days start with a clear view.</h1><p>Keep checkout moving, stay on top of stock, and bring your whole team onto the same page.</p></div>
        <p className="auth-aside-note">A simple workspace for independent retail.</p>
      </aside>
      <section className="auth-form-wrap">
        <div className="auth-form">
          <Link className="text-link" href="/"><ArrowLeft size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />Back to home</Link>
          <h2 style={{ marginTop: 28 }}>{current.title}</h2><p>{current.subtitle}</p>
          <form action={formAction} method="post" onSubmit={submit}>
            {mode === "signup" && <div className="field"><label htmlFor="fullName">Your name</label><input id="fullName" name="fullName" autoComplete="name" required maxLength={100} /></div>}
            {mode !== "reset" && <div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" required /></div>}
            {mode !== "forgot" && <div className="field"><label htmlFor="password">{mode === "reset" ? "New password" : "Password"}</label><input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required /></div>}
            {error && <div className="notice error" role="alert">{error}</div>}
            {message && <div className="notice" role="status">{message}</div>}
            <button className="button" style={{ width: "100%", marginTop: 5 }} disabled={busy}>{busy ? "Please wait…" : current.submit}</button>
          </form>
          {mode === "login" && <p className="auth-foot"><Link className="text-link" href="/forgot-password">Forgot password?</Link><br /><span style={{ display: "inline-block", marginTop: 14 }}>New here? <Link className="text-link" href="/signup">Create an account</Link></span></p>}
          {mode === "signup" && <p className="auth-foot">Already have an account? <Link className="text-link" href="/login">Sign in</Link></p>}
          {(mode === "forgot" || mode === "reset") && <p className="auth-foot"><Link className="text-link" href="/login">Return to sign in</Link></p>}
          {mode === "signup" && <p className="subtext" style={{ textAlign: "center", marginTop: 20 }}>Accounts start as cashiers. An owner must assign owner access.</p>}
        </div>
      </section>
    </main>
  );
}
