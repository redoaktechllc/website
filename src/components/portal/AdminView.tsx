// /portal/admin: the owner's clients (plan §7 "Owner administration"). Anyone else sees a
// not-found page, and the database refuses them whatever this page shows.
// Login-link resends and gift releases stay in the payments runbook for now.
import { useCallback, useEffect, useState } from "react";
import { usePortal, logout, type Loaded } from "@/components/portal/usePortal";
import { FocusHeading, InlineError, LoadFailure, Main, Skeleton, TopBar, cx, primaryCta, secondaryCta } from "@/components/portal/ui";
import { act, loadClient, loadClients, type Client, type ClientDetails, type OwnerAction } from "@/lib/portal/admin";
import type { PortalError } from "@/lib/portal/errors";
import { QUESTIONS } from "@/lib/portal/intake";
import { portalClient } from "@/lib/portal/supabase";
import { offerName } from "@/lib/portal/view";

type Ready = Extract<Loaded, { kind: "ok" }>;
const INTAKE = { none: "Intake not started", draft: "Intake started", submitted: "Intake sent", waived: "Intake waived" };

export default function AdminView() {
  const { data, retry } = usePortal();
  const owner = data.kind === "ok" && data.account.isOwner;
  return (
    <>
      <TopBar active="admin" signedIn={data.kind !== "loading"} isOwner={owner} onLogout={logout} />
      <Main>
        {data.kind === "loading" && <Skeleton />}
        {data.kind === "error" && <LoadFailure error={data.error} onRetry={retry} />}
        {data.kind === "ok" && !owner && (
          <>
            <FocusHeading>Page not found</FocusHeading>
            <a href="/portal" className={cx(primaryCta, "mt-8")}>Back to your roadmap</a>
          </>
        )}
        {owner && <Clients data={data as Ready} />}
      </Main>
    </>
  );
}

function Clients({ data }: { data: Ready }) {
  const [found, setFound] = useState<Awaited<ReturnType<typeof loadClients>> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => setFound(await loadClients(portalClient()!)), []);
  useEffect(() => {
    void load();
  }, [load]);
  if (!found) return <Skeleton />;
  if ("error" in found) return <LoadFailure error={found.error} onRetry={load} />;
  return (
    <>
      <FocusHeading>Clients</FocusHeading>
      {!found.clients.length && <p className="mt-3 text-ink-70">No one has made an account yet.</p>}
      {found.more && <p className="mt-3 text-ink-70">This list is long, so the oldest entries may be missing.</p>}
      <ul className="mt-8 divide-y divide-line border-y border-line">
        {found.clients.map((c) => (
          <li key={c.id}>
            <button type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}
              className="flex min-h-14 w-full cursor-pointer flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 text-left">
              <span className="min-w-0 break-words"><span className="font-medium text-ink">{c.name ?? c.email}</span>{c.name && <span className="block text-[0.9rem] text-ink-70">{c.email}</span>}</span>
              <span className="text-[0.9rem] text-ink-70">{[c.offers.map(offerName).join(", ") || "Free account", INTAKE[c.intake]].join(" · ")}</span>
            </button>
            {open === c.id && <Details client={c} data={data} onChanged={load} />}
          </li>
        ))}
      </ul>
    </>
  );
}

function Details({ client, data, onChanged }: { client: Client; data: Ready; onChanged: () => Promise<void> }) {
  const [details, setDetails] = useState<ClientDetails | { error: PortalError } | null>(null);
  const [error, setError] = useState<PortalError | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void loadClient(portalClient()!, client.id).then(setDetails);
  }, [client.id]);
  if (!details) return <p role="status" className="pb-5 text-ink-70">Loading…</p>;
  if ("error" in details) return <InlineError error={details.error} />;

  const who = client.name ?? client.email;
  async function run(action: OwnerAction, ask?: string) {
    if (ask && !window.confirm(ask)) return;
    setBusy(true);
    const failed = await act(portalClient()!, action);
    setError(failed);
    if (!failed) await onChanged();
    setBusy(false);
  }
  const button = cx(secondaryCta, "w-full sm:w-auto");
  const answers = Object.entries(details.answers);
  return (
    <div className="grid gap-8 pb-8 md:grid-cols-2">
      <section aria-label="Intake">
        <h2 className="font-heading font-bold text-ink">Intake</h2>
        {!answers.length && <p className="mt-2 text-ink-70">No answers yet.</p>}
        <dl className="mt-2 grid gap-3">
          {answers.map(([key, value]) => (
            <div key={key}>
              <dt className="text-[0.9rem] text-ink-70">{QUESTIONS.find((q) => q.key === key)?.question ?? key.replace(/^fu_/, "").replace(/_/g, " ")}</dt>
              <dd className="break-words text-ink">{[value].flat().join(", ")}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="grid content-start gap-6">
        <section aria-label="Progress">
          <h2 className="font-heading font-bold text-ink">Progress</h2>
          <ul className="mt-2 grid gap-3">
            {data.state.roadmap.map((level) => {
              const published = data.facts.lessons.filter((l) => !l.course && l.level === level.id);
              const done = published.filter((l) => l.homeworkCount > 0 && (details.ticks[l.slug] ?? 0) >= l.homeworkCount).length;
              const signed = client.signedOff.includes(level.id);
              return (
                <li key={level.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-ink">Level {level.id}<span className="block text-[0.9rem] text-ink-70 tabular-nums">{published.length ? `${done} of ${published.length} lessons done` : "No lessons yet"}</span></span>
                  {(published.length > 0 || signed) && (
                    <button type="button" disabled={busy} className={secondaryCta}
                      onClick={() => void run({ fn: "owner_sign_off", args: { client: client.id, lvl: level.id, signed: !signed } }, signed ? `Undo the Level ${level.id} sign-off for ${who}?` : `Sign off Level ${level.id} for ${who}?`)}>
                      {signed ? "Undo sign-off" : "Sign off"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        <section aria-label="Actions" className="grid gap-3">
          <button type="button" disabled={busy} className={button} onClick={() => void run({ fn: "owner_session_one", args: { client: client.id, held: !client.sessionOneHeld } })}>
            {client.sessionOneHeld ? "Mark session one as not held" : "Mark session one as held"}
          </button>
          {client.intake !== "submitted" && (
            <button type="button" disabled={busy} className={button} onClick={() => void run({ fn: "owner_waive_intake", args: { client: client.id, waived: client.intake !== "waived" } })}>
              {client.intake === "waived" ? "Ask for the intake again" : "Waive the intake"}
            </button>
          )}
          {error && <InlineError error={error} />}
        </section>
      </div>
    </div>
  );
}
