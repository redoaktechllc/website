// The browser Supabase client (anon key, row-level security does the rest). Import it only
// from portal islands: public pages must never load it (plan §4 "Application structure").
//
// Sessions live in localStorage. detectSessionInUrl is off because /portal/auth/callback
// verifies the token itself with verifyOtp({ token_hash, type }) after scrubbing the URL.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sessionId } from "@/lib/portal/login";
import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from "astro:env/client";

let client: SupabaseClient | null | undefined;

/** The shared client, or null when this build has no Supabase settings. */
export function portalClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (typeof window === "undefined" || !PUBLIC_SUPABASE_URL || !PUBLIC_SUPABASE_ANON_KEY) return (client = null);
  client = createClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY, {
    auth: {
      storage: window.localStorage,
      storageKey: "redoak-portal-auth",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}

// Where to return after sign-in, for links opened in the same browser. Supabase's email
// templates link to {{ .SiteURL }}/portal/auth/callback without our `next`, so the account forms
// remember it here. A link opened in another browser lands on /portal.
const NEXT_KEY = "redoak-portal-next";

export function rememberNext(next: string) {
  try {
    if (next === "/portal") window.localStorage.removeItem(NEXT_KEY);
    else window.localStorage.setItem(NEXT_KEY, JSON.stringify({ next, at: Date.now() }));
  } catch {
    /* storage blocked: fall back to /portal */
  }
}

/** The remembered target if it is under an hour old (the link's lifetime). Clears it. */
export function takeNext(): string | null {
  try {
    const raw = window.localStorage.getItem(NEXT_KEY);
    window.localStorage.removeItem(NEXT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { next?: unknown; at?: unknown };
    return typeof v.next === "string" && typeof v.at === "number" && Date.now() - v.at < 3_600_000 ? v.next : null;
  } catch {
    return null;
  }
}

/**
 * Check a password without replacing the session in this browser. Returns the id of the session
 * it opened, which proves to confirm_my_email() that the person knows the password.
 */
export async function passwordSession(email: string, password: string): Promise<{ id: string | null; error: unknown }> {
  const side = createClient(PUBLIC_SUPABASE_URL!, PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { storageKey: "redoak-portal-check", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await side.auth.signInWithPassword({ email, password });
  return { id: sessionId(data.session?.access_token), error };
}
