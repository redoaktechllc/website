// Sign-up and sign-in rules (src/lib/portal/login.ts).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { authFailure, emailProblem, newPasswordProblem, sessionId, TERMS_VERSION } from "@/lib/portal/login";

describe("email validation", () => {
  it.each(["a@b.co", " Ana.Lopez+x@mail.example.com "])("accepts %j", (e) => expect(emailProblem(e)).toBeNull());
  it.each(["", "   ", "ana", "ana@", "ana@b", "a b@c.co", "a@b.c"])("rejects %j", (e) => expect(emailProblem(e)).not.toBeNull());
  it("caps length at 254", () => {
    const at = (n: number) => "a".repeat(64) + "@" + "b".repeat(n - 64 - 1 - 4) + ".com";
    expect(emailProblem(at(254))).toBeNull();
    expect(emailProblem(at(255))).toMatch(/254/);
  });
});

it("asks for 8 characters, and no more than bcrypt reads", () => {
  expect(newPasswordProblem("")).toMatch(/Choose/);
  expect(newPasswordProblem("1234567")).toMatch(/8/);
  expect(newPasswordProblem("12345678")).toBeNull();
  expect(newPasswordProblem("é".repeat(37))).toMatch(/72/);
});

it("tells the form what a sign-in error means", () => {
  expect(authFailure({ code: "invalid_credentials", status: 400 }, "s")).toEqual({ kind: "wrong" });
  expect(authFailure({ code: "user_already_exists", status: 422 }, "s")).toEqual({ kind: "exists" });
  expect(authFailure({ code: "weak_password", status: 422 }, "s")).toEqual({ kind: "weak" });
  expect(authFailure({ code: "over_request_rate_limit", status: 429 }, "s")).toMatchObject({ kind: "error", error: { code: "RATE_LIMITED" } });
});

it("reads the session id from an access token", () => {
  const token = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
  expect(sessionId(token({ session_id: "abc", email: "ñ@example.com" }))).toBe("abc");
  expect(sessionId(token({}))).toBeNull();
  expect(sessionId("nonsense")).toBeNull();
  expect(sessionId(undefined)).toBeNull();
});

it("records the date on the Terms page people agree to", () => {
  for (const page of ["terms", "privacy"]) {
    const updated = /updated="([^"]+)"/.exec(readFileSync(`src/pages/legal/${page}.astro`, "utf8"))![1];
    expect(new Date(`${updated} UTC`).toISOString().slice(0, 10)).toBe(TERMS_VERSION);
  }
});
