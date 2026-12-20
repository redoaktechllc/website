// Loads the signed-in user's facts once per mount (and on Try again). A signed-out visitor
// goes to /portal/login?next=<this page>.

import { useCallback, useEffect, useState } from "react";
import { loadFacts, type AccountDetails } from "@/lib/portal/facts";
import { portalState, type PortalFacts, type PortalState } from "@/lib/portal/state";
import type { PortalError } from "@/lib/portal/errors";
import { portalClient } from "@/lib/portal/supabase";
import { loginUrl } from "@/lib/portal/url";

export type Loaded =
  | { kind: "loading" }
  | { kind: "error"; error: PortalError }
  | { kind: "ok"; facts: PortalFacts; state: PortalState; account: AccountDetails };

export function usePortal() {
  const [data, setData] = useState<Loaded>({ kind: "loading" });

  const load = useCallback(async () => {
    setData({ kind: "loading" });
    const r = await loadFacts(portalClient());
    if (r.kind === "signed_out") {
      window.location.replace(loginUrl(window.location.pathname + window.location.search));
      return;
    }
    if (r.kind === "error") setData(r);
    else setData({ kind: "ok", facts: r.facts, state: portalState(r.facts), account: r.account });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { data, retry: load, setData };
}

export async function logout() {
  try {
    await portalClient()?.auth.signOut({ scope: "local" });
  } finally {
    window.location.assign("/portal/login");
  }
}
