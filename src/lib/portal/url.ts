// URL helpers for the portal sign-in flow (plan §4 "Security headers and browser boundaries",
// §7 "Authentication"). Pure where possible so tests/portal/url.test.ts can pin them.

export const PORTAL_HOME = "/portal";
export const LOGIN_PATH = "/portal/login";
export const CALLBACK_PATH = "/portal/auth/callback";

/** Query parameters that must never stay in the address bar, analytics or logs. */
export const SENSITIVE_PARAMS = ["token_hash", "type", "email", "next"] as const;

// Any origin works as the base: we only compare the parsed result against it.
const BASE = "https://portal.invalid";

/**
 * Where to go after sign-in. Only same-origin paths inside /portal are allowed, so a crafted
 * `next` can't send someone to another site (open redirect) or loop back into the callback.
 */
export function safeNext(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) return PORTAL_HOME;
  // Must be a root-relative path. Rejects "//evil.com", "/\evil.com", "https://…", "javascript:…".
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return PORTAL_HOME;
  // Control characters (tab, newline) are stripped by URL parsers and can smuggle hosts.
  if (/[\u0000-\u001f\u007f]/.test(raw)) return PORTAL_HOME;
  let u: URL;
  try {
    u = new URL(raw, BASE);
  } catch {
    return PORTAL_HOME;
  }
  if (u.origin !== BASE) return PORTAL_HOME;
  const p = u.pathname;
  if (p !== PORTAL_HOME && !p.startsWith(PORTAL_HOME + "/")) return PORTAL_HOME;
  // Never send someone back into the sign-in pages themselves.
  if (p.startsWith(CALLBACK_PATH) || p.startsWith(LOGIN_PATH)) return PORTAL_HOME;
  // Drop sensitive params from the target too.
  for (const k of SENSITIVE_PARAMS) u.searchParams.delete(k);
  return u.pathname + u.search + u.hash;
}

export interface CallbackParams {
  tokenHash: string | null;
  type: string | null;
  email: string | null;
  next: string | null;
}

/**
 * Split a URL into the callback parameters and a clean URL without them. Also drops a hash
 * fragment that carries tokens or errors (Supabase's implicit flow puts them there).
 */
export function splitSensitive(href: string): { clean: string; params: CallbackParams } {
  const u = new URL(href);
  const get = (k: string) => {
    const v = u.searchParams.get(k);
    return v && v.length > 0 ? v : null;
  };
  const params: CallbackParams = { tokenHash: get("token_hash"), type: get("type"), email: get("email"), next: get("next") };
  for (const k of SENSITIVE_PARAMS) u.searchParams.delete(k);
  if (/access_token|refresh_token|token_hash|error/.test(u.hash)) u.hash = "";
  return { clean: u.pathname + u.search + u.hash, params };
}

/** Remove the sensitive parameters from the address bar. Run before anything else. */
export function scrubUrl(win: Pick<Window, "location" | "history"> = window): CallbackParams {
  const { clean, params } = splitSensitive(win.location.href);
  const current = win.location.pathname + win.location.search + win.location.hash;
  if (clean !== current) win.history.replaceState(win.history.state, "", clean);
  return params;
}

/** The login page for a signed-out visitor, remembering where they were going. */
export function loginUrl(next: string): string {
  const target = safeNext(next);
  return target === PORTAL_HOME ? LOGIN_PATH : `${LOGIN_PATH}?next=${encodeURIComponent(target)}`;
}
