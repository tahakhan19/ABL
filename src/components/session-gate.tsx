"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";

export function SessionGate({ children }: { children: ReactNode }) {
  const supabase = getSupabaseClient();
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (authError) setError(authError.message);
  }

  if (!supabase) return <><section className="module-card setup-card"><div className="setup-icon">!</div><div><h2>Connect Supabase to enable saving</h2><p>The form fields are shown below, but data cannot load or save until the Supabase project is connected to Vercel and the ARMMS migrations are applied.</p></div></section>{children}</>;
  if (!session) return <section className="module-card auth-card"><div><p className="eyebrow">STAFF ACCESS</p><h2>Sign in to continue</h2><p className="module-muted">Use the staff account created for ARMMS in Supabase.</p></div><form className="form-grid auth-form" onSubmit={signIn}><label>Email<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className="form-error">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? "Signing inâ€¦" : "Sign in"}</button></form></section>;
  return <>{children}</>;
}

