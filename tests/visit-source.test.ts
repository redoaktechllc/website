import { describe, expect, it } from "vitest";
import { sourcePath } from "@/lib/visit-source";

const us = "https://www.redoakllc.tech";

describe("sourcePath", () => {
  it("counts a tagged visit by source and post", () => {
    expect(sourcePath("?utm_source=facebook&utm_content=friday_a", "https://l.facebook.com/", us)).toBe("/from/facebook/friday_a");
    expect(sourcePath("?utm_source=facebook", "", us)).toBe("/from/facebook/untagged");
  });

  it("ignores untagged visits, our own pages and anything that isn't a short plain word", () => {
    expect(sourcePath("", "", us)).toBeNull();
    expect(sourcePath("?utm_source=facebook", `${us}/quiz`, us)).toBeNull();
    expect(sourcePath("?utm_source=a%40b.com", "", us)).toBeNull();
    expect(sourcePath("?utm_source=facebook&utm_content=a%2Fb", "", us)).toBe("/from/facebook/untagged");
  });
});
