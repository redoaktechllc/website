// Free accounts and sign-in links (server-only, service role). D24: anyone can have a free
// account; a purchase or a Clarity Call booking creates one from the email given there.
//
// We never mark an email as confirmed ourselves. The link we send IS the confirmation:
// opening it verifies the email, and only then does the database bind purchases to the
// account (trigger in 20261220120000_portal_foundation.sql).
//
// The link points at our own callback with Supabase's hashed token, so the browser calls
// supabase.auth.verifyOtp({ token_hash, type }) there (plan §7 "Authentication").

import type { SupabaseClient } from "@supabase/supabase-js";
import { site } from "@/lib/site";

export const CALLBACK_PATH = "/portal/auth/callback";

export interface LoginLink {
  url: string;
  userId: string;
  /** true when this call created the account. */
  created: boolean;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,189}\.[^\s@]{2,}$/;
export const isEmail = (s: unknown): s is string => typeof s === "string" && s.length <= 254 && EMAIL.test(s);

/** Create the account if needed and return a one-time sign-in link for it. */
export async function issueLoginLink(admin: SupabaseClient, email: string, next = "/portal"): Promise<LoginLink> {
  const normalized = email.trim().toLowerCase();
  // `invite` creates the user; for an existing user it fails and we fall back to a magic link.
  let created = true;
  let res = await admin.auth.admin.generateLink({ type: "invite", email: normalized });
  if (res.error) {
    created = false;
    res = await admin.auth.admin.generateLink({ type: "magiclink", email: normalized });
  }
  if (res.error || !res.data?.properties?.hashed_token || !res.data.user) {
    throw new Error(`SIGNIN_LINK_FAILED: ${res.error?.code ?? res.error?.status ?? "no token"}`);
  }
  const { hashed_token, verification_type } = res.data.properties;
  const url = new URL(CALLBACK_PATH, site.canonicalUrl);
  url.searchParams.set("token_hash", hashed_token);
  url.searchParams.set("type", verification_type);
  if (next.startsWith("/portal")) url.searchParams.set("next", next);
  return { url: url.toString(), userId: res.data.user.id, created };
}
