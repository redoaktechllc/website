// Login form reducer (plan §7 "Login and callback states").
import { describe, expect, it } from "vitest";
import { emailProblem, initialLogin, loginReducer, resendIn, type LoginEvent, type LoginState } from "@/lib/portal/login";
import type { PortalError } from "@/lib/portal/errors";

const err: PortalError = { code: "NETWORK", ref: "abc234", step: "auth.signInWithOtp", retryable: true };
const run = (events: LoginEvent[], s: LoginState = initialLogin()) => events.reduce(loginReducer, s);

describe("email validation", () => {
  it.each(["a@b.co", " Ana.Lopez+x@mail.example.com "])("accepts %j", (e) => expect(emailProblem(e)).toBeNull());
  it.each(["", "   ", "ana", "ana@", "ana@b", "a b@c.co", "a@b.c"])("rejects %j", (e) => expect(emailProblem(e)).not.toBeNull());
  it("caps length at 254", () => {
    const at = (n: number) => "a".repeat(64) + "@" + "b".repeat(n - 64 - 1 - 4) + ".com";
    expect(emailProblem(at(254))).toBeNull();
    expect(emailProblem(at(255))).toMatch(/254/);
  });
});

describe("loginReducer", () => {
  it("validates before sending and normalizes the email", () => {
    expect(run([{ type: "edit", email: "nope" }, { type: "submit" }])).toMatchObject({ phase: "editing", problem: expect.any(String) });
    expect(run([{ type: "edit", email: " Ana@B.co " }, { type: "submit" }])).toEqual({ phase: "sending", email: "ana@b.co", resend: false });
  });

  it("ignores a second submit while sending", () => {
    const s = run([{ type: "edit", email: "a@b.co" }, { type: "submit" }]);
    expect(loginReducer(s, { type: "submit" })).toBe(s);
  });

  it("shows the neutral confirmation and counts down to Resend", () => {
    const s = run([{ type: "edit", email: "a@b.co" }, { type: "submit" }, { type: "sent", now: 1_000 }]);
    expect(s).toMatchObject({ phase: "sent", email: "a@b.co" });
    expect(resendIn(s, 1_000)).toBe(60);
    expect(resendIn(s, 31_500)).toBe(30);
    expect(resendIn(s, 61_000)).toBe(0);
    expect(loginReducer(s, { type: "resend", now: 30_000 })).toBe(s);
    expect(loginReducer(s, { type: "resend", now: 61_000 })).toEqual({ phase: "sending", email: "a@b.co", resend: true });
  });

  it("keeps the email after a failed first send, and the confirmation after a failed resend", () => {
    expect(run([{ type: "edit", email: "a@b.co" }, { type: "submit" }, { type: "failed", error: err }])).toEqual({
      phase: "editing", email: "a@b.co", problem: null, error: err,
    });
    const resent = run([{ type: "edit", email: "a@b.co" }, { type: "submit" }, { type: "sent", now: 0 }, { type: "resend", now: 61_000 }, { type: "failed", error: err }]);
    expect(resent).toMatchObject({ phase: "sent", error: err });
    expect(resendIn(resent, 61_000)).toBe(0);
  });

  it("starts over with a different email", () => {
    const s = run([{ type: "edit", email: "a@b.co" }, { type: "submit" }, { type: "sent", now: 0 }, { type: "different_email" }]);
    expect(s).toEqual(initialLogin());
  });
});
