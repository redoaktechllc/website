// /checkout/success states (plan §6 "Success page", acceptance #20–#23).
import { describe, expect, it } from "vitest";
import { successState } from "@/lib/server/success-state";
import { offer } from "@/lib/offers";
import { site } from "@/lib/site";

const ID = "cs_test_a1B2c3D4e5F6g7";
const session = (over: Record<string, unknown> = {}, meta: Record<string, string> = {}) => async () =>
  ({ status: "complete", payment_status: "paid", mode: "payment", metadata: { site: "redoakllc.tech", offer: "coaching-session", ...meta }, ...over }) as any;

describe("successState", () => {
  it("paid coaching session → its own paid booking event", async () => {
    const s = await successState(ID, session());
    expect(s).toMatchObject({ kind: "paid", booking: "https://cal.com/redoaktech/ai-coaching-session" });
  });

  it("Jumpstart never reuses the coaching-session event", async () => {
    const s = await successState(ID, session({}, { offer: "jumpstart" }));
    if (s.kind === "paid") expect(s.booking).not.toBe(offer("coaching-session").paidBooking);
    else expect(s.kind).toBe("paid_no_event");
  });

  it("paid offer without an event → 'Giancarlo will email you' state (audit today)", async () => {
    expect((await successState(ID, session({}, { offer: "audit" }))).kind).toBe("paid_no_event");
  });

  it("weekly coaching books session one; the group books its included 20-minute call", async () => {
    expect(await successState(ID, session({ mode: "subscription" }, { offer: "weekly-coaching" }))).toMatchObject({ kind: "paid", booking: offer("coaching-session").paidBooking });
    expect(await successState(ID, session({}, { offer: "cohort" }))).toMatchObject({ kind: "paid", booking: site.clarityCallLink, offer: { paidBookingFor: "welcome call" } });
  });

  it("paid gift → certificate state, no booking", async () => {
    expect((await successState(ID, session({}, { offer: "gift" }))).kind).toBe("paid_gift");
  });

  it("a build deposit → scheduled by email; a final payment has nothing to book", async () => {
    expect((await successState(ID, session({}, { offer: "website-launch", price_kind: "deposit" }))).kind).toBe("paid_no_event");
    expect((await successState(ID, session({}, { offer: "website-launch", price_kind: "final" }))).kind).toBe("paid_final");
  });

  it("complete but unpaid (delayed method) → processing", async () => {
    expect((await successState(ID, session({ payment_status: "unpaid" }))).kind).toBe("processing");
  });

  it.each([
    ["missing id", null, session()],
    ["malformed id", "cs_test_<script>", session()],
    ["open session", ID, session({ status: "open", payment_status: "unpaid" })],
    ["expired session", ID, session({ status: "expired", payment_status: "unpaid" })],
    ["another site", ID, session({}, { site: "explorevieques.com" })],
    ["unknown offer", ID, session({}, { offer: "nope" })],
    ["Stripe error", ID, async () => { throw new Error("No such checkout.session"); }],
  ])("%s → unconfirmed", async (_n, id, retrieve) => {
    expect((await successState(id as string | null, retrieve as any)).kind).toBe("unconfirmed");
  });

  it("unconfirmed keeps the offer for the recovery link when it is known", async () => {
    const s = await successState(ID, session({ status: "expired", payment_status: "unpaid" }, { offer: "jumpstart" }));
    expect(s).toMatchObject({ kind: "unconfirmed", offer: { href: "/ai/jumpstart" } });
  });

  it("never calls Stripe for a malformed id", async () => {
    let called = false;
    await successState("not-a-session", async () => ((called = true), {}) as any);
    expect(called).toBe(false);
  });
});
