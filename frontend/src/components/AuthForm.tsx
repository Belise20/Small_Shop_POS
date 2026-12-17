"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { ArrowLeft, Boxes } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type Mode = "login" | "signup" | "forgot" | "reset";

const copy = {
  login: { title: "Welcome back", subtitle: "Sign in to pick up where your shop left off.", submit: "Sign in" },
  signup: { title: "Create your account", subtitle: "Your new workspace is just a few details away.", submit: "Create account" },
  forgot: { title: "Reset your password", subtitle: "We’ll send a secure reset link to your email.", submit: "Send reset link" },
  reset: { title: "Choose a new password", subtitle: "Use at least 8 characters for your new password.", submit: "Save new password" },
};

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    const supabase = getSupabase();
    if (!supabase) {
      setError("Authentication is not configured. Add the Supabase URL and anon key to the frontend environment.");
      setBusy(false);
      return;
    }

    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const fullName = String(form.get("fullName") ?? "").trim();
    let authError: string | null = null;
    if (mode === "signup") {
      const { data, error: resultError } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
      authError = resultError?.message ?? null;
      if (!resultError && !data.session) {
        setMessage("Check your email to confirm your account, then sign in. New accounts start with the cashier role.");
      }
    } else if (mode === "login") {
      const { error: resultError } = await supabase.auth.signInWithPassword({ email, password });
      authError = resultError?.message ?? null;
    } else if (mode === "forgot") {
      const { error: resultError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/reset-password` });
      authError = resultError?.message ?? null;
      if (!resultError) setMessage("If an account exists for that address, a password reset link is on its way.");
    } else {
      const { error: resultError } = await supabase.auth.updateUser({ password });
      authError = resultError?.message ?? null;
      if (!resultError) setMessage("Your password has been updated. You can now sign in.");
    }

    if (authError) setError(authError);
    else if (mode === "login") {
      const { data } = await supabase.auth.getSession();
      const role = data.session?.user.app_metadata.role;
      if (role !== "owner" && role !== "cashier") {
        await supabase.auth.signOut();
        setError("Your account is missing a shop role. Ask an owner to check the Supabase role setup.");
      } else {
        router.replace("/app");
      }
    }
    setBusy(false);
  }

  const current = copy[mode];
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
          <form onSubmit={submit}>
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
