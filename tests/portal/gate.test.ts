// The production guard for /portal.
import { describe, expect, it } from "vitest";
import { portalClosed } from "@/lib/portal/gate";

describe("portalClosed", () => {
  it("closes production until PUBLIC_PORTAL_OPEN is exactly true", () => {
    expect(portalClosed({ VERCEL_ENV: "production" })).toBe(true);
    expect(portalClosed({ VERCEL_ENV: "production", PUBLIC_PORTAL_OPEN: "1" })).toBe(true);
    expect(portalClosed({ VERCEL_ENV: "production", PUBLIC_PORTAL_OPEN: "true" })).toBe(false);
  });
  it("leaves local builds and previews open", () => {
    expect(portalClosed({})).toBe(false);
    expect(portalClosed({ VERCEL_ENV: "preview" })).toBe(false);
  });
});
