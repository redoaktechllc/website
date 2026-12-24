// Callback decisions (plan §7 "Login and callback states").
import { describe, expect, it } from "vitest";
import { otpType, startCallback, verifyFailure } from "@/lib/portal/callback";
import type { PortalError } from "@/lib/portal/errors";

const params = (over = {}) => ({ tokenHash: "th", type: "email", email: null, next: null, ...over });
const toError = (): PortalError => ({ code: "NETWORK", ref: "r", step: "verifyOtp", retryable: true });

describe("startCallback", () => {
  it("verifies a valid link when nobody is signed in", () => {
    expect(startCallback({ params: params(), sessionEmail: null, next: "/portal" })).toEqual({ phase: "verify", tokenHash: "th", type: "email" });
    expect(startCallback({ params: params({ type: "invite" }), sessionEmail: null, next: "/portal" })).toMatchObject({ phase: "verify", type: "invite" });
    expect(startCallback({ params: params({ type: "magiclink" }), sessionEmail: null, next: "/portal" })).toMatchObject({ phase: "verify", type: "magiclink" });
  });

  it("treats a missing or malformed link as expired, prefilling the email it carries", () => {
    expect(startCallback({ params: params({ tokenHash: null }), sessionEmail: null, next: "/portal" })).toEqual({ phase: "expired", email: null });
    expect(startCallback({ params: params({ type: "sms", email: "A@B.co" }), sessionEmail: null, next: "/portal" })).toEqual({ phase: "expired", email: "a@b.co" });
  });

  it("continues a signed-in reload, and opens a link for the account already signed in", () => {
    expect(startCallback({ params: params({ tokenHash: null }), sessionEmail: "a@b.co", next: "/portal/account" })).toEqual({ phase: "done", next: "/portal/account" });
    expect(startCallback({ params: params({ email: "A@b.co" }), sessionEmail: "a@b.co", next: "/portal" })).toMatchObject({ phase: "verify" });
  });

  it("asks before switching accounts", () => {
    expect(startCallback({ params: params({ email: "b@b.co" }), sessionEmail: "a@b.co", next: "/portal" })).toEqual({ phase: "switch", current: "a@b.co", target: "b@b.co" });
    expect(startCallback({ params: params(), sessionEmail: "a@b.co", next: "/portal" })).toEqual({ phase: "switch", current: "a@b.co", target: null });
  });
});

describe("verifyFailure", () => {
  it("maps expired, used and invalid tokens to 'That link expired'", () => {
    for (const e of [{ code: "otp_expired", status: 403 }, { code: "validation_failed", status: 400 }, { status: 422 }]) {
      expect(verifyFailure(e, "a@b.co", toError)).toEqual({ phase: "expired", email: "a@b.co" });
    }
  });
  it("lets network and server trouble retry", () => {
    expect(verifyFailure({ name: "AuthRetryableFetchError", status: 0 }, null, toError)).toMatchObject({ phase: "network" });
    expect(verifyFailure({ status: 503 }, null, toError)).toMatchObject({ phase: "network" });
  });
  it("only accepts known OTP types", () => {
    expect(otpType("email")).toBe("email");
    expect(otpType("sms")).toBeNull();
    expect(otpType(null)).toBeNull();
  });
});
