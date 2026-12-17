"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase";

type AuthValue = {
  session: Session | null;
  loading: boolean;
  role: "owner" | "cashier" | null;
  signOut: () => Promise<string | null>;
};

const AuthContext = createContext<AuthValue>({ session: null, loading: true, role: null, signOut: async () => null });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = getSupabase();

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (!error) setSession(data.session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const value = useMemo<AuthValue>(() => ({
    session,
    loading,
    role: session?.user.app_metadata.role === "owner" ? "owner" : session?.user.app_metadata.role === "cashier" ? "cashier" : null,
    signOut: async () => {
      if (!supabase) return "Supabase authentication is not configured.";
      const { error } = await supabase.auth.signOut();
      return error?.message ?? null;
    },
  }), [session, loading, supabase]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
